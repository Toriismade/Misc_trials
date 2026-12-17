// =====================================================
//  Unsymbolized —— Quest 2 / WebXR 版
//  观众头部朝向哪里并停留，那里就在黑暗中慢慢"看"出一个模糊的洞。
//  Quest 2 没有眼动追踪，这里用视野正中（头部朝向）代替视线。
//
//  画面：一个包住观众的球幕固定在房间里，视频镜像重复铺满一圈 360°，
//        上下边缘逐渐模糊、淡进黑暗（头顶和脚下是漆黑）。
//  观众可以在 Quest 的活动范围内走动：往哪边走，就离那边的画面更近。
//  所有以"像素"为单位的参数，都按"笔记本屏幕上的像素"理解：
//  站在中心时每度视角 PX_PER_DEGREE 像素，所以洞的大小、凝视范围在头显里的感觉和电脑上一致。
//
//  电脑上调试：拖动鼠标环顾四周，W A S D 走动，按 D 显示调试数值。
// =====================================================
import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";

const VERSION = "v23";        // 每次修改后加 1，调试面板里能看到头显跑的是不是最新版

// ---------- 可调参数（沿用电脑版，已调好，勿改） ----------
const HOLE_RADIUS   = 900;   // 洞完全张开时的半径（像素）
const DWELL_TIME    = 80;    // 凝视多久（毫秒）才开始开洞
const FIX_RADIUS    = 150;   // 视线在这个范围内晃动都算"同一次凝视"
const OPEN_SPEED    = 0.003; // 凝视时洞张开的速度（每帧，按 60fps 计）
const FADE_SPEED    = 0.001; // 移开后洞合上的速度（每帧，按 60fps 计）
const SMOOTH        = 0.12;  // 视线平滑（0~1，越小越稳但越"迟钝"）

// ---------- 开场 ----------
const START_DELAY      = 1500; // 按 Enter VR 后等多久（毫秒）才开始检测注视，让画面先完全稳定
const FIRST_DWELL_TIME = 1500; // 第一个洞需要注视多久（毫秒）；之后的洞用上面的 DWELL_TIME

// ---------- 视频 & 声音（沿用电脑版，勿改） ----------
const VIDEO_FILE    = "bg.mp4?v=5"; // ?v= 换视频后加 1，避免头显用缓存的旧视频
const VOLUME_GAIN   = 2.5;   // 显露比例 × 这个数 = 音量
const VOLUME_CURVE  = 1.5;   // >1：小洞时声音更轻
const MAX_VOLUME    = 1.0;   // 最大音量（0~1）
const VOLUME_SMOOTH = 0.05;  // 音量变化的平滑程度
const BOOST         = 27;    // 整体放大倍数

// ---------- 高斯泼溅（沿用电脑版） ----------
// VR 里视频被拉宽到 4500 像素，1 个视频像素 ≈ 2.3 个这里的像素，所以数值要比电脑版大才看得出来
const SPLAT_BASE    = 8;     // 整个画面的模糊/像素抖动（像素）。电脑版 1.5；越大越糊，3 轻微，6 明显，10 以上很朦胧
const SPLAT_EDGE    = 120;    // 洞边缘额外的泼溅距离（像素）。电脑版 14；越大边缘越"散"、越像喷雾
const EDGE_DITHER   = 0.6;   // 边缘颗粒化程度：0 = 平滑，1 = 完全颗粒
const GRAIN         = 0.06;  // 胶片颗粒强度
const GRAIN_FPS     = 12;    // 颗粒每秒变化几次

// ---------- VR 空间（全环绕 + 固定在房间里） ----------
const ROOM_RADIUS    = 1.8;  // 球幕的半径（米）= 站在中心时离画面多远（原来 2.5）。越小画面感觉越近；建议不小于 1.2，太近看久了眼睛累
                             // 建议和 Quest 设置的活动范围差不多大；太大走不近，太小会穿过画面
const PANEL_CENTER_Y = 1.6;  // 画面中心离地面多高（米），大约是站立时眼睛的高度
const VIDEO_REPEATS  = 2;    // 视频在一圈里放几份：2 = 每份 180°、约 101° 高（原来 4 = 每份 90°、只有约 50° 高）
                             // 开镜像时必须是偶数，首尾才能接上
const VIDEO_MIRROR   = true; // 相邻两份左右镜像，接缝处画面是连续的；false = 直接重复（接缝会有断口）
const VIDEO_V_SCALE  = 1.0;  // 视频竖向拉伸：1 = 按原比例（每份 90° 宽时约 50° 高）；1.5 = 更高，盖住更多头顶和脚下
const EDGE_FADE_DEG  = 12;   // 画面上下边缘多少度内逐渐变淡，融进黑暗（越大过渡越柔）
const EDGE_BLUR      = 80;   // 上下边缘额外的模糊（像素），越大越像雾
const PX_PER_DEGREE  = 30;   // 每度视角相当于笔记本上多少像素（让上面的像素参数在 VR 里保持同样的大小感）
const MAX_HOLES     = 32;    // 同时存在的洞最多几个（着色器限制）

// ---------- 性能（转头时闪烁 = 头显来不及画完一帧） ----------
// 头显渲染分辨率：1 = 满分辨率，0.75 = 75%。还闪就再调低；画面颗粒感本来就强，降一点看不太出来。
// 不用改代码也能试：网址后面加 ?scale=0.6
const RENDER_SCALE  = parseFloat(new URLSearchParams(location.search).get("scale")) || 0.75;
const FOVEATION     = 1;     // 视野边缘降低分辨率的程度：0 = 不降，1 = 最大（视野中心不受影响）
// 声音只计算"正在看的那一块"露出了多少：以头部朝向为中心、和笔记本屏幕一样大的范围
// （整圈幕布有 360°，按整圈算的话一个洞只占很小一部分，几乎听不到）
const LISTEN_W      = 1920;  // 听觉范围宽度（像素，约 64°）
const LISTEN_H      = 1080;  // 听觉范围高度（像素，约 36°）

// ---------- 环绕声 ----------
const SPATIAL_AMOUNT = 0.85; // 0 = 原来的立体声；1 = 声音完全从各个洞的方向传来
const SPATIAL_VOICES = 6;    // 同时有方向的洞最多几个（取开得最大的几个）
const REVERB_MIX     = 0.5;  // 混响比例：0 = 干声，0.5 = 很空旷
const REVERB_TIME    = 3.0;  // 混响长度（秒），越长空间越大
const DISTANCE_ROLLOFF = 1;  // 走近洞时声音变大的程度：0 = 不变；1 = 自然（距离减半约大一倍）；2 = 更夸张

// ---------- 安全屋 / 风暴 ----------
// 红圈以按 Enter VR 时站的位置为圆心。圈内 = 安全屋（室内景象和声音）；
// 走出红圈 = 离开安全屋，进入风雨飘摇的世界。蓝圈是 Quest 的活动范围，在头显里设置，不在这里。
const SAFE_RADIUS     = 0.4;   // 红圈半径（米，原来 0.6）。圈内完全是屋内，不会被风暴影响。要比 Quest 活动范围小，留出能走出去的空间
const SAFE_TRANSITION = 0.2;   // 跨出红圈后，再走多远（米）变成完全的风暴。风暴只在红圈外开始，圈内不受影响
const STORM_SMOOTH    = 0.6;   // 变化在时间上再平滑多少秒，避免站在线上来回闪
const STORM_REVEAL    = 1.0;   // 门外整个世界露出多少：1 = 全部露出（没有墙了）；0 = 仍然只露出看开的洞
const STORM_BLUR      = 400;   // 门外的模糊（像素），大到认不出景色
const STORM_GRAIN     = 0.45;  // 门外的噪点强度（室内是上面的 GRAIN）
const STORM_GRAIN_FPS = 30;    // 门外噪点每秒跳动几次（室内是 GRAIN_FPS）
const STORM_BRIGHTNESS = 0.25; // 门外的亮度（包括噪点）：1 = 和屋内一样亮，0.25 = 很暗，0.1 = 几乎看不见
// 门外的蓝色滤镜：按明暗把颜色映射成三段蓝（取自参考图：暗部 → 中间调 → 亮部）
const STORM_TINT       = 0;         // 滤镜强度：0 = 不加（现在关闭），0.6 = 偏蓝，1 = 完全变成蓝调
const STORM_TINT_DARK  = "#030915"; // 暗部：近黑的海军蓝
const STORM_TINT_MID   = "#224379"; // 中间调：深蓝
const STORM_TINT_LIGHT = "#6491da"; // 亮部：雾蓝
const STORM_LOUDNESS  = 3;     // 门外画面原声放大几倍
const STORM_SOUND     = "storm.wav?v=1"; // 暴风雨声（无缝循环）；?v= 换文件后加 1
const STORM_VOLUME    = 1.5;   // 暴风雨声的音量

// ---------- 由上面推算出的尺寸 ----------
const THETA = Math.PI * 2;                    // 一整圈
const VW = 360 * PX_PER_DEGREE;               // 虚拟画布宽度（像素），绕一圈首尾相接
// 画面竖向覆盖多少（弧度）：按视频比例算，再乘竖向拉伸。视频加载后按真实比例更新
let LAT_SPAN = (THETA / VIDEO_REPEATS) / (16 / 9) * VIDEO_V_SCALE;
let VH = THREE.MathUtils.radToDeg(LAT_SPAN) * PX_PER_DEGREE; // 虚拟画布高度（像素）

// 水平方向绕一圈：两点之间走"近的那一边"的距离，以及把坐标折回 0~VW
const wrapDX = (dx) => dx - VW * Math.round(dx / VW);
const wrapX = (x) => ((x % VW) + VW) % VW;

// ---------- 状态 ----------
let holes = [];          // {x, y, open}，坐标是虚拟画布像素
let fix = null;          // 当前凝视 {x, y, start, n}
let activeHole = null;
let gaze = null;         // 平滑后的视线落点 {x, y}；null = 没看着幕布
let revealAmount = 0;
let currentVolume = 0;
let audioUnlocked = false;
let audioCtx, gainNode;
let showDebug = false;

// =====================================================
//  渲染器 & 场景
// =====================================================
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 1);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor"); // 原点 = 按 Enter VR 时站的位置（在地面上），画面固定在房间里
renderer.xr.setFramebufferScaleFactor(RENDER_SCALE); // 必须在进入 VR 之前设置
renderer.xr.setFoveation(FOVEATION);
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
camera.rotation.order = "YXZ";
camera.position.set(0, PANEL_CENTER_Y, 0); // 电脑调试时站在中心、眼睛高度（VR 里由头显决定）

// ---------- 背景视频 ----------
const video = document.createElement("video");
video.src = VIDEO_FILE;
video.loop = true;
video.muted = true;        // 先静音自动播放，用户操作后再开声音
video.playsInline = true;
video.crossOrigin = "anonymous";
video.preload = "auto";
video.play().catch(() => {});

const videoTex = new THREE.VideoTexture(video);
videoTex.minFilter = THREE.LinearFilter;
videoTex.magFilter = THREE.LinearFilter;
videoTex.generateMipmaps = false;

// ---------- 弧形幕布 + 高斯泼溅着色器 ----------
const uniforms = {
  uVideo:  { value: videoTex },
  uHoles:  { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector3()) },
  uCount:  { value: 0 },
  uLatSpan:{ value: LAT_SPAN },
  uFadeV:  { value: EDGE_FADE_DEG / THREE.MathUtils.radToDeg(LAT_SPAN) }, // 渐隐区占画面高度的比例
  uEdgeBlur:{ value: EDGE_BLUR },
  uCanvas: { value: new THREE.Vector2(VW, VH) },
  uHoleR:  { value: HOLE_RADIUS },
  uFrame:  { value: 0 },
  uBase:   { value: SPLAT_BASE },
  uEdge:   { value: SPLAT_EDGE },
  uDither: { value: EDGE_DITHER },
  uGrain:  { value: GRAIN },
  uRepeats:{ value: VIDEO_REPEATS },
  uMirror: { value: VIDEO_MIRROR ? 1 : 0 },
  uStorm:  { value: 0 },                // 0 = 安全屋内，1 = 门外
  uStormReveal: { value: STORM_REVEAL },
  uStormBlur:   { value: STORM_BLUR },
  uStormGrain:  { value: STORM_GRAIN },
  uStormBright: { value: STORM_BRIGHTNESS },
  uStormTint:   { value: STORM_TINT },
  uTint0: { value: hexToVec3(STORM_TINT_DARK) },
  uTint1: { value: hexToVec3(STORM_TINT_MID) },
  uTint2: { value: hexToVec3(STORM_TINT_LIGHT) },
};

// "#224379" → 0~1 的 RGB（直接按屏幕颜色用，不做色彩空间换算，所见即所得）
function hexToVec3(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const material = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.BackSide,
  vertexShader: /* glsl */ `
    varying vec3 vPos;
    void main() {
      vPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    #define MAX_HOLES ${MAX_HOLES}
    varying vec3 vPos;
    uniform sampler2D uVideo;
    uniform vec3  uHoles[MAX_HOLES];   // (x, y, open)，虚拟画布像素
    uniform int   uCount;
    uniform float uLatSpan, uFadeV, uEdgeBlur, uHoleR;
    uniform vec2  uCanvas;
    uniform float uFrame, uBase, uEdge, uDither, uGrain;
    uniform float uRepeats, uMirror;
    uniform float uStorm, uStormReveal, uStormBlur, uStormGrain, uStormBright, uStormTint;
    uniform vec3  uTint0, uTint1, uTint2;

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
    // 虚拟画布像素 → 视频颜色（一圈里重复 uRepeats 份，奇数份左右镜像，接缝处连续）
    vec3 video(vec2 px) {
      float x = mod(px.x, uCanvas.x) / (uCanvas.x / uRepeats); // 第几份 + 份内位置
      float k = floor(x);
      float f = fract(x);
      if (uMirror > 0.5 && mod(k, 2.0) > 0.5) f = 1.0 - f;
      float y = clamp(px.y / uCanvas.y, 0.0, 1.0);
      return texture2D(uVideo, vec2(f, 1.0 - y)).rgb;
    }

    // 显露程度：和电脑版的径向渐变"擦除"一模一样（0~0.4 半径：a → 0.7a，0.4~1：0.7a → 0）
    float reveal(vec2 P) {
      float remain = 1.0;
      for (int i = 0; i < MAX_HOLES; i++) {
        if (i >= uCount) break;
        vec3 h = uHoles[i];
        float a = h.z * h.z * (3.0 - 2.0 * h.z);
        float r = uHoleR * (0.6 + 0.4 * a);
        vec2 dv = P - h.xy;
        dv.x -= uCanvas.x * floor(dv.x / uCanvas.x + 0.5); // 绕一圈：跨过接缝的洞也是完整的圆
        float d = length(dv) / r;
        if (d >= 1.0) continue;
        float cut = d < 0.4 ? mix(a, 0.7 * a, d / 0.4) : mix(0.7 * a, 0.0, (d - 0.4) / 0.6);
        remain *= 1.0 - cut;
      }
      return 1.0 - remain;
    }

    void main() {
      // 球幕上的位置 → 经度 / 纬度 → 虚拟画布像素（x 向右，y 向下）
      vec3 n = normalize(vPos);
      float u = 0.5 + atan(n.x, -n.z) / 6.2831853;
      float v = 0.5 - asin(clamp(n.y, -1.0, 1.0)) / uLatSpan;
      if (v < 0.0 || v > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      vec2 P = vec2(u, v) * uCanvas;

      // 上下边缘渐隐：越靠近画面的上边 / 下边越淡，融进黑暗
      float edge = smoothstep(0.0, uFadeV, v) * smoothstep(0.0, uFadeV, 1.0 - v);
      // 门外：整个世界都露出来（没有墙了）
      float m = max(reveal(P), uStorm * uStormReveal) * edge;
      if (m < 0.002) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

      // 随机数固定在幕布上（不跟屏幕像素走），两只眼睛看到同样的颗粒，不会闪烁
      vec2 seed = floor(P / 1.5) + uFrame * vec2(37.0, 17.0);
      float sigma = uBase + uEdge * (1.0 - m)      // 越靠洞的边缘，泼溅越远
                  + uEdgeBlur * (1.0 - edge)       // 越靠画面上下边缘，越模糊
                  + uStormBlur * uStorm;           // 门外：模糊到认不出景色
      vec3 col = 0.5 * (video(P + gauss(seed) * sigma) + video(P + gauss(seed + 7.3) * sigma));

      float a = mix(m, step(hash(seed + 3.1), m), uDither); // 边缘喷雾状颗粒
      col += (hash(seed + 9.1) - 0.5) * (uGrain + uStormGrain * uStorm); // 胶片颗粒，门外变成强烈噪点
      col = max(col, 0.0);

      // 门外：蓝色滤镜。按明暗映射成 暗部 → 中间调 → 亮部 三段蓝
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 blue = lum < 0.25
        ? mix(uTint0, uTint1, lum / 0.25)
        : mix(uTint1, uTint2, min((lum - 0.25) / 0.30, 1.6));
      col = mix(col, blue, uStorm * uStormTint);

      col *= mix(1.0, uStormBright, uStorm);                            // 门外整体压暗（噪点一起暗）
      gl_FragColor = vec4(col * a, 1.0);
    }`,
});

let panel = null;
function buildPanel() {
  if (panel) { scene.remove(panel); panel.geometry.dispose(); }
  // 球幕只做有画面的那一圈"腰带"（头顶和脚下本来就是黑的，不用画，省性能）
  const geo = new THREE.SphereGeometry(
    ROOM_RADIUS, 128, 48,
    0, THETA,                                   // 水平一整圈
    Math.PI / 2 - LAT_SPAN / 2, LAT_SPAN        // 竖向：以眼睛高度为中心的一段
  );
  panel = new THREE.Mesh(geo, material);
  panel.position.y = PANEL_CENTER_Y; // 固定在房间里：球心 = 开始时站的位置，高度 = 眼睛高度
  scene.add(panel);
}
buildPanel();

// 视频加载后，按真实宽高比调整画面高度
video.addEventListener("loadedmetadata", () => {
  const aspect = video.videoWidth / video.videoHeight;
  LAT_SPAN = Math.min((THETA / VIDEO_REPEATS) / aspect * VIDEO_V_SCALE, Math.PI * 0.95);
  VH = THREE.MathUtils.radToDeg(LAT_SPAN) * PX_PER_DEGREE;
  uniforms.uCanvas.value.set(VW, VH);
  uniforms.uLatSpan.value = LAT_SPAN;
  uniforms.uFadeV.value = EDGE_FADE_DEG / THREE.MathUtils.radToDeg(LAT_SPAN);
  buildPanel();
});

// =====================================================
//  视线：头部正前方的射线打在弧形幕布上的位置
// =====================================================
const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();

let headPoint = { x: VW / 2, y: 0 }; // 头部朝向对应的画布位置（可以在幕布外），给声音用

function headTarget() {
  const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  cam.getWorldPosition(_pos);
  cam.getWorldDirection(_dir);

  // 射线与球面求交（球心在房间中心、眼睛高度；观众在球内任意位置都适用，取正根）
  const ox = _pos.x, oy = _pos.y - PANEL_CENTER_Y, oz = _pos.z;
  const b = ox * _dir.x + oy * _dir.y + oz * _dir.z;
  const c = ox * ox + oy * oy + oz * oz - ROOM_RADIUS * ROOM_RADIUS;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b + Math.sqrt(disc);
  const hx = ox + _dir.x * t, hy = oy + _dir.y * t, hz = oz + _dir.z * t; // 相对球心

  const u = 0.5 + Math.atan2(hx, -hz) / THETA;                          // 经度：一整圈
  const lat = Math.asin(THREE.MathUtils.clamp(hy / ROOM_RADIUS, -1, 1)); // 纬度
  const v = 0.5 - lat / LAT_SPAN;
  headPoint = { x: u * VW, y: v * VH };
  if (v < 0 || v > 1) return null; // 看着幕布上方或下方的黑暗
  return { x: u * VW, y: v * VH };
}

function updateGaze(k) {
  const target = headTarget();
  if (!target) { gaze = null; return false; }
  if (!gaze) gaze = { ...target };
  const f = 1 - Math.pow(1 - SMOOTH, k); // 帧率无关的平滑
  gaze.x = wrapX(gaze.x + wrapDX(target.x - gaze.x) * f); // 跨过接缝时走近路，不会绕一整圈
  gaze.y += (target.y - gaze.y) * f;
  return true;
}

// 开场控制：进入 VR 之前不开洞；进入后等 START_DELAY 再开始
let readyAt = Infinity;     // 从什么时候开始检测注视（Infinity = 还没开始）
let firstHoleDone = false;  // 第一个洞出现过没有
let xrSupported = false;    // 这台设备能不能进 VR（Quest 能，电脑一般不能）
navigator.xr?.isSessionSupported("immersive-vr").then((s) => (xrSupported = s)).catch(() => {});

function resetHoles() {
  holes = [];
  fix = null;
  activeHole = null;
  gaze = null;
  firstHoleDone = false;
}

// 凝视检测：在 FIX_RADIUS 内停留超过 DWELL_TIME 才开洞（和电脑版一致）
function updateFixation(hasGaze, now) {
  if (!hasGaze || now < readyAt) { fix = null; activeHole = null; return; }

  if (!fix || Math.hypot(wrapDX(gaze.x - fix.x), gaze.y - fix.y) > FIX_RADIUS) {
    fix = { x: gaze.x, y: gaze.y, start: now, n: 1 };
    activeHole = null;
    return;
  }
  fix.n++;
  fix.x = wrapX(fix.x + wrapDX(gaze.x - fix.x) / fix.n);
  fix.y += (gaze.y - fix.y) / fix.n;

  const dwell = firstHoleDone ? DWELL_TIME : FIRST_DWELL_TIME; // 第一个洞要看得久一点
  if (!activeHole && now - fix.start > dwell) {
    activeHole = holes.find((h) => Math.hypot(wrapDX(h.x - fix.x), h.y - fix.y) < FIX_RADIUS);
    if (!activeHole) {
      activeHole = { x: fix.x, y: fix.y, open: 0 };
      holes.push(activeHole);
    }
    firstHoleDone = true;
  }
}

function updateHoles(k) {
  for (const h of holes) {
    if (h === activeHole) h.open = Math.min(1, h.open + OPEN_SPEED * k);
    else h.open -= FADE_SPEED * k;
  }
  holes = holes.filter((h) => h.open > 0);

  // 超过着色器上限时，保留张得最开的
  let list = holes;
  if (list.length > MAX_HOLES) list = [...holes].sort((a, b) => b.open - a.open).slice(0, MAX_HOLES);
  uniforms.uCount.value = list.length;
  list.forEach((h, i) => uniforms.uHoles.value[i].set(h.x, h.y, h.open));
}

// =====================================================
//  声音：显露越多 → 越响（和电脑版同一套算法）
// =====================================================
// 和着色器里一样的显露公式，在 64×36 的网格上取平均
function revealAt(x, y) {
  let remain = 1;
  for (const h of holes) {
    const a = h.open * h.open * (3 - 2 * h.open);
    const r = HOLE_RADIUS * (0.6 + 0.4 * a);
    const d = Math.hypot(wrapDX(x - h.x), y - h.y) / r;
    if (d >= 1) continue;
    const cut = d < 0.4 ? a + (0.7 * a - a) * (d / 0.4) : 0.7 * a * (1 - (d - 0.4) / 0.6);
    remain *= 1 - cut;
  }
  return 1 - remain;
}

function measureReveal() {
  if (!holes.length) return 0;
  const GW = 64, GH = 36;
  const x0 = headPoint.x - LISTEN_W / 2, y0 = headPoint.y - LISTEN_H / 2;
  let sum = 0;
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const x = wrapX(x0 + ((i + 0.5) / GW) * LISTEN_W); // 水平方向绕一圈
      const y = y0 + ((j + 0.5) / GH) * LISTEN_H;
      if (y >= 0 && y <= VH) sum += revealAt(x, y); // 幕布上下是黑的，不算
    }
  return sum / (GW * GH);
}

function updateVolume() {
  let target = 0;
  if (audioUnlocked) {
    // 门外整个世界都露出来了，按"露出的比例"算的音量也跟着变大
    const shown = revealAmount + (1 - revealAmount) * storm * STORM_REVEAL;
    const v = Math.min(1, Math.max(0, shown * VOLUME_GAIN));
    target = Math.pow(v, VOLUME_CURVE) * MAX_VOLUME;
  }
  currentVolume += (target - currentVolume) * VOLUME_SMOOTH;
  if (currentVolume < 0.001) currentVolume = 0;
  const loud = 1 + storm * (STORM_LOUDNESS - 1); // 门外：原声放大几倍
  if (gainNode) gainNode.gain.value = currentVolume * BOOST * loud;
  else video.volume = Math.min(1, currentVolume * loud);
  if (stormGain) stormGain.gain.value = storm * STORM_VOLUME;
}

// =====================================================
//  安全屋 / 风暴：离起点多远 → 0（屋内）~ 1（门外）
// =====================================================
let storm = 0;
let stormGain = null;
let distFromCenter = 0;
const _sp = new THREE.Vector3();

function updateStorm(dt, now) {
  (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera).getWorldPosition(_sp);
  distFromCenter = Math.hypot(_sp.x, _sp.z);
  // 红圈以内一点都不受影响；跨出红圈后在 SAFE_TRANSITION 米内逐渐变成完全的风暴
  let target = THREE.MathUtils.smoothstep(distFromCenter, SAFE_RADIUS, SAFE_RADIUS + SAFE_TRANSITION);
  if (now < readyAt) target = 0; // 开场等待时不触发
  const f = 1 - Math.exp(-(dt / 1000) / (STORM_SMOOTH / 3)); // 帧率无关的时间平滑
  storm += (target - storm) * f;
  if (storm < 0.001) storm = 0;
  uniforms.uStorm.value = storm;
}

// 暴风雨声：用缓冲循环播放，接缝处精确到采样，不会有空隙
function loadStormSound(limiter) {
  stormGain = audioCtx.createGain();
  stormGain.gain.value = 0;
  stormGain.connect(limiter);
  fetch(STORM_SOUND)
    .then((r) => r.arrayBuffer())
    .then((data) => audioCtx.decodeAudioData(data))
    .then((buf) => {
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(stormGain);
      src.start();
    })
    .catch((e) => (audioError = "storm sound: " + e));
}

// =====================================================
//  环绕声：声音从各个洞的方向传来，转头时方向跟着变
//
//  视频声音 ─┬─ 原立体声（1 - SPATIAL_AMOUNT）──────────────┐
//            └─ 每个洞一路：音量 → HRTF 定位到洞的位置 ──────┤
//                                                          ↓
//              总音量（随露出面积变化）─┬─ 干声 ──────────┐
//                                       └─ 混响 ──────────┤→ 防破音压缩器 → 扬声器
// =====================================================
let voices = [];          // [{g: 音量, p: 定位器}]
let voiceOwner = [];      // 每一路现在属于哪个洞

function buildAudioGraph(source) {
  gainNode = audioCtx.createGain(); // 总音量
  gainNode.gain.value = 0;

  const limiter = audioCtx.createDynamicsCompressor(); // 防止破音
  limiter.threshold.value = -6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  limiter.connect(audioCtx.destination);
  loadStormSound(limiter); // 门外的暴风雨声，平时音量为 0

  // 干声 + 混响
  const dry = audioCtx.createGain();
  dry.gain.value = 1 - REVERB_MIX;
  const wet = audioCtx.createGain();
  wet.gain.value = REVERB_MIX;
  const reverb = audioCtx.createConvolver();
  reverb.buffer = makeImpulse(REVERB_TIME);
  gainNode.connect(dry).connect(limiter);
  gainNode.connect(reverb).connect(wet).connect(limiter);

  // 原来的立体声（保留一点，让声音不至于太"点状"）
  const direct = audioCtx.createGain();
  direct.gain.value = 1 - SPATIAL_AMOUNT;
  source.connect(direct).connect(gainNode);

  // 有方向的几路
  for (let i = 0; i < SPATIAL_VOICES; i++) {
    const g = audioCtx.createGain();
    g.gain.value = 0;
    const p = audioCtx.createPanner();
    p.panningModel = "HRTF";          // 模拟人耳，能听出前后左右
    p.distanceModel = "inverse";      // 离洞越近声音越大
    p.refDistance = 1;                // 1 米以内不再变大
    p.rolloffFactor = DISTANCE_ROLLOFF;
    source.connect(g).connect(p).connect(gainNode);
    voices.push({ g, p });
    voiceOwner.push(null);
  }
}

// 人工混响：左右声道各一段逐渐衰减的噪声
function makeImpulse(seconds) {
  const rate = audioCtx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = audioCtx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

// 洞在虚拟画布上的位置 → 球幕上的 3D 坐标（米）
function holeTo3D(h) {
  const lon = (h.x / VW - 0.5) * THETA;
  const lat = (0.5 - h.y / VH) * LAT_SPAN;
  return [
    ROOM_RADIUS * Math.cos(lat) * Math.sin(lon),
    ROOM_RADIUS * Math.sin(lat) + PANEL_CENTER_Y,
    -ROOM_RADIUS * Math.cos(lat) * Math.cos(lon),
  ];
}

// 站在中心时，距离衰减会让声音变小（离幕布 ROOM_RADIUS 米）；乘回来，让中心的音量和以前一样，走近才变大
const DISTANCE_COMP = 1 + DISTANCE_ROLLOFF * (ROOM_RADIUS - 1);

function setParam(param, value, setter) {
  if (param) param.value = value;
  else setter();
}

const _lp = new THREE.Vector3(), _lf = new THREE.Vector3(), _lu = new THREE.Vector3();
const _lq = new THREE.Quaternion();

function updateSpatial() {
  if (!audioCtx || !voices.length) return;

  // 1. 听者 = 观众的头
  const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  cam.getWorldPosition(_lp);
  cam.getWorldDirection(_lf);
  _lu.set(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(_lq));
  const L = audioCtx.listener;
  if (L.positionX) {
    L.positionX.value = _lp.x; L.positionY.value = _lp.y; L.positionZ.value = _lp.z;
    L.forwardX.value = _lf.x; L.forwardY.value = _lf.y; L.forwardZ.value = _lf.z;
    L.upX.value = _lu.x; L.upY.value = _lu.y; L.upZ.value = _lu.z;
  } else {
    L.setPosition(_lp.x, _lp.y, _lp.z);
    L.setOrientation(_lf.x, _lf.y, _lf.z, _lu.x, _lu.y, _lu.z);
  }

  // 2. 开得最大的几个洞各占一路，按洞的大小分配音量
  const weighted = holes
    .map((h) => {
      const a = h.open * h.open * (3 - 2 * h.open);
      const r = HOLE_RADIUS * (0.6 + 0.4 * a);
      return { h, w: a * r * r };
    })
    .sort((a, b) => b.w - a.w)
    .slice(0, SPATIAL_VOICES);
  const top = new Map(weighted.map((it) => [it.h, it.w]));
  const total = weighted.reduce((s, it) => s + it.w, 0) || 1;

  // 已经有一路的洞继续用原来那一路（避免声音位置乱跳），新洞占空着的
  voiceOwner = voiceOwner.map((o) => (o && top.has(o) ? o : null));
  for (const it of weighted) {
    if (voiceOwner.includes(it.h)) continue;
    const free = voiceOwner.indexOf(null);
    if (free >= 0) voiceOwner[free] = it.h;
  }

  const t = audioCtx.currentTime;
  voices.forEach((v, i) => {
    const h = voiceOwner[i];
    const target = h ? (SPATIAL_AMOUNT * DISTANCE_COMP * top.get(h)) / total : 0;
    v.g.gain.setTargetAtTime(target, t, 0.1);
    if (h) {
      const [x, y, z] = holeTo3D(h);
      setParam(v.p.positionX, x, () => v.p.setPosition(x, y, z));
      if (v.p.positionY) { v.p.positionY.value = y; v.p.positionZ.value = z; }
    }
  });
}

// 浏览器要求：有声音的播放必须由用户操作触发。
// Quest 浏览器里手柄光线的"按下"不一定算用户操作，所以每次点击、松开、按扳机都再试一次，
// 直到音频真正运行起来为止（之前只试一次，失败了就一直没声音）。
let audioError = "";
function unlockAudio() {
  // 第一次：搭好声音线路（见 buildAudioGraph）
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      buildAudioGraph(audioCtx.createMediaElementSource(video));
      video.volume = 1; // 视频元素保持满音量，大小交给增益节点
      audioCtx.onstatechange = () => { audioUnlocked = audioCtx.state === "running"; };
    } catch (e) {
      console.warn("Web Audio 不可用，退回普通音量控制", e);
      audioError = String(e);
      audioCtx = null;
      gainNode = null;
    }
  }

  // 每次：唤醒音频引擎 + 取消静音
  if (audioCtx && audioCtx.state !== "running") {
    audioCtx.resume().catch((e) => (audioError = String(e)));
  }
  if (video.muted) {
    video.muted = false;
    video.play().catch((e) => {
      // 浏览器不允许有声播放：先静音继续放画面，下次操作再试
      audioError = String(e);
      video.muted = true;
      video.play().catch(() => {});
    });
  } else if (video.paused) {
    video.play().catch(() => {});
  }
  audioUnlocked = audioCtx ? audioCtx.state === "running" : !video.muted;
}
for (const type of ["pointerdown", "pointerup", "click", "touchend", "keydown"]) {
  window.addEventListener(type, unlockAudio);
}

renderer.xr.addEventListener("sessionstart", () => {
  document.getElementById("intro").style.display = "none";
  resetHoles();                                   // 清掉进 VR 前的一切
  readyAt = performance.now() + START_DELAY;      // 等画面稳定后才开始检测注视
  unlockAudio();
  // 在 VR 里按扳机 / 侧握键也算用户操作，再试一次开声音
  const session = renderer.xr.getSession();
  session.addEventListener("select", unlockAudio);
  session.addEventListener("squeeze", unlockAudio);
});
renderer.xr.addEventListener("sessionend", () => {
  document.getElementById("intro").style.display = "";
  resetHoles();
  readyAt = Infinity; // 回到网页后不再开洞，下次进 VR 重新开始
});

// =====================================================
//  电脑上调试：拖动环顾四周，D 显示数值
// =====================================================
let dragging = false, lastX = 0, lastY = 0;
renderer.domElement.addEventListener("pointerdown", (e) => {
  dragging = true; lastX = e.clientX; lastY = e.clientY;
  // 电脑上（不能进 VR）：第一次拖动后才开始检测注视，方便调试
  if (!xrSupported && readyAt === Infinity) readyAt = performance.now();
});
window.addEventListener("pointerup", () => (dragging = false));
window.addEventListener("pointermove", (e) => {
  if (!dragging || renderer.xr.isPresenting) return;
  camera.rotation.y += (e.clientX - lastX) * 0.004;
  camera.rotation.x += (e.clientY - lastY) * 0.004;
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x, -1.4, 1.4);
  lastX = e.clientX; lastY = e.clientY;
});
// W A S D 在电脑上模拟走动（D 同时开关调试面板，所以往右走用方向键 →）
const keysDown = new Set();
window.addEventListener("keydown", (e) => {
  keysDown.add(e.key.toLowerCase());
  if (e.key === "d" || e.key === "D") {
    showDebug = !showDebug;
    document.getElementById("debug").style.display = showDebug ? "block" : "none";
  }
});
window.addEventListener("keyup", (e) => keysDown.delete(e.key.toLowerCase()));

const _fwd = new THREE.Vector3(), _right = new THREE.Vector3();
function desktopWalk(dt) {
  if (renderer.xr.isPresenting || !keysDown.size) return;
  const speed = 1.2 * (dt / 1000); // 米/秒，大约是慢慢走的速度
  camera.getWorldDirection(_fwd);
  _fwd.y = 0;
  _fwd.normalize();
  _right.set(-_fwd.z, 0, _fwd.x);
  if (keysDown.has("w") || keysDown.has("arrowup")) camera.position.addScaledVector(_fwd, speed);
  if (keysDown.has("s") || keysDown.has("arrowdown")) camera.position.addScaledVector(_fwd, -speed);
  if (keysDown.has("a") || keysDown.has("arrowleft")) camera.position.addScaledVector(_right, -speed);
  if (keysDown.has("arrowright")) camera.position.addScaledVector(_right, speed);
  // 不能走出幕布
  const r = Math.hypot(camera.position.x, camera.position.z), max = ROOM_RADIUS - 0.3;
  if (r > max) { camera.position.x *= max / r; camera.position.z *= max / r; }
}
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 调试信息：声音卡在哪一步，一看便知
const _dp = new THREE.Vector3();
function debugLines() {
  (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera).getWorldPosition(_dp);
  const g = gaze ? `${Math.round(gaze.x)}, ${Math.round(gaze.y)}` : "off panel";
  return [
    `${VERSION}   fps: ${Math.round(fps)}   scale: ${RENDER_SCALE}   gaze: ${g}   holes: ${holes.length}   ` +
      (performance.now() < readyAt ? "waiting" : firstHoleDone ? "running" : "first hole..."),
    `audio: ${audioCtx ? audioCtx.state : "not started"}   video: ${video.muted ? "MUTED" : "unmuted"}, ` +
      `${video.paused ? "PAUSED" : "playing"} ${video.currentTime.toFixed(1)}s`,
    `reveal: ${(revealAmount * 100).toFixed(1)}%   volume: ${currentVolume.toFixed(2)}   ` +
      `gain: ${gainNode ? gainNode.gain.value.toFixed(2) : "off"}   ` +
      `voices: ${voiceOwner.filter(Boolean).length}/${SPATIAL_VOICES}`,
    `from center: ${distFromCenter.toFixed(2)} m   red circle: ${SAFE_RADIUS} m   ` +
      `${storm < 0.5 ? "INSIDE (safe house)" : "OUTSIDE (storm)"}  storm: ${storm.toFixed(2)}`,
    audioError ? `error: ${audioError.slice(0, 80)}` : "",
  ];
}

function drawDebug() {
  document.getElementById("debug").textContent = debugLines().join("\n");
}

// VR 里的调试面板：只有网址后面加 ?debug 才会出现（平时什么都不显示）
const VR_DEBUG = new URLSearchParams(location.search).has("debug");
let hudCtx = null, hudTex = null;
if (VR_DEBUG) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 320;
  hudCtx = c.getContext("2d");
  hudTex = new THREE.CanvasTexture(c);
  hudTex.colorSpace = THREE.SRGBColorSpace;
  const hud = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.25),
    new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false })
  );
  hud.position.set(0, -0.3, -1.2); // 视野正下方，跟着头走
  hud.renderOrder = 999;
  camera.add(hud);
  scene.add(camera);
}

function drawHud() {
  hudCtx.clearRect(0, 0, 1024, 320);
  hudCtx.fillStyle = "rgba(0,0,0,0.6)";
  hudCtx.fillRect(0, 0, 1024, 320);
  hudCtx.fillStyle = "#fff";
  hudCtx.font = "28px monospace";
  debugLines().forEach((line, i) => hudCtx.fillText(line, 20, 50 + i * 56));
  hudTex.needsUpdate = true;
}

// =====================================================
//  主循环
// =====================================================
let lastTime = performance.now();
let frame = 0;
let fps = 0;            // 实际帧率（Quest 2 应该是 72 左右，明显低于这个就是在掉帧）
let grainClock = 0;     // 颗粒的"时钟"，速度随屋内 / 门外变化，不会跳

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = now - lastTime;
  const k = Math.min(dt / (1000 / 60), 4); // 相对 60fps 的帧数，保证不同刷新率下速度一致
  lastTime = now;
  if (dt > 0) fps += (1000 / dt - fps) * 0.05;

  desktopWalk(Math.min(dt, 100));
  updateStorm(Math.min(dt, 100), now);
  updateFixation(updateGaze(k), now);
  updateHoles(k);

  if (frame++ % 3 === 0) revealAmount = measureReveal();
  updateVolume();
  updateSpatial();

  const grainFps = GRAIN_FPS + (STORM_GRAIN_FPS - GRAIN_FPS) * storm; // 门外噪点跳得更快
  grainClock += (dt / 1000) * grainFps;
  uniforms.uFrame.value = Math.floor(grainClock) % 1000;
  if (showDebug) drawDebug();
  if (VR_DEBUG && frame % 10 === 0) drawHud();

  // 视频新的一帧先单独上传到显卡，不挤在左眼的渲染过程里
  if (renderer.initTexture) renderer.initTexture(videoTex);
  renderer.render(scene, camera);
});

// 调试用：在浏览器控制台里可以访问 window.unsym
window.unsym = { get holes() { return holes; }, get gaze() { return gaze; }, camera, video };
