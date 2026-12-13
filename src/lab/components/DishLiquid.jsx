import { useEffect, useRef } from 'react'
import * as THREE from 'three'

/* ==========================================================
   RF-01 / DISH LIQUID — 리디자인 STEP 3
   페트리 접시 안의 두 액체.
   - 큰 액체 = 서예온: 제멋대로 흐르고, 이비 방울과 커서를 비켜 감
   - 작은 초록 방울 = 이비: 예측할 수 없게 돌아다니고, 커서 쪽으로 조금 다가옴
   LiquidFrame.jsx(옛 히어로용)에서 가져와 네모 벽 → 둥근 벽으로 바꾼 것.
   접시 바닥 격자도 셰이더가 직접 그림 (액체 밖은 그대로, 안은 굴절)
   ========================================================== */

/* ──────────────────────────────────────────────
   조절용 값 (액체 느낌은 여기서만 고치면 됨)
   ────────────────────────────────────────────── */
const CONFIG = {
  speed: 0.14,            // 액체가 움직이는 속도 (바닥에 놓인 접시처럼 느리게)
  maxDpr: 2,              // 화질 상한 (PC)
  maxDprMobile: 1.5,      // 화질 상한 (폰)

  wallInset: 11,          // 접시 테두리 ~ 액체 벽 거리 (px, observation.css의 rim과 맞춤)

  // 예온 액체 모양 (접시 반지름 기준 비율)
  blobSize: 0.27,         // 방울 크기
  blobShrink: 0.025,      // 방울마다 작아지는 정도
  blobMerge: 0.32,        // 녹아 붙는 정도
  blobRange: 0.42,        // 움직이는 범위

  // 유리 느낌
  rim: 0.3,               // 윤곽선 진하기
  edge: 0.1,              // 가장자리 진해지는 정도
  edgeWidth: 12,          // 가장자리 띠 폭 (px). 작을수록 얇게 깔린 액체
  spec: 0.32,             // 하이라이트 세기
  specSharp: 14,          // 하이라이트 날카로움 (클수록 가늘게)

  // 굴절
  refract: 7,             // 가장자리에서 휘는 정도 (px)
  zoom: 0.985,            // 가운데 확대 (1 = 확대 없음)

  // 바닥 격자 (px)
  gridCells: 6,           // 가운데~벽 사이 잔 격자 칸 수 (접시 크기에 맞춰 늘고 줄어듦)
  gridMajorEvery: 4,      // 잔 격자 몇 칸마다 굵은 선

  // 이비 방울
  dropSize: 0.075,        // 크기 (접시 반지름 기준)
  dropMagnify: 0.8,       // 안쪽 확대 (작을수록 크게 확대)
  dropPace: [2600, 7000], // 다음 목적지를 고르는 간격 (ms, 최소·최대)
  dropCuriosity: 0.3,     // 커서 쪽으로 다가오는 정도 (0 = 무시)

  // 커서 (끈적한 느낌)
  mouseRadius: 0.11,      // 커서 자리에 파이는 구멍 크기
  mousePush: 0.07,        // 구멍 둘레 액체가 바깥으로 밀려 볼록해지는 정도
  mouseFollow: 3.7,       // 구멍이 커서를 따라가는 빠르기 (작을수록 늦게 = 끈적)
  mouseHeal: 1.25,         // 지나간 자리가 다시 메워지는 빠르기 (작을수록 길게 끌림)
  mouseIn: 2.2,           // 커서가 들어왔을 때 구멍이 생기는 빠르기

  // 이스터에그 (STEP 7-③)
  nearGap: 3,             // 이비 방울 가장자리 ~ 예온 액체 거리가 이보다 가까우면 "닿음" (px)
  flashCooldown: 20000,   // DEVIATION 깜빡임 뒤 쉬는 시간 (ms)
  flashChance: 0.5,       // 닿을 때마다 깜빡일 확률 (자주 보이면 들킴)
  idleAfter: 60000,       // 이만큼 아무것도 안 건드리면 이비가 예온에게 다가감 (ms)
  idleFollow: 0.6,        // 다가가는 빠르기 (작을수록 천천히)

  // 다른 페이지 뒤에 깔렸을 때
  behindFps: 24,          // 초당 그리는 횟수 (메인은 화면 주사율 그대로)
}

const rgb = (r, g, b) => new THREE.Vector3(r / 255, g / 255, b / 255)
const sminJs = (a, b, k) => {
  const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (b - a)) / k))
  return b + (a - b) * h - k * h * (1 - h)
}

/* 셰이더의 예온 액체 모양을 JS로 옮긴 것 (커서가 액체 위인지 판정용).
   커서 구멍·밀림은 빼고 "원래 액체가 있는 자리"로 판정함
   x, y: 접시 가운데 기준 px (y는 위쪽이 +) / R: 벽 반지름 px */
function liquidAt(x, y, t, R) {
  let d = 1e5
  for (let i = 0; i < 5; i++) {
    const cx = Math.sin(t * (0.7 + i * 0.13) + i * 1.7) * R * CONFIG.blobRange
    const cy = Math.cos(t * (0.6 + i * 0.11) + i * 2.3) * R * CONFIG.blobRange
    const r = R * (CONFIG.blobSize - i * CONFIG.blobShrink)
    d = sminJs(d, Math.hypot(x - cx, y - cy) - r, R * CONFIG.blobMerge)
  }
  return Math.max(d, Math.hypot(x, y) - R)
}
const rand = (a, b) => a + Math.random() * (b - a)
const introOn = () => document.documentElement.classList.contains('rf-intro-active')

/* ── 셰이더 ── */
const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const FRAG = /* glsl */ `
uniform vec2 uRes;
uniform float uTime;
uniform float uDpr;
uniform float uWallR;     // 둥근 벽 반지름 (버퍼 px)
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uEvie;
uniform sampler2D uFloor; // 접시 바닥 격자
uniform vec3 uBlob;       // size, shrink, merge
uniform float uRange;
uniform vec3 uLook;       // rim, edge, spec
uniform vec2 uLook2;      // edgeWidth(px), specSharp
uniform float uRefract;
uniform float uZoom;
uniform vec2 uMouse;       // 구멍 앞쪽 (커서를 늦게 따라감)
uniform vec2 uMouseTail;   // 구멍 뒤쪽 (더 늦게 따라감 → 지나간 자리가 천천히 메워짐)
uniform float uMousePush;
uniform float uMouseAmt;
uniform float uMouseR;
uniform vec3 uDrop;       // x, y, radius
uniform float uDropGap;   // 예온 액체가 이비 방울을 비켜 가는 틈 (px). 방치 중 닿을 때는 0에 가까워짐
uniform float uDropMag;

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float smax(float a, float b, float k) {
  return -smin(-a, -b, k);
}
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
  return length(pa - ba * t);
}
vec4 over(vec4 top, vec4 base) {
  return top + base * (1.0 - top.a);
}

// 예온 액체
float liquid(vec2 p) {
  vec2 h = uRes * 0.5;
  float s = uWallR;
  float d = 1e5;

  // 커서 둘레의 액체를 바깥으로 살짝 밀어냄 (부피가 옆으로 몰려 볼록해짐)
  vec2 pw = p;
  if (uMouseAmt > 0.001) {
    vec2 aw = p - uMouse;
    float la = length(aw);
    float rr = s * uMouseR * 2.4;
    float f = exp(-(la * la) / (rr * rr));
    pw -= (la > 1e-3 ? aw / la : vec2(0.0)) * f * s * uMousePush * uMouseAmt;
  }
  vec2 q = pw - h;

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 o = vec2(
      sin(uTime * (0.70 + fi * 0.13) + fi * 1.7),
      cos(uTime * (0.60 + fi * 0.11) + fi * 2.3)
    );
    vec2 c = o * s * uRange;
    float r = s * (uBlob.x - fi * uBlob.y);
    d = smin(d, length(q - c) - r, s * uBlob.z);
  }

  // 커서가 다가오면 밀려남
  if (uMouseAmt > 0.001) {
    float m = sdSeg(p, uMouseTail, uMouse) - s * uMouseR * uMouseAmt;
    d = smax(d, -m, s * 0.16 * uMouseAmt + 0.001);
  }

  // 이비 방울을 비켜서 흐름
  float dd = length(p - uDrop.xy) - uDrop.z - uDropGap * uDpr;
  d = smax(d, -dd, s * 0.10);

  // 둥근 접시 벽에 갇힘
  float wall = length(p - h) - uWallR;
  return smax(d, wall, s * 0.05);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 h = uRes * 0.5;
  float aa = uDpr;
  vec2 L = normalize(vec2(-0.55, 0.85));

  /* ── 접시 바닥 (액체 밖에서 보이는 그대로의 격자) ── */
  float fa = texture2D(uFloor, p / uRes).a;
  vec4 col = vec4(uInk * fa, fa);

  /* ── 예온 액체 ── */
  float d = liquid(p);
  if (d < 4.0 * uDpr) {
    float e = 1.5 * uDpr;
    vec2 g = vec2(
      liquid(p + vec2(e, 0.0)) - liquid(p - vec2(e, 0.0)),
      liquid(p + vec2(0.0, e)) - liquid(p - vec2(0.0, e))
    );
    vec2 n = length(g) > 1e-4 ? normalize(g) : vec2(0.0);

    float inside = 1.0 - smoothstep(-aa, aa, d);
    float depth = clamp(-d / (uLook2.x * uDpr), 0.0, 1.0);
    float edge = (1.0 - depth) * inside;

    // 굴절: 가운데는 살짝 확대, 가장자리는 크게 휨
    float bend = (1.0 - depth) * (1.0 - depth);
    vec2 sp = h + (p - h) * uZoom + n * uRefract * uDpr * bend;
    float ta = texture2D(uFloor, sp / uRes).a;

    vec3 glass = mix(uPaper, uEvie, 0.06);
    vec3 body = mix(glass, uInk, ta);
    vec4 lc = vec4(body * inside, inside);

    float ea = edge * edge * uLook.y;
    lc = over(vec4(uInk * ea, ea) * inside, lc);

    float spec = pow(max(dot(n, L), 0.0), uLook2.y) * smoothstep(0.3, 0.9, edge) * inside;
    float sa = spec * uLook.z;
    lc = over(vec4(vec3(sa), sa), lc);

    float line = 1.0 - smoothstep(0.35 * uDpr, 1.25 * uDpr, abs(d));
    float la = line * uLook.x;
    lc = over(vec4(uInk * la, la), lc);

    col = over(lc, col);
  }

  /* ── 이비 방울 ── */
  vec2 rel = p - uDrop.xy;
  float rl = length(rel);
  float ang = rl > 1e-4 ? atan(rel.y, rel.x) : 0.0;
  float wob = sin(ang * 3.0 + uTime * 8.0) * uDrop.z * 0.03;   // 살짝 출렁임
  float dd = rl - uDrop.z - wob;

  if (dd < 2.0 * uDpr) {
    vec2 gn = rl > 1e-4 ? rel / rl : vec2(0.0);
    float din = 1.0 - smoothstep(-aa, aa, dd);
    float dep = clamp(-dd / uDrop.z, 0.0, 1.0);
    float rimE = pow(1.0 - dep, 4.0);

    // 렌즈처럼 크게 확대
    vec2 sp2 = uDrop.xy + rel * uDropMag;
    float ta2 = texture2D(uFloor, sp2 / uRes).a;

    vec3 tint = mix(uPaper, uEvie, 0.5);
    vec3 dc = mix(tint, uInk, ta2 * 0.9);
    dc = mix(dc, uEvie * 0.8, rimE * 0.45);
    float spec2 = pow(max(dot(gn, L), 0.0), uLook2.y) * rimE;
    dc = mix(dc, vec3(1.0), spec2 * uLook.z * 1.4);
    col = over(vec4(dc * din, din), col);

    float l2 = 1.0 - smoothstep(0.35 * uDpr, 1.25 * uDpr, abs(dd));
    float la2 = l2 * uLook.x;
    col = over(vec4(uInk * la2, la2), col);
  }

  gl_FragColor = col;
}
`

/* onHover(id | null): 커서가 올라간 액체가 바뀔 때만 불림 ('yeon' | 'evie' | null) */
/* active: 메인에서 직접 관찰 중일 때만 true. false면 커서를 무시하고 혼자 떠다니며 프레임도 낮춤 */
/* onDeviation('flash' | 'hold' | null): 이비 방울이 예온 액체에 닿을 때 (이스터에그)
   'flash' = 잠깐 닿음 (한 번만 불림) / 'hold' = 방치 중 닿아 있음 → 떨어지면 null */
export default function DishLiquid({ onHover, onDeviation, active = true }) {
  const canvasRef = useRef(null)
  const hoverRef = useRef(onHover)
  hoverRef.current = onHover
  const devRef = useRef(onDeviation)
  devRef.current = onDeviation
  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => {
    const canvas = canvasRef.current
    const box = canvas.parentElement          // .rf-dish (정사각형)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const coarse = window.matchMedia('(pointer: coarse)').matches
    // ?lab&egg=idle → 방치 판정을 5초로 (테스트용)
    const idleAfter = /[?&]egg=idle\b/.test(window.location.search) ? 5000 : CONFIG.idleAfter
    let disposed = false   // 지워진 뒤에는 아무것도 그리지 않도록

    /* ── WebGL 준비 (실패하면 빈 접시만) ── */
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
      })
    } catch (err) {
      console.warn('[RF-01] WebGL unavailable:', err)
      box.classList.add('is-fallback')
      return
    }
    renderer.setClearColor(0x000000, 0)

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    /* ── 접시 바닥 그림판 ── */
    const floorCanvas = document.createElement('canvas')
    floorCanvas.width = 2
    floorCanvas.height = 2
    const fctx = floorCanvas.getContext('2d')
    /* three.js는 첫 업로드 때 텍스처 크기를 고정함 (texStorage2D).
       그래서 접시 크기가 바뀌면 그림판만 키우면 안 되고 텍스처를 새로 만들어야 함
       (안 그러면 격자 일부가 비어 보임) */
    const makeTexture = () => {
      const t = new THREE.CanvasTexture(floorCanvas)
      t.minFilter = THREE.LinearFilter
      t.magFilter = THREE.LinearFilter
      t.generateMipmaps = false
      return t
    }
    let texture = makeTexture()

    const uniforms = {
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: rand(0, 40) },      // 들어올 때마다 다른 모양에서 시작
      uDpr: { value: 1 },
      uWallR: { value: 1 },
      uInk: { value: rgb(31, 77, 63) },
      uPaper: { value: rgb(242, 245, 241) },
      uEvie: { value: rgb(140, 214, 176) },
      uFloor: { value: texture },
      uBlob: { value: new THREE.Vector3(CONFIG.blobSize, CONFIG.blobShrink, CONFIG.blobMerge) },
      uRange: { value: CONFIG.blobRange },
      uLook: { value: new THREE.Vector3(CONFIG.rim, CONFIG.edge, CONFIG.spec) },
      uLook2: { value: new THREE.Vector2(CONFIG.edgeWidth, CONFIG.specSharp) },
      uRefract: { value: CONFIG.refract },
      uZoom: { value: CONFIG.zoom },
      uMouse: { value: new THREE.Vector2(-1e4, -1e4) },
      uMouseAmt: { value: 0 },
      uMouseR: { value: CONFIG.mouseRadius },
      uMouseTail: { value: new THREE.Vector2(-1e4, -1e4) },
      uMousePush: { value: CONFIG.mousePush },
      uDrop: { value: new THREE.Vector3(-1e4, -1e4, 0) },
      uDropGap: { value: 6 },
      uDropMag: { value: CONFIG.dropMagnify },
    }

    const geometry = new THREE.PlaneGeometry(2, 2)
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    })
    scene.add(new THREE.Mesh(geometry, material))

    const bufferSize = new THREE.Vector2()
    const render = () => renderer.render(scene, camera)

    /* ── 접시 바닥: 가운데 기준 격자 (둥근 벽 안쪽만) ── */
    const drawFloor = () => {
      const bw = bufferSize.x
      const bh = bufferSize.y
      if (!bw || !bh) return
      if (floorCanvas.width !== bw || floorCanvas.height !== bh) {
        floorCanvas.width = bw
        floorCanvas.height = bh
        texture.dispose()
        texture = makeTexture()
        uniforms.uFloor.value = texture
      }
      const dpr = uniforms.uDpr.value
      const W = bw / dpr
      const H = bh / dpr
      const cx = W / 2
      const cy = H / 2
      const R = Math.min(W, H) / 2 - CONFIG.wallInset

      fctx.save()
      fctx.clearRect(0, 0, bw, bh)
      fctx.scale(dpr, dpr)
      fctx.beginPath()
      fctx.arc(cx, cy, R, 0, Math.PI * 2)
      fctx.clip()
      fctx.fillStyle = '#000'

      // 잔 격자 + 굵은 격자 (가운데에서 바깥으로)
      const cell = R / CONFIG.gridCells
      const n = CONFIG.gridCells
      const every = CONFIG.gridMajorEvery
      for (let i = -n; i <= n; i++) {
        const major = i % every === 0
        fctx.globalAlpha = i === 0 ? 0.28 : major ? 0.2 : 0.1
        const o = i * cell
        fctx.fillRect(cx + o - 0.5, cy - R, 1, R * 2)
        fctx.fillRect(cx - R, cy + o - 0.5, R * 2, 1)
      }
      fctx.restore()
      texture.needsUpdate = true
    }

    /* ── 크기 조정 ── */
    const resize = () => {
      const w = box.clientWidth
      const h = box.clientHeight
      if (!w || !h) return
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        coarse ? CONFIG.maxDprMobile : CONFIG.maxDpr,
      )
      renderer.setPixelRatio(dpr)
      renderer.setSize(w, h, false)
      renderer.getDrawingBufferSize(bufferSize)
      uniforms.uRes.value.copy(bufferSize)
      uniforms.uDpr.value = dpr
      uniforms.uWallR.value = (Math.min(w, h) / 2 - CONFIG.wallInset) * dpr
      drawFloor()
      render()
    }

    /* ── 커서 (예온의 액체는 밀려남) ── */
    // x,y = 실제 커서 / sx,sy = 구멍 앞쪽 / tx,ty = 구멍 뒤쪽
    const mouse = { x: 0, y: 0, sx: 0, sy: 0, tx: 0, ty: 0, amt: 0, target: 0 }

    const onMove = (e) => {
      if (e.pointerType === 'touch') return
      if (!activeRef.current) {
        mouse.target = 0
        return
      }
      const r = box.getBoundingClientRect()
      const lx = e.clientX - r.left
      const ly = e.clientY - r.top
      // 접시 원 + 여유 60px 안에 있을 때만
      const near = Math.hypot(lx - r.width / 2, ly - r.height / 2) < r.width / 2 + 60
      mouse.target = near ? 1 : 0
      if (near) {
        if (mouse.amt < 0.01) {
          mouse.sx = mouse.tx = lx
          mouse.sy = mouse.ty = ly
        }
        mouse.x = lx
        mouse.y = ly
      }
    }
    const onOut = (e) => {
      if (!e.relatedTarget) mouse.target = 0
    }

    /* 폰: 액체는 손가락에 밀리지 않고, 누른 곳이 어느 액체인지만 봄 → 상태 칩.
       손을 떼면 판정은 바로 끝나고, 뜬 칩은 다른 곳을 누를 때까지 남음
       (폰에선 접시와 패널을 같이 보기 어려워서 칩이 패널 노릇을 함.
        그 사이 액체가 옛 자리로 흘러와도 새 칩이 뜨지 않음) */
    const touch = { on: false, x: 0, y: 0 }
    let holdUntil = 0
    const touchAt = (e) => {
      const r = box.getBoundingClientRect()
      touch.x = e.clientX - r.left
      touch.y = e.clientY - r.top
      touch.on = true
    }
    const onTouch = (e) => {
      if (e.pointerType !== 'touch') return
      if (e.type === 'pointerdown') {
        holdUntil = 0   // 어디든 다시 누르면 남아 있던 칩은 닫힘
        // 시트·링크·버튼을 누른 건 액체 터치가 아님
        if (e.target.closest?.('.rf-panel, a, button, input, textarea')) {
          touch.on = false
          return
        }
        touchAt(e)
        return
      }
      if (e.type === 'pointermove') {
        if (touch.on) touchAt(e)
        return
      }
      // pointerup / pointercancel: 판정은 지금 끝, 떠 있는 칩만 잠깐 유지
      if (!touch.on) return
      touch.on = false
      holdUntil = Infinity
    }

    /* ── 방치 판정: 마지막으로 뭔가 건드린 때 ── */
    let lastInput = performance.now()
    const poke = () => {
      lastInput = performance.now()
    }

    /* ── DEVIATION: 이비 방울이 예온 액체에 닿을 때 ── */
    let touching = false
    let nextFlash = performance.now() + 8000   // 들어오자마자 깜빡이지 않게
    let dev = null
    const setDev = (k) => {
      if (k === dev) return
      dev = k
      devRef.current?.(k)
    }

    /* ── 커서가 어느 액체 위에 있는지 (이비 방울이 먼저) ── */
    let hovered = null
    const setHovered = (id) => {
      if (id === hovered) return
      hovered = id
      hoverRef.current?.(id)
    }
    const checkHover = () => {
      // 인트로 중에는 판정 안 함 (칩·패널 상태가 인트로 위로 튀어나오지 않게)
      if (!activeRef.current || introOn()) {
        holdUntil = 0
        return setHovered(null)
      }
      if (!touch.on && performance.now() < holdUntil) return   // 뗀 뒤 칩 유지 중
      const p = touch.on ? touch : mouse.target >= 1 ? mouse : null
      if (!p) return setHovered(null)
      const W = box.clientWidth
      const H = box.clientHeight
      const dpr = uniforms.uDpr.value
      const [dx, dy, dr] = [drop.x, drop.y, uniforms.uDrop.value.z / dpr]
      // 커서 점이 액체 안에 있을 때만 "위에 있음" (이비는 2px 여유)
      if (Math.hypot(p.x - dx, p.y - dy) < dr + 2) return setHovered('evie')
      const R = Math.min(W, H) / 2 - CONFIG.wallInset
      const d = liquidAt(p.x - W / 2, H / 2 - p.y, uniforms.uTime.value, R)
      setHovered(d < 0 ? 'yeon' : null)
    }

    /* ── 이비 방울 (예측할 수 없게 + 커서 쪽으로 다가옴) ── */
    const drop = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, k: 4, next: 0, ready: false, idle: false }

    // 접시 안 아무 곳 (가운데 기준 반지름 max 안)
    const randomInDish = (cx, cy, max) => {
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * max
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
    }

    const stepDrop = (now, dt) => {
      const W = box.clientWidth
      const H = box.clientHeight
      if (!W || !H) return
      const dpr = uniforms.uDpr.value
      const cx = W / 2
      const cy = H / 2
      const wallR = Math.min(W, H) / 2 - CONFIG.wallInset
      const r = wallR * CONFIG.dropSize * (1 + 0.05 * Math.sin(now * 0.0023))
      const max = wallR - r - 4   // 방울 중심이 갈 수 있는 거리

      // 방치: 메인에서 오래 아무것도 안 건드리면 (관찰자가 없을 때만)
      const watching = activeRef.current && !introOn()
      if (!watching) lastInput = now
      const idle = watching && now - lastInput > idleAfter

      if (!drop.ready) {
        ;[drop.x, drop.y] = randomInDish(cx, cy, max)
        drop.tx = drop.x
        drop.ty = drop.y
        drop.ready = true
      }

      // 예온 액체까지 거리 (+ 액체 쪽 방향) — 접시 가운데 기준, y는 위가 +
      const t = uniforms.uTime.value
      const lx = drop.x - cx
      const ly = cy - drop.y
      const dl = liquidAt(lx, ly, t, wallR)
      const near = dl - r < CONFIG.nearGap

      // 방치가 끝나면 바로 원래대로 돌아다님
      if (drop.idle && !idle) drop.next = 0
      drop.idle = idle

      // 새 목적지: 언제, 어디로, 얼마나 빨리 갈지 매번 무작위
      if (idle) {
        // 예온 액체 표면 쪽으로 (액체가 흘러도 계속 따라감)
        const e = 2
        let gx = liquidAt(lx + e, ly, t, wallR) - liquidAt(lx - e, ly, t, wallR)
        let gy = liquidAt(lx, ly + e, t, wallR) - liquidAt(lx, ly - e, t, wallR)
        const gl = Math.hypot(gx, gy) || 1
        gx /= gl
        gy /= gl
        const go = dl - (r - 2)   // 방울 가장자리가 표면에 살짝 눌리는 자리까지
        drop.tx = cx + lx - gx * go
        drop.ty = cy - (ly - gy * go)
        drop.k = CONFIG.idleFollow
        drop.next = now + rand(...CONFIG.dropPace)
      } else if (now > drop.next) {
        ;[drop.tx, drop.ty] = randomInDish(cx, cy, max)
        drop.k = Math.random() < 0.15 ? rand(7, 11) : rand(1.2, 3)
        drop.next = now + rand(...CONFIG.dropPace)
      }

      let tx = drop.tx
      let ty = drop.ty
      if (hovered === 'evie') {
        // 커서가 닿으면 도망가지 않고 커서 밑에 머묾 (호기심)
        tx = mouse.x
        ty = mouse.y
      } else if (mouse.amt > 0.01) {
        tx += (mouse.sx - tx) * CONFIG.dropCuriosity * mouse.amt
        ty += (mouse.sy - ty) * CONFIG.dropCuriosity * mouse.amt
      }

      // 스프링 (살짝 덜 감쇠해서 멈출 때 출렁임)
      const damp = Math.sqrt(drop.k) * 1.6
      drop.vx += ((tx - drop.x) * drop.k - drop.vx * damp) * dt
      drop.vy += ((ty - drop.y) * drop.k - drop.vy * damp) * dt
      drop.x += drop.vx * dt
      drop.y += drop.vy * dt

      // 접시 벽에 닿으면 안쪽으로 되돌리고, 바깥으로 가던 속도는 없앰
      const dx = drop.x - cx
      const dy = drop.y - cy
      const dist = Math.hypot(dx, dy)
      if (dist > max) {
        const nx = dx / dist
        const ny = dy / dist
        drop.x = cx + nx * max
        drop.y = cy + ny * max
        const out = drop.vx * nx + drop.vy * ny
        if (out > 0) {
          drop.vx -= out * nx
          drop.vy -= out * ny
        }
      }

      uniforms.uDrop.value.set(drop.x * dpr, (H - drop.y) * dpr, r * dpr)

      // 방치 중 닿으면 예온 액체가 덜 비켜 감 (맞닿음)
      const gap = idle && near ? 0.5 : 6
      uniforms.uDropGap.value += (gap - uniforms.uDropGap.value) * Math.min(1, dt * 1.2)

      // DEVIATION: 방치 중 닿아 있으면 유지, 평소엔 닿는 순간 가끔 잠깐
      if (idle && near) setDev('hold')
      else {
        if (dev === 'hold') setDev(null)
        if (watching && near && !touching && now > nextFlash) {
          nextFlash = now + CONFIG.flashCooldown
          if (Math.random() < CONFIG.flashChance) devRef.current?.('flash')
        }
      }
      touching = near
    }

    const stepMouse = (dt) => {
      const dpr = uniforms.uDpr.value
      const H = box.clientHeight
      const ease = (k) => Math.min(1, dt * k)
      if (!activeRef.current) mouse.target = 0
      mouse.amt += (mouse.target - mouse.amt) * ease(CONFIG.mouseIn)
      mouse.sx += (mouse.x - mouse.sx) * ease(CONFIG.mouseFollow)
      mouse.sy += (mouse.y - mouse.sy) * ease(CONFIG.mouseFollow)
      mouse.tx += (mouse.sx - mouse.tx) * ease(CONFIG.mouseHeal)
      mouse.ty += (mouse.sy - mouse.ty) * ease(CONFIG.mouseHeal)
      uniforms.uMouseAmt.value = mouse.amt
      uniforms.uMouse.value.set(mouse.sx * dpr, (H - mouse.sy) * dpr)
      uniforms.uMouseTail.value.set(mouse.tx * dpr, (H - mouse.ty) * dpr)
    }

    /* ── 매 프레임 (화면에 보일 때만) ── */
    let raf = 0
    let visible = true
    let last = performance.now()

    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      // 뒤에 깔렸을 때는 초당 behindFps번만 그림 (부담 줄이기)
      if (!activeRef.current && now - last < 1000 / CONFIG.behindFps) return
      const dt = Math.min((now - last) / 1000, activeRef.current ? 0.05 : 0.1)
      last = now
      if (!visible) return
      uniforms.uTime.value += dt * CONFIG.speed
      stepMouse(dt)
      stepDrop(now, dt)
      checkHover()
      render()
    }

    const ro = new ResizeObserver(() => {
      if (!disposed) resize()
    })
    ro.observe(box)
    resize()

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    io.observe(box)

    if (reduced) {
      // 모션 줄이기: 정지 화면 한 장
      uniforms.uTime.value = 4.0
      const W = box.clientWidth
      const H = box.clientHeight
      const dpr = uniforms.uDpr.value
      const wallR = Math.min(W, H) / 2 - CONFIG.wallInset
      const r = wallR * CONFIG.dropSize
      uniforms.uDrop.value.set((W / 2 + wallR * 0.45) * dpr, (H / 2 - wallR * 0.4) * dpr, r * dpr)
      render()
    } else {
      window.addEventListener('pointermove', onMove, { passive: true })
      document.addEventListener('mouseout', onOut)
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
        window.addEventListener(t, onTouch, { passive: true })
      for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll'])
        window.addEventListener(t, poke, { passive: true })
      raf = requestAnimationFrame(loop)
    }

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('mouseout', onOut)
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
        window.removeEventListener(t, onTouch)
      for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll'])
        window.removeEventListener(t, poke)
      if (hovered) hoverRef.current?.(null)
      if (dev) devRef.current?.(null)
      texture.dispose()
      geometry.dispose()
      material.dispose()
      const gl = renderer.getContext()
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      renderer.dispose()
    }
  }, [])

  return <canvas ref={canvasRef} className="rf-dish__canvas" aria-hidden="true" />
}
