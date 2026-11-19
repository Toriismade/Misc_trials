// =====================================================
//  Depth Window —— 用头部位置驱动深度视差，让平面图片产生空间感
//  p5.js 1.x (WEBGL) + ml5.js v1 (faceMesh)
//
//  按键：
//    空格     把当前头部位置设为"正中"（换人或坐姿变了就按一下）
//    ↑ / ↓    调整视差强度
//    ← / →    调整焦平面（哪个深度保持不动）
//    M        切换 鼠标模式 / 头部模式
//    D        显示/隐藏调试信息
// =====================================================

// ---------- 文件 ----------
const IMAGE_FILE = "scene.jpg";   // 彩色画面
const DEPTH_FILE = "depth.jpg";   // 深度图（白 = 近，黑 = 远）

// 你的两张图上下都有黑边（约 5%），这里把它裁掉
// 数值是"有效画面"在整张图里的上沿和下沿位置（0 = 顶，1 = 底）
const CROP_TOP    = 0.05;
const CROP_BOTTOM = 0.95;

// ---------- 可调参数 ----------
let strength = 0.035;   // 视差强度（↑↓ 调整）
let focus    = 0.25;    // 焦平面深度 0~1（←→ 调整）：比它近的往外凸，比它远的往里凹
const ZOOM       = 1.08;  // 画面放大一点，藏住移动时露出的边缘
const HEAD_RANGE = 3.0;   // 头移动多少算"到头"，越大越灵敏
const Z_EFFECT   = 0.15;  // 靠近屏幕时画面轻微放大的程度（0 = 关闭）
const SMOOTH     = 0.08;  // 头部位置平滑，越小越稳
const VIGNETTE   = 0.55;  // 暗角强度
const DEPTH_BLUR = 3;     // 深度图模糊程度，减少边缘撕裂
const INVERT     = false; // 如果觉得方向反了，改成 true

// ---------- 全局 ----------
let img, depthImg, sh;
let video, faceMesh;
let faces = [];
let head = { x: 0, y: 0, z: 1 };   // 平滑后的头部位置
let neutral = null;                // "正中"参考位置
let useMouse = false;
let debugDiv, showDebug = false;

// =====================================================
//  着色器
// =====================================================
const VERT = `
attribute vec3 aPosition;
attribute vec2 aTexCoord;
varying vec2 vUv;
void main() {
  vUv = aTexCoord;
  vec4 p = vec4(aPosition, 1.0);
  p.xy = p.xy * 2.0 - 1.0;   // 0~1 → -1~1，铺满整个画布
  p.y = -p.y;                // 让图片正着显示
  gl_Position = p;
}`;

const FRAG = `
precision mediump float;
varying vec2 vUv;

uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform vec2  uHead;        // 头部偏移 -1~1
uniform float uStrength;
uniform float uFocus;
uniform float uZoom;
uniform float uCanvasAspect;
uniform float uImageAspect;
uniform vec2  uCrop;        // (上沿, 下沿)
uniform float uVignette;

// 裁掉黑边后的坐标 → 原图坐标
vec2 cropUV(vec2 uv) {
  return vec2(uv.x, mix(uCrop.x, uCrop.y, uv.y));
}

void main() {
  // 1. 屏幕坐标 → 图片坐标（等比铺满 + 放大）
  vec2 s = vec2(1.0);
  if (uCanvasAspect > uImageAspect) s.y = uImageAspect / uCanvasAspect;
  else                              s.x = uCanvasAspect / uImageAspect;
  vec2 uv = (vUv - 0.5) * s / uZoom + 0.5;

  // 2. 视差：按深度偏移采样位置
  //    迭代几次，让偏移用"偏移后那个位置"的深度，前景边缘更干净
  vec2 p = uv;
  for (int i = 0; i < 4; i++) {
    float d = texture2D(uDepth, cropUV(p)).r;
    p = uv + uHead * (d - uFocus) * uStrength;
  }
  p = clamp(p, 0.001, 0.999);

  vec3 col = texture2D(uImage, cropUV(p)).rgb;

  // 3. 暗角：弱化屏幕边框，让人更像在"窗外"看
  float v = smoothstep(0.85, 0.2, length((vUv - 0.5) * vec2(1.0, 0.8)));
  col *= mix(1.0, v, uVignette);

  gl_FragColor = vec4(col, 1.0);
}`;

// =====================================================
function preload() {
  img = loadImage(IMAGE_FILE);
  depthImg = loadImage(DEPTH_FILE);
  faceMesh = ml5.faceMesh({ maxFaces: 1, refineLandmarks: false, flipped: true });
}

function setup() {
  pixelDensity(1);
  createCanvas(windowWidth, windowHeight, WEBGL);
  noStroke();

  sh = createShader(VERT, FRAG);

  // 深度图是 8 位的，只有 256 级，模糊一下让过渡平滑
  if (DEPTH_BLUR > 0) depthImg.filter(BLUR, DEPTH_BLUR);

  video = createCapture(VIDEO, { flipped: true });
  video.size(640, 480);
  video.hide();
  faceMesh.detectStart(video, (r) => (faces = r));

  debugDiv = createDiv("");
  debugDiv.id("debug");
  debugDiv.hide();
}

function draw() {
  updateHead();

  // 裁掉黑边后的画面比例
  const imageAspect = img.width / (img.height * (CROP_BOTTOM - CROP_TOP));
  const sign = INVERT ? -1 : 1;

  shader(sh);
  sh.setUniform("uImage", img);
  sh.setUniform("uDepth", depthImg);
  sh.setUniform("uHead", [head.x * sign, head.y * sign]);
  sh.setUniform("uStrength", strength);
  sh.setUniform("uFocus", focus);
  sh.setUniform("uZoom", ZOOM * (1 + (head.z - 1) * Z_EFFECT));
  sh.setUniform("uCanvasAspect", width / height);
  sh.setUniform("uImageAspect", imageAspect);
  sh.setUniform("uCrop", [CROP_TOP, CROP_BOTTOM]);
  sh.setUniform("uVignette", VIGNETTE);
  rect(0, 0, width, height);

  if (showDebug) updateDebug();
}

// =====================================================
//  头部追踪
// =====================================================
function updateHead() {
  let target = null;

  if (useMouse) {
    target = {
      x: (mouseX / width) * 2 - 1,
      y: (mouseY / height) * 2 - 1,
      z: 1,
    };
  } else if (faces.length) {
    const k = faces[0].keypoints;
    const a = k[33];    // 右眼外眼角
    const b = k[263];   // 左眼外眼角

    const raw = {
      x: ((a.x + b.x) / 2) / video.width * 2 - 1,   // 两眼中点，-1~1
      y: ((a.y + b.y) / 2) / video.height * 2 - 1,
      z: dist(a.x, a.y, b.x, b.y) / video.width,     // 两眼距离：越大越近
    };

    if (!neutral) neutral = { ...raw };   // 第一次检测到脸时自动设为正中

    target = {
      x: constrain((raw.x - neutral.x) * HEAD_RANGE, -1.5, 1.5),
      y: constrain((raw.y - neutral.y) * HEAD_RANGE, -1.5, 1.5),
      z: constrain(raw.z / neutral.z, 0.7, 1.5),
    };
  }

  // 没检测到脸 → 慢慢回到正中
  if (!target) target = { x: 0, y: 0, z: 1 };

  head.x = lerp(head.x, target.x, SMOOTH);
  head.y = lerp(head.y, target.y, SMOOTH);
  head.z = lerp(head.z, target.z, SMOOTH);
}

// =====================================================
//  调试 & 按键
// =====================================================
function updateDebug() {
  debugDiv.html(
    `mode:     ${useMouse ? "mouse" : "head"}   face: ${faces.length ? "yes" : "no"}\n` +
    `head:     x ${head.x.toFixed(2)}  y ${head.y.toFixed(2)}  z ${head.z.toFixed(2)}\n` +
    `strength: ${strength.toFixed(3)}   (↑ ↓)\n` +
    `focus:    ${focus.toFixed(2)}    (← →)\n` +
    `space = recenter   M = mouse   D = debug`
  );
}

function keyPressed() {
  if (key === " ") neutral = null;   // 下一帧重新取正中
  if (key === "m" || key === "M") useMouse = !useMouse;
  if (key === "d" || key === "D") {
    showDebug = !showDebug;
    showDebug ? (debugDiv.show(), video.show()) : (debugDiv.hide(), video.hide());
  }
  if (keyCode === UP_ARROW)    strength = min(strength + 0.005, 0.15);
  if (keyCode === DOWN_ARROW)  strength = max(strength - 0.005, 0);
  if (keyCode === RIGHT_ARROW) focus = min(focus + 0.05, 1);
  if (keyCode === LEFT_ARROW)  focus = max(focus - 0.05, 0);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}