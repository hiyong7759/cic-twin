// 던전 게임 화면 — 규칙부 state 를 three.js 로 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 플레이어가 도시 구역(city_zone.glb)을 위에서 비스듬히 내려다보며 러너를 움직이고, 몹·탄·바닥 예고를 읽는다.
//   몹·탄·예고는 종류별 인스턴싱으로 한 번에 그린다(DGE-09). PC 가로 화면, 액션 RPG 식 고정 비스듬 시점(러너가 가운데).
//   위에 겹친 2D 판(over)에 몹 체력 막대·균열 이름을, 미니맵 판에 둘레 지도를 그린다.
// 화면 숫자(색·카메라 거리·크기)는 보기 위한 값이라 계수 표가 아니라 여기 둔다. 게임 수치는 state·ctx.C 에서만 읽는다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { City, take } from './city.js';
import { Post } from './post.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SIDE, setFoe } from './rim.js';
import { holoize, holoTime } from './holo.js';
import { grower } from './grow.js';
import { sparks, wounder, runnerWound } from './wound.js';
import { boxesOf, npcSpots, maxHp, gearDelta, mobsOf, planRift, twiceBoss } from './engine/game.js';
import { isRush, rushPlan, rushEdge, fitOf, fitRatio, RUSH_ROOM } from './engine/rush.js';
import { isBoss, inRoom as inHall, roomOf, bossPlan, bossEdge, BOSS_ROOM } from './engine/boss.js';
import { aimRays } from './engine/moves.js';
import { danger } from './engine/edge.js';
import { PLACE_NAME } from './engine/data.js';
import { Doors, RushRoom, RoomBoxes, PLACE_COLOR, borrow } from './place.js';
import { RunnerAnim } from './runner_anim.js';
import { Occluder, seeThrough, overCrowd } from './occlude.js';
import { Chase, Follow } from './chase.js';
import { Room, LOOKS, peekMat } from './room.js';
import { Vfx, SHOT_V } from './vfx.js';
import { FoeFx } from './foefx.js';
import { Way, wayKey } from './way.js';
import { PenView } from './pen_view.js';

// 러너 싸움 동작(runner.glb)과 규칙부 사건의 짝 — 표는 scripts/dungeon_art/README.md 「러너 동작」
// 원거리의 탄은 쏘는 법마다 모양이 다르다: 쏘기 = 나는 쪽으로 길쭉한 침, 세 갈래 = 빙글 도는 꽃잎
const shotTurn = (Q, b, t) => Q.setFromAxisAngle(UP, b.act === '세 갈래' ? t * 14 + b.vx : Math.atan2(b.vx, -b.vy)), UP = new THREE.Vector3(0, 1, 0);
// 영구 성장(0~1): 처음 받은 몸이면 0, 다 키운 몸이면 1. 알맞은 문을 고르는 값(fitRatio: 팔·스킬 숙련·체력)을 그대로 쓴다. 30 = 다 키운 몸의 값(headless_rush 의 「다 키움」 31.29). 이펙트가 이 값과 함께 화려해진다(RSH-13)
const powerOf = (s, ctx) => Math.max(0, Math.min(1, Math.log(Math.max(1, fitRatio(s, ctx, 1))) / Math.log(30)));
const ANIM_OF_SKILL = { '기본 공격': 'shot', 파동: 'wave', 잔상: 'trap', 반격막: 'guard', 휩쓸기: 'sweep', 덮어쓰기: 'wave' };
const ANIM_OF_SHAPE = { 한명: 'shot', 관통: 'wave', 장판: 'trap', 밀침: 'guard', 둘레: 'sweep' };   // 직업 스킬은 모양으로(SKL-14)
import { patchLook } from './city_look.js';

// 게임 좌표(x 동, y 북) → three(x, 높이, -y)
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const ATTR_COLOR = { 전기: 0x5fd8ff, 물: 0x3c7bff, 열: 0xff6a2a, 바이러스: 0x6bff6b, null: 0xe6e4ff };
const SEEN_R = 34;   // 걸으면 지도에 드러나는 둘레(m)
const TRAIT_COLOR = { '쇠 몸': 0x9aa7c7, '드러난 회로': 0x19f0ff, '냉각 약함': 0xff7a3a, '연결됨': 0x7dff6a, null: 0xd06bff };
// 몹·동네 사람 모델(assets/cast/, 만드는 법은 scripts/dungeon_art/README.md 「적과 동네 사람」). 크기는 이미 게임 미터라 그대로 쓴다. 게임 판정 크기(반경)는 계수 표 값 그대로
const CAST_OF = { 무리: 'mob_g_glyph', 추격: 'mob_g_chain', 원거리: 'mob_g_pond', 돌진: 'mob_g_rush', 엘리트: 'mob_g_giant' };
const bossCast = (twice) => (twice ? 'mob_g_furnace' : 'mob_g_dragon');   // 두 번 변신하는 보스(CBT-05) = 과열 용광로, 나머지 = 간판 용. 지금은 보스가 나오는 곳이 닫혀 있어(CTY-08) 싸움터에 들어갈 때만 내려받는다
// 몇 단계까지 자란 모습인가: 성장은 등급이 정한다(사용자 2026-12-29 "그냥 등급에 따라 하는 거고"). 졸개는 3단계(원래 크기)에서 멈춘다 — 4·5단계는 폭이 6~13 m 라 스무 마리가 한 방에 들면 서로 덮여 모양이 안 보인다(RSH-02). 보스는 처음부터 변신할 만큼 크다
// 보스는 변신할 때 몸집도 바뀐다(BOS-07): 용은 다 자란 크기로, 용광로는 공장이 되며 커졌다가 마지막에 작아진다
const bossSize = (m) => (!((m.phase || 1) > 1) ? Math.max(3, m.tier) : !m.twice ? 5 + m.tier * 0.4 : m.phase === 2 ? Math.max(4.6, m.tier) : 3);
const MINION_MAX = 3, sizeOf = (m) => (m.boss ? bossSize(m) : m.elite ? m.tier : Math.min(MINION_MAX, m.tier));
const TURN_AT = [1, 0.5, 0.25, 0];   // 변신하는 체력(사용자 "체력이 절반일 때", 두 번째는 용광로만). 보스는 규칙부의 단계(m.phase)를 따른다
const rest = () => new Promise((r) => setTimeout(r));   // 켜는 동안에도 화면이 굳지 않게 잠깐씩 쉰다
const ROOM_FLOOR = 0.17;                               // 건물 안 바닥 높이(m): 가장 높은 보도(0.16)와 나란히
const DAWN = [new THREE.Color(0x3a3480), new THREE.Color(0x4c4690)];   // 정화도 100% 일 때의 하늘·안개(CTY-04)
const SKY = 0x05060f, MIST = 0x12162e;                // 네온시티 밤의 바탕·안개 색
const PX_BUDGET = 2.4e6, PX_MIN = 0.9e6;   // 한 장에 그릴 점 수: 처음 한도와 가장 낮은 한도(이 맥에서 잰 값: 2.7e6 까지 초당 60장)
const DOOR_COLOR = 0x19f0ff, EXIT_COLOR = 0x3dff9a;   // 들어가는 문 = 하늘색, 나가는 문 = 초록
const FADE_S = 0.4;   // 봉인된 몹이 네모 조각으로 흩어지는 시간(초)
const ATTR_CSS = { 전기: '#19f0ff', 물: '#4aa8ff', 열: '#ff7a3a', 바이러스: '#7dff6a' };
const PART_KO = { arm: '팔', skin: '피부·골격', nerve: '신경' };
const NPC_CAST = { 공방: 'npc_miro', 쉼터: 'npc_harang', 소식: 'npc_vito' };
const TELE_COLOR = 0xffd21f;          // 바닥 예고: 짙은 남보라 바닥과 확실히 대비되는 노랑(CBT-05)
const CAM = { h: 7, back: 14, ahead: 3.5, fov: 58 };    // 필드: 러너 뒤 낮은 곳에서 약 27° — 젤다처럼 건물 앞면·입구·지형이 보이게(사용자 2026-12-19 "건물이 죄다 높으니까 지면·입구가 인지가 안 된다". 이전: 높이 10·뒤 14·약 35°, 2026-12-16 "너무 내려다보니까")
const RIFT_COLOR = 0xff2bd6, RIFT_H = 2.5;   // 균열 색, 건물이 잘린 높이(m). 카메라를 가리지 않을 만큼 낮게(RFT-05)
const CAM_RIFT = { h: 14, back: 17, ahead: 3, fov: 50 };     // 균열 안: 싸움 공간이 조금 더 넓게
const RUSH_LEAN = (x, y) => [x * 0.62, y * (y < 0 ? 0.78 : 0.6)];   // 러너가 방 가운데에서 떨어진 만큼 카메라가 따라가는 비율. 아래쪽은 구슬·스킬 칸에 가리지 않게 더 따라간다
const CAM_RUSH = { h: 11.6, back: 9.4, ahead: 1.3, fov: 50 };   // 90초 폭주: 더 가깝고 더 위에서 — 몹 하나하나의 모양이 보이고 서로 겹치지 않게(사용자 2026-12-23 "멀리서 보니까 형태 패턴이 … 제대로 안 보이네")

const GRADE_KO = ['일반', '마법', '희귀'];
const GRADE_CSS = ['#d8d8e8', '#8f9bff', '#ffe66b'];   // 등급 색 = 가방 칸 색(--r-0·1·2)
export function itemName(it) { return it.kind === 'chip' ? `${it.attr} 칩` : `${it.family ? it.family + ' ' : ''}${PART_KO[it.slot] || '부품'} 부품`; }
function groundText(d) { return d.kind === 'item' ? itemName(d.item) : d.kind === 'credit' ? `크롬 ${Math.round(d.v)}` : `${d.attr} 재료 ${Math.round(d.v * 10) / 10}`; }
function groundColor(d) { return d.kind === 'item' ? (GRADE_CSS[d.item.grade] || '#ffffff') : d.kind === 'credit' ? '#e8e2ff' : (ATTR_CSS[d.attr] || '#c9c4ee'); }
export class View {
  constructor(canvas, over, minimap) {
    this.ui = 1; this.canvas = canvas; this.over = over; this.og = over.getContext('2d'); this.mm = minimap; this.mg = minimap.getContext('2d');
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05;   // 도시 그림을 만든 쪽과 같은 색 바꿈(가장자리 다듬기·번짐은 post.js)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.FogExp2(MIST, 0.0034);   // 네온시티의 남보라 밤 안개
    this.cam = new THREE.PerspectiveCamera(CAM.fov, 1, 0.3, 1500);
    // 밤 빛: 남보라 하늘빛 + 벽 한쪽은 분홍, 반대쪽은 파랑으로 물드는 도시 빛(city_look.js THEMES.neon 과 같은 값). 러너·적은 구운 바닥 빛을 받지 않아 하늘빛을 조금 더 준다
    this.scene.add((this.hemi = new THREE.HemisphereLight(0x9aa2dc, 0x24242e, 0.95)));
    for (const [c, k, p] of [[0xc4c8ff, 0.3, [-40, 80, 30]], [0xd838ff, 0.5, [80.6, 40.7, -42.9]], [0x2f7dff, 0.5, [-80.6, 40.7, 42.9]]]) { const l = new THREE.DirectionalLight(c, k); l.position.set(...p); this.scene.add(l); }
    this.runLight = new THREE.PointLight(0xd6dcff, 9, 7, 2); this.scene.add(this.runLight);   // 러너 둘레를 밝혀 어두운 옷도 보이게
    this.cityG = new THREE.Group(); this.riftG = new THREE.Group(); this.fxG = new THREE.Group();
    this.scene.add(this.cityG, this.riftG, this.fxG);
    // 건물 가리기: 러너와 카메라 사이, 들어간 건물의 지붕·위층을 잘라 안이 보이게(FLD-06 〔제안〕)
    this.cut = { hole: { value: 0 }, near: { value: 0 }, roomZ: { value: new THREE.Vector4(0, 1, 0, 1) }, room: { value: new THREE.Vector4(0, 0, 0, 999) },
      win: { value: new THREE.Vector4(0, 0, 0, 0) }, tint: { value: new THREE.Color(RIFT_COLOR) } };   // win: 균열로 잘라 낸 네모(가운데 x·z, 반 변, 켜짐)
    r.debug.checkShaderErrors = /^(localhost|127\.|\[)/.test(location.hostname);   // 그림 처리 프로그램 오류 확인은 만드는 컴퓨터에서만(확인하느라 화면이 멈춘다)
    this.follow = new Follow(); this.chase = new Chase(); this.top = new THREE.Vector3(0, 1e4, 0);
    this.instances = {};
    this.prev = new Map();
    this.labels = [];
    this.inRoomU = { value: 0 }; this.roomIn = new Room(this);
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  // 지금 시점(뒤따라가기 camC·위에서 보기 camT)의 카메라 거리. 바꾸면 설정에 남긴다(onZoom → main.js)
  get zoomK() { return this.chase.on ? 'camC' : 'camT'; }
  get zoomT() { return this.zooms[this.zoomK]; }
  set zoomT(v) { this.zooms[this.zoomK] = v; this.onZoom?.(this.zoomK, v); }
  resize() {
    const w = innerWidth, h = innerHeight;
    // 선명도: 레티나 화면을 끝까지 채우면 한 장에 30~40 ms 가 걸려 걸을 때 덜컹거린다(사용자 2026-12-22 "조금 덜컹거리는 느낌"). 그릴 점 수에 한도를 두고, 그래도 느린 기기에서는 pace() 가 더 낮춘다. 글자·지도는 따로 그려 늘 또렷하다
    this.budget ??= PX_BUDGET; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.max(0.6, Math.sqrt(this.budget / (w * h)))));
    this.renderer.setSize(w, h, false); this.post?.resize(this.canvas.width, this.canvas.height); this.city?.px(this.renderer.getPixelRatio());
    const d = Math.min(devicePixelRatio, 2); this.over.width = w * d; this.over.height = h * d; // 겹쳐 그리는 판은 표시 크기(ui)만큼 키운 자로 그린다: 이 판의 자리는 모두 화면 자리 ÷ ui 이다(at·labelRects·mapBox·mapRifts)
    const u = this.ui || 1; this.og.setTransform(d * u, 0, 0, d * u, 0, 0); this.oW = w / u; this.oH = h / u; const m = Math.round(MM * d * u); this.mm.width = this.mm.height = m; this.mg.setTransform(m / MM, 0, 0, m / MM, 0, 0);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  // 놀기 전에 그림 처리 프로그램·그림·모양을 모두 그래픽 장치에 올려 둔다. 처음 쓰는 순간에 만들면 그때마다 0.1~0.3초씩 멈춘다(싸움터에 들어갈 때, 첫 적이 나올 때, 건물이 처음 비칠 때)
  // 조명 수가 다르면 프로그램도 따로라서 도시와 싸움터 두 상태로 만들고, 흩어지는 적·비치는 건물처럼 투명해진 모습도 함께 만든다
  async warm(ctx) {
    this.buildMinimap(ctx); this.occ = new Occluder(this, ctx.city); this.rushRoom = new RushRoom(this); this.bossRoom = new RushRoom(this, BOSS_ROOM, 'boss'); this.boxes = new RoomBoxes(this, ctx.C['fld.boxes']); this.roomIn.enter(ctx.city.buildings.findIndex((b) => b.look === 'shelf'), ctx.city, this.occ, ROOM_FLOOR);
    const pool = []; for (const [t, n] of Object.entries({ 무리: 44, 추격: 24, 원거리: 12, 돌진: 12, 엘리트: 2 })) for (let i = 0; i < n; i++) { const o = this.castObj(CAST_OF[t]); if (i === 0) { o.holo.fade(0.5); } pool.push(o); if (i % 6 === 5) await rest(); }
    for (const k of Object.values(NPC_CAST)) { const o = this.castObj(k); (this.spareNpc ||= {})[k] = o; }
    const need = new Set(this.occ.parts.map((p) => p.o)), glass = []; for (let b = 1; b < this.occ.first && need.size && glass.length < 12; b++) { let hit = false; for (const p of this.occ.parts) if (need.has(p.o) && p.at[b + 1] > p.at[b]) { need.delete(p.o); hit = true; } if (hit) { const e = this.occ.make(b); glass.push(e); } }
    // 재질을 버리면 프로그램도 함께 사라져 다음에 또 만든다. 방·비치는 건물과 같은 재질을 한 벌씩 끝까지 쥐고 있는다
    const map = this.instances.doorO.material.map, plain = new THREE.PlaneGeometry(1, 1), keep = [{ map, alphaTest: 0.5 }, { map }, {}].map((q) => new THREE.Mesh(plain, new THREE.MeshBasicMaterial(q))); this.scene.add(...keep); this.kept = [...keep, ...glass];
    const all = [], old = this.scene.children.map((o) => [o, o.visible]); this.scene.traverse((o) => { if (o.isMesh || o.isLine) { all.push([o, o.frustumCulled]); o.frustumCulled = false; } if (o.isInstancedMesh && o.count === 0) { o.count = 1; o.userData.none = true; } });
    this.cam.position.set(0, 60, 60); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld(); const r = this.renderer, rt = this.post.rt; r.setRenderTarget(rt); rt.scissorTest = true; rt.scissor.set(0, 0, 1, 1);   // 실제로 그리는 그림(post.js)에 대고 만들어야 같은 프로그램이 나온다
    for (const hall of [null, this.rushRoom, this.bossRoom]) {   // 도시, 폭주 방, 보스 방
      for (const [o] of old) o.visible = true; this.cityG.visible = !hall; for (const h of [this.rushRoom, this.bossRoom]) h.G.visible = h === hall; for (const e of glass) e.G.visible = !hall;
      await r.compileAsync(this.scene, this.cam); r.render(this.scene, this.cam); await rest();
    }
    rt.scissorTest = false; rt.scissor.set(0, 0, rt.width, rt.height); r.setRenderTarget(null); this.post.render(this.scene, this.cam); for (const [o, v] of all) { o.frustumCulled = v; if (o.userData.none) { o.count = 0; delete o.userData.none; } } for (const [o, v] of old) o.visible = v; this.rushRoom.G.visible = this.bossRoom.G.visible = false;
    for (const e of glass) this.scene.remove(e.G); this.scene.remove(...keep); for (const o of pool) { o.holo.fade(0); this.putAway(o); } this.roomIn.enter(-1); this.riftKey = undefined;
  }
  // 최근 1.5초의 장면 간격을 보고 밀리면 그릴 점 수를 줄인다. 다시 올리지는 않는다(오르내리면 그때마다 화면이 튄다)
  // 줄여도 나아지지 않으면(절전으로 초당 30장에 묶인 경우 등) 되돌리고 그만둔다 — 흐리기만 하고 얻는 것이 없다
  pace(ms) {
    if (this.paceOff) return; if (ms > 200 || document.hidden) { this.slow = []; return; } const l = (this.slow ||= []); l.push(ms); if (l.length < 90) return;
    const late = l.sort((a, b) => a - b)[72]; this.slow = [];
    if (this.lastLate && late > this.lastLate * 0.93) { this.budget = this.lastPx; this.paceOff = true; this.resize(); return; }
    if (late < 20 || this.budget <= PX_MIN) { this.lastLate = 0; return; }
    this.lastLate = late; this.lastPx = this.budget; this.budget = Math.max(PX_MIN, this.budget * 0.75); this.resize();
  }
  // 설정의 그림 품질: 자동은 밀리면 스스로 낮추고, 고른 값이면 그대로 둔다
  setQuality(q) { this.paceOff = q !== 'auto'; this.budget = { auto: PX_BUDGET, low: PX_MIN, mid: 1.6e6, high: 4.2e6 }[q] || PX_BUDGET; this.slow = []; this.lastLate = 0; this.resize(); }
  setFoe(k) { setFoe(k); this.instances.tele.material.uniforms.core.value.setHex(SIDE.hot); }   // 적·위험 표시 색
  setCalm(on) { this.calm = on ? 0.35 : 1; if (this.fxv) this.fxv.uni.uDim.value = on ? 0.5 : 1; }   // 번쩍임 줄이기
  async load(base, onProgress) {
    const loader = new GLTFLoader();
    const get = (u) => new Promise((res, rej) => loader.load(base + u, res, (e) => onProgress?.(u, e.loaded, e.total), rej));
    const names = Object.values(NPC_CAST), foes = Object.values(CAST_OF); this.base = base; this.cast = {};
    const [city, runner, , ...cast] = await Promise.all([(this.city = new City(this.renderer, this.scene, this.cam)).load(base, (m) => this.patchCut(m), (G) => borrow(this, G), onProgress), get('assets/runner.glb'), Promise.all(foes.map((n) => this.fetchCast(n, onProgress))), ...names.map((n) => get(`assets/cast/${n}.glb`))]);
    names.forEach((n, i) => this.keepCast(n, cast[i]));
    this.look = city.look; this.cones = city.cones; this.cityG.add(city.G); this.post = new Post(this.renderer, city.theme); this.resize();
    // 러너: 칸 이름(slot_<칸>_<변형>, scripts/dungeon_art/README.md). 지금 모델에 없는 칸은 건너뛴다
    this.runner = runner.scene; this.slots = {}; this.gems = new Set();
    this.runner.traverse((o) => {
      const m = /^slot_(.+)_([^_]+)$/.exec(o.name || '');
      if (m) ((this.slots[m[1]] ||= {})[m[2]] ||= []).push(o);
      if (o.isMesh) { o.frustumCulled = false; if (o.material?.name === 'chip_gem') this.gems.add(o.material); if (o.material?.name === 'skin' && !o.material.userData.dim) { o.material.color.multiplyScalar(0.55); o.material.userData.dim = 1; } }   // 임시 모델 피부가 바닥 위에서 하얗게 떠 보여 어둡게(모델 파일은 안 고침)
    });
    // 몹: 유형마다 모델 하나를 몹마다 복제해 움직인다. 봉인돼 사라진 것은 흩어진 뒤 this.spare 에 두었다가 다시 쓴다(폭주에서는 한 판에 수백 마리)
    this.spare = {}; this.ghosts = [];
    this.mobObjs = new Map();
    this.mixer = new THREE.AnimationMixer(this.runner);
    this.clips = {}; runner.animations.forEach((a) => (this.clips[a.name.replace(/\..*$/, '').toLowerCase()] = a));
    this.ra = new RunnerAnim(this.mixer, this.clips); this.ra.locomote('idle');   // 걷기·달리기 + 겹쳐 재생하는 싸움 동작
    seeThrough(this.runner); this.crowd = overCrowd(this.runner); this.scene.add(this.runner);
    this.sparks = sparks(this.scene); this.rw = runnerWound(this.runner, { fx: this.sparks });   // 부러진 자리의 불꽃(모두 함께 씀), 러너의 상처
    this.buildInstanced();
    this.doors = new Doors(this);
  }
  dress(m) { const bare = m.userData.bare; m.userData = { glass: true }; this.patchCut(m); m.customProgramCacheKey = () => 'glass'; if (!bare) patchLook(m, this.look); }   // 투명 복사본(occlude.js)을 원래 재질과 같은 모습으로
  patchCut(m) {
    const u = this.cut;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRoom: u.room, uWin: u.win, uTint: u.tint, uRoomZ: u.roomZ, uNear: u.near, uHole: u.hole }, this.roomIn.uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
#ifdef USE_INSTANCING
  vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec4 uRoom; uniform vec4 uRoomZ; uniform float uNear; uniform float uHole; uniform vec4 uWin; uniform vec3 uTint; uniform sampler2D uMask; uniform sampler2D uWallT; uniform vec4 uMaskAt; uniform vec3 uEdge; vec3 vRoomN; bool vRoomIn;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (uRoom.w < 900.0) {   // 건물 안: 안쪽을 보는 벽에는 실내 벽 그림을, 바깥쪽 면에는 어두운 단면 색을 입힌다(room.js)
    if (vRoomIn && abs(vRoomN.y) < 0.5) { vec2 t = normalize(vec2(-vRoomN.z, vRoomN.x)); gl_FragColor.rgb = texture2D(uWallT, vec2(dot(vWp.xz, t) / 6.0, vWp.y / 3.2)).rgb * (0.82 + 0.18 * abs(vRoomN.x)); }
    else gl_FragColor.rgb = uEdge * 0.55;
  }
${m.userData.glass ? '  if (vWp.y < 0.35) gl_FragColor.a = 1.0;   // 비친 건물도 밑동은 남겨 어디가 막혔는지 보이게\n' : ''}  if (max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)) > 24.0) gl_FragColor.rgb = vec3(0.01);   // 실처럼 가는 면에서 빛 계산이 튀면 번짐 때문에 흰 점선으로 커진다
  if (uWin.w > 0.5) { float l = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11)); gl_FragColor.rgb = mix(gl_FragColor.rgb, uTint * (0.2 + l * 2.2), 0.6); }`)   // 균열 안: 같은 거리를 균열 색으로 물들인다
        .replace('void main() {', `void main() {
  if (uWin.w > 0.5 && (vWp.y > ${RIFT_H.toFixed(1)} || abs(vWp.x - uWin.x) > uWin.z || abs(vWp.z - uWin.y) > uWin.z)) discard;   // 균열: 네모 밖과 잘린 높이 위를 지운다(RFT-05)
  if (uHole > 0.0 && vWp.y > 0.3 && -(viewMatrix * vec4(vWp, 1.0)).z < uHole) discard;   // 뒤따라가는 카메라와 러너 사이를 막은 벽(chase.js)
  if (uRoom.w < 900.0) {   // 건물 안: 지붕·위층을 자른다. 카메라 쪽 벽은 허리 높이까지 낮춰 러너와 나가는 문이 가리지 않게(FLD-06)
    float q = distance(vWp.xz, uRoom.xy);
    vec2 at = (vWp.xz - uMaskAt.xy) * uMaskAt.zw; if (texture2D(uMask, at).g < 0.5) discard;   // 건물 윤곽 밖은 지운다
    vRoomN = normalize(cross(dFdx(vWp), dFdy(vWp))); if (dot(vRoomN, cameraPosition - vWp) < 0.0) vRoomN = -vRoomN;
    if (vWp.y < 0.6 && vRoomN.y > 0.6) discard;   // 길바닥 대신 가게 바닥(room.js)
    vRoomIn = texture2D(uMask, at + normalize(vRoomN.xz + 1e-5) * 0.4 * uMaskAt.zw).r > 0.5;
    if (uNear > 0.5 && !vRoomIn && abs(vRoomN.y) < 0.5) discard;   // 뒤따라가는 시점: 방 바깥쪽에서 본 벽은 지워 벽 뒤로 물러난 카메라에서도 안이 보인다
    if (q > uRoom.z + 0.8 || vWp.y > mix(uRoom.w, 0.9, (1.0 - uNear) * smoothstep(0.35, 0.7, (dot(vWp.xz, uRoomZ.xy) - uRoomZ.z) / uRoomZ.w))) discard;   // 바깥 도시는 지운다(단절)
  }`);
    };
    m.needsUpdate = true;
  }
  fireAnim(name, opt) { (this.animSeen ||= new Set()).add(name); return this.ra.fire(name, opt); }   // 검사가 어떤 동작이 나갔는지 볼 수 있게 이름을 남긴다
  // 종류별 인스턴싱(DGE-09)
  buildInstanced() {
    const mk = (key, geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, new THREE.Color(1, 1, 1));   // 색 칸을 처음부터 둔다(나중에 생기면 그때 그림 처리 프로그램을 새로 만드느라 멈춘다)
      this.scene.add(im); this.instances[key] = im; return im; };
    const glow = (c, o = 1) => new THREE.MeshStandardMaterial({ color: 0x111122, emissive: c, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.5, transparent: o < 1, opacity: o });
    const mobMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff });   // 빛과 상관없이 성질 색이 그대로 보이게
    // 몹은 사람·동물이 아닌 가상 오류 개체(CBT-02): 기하 도형
    mk('추격', new THREE.OctahedronGeometry(0.6), mobMat(), 400);
    mk('돌진', new THREE.ConeGeometry(0.7, 1.6, 4).rotateX(Math.PI / 2), mobMat(), 200);
    mk('원거리', new THREE.IcosahedronGeometry(0.55), mobMat(), 200);
    mk('무리', new THREE.TetrahedronGeometry(0.45), mobMat(), 400);
    mk('엘리트', new THREE.DodecahedronGeometry(1.4), mobMat(), 8);
    mk('보스', new THREE.TorusKnotGeometry(1.6, 0.5, 80, 10), mobMat(), 2);
    // 몹 탄: 흰 심에서 가장자리로 스러지는 빛 덩어리(전에는 각진 공이 그대로 보였다)
    mk('shot', new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ name: 'shot', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexShader: 'varying vec3 vN, vV, vC; void main() { vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-p.xyz); vC = instanceColor; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vN, vV, vC; void main() { float d = max(0.0, dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vC * pow(d, 2.2) * 1.3 + vec3(1.0, 0.85, 0.8) * smoothstep(0.90, 0.975, d) * 1.6, 1.0); }' }), 300);
    // 발밑 그림자: 몸이 바닥에 붙어 보이게(본뜬 것: 하데스·소울스톤 서바이버 모두 인물 밑이 어둡다). 튀어 오르면 작아져 높이가 읽힌다
    mk('shade', new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadeTex(), color: 0x000000, transparent: true, depthWrite: false, fog: false }), 128).renderOrder = 1;
    // 바닥 예고: 노란 테두리 안이 붉게 차오르고, 다 차는 순간 때린다. 마지막 0.15초는 하얗게 번쩍인다 — 언제 비켜야 하는지가 보이게(RSH-10, 사용자 2026-12-24 "타이밍을 맞춰서 피할 수가 없어")
    // 색 자리에 (찬 만큼, 모양 0 원·1 줄·2 겨눔 줄·3 탄의 꼬리, 긴 쪽 비율)을 싣는다
    mk('tele', new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ name: 'tele', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { edge: { value: new THREE.Color(TELE_COLOR) }, core: { value: new THREE.Color(SIDE.hot) } }, vertexShader: 'varying vec2 vP; varying vec3 vC; void main() { vP = uv * 2.0 - 1.0; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vP; varying vec3 vC; uniform vec3 edge, core;
void main() { float k = vC.x, a = 0.0; vec3 c = core; float last = smoothstep(0.80, 0.86, k);
  if (vC.y < 0.5) { float r = length(vP), aa = fwidth(r); if (r > 1.0) discard; float in1 = smoothstep(k + aa, k - aa, r), rim = smoothstep(0.90, 0.93, r), front = smoothstep(0.10, 0.0, abs(r - k)) * step(r, k + aa);
    a = 0.16 + in1 * 0.34 + front * 0.35; c = mix(core, edge, max(rim, front * 0.7)); a = max(a, rim * 0.95); }
  else if (vC.y < 1.5) { float y = vP.y * 0.5 + 0.5, x = abs(vP.x), tip = 1.0 - x * 0.5 * vC.z; if (y > tip) discard; float in1 = step(y, k * tip), rim = max(smoothstep(0.86, 0.90, x), smoothstep(0.05, 0.03, (tip - y) / max(vC.z, 0.05) * 0.5)), chev = step(0.5, fract((y + x * 0.5 * vC.z) / max(vC.z, 0.05) * 0.8));
    a = 0.14 + in1 * (0.26 + 0.14 * chev); c = mix(core, edge, rim); a = max(a, rim * 0.9); }
  else if (vC.y < 2.5) { float y = vP.y * 0.5 + 0.5, x = abs(vP.x), f = smoothstep(1.0, 0.75, y); a = (smoothstep(1.0, 0.8, x) * 0.16 + smoothstep(1.0 - k * 0.98, 1.05 - k, 1.0 - x) * 0.4) * f; c = mix(core, edge, 0.25); }
  else if (vC.y > 3.5 && vC.y < 4.5) { float r = length(vP), aa = fwidth(r), q = (r - vC.z) / (1.0 - vC.z); if (r > 1.0 || r < vC.z) discard; float in1 = smoothstep(k + aa * 2.0, k - aa * 2.0, q), rim = max(smoothstep(0.93, 0.95, r), smoothstep(vC.z + 0.035, vC.z + 0.015, r)), front = smoothstep(0.12, 0.0, abs(q - k)) * step(q, k + aa);   // 고리: 안에서 밖으로 차오른다. 비어 있는 가운데가 안전한 자리
    a = 0.16 + in1 * 0.32 + front * 0.3; c = mix(core, edge, max(rim, front * 0.7)); a = max(a, rim * 0.95); }
  else if (vC.y > 4.5 && vC.y < 5.5) { float r = length(vP), aa = fwidth(r), g = r > 0.001 ? vP.y / r : 1.0; if (r > 1.0 || g < vC.z) discard; float away = r * sin(acos(clamp(vC.z, -1.0, 1.0)) - acos(clamp(g, -1.0, 1.0))), in1 = smoothstep(k + aa, k - aa, r), rim = max(smoothstep(0.92, 0.95, r), smoothstep(0.045, 0.02, away)), claw = step(0.62, fract(acos(clamp(g, -1.0, 1.0)) * 4.0 + 0.3)) * in1;   // 부채꼴: 앞만 위험하다
    a = 0.16 + in1 * 0.28 + claw * 0.12; c = mix(core, edge, rim); a = max(a, rim * 0.95); }
  else if (vC.y > 5.5) { float x = abs(vP.x), y = abs(vP.y), in1 = step(x, k), rim = max(smoothstep(0.86, 0.90, x), smoothstep(0.985, 0.99, y)); a = 0.14 + in1 * 0.36; c = mix(core, edge, rim); a = max(a, rim * 0.9); }   // 십자: 가운데 줄에서 양옆으로 차오른다
  else { float y = vP.y * 0.5 + 0.5, x = abs(vP.x); a = pow(max(0.0, 1.0 - x), 1.4) * y * y * 0.75; last = 0.0; }
  c = mix(c, vec3(1.0, 0.9, 0.55), last * (a > 0.8 ? 0.9 : 0.25)); gl_FragColor = vec4(c * (a > 0.8 ? 1.0 + last * 0.5 : 1.0), a); }` }), 96).renderOrder = 2;
    mk('box', new THREE.BoxGeometry(0.8, 0.6, 0.6), glow(0xffc04a), 64);
    // 입구(FLD-09): 어두운 문짝 + 빛나는 문틀 + 바닥 빛. doorX 는 같은 문틀을 가린 것 너머로 비춰 뒤쪽 벽의 입구도 보이게 한다(사용자 2026-12-22 "내가 안 보이는 쪽 입구 잘 보여야")
    { const arch = (o, i, top, inn) => new THREE.Shape().moveTo(-o, 0).lineTo(-o, top).lineTo(o, top).lineTo(o, 0).lineTo(i, 0).lineTo(i, inn).lineTo(-i, inn).lineTo(-i, 0).closePath(), frame = new THREE.ExtrudeGeometry(arch(1.26, 1.17, 2.66, 2.57), { depth: 0.12, bevelEnabled: false });
      // 문틀은 건물 쇠틀과 같은 어두운 색으로 두껍게, 그 안쪽에 가는 빛 줄만 남긴다(전에는 빛나는 판이 통째로 떠 보였다). 위에는 짧은 차양
      const caseG = mergeGeometries([new THREE.ExtrudeGeometry(arch(1.55, 1.26, 2.98, 2.66), { depth: 0.26, bevelEnabled: false }), new THREE.BoxGeometry(3.5, 0.12, 1).translate(0, 3.04, 0.5).toNonIndexed()]);
      mk('doorC', caseG, new THREE.MeshStandardMaterial({ color: 0x2a3137, roughness: 0.55, metalness: 0.6 }), 128); mk('doorO', new THREE.PlaneGeometry(2.34, 2.57).translate(0, 1.285, 0.02), new THREE.MeshBasicMaterial({ map: streetTex() }), 32);
      // 문은 늘 활짝 열려 있다: 불 켜진 안쪽이 보이고 문짝 두 장이 바깥벽 쪽으로 젖혀 있다(사용자 2026-12-22 "문도 그냥 다 열려있고 오픈 형태고")
      mk('door', new THREE.PlaneGeometry(2.34, 2.57).translate(0, 1.285, 0.02), peekMat(), 128).geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(256), 2).setUsage(THREE.DynamicDrawUsage));
      const wing = new THREE.PlaneGeometry(1.1, 2.5).translate(0.55, 1.25, 0), W = [wing.clone().rotateY(-0.4).translate(1.35, 0, 0.1), wing.clone().rotateY(0.4 - Math.PI).translate(-1.35, 0, 0.1)], pos = [], idx = [];
      W.forEach((q, i) => { pos.push(...q.attributes.position.array); idx.push(...[...q.index.array].map((v) => v + i * 4)); }); const wings = new THREE.BufferGeometry(); wings.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wings.setIndex(idx);
      mk('doorW', wings, new THREE.MeshBasicMaterial({ color: 0x33424f, side: THREE.DoubleSide }), 128);
      mk('doorF', frame, new THREE.MeshBasicMaterial({ color: 0xffffff }), 160);
      mk('doorX', frame, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false }), 160).renderOrder = 10; }
    this.doorPadMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
    mk('doorPad', new THREE.PlaneGeometry(2.7, 1.6).rotateX(-Math.PI / 2).translate(0, 0.07, 0.9), this.doorPadMat, 160);
    // 균열 입구: 세로로 찢긴 빛 + 바닥 고리
    this.riftMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    mk('rift', new THREE.PlaneGeometry(1.4, 9).translate(0, 4.5, 0), this.riftMat, 16);
    mk('riftRing', new THREE.RingGeometry(2.6, 3, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.8, side: THREE.DoubleSide }), 16);
    // 탐지 화살표(FLD-05): 러너 발밑에서 가장 가까운 균열 쪽
    const arrow = new THREE.Shape(); arrow.moveTo(0, 1.2); arrow.lineTo(0.7, 0); arrow.lineTo(0.25, 0.15); arrow.lineTo(0, -0.2); arrow.lineTo(-0.25, 0.15); arrow.lineTo(-0.7, 0); arrow.closePath();
    this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.9, depthWrite: false }));
    this.arrow.renderOrder = 5; this.scene.add(this.arrow);
    // 러너 발밑 고리(어디 있는지 늘 보이게)
    this.foot = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x19f0ff, transparent: true, opacity: 0.8, depthWrite: false }));
    this.scene.add(this.foot);
    // 선(이어짐·스킬 줄기)
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9 }));
    this.lines.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 6), 3));
    this.lines.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(600 * 6), 3));
    this.lines.frustumCulled = false; this.scene.add(this.lines);
    this.pen = new PenView(this.scene);   // 가두기 빛줄과 울타리(SKL-17)
    this.fxv = new Vfx(this.scene, (x, y, r) => this.flatAt?.(x, y, r) ?? 0); this.foe = new FoeFx(this.fxv);
    this.flashes = [];   // 스킬 원·봉인 고리 같은 짧은 그림
    this.litCol = new THREE.Color(); this.hitT = new Map(); this.zoom = 1; this.zooms = { camC: 1, camT: 1 }; this.fov = CAM.fov;   // 카메라 거리 배율(0.6~1.5, 시점마다 따로)과 뒤따라가는 시점의 시야각
    this.loot = [];      // 땅에 떨어진 보상 이름표 {x,y,text,c,t} — 다가가면 빨려 들어옴(장르 관례: 바닥 이름표)   // 몹 id → 맞고 번쩍이는 남은 시간
    // 빛나는 탄·줄기(더해지는 빛: 색을 줄이면 흐려진다), 채운 원(맞은 자리 불꽃·휩쓸기 판)
    this.boltMesh = (() => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 120); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
    this.discMesh = (() => { const im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 120); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
    this.flashMesh = this.instances.flash = (() => { const im = new THREE.InstancedMesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), 80); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
  }
  // 변형된 거리(RFT-05): 도시 그림을 낮게 잘라 물들이고(patchCut), 막힌 칸을 덩어리로 덮고, 잘린 조각을 띄운다. 막힌 칸은 규칙부가 준 땅 그대로라 보이는 벽 = 부딪히는 벽
  buildRift(run, ctx) {
    this.riftG.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.riftG.clear();
    const p = planRift(ctx, run.x, run.y), { land, cx, cy, w: W } = p, n = land.n, H = RIFT_H, col = ATTR_COLOR[run.attr] ?? RIFT_COLOR;
    const at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? 1 : land.g[j * n + i] === 0 ? 0 : 1), X = (i) => land.x0 + i, Z = (j) => -(land.y0 + j);
    const pos = [], nor = [], uv = [], idx = [], edge = [];
    const quad = (a, b, c, d, nx, ny, nz) => { const k = pos.length / 3; for (const v of [a, b, c, d]) { pos.push(...v); nor.push(nx, ny, nz); uv.push(ny ? 0.02 : (v[0] - v[2]) / 8, ny ? 0.98 : v[1] / H); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (at(i, j)) { let e = i; while (e < n && at(e, j)) e++; quad([X(i), H, Z(j)], [X(e), H, Z(j)], [X(e), H, Z(j + 1)], [X(i), H, Z(j + 1)], 0, 1, 0); i = e; }   // 윗면(가로로 이어진 칸을 한 장으로)
    // 옆면과 윗모서리 빛 줄: 막힌 칸과 바닥이 맞닿은 곳만
    for (let j = 0; j <= n; j++) for (const sd of [0, 1]) for (let i = 0; i < n; i++) { const w = (q) => q < n && (sd ? at(q, j - 1) && !at(q, j) : !at(q, j - 1) && at(q, j)); if (!w(i)) continue; let e = i; while (w(e)) e++; quad([X(i), 0, Z(j)], [X(e), 0, Z(j)], [X(e), H, Z(j)], [X(i), H, Z(j)], 0, 0, sd ? -1 : 1); edge.push(X(i), H + .02, Z(j), X(e), H + .02, Z(j)); i = e; }
    for (let i = 0; i <= n; i++) for (const sd of [0, 1]) for (let j = 0; j < n; j++) { const w = (q) => q < n && (sd ? at(i - 1, q) && !at(i, q) : !at(i - 1, q) && at(i, q)); if (!w(j)) continue; let e = j; while (w(e)) e++; quad([X(i), 0, Z(j)], [X(i), 0, Z(e)], [X(i), H, Z(e)], [X(i), H, Z(j)], sd ? 1 : -1, 0, 0); edge.push(X(i), H + .02, Z(j), X(i), H + .02, Z(e)); j = e; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const block = new THREE.MeshStandardMaterial({ color: 0x24103f, roughness: 0.8, emissive: 0xffffff, emissiveMap: this.riftWallTex ||= riftWallTex(), emissiveIntensity: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const line = new THREE.LineBasicMaterial({ color: RIFT_COLOR, transparent: true, opacity: 0.8 });
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
    const grid = new THREE.GridHelper(W * 2, W / 2, col, col); grid.material.transparent = true; grid.material.opacity = 0.32; grid.position.set(cx, 0.03, -cy);
    const wall = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W * 2, 6, W * 2)), line); wall.position.set(cx, 3, -cy);   // 잘라 낸 네모의 가장자리
    this.riftG.add(new THREE.Mesh(geo, block), new THREE.LineSegments(eg, line), grid, wall);
    // 떠 있는 조각: 막힌 칸 위에서 천천히 오르내린다(보기 전용)
    let k = 99; const rnd = () => { k = (k * 16807 + 7) % 2147483647; return k / 2147483647; };
    const tops = []; for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) if (at(i, j) && at(i - 1, j) && at(i + 1, j) && at(i, j - 1) && at(i, j + 1)) tops.push([X(i) + 0.5, Z(j) - 0.5]);
    this.bits = Array.from({ length: Math.min(260, tops.length) }, () => { const [x, z] = tops[Math.floor(rnd() * tops.length)]; return { x, z, h: H + 0.7 + rnd() * 2, sc: 0.35 + rnd() * 1.1, e: [rnd(), rnd() * 3, rnd()], ph: rnd() * 6.3 }; });
    const cube = new THREE.BoxGeometry(1, 0.6, 1); this.bitMesh = new THREE.InstancedMesh(cube, new THREE.MeshStandardMaterial({ color: 0x2a1150, roughness: 0.7, emissive: RIFT_COLOR, emissiveIntensity: 0.35 }), this.bits.length); this.bitMesh.frustumCulled = false; this.riftG.add(this.bitMesh);
    // 보스 자리 표시: 엘리트를 봉인하면 밝아진다
    this.bossRing = new THREE.Mesh(new THREE.RingGeometry(ctx.C['rft.boss_open'] - 0.5, ctx.C['rft.boss_open'], 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
    this.bossRing.position.copy(V(p.boss[0], p.boss[1], 0.06)); this.riftG.add(this.bossRing);
    // 지도 바탕
    const cv = this.riftImg = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'), img = g.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) img.data.set(at(i, j) ? [92, 40, 128, 255] : [26, 10, 44, 255], ((n - 1 - j) * n + i) * 4);
    g.putImageData(img, 0, 0); this.plan = p; this.cut.win.value.set(cx, -cy, W, 1);
  }
  // 90초 폭주 방·보스전 방: 한 번 지어 두고 다시 쓴다. 도시는 통째로 숨긴다(안에서는 바깥과 단절)
  enterRush(ctx, boss) {
    this.rushRoom ||= new RushRoom(this); this.bossRoom ||= new RushRoom(this, BOSS_ROOM, 'boss'); this.plan = boss ? bossPlan(ctx) : rushPlan(ctx); this.bits = null; this.cut.win.value.w = 0; (boss ? this.bossRoom : this.rushRoom).edge = 0; if (!boss) this.rushRoom.dress(this.now.run.attr, this.now.run.tier);
    const l = this.plan.land, n = l.n, cv = this.riftImg = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'), { w, h } = boss ? BOSS_ROOM : RUSH_ROOM;
    g.fillStyle = boss ? '#a85426' : '#a83480'; g.fillRect(n / 2 - w / 2 - 1, n / 2 - h / 2 - 1, w + 2, h + 2); g.fillStyle = '#141822'; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (l.g[j * n + i] === 0) g.fillRect(i, n - 1 - j, 1, 1);
  }
  // 한 장면 그리기. a = 틱 사이 보간(0~1)
  render(s, prev, ctx, a, dt, hover) {
    this.dt = dt;
    this.og.clearRect(0, 0, this.oW, this.oH);
    if (!this.runner || !s || !s.runner) { this.post?.render(this.scene, this.cam); return; }
    if (!this.mapImg) this.buildMinimap(ctx);
    this.occ ||= new Occluder(this, ctx.city);
    const inRift = s.mode === 'rift', rush = inHall(s);   // rush: 싸움터 건물 안(폭주·보스전)
    const rk = inRift ? s.run.kind + s.run.rift + ':' + s.run.x + ',' + s.run.y : '';
    if (this.riftKey !== rk) { this.riftKey = rk; if (rush) { this.now = s; this.enterRush(ctx, isBoss(s)); } else if (inRift) this.buildRift(s.run, ctx); else this.cut.win.value.w = 0; this.scene.background.setHex(rush ? 0x040510 : inRift ? 0x0c0216 : SKY); this.scene.fog.color.setHex(rush ? 0x0c0e22 : inRift ? 0x1a0628 : MIST); }
    if (rush && this.wasHall === false && (this.calm ?? 1) === 1) this.chase.rise(); this.wasHall = rush;   // 도시에서 막 들어왔다
    // 정화도만큼 거리가 밝아진다(CTY-04): cty.light_steps 단계마다 한 번. 도시에 있을 때만 바뀌므로 싸우고 나온 순간 밝아지는 것이 보인다
    { const n = ctx.C['cty.light_steps'], to = inRift ? null : Math.floor(s.zones.z0.purify / (100 / n) + 1e-6) / n; if (to !== null) { this.day = this.day === undefined || to < this.day ? to : this.day + Math.min(to - this.day, dt * 0.12); this.scene.background.setHex(SKY).lerp(DAWN[0], this.day); this.scene.fog.color.setHex(MIST).lerp(DAWN[1], this.day); } const k = inRift ? 0 : this.day; this.hemi.intensity = 0.95 + 1.6 * k; this.renderer.toneMappingExposure = 1.05 * (1 + 1.1 * k); }
    if (this.crowdOn !== rush) { this.crowdOn = rush; for (const o of this.crowd) o.visible = rush; }
    this.riftG.visible = inRift && !rush; this.cityG.visible = !rush; { const now = isBoss(s) ? this.bossRoom : this.rushRoom; for (const h of [this.rushRoom, this.bossRoom]) if (h) h.G.visible = rush && h === now; if (rush) now.update(s, ctx, performance.now() / 1000); } this.scene.fog.density = inRift ? 0.01 : 0.0034;
    // 간발의 회피로 느려진 동안(EDG-01) 러너는 제 속도, 나머지는 느린 시간 wa·wdt 로 그린다
    const wa = this.worldA ?? a, wdt = this.worldA === null || this.worldA === undefined ? dt : dt / ctx.C['edg.slow_rate'];
    const lerp = (o, key) => { const p = prev && prev.get(key), q = key === 'runner' ? a : wa; return p && !inRift === !p.rift ? [p.x + (o.x - p.x) * q, p.y + (o.y - p.y) * q] : [o.x, o.y]; };
    const R = s.runner, [rx, ry] = lerp(R, 'runner');
    // 바닥 높이: 도시의 보도는 길보다 솟아 있다(FLD-08). 납작한 표시는 둘레에서 가장 높은 바닥에 맞춰 턱에 걸쳐도 묻히지 않게 한다
    const gh = (x, y) => (inRift ? 0 : inB ? ROOM_FLOOR : ctx.city.height(x, y)), inB = R.inB >= 0 && !inRift, flat = (x, y, r) => Math.max(gh(x, y), gh(x - r, y), gh(x + r, y), gh(x, y - r), gh(x, y + r)) + 0.05;
    this.flatAt = flat; const far = Math.hypot(rx - (this.hx ?? 1e9), ry - (this.hy ?? 1e9)) > 3; this.hx = rx; this.hy = ry;
    const rh = this.gyR = far ? gh(rx, ry) : (this.gyR || 0) + (gh(rx, ry) - (this.gyR || 0)) * Math.min(1, dt * 18);   // 턱을 오르내릴 때 튀지 않게
    // 러너
    this.runner.position.copy(V(rx, ry, rh));
    const face = Math.atan2(R.fx, -R.fy);   // 모델 앞 = +Z, 게임 북쪽(+y) = 세상 -Z 라서 y 부호를 뒤집는다(전에는 남북이 거꾸로 보였음)
    this.runner.rotation.y = this.runner.rotation.y + angDiff(this.runner.rotation.y, face) * Math.min(1, dt * 12);
    this.rollS = ctx.C['cbt.roll_s'];
    this.ra.locomote(R.roll > 0 || R.moving > ctx.C['fld.walk_speed'] * 0.65 ? 'run' : R.moving > 0.3 ? 'walk' : 'idle');
    const down = s.mode === 'rift' && R.hp <= 0;                                   // 균열에서 쓰러지면 누운 채로, 다시 시작하면 일어남
    if (down && !this.downOn) { this.downOn = true; this.ra.fire('down'); } else if (!down && this.downOn) { this.downOn = false; this.ra.reset(); }
    this.ra.face = face; this.ra.update(dt); this.rw.set(R.hp > 0 ? 1 - R.hp / maxHp(s, ctx) : 0); this.rw.tick(dt); this.runner.visible = !(R.safe > 0 && !down && (this.calm ?? 1) === 1 && Math.floor(this.ra.t * 18) % 3 === 0);   // 맞은 뒤 잠깐 더 맞지 않는 동안 깜빡인다(RSH-10)
    // 눈에 보이는 몸은 규칙의 위치를 가속하며 따라간다(runner_anim.js). 발밑 고리·빛·체력 줄은 보이는 몸에 맞춘다
    const seen = !far && this.ra.vis?.x, bx = seen ? seen[0] : rx, by = seen ? -seen[2] : ry;
    if (R.guard > 0) { this.guardT = (this.guardT || 0) - dt; if (this.guardT <= 0) { this.guardT = 0.28; this.flashes.push({ kind: 'ring', x: R.x, y: R.y, r: 1.7, t: 0.4, T: 0.4, c: 0x66d9ff, grow: true }); } }   // 막(실드 계열)이 켜진 동안 푸른 고리가 퍼진다(SKL-14)
    // 몸짓(보기 전용): 구르기 = 크게 숙이고 낮아짐, 공격 = 겨눈 쪽으로 짧게 내지름. 지금 모델에 공격 동작이 없어 몸 전체를 기울인다
    this.atkT = Math.max(0, (this.atkT || 0) - dt);
    const clipRoll = !!this.ra.clips.roll, clipShot = !!this.ra.clips.shot;   // 동작이 들어 있으면 몸 기울이기 시늉은 쓰지 않는다
    const rollK = !clipRoll && R.roll > 0 ? Math.sin(Math.min(1, 1 - R.roll / sec0(ctx, 'cbt.roll_s')) * Math.PI) : 0, atkK = !clipShot ? Math.sin((this.atkT / 0.16) * Math.PI) * (this.atkT > 0 ? 1 : 0) : 0;
    this.runner.rotation.order = 'YXZ'; this.runner.rotation.x = rollK * 0.9 + atkK * 0.22;
    this.runner.scale.set(1, 1 - rollK * 0.35, 1);
    if (atkK > 0) { this.runner.position.x += Math.sin(face) * atkK * 0.25; this.runner.position.z += Math.cos(face) * atkK * 0.25; }
    this.foot.position.copy(V(bx, by, flat(bx, by, 0.7))); this.runLight.position.copy(V(bx, by - (rush ? 1.4 : 0), rush ? 2.6 : 3)); this.lit = Math.max(0, (this.lit || 0) - dt * 3.2); this.runLight0 ??= [this.runLight.intensity, this.runLight.color.getHex()]; this.runLight.intensity = this.runLight0[0] * ((rush ? 4.4 : 1) + this.lit * 3); this.runLight.color.setHex(this.runLight0[1]); if (this.lit > 0) this.runLight.color.lerp(this.litCol.setHex(this.litC), Math.min(1, this.lit));
    this.foot.material.color.setHex(R.st.wet > 0 ? 0x3c7bff : R.st.heat > 0 ? 0xff6a2a : R.st.inf > 0 ? 0x6bff6b : 0x19f0ff);
    this.applyGear(s);
    // 문턱에서 밖을 보고 있으면(이미 나온 것으로 그린다) 카메라와 러너 사이, 그리고 지나는 벽 두께까지 그리지 않는다: 나오는 동안 러너가 벽에 묻히지 않게(뒤따라가는 시점)
    const own = !this.chase.on ? -1 : R.inB >= 0 ? R.inB : ctx.city.at(rx - R.fx * 1.2, ry - R.fy * 1.2) - 2;
    const sill = own >= 0 && ctx.city.buildings[own].doors.some((d) => { const x = rx - d[0], y = ry - d[1], a = x * d[2] + y * d[3]; return a > -0.6 && a < 1.4 && Math.abs(x * d[3] - y * d[2]) < 1.5 && R.fx * d[2] + R.fy * d[3] > 0.3; }), inNo = sill ? -1 : R.inB;
    // 카메라: 러너를 따라 남쪽 위에서
    // 폭주 방에서는 카메라가 러너를 덜 따라가 방 가운데로 치우친다: 벽에 붙으면 화면 절반이 벽 너머 빈 곳이 되고 몹이 안 보였다. 비율이라 어디서도 툭 멈추지 않는다
    const boxed = rush && s.run.opened && (this.focusBox || performance.now() < (this.boxTill || 0));   // 상자를 여는 동안 카메라가 상자 쪽으로 다가간다
    const cm = rush ? CAM_RUSH : inRift ? CAM_RIFT : CAM, turner = isBoss(s) ? s.cb.mobs.find((m) => m.mode === 'shift') : null;   // 변신하는 보스: 카메라가 다가간다(BOS-07)
    const [fx, fy, fh] = this.follow.step(turner ? [rx * 0.25 + turner.x * 0.75, ry * 0.25 + turner.y * 0.75, rh] : boxed ? [rx * 0.35 + roomOf(s).box[0] * 0.65, ry * 0.35 + roomOf(s).box[1] * 0.65, rh] : rush ? [...RUSH_LEAN(rx, ry), rh] : [rx, ry, rh], dt, far || this.wasRift !== inRift), cutTo = this.wasRift !== inRift; this.wasRift = inRift;
    const camT = V(fx, fy + cm.ahead, 0);
    this.zoom += (this.zoomT * (turner ? 0.62 : this.worldA != null ? 0.88 : boxed ? 0.72 : rush && s.run.phase === 'loot' && !s.run.opened ? 1.18 : 1) - this.zoom) * Math.min(1, dt * (turner || boxed || this.wasBoxed || (rush && s.run.phase === 'loot') ? 3 : 8));   // 다 버티면 한 발 물러나 가운데 떨어지는 상자가 보이게 한다
    this.wasBoxed = boxed || (this.wasBoxed && this.zoom < this.zoomT * 0.97);
    const want = V(fx, fy - cm.back * this.zoom, cm.h * this.zoom);   // 휠로 가깝게·멀게(장르 관례). 비율만 바꾸므로 각도는 그대로
    this.top.lerp(want, Math.min(1, dt * 6)); const jump = this.top.distanceTo(want) > 40; if (jump) this.top.copy(want);
    this.chase.place(this.cam, this.top, camT, ctx.city, this.occ, fx, fy, fh, this.zoom, inRift ? -1 : inNo, jump || cutTo, dt); { const k = this.chase.k, f = CAM.fov + (this.fov - CAM.fov) * k * k * (3 - 2 * k); if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } }   // 시야각은 뒤따라가는 시점에서만 바뀐다: 싸움터는 누구에게나 같은 만큼 보인다
    this.cut.hole.value = sill ? this.chase.dist + 0.8 : this.chase.hole;
    const chase = this.chase.on;
    if (this.shake > 0 && !this.shakeOn) this.shake = 0;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.5); const k = this.shake * this.shake * 0.35; this.cam.position.x += (Math.random() - .5) * k; this.cam.position.y += (Math.random() - .5) * k; }   // 흔들림(보기 전용, 규칙부와 무관)
    const b = inNo >= 0 && !inRift ? ctx.city.buildings[inNo] : null;
    if (b) { const w = (b.box[2] - b.box[0]) / 2, h = (b.box[3] - b.box[1]) / 2; this.cut.room.value.set(b.c[0], -b.c[1], Math.sqrt(w * w + h * h) + 2, 3.2); const [ux, uz] = chase ? [-Math.cos(this.chase.yaw), Math.sin(this.chase.yaw)] : [0, 1], e = Math.abs(ux) * w + Math.abs(uz) * h; this.cut.roomZ.value.set(ux, uz, ux * b.c[0] - uz * b.c[1] - e, Math.max(1, e * 2)); this.cut.near.value = chase ? 1 : 0; }   // 위에서 볼 때는 카메라 쪽 벽을 낮추고, 뒤따라갈 때는 카메라와 방 사이의 벽만 지운다
    else this.cut.room.value.set(0, 0, 0, 9999);
    this.roomIn.enter(b ? inNo : -1, ctx.city, this.occ, ROOM_FLOOR);
    // 건물 안에서는 바깥과 단절: 바깥 도시·몹·사람·이름표·입구 표시를 보이지 않게(사용자 2026-12-19 "건물 안에 들어왔을 때는 외부랑 단절")
    this.room = b ? { x: b.c[0], y: b.c[1], r: this.cut.room.value.z + 0.8 } : null;
    this.occ.update(rx, ry, this.cam.position, dt, { off: rush || chase, skip: b ? inNo + 1 : 0, cap: inRift ? RIFT_H : Infinity });
    // 건물 안에서는 그 건물 바닥에 있는 것만 보인다(둥글게 재면 벽 너머 길의 물건 이름이 비쳤다)
    const inRoom = this.inRoom = (x, y) => !this.room || [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => ctx.city.at(x + i, y + j) === inNo + 2);
    // 몹
    const mobs = mobsOf(s);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    const t = performance.now() / 1000;
    const bars = [];
    for (const k of ['추격', '돌진', '원거리', '무리', '엘리트', '보스']) this.instances[k].count = 0;
    const closeMobs = mobs.filter((m) => !m.sealed && inRoom(m.x, m.y) && len2(m.x - rx, m.y - ry) < 48 * 48).sort((p, q) => len2(p.x - rx, p.y - ry) - len2(q.x - rx, q.y - ry)).slice(0, rush ? 90 : 60);
    const keep = new Set(), sh = this.instances.shade; let ns = 0;
    const shade = (x, y, r) => { if (ns < 128) sh.setMatrixAt(ns++, M.compose(V(x, y, 0.045 + (flat(x, y, 0.5) - 0.05)), Q.identity(), S.set(r, 1, r))); }; shade(rx, ry, 1.1);
    this.foe.begin(wdt); if (s.run) this.foe.q = Math.min(1, ((s.run.tier || 1) - 1) / (ctx.C['rsh.need'].length - 1)); const hall = inHall(s);
    for (const m of closeMobs) {
      const [x, y] = lerp(m, m.id); keep.add(m.id);
      const o = this.mobObj(m);
      const px = o.root.position.x - o.off[0], pz = o.root.position.z - o.off[1]; o.root.rotation.y -= o.off[2]; o.off[0] = o.off[1] = o.off[2] = 0;   // 몸짓으로 옮긴 만큼은 걸음으로 세지 않는다
      const hop = m.mode === 'leap' ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, ((1 - (m.timer - wa) / m.lt) - 0.3) / 0.7)))) * 4.5 : 0;   // 내려찍기: 솟았다 떨어진다
      o.root.position.copy(V(x, y, hop)); const stop = this.react(o, m, dt); shade(x + o.ix, y + o.iy, m.r * (m.elite || m.boss ? 1.5 : 1.7));
      const moved = Math.hypot(o.root.position.x - px, o.root.position.z - pz) / Math.max(wdt, 1e-3);
      const face = Math.atan2(m.mode === 'dash' ? m.dx : (R.x - m.x), -(m.mode === 'dash' ? m.dy : (R.y - m.y)));
      o.root.rotation.y += angDiff(o.root.rotation.y, face) * Math.min(1, dt * 10); if (hall) { if (!stop) this.foe.trail(o, m, x, y); this.foe.pose(o, m, stop ? 0 : wdt, ctx); }   // 몹마다 다른 자세와 자취(RSH-13, foefx.js)
      // 동작: 약화 = 쓰러짐, 방금 때림 = 주먹, 움직임 = 걷기·달리기, 아니면 서 있기
      const hitNow = m.cd > m.cdMax - 8 && m.cd > 0;
      const anim = m.weak ? 'Death' : m.mode === 'dash' ? 'Running' : m.busy > 0 || m.mode === 'windup' ? 'Jump' : hitNow ? 'Punch' : moved > 0.3 ? (moved > 4 ? 'Running' : 'Walking') : 'Idle';
      this.shape(o, m, wdt); const calm = /^(Idle|Walking|Running)$/.test(anim);
      const turn = m.mode === 'shift' && o.turn > 0;
      this.mobPlay(o, turn || o.turn > 0 && !m.weak && m.mode !== 'dash' && m.mode !== 'windup' && m.mode !== 'aim' && !(m.boss && m.busy > 0) ? 'Shift' : anim); o.mixer.timeScale = turn ? o.turnK || 1 : calm ? o.grow.pace() : 1;   // 예고·공격은 규칙부의 시간에 맞춰야 하므로 빠르기를 바꾸지 않는다
      o.mixer.update(stop ? 0 : wdt); o.grow.tick(wdt); o.wound.tick(dt);
      // 색: 성질 색, 상태(꺼짐·감전·과열)는 몸 빛으로. 약해지면 회색, 꺼지면 어둡게
      o.holo.foe(); o.holo.tint(m.weak ? 0x555a70 : TRAIT_COLOR[m.trait] ?? 0xff2bd6, m.weak ? 0x8a90a8 : m.trait === '드러난 회로' ? 0xff4be0 : 0x19f0ff);
      const heat = m.st.heat > 0 ? Math.min(1, m.st.heat / ctx.C['cbt.heat_max']) : 0;
      const ready = (m.mode === 'windup' || m.mode === 'aim') && !m.weak ? 0.35 + 0.65 * Math.abs(Math.sin(this.ra.t * 13)) : 0;   // 덤비기 직전: 몸이 노랗게 깜빡인다(RSH-10)
      o.holo.glow(m.mode === 'shift' ? C.setHex(0xffffff).multiplyScalar(0.35 + 0.5 * Math.abs(Math.sin(this.ra.t * 9))).getHex() : ready ? C.setHex(TELE_COLOR).multiplyScalar(ready * 1.3).getHex() : m.st.off > 0 ? 0x000000 : m.st.stun > 0 || m.st.shock > 0 ? 0x88ddff : heat > 0 ? C.setHex(0xff3a00).multiplyScalar(0.3 + heat).getHex() : m.mark > 0 ? 0xe0b800 : m.st.inf > 0 ? 0x1f9a2a : m.seed ? 0x7fd62a : m.st.wet > 0 ? 0x1f4fc0 : 0x000000);
      o.holo.glitch(m.weak ? 1.6 : m.mode === 'shift' ? 2 : m.mode === 'tired' ? 1.4 : m.st.off > 0 || m.st.stun > 0 ? 1.2 : 0.35);   // 멈추거나 약해지면 크게 지직거린다
      // 맞으면 몸 전체가 잠깐 하얗게 번쩍(장르 관례: 때린 손맛)
      o.holo.flash(o.lit > 0 ? (this.calm ?? 1) * (0.3 + 0.5 * Math.min(1, (o.kick || 0) / 1.5)) * Math.min(1, o.lit / 0.05) : 0);
      // 큰 몹(보스·엘리트)이 러너와 카메라 사이에 서면 반쯤 비친다 — 러너와 바닥 예고가 가려지지 않게
      const big = m.boss || m.elite;
      if (big) { const cover = y < ry && y > ry - (m.boss ? 9 : 5) && Math.abs(x - rx) < Math.max(m.boss ? 3.5 : 2, o.grow.radius()); o.op = (o.op ?? 1) + ((cover ? 0.3 : 1) - (o.op ?? 1)) * Math.min(1, dt * 8); o.holo.opacity(o.op); }
      if (len2(x - rx, y - ry) < 32 * 32) bars.push([m, x, y, o.grow.height() + 0.3]);
    }
    // 사라진 몹: 곁에서 봉인된 것은 흩어지며 사라지고, 판이 바뀌었거나 멀면 바로 치운다
    const place = s.mode + (s.run?.kind || '') + (s.run?.place || s.run?.rift || ''), moved = place !== this.placeKey; this.placeKey = place;
    for (const [id, o] of this.mobObjs) if (!keep.has(id)) { this.mobObjs.delete(id); if (moved) this.putAway(o); else { o.fade = 0; o.gt = 0; this.ghosts.push(o); } }
    for (const o of this.ghosts) { if (moved || o.fade >= 1) this.putAway(o); else this.fly(o, dt, shade); }
    this.ghosts = this.ghosts.filter((o) => o.root.parent); sh.count = ns; sh.instanceMatrix.needsUpdate = true;
    holoTime.value += dt; this.sparks.tick(dt);
    if (inRift && !rush && s.run) this.fetchCast(bossCast(twiceBoss(s.run)));
    else { const p = isBoss(s) ? s.run : !inRift && (s.places || []).find((q) => q.kind === 'boss' && len2(q.x - rx, q.y - ry) < 60 * 60); if (p) this.fetchCast(bossCast(p.boss === 'furnace')); }   // 보스 문에 다가가면 그 보스를 미리 받아 둔다
    this.drawNpcs(ctx, dt, inRift, rx, ry);
    // 탄
    { const im = this.instances.shot, L = s.cb.shots; im.count = Math.min(L.length, 300); if (hall) { this.foe.shots(L); this.foe.falls(s.cb.tele, mobs, ctx); }
      for (let i = 0; i < im.count; i++) { const b = L[i]; im.setMatrixAt(i, M.compose(V(b.x - b.vx * ctx.dt * (1 - wa), b.y - b.vy * ctx.dt * (1 - wa), 1), shotTurn(Q, b, t), b.act === '쏘기' ? S.set(b.r * 1.2, b.r * 1.2, b.r * 3.1) : b.act === '세 갈래' ? S.set(b.r * 3.1, b.r * 0.9, b.r * 1.5) : S.setScalar(b.r * 2.3))); im.setColorAt(i, C.setHex(SIDE.hot).multiplyScalar(1.6)); }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // 바닥 예고(CBT-05·RSH-10): 원·줄, 원거리가 겨누는 줄, 날아오는 탄이 지나온 자리
    { const im = this.instances.tele, col = new THREE.Color(); let n = 0; const put = (x, y, w, l, dx, dy, k, kind, mid, more = w / l) => { if (n > 95) return; Q.setFromEuler(new THREE.Euler(0, Math.atan2(-dx, dy), 0)); im.setMatrixAt(n, M.compose(V(x + dx * l * mid, y + dy * l * mid, 0.05 + n * 0.0004), Q, S.set(w / 2, 1, l / 2))); im.setColorAt(n++, col.setRGB(k, kind, more)); };
      for (const e of s.cb.tele) { const k = Math.min(1, 1 - (e.t - wa) / (e.T || ctx.C['cbt.telegraph_s'] / ctx.dt)); if (e.kind === 'circle') put(e.x, e.y, e.r * 2, e.r * 2, 0, 1, k, 0, 0); else if (e.kind === 'ring') put(e.x, e.y, e.r * 2, e.r * 2, 0, 1, k, 4, 0, e.r0 / e.r); else if (e.kind === 'cone') put(e.x, e.y, e.r * 2, e.r * 2, e.dx, e.dy, k, 5, 0, e.cos); else if (e.both) put(e.x, e.y, e.w, e.l, e.dx, e.dy, k, 6, 0.5); else put(e.x, e.y, e.w, e.l, e.dx, e.dy, k, 1, 0.5); }
      if (rush) { const T = ctx.C['rsh.shooter']['겨눔 초'] / ctx.dt; for (const m of mobsOf(s)) if (m.mode === 'aim' && !m.weak) for (const [ax, ay] of aimRays(m, ctx)) put(m.x, m.y, 1, Math.min(m.range, 14), ax, ay, Math.min(1, 1 - (m.timer - wa) / T), 2, 0.5); }
      for (const b of s.cb.shots) { const v = Math.hypot(b.vx, b.vy) || 1; put(b.x - b.vx * ctx.dt * (1 - wa), b.y - b.vy * ctx.dt * (1 - wa), 0.9, 2.6, b.vx / v, b.vy / v, 0, 3, -0.42); }
      im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    this.fxv.update(dt, bx, by, rh); this.fxv.areas(s.cb.areas, ctx);   // 싸움 효과와 바닥에 남은 장판(vfx.js)
    this.pen.update(isRush(s) ? s : null, ctx, rx, ry, dt);
    if (inRift && !rush && this.bits) {   // 떠 있는 조각·보스 자리
      this.bits.forEach((q, i) => this.bitMesh.setMatrixAt(i, M.compose(P.set(q.x, q.h + Math.sin(t * 0.7 + q.ph) * 0.25, q.z), Q.setFromEuler(new THREE.Euler(q.e[0], q.e[1] + t * 0.1, q.e[2])), S.setScalar(q.sc)))); this.bitMesh.instanceMatrix.needsUpdate = true;
      const open = s.run.groups.some((g) => g.elite && g.cleared); this.bossRing.visible = s.run.phase === 'go'; this.bossRing.material.opacity = open ? 0.65 + 0.3 * Math.sin(t * 4) : 0.25;
    }
    // 도시: 상자·문·균열 입구·탐지 화살표. 균열 안에서는 들어온 입구(나가는 곳)
    const boxI = this.instances.box, doorI = this.instances.door, wgI = this.instances.doorW, csI = this.instances.doorC, ouI = this.instances.doorO, frI = this.instances.doorF, xI = this.instances.doorX, padI = this.instances.doorPad; let nb = 0, nd = 0, nx = 0, no = 0; this.doorTags = [];
    this.doorPadMat.opacity = 0.22 + 0.12 * Math.sin(t * 3);
    // 문 하나: 벽에 맞춰 세우고 색을 준다. leaf = 어두운 문짝까지(안에서 볼 때는 문틀만)
    const Z0 = new THREE.Matrix4().makeScale(0, 0, 0), door = (d, out, col, leaf, k, bare = false, look = null, low = 1) => { const far = !leaf && b ? false : len2(d[0] - rx, d[1] - ry) > 20 * 20;   // 멀리 있는 문은 벽 너머로 비추지 않는다(화면이 어수선해진다)
      Q.setFromEuler(new THREE.Euler(0, Math.atan2(d[2], -d[3]), 0)); const x = d[0] + d[2] * out, y = d[1] + d[3] * out; M.compose(V(x, y, flat(d[0] + d[2] * 1.2, d[1] + d[3] * 1.2, 0.8) - 0.05), Q, S.set(1, low, 1));
      if (!leaf && b && no < 32) ouI.setMatrixAt(no++, M);
      if (leaf && nd < 128) { doorI.setMatrixAt(nd, M); wgI.setMatrixAt(nd, M); csI.setMatrixAt(nd, M); doorI.geometry.attributes.aLook.setXY(nd++, Math.max(0, LOOK_NO.indexOf(look || 'plain')), col === DOOR_COLOR ? 1 : 0.35); } if (nx >= 160) return; C.setHex(col); for (const im of [frI, xI, padI]) { im.setMatrixAt(nx, (im === xI ? far : bare) ? Z0 : M); im.setColorAt(nx, C); } nx++; if (k) this.doorTags.push({ x, y, ...k }); };
    // 나가는 문: 들어온 문과 같은 자리·크기로 안쪽 벽에 서고, 밖의 밤거리가 비친다. 카메라 쪽 벽이 낮아지면 문도 같이 낮아진다
    if (b) for (const d of b.doors) { const z = this.cut.roomZ.value, u = (d[0] * z.x - d[1] * z.y - z.z) / z.w; door([d[0], d[1], -d[2], -d[3]], 0.35, EXIT_COLOR, false, { text: '나가기', c: '#7dffb0', exit: true }, false, null, chase ? 1 : 1 - 0.68 * Math.min(1, Math.max(0, (u - 0.35) / 0.35))); }
    // 상자: 지금 있는 건물, 밖에서는 열린 문으로 들여다보이는 가장 가까운 건물 것
    let bd0 = b; if (!inRift && !b) { let q0 = 14 * 14; for (const bd of ctx.city.buildings) for (const d of bd.doors) { const q = len2(d[0] - rx, d[1] - ry); if (q < q0) { q0 = q; bd0 = bd; } } }
    this.boxes ||= new RoomBoxes(this, ctx.C['fld.boxes']); this.boxes.update(inRift || !bd0 ? -1 : bd0.id, inRift || !bd0 ? [] : boxesOf(ctx, s.seed, bd0.id), bd0 ? s.surveyed[bd0.id] || 0 : 0, b ? rh : ROOM_FLOOR, performance.now() / 1000);
    if (!inRift && !b) {
      for (const p of s.places || []) if (len2(p.x - rx, p.y - ry) < 70 * 70) door([p.x, p.y, p.nx, p.ny], 0.3, PLACE_COLOR[p.kind], false, null, !this.doors.behind(p, rx, ry));   // 큰 문 그림이 숨는 뒤쪽에서는 문틀이 대신 선다
      for (const bd of ctx.city.buildings) {
        if (len2(bd.c[0] - rx, bd.c[1] - ry) > 70 * 70) continue;
        const left = (s.surveyed[bd.id] || 0) !== (1 << ctx.C['fld.boxes']) - 1;   // 아직 볼 것이 남은 건물은 밝게, 다 본 건물은 흐리게
        for (const d of bd.doors) { if ((s.places || []).some((p) => len2(p.x - d[0], p.y - d[1]) < 30)) continue;   // 불 켜진 문과 같은 자리(5 m 안)의 보통 문은 그리지 않는다
          const q = len2(d[0] - rx, d[1] - ry); d.out ??= this.occ.proud(bd.id, d); door(d, d.out, left ? DOOR_COLOR : 0x35586a, true, q < 16 * 16 ? { text: left ? '입구' : '입구 · 다 봄', c: left ? '#8ff4ff' : '#7f9aa8', q } : null, false, bd.look); }
        const got = s.surveyed[bd.id] || 0;
        if (bd === bd0 || len2(bd.c[0] - rx, bd.c[1] - ry) > 45 * 45) continue;
        boxesOf(ctx, s.seed, bd.id).forEach(([x, y], i) => { if (!(got & (1 << i)) && nb < 64) boxI.setMatrixAt(nb++, M.compose(V(x, y, 0.3 + Math.abs(Math.sin(t * 3 + i)) * 0.15), Q.setFromEuler(new THREE.Euler(0, t + i, 0)), S.set(1, 1, 1))); });
      }
    }
    doorI.geometry.attributes.aLook.needsUpdate = true; boxI.count = nb; ouI.count = no; doorI.count = wgI.count = csI.count = nd; frI.count = xI.count = padI.count = nx; for (const im of [boxI, doorI, wgI, csI, ouI, frI, xI, padI]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    const ri = this.instances.rift, rr = this.instances.riftRing; let nr = 0;
    this.doors.update(s.places || [], rx, ry, !inRift && !b, ctx.city);
    if (!b && !rush) for (const r of inRift ? [s.run] : s.rifts) { Q.setFromEuler(new THREE.Euler(0, t * 0.6 + nr, 0)); ri.setMatrixAt(nr, M.compose(V(r.x, r.y), Q, S.set(1 + 0.1 * Math.sin(t * 4 + nr), 1, 1))); rr.setMatrixAt(nr, M.compose(V(r.x, r.y, 0.06), Q.identity(), S.set(1, 1, 1))); nr++; }
    ri.count = rr.count = nr; ri.instanceMatrix.needsUpdate = rr.instanceMatrix.needsUpdate = true;
    // 발밑 화살표: 도시에서는 가장 가까운 입구 쪽(탐지, FLD-05), 균열에서는 보스까지 길을 따라(RFT-05)
    const mk = !inRift && this.mark, near = !inRift ? mk || nearGate(s, rx, ry) : null; let ad = null;   // 지도에 찍은 곳이 있으면 그곳이 먼저(FLD-11)
    if (near) this.way.go(mk ? `표시 ${mk.x},${mk.y}` : wayKey(near), near.x, near.y, rx, ry); else this.way.stop();
    this.arrow.material.color.setHex(mk ? 0xffffff : 0xff2bd6);
    if (near && len2(near.x - rx, near.y - ry) > (mk ? 9 : 100)) { const [ax, ay] = this.way.ahead(rx, ry) || [near.x, near.y], l = Math.hypot(ax - rx, ay - ry) || 1; ad = [(ax - rx) / l, (ay - ry) / l]; }
    else if (inRift && !rush && s.run.phase === 'go' && len2(this.plan.boss[0] - rx, this.plan.boss[1] - ry) > 100) ad = this.plan.back.dir(rx, ry);
    this.arrow.visible = !!ad && !this.photo && this.wayShow !== 'off' && (this.wayShow !== 'mark' || !!mk); this.foot.visible = !this.photo; const small = chase ? 0.45 : 1; this.arrow.scale.setScalar(small); { const now = rush && !(s.run.slow > 0) && danger(s, ctx), hot = s.run?.over > 0; this.nowK = now ? Math.min(1, (this.nowK || 0) + dt * 12) : 0; this.foot.scale.setScalar((small === 1 ? 1 : 0.75) * (1 + this.nowK * 1.3 + (hot ? 0.5 + 0.15 * Math.sin(t * 14) : 0))); if (now) this.foot.material.color.setHex(0xffffff); else if (hot) this.foot.material.color.setHex(0xff4ad8);
      if (hot) { this.litC = 0xff4ad8; this.lit = Math.max(this.lit || 0, 0.9); this.auraT = (this.auraT || 0) - dt; if (this.auraT <= 0) { this.auraT = 0.3; this.fxv.aura(rx, ry); } } }   // 구를 때가 되면 발밑 고리가 하얗게 커진다(EDG-01)
      // 가까이서 보는 시점에서는 발밑 표시를 작게
    if (ad) { const k = this.arrowD = this.arrowD ? [this.arrowD[0] + (ad[0] - this.arrowD[0]) * Math.min(1, dt * 6), this.arrowD[1] + (ad[1] - this.arrowD[1]) * Math.min(1, dt * 6)] : ad, l = Math.hypot(k[0], k[1]) || 1; this.arrow.position.copy(V(rx + k[0] / l * (small === 1 ? 2.2 : 1), ry + k[1] / l * (small === 1 ? 2.2 : 1), flat(rx + k[0] / l * 2.8, ry + k[1] / l * 2.8, 0.8))); this.arrow.rotation.y = Math.atan2(-k[0], k[1]); }   // 화살 앞 = -Z
    // 짧은 그림(스킬 원·봉인·이어짐 줄)
    this.drawFlashes(dt, s);
    if (!rush) { this.city.deep(!b && !inRift && !(this.cut.hole.value > 0)); this.city.update(dt, !!b); }
    this.post.render(this.scene, this.cam, dt);
    this.drawOverlay(s, ctx, bars, hover, bx, by, inRift); this.clearKeep();
    this.drawMinimap(s, ctx, rx, ry, inRift, mobs);
    // Tab 큰 지도(장르 관례: 게임 위에 반투명으로 겹쳐 보며 걷는다). 도시·균열 전체를 보여 주고, 찾은 입구를 누르면 바로 이동한다(FLD-05)
    this.mapRifts = []; if (mk) this.drawMark(mk, rx, ry); if (!this.bigMap) { this.mapZ = 1; this.mapC = [0, 0]; }
    if (this.bigMap) {
      const W = Math.min(this.oW, this.oH) * 0.8, ox = (this.oW - W) / 2, oy = (this.oH - W) / 2 - 20;
      const span = inRift ? this.plan.w * 2 + 6 : ctx.city.n / this.mapZ, mid = inRift ? [this.plan.cx, this.plan.cy] : this.mapC; this.mapBox = inRift ? null : { ox, oy, W, span, mid, half: ctx.city.half };
      if (!inRift) { const g = this.og; g.fillStyle = 'rgba(5,3,14,.66)'; g.fillRect(0, 0, this.oW, this.oH); }   // 도시에서는 뒤를 어둡게: 러너와 간판이 비쳐 지도를 읽기 어려웠다. 싸우는 중에는 몹이 보여야 하므로 그대로 비친다
      this.mapInto(this.og, ox, oy, W, W, span, s, ctx, rx, ry, inRift, mobs, inRift ? 0.8 : 0.97, mid); if (!inRift && ox > 236) this.mapKey(ox - 222, oy);
      const g = this.og, tx = rush ? PLACE_NAME[s.run.kind] : inRift ? '변형된 거리' : document.body.classList.contains('pad') ? 'NEON-V 구역' : `NEON-V 구역 — ${this.mapRifts.length ? '문을 누르면 바로 이동, 빈 곳을 누르면 길 표시' : '누르면 길 표시'}, 휠로 당겨 보기${this.mapZ > 1 ? ', 끌어서 옮기기' : ''}`;   // 컨트롤러를 쥐면 쓰는 법은 아래 단추 안내가 맡는다
      g.strokeStyle = '#6a56b8'; g.lineWidth = 1.5; g.strokeRect(ox, oy, W, W); g.font = '700 14px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 4; g.strokeText(tx, this.oW / 2, oy - 8); g.fillStyle = '#ffd6f6'; g.fillText(tx, this.oW / 2, oy - 8);
    }
  }
  // 떨어진 장비 이름표를 보일지(설정의 「떨어진 장비 이름표」). 재화·재료는 늘 보이고, 이름 보기 단추를 누르는 동안은 모두 보인다
  lootShown(s, ctx, d) { if (d.box) return !this.boxBusy;   // 상자에서 나온 것은 거르지 않는다. 상자가 터지기 전에는 감춘다
    const k = this.loot0 || 'all'; if (k === 'all' || d.kind !== 'item' || this.altShow) return true; const gr = d.item.grade || 0; if (k === 'magic') return gr >= 1; if (k === 'rare') return gr >= 2; const dl = gearDelta(s, ctx, d.item); return dl === null ? gr >= 1 : dl > 0.05; }
  // 큰 지도에서 화면 자리 → 도시 좌표. 지도 밖이면 null
  mapAt(px, py) { px /= this.ui; py /= this.ui; const b = this.bigMap && this.mapBox; if (!b || px < b.ox || py < b.oy || px > b.ox + b.W || py > b.oy + b.W) return null; const k = b.span / b.W; return [b.mid[0] + (px - b.ox - b.W / 2) * k, b.mid[1] - (py - b.oy - b.W / 2) * k]; }
  // 큰 지도 당겨 보기: 가리킨 곳이 그 자리에 있게 두고 1~6배
  mapZoom(z, px, py) {
    const at = this.mapAt(px, py), b = this.mapBox; if (!b) return; px /= this.ui; py /= this.ui; this.mapZ = Math.max(1, Math.min(6, z)); const n = b.half * 2, span = n / this.mapZ, q = (n - span) / 2, lim = (v) => Math.max(-q, Math.min(q, v));
    this.mapC = at ? [lim(at[0] - (px - b.ox - b.W / 2) * span / b.W), lim(at[1] + (py - b.oy - b.W / 2) * span / b.W)] : this.mapC.map(lim);
  }
  // 큰 지도 옮겨 보기: 당겨 본 지도를 화면 거리만큼 끈다. 도시 밖으로는 나가지 않는다
  mapPan(dx, dy) { const b = this.mapBox; if (!b) return; const n = b.half * 2, q = (n - n / this.mapZ) / 2, k = n / this.mapZ / b.W / this.ui, lim = (v) => Math.max(-q, Math.min(q, v)); this.mapC = [lim(this.mapC[0] - dx * k), lim(this.mapC[1] + dy * k)]; }
  // 고른 문이 당겨 본 지도 밖에 있으면 그 문이 가운데 오게
  mapShow(x, y) { const b = this.mapBox; if (!b) return; const r = b.half / this.mapZ * 0.86; if (Math.abs(x - this.mapC[0]) > r || Math.abs(y - this.mapC[1]) > r) { this.mapC = [x, y]; this.mapPan(0, 0); } }
  // 큰 지도 옆의 기호 풀이
  mapKey(x, y) {
    const g = this.og, L = [['#19f0ff', '나'], ['#ff2bd6', '불 켜진 문(90초 폭주)'], ['#ff7a2a', '불 켜진 문(보스전)'], ['ring', '지금은 벅찬 문'], ['#ff9a3c', '동네 사람'], ['#ffffff', '내가 찍은 곳'], ['way', '걸어갈 길'], ['#ffc04a', '덜 찾아본 건물'], ['dim', '흐린 곳은 안 가 본 곳']];
    g.fillStyle = 'rgba(8,4,24,.86)'; g.fillRect(x, y, 206, L.length * 24 + 18); g.strokeStyle = '#4a3a90'; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, 205, L.length * 24 + 17); g.font = `600 13px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    L.forEach(([c, t], i) => { const cy = y + 21 + i * 24; if (c === 'way') { g.strokeStyle = '#ff8ef0'; g.lineWidth = 3; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(x + 10, cy); g.lineTo(x + 30, cy); g.stroke(); g.setLineDash([]); } else if (c === 'dim') { g.fillStyle = 'rgb(44,38,76)'; g.fillRect(x + 11, cy - 6, 18, 12); g.strokeStyle = '#6a5f9e'; g.lineWidth = 1; g.strokeRect(x + 11.5, cy - 5.5, 17, 11); } else if (c === 'ring') { g.strokeStyle = '#8f7fc8'; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 20, cy, 5.5, 0, 7); g.stroke(); } else { g.fillStyle = c; g.beginPath(); g.arc(x + 20, cy, 5, 0, 7); g.fill(); } g.fillStyle = '#e6e4ff'; g.fillText(t, x + 40, cy); });
    g.textAlign = 'center';
  }
  // 찍은 곳: 도시 위에 흰 마름모와 남은 거리를 띄운다
  drawMark(m, rx, ry) {
    const [x, y, ok] = this.at(m.x, m.y, 3.2); if (!ok || x < 0 || y < 0 || x > this.oW || y > this.oH) return;
    const g = this.og, d = this.way.path && this.way.key.startsWith('표시') ? this.way.len : Math.hypot(m.x - rx, m.y - ry);
    g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 8, y); g.lineTo(x, y + 10); g.lineTo(x - 8, y); g.closePath(); g.stroke(); g.fill();
    g.font = `700 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineWidth = 4; g.strokeText(`${Math.round(d)} m`, x, y + 14); g.fillText(`${Math.round(d)} m`, x, y + 14);
  }
  // 2D 판: 몹 체력 막대(다쳤거나 겨눴거나 엘리트·보스), 성질 칸(알아낸 것만 이름, 아니면 「?」), 균열 이름
  // 이름표가 그 자리에 걸리면 왼쪽으로 비켜 세운다. 제 폭보다 멀리 옮겨야 하면 두고(누구 것인지 헷갈린다) 아래 clearKeep 이 지운다
  dodge(sx, y0, y1, w, far = w) {
    let x = sx; for (const q of this.keep || []) { const [a, b, , d] = q.map((v) => v / this.ui); if (x + w / 2 > a - 6 && y1 > b && y0 < d) x = Math.min(x, a - 8 - w / 2); }
    return sx - x > far ? sx : x;
  }
  // 작은 지도·목표 글(keep = [[왼쪽, 위, 오른쪽, 아래]…], 화면 자리) 뒤에는 이름표를 그리지 않는다: 글자끼리 겹쳐 둘 다 못 읽는다. 왼쪽 끝은 흐려지게 지운다
  clearKeep() {
    if (!this.keep?.length) return; const g = this.og, u = this.ui; g.save(); g.globalCompositeOperation = 'destination-out';
    for (const q of this.keep) { const [x0, y0, x1, y1] = q.map((v) => v / u), k = g.createLinearGradient(x0 - 26, 0, x0 + 6, 0); k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(x0 - 26, y0, x1 - x0 + 26, y1 - y0); }
    g.restore();
  }
  drawOverlay(s, ctx, bars, hover, rx, ry, inRift) {
    const g = this.og;
    g.font = '600 12px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (const [m, x, y, top] of bars) {
      if (m.boss) continue;                                  // 보스는 위 가운데 큰 막대
      const show = m.hp < m.max || m === hover || m.elite || m.weak || this.altShow;   // Alt 를 누르는 동안은 모든 몹(장르 관례)
      if (!show) continue;
      const [sx, sy, ok] = this.at(x, y, top); if (!ok) continue;
      const w = m.elite ? 70 : 44, h = m.elite ? 6 : 4;
      g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(sx - w / 2 - 1, sy - 1, w + 2, h + 2);
      g.fillStyle = m.weak ? '#ffd21f' : '#d81e46'; g.fillRect(sx - w / 2, sy, w * (m.weak ? 1 : Math.max(0, m.hp / m.max)), h);
      if (m.elite || m === hover || m.weak || this.altShow) {
        const seen = s.traitSeen.includes(m.kind);
        const txt = m.weak ? '약화 — 봉인' : seen ? m.trait : '?';
        g.fillStyle = m.weak ? '#ffd21f' : m.elite ? '#ffe66b' : '#e6e4ff';
        g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 3; g.strokeText(txt, sx, sy - 2); g.fillText(txt, sx, sy - 2);
      }
    }
    { // 러너 머리 위 작은 체력·마나 막대(장르 관례: 싸우는 중 눈을 구슬로 옮기지 않아도 되게)
      const R = s.runner, [sx, sy, ok] = this.at(rx, ry, 2.15);
      const mh = maxHp(s, ctx), mm = ctx.C['cbt.mana_max'];
      if (ok && R && (inRift || R.hp < mh || (R.mp ?? mm) < mm)) { const w = 46;   // 안전지대에서 다 차 있으면 그리지 않는다
        g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 8);
        g.fillStyle = '#d81e46'; g.fillRect(sx - w / 2, sy, w * Math.max(0, Math.min(1, R.hp / mh)), 3.5);
        g.fillStyle = '#3c7bff'; g.fillRect(sx - w / 2, sy + 3.5, w * Math.max(0, Math.min(1, (R.mp ?? mm) / mm)), 2.5); }
      // 꺼짐·감전으로 못 움직이는 동안: 까닭과 남은 시간을 러너 바로 위에(왜: 구석의 작은 그림만으로는 조작이 고장 난 줄 안다)
      const st = R?.st || {}, stop = R?.hp > 0 && [['꺼짐', st.off, 'cbt.off_s', '#ffb08a'], ['감전', st.shock, 'cbt.shock_s', '#8fe6ff'], ['멈춤', st.stun, 'cbt.stun_s', '#d6d6ff']].filter((q) => q[1] > 0).sort((a, b) => b[1] - a[1])[0]; this.stopped = stop ? stop[0] : '';
      if (ok && stop) { const [n, t, k, c] = stop, sec = t * ctx.dt, w = 64, y = sy - 14, txt = `${n} ${sec.toFixed(1)}`; g.save(); g.font = '800 15px Pretendard, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.9)'; g.strokeText(txt, sx, y - 5); g.fillStyle = c; g.fillText(txt, sx, y - 5);
        g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(sx - w / 2 - 1, y, w + 2, 6); g.fillStyle = c; g.fillRect(sx - w / 2, y + 1, w * Math.min(1, sec / ctx.C[k]), 4); g.restore(); }
    }
    if (hover && !hover.boss) {                              // 겨눈 몹 발밑 고리
      const [sx, sy, ok] = this.at(hover.x, hover.y, 0); if (ok) { g.strokeStyle = 'rgba(255,90,120,.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(sx, sy, 18 * hover.r + 8, 9 * hover.r + 4, 0, 0, Math.PI * 2); g.stroke(); }
    }
    // 바닥 보상 이름표: 그 자리에 남는다. 자동으로 먹지 않고 눌러야 받는다 — 무엇인지 보고 고르게 이름·등급을 늘 보여 주고,
    // 지금 낀 것보다 나은 장비는 ▲, 못한 것은 ▼ 와 함께 흐리게(사용자 2026-12-19 "등급·이름·내가 필요한 걸 줍기 전에 인지하게")
    const dt = this.dt || 0, pickR = ctx.C['fld.pick_r']; this.labelRects = [];
    // 싸우는 동안 러너나 몹을 덮는 이름표는 비쳐 보이게 한다(왜: 둘러싸였을 때 이름표가 러너와 예고를 가려 피할 때를 놓쳤다). 눌러 줍는 것은 그대로 되고, 가리키면 또렷해진다
    const body = (x, y, r, z) => { const [ax, ay, a] = this.at(x, y, 0), [, by] = this.at(x, y, z), w = this.at(x + r, y, 0)[0] - ax; return a && [ax - Math.abs(w) - 6, by, ax + Math.abs(w) + 6, ay]; };
    const live = s.mode === 'field' ? [] : (s.cb?.mobs || []).filter((m) => !m.sealed && m.hp > 0 && this.inRoom(m.x, m.y)), cover = live.length ? [body(rx, ry, 0.5, 1.8), ...live.map((m) => body(m.x, m.y, m.r || 0.5, 1.4))].filter(Boolean) : [];
    const thin = (this.thin ||= new Map()); for (const id of thin.keys()) if (!(s.ground || []).some((d) => d.id === id)) thin.delete(id);
    for (const d of (s.ground || []).filter((d) => (d.where || 'field') === s.mode)) {
      const dist = Math.hypot(d.x - rx, d.y - ry); if (dist > (this.chase.on ? 20 : 45) || !this.inRoom(d.x, d.y)) continue;
      let [sx, sy, ok] = this.at(d.x, d.y, 0.2); if (!ok) continue;
      if (!this.lootShown(s, ctx, d)) { g.globalAlpha = 0.35; g.fillStyle = groundColor(d); g.beginPath(); g.ellipse(sx, sy, 5, 2.5, 0, 0, 7); g.fill(); g.globalAlpha = 1; continue; }   // 거른 것은 이름 없이 작은 점만
      const reach = dist <= pickR, hov = this.hoverG === d.id, pulse = 0.6 + 0.4 * Math.sin(performance.now() / 250 + d.x), c = groundColor(d);
      const big = d.kind === 'item', dl = big ? gearDelta(s, ctx, d.item) : null, want = dl === null ? 1 : dl > 0.05 ? 2 : dl < -0.05 ? 0 : 1;
      const text = (big ? `${GRADE_KO[d.item.grade] || ''} ` : '') + groundText(d) + (want === 2 ? ' ▲' : want === 0 ? ' ▼' : '');
      if (big && d.item.grade >= 1) {                         // 좋은 장비: 땅에서 솟는 빛기둥(장르 관례 — 멀리서도 보이게)
        const gr = g.createLinearGradient(0, sy - 120, 0, sy); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, c);
        g.globalAlpha = 0.35 + 0.25 * pulse; g.fillStyle = gr; g.fillRect(sx - 3, sy - 120, 6, 120); g.globalAlpha = 1;
      }
      g.font = `700 ${big ? 16 : 14}px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      const w = g.measureText(text).width + 18, h = big ? 25 : 22, foot = sy, fx = sx; sx = this.dodge(sx, sy - h - 6, sy - 6, w);
      { let y = sy; for (let i = 0; i < 9; i++) { const o = this.labelRects.find((q) => q.x0 < sx + w / 2 && q.x1 > sx - w / 2 && q.t0 < y - 6 && q.t1 > y - h - 6); if (!o) break; y = o.t0 + 4; } sy = y; }   // 이름표끼리 겹치면 위로 쌓는다
      const hide = cover.some((b) => b[0] < sx + w / 2 && b[2] > sx - w / 2 && b[1] < sy - 6 && b[3] > sy - h - 6), was = thin.get(d.id) ?? 1, tn = was + ((hide && !hov ? 0.25 : 1) - was) * Math.min(1, dt * 9); thin.set(d.id, tn);
      g.globalAlpha = hov ? 1 : (reach ? 0.95 : 0.7) * (want === 0 ? 0.5 : 1) * tn;
      g.fillStyle = hov ? 'rgba(40,36,70,.95)' : 'rgba(0,0,0,.82)'; g.fillRect(sx - w / 2, sy - h - 6, w, h);
      g.strokeStyle = want === 2 ? '#6bff9a' : c; g.lineWidth = (big ? 2 : 1) + (hov ? 2 : pulse * (reach ? 1 : 0.4)); g.strokeRect(sx - w / 2 + .5, sy - h - 5.5, w - 1, h - 1);
      g.fillStyle = c; g.fillText(text, sx, sy - (big ? 12 : 11));
      g.strokeStyle = c; g.globalAlpha = (reach ? 0.8 : 0.3) * pulse; g.beginPath(); g.ellipse(fx, foot, 16, 8, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      this.labelRects.push({ id: d.id, x0: sx - w / 2 - 3, x1: sx + w / 2 + 3, y0: sy - h - 9, y1: sy === foot ? sy + 8 : sy - 4, t0: sy - h - 9, t1: sy - 4 });
    }
    this.loot = this.loot.filter((l) => {
      l.t += dt; const d = Math.hypot(l.x - rx, l.y - ry);
      if (l.t > 0.6 && d < 1.3) l.pull += dt * 3; else if (l.pull > 0) l.pull += dt * 3; if (l.pull > 0) { l.x += (rx - l.x) * Math.min(1, l.pull); l.y += (ry - l.y) * Math.min(1, l.pull); }
      if (l.pull >= 1 || d > 80 || l.t > 90) return false;
      const [sx, sy, ok] = this.at(l.x, l.y, 0.2); if (!ok) return true;
      g.font = `700 ${l.big ? 16 : 14}px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      const w = g.measureText(l.text).width + 18, h = l.big ? 25 : 22, al = 1 - Math.min(1, l.pull);
      g.globalAlpha = al; g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(sx - w / 2, sy - h, w, h);
      g.strokeStyle = l.c; g.lineWidth = l.big ? 2 : 1; g.strokeRect(sx - w / 2 + .5, sy - h + .5, w - 1, h - 1);
      g.fillStyle = l.c; g.fillText(l.text, sx, sy - (l.big ? 6 : 5)); g.globalAlpha = 1;
      return true;
    });
    // 불 켜진 문 이름표(등급·나에게 맞는지), 보상 상자 이름표
    const tag = (x, y, h, txt, c) => { const [sx, sy, ok] = this.at(x, y, h); if (!ok) return; g.font = '700 14px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; const w = g.measureText(txt).width + 18; g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(sx - w / 2, sy - 23, w, 23); g.strokeStyle = c; g.lineWidth = 1.5; g.strokeRect(sx - w / 2 + .5, sy - 22.5, w - 1, 22); g.fillStyle = c; g.fillText(txt, sx, sy - 4); };
    { const L = (this.doorTags || []).sort((p, q) => (p.q || 0) - (q.q || 0)).slice(0, this.room ? 2 : 4), x0 = 70, x1 = this.oW - 230, y0 = 90, y1 = this.oH - 170;
      L.forEach((d, i) => { let [sx, sy, ok] = this.at(d.x, d.y, 3.1); const out = !ok || sx < x0 || sx > x1 || sy < y0 || sy > y1; if (!out) return tag(d.x, d.y, 3.1, d.text, d.c); if (i > 0) return;   // 화면 밖은 가장 가까운 하나만
        const [dx, dy] = this.chase.toView(d.x - rx, d.y - ry), k = Math.min((dx > 0 ? x1 - this.oW / 2 : this.oW / 2 - x0) / Math.max(1e-3, Math.abs(dx)), (dy > 0 ? y1 - this.oH / 2 : this.oH / 2 - y0) / Math.max(1e-3, Math.abs(dy)));
        // 문이 화면에 보이는데 지도나 가장자리에 걸렸을 뿐이면 바로 옆에 붙이고 그 문을 가리킨다(왜: 문이 눈앞에 있는데 이름표는 엉뚱한 위쪽을 가리켰다)
        const seen = ok && sx > 0 && sx < this.oW && sy > 0 && sy < this.oH, qx = sx, qy = sy; if (seen) { sx = Math.max(x0, Math.min(x1, sx)); sy = Math.max(y0, Math.min(y1, sy)); } else { sx = this.oW / 2 + dx * k; sy = this.oH / 2 + dy * k; }
 const tx = `${d.text} ${Math.round(Math.hypot(dx, dy))} m`; g.font = '700 14px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
        const w = g.measureText(tx).width + 18; sx = this.dodge(sx, sy - 14, sy + 14, w + 30, 400); const a = seen ? Math.atan2(qy - sy, qx - sx) : Math.atan2(dy, dx); g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(sx - w / 2, sy - 12, w, 23); g.strokeStyle = d.c; g.lineWidth = 1.5; g.strokeRect(sx - w / 2, sy - 12, w, 23); g.fillStyle = d.c; g.fillText(tx, sx, sy + 7); this.doorPt = [sx, sy, a, seen];
        const r = Math.abs(Math.cos(a)) * (w / 2) + Math.abs(Math.sin(a)) * 12 + 12; g.save(); g.translate(sx + Math.cos(a) * r, sy + Math.sin(a) * r); g.rotate(a); g.beginPath(); g.moveTo(8, 0); g.lineTo(-5, 7); g.lineTo(-5, -7); g.closePath(); g.fill(); g.restore(); }); }
    if (!inRift && !this.room) for (const p of s.places || []) if (len2(p.x - rx, p.y - ry) < 45 * 45) { const back = this.doors.behind(p, rx, ry); tag(p.x, p.y, back ? 3.1 : 5.7, `${back ? PLACE_NAME[p.kind] + ' ' : ''}${p.tier}등급 · ${fitOf(s, ctx, p.tier, p)}`, p.kind === 'boss' ? '#ffb27a' : '#ff8ed6'); }   // 뒤쪽에서는 간판이 안 보이니 이름까지
    if (inHall(s)) { if (s.run.phase === 'loot' && !s.run.opened) tag(roomOf(s).box[0], roomOf(s).box[1], 2, '보상 상자', '#ffd24a'); return; }
    if (!this.room) for (const r of inRift ? [s.run] : s.rifts) {                  // 균열 이름(땅 위 글자, 장르 관례)
      if (len2(r.x - rx, r.y - ry) > 45 * 45) continue;
      const [sx, sy, ok] = this.at(r.x, r.y, 9.6); if (!ok) continue;
      const txt = inRift ? '입구 — 나가기' : `균열 — ${r.type}`; g.font = '700 13px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      const w = g.measureText(txt).width + 16;
      g.fillStyle = 'rgba(6,3,16,.85)'; g.fillRect(sx - w / 2, sy - 20, w, 22); g.strokeStyle = '#ff2bd6'; g.lineWidth = 1; g.strokeRect(sx - w / 2 + .5, sy - 19.5, w - 1, 21);
      g.fillStyle = '#ffc8f2'; g.fillText(txt, sx, sy - 3);
    }
  }
  // 미니맵 바탕: 땅 격자를 한 번 그려 둔다. 걸을 수 있는 곳은 채워서 밝게, 막힌 곳은 비우고 테두리 선으로(사용자 2026-12-22 "이동할 수 있는 데랑 없는 데랑 명확히 구분")
  buildMinimap(ctx) {
    const c = ctx.city, cv = document.createElement('canvas'); cv.width = c.n; cv.height = c.n;
    const g = cv.getContext('2d'), img = g.createImageData(c.n, c.n);
    for (let y = 0; y < c.n; y++) for (let x = 0; x < c.n; x++) {
      const v = c.g[y * c.n + x], i = ((c.n - 1 - y) * c.n + x) * 4;
      const col = v === 1 ? [168, 146, 255, 255] : v >= 2 ? [48, 40, 92, 255] : c.prop(x + 0.5 - c.half, y + 0.5 - c.half) ? [16, 11, 34, 255] : [84, 78, 136, 255];
      img.data.set(col, i);
    }
    g.putImageData(img, 0, 0); this.mapImg = cv;
    this.way = new Way(c); this.mapZ = 1; this.mapC = [0, 0];   // 걸어갈 길(way.js), 큰 지도를 얼마나 당겨 보는지와 그 가운데
    // 걸어 본 곳은 또렷하게, 안 가 본 곳은 길과 건물 자리만 흐리게(왜: 지도가 텅 비어 어느 길로 가야 하는지 볼 수 없었다. 할 일은 여전히 깔지 않는다 — FLD-05)
    this.seen = document.createElement('canvas'); this.seen.width = cv.width; this.seen.height = cv.height; this.paintSeen();
  }
  // 가 본 곳을 10 m 칸으로 기억한다(80×80). 브라우저에 남겨 다시 켜도 지도가 도로 가려지지 않게 한다(main.js loadSeen)
  setSeen(bits) { this.seenBits = bits || new Uint8Array(800); if (this.seen) this.paintSeen(); }
  paintSeen() {
    const g = this.seen.getContext('2d'), n = this.seen.width, q = n / 80; g.fillStyle = 'rgb(20,14,44)'; g.fillRect(0, 0, n, n); g.globalAlpha = 0.38; g.drawImage(this.mapImg, 0, 0); g.globalAlpha = 1;
    this.seenBits ||= new Uint8Array(800); g.save(); g.beginPath(); for (let i = 0; i < 6400; i++) if (this.seenBits[i >> 3] & (1 << (i & 7))) { const x = (i % 80 + 0.5) * q, y = (Math.floor(i / 80) + 0.5) * q; g.moveTo(x + SEEN_R, y); g.arc(x, y, SEEN_R, 0, 7); }
    g.clip(); g.drawImage(this.mapImg, 0, 0); g.restore();
  }
  drawMinimap(s, ctx, rx, ry, inRift, mobs) {
    this.mg.clearRect(0, 0, MM, MM);
    this.mapInto(this.mg, 0, 0, MM, MM, isRush(s) ? 54 : isBoss(s) ? 42 : inRift ? 80 : this.mapW || 110, s, ctx, rx, ry, inRift, mobs, 1, inHall(s) ? [0, 0] : undefined);
  }
  // 지도 그리기: 미니맵(오른쪽 위)과 Tab 큰 지도가 같이 쓴다. span = 보이는 범위(m)
  mapInto(g, ox, oy, W, H, span, s, ctx, rx, ry, inRift, mobs, alpha, mid = [rx, ry]) {
    const c = ctx.city, k = W / span;
    g.save(); g.beginPath(); g.rect(ox, oy, W, H); g.clip(); g.translate(ox, oy); g.globalAlpha = alpha;
    if (alpha === 1 && this.chase.on && !this.mapN) { g.translate(W / 2, H / 2); g.rotate(this.chase.yaw - Math.PI / 2); g.translate(-W / 2, -H / 2); }   // 뒤따라가는 시점: 보고 있는 쪽이 지도의 위
    const P = (x, y) => [W / 2 + (x - mid[0]) * k, H / 2 - (y - mid[1]) * k];
    if (!inRift) {
      g.imageSmoothingEnabled = false;
      { const sg = this.seen.getContext('2d'), px = rx + c.half, py = c.n - (ry + c.half), RR = SEEN_R, q = c.n / 80, ci = Math.floor(py / q) * 80 + Math.floor(px / q);
        if (ci >= 0 && ci < 6400 && !(this.seenBits[ci >> 3] & (1 << (ci & 7)))) { this.seenBits[ci >> 3] |= 1 << (ci & 7); this.onSeen?.(this.seenBits); }
        if (alpha === 1) { sg.save(); sg.beginPath(); sg.arc(px, py, RR, 0, 7); sg.clip(); sg.drawImage(this.mapImg, px - RR, py - RR, RR * 2, RR * 2, px - RR, py - RR, RR * 2, RR * 2); sg.restore(); } }
      g.drawImage(this.seen, mid[0] + c.half - span / 2, c.n - (mid[1] + c.half) - span / 2, span, span, 0, 0, W, H);
      // 찾은 입구와, 아직이면 탐지로 잡힌 가장 가까운 것만(FLD-05)
      if (this.way.path) { const L = this.way.path; g.strokeStyle = this.mark ? '#ffffff' : '#ff8ef0'; g.lineWidth = alpha < 1 ? 3 : 2.5; g.lineJoin = 'round'; g.setLineDash([7, 5]); g.beginPath(); L.forEach(([a, b], i) => { const [x, y] = P(a, b); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.setLineDash([]); }   // 걸어갈 길(FLD-11)
      for (const q of npcSpots(ctx)) { const [x, y] = P(q.x, q.y); g.fillStyle = '#ff9a3c'; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, alpha < 1 ? 4.5 : 3.5, 0, 7); g.stroke(); g.fill(); }
      if (this.mark) { let [x, y] = P(this.mark.x, this.mark.y); if (alpha === 1) { const dx = x - W / 2, dy = y - H / 2, q = Math.min(1, (W / 2 - 9) / (Math.hypot(dx, dy) || 1)); x = W / 2 + dx * q; y = H / 2 + dy * q; } g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 6, y); g.lineTo(x, y + 8); g.lineTo(x - 6, y); g.closePath(); g.stroke(); g.fill(); }
      const nr = nearGate(s, rx, ry), hot = this.hoverRift;
      for (const r of gatesOf(s)) { if (!r.found && r !== nr) continue; let [x, y] = P(r.x, r.y), cx = Math.max(6, Math.min(W - 6, x)), cy = Math.max(6, Math.min(H - 6, y)); if (alpha === 1 && r !== nr && Math.hypot(x - W / 2, y - H / 2) > W / 2) continue;   // 지도 밖의 문은 가장 가까운 것만 가장자리에
       
        if (alpha === 1) { const dx = x - W / 2, dy = y - H / 2, q = Math.min(1, (W / 2 - 8) / (Math.hypot(dx, dy) || 1)); cx = W / 2 + dx * q; cy = H / 2 + dy * q; }   // 둥근 미니맵: 먼 균열은 테두리 안쪽에 점으로
        const hard = alpha < 1 && r.kind && fitOf(s, ctx, r.tier, r) === '벅참';   // 큰 지도에서 지금 힘에 벅찬 문은 속이 빈 표시(CTY-06: 등급은 보이되 막지 않는다)
        g.fillStyle = hard ? '#1a0f3c' : r.kind === 'boss' ? '#ff7a2a' : r.found || alpha === 1 ? '#ff2bd6' : 'rgba(255,43,214,.45)'; g.beginPath(); g.arc(cx, cy, x === cx && y === cy ? 5 : 3.5, 0, 7); g.fill();
        if (alpha < 1 && r.found) { this.mapRifts.push({ id: r.id, x: ox + cx, y: oy + cy }); g.globalAlpha = 1; g.strokeStyle = hot === r.id ? '#ffffff' : hard ? '#8f7fc8' : r.kind === 'boss' ? '#ffb27a' : '#ff8ef0'; g.lineWidth = hot === r.id ? 3 : 1.5; g.beginPath(); g.arc(cx, cy, hot === r.id ? 13 : 10, 0, 7); g.stroke(); g.globalAlpha = alpha; } }
      for (const bd of c.buildings) {
        if (alpha < 1 ? !s.surveyed[bd.id] : len2(bd.c[0] - rx, bd.c[1] - ry) > span * span) continue;   // 큰 지도에는 조사하다 만 건물만(전부 찍으면 지도를 덮는다)
        const got = s.surveyed[bd.id] || 0, n = ctx.C['fld.boxes'];
        if (got !== (1 << n) - 1) for (const d of bd.doors.length ? bd.doors : [bd.c]) { const [x, y] = P(d[0], d[1]); g.fillStyle = alpha < 1 ? 'rgba(255,192,74,.8)' : '#19f0ff'; g.fillRect(x - 2, y - 2, 4, 4); }
      }
    } else if (inHall(s)) {   // 방 하나가 다 보인다: 벽·기둥, 몹이 들어오는 문 넷, 위험한 바닥, 보상 상자
      const p = this.plan, [x0, y0] = P(-p.w, p.w), e = isBoss(s) ? bossEdge(s, ctx) : rushEdge(s, ctx), { w, h, gates, box } = roomOf(s), dot = (x, y, c, q) => { const [a, b] = P(x, y); g.fillStyle = c; g.fillRect(a - q, b - q, q * 2, q * 2); };
      g.imageSmoothingEnabled = false; g.drawImage(this.riftImg, x0, y0, p.w * 2 * k, p.w * 2 * k);
      if (e) { const [a, b] = P(-w / 2 + e / 2, h / 2 - e / 2); g.save(); g.globalAlpha *= 0.55; g.strokeStyle = SIDE.map; g.lineWidth = e * k; g.strokeRect(a, b, (w - e) * k, (h - e) * k); g.restore(); }
      if (s.run.phase !== 'loot') for (const [x, y] of gates) dot(x, y, '#ff9a3c', 3); else if (!s.run.opened) dot(box[0], box[1], '#ffd24a', 5);
    } else {
      const p = this.plan, [x0, y0] = P(p.cx - p.w, p.cy + p.w), [ex, ey] = P(s.run.x, s.run.y), [bx, by] = P(p.boss[0], p.boss[1]);
      g.imageSmoothingEnabled = false; g.drawImage(this.riftImg, x0, y0, p.w * 2 * k, p.w * 2 * k); g.strokeStyle = '#ff2bd6'; g.lineWidth = 1.5; g.strokeRect(x0, y0, p.w * 2 * k, p.w * 2 * k);
      const edge = (x, y) => { if (alpha < 1) return [x, y]; const dx = x - W / 2, dy = y - H / 2, q = Math.min(1, (W / 2 - 9) / (Math.hypot(dx, dy) || 1)); return [W / 2 + dx * q, H / 2 + dy * q]; };   // 둥근 미니맵: 먼 곳은 테두리에
      { const [x, y] = edge(ex, ey); g.strokeStyle = '#19f0ff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.stroke(); }                                                            // 입구(나가는 곳)
      if (s.run.phase !== 'done') { const [x, y] = edge(bx, by); g.fillStyle = '#ff9a3c'; g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y); g.lineTo(x, y + 7); g.lineTo(x - 6, y); g.closePath(); g.fill(); g.stroke(); }   // 보스 자리
    }
    for (const m of mobs) { if (m.sealed || (!m.boss && len2(m.x - rx, m.y - ry) > 45 * 45)) continue; const [x, y] = P(m.x, m.y); if (x < 0 || y < 0 || x > W || y > H) continue; g.fillStyle = m.weak ? '#ffd21f' : m.boss ? '#ff9a3c' : m.elite ? '#ffe66b' : SIDE.map; g.fillRect(x - (m.boss ? 3 : 1.5), y - (m.boss ? 3 : 1.5), m.boss ? 6 : 3, m.boss ? 6 : 3); }
    for (const d of (s.ground || []).filter((d) => (d.where || 'field') === s.mode && (!d.road || len2(d.x - rx, d.y - ry) < 45 * 45))) { const [x, y] = P(d.x, d.y), r = d.kind === 'item' ? 3 : 2; g.fillStyle = groundColor(d); g.fillRect(x - r, y - r, r * 2, r * 2); }   // 바닥 보상(줍기 전) 점
    { const R = s.runner, fx = R.fx || 0, fy = R.fy || 1, a = Math.atan2(-fy, fx);   // 러너: 보는 쪽을 가리키는 화살표(장르 관례 — 지도에서 방향을 안다)
      const [x, y] = P(rx, ry); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#19f0ff'; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(7, 0); g.lineTo(-4.5, 4.5); g.lineTo(-2, 0); g.lineTo(-4.5, -4.5); g.closePath(); g.stroke(); g.fill(); g.restore(); }
    if (alpha < 1 && !inRift) { g.globalAlpha = 1; g.font = '700 12px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      // 이름은 문의 위 → 아래 → 오른쪽 → 왼쪽 중 다른 이름과 문 표시를 덜 가리는 곳에 둔다. 고른 문이 먼저 자리를 잡고, 지도 밖으로 잘리지 않게 안으로 민다
      const put = this.mapNames = [], G = gatesOf(s).filter((r) => r.found), dots = G.map((r) => [...P(r.x, r.y), r.id]);
      for (const r of G.sort((p, q) => (q.id === this.hoverRift) - (p.id === this.hoverRift))) { const [x, y] = P(r.x, r.y), fit = r.kind && fitOf(s, ctx, r.tier, r), hot = this.hoverRift === r.id, tx = !r.kind ? gateName(r) : hot ? `${gateName(r)} · ${fit} · ${Math.round(Math.hypot(r.x - rx, r.y - ry))} m` : `${r.kind === 'boss' ? '보스 ' : ''}${r.tier}등급 · ${fit}`; if (x < 0 || y < 0 || x > W || y > H) continue;
        const hw = g.measureText(tx).width / 2 + 4, bad = ([a, b]) => put.reduce((n, q) => n + (Math.abs(q[0] - a) < q[2] + hw && Math.abs(q[1] - b) < 15 ? 3 : 0), 0) + dots.reduce((n, q) => n + (q[2] !== r.id && Math.abs(q[0] - a) < hw + 8 && Math.abs(q[1] - (b - 7)) < 15 ? 1 : 0), 0);
        const cx = Math.max(hw, Math.min(W - hw, x)), at = [[cx, y - 14], [cx, y + 28], [x + 14 + hw, y + 7], [x - 14 - hw, y + 7]].filter(([a, b]) => b >= 16 && b <= H - 2 && a >= hw && a <= W - hw), [lx, ly] = at.reduce((p, q) => (bad(q) < bad(p) ? q : p)); put.push([lx, ly, hw]);
        g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 3; g.strokeText(tx, lx, ly); g.fillStyle = hot ? '#ffffff' : fit === '벅참' ? '#a99dd8' : r.kind === 'boss' ? '#ffb27a' : '#ff8ef0'; g.fillText(tx, lx, ly); }
      if (this.mapZ >= 4) for (const n of npcSpots(ctx)) { const [x, y] = P(n.x, n.y); g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 3; g.strokeText(n.name, x, y - 8); g.fillStyle = '#ffc48a'; g.fillText(n.name, x, y - 8); } }   // 당겨 보면 사람 이름도
    g.restore();
  }
  riftOnMap(px, py) { px /= this.ui; py /= this.ui; return (this.mapRifts || []).find((r) => Math.hypot(r.x - px, r.y - py) < 16) || null; }   // 큰 지도에서 가리킨 찾은 입구
  // 마우스 화면 자리 → 땅 위 게임 좌표(조준·겨눈 몹)
  screenToGround(px, py) {
    const v = new THREE.Vector2(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    const hit = new THREE.Vector3(); if (!this.ray.ray.intersectPlane(this.plane, hit)) return null;
    return [hit.x, -hit.z];
  }
  mobObj(m) {
    let kind = m.boss ? bossCast(m.twice) : CAST_OF[m.elite ? '엘리트' : m.type]; if (!this.cast[kind]) { this.fetchCast(kind); kind = CAST_OF.엘리트; }   // 보스 모델이 아직 오는 중이면 잠깐 엘리트 모습으로
    let o = this.mobObjs.get(m.id);
    if (o?.kind === kind) return o;
    if (o) this.putAway(o);   // 판을 다시 시작하면 같은 번호가 다른 유형으로 돌아올 수 있다
    o = this.spare[kind]?.pop() || this.castObj(kind);
    this.scene.add(o.root); o.root.rotation.set(0, o.root.rotation.y, 0, 'YXZ'); o.root.scale.copy(o.s0 ||= o.root.scale.clone()); Object.assign(o, { ix: 0, iy: 0, hold: 0, lit: 0, tip: 0, tv: 0, dir: [0, 0], kick: null }); FoeFx.clear(o); o.holo.fade(0); o.holo.opacity(o.op = 1); o.wound.heal(); o.grow.shift(false); o.grow.set(sizeOf(m)); o.turn = 0; this.mobObjs.set(m.id, o);
    return o;
  }
  // 모델을 내려받아 둔다. 자라는 적은 싸 놓은 것(.glb.gz, scripts/dungeon_art/pack_cast.py)
  fetchCast(kind, onProgress) { return ((this.asked ||= {})[kind] ||= take(`${this.base}assets/cast/${kind}.glb.gz`, onProgress).then((b) => new GLTFLoader().parseAsync(b, '')).then((g) => this.keepCast(kind, g)).catch((e) => { delete this.asked[kind]; if (onProgress) throw e; console.warn(kind, e); })); }
  keepCast(kind, g) { this.cast[kind] = { scene: g.scene, clips: Object.fromEntries(g.animations.map((a) => [a.name, a])) }; }
  // 몸으로 보이는 체력: 맞을수록 부품이 떨어지고, 절반이 되면 떨어진 것이 날아와 다른 모양으로 짜인다. 보기 전용이라 맞는 크기·피해는 규칙부 그대로다
  shape(o, m, dt) {
    const g = o.grow, w = o.wound, hp = m.hp / m.max; if (o.turn > 0) o.turn -= dt;
    const want = !g.shiftAt || g.level < g.shiftAt ? 0 : Math.min(g.shifts, m.boss ? (m.phase || 1) - 1 : hp <= TURN_AT[1] ? 1 : 0);
    if (want < g.formed) { g.shift(false); w.heal(); o.turn = 0; }                                     // 자리로 돌아가 체력을 되찾았거나 판을 다시 시작했다
    if (want > g.formed && !m.weak && !(o.turn > 0)) { g.shift(); w.heal(0, 0.5); o.turn = this.cast[o.kind].clips[g.anim('Shift')].duration; o.turnK = 1;
      if (m.mode === 'shift') { const sec = 2.3; o.turnK = o.turn / sec; o.turn = sec; g.to(sizeOf(m), sec); } }   // 변신 장면(BOS-07): 멈춘 싸움의 길이에 맞춰 천천히, 자라는 것까지 보인다
    if (o.turn > 0 && !m.weak || this.hitT.has(m.id)) return;                                          // 탄이 닿기 전에 부품이 먼저 떨어지지 않게
    const from = TURN_AT[g.formed], to = g.formed < g.shifts && g.level >= g.shiftAt ? TURN_AT[g.formed + 1] : 0;
    w.set(m.weak ? 1 : Math.max(0, Math.min(0.98, (from - hp) / (from - to))), o.dir[0] || o.dir[1] ? new THREE.Vector3(o.dir[0], 0, -o.dir[1]) : null);
  }
  castObj(kind) {
    const root = SkeletonUtils.clone(this.cast[kind].scene), holo = holoize(root), o = { kind, root, holo, mixer: new THREE.AnimationMixer(root), act: null, name: '' };
    o.grow = grower(root); if (o.grow) o.wound = wounder(root, { grow: o.grow, holo, fx: this.sparks });   // 동네 사람은 자라지 않는다
    this.scene.add(root); return o;
  }
  putAway(o) { this.scene.remove(o.root);   // 숨기기만 하면 뼈 수백 개를 장면마다 계산한다
     o.mixer.stopAllAction(); o.act = null; o.name = ''; (this.spare[o.kind] ||= []).push(o); }
  // 맞은 몸의 움직임(보기 전용). 닿는 순간 하얗게 굳었다가(0.05~0.12초) 때린 쪽으로 밀리며 젖혀지고 되돌아온다. 돌려주는 값 = 지금 굳어 있나
  // 왜: 숫자와 불티만 뜨고 몸은 가만히 서 있어 때린 느낌이 없었다(사용자 2026-12-24 "좋은 레퍼런스를 좀 찾아가지고 비슷하게 흉내라도 내봐"). 본뜬 것: 하데스류 액션의 멈칫 3~8장면·밀림. 화면은 흔들지 않는다
  react(o, m, dt) {
    const q = this.hitT.get(m.id), p = o.root.position;
    if (q && (q.w -= dt) <= 0) { this.hitT.delete(m.id); o.hold = q.hold; o.lit = q.hold + 0.05; o.dir = q.dir; o.fx = p.x + o.ix; o.fz = p.z - o.iy; o.kick = q.amp; }
    if (o.lit > 0) o.lit -= dt;
    if (o.hold > 0) { o.hold -= dt; o.ix = o.fx - p.x; o.iy = -(o.fz - p.z); if (o.hold <= 0) { o.tv += 9 * o.kick; o.ix += o.dir[0] * 0.35 * o.kick; o.iy += o.dir[1] * 0.35 * o.kick; } }
    else { const k = Math.exp(-dt * 11); o.ix *= k; o.iy *= k; o.tv += (-190 * o.tip - 15 * o.tv) * Math.min(dt, 0.03); o.tip += o.tv * Math.min(dt, 0.03); }
    p.x += o.ix; p.z -= o.iy; this.tilt(o, o.tip); const sq = o.hold > 0 ? 0.12 * o.kick : 0; o.root.scale.set(o.s0.x * (1 + sq), o.s0.y * (1 - sq), o.s0.z * (1 + sq)); return o.hold > 0;
  }
  // 때린 쪽(dir)으로 몸을 기울인다
  tilt(o, a) { const c = Math.cos(o.root.rotation.y), s = Math.sin(o.root.rotation.y), x = -o.dir[1], z = -o.dir[0]; o.root.rotation.x = a * (x * c - z * s); o.root.rotation.z = a * (x * s + z * c); }
  // 봉인된 몸: 마지막 일격에 하얗게 굳었다가 때린 쪽으로 튕겨 돌며 날아가다 조각나 흩어진다
  fly(o, dt, shade) {
    o.wound?.tick(dt, o.g0 ? o.g0[1] : undefined);
    if (o.gw > 0) { o.gw -= dt; return; }   // 탄이 아직 날아가는 중
    const t = (o.gt += dt), H = 0.07, q = Math.max(0, t - H), p = o.root.position; if (o.g0 == null) o.g0 = [p.x, p.y, p.z];
    if (q > 0) { const run = (1 - Math.exp(-5 * q)) / 5, v = o.gv || 0; p.set(o.g0[0] + o.dir[0] * v * run, o.g0[1] + Math.max(0, 5.2 * q - 11 * q * q) * (v ? 1 : 0.4), o.g0[2] - o.dir[1] * v * run); this.tilt(o, Math.min(2.4, 7 * q)); }
    shade(p.x, -p.z, 0.9 * (1 - o.fade) / (1 + p.y)); o.fade = Math.max(0, (q - 0.1) / FADE_S); o.holo.flash((this.calm ?? 1) * (q > 0 ? Math.max(0, 0.5 - q * 3) : 1)); o.holo.fade(Math.min(1, o.fade));
  }
  // 때린 것이 몹에게 닿기까지 걸리는 시간(초): 탄은 나는 만큼, 둘레 스킬은 가까운 몹부터 차례로. 그림·숫자·소리가 이 값을 함께 쓴다
  lateOf(f) { const c = this.cast1; if (!c) return 0.01; const d = Math.hypot(f.x - c.x, f.y - c.y); return c.id === '기본 공격' ? Math.max(0.03, d / SHOT_V) : c.shape === '관통' ? 0.3 * Math.min(1, d / (Math.hypot(c.tx - c.x, c.ty - c.y) || 1)) : 0.02 + d * 0.016; }
  byHand() { return !!this.cast1 && this.cast1.id !== '기본 공격'; }   // 이번 틱의 피해가 손으로 쓴 스킬에서 났나
  mobPlay(o, name) {
    if (o.grow) name = o.grow.anim(name);   // 단계·변신에 맞는 동작
    if (o.name === name) return;
    const clip = this.cast[o.kind].clips[name]; if (!clip) return;
    const a = o.mixer.clipAction(clip);
    a.reset(); if (/^(Death|Shift)/.test(name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } a.play();
    if (o.act) o.act.crossFadeTo(a, 0.15, false);
    o.act = a; o.name = name;
  }
  // 동네 사람: 시작 자리 둘레(필드에서만). 말풍선이 떠 있는 동안(talking) 말하는 몸짓을 하고, 가까이 온 러너를 돌아본다(FLD-13). 4.5 m 는 근거 없음
  drawNpcs(ctx, dt, inRift, rx, ry) {
    if (!this.npcs) this.npcs = npcSpots(ctx).map((n) => {
      const k = NPC_CAST[n.role], o = this.spareNpc?.[k] || this.castObj(k); if (this.spareNpc) delete this.spareNpc[k]; o.root.position.copy(V(n.x, n.y, ctx.city.height(n.x, n.y))); this.mobPlay(o, 'Idle'); o.mixer.update(Math.random() * 2);   // 남쪽(카메라 쪽)을 본다
      return { ...n, root: o.root, mixer: o.mixer, o };
    });
    for (const n of this.npcs) {
      n.root.visible = !inRift && (!this.room || Math.hypot(n.x - this.room.x, n.y - this.room.y) <= this.room.r); if (!n.root.visible) continue;
      const says = this.talking === n.id, near = says || len2(n.x - rx, n.y - ry) < 4.5 ** 2; this.mobPlay(n.o, says ? 'Talk' : 'Idle');
      n.root.rotation.y += angDiff(n.root.rotation.y, near ? Math.atan2(rx - n.x, -(ry - n.y)) : 0) * Math.min(1, dt * 5);
      n.mixer.update(dt);
    }
  }
  openBox(hex) { this.boxHex = new THREE.Color(hex).getHex(); this.boxTill = performance.now() + 1700; this.litC = this.boxHex; }
  // 이번 틱의 fx 를 짧은 그림으로
  pushFx(fx, ctx, s) {
    const ec = fx.find((f) => f.k === 'echo'); this.cast1 = fx.find((f) => f.k === 'skill' && f.id !== '기본 공격') || (ec && { ...ec, shape: '둘레' }) || fx.find((f) => f.k === 'skill'); const run = s?.runner, away = (f) => { const x = f.x - (run?.x ?? f.x), y = f.y - (run?.y ?? f.y), d = Math.hypot(x, y); return d > 0.1 ? [x / d, y / d] : [0, 0]; };
    if (run) this.fxv.power = powerOf(s, ctx); this.fxv.begin(s?.gear?.arm?.family, this.cast1, ctx);
    for (const f of fx) {
      if (f.k === 'skill') { this.atkT = 0.16; this.fireAnim(ANIM_OF_SKILL[f.id] || ANIM_OF_SHAPE[(f.shape || '').replace(' ', '')] || 'shot'); }
      else if (f.k === 'roll') this.fireAnim('roll', { speed: (this.ra.clips.roll?.duration || 0.62) / (this.rollS || 0.5) });
      else if (f.k === 'flask') this.fireAnim('drink');
      else if (f.k === 'hurt' && this.ra.t - (this.hurtAt ?? -9) > 0.6) { this.hurtAt = this.ra.t; this.fireAnim('hurt'); }
      if (f.k === 'hurt') this.rw.hit();
      if (f.k === 'edge') { this.fxv.counter(f); this.litC = 0xffffff; this.lit = 1.8; } else if (f.k === 'overload') { this.fxv.overload(f); this.litC = 0xff4ad8; this.lit = 2; } else if (f.k === 'shift') this.fxv.gather2(f); else if (f.k === 'shiftEnd') this.fxv.quake(f);
      if (f.k === 'hurt' && run && inHall(s)) { this.litC = 0xff2030; this.lit = 1.5; this.fxv.ouch(run.x, run.y, f); }   // 맞은 순간: 러너 둘레가 붉게 번쩍이고 조각이 튄다(RSH-10)
      if (f.k === 'skill') { this.fxv.skill(f, ctx); if (f.id !== '기본 공격') { this.litC = this.fxv.colorOf(f.id, ctx); this.lit = 0.1 + 0.9 * this.fxv.str(f.stage || 3) ** 1.5; } }   // 스킬을 쓰는 순간 둘레가 그 색으로 밝아진다(단계가 높을수록 환하게)
      else if (f.k === 'hit') { const dir = away(f), w = this.lateOf(f), fin = this.cast1?.fin, big = f.react || f.open || (this.cast1 && this.cast1.id !== '기본 공격'); this.hitT.set(f.id, { w, dir, hold: big ? 0.1 : fin ? 0.08 : 0.05, amp: f.eff < 0 ? 0.45 : big ? 1.5 : fin ? 1.25 : 0.8 }); this.fxv.hit(f, dir, w); }
      else if (f.k === 'fin') { this.fxv.fin(f); if (f.fam === '장치') { let x0 = f.tx, y0 = f.ty; for (const [x1, y1] of f.to) { this.flashes.push({ kind: 'line', x0, y0, x1, y1, t: 0.14 + 0.02 * f.stage, c: 0x5fffe0 }); x0 = x1; y0 = y1; } } }   // 마무리 한 방(SKL-16)
      else if (f.k === 'echo') { this.fxv.echo(f, ctx); this.litC = this.fxv.colorOf(f.id, ctx); this.lit = Math.max(this.lit || 0, 0.7); }   // 이어치기(SKL-16)
      else if (f.k === 'pen') { this.fxv.pen(f, !!s?.pen?.on.includes('모으기')); this.litC = 0x2fe0ff; this.lit = 1; }   // 가두기(SKL-17)
      else if (f.k === 'penBurst') { this.fxv.penBurst(f); this.litC = 0xff4ad8; this.lit = 1 + Math.min(1, f.n * 0.15); }
      else if (f.k === 'penChain') this.fxv.penChain(f);
      else if ((f.k === 'penLearn' || f.k === 'penUp') && run) this.fxv.grow(run.x, run.y, 0x2fe0ff);
      else if (f.k === 'warm' && run) this.fxv.warm(run.x, run.y, f.stage);
      else if (f.k === 'pack') this.fxv.pack(f);
      else if (f.k === 'rushGrow' && s?.runner) { this.litC = this.fxv.colorOf(f.id, ctx); this.lit = 1.6; this.fxv.grow(s.runner.x, s.runner.y, this.litC); }
      else if (f.k === 'seed') this.fxv.skill({ id: '씨앗', shape: '둘레', x: f.x, y: f.y, r: 1.6 }, ctx);   // 씨앗이 터짐
      else if (f.k === 'chain') this.flashes.push({ kind: 'line', x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, t: 0.2, c: ATTR_COLOR[f.attr || '전기'] });
      else if (f.k === 'weak') this.fxv.weak(f);
      else if (f.k === 'seal') { const w = this.lateOf(f), dir = away(f), o = this.mobObjs.get(f.id), gone = this.hitT.delete(f.id), hard = this.cast1 && this.cast1.id !== '기본 공격'; if (o) Object.assign(o, { gw: w, g0: null, dir, gv: f.boss || f.elite ? 0 : hard ? 26 : 17 }); this.fxv.seal(f, dir, w + (f.boss || f.elite ? 0 : 0.16)); }   // 봉인 = 강제 재부팅(CBT-03)
      else if (f.k === 'fire') this.foe.fire(f, this.mobObjs.get(f.id));
      else if (f.k === 'boom') { if (inHall(s)) { if (!this.foe.boom(f)) this.fxv.slam(f); } else this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.r || 2, t: 0.2, c: TELE_COLOR }); this.shake = Math.min(1, (this.shake || 0) + (inHall(s) ? 0.3 : 0.5)); }
      else if (f.k === 'groupClear') this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: 2.5, t: 0.3, T: 0.3, c: 0xffe08a });   // 보상은 엔진이 바닥에 떨군다(s.ground) — 아래 이름표
      else if (f.k === 'clear') this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: 2.5, t: 0.3, T: 0.3, c: 0xffe08a });
      else if (f.k === 'itemDrop') this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: 1.6, t: 0.5, T: 0.5, c: [0xd8d8e8, 0x8f9bff, 0xffe66b][f.grade] ?? 0xffffff, grow: true });   // 장비가 떨어지는 순간 등급 색 고리
      else if (f.k === 'pickup') this.loot.push({ x: f.x, y: f.y, text: groundText(f), c: groundColor(f), big: 0, t: 1, pull: 0.001 });   // 주운 이름표가 러너에게 빨려 들어간다
      else if (f.k === 'hurt' && f.v > 8 && !inHall(s)) this.shake = Math.min(1, (this.shake || 0) + 0.3);
      else if (f.k === 'burst') this.fxv.burst(f);   // 키운 기본 공격이 터진다(RSH-03)
      else if (f.k === 'rushEnd') { for (const [x, y] of f.at) this.fxv.seal({ x, y }, away({ x, y }), 0.02 * Math.hypot(x - (run?.x || 0), y - (run?.y || 0))); if (s?.runner) this.fxv.grow(s.runner.x, s.runner.y, 0xff1fb4); }   // 종이 울리며 남은 몹이 한꺼번에 봉인
      else if (f.k === 'box') this.fxv.found(f.x, f.y);
    }
  }
  drawFlashes(dt, s) {
    const im = this.flashMesh, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
    const pos = this.lines.geometry.attributes.position.array, col = this.lines.geometry.attributes.color.array;
    let ni = 0, nl = 0, nd = 0, nb = 0;
    this.flashes = this.flashes.filter((f) => (f.t -= dt) > 0);
    for (const f of this.flashes) {
      if (f.kind === 'ring' && ni < 80) { const r = f.grow ? (f.T ? f.r * (0.5 + 0.6 * (1 - f.t / f.T)) : f.r * (1.4 - f.t)) : f.r; im.setMatrixAt(ni, M.compose(V(f.x, f.y, 0.07 + (this.flatAt?.(f.x, f.y, r) || 0)), Q, S.set(r, 1, r))); im.setColorAt(ni++, C.setHex(f.c)); }
      if (f.kind === 'disc' && nd < 120) { const k = f.t / f.T, r = f.shrink ? f.r * (0.6 + 0.6 * (1 - k)) : f.r; this.discMesh.setMatrixAt(nd, M.compose(V(f.x, f.y, 0.1 + (this.flatAt?.(f.x, f.y, r) || 0)), Q.identity(), S.set(r, 1, r))); this.discMesh.setColorAt(nd++, C.setHex(f.c).multiplyScalar(0.55 * k)); }
      if ((f.kind === 'bolt' || f.kind === 'beam') && nb < 120) {
        const dx = f.x1 - f.x0, dy = f.y1 - f.y0, L = Math.hypot(dx, dy) || 1, k = 1 - f.t / f.T;
        Q.setFromEuler(new THREE.Euler(0, Math.atan2(dx, -dy), 0));
        if (f.kind === 'bolt') { const head = Math.min(L, L * k * 1.15), seg = Math.min(1.6, head); const cx = f.x0 + dx / L * (head - seg / 2), cy = f.y0 + dy / L * (head - seg / 2);
          this.boltMesh.setMatrixAt(nb, M.compose(V(cx, cy, 1.1), Q, S.set(0.22, 0.22, seg))); this.boltMesh.setColorAt(nb++, C.setHex(f.c)); }
        else { this.boltMesh.setMatrixAt(nb, M.compose(V((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, 0.9), Q, S.set(f.w, 0.5, L))); this.boltMesh.setColorAt(nb++, C.setHex(f.c).multiplyScalar(f.t / f.T)); }
        Q.identity();
      }
      if (f.kind === 'line' && nl < 600) {
        const a = V(f.x0, f.y0, 1.1), b = V(f.x1, f.y1, 1.1), n = Math.min(7, 600 - nl); C.setHex(f.c).multiplyScalar(2.2); let px = a.x, py = a.y, pz = a.z;   // 번개처럼 꺾인 줄
        for (let i = 1; i <= n; i++) { const q = i / n, w = i < n ? 0.35 : 0, x = a.x + (b.x - a.x) * q + (Math.random() - 0.5) * w, y = a.y + (b.y - a.y) * q + (Math.random() - 0.5) * w, z = a.z + (b.z - a.z) * q + (Math.random() - 0.5) * w; pos.set([px, py, pz, x, y, z], nl * 6); col.set([C.r, C.g, C.b, C.r, C.g, C.b], nl * 6); nl++; px = x; py = y; pz = z; }
      }
    }
    const mobs = mobsOf(s);
    // 연결됨 몹끼리 이어진 선(KNW-07 생김새)
    const linked = mobs.filter((m) => m.trait === '연결됨' && !m.weak && len2(m.x - s.runner.x, m.y - s.runner.y) < 45 * 45);
    for (let i = 0; i < linked.length && nl < 600; i++) for (let j = i + 1; j < linked.length && nl < 600; j++) {
      const p = linked[i], q = linked[j]; if (len2(p.x - q.x, p.y - q.y) > 16) continue;
      const a = V(p.x, p.y, 0.8), b = V(q.x, q.y, 0.8); C.setHex(0x2a7a2a);
      pos.set([a.x, a.y, a.z, b.x, b.y, b.z], nl * 6); col.set([C.r, C.g, C.b, C.r, C.g, C.b], nl * 6); nl++;
    }
    im.count = ni; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    for (const [mesh, n] of [[this.discMesh, nd], [this.boltMesh, nb]]) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    this.lines.geometry.setDrawRange(0, nl * 2); this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.color.needsUpdate = true;
  }
  // 장비를 러너 모델 칸에 보인다. 지금 모델에 그 칸이 없으면 그냥 넘어간다(모델은 다른 세션에서 고치는 중)
  applyGear(s) {
    const key = JSON.stringify([s.gear.arm?.family, s.gear.skin?.grade, s.gear.nerve?.chips, s.gear.arm?.chips, s.chips.length]);
    if (key === this.gearKey) return; this.gearKey = key;
    const show = (slot, variant) => Object.entries(this.slots[slot] || {}).forEach(([v, objs]) => objs.forEach((o) => (o.visible = v === variant || !this.slots[slot][variant])));
    show('arm_R', s.gear.arm?.family === '날' ? 'blade' : 'cyber');
    show('arm_L', 'cyber');
    show('skin_legs', (s.gear.skin?.grade || 0) > 0 ? 'frame' : 'stock');
    show('skin_torso', (s.gear.skin?.grade || 0) > 0 ? 'frame' : 'stock');
    show('nerve', s.gear.nerve?.chips?.length ? 'lattice' : 'stock');
    const chip = s.chips.find((c) => c.id === s.gear.arm?.chips?.[0]);
    for (const g of this.gems) { g.emissive?.setHex(ATTR_COLOR[chip?.attr ?? null]); g.color?.setHex(ATTR_COLOR[chip?.attr ?? null]); }
  }
  // 화면 위 글(피해 숫자·상호작용 이름)을 놓을 화면 좌표
  at(x, y, h) { const p = this.toScreen(x, y, h); p[0] /= this.ui; p[1] /= this.ui; return p; }   // 겹쳐 그리는 판 위의 자리
  toScreen(x, y, h = 1.5) {
    const p = V(x, y, h).project(this.cam);
    return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight, p.z < 1];
  }
}
function shadeTex() { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(0.45, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); }
// 안에서 본 문밖: 밤거리의 짙은 푸른빛과 멀리 번진 간판 불빛(캔버스로 직접 그림)
function streetTex() {
  const cv = document.createElement('canvas'); cv.width = 234; cv.height = 257; const g = cv.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 257);
  for (const [k, c] of [[0, '#0a1420'], [0.55, '#16303f'], [0.68, '#24485a'], [0.7, '#1a2a34'], [1, '#33434c']]) l.addColorStop(k, c); g.fillStyle = l; g.fillRect(0, 0, 234, 257);
  for (const [x, y, r, c] of [[50, 90, 26, '255,80,190'], [170, 70, 32, '70,220,255'], [120, 130, 18, '255,190,90'], [205, 140, 20, '255,90,120'], [20, 150, 16, '120,255,210']]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},.95)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 균열 덩어리 옆면: 낮게 잘린 건물의 창 — 캔버스로 직접 그린 그림(가로 8 m 되풀이, 세로 = 잘린 높이)
function riftWallTex() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 80; const g = cv.getContext('2d');
  g.fillStyle = '#12041c'; g.fillRect(0, 0, 256, 80);
  const lit = ['#7a1468', '#3a0a40', '#c42a9e', '#2a0834', '#5a1058', '#3a0a40', '#8a1a7a', '#2a0834'];
  lit.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 32 + 7, 22, 18, 30); g.strokeStyle = '#4a0f4c'; g.lineWidth = 2; g.strokeRect(i * 32 + 5, 20, 22, 34); });
  g.fillStyle = '#6a1260'; g.fillRect(0, 66, 256, 2); g.fillStyle = '#170624'; g.fillRect(0, 0, 256, 8);
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const LOOK_NO = Object.keys(LOOKS);
const len2 = (x, y) => x * x + y * y;
// 도시에서 갈 수 있는 곳: 불 켜진 문(CTY-08)과, 열려 있다면 외곽 균열
const MM = 220;   // 작은 지도 한 변(화면 표시 크기 1배일 때)
const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
export const gatesOf = (s) => [...(s.places || []), ...s.rifts];
export const gateName = (r) => (r.kind ? `${PLACE_NAME[r.kind]} ${r.tier}등급` : r.type);
export const nearGate = (s, x, y) => gatesOf(s).reduce((a, r) => (!a || len2(r.x - x, r.y - y) < len2(a.x - x, a.y - y) ? r : a), null);
const sec0 = (ctx, k) => Math.max(1, Math.round(ctx.C[k] / ctx.dt));
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
