// =====================================================
//  Unsymbolized —— 用视线在黑色遮罩上"看"出模糊的洞
//  p5.js 1.11.3 + WebGazer.js（全部本地加载，可离线运行）
//
//  按键：
//    C      开始/重新校准（依次注视 9 个白点，不用点击；结束后自动检测精度）
//    V      只重新检测精度（不重新训练），并更新校正
//    M      切换 鼠标模式 / 眼睛模式（先用鼠标调效果）
//    D      显示/隐藏调试（WebGazer 摄像头画面、预测点、数值）
//  第一次点击或按键会开启声音（浏览器规定声音必须由用户操作触发）
// =====================================================

// ---------- 可调参数（已调好，勿改） ----------
const HOLE_RADIUS   = 400;   // 洞完全张开时的半径（像素）
const DWELL_TIME    = 80;    // 凝视多久（毫秒）才开始开洞
const FIX_RADIUS    = 150;   // 视线在这个范围内晃动都算"同一次凝视"
const OPEN_SPEED    = 0.003; // 凝视时洞张开的速度（每帧）
const FADE_SPEED    = 0.001; // 移开后洞合上的速度（每帧，越小越慢）
const SMOOTH        = 0.12;  // 视线平滑（0~1，越小越稳但越"迟钝"）

// ---------- 视频 & 声音（已调好，勿改） ----------
const VIDEO_FILE    = "bg.mp4"; // 背景视频文件名
const VOLUME_GAIN   = 2.5;   // 显露比例 × 这个数 = 音量。2.5 表示露出 40% 就是满音量
const VOLUME_CURVE  = 1.5;   // >1：小洞时声音更轻，大面积露出时才明显；1 = 线性
const MAX_VOLUME    = 1.0;   // 最大音量（0~1）
const VOLUME_SMOOTH = 0.05;  // 音量变化的平滑程度，越小越柔和
const BOOST         = 4;     // 整体放大倍数：1 = 原视频音量

// ---------- 眼动追踪 ----------
const FACE_MESH_PATH = "./mediapipe/face_mesh"; // MediaPipe 模型文件所在的本地文件夹
const GAZE_TIMEOUT   = 500;  // 超过这么久（毫秒）没有新预测 → 视为"没在看"
const CALIB_TIME     = 2000; // 每个校准点停留时间（毫秒）
const CALIB_SETTLE   = 500;  // 白点出现后等眼睛移过去，再开始喂数据（毫秒）
const CALIB_INTERVAL = 50;   // 每隔多久喂一次校准数据（毫秒）
// WebGazer 默认只保留最近 50 条校准数据，9 个点 × 约 30 条会把前面的点挤掉，
// 模型只记得最后两个点（右下角）。这里把窗口扩大到能装下全部校准数据。
const CALIB_WINDOW   = 400;
// 校准后的精度检测：再看一遍 9 个点（不训练），测出误差，并拟合一个线性校正
const VAL_TIME       = 1500; // 每个检测点停留时间（毫秒）
const VAL_SETTLE     = 600;  // 等眼睛移过去、预测稳定后再记录（毫秒）
const RESULT_TIME    = 8000; // 检测结果在屏幕上显示多久（毫秒）

// ---------- 全局变量 ----------
let bg;                 // 背景视频
let maskLayer;          // 黑色遮罩层
let holes = [];         // 所有洞 {x, y, open}，open 0~1 表示张开程度
let fix = null;         // 当前凝视 {x, y, start, n}
let activeHole = null;  // 正在被凝视的那个洞
let gaze = { x: 0, y: 0 };
let useMouse = false;
let showDebug = false;

// WebGazer 状态
let trackerReady = false;
let trackerError = null;
let rawGaze = null;     // 最新一次预测的屏幕坐标 {x, y}
let rawGazeTime = -1e9; // 最新预测的时间（millis）

// 声音相关
let probeCtx;           // 用来测量遮罩透明度的小画布
const PROBE_W = 64, PROBE_H = 36;
let revealAmount = 0;   // 0~1，背景被显露的程度
let currentVolume = 0;
let audioUnlocked = false;
let audioCtx, gainNode; // Web Audio：用来把声音放大到超过原始音量

// 校准：3×3 共 9 个点
const CALIB_POINTS = [];
for (const y of [0.1, 0.5, 0.9]) for (const x of [0.1, 0.5, 0.9]) CALIB_POINTS.push({ x, y });
let calibDone = false;
let calibIndex = -1;    // -1 表示当前不在校准
let calibStart = 0;
let lastFeed = 0;       // 上一次喂校准数据的时间

// 精度检测 & 校正
let valIndex = -1;      // -1 表示当前不在检测
let valStart = 0;
let valSamples = [];
let valLastTime = -1;   // 避免同一个预测被记录两次
let valResults = [];    // 每个点 {tx, ty, px, py}：目标位置 & 预测平均位置
let correction = null;  // 线性校正 {ax:[a,b,c], ay:[d,e,f]}：x' = a·x + b·y + c
let valReport = "";     // 检测结果文字
let resultUntil = 0;    // 结果显示到什么时候

// =====================================================
function setup() {
  createCanvas(windowWidth, windowHeight);
  maskLayer = createGraphics(width, height);

  // 背景视频：先静音循环播放（浏览器允许静音自动播放）
  bg = createVideo(VIDEO_FILE);
  bg.elt.muted = true;
  bg.elt.playsInline = true;
  bg.volume(0);
  bg.loop();
  bg.hide();

  // 测量用的小画布：把遮罩缩小到 64×36 再读像素，很省性能
  const probe = document.createElement("canvas");
  probe.width = PROBE_W;
  probe.height = PROBE_H;
  probeCtx = probe.getContext("2d", { willReadFrequently: true });

  gaze.x = width / 2;
  gaze.y = height / 2;

  startEyeTracker();
}

// 启动 WebGazer
async function startEyeTracker() {
  if (typeof webgazer === "undefined") {
    trackerError = "webgazer.js not found. Run get_libs.command first.";
    return;
  }
  try {
    // 必须在 begin() 之前设置：从本地文件夹加载 MediaPipe 模型
    webgazer.params.faceMeshSolutionPath = FACE_MESH_PATH;
    webgazer.saveDataAcrossSessions(false); // 每次打开都是全新状态
    webgazer.setRegression("ridge");
    webgazer.setGazeListener((data) => {
      if (!data) return;
      rawGaze = { x: data.x, y: data.y };
      rawGazeTime = millis();
    });
    setWebgazerDisplay(false);

    await webgazer.begin(() => {
      trackerError = "Camera not available. Allow camera access and reload.";
    });

    webgazer.removeMouseEventListeners(); // 关闭鼠标训练，只用自动校准的数据
    setWebgazerDisplay(showDebug);
    trackerReady = true;
  } catch (e) {
    console.error("WebGazer 启动失败", e);
    trackerError = "Eye tracker failed to start. See console (check mediapipe/face_mesh files).";
  }
}

// WebGazer 自带的摄像头画面 / 预测红点 / 人脸框，只在调试时显示
function setWebgazerDisplay(on) {
  webgazer.showVideoPreview(on)
    .showPredictionPoints(on)
    .showFaceOverlay(on)
    .showFaceFeedbackBox(on);
}

function draw() {
  background(0);

  // 1. 背景
  drawCover(bg);

  // 2. 算出视线落点，判断是否在"凝视"
  updateFixation(updateGaze());

  // 3. 被凝视的洞慢慢张开，其余的慢慢合上
  for (const h of holes) {
    if (h === activeHole) h.open = min(1, h.open + OPEN_SPEED);
    else h.open -= FADE_SPEED;
  }
  holes = holes.filter((h) => h.open > 0);

  // 4. 画遮罩并盖在背景上
  drawMask();
  image(maskLayer, 0, 0);

  // 5. 根据显露程度调整音量
  revealAmount = measureReveal();
  updateVolume();

  // 6. 界面
  if (calibIndex >= 0) runCalibration();
  else if (valIndex >= 0) runValidation();
  else if (millis() < resultUntil) drawValidationResult();
  else if (!useMouse && trackerError) drawHint(trackerError);
  else if (!useMouse && !trackerReady) drawHint("Starting eye tracker... (allow camera access)");
  else if (!useMouse && !calibDone) drawHint("Press C to start calibration (keep your head still and look at each dot).");
  else if (!audioUnlocked) drawHint("Click anywhere to enable sound.");
  if (showDebug) drawDebug();
}

// =====================================================
//  声音：显露越多、越清晰 → 越响
// =====================================================

// 读取遮罩的平均透明度：全黑 = 0，全部露出 = 1
// 因为洞的边缘是渐变的，这个值同时反映"面积"和"清晰程度"
function measureReveal() {
  probeCtx.clearRect(0, 0, PROBE_W, PROBE_H);
  probeCtx.drawImage(maskLayer.elt, 0, 0, PROBE_W, PROBE_H);
  const d = probeCtx.getImageData(0, 0, PROBE_W, PROBE_H).data;

  let sum = 0;
  for (let i = 3; i < d.length; i += 4) sum += d[i]; // 只看 alpha 通道
  return 1 - sum / (255 * PROBE_W * PROBE_H);
}

function updateVolume() {
  let target = 0;
  if (audioUnlocked) {
    const v = constrain(revealAmount * VOLUME_GAIN, 0, 1);
    target = pow(v, VOLUME_CURVE) * MAX_VOLUME;
  }
  currentVolume = lerp(currentVolume, target, VOLUME_SMOOTH);
  if (currentVolume < 0.001) currentVolume = 0;

  if (gainNode) {
    // 视频本身保持满音量，由增益节点控制大小（可以超过 1）
    gainNode.gain.value = currentVolume * BOOST;
  } else {
    bg.volume(currentVolume);
  }
}

// 浏览器要求：有声音的播放必须由用户点击/按键触发
function unlockAudio() {
  if (audioUnlocked) return;
  bg.elt.muted = false;

  // 声音路线：视频 → 增益（放大）→ 压缩器（防止破音）→ 扬声器
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaElementSource(bg.elt);
    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0;

    const limiter = audioCtx.createDynamicsCompressor();
    limiter.threshold.value = -6;  // 超过 -6dB 开始压
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;

    source.connect(gainNode).connect(limiter).connect(audioCtx.destination);
    audioCtx.resume();
    bg.volume(1);   // 视频元素保持满音量，大小交给增益节点
  } catch (e) {
    console.warn("Web Audio 不可用，退回普通音量控制", e);
    gainNode = null;
    bg.volume(0);
  }

  bg.loop();
  audioUnlocked = true;
}

function mousePressed() {
  unlockAudio();
}

// =====================================================
//  视线
// =====================================================
function updateGaze() {
  let target;

  if (useMouse) {
    target = { x: mouseX, y: mouseY };
  } else {
    if (!trackerReady || !calibDone || calibIndex >= 0 || valIndex >= 0) return false;
    if (!rawGaze || millis() - rawGazeTime > GAZE_TIMEOUT) return false; // 太久没预测 → 没在看
    const c = applyCorrection(rawGaze);
    target = { x: constrain(c.x, 0, width), y: constrain(c.y, 0, height) };
  }

  gaze.x = lerp(gaze.x, target.x, SMOOTH);
  gaze.y = lerp(gaze.y, target.y, SMOOTH);
  return true;
}

// 凝视检测：视线在 FIX_RADIUS 内停留超过 DWELL_TIME 才算凝视
function updateFixation(hasGaze) {
  if (!hasGaze) {
    fix = null;
    activeHole = null;
    return;
  }

  // 视线跑出范围 → 重新计时，移动过程中不开洞
  if (!fix || dist(gaze.x, gaze.y, fix.x, fix.y) > FIX_RADIUS) {
    fix = { x: gaze.x, y: gaze.y, start: millis(), n: 1 };
    activeHole = null;
    return;
  }

  // 还在范围内：锚点取平均位置，抵消抖动
  fix.n++;
  fix.x += (gaze.x - fix.x) / fix.n;
  fix.y += (gaze.y - fix.y) / fix.n;

  // 停留够久 → 在这里开洞（附近已有正在合上的洞就复用它）
  if (!activeHole && millis() - fix.start > DWELL_TIME) {
    activeHole = holes.find((h) => dist(h.x, h.y, fix.x, fix.y) < FIX_RADIUS);
    if (!activeHole) {
      activeHole = { x: fix.x, y: fix.y, open: 0 };
      holes.push(activeHole);
    }
  }
}

// =====================================================
//  校准：9 个白点，自动喂数据，不需要点击
// =====================================================
async function startCalibration() {
  if (!trackerReady) return;
  calibDone = false;
  calibIndex = -1;
  valIndex = -1;
  correction = null;
  resultUntil = 0;
  holes = [];
  fix = null;
  activeHole = null;
  await webgazer.clearData(); // 清掉旧的校准数据（会把窗口重置回 50）
  enlargeDataWindow();        // 所以必须在 clearData 之后扩大
  calibIndex = 0;
  calibStart = millis();
  lastFeed = 0;
}

// 把回归模型的"点击数据"窗口换成更大的，保证 9 个点的数据都留在模型里
function enlargeDataWindow() {
  const DW = webgazer.util.DataWindow;
  for (const reg of webgazer.getRegression()) {
    reg.screenXClicksArray = new DW(CALIB_WINDOW);
    reg.screenYClicksArray = new DW(CALIB_WINDOW);
    reg.eyeFeaturesClicks  = new DW(CALIB_WINDOW);
    reg.dataClicks         = new DW(CALIB_WINDOW);
    reg.errorXArray        = new DW(CALIB_WINDOW);
    reg.errorYArray        = new DW(CALIB_WINDOW);
  }
}

function runCalibration() {
  const p = CALIB_POINTS[calibIndex];
  const px = p.x * width;
  const py = p.y * height;
  const t = millis() - calibStart;

  // 画校准点（随时间收缩，提示进度）
  const r = map(t, 0, CALIB_TIME, 40, 10, true);
  noStroke();
  fill(255, 60);
  circle(px, py, r * 2.2);
  fill(255);
  circle(px, py, r);
  drawHint(`Calibration ${calibIndex + 1}/${CALIB_POINTS.length}: look at the white dot`);

  // 白点出现 CALIB_SETTLE 后，每 CALIB_INTERVAL 喂一次"此刻正在看这里"
  const now = millis();
  if (t > CALIB_SETTLE && now - lastFeed >= CALIB_INTERVAL) {
    webgazer.recordScreenPosition(px, py, "click");
    lastFeed = now;
  }

  if (t > CALIB_TIME) {
    calibIndex++;
    calibStart = millis();
    if (calibIndex >= CALIB_POINTS.length) {
      calibIndex = -1;
      startValidation(); // 训练完马上检测精度
    }
  }
}

// =====================================================
//  精度检测：再看一遍 9 个点，只记录预测、不训练
//  然后用最小二乘拟合"预测 → 真实位置"的线性校正，修正整体偏移/缩放/倾斜
// =====================================================
function startValidation() {
  if (!trackerReady) return;
  valIndex = 0;
  valStart = millis();
  valSamples = [];
  valResults = [];
  correction = null;
  resultUntil = 0;
  holes = [];
  fix = null;
  activeHole = null;
}

function runValidation() {
  const p = CALIB_POINTS[valIndex];
  const px = p.x * width;
  const py = p.y * height;
  const t = millis() - valStart;

  // 检测点用空心圆，和校准的实心点区分
  noFill();
  stroke(255);
  strokeWeight(3);
  circle(px, py, 30);
  noStroke();
  fill(255);
  circle(px, py, 6);
  strokeWeight(1);
  drawHint(`Accuracy check ${valIndex + 1}/${CALIB_POINTS.length}: look at the circle`);

  // 只记录新的预测
  if (t > VAL_SETTLE && rawGaze && rawGazeTime !== valLastTime) {
    valSamples.push({ x: rawGaze.x, y: rawGaze.y });
    valLastTime = rawGazeTime;
  }

  if (t > VAL_TIME) {
    if (valSamples.length) {
      const m = average(valSamples);
      valResults.push({ tx: px, ty: py, px: m.x, py: m.y });
    }
    valSamples = [];
    valIndex++;
    valStart = millis();
    if (valIndex >= CALIB_POINTS.length) finishValidation();
  }
}

function finishValidation() {
  valIndex = -1;
  calibDone = true;
  resultUntil = millis() + RESULT_TIME;

  if (valResults.length < 5) {
    valReport = "Not enough gaze data (face not detected?). Press C to recalibrate.";
    console.warn(valReport);
    return;
  }

  const rawErr = meanError((r) => ({ x: r.px, y: r.py }));

  // 预测几乎不随视线移动时，线性校正会把噪声放大很多倍 → 不校正
  const spreadX = stdev(valResults.map((r) => r.px)) / stdev(valResults.map((r) => r.tx));
  const spreadY = stdev(valResults.map((r) => r.py)) / stdev(valResults.map((r) => r.ty));
  if (spreadX < 0.15 || spreadY < 0.15) {
    valReport = `Error ${round(rawErr)} px. Prediction barely follows your eyes ` +
      `(spread x ${spreadX.toFixed(2)}, y ${spreadY.toFixed(2)}). Light your face and press C again.`;
  } else {
    correction = fitAffine(valResults);
    const corErr = meanError((r) => applyCorrection({ x: r.px, y: r.py }));
    valReport = `Average error: ${round(rawErr)} px  →  ${round(corErr)} px after correction` +
      `   (spread x ${spreadX.toFixed(2)}, y ${spreadY.toFixed(2)})`;
  }
  console.log("精度检测：", valReport, valResults);
}

// 画检测结果：白点 = 目标，红点 = 原始预测，绿点 = 校正后
function drawValidationResult() {
  fill(0, 200);
  noStroke();
  rect(0, 0, width, height);

  for (const r of valResults) {
    const c = applyCorrection({ x: r.px, y: r.py });
    stroke(255, 60, 60, 160);
    line(r.tx, r.ty, r.px, r.py);
    stroke(60, 255, 120, 160);
    line(r.tx, r.ty, c.x, c.y);
    noStroke();
    fill(255);
    circle(r.tx, r.ty, 12);
    fill(255, 60, 60);
    circle(r.px, r.py, 10);
    if (correction) {
      fill(60, 255, 120);
      circle(c.x, c.y, 10);
    }
  }
  drawHint(valReport + "   [white = target, red = raw, green = corrected · V = check again]");
}

function applyCorrection(p) {
  if (!correction) return p;
  const { ax, ay } = correction;
  return { x: ax[0] * p.x + ax[1] * p.y + ax[2], y: ay[0] * p.x + ay[1] * p.y + ay[2] };
}

// 最小二乘拟合仿射变换：真实位置 ≈ A · [预测x, 预测y, 1]
function fitAffine(results) {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const bx = [0, 0, 0], by = [0, 0, 0];
  for (const r of results) {
    const v = [r.px, r.py, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) M[i][j] += v[i] * v[j];
      bx[i] += v[i] * r.tx;
      by[i] += v[i] * r.ty;
    }
  }
  const ax = solve3(M, bx), ay = solve3(M, by);
  return ax && ay ? { ax, ay } : null;
}

// 3×3 线性方程组（克莱姆法则）
function solve3(M, b) {
  const det = (m) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  if (abs(D) < 1e-9) return null;
  return [0, 1, 2].map((k) => det(M.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)))) / D);
}

function meanError(getPoint) {
  let s = 0;
  for (const r of valResults) {
    const p = getPoint(r);
    s += dist(p.x, p.y, r.tx, r.ty);
  }
  return s / valResults.length;
}

function stdev(arr) {
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  return sqrt(arr.reduce((a, b) => a + (b - m) * (b - m), 0) / arr.length) || 1e-9;
}

function average(arr) {
  let sx = 0, sy = 0;
  for (const a of arr) { sx += a.x; sy += a.y; }
  return { x: sx / arr.length, y: sy / arr.length };
}

// =====================================================
//  遮罩：先涂满黑色，再用径向渐变"擦掉"每个洞
// =====================================================
function drawMask() {
  maskLayer.clear();
  maskLayer.background(0);

  const ctx = maskLayer.drawingContext;
  ctx.globalCompositeOperation = "destination-out"; // 画到哪里，哪里就变透明

  for (const h of holes) {
    const a = h.open * h.open * (3 - 2 * h.open); // smoothstep：开合更柔和
    const r = HOLE_RADIUS * (0.6 + 0.4 * a);      // 洞随张开程度略微变大
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, r);
    g.addColorStop(0.0, `rgba(0,0,0,${a})`);
    g.addColorStop(0.4, `rgba(0,0,0,${a * 0.7})`);
    g.addColorStop(1.0, "rgba(0,0,0,0)"); // 边缘完全不擦 → 模糊的边
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(h.x, h.y, r, 0, TWO_PI);
    ctx.fill();
  }

  ctx.globalCompositeOperation = "source-over"; // 恢复默认
}

// =====================================================
//  工具函数
// =====================================================
// 像 CSS 的 background-size: cover 一样铺满屏幕
function drawCover(src) {
  if (!src || !src.width) return;
  const s = max(width / src.width, height / src.height);
  imageMode(CENTER);
  image(src, width / 2, height / 2, src.width * s, src.height * s);
  imageMode(CORNER);
}

function drawHint(msg) {
  noStroke();
  fill(255, 180);
  textAlign(CENTER, BOTTOM);
  textSize(16);
  text(msg, width / 2, height - 30);
}

function drawDebug() {
  // 平滑后的视线落点
  noFill();
  stroke(255, 60, 60);
  strokeWeight(2);
  circle(gaze.x, gaze.y, 20);

  // 凝视范围 + 计时进度（满一圈就开洞）
  if (fix) {
    stroke(255, 255, 0, 120);
    circle(fix.x, fix.y, FIX_RADIUS * 2);
    const p = constrain((millis() - fix.start) / DWELL_TIME, 0, 1);
    stroke(255, 255, 0);
    arc(fix.x, fix.y, FIX_RADIUS * 2, FIX_RADIUS * 2, -HALF_PI, -HALF_PI + p * TWO_PI);
  }
  strokeWeight(1);

  // 数值放在右上角，避开 WebGazer 左上角的摄像头画面
  noStroke();
  fill(255);
  textAlign(RIGHT, TOP);
  textSize(12);
  const status = trackerError ? "error" : trackerReady ? (calibDone ? "tracking" : "not calibrated") : "starting";
  const age = rawGaze ? `${round(millis() - rawGazeTime)}ms ago` : "—";
  const raw = rawGaze ? `${round(rawGaze.x)}, ${round(rawGaze.y)}` : "—";
  text(`mode: ${useMouse ? "mouse" : "eyes"}   tracker: ${status}   raw gaze: ${raw} (${age})   holes: ${holes.length}`,
       width - 10, 10);
  const gainText = gainNode ? gainNode.gain.value.toFixed(2) : "off";
  text(`reveal: ${(revealAmount * 100).toFixed(1)}%   volume: ${currentVolume.toFixed(2)}   gain: ${gainText}   sound: ${audioUnlocked ? "on" : "click to enable"}`,
       width - 10, 28);
}

function keyPressed() {
  unlockAudio(); // 任何按键（包括按 C 校准）都会顺便开启声音
  if (key === "c" || key === "C") startCalibration();
  if ((key === "v" || key === "V") && calibDone) startValidation();
  if (key === "m" || key === "M") useMouse = !useMouse;
  if (key === "d" || key === "D") {
    showDebug = !showDebug;
    if (trackerReady) setWebgazerDisplay(showDebug);
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  maskLayer.remove();
  maskLayer = createGraphics(width, height);

  // 窗口大小变了，原来的校准就对不上了 → 要求重新校准
  if (calibDone || calibIndex >= 0 || valIndex >= 0) {
    calibDone = false;
    calibIndex = -1;
    valIndex = -1;
    correction = null;
    resultUntil = 0;
    holes = [];
  }
}
