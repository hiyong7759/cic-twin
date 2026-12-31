// 진입점: 렌더러·장면·카메라·매 프레임 루프를 만들고, 기능별 모듈(terrain·building-mesh·tiles·sky·infopanel·search·filters·export-glb·pins)을 이어 붙인다.
// 왜: 화면 한 장의 모든 기능이 한 파일에 섞여 있으면 하나를 고치려 천 줄을 읽어야 하므로, 여기에는 "무엇을 어떤 순서로 이어 붙이나"만 남긴다.
// 모듈끼리 나눠 쓰는 것(장면·카메라·건물 목록·선택 상태)은 ctx 에 모으고, 서로를 부르는 함수(select·showPin 등)는 부를 때 ctx 에서 읽는다.
// window.__v·window.__ready 는 검수 스크립트(scripts/qa)가 기다리고 읽는 바깥 약속이라 이름과 시점을 바꾸지 않는다.
import * as THREE from "three";
import { LITE, U, litByStreet } from "./look.js";
import { createPost } from "./post.js";
import { createStreetLight } from "./streetlight.js";
import { createSigns } from "./signs.js";
import { OrbitControls } from "./vendor/jsm/OrbitControls.js";
import { makeCars } from "./traffic.js";
import { makePeople } from "./walkers.js";
import { createFloorGuide } from "./floorguide.js";
import { makeForest, seasonOfMonth } from "./trees.js";
import { initEnv } from "./env.js";
import { initCredits } from "./credits.js";
import { createLive } from "./live.js";
import { createFx } from "./fx.js";
import { createTradePanel } from "./realtrade.js";
import { createTerrain, addOuterTerrain } from "./terrain.js";
import { createRoadSheet } from "./roadsheet.js";
import { createYardSheet } from "./yardsheet.js";
import { createSky, weatherName, WX } from "./sky.js";
import { createWeather } from "./weather.js";
import { createOnsite } from "./onsite.js";
import { createBuildings } from "./building-mesh.js";
import { createTiles } from "./tiles.js";
import { createInfoPanel } from "./infopanel.js";
import { createSearch } from "./search.js";
import { createBoard } from "./board.js";
import { createReport } from "./report.js";
import { createFilters } from "./filters.js";
import { createExport } from "./export-glb.js";
import { createPins } from "./pins.js";


const $ = (id) => document.getElementById(id);
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: LITE, preserveDrawingBuffer: true });
const maxPR = Math.min(devicePixelRatio, LITE ? 1.75 : 2);   // 휴대폰은 벽 그림이 자세해진 만큼 최대 해상도를 조금 낮춰 속도를 지킨다
renderer.setPixelRatio(maxPR);
renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 0.86;   // 필름처럼 밝기를 누르는 색 처리 (look.js)
renderer.info.autoReset = false;                  // 한 화면을 여러 번에 나눠 그리므로 그린 양은 프레임마다 직접 비운다
const post = LITE ? null : createPost(renderer);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;            // 그림자는 몇 프레임에 한 번만 다시 그린다(아래 매 프레임 루프). 건물·나무는 움직이지 않아 차 그림자만 조금 늦는다
const shadowEvery = () => (LITE ? (U.uNight.value > 0.5 ? 12 : 6) : 2); let shadowN = 0;     // 밤 달빛 그림자는 거의 안 보여 더 드물게
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec3e6);
scene.fog = new THREE.Fog(0x9ec3e6, 2600, 7500);
const camera = new THREE.PerspectiveCamera(50, 1, 2, 16000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x5d6650, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(LITE ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -1900, right: 1900, top: 1900, bottom: -1900, near: 100, far: 6000 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 1.5;
scene.add(sun, sun.target);

// 모듈들이 나눠 쓰는 것. 만들어지는 대로 채운다 (nav.seq: 먼 건물을 기다리는 이동의 순번, selected: 선택한 건물 번호, exporting: GLB 내보내는 중)
const ctx = { nav: { seq: 0 }, selected: null, exporting: false };

// 장면은 조각(타일) 단위: index.json(조각 목록)·search.json(검색용)만 먼저 받고, 바닥·건물·도로·나무는 카메라 가까운 조각만 불러온다 (scripts/tiles.py, 아래 '조각 관리').
const index = await (await fetch("./data/tiles/index.json")).json();
const search = await (await fetch("./data/tiles/search.json")).json();
const { width: W, depth: D, nx, ny, minH } = index;
const Y = (h) => h - minH;

// ---------- 장면 재료: 바닥·수면·공사 필지 → 하늘 → 원경 → 건물 → 나무 → 조각 관리 ----------
const terrain = createTerrain({ scene, renderer, index, Y, keepImage: true });
const { terrainGroup, waterGroup, waterNormal } = terrain;
const sky = createSky({ renderer, scene, sun, hemi, ctx, label: $("sunT") });
const { skyDome, sunOff } = sky;
const weather = createWeather({ scene, camera });
await addOuterTerrain({ scene, Y, minH });
const bld = createBuildings({ scene, Y });
const { B, pickables, bgroup, paintBuilding, repaintAll, paint } = bld;


const forest = makeForest(scene, Y);
forest.group.traverse((o) => o.isMesh && litByStreet(o.material, 0.5, "0.62, 0.74, 0.70"));
const lamps = createStreetLight(renderer);
const trees = forest.group;
$("season").value = seasonOfMonth(new Date().getMonth() + 1);
/** 계절 하나로 나무·땅·먼 산을 같이 바꾼다 */
const setSeason = (sn) => { forest.setSeason(sn); U.uWin.value = +(sn === "winter"); };
setSeason($("season").value);
$("season").onchange = (e) => { setSeason(e.target.value); if (people) { disposeTraffic([people]); people = makeWalkers(); people.group.visible = $("tPpl").checked; window.__v && (window.__v.people = people); } };      // 옷차림도 계절에 맞춰 다시 뽑는다
// 현장 입력 반영(/api/onsite, 없으면 그대로). 조각을 받기 전에 한 번 읽어 둔다(최대 1.5초 — 늦으면 반영 없이 연다)
const onsite = createOnsite(search);
await Promise.race([onsite.load(), new Promise((r) => setTimeout(r, 1500))]);
const tiles = createTiles({ index, camera, forest, terrain, bld, getSelected: () => ctx.selected, patch: onsite.patch });


// ---------- 그리는 차례: 가까운 건물 → 차·사람·나무 → 땅 → 먼 산 ----------
// 왜: 가까운 것을 먼저 그리면 그 뒤에 가려진 벽·땅의 색을 계산하지 않아도 된다. 조각은 모두 원점에 놓인 도형이라 three.js 의 기본 차례로는 멀고 가까움을 모른다.
const roadSheet = createRoadSheet({ renderer, tiles, index, camera });
const yardSheet = createYardSheet({ renderer, tiles, B, camera, groundY: roadSheet.groundY });
const depthOf = new WeakMap(), sph = new THREE.Vector3();
function sortByDepth() {
  const put = (m, base) => { const g = m.geometry; if (!g) return; g.boundingSphere || g.computeBoundingSphere(); depthOf.set(m, base + Math.max(0, sph.copy(g.boundingSphere.center).distanceTo(camera.position) - g.boundingSphere.radius)); };
  for (const g of bgroup.children) for (const m of g.children) put(m, 0);
  for (const m of terrainGroup.children) put(m, 1e6);
}
renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (depthOf.get(a.object) ?? 5e5) - (depthOf.get(b.object) ?? 5e5) || a.material.id - b.material.id || a.id - b.id);


// ---------- 차량 · 보행자 ----------
// 도로·보도 경로는 조각에 들어 있다. 첫 화면 때 불러온 조각들의 경로로 한 번 만든다 (② 에서 조각이 많아지면 가까운 조각 것만 쓰도록 바꿀 곳)
let cars = null, people = null, trafficAt = null, makeWalkers = null;
const carView = new THREE.Frustum(), carM = new THREE.Matrix4();      // 화면에 드는 차·사람만 그리려고 매 프레임 다시 잡는 시야
const TRAFFIC_R = 2500, TRAFFIC_MOVE = 1200;       // 주시점에서 이 안의 조각 도로로 만들고, 주시점이 이만큼 움직이면 다시 만든다
function disposeTraffic(list = [cars, people]) {
  // 형상·재질에 더해 InstancedMesh 의 개체별 위치·색 버퍼도 풀어야 다시 만들 때마다 그래픽 메모리가 쌓이지 않는다
  for (const t of list) if (t) { scene.remove(t.group); t.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.isInstancedMesh && o.dispose(); }); }
}
function startTraffic() {
  const c = controls.target;
  const got = tiles.all.filter((T) => T.data === 2 && Math.hypot(Math.max(T.x0 - c.x, 0, c.x - T.x1), Math.max(T.z0 - c.z, 0, c.z - T.z1)) < TRAFFIC_R);
  const roads = got.flatMap((T) => [...T.roads, ...T.roadsL]), walks = got.flatMap((T) => [...T.walks, ...T.walksL]);
  if (!roads.length) return;                       // 아직 그 근처 조각이 안 불러와졌으면 다음 기회에 (trafficAt 을 안 바꿈)
  const nc = makeCars(scene, roads, minH, LITE ? 1400 : 1800, roadSheet.ground, roadSheet, ctx.pins?.stops);
  if (!nc) return;                                 // 30m 넘는 길이 아직 없으면 다음 기회에
  disposeTraffic();
  cars = nc; const hot = got.flatMap((T) => [...T.bg.idxs, ...T.bgL.idxs]).map((i) => B[i]?.b).filter((b) => b?.biz?.length && b.polys?.[0]?.[0]?.[0]).map((b) => ({ x: b.polys[0][0][0][0], z: -b.polys[0][0][0][1], n: b.biz.length }));      // 업장이 있는 건물 둘레에 사람이 더 많다
  makeWalkers = () => makePeople(scene, walks, minH, LITE ? 1000 : 1500, { ground: roadSheet.ground, roads, hot, season: $("season").value, cars: nc.list, sheet: roadSheet }); people = makeWalkers();
  cars.group.visible = $("tCar").checked; people.group.visible = $("tPpl").checked;
  for (const t of [cars, people]) t.group.traverse((o) => o.isMesh && litByStreet(o.material, 0.7));
  lamps.bake(roads, got.flatMap((T) => [...T.bg.idxs, ...T.bgL.idxs]).flatMap((i) => (B[i]?.sg ? B[i].sg.runs.filter((r) => r.L > 5).map((r) => { const a = r.pts[0], b = r.pts[r.pts.length - 1]; return { x: (a[0] + b[0]) / 2 + r.nx * 2.5, z: -((a[1] + b[1]) / 2 + r.nn * 2.5) }; }) : [])), c);
  trafficAt = c.clone();
  ctx.cars = cars;
  window.__v && Object.assign(window.__v, { cars, people });
  setSun(curH);
}
{
  const S = index.sites;                                   // 범례: 시안 W2 — 공사 중 / 허가만 / 미연결 + 자료 생성일
  if (S) {
    $("siteLg").textContent = `공사 ${S.c} · 허가 ${S.p}`;
    $("tSite").parentElement.title = `공사 필지(건축인허가, 허가 ${S.from}년 이후, 사용승인 전)\n▨ 주황 빗금 = 공사 중(착공일 있음) ${S.c}곳\n┄ 노랑 점선 = 허가만(착공 기록 없음) ${S.p}곳 — 오래전 허가가 준공 처리 없이 남은 것일 수 있음\n필지 도형이 없어 못 그린 허가 ${S.lost}건(읍면 전체 기준)\n자료 생성일 ${S.d || "-"}`;
  }
  $("tSite").onchange = (e) => { siteGroup.visible = e.target.checked; };
}
$("tCar").onchange = (e) => { if (cars) cars.group.visible = e.target.checked; };
$("tPpl").onchange = (e) => { if (people) people.group.visible = e.target.checked; };
const clock = new THREE.Clock();
// 해상도 자동 조절: 2초 평균 fps 가 35 미만이면 픽셀 비율을 낮추고, 55 이상이면 올림
let pr = maxPR, acc = 0, frames = 0, slow = 0;
function perf(dt) {
  acc += dt; frames++;
  if (acc < 2) return;
  const fps = frames / acc; acc = 0; frames = 0;
  const old = pr;
  if (fps < 35 && pr > 0.75) pr = Math.max(0.75, pr - 0.25);
  else if (fps > 55 && pr < maxPR) pr = Math.min(maxPR, pr + 0.25);
  if (pr !== old) { renderer.setPixelRatio(pr); resize(); }
  slow = fps < 25 && pr <= 0.75 ? slow + 1 : 0;
  if (slow === 3) post?.setBloom(false);           // 해상도를 끝까지 낮춰도 6초 넘게 느리면 빛 번짐을 끈다(켰다 껐다 깜빡이지 않게 그 화면에서는 다시 켜지 않는다)
  $("fps").textContent = `${Math.round(fps)} fps · 해상도 ${Math.round(pr / maxPR * 100)}% · 근거리 나무 ${forest.nearCount.toLocaleString()}`;
}

// ---------- 카메라 ----------
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 20, 0);
camera.position.set(-900, 1100, 1700);
controls.maxPolarAngle = Math.PI * 0.49;
controls.maxDistance = 6500;
// 옮기기(두 손가락·오른쪽 끌기)는 땅과 나란히만 — 화면 위아래로 끌면 주시점이 하늘·땅속으로 가서 아래에서 올려다보는 쓸모없는 화면이 됐다
// (사용자 2026-12-10 "위아래 축이 벗어나면 아래서 위로보이는 뷰가 생기는데 … 막을방법이 있으면 좋겠는데")
controls.screenSpacePanning = false;
controls.update();
// 모바일에서 아래 시트(정보창)가 열려 있으면 화면 중심을 시트 높이의 절반만큼 위로 이동
function updateViewOffset() {
  const info = document.getElementById("info");
  const sheet = innerWidth <= 600 && info && info.style.display === "block" ? info.offsetHeight : 0;
  if (sheet) camera.setViewOffset(innerWidth, innerHeight, 0, sheet / 2, innerWidth, innerHeight);
  else camera.clearViewOffset();
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; updateViewOffset(); camera.updateProjectionMatrix(); post?.resize(); }
addEventListener("resize", resize); resize();

// 홀로그램 전광판·야간 불꽃놀이 (fx.js). 주소 뒤 ?fx=off|on|test 로 개발용 스위치
const fx = await createFx({ scene, camera, renderer, groundAt: (x, z) => groundAt(x, z) });

ctx.fx = fx; const signs = ctx.signs = createSigns({ scene, B, tiles, Y });
// 실시간 시각·날씨 (사용자 2026-12-07, 시안 docs/realtime-sky-sian.html). 처음엔 실시간: 한국 시각으로 1분마다 태양을 맞추고, /api/env 날씨로 하늘·비·눈을 연출한다.
// 슬라이더를 움직이면 실시간이 꺼지고(날씨 연출은 그대로), '실시간'을 누르면 다시 켜진다.
// 자동 검사(브라우저 자동화, navigator.webdriver)에서는 화면이 실행 시각마다 달라지지 않게 14시·맑음으로 시작한다. 주소 ?wx=비|눈|흐림|구름많음|안개|맑음 은 날씨를 고정(확인용)
const wxFixed = new URLSearchParams(location.search).get("wx");
const auto = navigator.webdriver;
let liveSky = !auto, envW = null, curH = +$("sun").value;
const kstHour = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return +p.hour + +p.minute / 60; };
function setSun(h) {
  curH = h; sky.setSun(h);
  const w = sky.weather(); weather.setNight(+(h < sky.sunTimes.rise || h > sky.sunTimes.set + 0.5));
  ctx.fx?.setWet?.(!!w.p);
}
function applyWeather() {
  const name = wxFixed && WX[wxFixed] ? wxFixed : auto ? "맑음" : weatherName(envW?.weather);
  sky.setWeather(name, wxFixed || auto ? null : envW?.air?.grade);
  weather.set(WX[name].p); $("wxT").textContent = envW?.weather || wxFixed ? name : "";
  setSun(curH);
}
function setLive(on) {
  liveSky = on; $("sunLive").classList.toggle("on", on);
  if (on) { const h = kstHour(); $("sun").value = h; setSun(h); applyWeather(); }
}
$("sun").oninput = (e) => { if (liveSky) setLive(false); setSun(+e.target.value); };
$("sunLive").onclick = () => setLive(true);
setInterval(() => { if (liveSky) { const h = kstHour(); $("sun").value = h; setSun(h); } }, 60e3);
setLive(liveSky); if (!liveSky) setSun(+$("sun").value);
applyWeather();

// ---------- UI ----------
$("boot")?.remove();
$("stat").textContent = `건물 ${index.totals.buildings}동 · 나무 ${index.totals.trees.toLocaleString()}그루 · ${(index.area ?? W * D / 1e6).toFixed(1)}㎢`;
$("tTree").onchange = (e) => { forest.group.visible = e.target.checked; };
$("tBld").onchange = (e) => { bgroup.visible = e.target.checked; };
$("tColor").onchange = (e) => { paint.colorMode = e.target.checked; repaintAll(); };

initEnv($("env"), { onData: (d) => { envW = d && !d.error ? d : null; applyWeather(); } });
initCredits();
// 충전소 실시간 상태: 값이 바뀔 때마다 열려 있는 정보창·상세와 지도 핀 숫자를 다시 그린다
const live = createLive({ onChange: () => { live.paint(document); ctx.pins?.repaintEv(); } });
const guide = createFloorGuide({ src: index.src, detail: $("detail") });
if (onsite.lastD && index.src.u && !(index.src.u.d > onsite.lastD)) index.src.u.d = onsite.lastD; if (onsite.lastR && index.src.r) index.src.r.d = onsite.lastR;   // 출처 설명의 '운영자 현장 확인' 최근 날짜에 현장 입력도 넣는다
const trade = createTradePanel({ detail: $("detail"), info: $("info") });

Object.assign(ctx, { scene, camera, controls, canvas, index, search, Y, minH, B, bgroup, pickables, paintBuilding, repaintAll, paint,
  guide, trade, live, tiles, terrainGroup, waterGroup, forest, updateViewOffset });
const info = createInfoPanel(ctx);
Object.assign(ctx, { info, select: info.select });
const report = createReport(ctx); ctx.onPick = report.onPick;     // 제보 받기(현장 입력 모드에서는 단추를 두지 않는다)
const nav = createSearch(ctx);
Object.assign(ctx, { goToBuilding: nav.goToBuilding, pick: nav.pick });
ctx.board = createBoard(ctx);                                   // 동네 소식(검색 아래, 사용자 2026-12-10 "좋아 구현하자")
ctx.catRow = createFilters(ctx).catRow;
createExport(ctx);
const pins = await createPins(ctx);
Object.assign(ctx, { pins, showPin: pins.showPin });
// 현장 입력 모드: /field(Access 로그인) → /?field=1 로 들어온 때만 불러온다
if (new URLSearchParams(location.search).has("field")) import("./field-mode.js").then((m) => m.createFieldMode(ctx, onsite)).catch((e) => console.error("현장 입력", e));

// 첫 화면에 필요한 조각(카메라 주변)을 다 불러온 뒤에 그리기 시작한다
await tiles.settle();
startTraffic();
let tickT = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  camera.updateMatrixWorld(); carView.setFromProjectionMatrix(carM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  cars?.update(dt, camera.position, carView); people?.update(dt, camera.position, carView);   // 첫 화면에 길 조각을 못 받았으면 아직 없다 (아래 tick 에서 다시 만든다)
  forest.update(camera.position); tiles.frame();
  if (!ctx.exporting && (tickT += dt) > 0.2) { tickT = 0; tiles.tick(); roadSheet.tick(controls.target); yardSheet.tick(controls.target, bgroup.visible); sortByDepth(); signs.tick(controls.target, bgroup.visible && !paint.filterGroup && !paint.filterFx && !paint.colorMode && camera.position.distanceTo(controls.target) < 1500); if (!trafficAt || controls.target.distanceTo(trafficAt) > TRAFFIC_MOVE) startTraffic(); }

  // 그림자: 카메라 주시점 중심, 보는 거리에 맞춰 범위 조절 (가까이 볼수록 선명·저렴)
  const aim = controls.target, ext = Math.min(LITE ? 1300 : 1900, Math.max(220, camera.position.distanceTo(aim) * 1.1));
  sun.target.position.copy(aim); sun.position.copy(aim).add(sunOff); sun.target.updateMatrixWorld();
  if (shadowN++ % shadowEvery() === 0) renderer.shadowMap.needsUpdate = true;
  const shCam = sun.shadow.camera;
  if (Math.abs(shCam.right - ext) > ext * 0.1) {
    Object.assign(shCam, { left: -ext, right: ext, top: ext, bottom: -ext }); shCam.updateProjectionMatrix();
    sun.shadow.normalBias = Math.max(0.15, ext / 1900 * 1.5);
    sun.shadow.bias = -0.0004 * Math.min(1, ext / 1900 * (LITE ? 2 : 1));      // 늘 0.0004(약 2.4m)로 두면 가까이에서 사람·차의 그림자가 통째로 사라진다. 그림자 한 칸이 작아지는 만큼 줄인다
  }
  perf(dt); fx?.update(dt); sky.tick(dt); renderer.info.reset(); weather.update(dt);
  waterNormal.offset.x += dt * 0.004; waterNormal.offset.y += dt * 0.0025;
  if (!tickT) keepAboveGround();   // 위 0.2초마다 도는 줄이 막 돈 장면에서만(그때 tickT 가 0)
  skyDome.position.copy(camera.position);
  controls.update(); if (post) post.render(scene, camera, U.uNight.value); else renderer.render(scene, camera); pins.updateLabels(); pins.updatePins();
});

const groundRay = new THREE.Raycaster();
/** 주시점이 땅속(언덕 밑)이나 너무 높이 가지 않게, 카메라가 땅 밑으로 들어가지 않게 맞춘다(0.2초마다). 주시점을 옮길 땐 카메라도 같이 옮겨 보는 각도는 그대로.
 *  위 400m: 가장 높은 건물(약 150m)을 위에서 볼 여유 — 근거 없음, 보고 정함. 카메라 땅 위 12m: 나무·전봇대 높이 정도 — 근거 없음 */
function keepAboveGround() {
  const t = controls.target, gy = groundAt(t.x, t.z);
  const d = t.y < gy ? gy - t.y : t.y > gy + 400 ? gy + 400 - t.y : 0;
  if (d) { t.y += d; camera.position.y += d; }
  const cy = groundAt(camera.position.x, camera.position.z) + 12;
  if (camera.position.y < cy) camera.position.y = cy;
}
const groundAt = (x, z) => { groundRay.set(new THREE.Vector3(x, 5000, z), new THREE.Vector3(0, -1, 0)); return groundRay.intersectObject(terrainGroup, true)[0]?.point.y ?? 0; };
fx?.place();
window.__v = { roadSheet, signs, fx, camera, controls, select: info.select, B, cars, people, groundAt, guide, forest, renderer, tiles, idle: tiles.idle,
  setSun: (h) => { setLive(false); $("sun").value = h; setSun(h); }, setWeather: (name) => { liveSky = false; $("sunLive").classList.remove("on"); sky.setWeather(name); weather.set(WX[name]?.p); $("wxT").textContent = name; setSun(curH); }, sky, weather };
// 모바일: 레이어 패널 접기/펼치기
$("ctlBtn").onclick = () => $("ctl").classList.toggle("open");

// 주소 링크로 열기: index.html#b=<건물id>
{
  let id = ""; try { id = decodeURIComponent((location.hash.match(/#b=([^&]+)/) || [])[1] || ""); } catch { /* 깨진 주소 링크(#b=%E0 등)는 무시하고 첫 화면으로 */ }
  const i = id ? await nav.goToBuilding(id) : null;
  if (i != null) info.select(i);
}
window.__ready = true;
// 속도 재기: 주소를 /?speed 로 열면 지도를 다 불러온 뒤 저절로 잰다
if (new URLSearchParams(location.search).has("speed")) import("./speed.js").then((m) => m.begin({ renderer, camera, controls, tiles, setSun: window.__v.setSun, setWeather: window.__v.setWeather, LITE })).catch((e) => console.error("속도 재기", e));
