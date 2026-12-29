// /sim 진입점 — 지도 뷰어의 3D 지도(바닥·건물·조각·하늘)를 그대로 쓰고 「게임 필름」만 입혀, 그 위에 게임 화면을 얹는다.
// 왜 따로인가: 지도 뷰어(index.html)와 게임을 섞지 않으려고(SCN-01·GEN-01). 지도를 따로 그리지 않고 같은 지도를 쓴다(SCN-06, 사용자 "두벌관리하지 않게").
// 규칙: SCN-01(다시 쓰는 모듈·안 쓰는 모듈) · SCN-06(게임 필름·블록 바닥·건물 색) · SCN-07(새 건물·공사·숨김) · SCN-11(나무·차·사람 끔).
// 여기에는 지도 쪽만 있다. 게임 화면은 game/ui/app.js, 엔진은 game/engine(화면은 엔진만 부르고 반대는 안 된다).
// window.__sim 은 검수 스크립트(scripts/qa/sim_test.py)가 기다리고 읽는 바깥 약속이다.
import * as THREE from "three";
import { OrbitControls } from "./vendor/jsm/OrbitControls.js";
import { initCredits } from "./credits.js";
import { createTerrain, addOuterTerrain } from "./terrain.js";
import { createSky } from "./sky.js";
import { createBuildings } from "./building-mesh.js";
import { createTiles } from "./tiles.js";
import { filmMats, filmGround } from "./game/ui/film.js";
import { createApp } from "./game/ui/app.js";
import { createPace } from "./game/ui/pace.js";
import { getJson } from "./game/index.js";

const $ = (id) => document.getElementById(id);
const canvas = $("c");
const phone = matchMedia("(max-width:700px),(max-height:500px)").matches;                 // 눕힌 휴대폰도 휴대폰이다
const renderer = new THREE.WebGLRenderer({ canvas, antialias: phone || devicePixelRatio < 2, powerPreference: "high-performance" });
// ---------- 화질 세 단계(SCN-11). 왜: 느린 기기에서 도시 전체를 고해상도로 매 순간 다시 그려 조작이 밀렸다(2026-12-23 사용자 "플레이가 너무 느리다") ----------
// 움직이는 동안은 낮은 해상도(move), 멈추면 한 장만 또렷하게(rest). 자동이면 움직일 때 걸린 시간을 재서 느리면 한 단계 내리고 그 값을 기억한다. 숫자는 보고 정함(근거 없음)
const LEVELS = [{ move: 0.8, rest: 1.25, shadow: false, blur: false }, { move: 1.1, rest: 1.75, shadow: true, blur: false }, { move: 1.6, rest: 2, shadow: true, blur: true }];
const QK = "cic-sim-quality", store = { get: () => { try { return JSON.parse(localStorage.getItem(QK)) ?? {}; } catch { return {}; } }, set: (v) => { try { localStorage.setItem(QK, JSON.stringify(v)); } catch { /* 저장이 막힌 브라우저 */ } } };
const gpuName = () => { try { const g = renderer.getContext(), x = g.getExtension("WEBGL_debug_renderer_info"); return String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch { return ""; } };
const guess = () => { const g = gpuName(); if (/SwiftShader|llvmpipe|Basic Render/i.test(g) || navigator.hardwareConcurrency <= 2) return 0; return !phone && /NVIDIA|GeForce|RTX|GTX|Radeon (RX|Pro)|Apple M\d/i.test(g) ? 2 : 1; };
const quality = { mode: store.get().mode ?? "auto", level: 0 };          // mode: auto | 0 | 1 | 2
const best = guess(); let pace = createPace({ ...store.get().pace, level: store.get().pace?.level ?? best, best });   // 저절로 맞추는 셈은 pace.js 한 곳
quality.level = quality.mode === "auto" ? pace.level : quality.mode;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;                                   // 해가 움직이지 않으므로 건물이 바뀔 때만 다시 만든다
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec3e6);
scene.fog = new THREE.Fog(0xbfe3ff, 5000, 12000);
// 시야각 30° — 멀리서 좁게 봐 원근을 줄여 미니어처처럼(SCN-06, 보고 정함)
const camera = new THREE.PerspectiveCamera(30, 1, 10, 30000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x6d7a5a, 1.05);
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2200, right: 2200, top: 2200, bottom: -2200, near: 100, far: 8000 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 1.5;
scene.add(hemi, sun, sun.target);

const index = await getJson("./data/tiles/index.json");
const { width: W, depth: D, nx, ny, minH } = index;
const Y = (h) => h - minH;

// 바닥: 지금 바닥 그림을 밝게(바닥 재질 색 한 곳, SCN-06). 조각 관리자가 이 함수로 재질을 만든다
const terrain = createTerrain({ scene, renderer, index, Y, changed: () => touch(200, true) });
// 계절 빛(SCN-15): 게임 달력의 달에 따라 땅 색만 조금 바꾼다. 봄 · 여름 · 가을 · 겨울, 보고 정함
const SEASON = [[1.22, 1.24, 1.12], [1.02, 1.26, 0.96], [1.62, 1.14, 0.8], [1.42, 1.33, 1.54]], ground = new THREE.Color().setRGB(...SEASON[0]), groundTo = ground.clone();
terrain.groundMaterial = (m, tex) => { const mt = filmGround(tex); mt.color.copy(ground); return mt; };
// 하늘: 맑은 낮 고정(날씨·시각과 연결하지 않음, GEN-02)
const sky = createSky({ renderer, scene, sun, hemi, ctx: {}, label: document.createElement("span") });
sky.setWeather("맑음"); sky.setSun(13.5);
// 그늘진 벽이 갈색으로 죽지 않게 하늘빛을 올리고 땅에서 되비치는 빛을 밝게(SCN-06 「밝은 3D 미니어처」)
hemi.intensity = 1.75; hemi.groundColor.set(0xe9e6f2); sun.intensity = 2.1; sun.color.set(0xfff4e0);
scene.fog.near = 5000; scene.fog.far = 14000;
await addOuterTerrain({ scene, Y, minH }).catch((e) => console.error("먼 산", e));   // 배경이라 없어도 판은 할 수 있다
// 바닥 조각이 아직 안 온 자리: 하늘이 비쳐 구멍처럼 보이지 않게 같은 풀색 판을 맨 아래 깔아 둔다(SCN-11). 계절 색도 같이 간다
const under = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial()), GRASS = new THREE.Color(0x7f9a5c);
under.renderOrder = 1; /* 땅을 다 그린 뒤에 — 이미 땅이 있는 곳은 칠하지 않는다 */ under.position.y = -3; under.material.color.copy(GRASS).multiply(ground); scene.add(under);

// 건물: 옆으로만 1.25배(SCN-06, 보고 정함). 게임이 지은 건물은 카드 모형이라 game/ui/world.js 가 따로 세운다(SCN-07)
const bld = createBuildings({ scene, Y, widen: 1.25, mats: filmMats });
const noForest = { off: true, addTile() {}, removeTile() {}, nearCount: 0 };   // 나무 끔(SCN-06·11)
const app = { onTile: null }, calm = matchMedia("(prefers-reduced-motion: reduce)");
const tiles = createTiles({ index, camera, forest: noForest, terrain, bld, getSelected: () => null, soft: () => opened, hold: () => app.covered, onData: (T) => { app.onTile?.(T); if (rises) rise(T); else touch(0, true); } });
// 늦게 도착한 조각의 건물은 툭 나타나지 않고 땅에서 솟는다(SCN-11). 높이만 0 → 1 로 늘리므로 땅 밑에 있다가 올라온다. 그림자는 다 솟은 뒤 한 번
let opened = false, rises = null; const RISE = 700;                                      // null = 첫 화면을 준비하는 동안(솟지 않고 바로 선다)
function rise(T) { const g = [T.bg.group, T.bgL.group]; for (const x of g) x.scale.y = 0.001; rises.push({ g, t0: 0 }); touch(RISE); }
function riseStep(t) {
  for (const r of rises) { r.t0 ||= t; const k = Math.min(1, (t - r.t0) / RISE); for (const x of r.g) x.scale.y = Math.max(0.001, 1 - (1 - k) ** 3); r.done = k === 1; }
  if (rises.some((r) => r.done)) { rises = rises.filter((r) => !r.done); touch(0, true); } else touch(100);
}
const busy = () => tiles.all.some((T) => T.gLoading || T.data === 1);

// ---------- 카메라: 비스듬히 내려다보는 고정 시점, 돌리기·확대는 범위 안에서만(SCN-06) ----------
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 30, 0);
camera.position.set(-700, 1500, 2300);
Object.assign(controls, { minDistance: 420, maxDistance: 5200, minPolarAngle: 0.35, maxPolarAngle: 1.16, autoRotateSpeed: 0.35, enableDamping: true, dampingFactor: 0.12, screenSpacePanning: false });
controls.update();
// ---------- 틸트시프트: 화면 위아래 흐림, 후처리 한 번(SCN-06). 느린 기기는 끔(SCN-11) ----------
let rt = null;
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new THREE.ShaderMaterial({
  uniforms: { tex: { value: null }, px: { value: new THREE.Vector2(1, 1) } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  // 가운데 띠(화면 높이 40~66%)는 선명, 위아래로 갈수록 흐림. 13점 원판 흐림(반지름 최대 4px)
  fragmentShader: `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
    void main(){ float d = max(smoothstep(0.40, 0.0, vUv.y), smoothstep(0.66, 1.0, vUv.y)); float r = d * 4.0;
      vec4 c = texture2D(tex, vUv) * 0.2; float w = 0.2;
      for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; vec2 o = vec2(cos(a), sin(a)) * px * r * (i % 2 == 0 ? 1.0 : 0.55);
        c += texture2D(tex, vUv + o) * 0.0667; w += 0.0667; }
      gl_FragColor = c / w;
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
// ---------- 그릴 때만 그린다(SCN-11): 카메라가 움직이거나 누가 touch() 로 「바뀌었다」고 알린 동안만 ----------
let liveUntil = 0, still = false, dprNow = 0;
/** 장면이 바뀌었다. ms = 그 뒤로도 계속 움직일 시간(솟는 연출 등) · shadow = 그림자도 다시 */
function touch(ms = 0, shadow = false) { liveUntil = Math.max(liveUntil, performance.now() + ms); still = false; if (shadow) renderer.shadowMap.needsUpdate = true; }
function setDpr(v) { v = Math.min(devicePixelRatio, v); if (v === dprNow) return; dprNow = v; renderer.setPixelRatio(v); renderer.setSize(innerWidth, innerHeight, false); if (rt) { rt.setSize(innerWidth * v, innerHeight * v); postMat.uniforms.px.value.set(1 / (innerWidth * v), 1 / (innerHeight * v)); } }
function applyQuality() {
  const q = LEVELS[quality.level]; sun.castShadow = q.shadow;
  if (q.blur && !rt) { rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4 }); postMat.uniforms.tex.value = rt.texture; }
  if (!q.blur && rt) { rt.dispose(); rt = null; }
  dprNow = 0; setDpr(q.rest); touch(0, true);
}
/** 설정에서 고른 화질: auto | 0 낮음 | 1 보통 | 2 높음 */
function setQuality(mode) { quality.mode = mode; if (mode === "auto") pace = createPace({ level: best, best }); quality.level = mode === "auto" ? pace.level : mode; store.set(mode === "auto" ? { mode } : { ...store.get(), mode }); applyQuality(); }
function measure(dt) {                                                   // 움직이는 장마다 부른다
  if (quality.mode !== "auto" || !pace.feed(dt)) return;
  store.set({ mode: "auto", pace: pace.state }); if (quality.level !== pace.level) { quality.level = pace.level; applyQuality(); }
}
function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); dprNow = 0; setDpr(LEVELS[quality.level].rest); touch(); }
addEventListener("resize", resize); applyQuality(); resize();
// 휴대폰은 다른 앱에 갔다 오면 그래픽 장치를 거두었다 돌려주기도 한다. 돌려받은 화면은 비어 있으므로 바뀐 것이 없어도 다시 그린다(그림자까지)
canvas.addEventListener("webglcontextrestored", () => { resized = true; touch(300, true); }); document.addEventListener("visibilitychange", () => { if (!document.hidden) touch(); });

// ---------- 땅 높이: 조각의 고도 격자(h_*.bin)를 직접 읽는다(빛 쏘기보다 싸다) ----------
let hitT = null;                                                           // 이어서 묻는 점은 거의 같은 조각이다 — 앞서 찾은 조각부터 본다
function heightAt(x, n) {
  const jj = ((x + W / 2) / W) * (nx - 1), ii = ((-n + D / 2) / D) * (ny - 1);
  const has = (T) => { const [a, b, c, d] = T.m.ext; return T.hb && jj >= a && jj <= b - 1 && ii >= c && ii <= d - 1; };
  const T = hitT && has(hitT) ? hitT : tiles.all.find(has);
  if (T) {
    hitT = T; const [jx0, jx1, ix0] = T.m.ext;
    const w = jx1 - jx0 + 1, j = Math.floor(jj), i = Math.floor(ii), fj = jj - j, fi = ii - i;
    const h = (a, b) => T.hb[(b - ix0) * w + (a - jx0)];
    return h(j, i) * (1 - fj) * (1 - fi) + h(j + 1, i) * fj * (1 - fi) + h(j, i + 1) * (1 - fj) * fi + h(j + 1, i + 1) * fj * fi;
  }
  return minH + 40;
}

const gameData = await createApp.loadData();
const blocks = gameData.blocks;
// 첫 화면: 블록이 있는 조각의 바닥·건물만 기다리고, 먼 배경은 시작한 뒤 이어서 받는다(전부 기다리면 35MB)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
{
  const xs = blocks.flatMap((b) => b.poly.map((p) => p[0])), zs = blocks.flatMap((b) => b.poly.map((p) => -p[1]));
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
  const need = tiles.all.filter((T) => T.x1 > X0 && T.x0 < X1 && T.z1 > Z0 && T.z0 < Z1), bar = $("boot").querySelector("[data-bar]");
  const xm = xs.sort((a, b) => a - b)[xs.length >> 1], zm = zs.sort((a, b) => a - b)[zs.length >> 1], NEAR = 250, H0 = 3700; // 건물은 첫 화면 한가운데 조각만 기다린다. 둘레는 시작한 뒤 솟아오르며 채워진다
  const fails = new Map(), close = (T) => Math.hypot(Math.max(T.x0 - xm, 0, xm - T.x1), Math.max(T.z0 - zm, 0, zm - T.z1)) < NEAR, okay = (T) => T.hb && (T.data === 2 || !close(T));
  camera.position.set(xm, H0, zm + 1); controls.target.set(xm, 30, zm); controls.update();   // 처음엔 멀리서 본 것처럼 가벼운 바닥 그림만 받고, 선명한 것은 시작한 뒤 바꿔 끼운다
  for (;;) {
    const done = need.filter(okay).length; if (bar) bar.style.width = `${Math.round((done / need.length) * 100)}%`;
    if (done === need.length || need.every((T) => okay(T) || (fails.get(T) ?? 0) > 200)) break;   // 끝내 못 받은 조각은 비워 두고 시작한다
    tiles.tick(9000, 9000, false, (T) => (!need.includes(T) ? "all" : close(T) ? null : "data")); for (const T of need) if (!okay(T)) fails.set(T, (fails.get(T) ?? 0) + (T.gLoading || T.data === 1 ? 0 : 1));
    await sleep(30);
  }
}

// ---------- 블록 바닥(SCN-06): 블록 다각형을 반투명 판으로. 칠하는 색은 화면이 정한다 ----------
const blockIx = new Map(blocks.map((b, i) => [b.id, i]));
const fillGeo = new THREE.BufferGeometry(), lineGeo = new THREE.BufferGeometry();
const vRange = [], lRange = [];         // 블록 번호 → [시작 꼭짓점, 개수]
{
  const P = [], L = [];
  blocks.forEach((b, bi) => {
    const ring = b.poly.map(([x, n]) => new THREE.Vector2(x, n));
    const tris = THREE.ShapeUtils.triangulateShape(ring, []);
    const v0 = P.length / 3;
    const hy = b.poly.map(([x, n]) => Y(heightAt(x, n)) + 2.5);
    for (const t of tris) for (const k of t) P.push(b.poly[k][0], hy[k], -b.poly[k][1]);
    vRange[bi] = [v0, P.length / 3 - v0];
    const l0 = L.length / 3;
    for (let k = 0; k < b.poly.length; k++) {
      const m = (k + 1) % b.poly.length, [x1, n1] = b.poly[k], [x2, n2] = b.poly[m];
      L.push(x1, hy[k] + 0.6, -n1, x2, hy[m] + 0.6, -n2);
    }
    lRange[bi] = [l0, L.length / 3 - l0];
  });
  fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  fillGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array((P.length / 3) * 4), 4));
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(L, 3));
  lineGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array((L.length / 3) * 4), 4));
}
const fillMesh = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false }));
const lineMesh = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }));
fillMesh.frustumCulled = lineMesh.frustumCulled = false; fillMesh.renderOrder = 2; lineMesh.renderOrder = 3;
scene.add(fillMesh, lineMesh);

/** 블록 칠: fn(블록) → [r,g,b,a 채움, r,g,b,a 테두리] | null(안 칠함). 달이 바뀌거나 고를 때만 부른다(SCN-06) */
const painted = [];                                                        // 블록마다 지금 칠해진 색 — 그대로인 블록은 다시 쓰지 않는다(대부분 안 바뀐다)
function paintBlocks(fn) {
  let any = false, changed = false;
  const fc = fillGeo.attributes.color, lc = lineGeo.attributes.color;
  blocks.forEach((b, bi) => {
    const c = fn(b), r = c || [0, 0, 0, 0, 0, 0, 0, 0]; if (c) any = true;
    const old = painted[bi]; if (old && old.every((v, i) => v === r[i])) return; painted[bi] = r; changed = true;
    const [v0, vn] = vRange[bi], [l0, ln] = lRange[bi];
    for (let v = v0; v < v0 + vn; v++) fc.setXYZW(v, r[0], r[1], r[2], r[3]);
    for (let v = l0; v < l0 + ln; v++) lc.setXYZW(v, r[4], r[5], r[6], r[7]);
  });
  if (changed) fc.needsUpdate = lc.needsUpdate = true;
  fillMesh.visible = lineMesh.visible = any; touch();                     // 칠한 블록이 없으면 투명한 판을 그리지 않는다
}
paintBlocks(() => null);

// ---------- 건물 → 블록: 격자 색인(100m 칸마다 겹치는 블록 목록)으로 건물 중심점이 든 블록을 찾는다(SCN-06) ----------
const CELL = 100, grid = new Map();
const cellKey = (x, n) => `${Math.floor(x / CELL)},${Math.floor(n / CELL)}`;
blocks.forEach((b, bi) => {
  const xs = b.poly.map((p) => p[0]), ns = b.poly.map((p) => p[1]);
  for (let gx = Math.floor(Math.min(...xs) / CELL); gx <= Math.floor(Math.max(...xs) / CELL); gx++)
    for (let gn = Math.floor(Math.min(...ns) / CELL); gn <= Math.floor(Math.max(...ns) / CELL); gn++) {
      const k = `${gx},${gn}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(bi);
    }
});
const inside = (ring, x, n) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, ni] = ring[i], [xj, nj] = ring[j]; if ((ni > n) !== (nj > n) && x < ((xj - xi) * (n - ni)) / (nj - ni) + xi) c = !c; } return c; };
/** 점(x, 북쪽 n)이 든 블록. 없으면 null(도로·판 밖) */
const boxes = blocks.map((b) => { let x0 = Infinity, x1 = -Infinity, n0 = Infinity, n1 = -Infinity; for (const [x, n] of b.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); n0 = Math.min(n0, n); n1 = Math.max(n1, n); } return [x0, x1, n0, n1]; }); // 테두리를 다 따지기 전에 네모로 거른다
function blockOfPoint(x, n) {
  for (const bi of grid.get(cellKey(x, n)) ?? []) if (x >= boxes[bi][0] && x <= boxes[bi][1] && n >= boxes[bi][2] && n <= boxes[bi][3] && inside(blocks[bi].poly, x, n)) return blocks[bi];
  return null;
}

// ---------- 고르기: 화면 좌표 → 땅 좌표 [x, 북쪽 n] → 블록. 시선이 땅 높이와 만나는 점을 몇 번 다듬어 찾는다(삼각형 8만 개를 다 재 보는 것보다 훨씬 싸다) ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
function groundAt(sx, sy) {
  ndc.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const { origin: o, direction: d } = ray.ray; if (d.y >= -0.01) return null;
  let y = controls.target.y;
  for (let k = 0; k < 6; k++) { hit.copy(d).multiplyScalar((y - o.y) / d.y).add(o); const g = Y(heightAt(hit.x, -hit.z)) + 2.5; if (Math.abs(g - y) < 0.3) break; y = g; }
  return [hit.x, -hit.z];
}
const blockAt = (sx, sy) => { const g = groundAt(sx, sy); return g && blockOfPoint(...g); };
const v3 = new THREE.Vector3();
/** 지도 위 점(x, 북쪽 n, 땅 위 높이 m) → 화면 좌표. 카메라 뒤면 null */
function screenOf(x, n, up = 0) {
  v3.set(x, Y(heightAt(x, n)) + up, -n).project(camera);
  if (v3.z > 1) return null;
  return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight];
}
/** 화면 가장자리 표시가 가리킬 쪽 — 보는 곳 뒤에 있는 땅은 화면 자리가 없어 표시가 통째로 사라진다(SCN-13). 그때는 그 땅이 있는 쪽으로 화면 밖 먼 점을 준다 */
function aimOf(x, n, up = 0) {
  const p = screenOf(x, n, up); if (p) return p;
  v3.set(x, Y(heightAt(x, n)) + up, -n).applyMatrix4(camera.matrixWorldInverse);
  const k = 1e5 / (Math.hypot(v3.x, v3.y) || 1);                          // 어느 화면보다도 먼 점이면 된다
  return [innerWidth / 2 + v3.x * k, innerHeight / 2 - v3.y * k];
}
let flyN = 0;
function flyTo(x, n, dist = 1600, ms = 700) {
  if (![x, n, dist].every(Number.isFinite)) return;                       // 좌표가 깨지면 카메라가 사라져 지도가 통째로 빈다
  const from = controls.target.clone(), to = new THREE.Vector3(x, Y(heightAt(x, n)), -n), me = ++flyN;
  const off0 = camera.position.clone().sub(controls.target), off = off0.clone().setLength(dist), t0 = performance.now();
  (function g() {
    if (me !== flyN) return;                                              // 새로 날아가면 앞의 것은 그만
    const t = ms > 0 ? Math.min(1, (performance.now() - t0) / ms) : 1, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    controls.target.lerpVectors(from, to, e); camera.position.copy(controls.target).add(off0.clone().lerp(off, e));
    if (t < 1) requestAnimationFrame(g);
  })();
}
canvas.addEventListener("pointerdown", () => { flyN++; });                 // 손으로 잡으면 날아가기를 멈춘다
/** 첫 화면·결산에서 도시를 천천히 돈다 */
const orbit = (on) => { controls.autoRotate = on && !matchMedia("(prefers-reduced-motion: reduce)").matches; };
// 처음 보는 곳 = 지을 땅이 많으면서 도시도 보이는 곳. 한가운데는 아파트 숲이라 첫 카드를 놓을 땅이 하나도 안 보인다
const lots = blocks.map((b) => (b.kind === "none" ? 0 : b.parcels.reduce((n, p) => n + (p.bld.length || p.land === "공" ? 0 : (p.pads?.M?.length ?? 0) + 0.4 * (p.pads?.S?.length ?? 0)), 0))), built = blocks.map((b) => b.existing.reduce((n, e) => n + e.m2, 0));
const home = blocks.reduce((best, b) => { let n = 0, m = 0; blocks.forEach((o, i) => { const d = Math.hypot(o.centroid[0] - b.centroid[0], o.centroid[1] - b.centroid[1]); if (d < 300) n += lots[i]; if (d < 450) m += built[i]; }); const v = n * Math.sqrt(m); return v > best.v ? { v, c: b.centroid } : best; }, { v: -1, c: [0, 0] }).c;
controls.target.set(home[0], Y(heightAt(...home)), -home[1]); camera.position.set(home[0] - 480, 1150, -home[1] + 1500); controls.update();

// 건물 벽 바탕 무늬가 어두워 게임 색이 칙칙해진다 → 이 화면의 건물 재질만 밝힌다(지도 화면은 그대로)
const bright = () => { for (const g of bld.bgroup.children) for (const m of g.children ?? []) if (!m.material.userData.sim) { m.material.userData.sim = true; m.material.color.setScalar(1.22); } };
// ---------- 시간이 흐르는 느낌(SCN-15): 달이 바뀌면 해가 한 번 기울었다 돌아오고 땅 색이 계절로 간다. 그림자는 다시 만들지 않는다 ----------
const sun0 = { i: sun.intensity, c: sun.color.clone() }, dusk = new THREE.Color(0xff9a4d); let dayN = 0;
function passMonth(month, ms = 420) {
  groundTo.setRGB(...SEASON[Math.floor((((month - 3) % 12) + 12) % 12 / 3)]);
  const from = ground.clone(), t0 = performance.now(), me = ++dayN; touch(ms + 60);
  const paint = (t) => { ground.copy(from).lerp(groundTo, t); for (const T of tiles.all) if (T.gMesh) T.gMesh.material.color.copy(ground); under.material.color.copy(GRASS).multiply(ground); const k = ms ? Math.sin(t * Math.PI) : 0; sun.intensity = sun0.i * (1 - 0.32 * k); sun.color.copy(sun0.c).lerp(dusk, 0.75 * k); };
  if (!ms) return paint(1);
  (function g() { if (me !== dayN) return; const t = Math.min(1, (performance.now() - t0) / ms); paint(t); if (t < 1) requestAnimationFrame(g); })();
}
// 구름 그림자: 부드러운 얼룩 몇 장이 도시 위를 천천히 지나간다. 낮은 화질에서는 만들지 않는다
const clouds = new THREE.Group(); scene.add(clouds);
{
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  for (const [x, y, r] of [[50, 66, 42], [82, 58, 38], [66, 80, 34], [36, 78, 26]]) { const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, "rgba(28,38,84,.55)"); d.addColorStop(1, "rgba(28,38,84,0)"); g.fillStyle = d; g.fillRect(0, 0, 128, 128); }
  const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, fog: false }), geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (let i = 0; i < 6; i++) { const q = new THREE.Mesh(geo, m); q.scale.set(900 + i * 130, 1, 620 + i * 90); q.renderOrder = 4; q.userData = { x: i * 1150, z: ((i * 7) % 6 - 2.5) * 620 }; clouds.add(q); }
}
const moveClouds = (t) => { clouds.visible = quality.level > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches; if (clouds.visible) for (const q of clouds.children) q.position.set(((q.userData.x + t * 0.018) % 6900) - 3450 + home[0], 60, q.userData.z - home[1]); };
// ---------- 매 프레임 ----------
// 살아 있는 배경(크레인·구름): 가만히 있을 때도 띄엄띄엄 그린다. 낮은 화질에서는 하지 않고, 해 봐서 버거우면 이번에는 그만둔다(SCN-11)
const AMBIENT = [0, 50, 33]; let ambBad = 0, ambLast = false;
const ambient = (t, dt) => {
  if (ambLast && dt > 45) ambBad++; ambLast = false;
  if (!AMBIENT[quality.level] || ambBad > 20 || document.hidden || !app.ambient?.() || t - lastDraw < AMBIENT[quality.level]) return false;
  return (ambLast = true);
};
const orbiting = () => controls.autoRotate;
// 속도 재기(SCN-11): 카메라를 5초 돌리며 한 장 그리는 시간을 잰다. 개발하는 곳에는 그래픽카드가 없어 실제 기기 값은 그 기기에서만 나온다.
// 「자동」이면 앞 3초 동안 화질이 저절로 맞춰지므로 뒤 2초만 센다. 끝나면 보던 자리로 돌아온다
let bench = null;
function speedTest(ms = 5000, count = 2000) {
  if (bench) return bench.done;
  const o = { t0: performance.now(), ms, from: ms - count, dts: [], pos: camera.position.clone(), rot: controls.autoRotate }; controls.autoRotate = false;
  o.done = new Promise((r) => (o.end = r)); bench = o; touch(ms * 3); return o.done;
}
function benchStep(dt) {
  const o = bench, k = performance.now() - o.t0;
  if ((k >= o.ms && o.dts.length > 4) || k > o.ms * 3 || document.hidden) {   // 아주 느린 기기는 다섯 장이 모일 때까지 더 잰다
    camera.position.copy(o.pos); controls.autoRotate = o.rot; bench = null; touch(300);
    const d = o.dts.sort((a, b) => a - b), avg = d.reduce((a, b) => a + b, 0) / d.length;
    return o.end(d.length ? { fps: Math.round(1000 / avg), low: Math.round(1000 / d[Math.floor(d.length * 0.95)]), level: quality.level } : null);
  }
  if (k > o.from) o.dts.push(dt);
  camera.position.copy(o.pos).sub(controls.target).applyAxisAngle(camera.up, (k / o.ms) * Math.PI * 2).add(controls.target);
}
let resized = false; addEventListener("resize", () => { resized = true; });
let tickN = 0, last = 0, lastDraw = 0, anim = 0, restAt = 0;
const sunAt = new THREE.Vector3(1e9, 0, 0);
function draw() { if (rt) { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(postScene, postCam); } else renderer.render(scene, camera); }
renderer.setAnimationLoop((t) => {
  const dt = t - last; last = t; if (bench) benchStep(dt);
  if (app.covered && !resized) return; resized = false;                      // 핀볼이 지도를 덮고 있는 동안은 쉰다 — 그 힘을 공이 매끄럽게 떨어지는 데 쓴다(SCN-11). 창 크기가 바뀌면 그림이 지워지므로 그때만 다시 그린다
  if (++tickN % 12 === 0) { if (tiles.tick(9000, 5200, false) || busy()) touch(400); bright(); }
  const c = controls.target;                                                // 판 밖으로 너무 나가지 않게
  c.x = Math.max(-W * 0.6, Math.min(W * 0.6, c.x)); c.z = Math.max(-D * 0.6, Math.min(D * 0.6, c.z));
  const moved = controls.update(Math.min(0.1, dt / 1000)), live = moved || t < liveUntil || app.live?.();
  if (!live && still && !ambient(t, dt)) return;                           // 바뀐 것이 없으면 그리지 않는다
  if (orbiting() && t - lastDraw < 30) return;                             // 첫 화면에서 도는 동안은 초당 30장이면 된다
  const q = LEVELS[quality.level];
  if (moved) restAt = t + 140;
  if (moved && orbiting()) setDpr(quality.level ? q.rest : 1);                 // 첫 화면은 초당 30장만 그리므로 그만큼 또렷하게 — 첫인상이다
  else if (live && (moved || t < restAt)) { setDpr(q.move * (quality.mode === "auto" ? pace.scale : 1)); if (moved) measure(dt); } else setDpr(q.rest);
  still = !live && t >= restAt; anim += Math.min(50, t - lastDraw); lastDraw = t;
  if (rises?.length) riseStep(t);
  tiles.frame();
  const gx = Math.round(c.x / 600) * 600, gz = Math.round(c.z / 600) * 600;  // 그림자 범위는 600m 씩만 따라온다
  if (sunAt.x !== gx || sunAt.z !== gz) { sunAt.set(gx, c.y, gz); sun.target.position.copy(sunAt); sun.position.copy(sunAt).add(sky.sunOff); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }
  sky.skyDome.position.copy(camera.position);
  moveClouds(anim); app.frame?.(anim);
  draw();
});

initCredits(); bright();
$("boot").remove(); opened = true; rises = calm.matches ? null : [];
const map = { THREE, renderer, scene, camera, controls, canvas, Y, minH, heightAt, tiles, bld, blocks, blockIx, blockOfPoint, paintBlocks, touch, quality, setQuality, speedTest, gpuName, blockAt, groundAt, screenOf, aimOf, flyTo, passMonth, orbit, home, homeDist: 1450, app };
await createApp(map, gameData);
