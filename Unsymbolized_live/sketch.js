// =====================================================
//  Gaze Reveal —— 用视线在黑色遮罩上"看"出模糊的洞
//  p5.js 1.x + ml5.js v1 (faceMesh)
//
//  按键：
//    C      开始/重新校准（看着屏幕上出现的点）
//    M      切换 鼠标模式 / 眼睛模式（先用鼠标调效果）
//    D      显示/隐藏调试画面（摄像头 + 眼睛关键点）
//  第一次点击或按键会开启声音（浏览器规定声音必须由用户操作触发）
// =====================================================

// ---------- 可调参数 ----------
const HOLE_RADIUS   = 400;   // 洞完全张开时的半径（像素）
const DWELL_TIME    = 80;   // 凝视多久（毫秒）才开始开洞
const FIX_RADIUS    = 350;    // 视线在这个范围内晃动都算"同一次凝视"
const OPEN_SPEED    = 0.003; // 凝视时洞张开的速度（每帧）
const FADE_SPEED    = 0.001; // 移开后洞合上的速度（每帧，越小越慢）
const SMOOTH        = 0.12;  // 视线平滑（0~1，越小越稳但越"迟钝"）
const BLINK_LIMIT   = 0.12;  // 眼睛张开程度小于此值视为眨眼，忽略
const CALIB_TIME    = 2200;  // 每个校准点停留时间（毫秒）

// ---------- 视频 & 声音 ----------
const VIDEO_FILE    = "bg.mp4"; // 背景视频文件名
const VOLUME_GAIN   = 2.5;   // 显露比例 × 这个数 = 音量。2.5 表示露出 40% 就是满音量
const VOLUME_CURVE  = 1.5;   // >1：小洞时声音更轻，大面积露出时才明显；1 = 线性
const MAX_VOLUME    = 1.0;   // 最大音量（0~1）
const VOLUME_SMOOTH = 0.05;  // 音量变化的平滑程度，越小越柔和
const BOOST         = 8;   // 整体放大倍数：1 = 原视频音量，2.5 = 放大到 2.5 倍


// ---------- 高斯泼溅效果 ----------
const SPLAT_BASE    = 2;   // 整个画面的像素抖动（像素），越大越"柔焦"
const SPLAT_EDGE    = 7;    // 洞边缘额外的像素泼溅距离（像素），越大边缘越"散"
const EDGE_DITHER   = 0.6;   // 边缘颗粒化程度：0 = 平滑渐变，1 = 完全颗粒状
const GRAIN         = 0.02;  // 胶片颗粒强度
const GRAIN_FPS     = 8;    // 颗粒每秒变化几次（低一点更像胶片）

// ---------- 全局变量 ----------
let bg;                 // 背景视频
let maskLayer;          // 黑色遮罩层
let fx, splatShader;    // WebGL 效果层 + 高斯泼溅着色器
let video, faceMesh;
let faces = [];
let holes = [];         // 所有洞 {x, y, open}，open 0~1 表示张开程度
let fix = null;         // 当前凝视 {x, y, start, n}
let activeHole = null;  // 正在被凝视的那个洞
let gaze = { x: 0, y: 0 };
let feature = null;     // 当前帧的眼睛特征 {x, y}
let useMouse = false;
let showDebug = false;

// 声音相关
let probeCtx;           // 用来测量遮罩透明度的小画布
const PROBE_W = 64, PROBE_H = 36;
let revealAmount = 0;   // 0~1，背景被显露的程度
let currentVolume = 0;
let audioUnlocked = false;
let audioCtx, gainNode;  // Web Audio：用来把声音放大到超过原始音量

// 校准
const CALIB_POINTS = [
  { name: "left",   x: 0.1, y: 0.5 },
  { name: "right",  x: 0.9, y: 0.5 },
  { name: "top",    x: 0.5, y: 0.1 },
  { name: "bottom", x: 0.5, y: 0.9 },
];
let calib = { done: false };
let calibIndex = -1;    // -1 表示当前不在校准
let calibSamples = [];
let calibStart = 0;

// =====================================================
function preload() {
  // refineLandmarks: true 才会有虹膜（瞳孔）关键点 468~477
  faceMesh = ml5.faceMesh({ maxFaces: 1, refineLandmarks: true, flipped: true });
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  maskLayer = createGraphics(width, height);
  setupFx();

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

  video = createCapture(VIDEO, { flipped: true });
  video.size(640, 480);
  video.hide();

  faceMesh.detectStart(video, (results) => (faces = results));

  gaze.x = width / 2;
  gaze.y = height / 2;
}

function draw() {
  background(0);

  // 1. 背景（由第 4 步的着色器连同遮罩一起画出）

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
  drawSplat();

  // 5. 根据显露程度调整音量
  revealAmount = measureReveal();
  updateVolume();

  // 6. 界面
  if (calibIndex >= 0) runCalibration();
  else if (!calib.done && !useMouse) drawHint("Press C to start calibration (keep your head still and look at the dot with your eyes).");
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
    feature = faces.length ? getEyeFeature(faces[0]) : null;
    if (!feature || calibIndex >= 0 || !calib.done) return false;
    target = featureToScreen(feature);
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

// 从 faceMesh 关键点里算出"瞳孔在眼眶中的相对位置"
function getEyeFeature(face) {
  const k = face.keypoints;
  if (k.length < 478) return null; // 没有虹膜点

  // 右眼：虹膜中心 468，眼角 33 / 133，上下眼睑 159 / 145
  // 左眼：虹膜中心 473，眼角 362 / 263，上下眼睑 386 / 374
  const r = eyeRatio(k[468], k[33], k[133], k[159], k[145]);
  const l = eyeRatio(k[473], k[362], k[263], k[386], k[374]);
  if (!r || !l) return null;

  return { x: (r.x + l.x) / 2, y: (r.y + l.y) / 2 };
}

function eyeRatio(iris, c1, c2, top, bottom) {
  const left = min(c1.x, c2.x);
  const right = max(c1.x, c2.x);
  const w = right - left;
  if (w <= 0) return null;

  // 眨眼检测：眼睛太"扁"就不用这一帧
  const open = dist(top.x, top.y, bottom.x, bottom.y) / w;
  if (open < BLINK_LIMIT) return null;

  const midY = (c1.y + c2.y) / 2;
  return {
    x: (iris.x - left) / w,  // 0 = 靠左眼角，1 = 靠右眼角
    y: (iris.y - midY) / w,  // 相对两眼角连线的上下偏移
  };
}

// 用校准结果把"眼睛特征"映射到屏幕坐标
function featureToScreen(f) {
  const x = map(f.x, calib.left.x, calib.right.x, width * 0.1, width * 0.9);
  const y = map(f.y, calib.top.y, calib.bottom.y, height * 0.1, height * 0.9);
  return { x: constrain(x, 0, width), y: constrain(y, 0, height) };
}

// =====================================================
//  校准
// =====================================================
function startCalibration() {
  calib = { done: false };
  calibIndex = 0;
  calibSamples = [];
  calibStart = millis();
  holes = [];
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
  drawHint(`calibration ${calibIndex + 1}/${CALIB_POINTS.length}：Staring at the white dot`);

  // 前 600ms 让眼睛移过去，之后开始采样
  if (t > 600 && feature) calibSamples.push(feature);

  if (t > CALIB_TIME) {
    if (calibSamples.length < 10) {
      // 样本太少（没检测到脸），这个点重来
      calibSamples = [];
      calibStart = millis();
      return;
    }
    calib[p.name] = average(calibSamples);
    calibSamples = [];
    calibIndex++;
    calibStart = millis();

    if (calibIndex >= CALIB_POINTS.length) {
      calibIndex = -1;
      calib.done = true;
    }
  }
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
  const s = 0.4;
  image(video, 10, 10, video.width * s, video.height * s);

  if (faces.length) {
    const k = faces[0].keypoints;
    noStroke();
    fill(0, 255, 120);
    for (const i of [33, 133, 159, 145, 362, 263, 386, 374]) {
      circle(10 + k[i].x * s, 10 + k[i].y * s, 3);
    }
    fill(255, 60, 60);
    for (const i of [468, 473]) {
      if (k[i]) circle(10 + k[i].x * s, 10 + k[i].y * s, 5);
    }
  }

  // 当前视线落点
  noFill();
  stroke(255, 60, 60);
  circle(gaze.x, gaze.y, 20);

  // 凝视范围 + 计时进度（满一圈就开洞）
  if (fix) {
    stroke(255, 255, 0, 120);
    circle(fix.x, fix.y, FIX_RADIUS * 2);
    const p = constrain((millis() - fix.start) / DWELL_TIME, 0, 1);
    stroke(255, 255, 0);
    arc(fix.x, fix.y, FIX_RADIUS * 2, FIX_RADIUS * 2, -HALF_PI, -HALF_PI + p * TWO_PI);
  }

  noStroke();
  fill(255);
  textAlign(LEFT, TOP);
  textSize(12);
  const f = feature ? `${feature.x.toFixed(3)}, ${feature.y.toFixed(3)}` : "—";
  text(`mode: ${useMouse ? "mouse" : "eyes"}   feature: ${f}   holes: ${holes.length}`,
       10, video.height * s + 20);
  const gainText = gainNode ? gainNode.gain.value.toFixed(2) : "off";
  text(`reveal: ${(revealAmount * 100).toFixed(1)}%   volume: ${currentVolume.toFixed(2)}   gain: ${gainText}   sound: ${audioUnlocked ? "on" : "click to enable"}`,
       10, video.height * s + 38);
}

function keyPressed() {
  unlockAudio(); // 任何按键（包括按 C 校准）都会顺便开启声音
  if (key === "c" || key === "C") startCalibration();
  if (key === "m" || key === "M") useMouse = !useMouse;
  if (key === "d" || key === "D") showDebug = !showDebug;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  maskLayer = createGraphics(width, height);
  if (fx) fx.remove();
  setupFx();
}

// =====================================================
//  高斯泼溅：露出的画面像素随机散开，洞的边缘呈颗粒状喷溅
// =====================================================
const SPLAT_VERT = `
attribute vec3 aPosition;
attribute vec2 aTexCoord;
varying vec2 vUv;
void main() {
  vUv = aTexCoord;
  vec4 p = vec4(aPosition, 1.0);
  p.xy = p.xy * 2.0 - 1.0;
  gl_Position = p;
}`;

const SPLAT_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVideo;
uniform sampler2D uMask;
uniform vec2  uRes;        // 画面尺寸（像素）
uniform vec2  uCover;      // 视频铺满屏幕时显示的比例（等同 cover 裁切）
uniform float uFrame;      // 颗粒的"帧号"
uniform float uBase, uEdge, uDither, uGrain;

// 无条纹的随机数（Dave Hoskins "hash without sine"）
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// 高斯分布的随机偏移（Box-Muller）
vec2 gauss(vec2 p) {
  float r = sqrt(-2.0 * log(max(hash(p), 1e-4)));
  float a = 6.2831853 * hash(p + 17.17);
  return r * vec2(cos(a), sin(a));
}
vec3 video(vec2 uv) {
  return texture2D(uVideo, (uv - 0.5) * uCover + 0.5).rgb;
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);         // WebGL 的 y 轴朝上，翻转成屏幕方向
  float m = 1.0 - texture2D(uMask, uv).a;     // 显露程度 0~1
  if (m < 0.002) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

  vec2 seed = floor(uv * uRes) + uFrame * vec2(37.0, 17.0);
  float sigma = uBase + uEdge * (1.0 - m);     // 越靠边缘，泼溅越远
  vec3 col = 0.5 * (video(uv + gauss(seed) * sigma / uRes) +
                    video(uv + gauss(seed + 7.3) * sigma / uRes));

  // 边缘颗粒化：用随机阈值把渐变"打散"成喷雾状
  float a = mix(m, step(hash(seed + 3.1), m), uDither);

  col += (hash(seed + 9.1) - 0.5) * uGrain;    // 胶片颗粒
  gl_FragColor = vec4(col * a, 1.0);
}`;

function setupFx() {
  try {
    fx = createGraphics(width, height, WEBGL);
    fx.pixelDensity(1);   // 效果本身是颗粒感的，用 1 倍像素更省性能
    fx.noStroke();
    splatShader = fx.createShader(SPLAT_VERT, SPLAT_FRAG);
  } catch (e) {
    console.warn("WebGL 不可用，退回普通遮罩", e);
    fx = null;
  }
}

function drawSplat() {
  if (!bg || !bg.width) return;
  if (!fx) {             // 退回：没有效果的普通版本
    drawCover(bg);
    image(maskLayer, 0, 0);
    return;
  }
  const s = max(width / bg.width, height / bg.height);
  fx.shader(splatShader);
  splatShader.setUniform("uVideo", bg);
  splatShader.setUniform("uMask", maskLayer);
  splatShader.setUniform("uRes", [width, height]);
  splatShader.setUniform("uCover", [width / (bg.width * s), height / (bg.height * s)]);
  splatShader.setUniform("uFrame", floor(millis() / 1000 * GRAIN_FPS) % 1000);
  splatShader.setUniform("uBase", SPLAT_BASE);
  splatShader.setUniform("uEdge", SPLAT_EDGE);
  splatShader.setUniform("uDither", EDGE_DITHER);
  splatShader.setUniform("uGrain", GRAIN);
  fx.rect(0, 0, width, height);
  image(fx, 0, 0, width, height);
}
