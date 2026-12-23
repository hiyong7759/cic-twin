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
import { createApp } from "./game/ui/app.js";

const $ = (id) => document.getElementById(id);
const canvas = $("c");
const lite = navigator.hardwareConcurrency <= 4 || matchMedia("(max-width:700px)").matches;   // 느린 기기: 흐림·그림자 끔(SCN-11)
if (lite) document.body.classList.add("lite");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = !lite;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec3e6);
scene.fog = new THREE.Fog(0xbfe3ff, 5000, 12000);
// 시야각 30° — 멀리서 좁게 봐 원근을 줄여 미니어처처럼(SCN-06, 보고 정함)
const camera = new THREE.PerspectiveCamera(30, 1, 10, 30000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x6d7a5a, 1.05);
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.castShadow = !lite;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2200, right: 2200, top: 2200, bottom: -2200, near: 100, far: 8000 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 1.5;
scene.add(hemi, sun, sun.target);

const index = await (await fetch("./data/tiles/index.json")).json();
const { width: W, depth: D, nx, ny, minH } = index;
const Y = (h) => h - minH;

// 바닥: 지금 바닥 그림을 밝게(바닥 재질 색 한 곳, SCN-06). 조각 관리자가 이 함수로 재질을 만든다
const terrain = createTerrain({ scene, renderer, index, Y });
const baseGround = terrain.groundMaterial;
terrain.groundMaterial = (m, tex) => { const mt = baseGround(m, tex); mt.color.setRGB(1.2, 1.26, 1.12); return mt; };
// 하늘: 맑은 낮 고정(날씨·시각과 연결하지 않음, GEN-02)
const sky = createSky({ scene, sun, hemi, ctx: { nightMats: [] }, label: document.createElement("span") });
sky.setWeather("맑음"); sky.setSun(13.5);
// 그늘진 벽이 갈색으로 죽지 않게 하늘빛을 올리고 땅에서 되비치는 빛을 밝게(SCN-06 「밝은 3D 미니어처」)
hemi.intensity = 1.75; hemi.groundColor.set(0xe9e6f2); sun.intensity = 2.1; sun.color.set(0xfff4e0);
scene.fog.near = 5000; scene.fog.far = 14000;
await addOuterTerrain({ scene, Y, minH });

// 건물: 옆으로만 1.25배(SCN-06, 보고 정함). 게임이 지은 건물은 카드 모형이라 game/ui/world.js 가 따로 세운다(SCN-07)
const bld = createBuildings({ scene, Y, widen: 1.25 });
const noForest = { addTile() {}, removeTile() {}, nearCount: 0 };   // 나무 끔(SCN-06·11)
const app = { onTile: null };
const tiles = createTiles({ index, camera, forest: noForest, terrain, bld, getSelected: () => null, onData: (T) => app.onTile?.(T) });

// ---------- 카메라: 비스듬히 내려다보는 고정 시점, 돌리기·확대는 범위 안에서만(SCN-06) ----------
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 30, 0);
camera.position.set(-700, 1500, 2300);
Object.assign(controls, { minDistance: 420, maxDistance: 5200, minPolarAngle: 0.35, maxPolarAngle: 1.16, autoRotateSpeed: 0.35, enableDamping: true, dampingFactor: 0.12, screenSpacePanning: false });
controls.update();
// ---------- 틸트시프트: 화면 위아래 흐림, 후처리 한 번(SCN-06). 느린 기기는 끔(SCN-11) ----------
const rt = lite ? null : new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new THREE.ShaderMaterial({
  uniforms: { tex: { value: rt?.texture }, px: { value: new THREE.Vector2(1, 1) } },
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
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (rt) { const pr = renderer.getPixelRatio(); rt.setSize(innerWidth * pr, innerHeight * pr); postMat.uniforms.px.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr)); }
}
addEventListener("resize", resize); resize();

// ---------- 땅 높이: 조각의 고도 격자(h_*.bin)를 직접 읽는다(빛 쏘기보다 싸다) ----------
function heightAt(x, n) {
  const jj = ((x + W / 2) / W) * (nx - 1), ii = ((-n + D / 2) / D) * (ny - 1);
  for (const T of tiles.all) {
    const [jx0, jx1, ix0, ix1] = T.m.ext;
    if (!T.hb || jj < jx0 || jj > jx1 - 1 || ii < ix0 || ii > ix1 - 1) continue;
    const w = jx1 - jx0 + 1, j = Math.floor(jj), i = Math.floor(ii), fj = jj - j, fi = ii - i;
    const h = (a, b) => T.hb[(b - ix0) * w + (a - jx0)];
    return h(j, i) * (1 - fj) * (1 - fi) + h(j + 1, i) * fj * (1 - fi) + h(j, i + 1) * (1 - fj) * fi + h(j + 1, i + 1) * fj * fi;
  }
  return minH + 40;
}

// 첫 화면: 게임 판(혁신도시 조각 범위) 전체의 바닥·건물을 기다린다
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// (뷰어의 기본 거리로 tick 을 부르면 멀리서 내려다보는 이 시점에서는 조각을 내려 버리므로 늘 넓은 거리로 부른다)
const busy = () => tiles.all.some((T) => T.gLoading || T.data === 1);
for (;;) { const n = tiles.tick(9000, 6500, false); if (!n && !busy()) break; await sleep(30); }

// ---------- 블록 바닥(SCN-06): 블록 다각형을 반투명 판으로. 칠하는 색은 화면이 정한다 ----------
const gameData = await createApp.loadData();
const blocks = gameData.blocks;
const blockIx = new Map(blocks.map((b, i) => [b.id, i]));
const fillGeo = new THREE.BufferGeometry(), lineGeo = new THREE.BufferGeometry();
const triBlock = [];                    // 삼각형 번호 → 블록 번호
const vRange = [], lRange = [];         // 블록 번호 → [시작 꼭짓점, 개수]
{
  const P = [], L = [];
  blocks.forEach((b, bi) => {
    const ring = b.poly.map(([x, n]) => new THREE.Vector2(x, n));
    const tris = THREE.ShapeUtils.triangulateShape(ring, []);
    const v0 = P.length / 3;
    const hy = (x, n) => Y(heightAt(x, n)) + 2.5;
    for (const t of tris) { for (const k of t) { const [x, n] = b.poly[k]; P.push(x, hy(x, n), -n); } triBlock.push(bi); }
    vRange[bi] = [v0, P.length / 3 - v0];
    const l0 = L.length / 3;
    for (let k = 0; k < b.poly.length; k++) {
      const [x1, n1] = b.poly[k], [x2, n2] = b.poly[(k + 1) % b.poly.length];
      L.push(x1, hy(x1, n1) + 0.6, -n1, x2, hy(x2, n2) + 0.6, -n2);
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
fillMesh.renderOrder = 2; lineMesh.renderOrder = 3;
scene.add(fillMesh, lineMesh);

/** 블록 칠: fn(블록) → [r,g,b,a 채움, r,g,b,a 테두리] | null(안 칠함). 달이 바뀌거나 고를 때만 부른다(SCN-06) */
function paintBlocks(fn) {
  const fc = fillGeo.attributes.color, lc = lineGeo.attributes.color;
  blocks.forEach((b, bi) => {
    const r = fn(b) || [0, 0, 0, 0, 0, 0, 0, 0];
    const [v0, vn] = vRange[bi], [l0, ln] = lRange[bi];
    for (let v = v0; v < v0 + vn; v++) fc.setXYZW(v, r[0], r[1], r[2], r[3]);
    for (let v = l0; v < l0 + ln; v++) lc.setXYZW(v, r[4], r[5], r[6], r[7]);
  });
  fc.needsUpdate = lc.needsUpdate = true;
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
function blockOfPoint(x, n) {
  for (const bi of grid.get(cellKey(x, n)) ?? []) if (inside(blocks[bi].poly, x, n)) return blocks[bi];
  return null;
}

// ---------- 고르기: 화면 좌표 → 블록 ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function blockAt(sx, sy) {
  ndc.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const h = ray.intersectObject(fillMesh, false)[0];
  return h ? blocks[triBlock[h.faceIndex]] : null;
}
const v3 = new THREE.Vector3();
/** 지도 위 점(x, 북쪽 n, 땅 위 높이 m) → 화면 좌표. 카메라 뒤면 null */
function screenOf(x, n, up = 0) {
  v3.set(x, Y(heightAt(x, n)) + up, -n).project(camera);
  if (v3.z > 1) return null;
  return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight];
}
let flyN = 0;
function flyTo(x, n, dist = 1600, ms = 700) {
  const from = controls.target.clone(), to = new THREE.Vector3(x, Y(heightAt(x, n)), -n), me = ++flyN;
  const off0 = camera.position.clone().sub(controls.target), off = off0.clone().setLength(dist), t0 = performance.now();
  (function g() {
    if (me !== flyN) return;                                              // 새로 날아가면 앞의 것은 그만
    const t = Math.min(1, (performance.now() - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    controls.target.lerpVectors(from, to, e); camera.position.copy(controls.target).add(off0.clone().lerp(off, e));
    if (t < 1) requestAnimationFrame(g);
  })();
}
canvas.addEventListener("pointerdown", () => { flyN++; });                 // 손으로 잡으면 날아가기를 멈춘다
/** 첫 화면·결산에서 도시를 천천히 돈다 */
const orbit = (on) => { controls.autoRotate = on && !matchMedia("(prefers-reduced-motion: reduce)").matches; };
// 처음 보는 곳 = 고를 수 있는 블록이 모인 한가운데
const mid = (k) => { const v = blocks.filter((b) => b.kind !== "none").map((b) => b.centroid[k]).sort((a, b) => a - b); return v[v.length >> 1] ?? 0; };
const home = [mid(0), mid(1)];
controls.target.set(home[0], Y(heightAt(...home)), -home[1]); camera.position.set(home[0] - 480, 1150, -home[1] + 1500); controls.update();

// 건물 벽 바탕 무늬가 어두워 게임 색이 칙칙해진다 → 이 화면의 건물 재질만 밝힌다(지도 화면은 그대로)
const bright = () => { for (const g of bld.bgroup.children) for (const m of g.children ?? []) if (!m.material.userData.sim) { m.material.userData.sim = true; m.material.color.setScalar(1.22); } };
// ---------- 매 프레임 ----------
let pulse = 0;
renderer.setAnimationLoop((t) => {
  tiles.frame();
  if ((pulse += 1) % 12 === 0) { tiles.tick(9000, 6500, false); bright(); }
  lineMesh.material.opacity = 0.75 + 0.25 * Math.sin(t / 180);           // 놓을 수 있는 블록 테두리가 반짝임(SCN-03 ⓒ)
  const c = controls.target;                                                // 판 밖으로 너무 나가지 않게
  c.x = Math.max(-W * 0.6, Math.min(W * 0.6, c.x)); c.z = Math.max(-D * 0.6, Math.min(D * 0.6, c.z));
  sun.target.position.copy(c); sun.position.copy(c).add(sky.sunOff); sun.target.updateMatrixWorld();
  sky.skyDome.position.copy(camera.position);
  controls.update();
  if (rt) { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(postScene, postCam); }
  else renderer.render(scene, camera);
  app.frame?.(t);
});

initCredits(); bright();
$("boot").remove();
const map = { THREE, scene, camera, controls, canvas, Y, minH, heightAt, tiles, bld, blocks, blockIx, blockOfPoint, paintBlocks, blockAt, screenOf, flyTo, orbit, home, homeDist: 1650, app };
await createApp(map, gameData);
