// 던전 게임 화면 — 규칙부 state 를 three.js 로 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 플레이어가 도시 구역(city_zone.glb)을 위에서 비스듬히 내려다보며 러너를 움직이고, 몹·탄·바닥 예고를 읽는다.
//   몹·탄·예고는 종류별 인스턴싱으로 한 번에 그린다(DGE-09). PC 가로 화면, 액션 RPG 식 고정 비스듬 시점(러너가 가운데).
//   위에 겹친 2D 판(over)에 몹 체력 막대·균열 이름을, 미니맵 판에 둘레 지도를 그린다.
// 화면 숫자(색·카메라 거리·크기)는 보기 위한 값이라 계수 표가 아니라 여기 둔다. 게임 수치는 state·ctx.C 에서만 읽는다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ARENA_SHAPES } from './engine/data.js';
import { boxesOf, npcSpots, maxHp, gearDelta } from './engine/game.js';
import { RunnerAnim } from './runner_anim.js';

// 러너 싸움 동작(runner.glb)과 규칙부 사건의 짝 — 표는 scripts/dungeon_art/README.md 「러너 동작」
const ANIM_OF_SKILL = { '기본 공격': 'shot', 파동: 'wave', 잔상: 'trap', 반격막: 'guard', 휩쓸기: 'sweep', 덮어쓰기: 'wave' };
const ANIM_OF_SHAPE = { 한명: 'shot', 관통: 'wave', 장판: 'trap', 밀침: 'guard', 둘레: 'sweep' };   // 직업 스킬은 모양으로(SKL-14)

// 게임 좌표(x 동, y 북) → three(x, 높이, -y)
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const ATTR_COLOR = { 전기: 0x5fd8ff, 물: 0x3c7bff, 열: 0xff6a2a, 바이러스: 0x6bff6b, null: 0xe6e4ff };
const TRAIT_COLOR = { '쇠 몸': 0x9aa7c7, '드러난 회로': 0x19f0ff, '냉각 약함': 0xff7a3a, '연결됨': 0x7dff6a, null: 0xd06bff };
// 몹 모델 키(m): 임시 로봇(robot.glb, CC0)을 유형마다 크기만 달리 쓴다. 게임 판정 크기(반경)는 계수 표 값 그대로
const MOB_H = { 무리: 0.95, 추격: 1.5, 원거리: 1.4, 돌진: 1.8, 엘리트: 2.9, 보스: 5.2 };
const ATTR_CSS = { 전기: '#19f0ff', 물: '#4aa8ff', 열: '#ff7a3a', 바이러스: '#7dff6a' };
const PART_KO = { arm: '팔', skin: '피부', nerve: '신경' };
const SKILL_COLOR = { 휩쓸기: 0x19f0ff, 잔상: 0xff2bd6, 반격막: 0xffd21f };
const SHAPE_COLOR = { 둘레: 0x19f0ff, 장판: 0xff2bd6, 밀침: 0xffd21f, 덮어쓰기: 0xffffff };   // 직업 스킬은 모양 색(SKL-14)
const NPC_TINT = { 공방: 0xffb347, 쉼터: 0x7dffb0, 소식: 0x8fb8ff };
const TELE_COLOR = 0xffd21f;          // 바닥 예고: 짙은 남보라 바닥과 확실히 대비되는 노랑(CBT-05)
const CAM = { h: 7, back: 14, ahead: 3.5, fov: 58 };    // 필드: 러너 뒤 낮은 곳에서 약 27° — 젤다처럼 건물 앞면·입구·지형이 보이게(사용자 2026-12-19 "건물이 죄다 높으니까 지면·입구가 인지가 안 된다". 이전: 높이 10·뒤 14·약 35°, 2026-12-16 "너무 내려다보니까")
const CAM_RIFT = { h: 14, back: 17, ahead: 3, fov: 50 };     // 균열 안: 싸움 공간이 조금 더 넓게

const GRADE_KO = ['일반', '마법', '희귀'];
const GRADE_CSS = ['#d8d8e8', '#8f9bff', '#ffe66b'];   // 등급 색 = 가방 칸 색(--r-0·1·2)
export function itemName(it) { return it.kind === 'chip' ? `${it.attr} 칩` : `${it.family ? it.family + ' ' : ''}${PART_KO[it.slot] || '부품'} 부품`; }
function groundText(d) { return d.kind === 'item' ? itemName(d.item) : d.kind === 'credit' ? `크롬 ${Math.round(d.v)}` : `${d.attr} 재료 ${Math.round(d.v * 10) / 10}`; }
function groundColor(d) { return d.kind === 'item' ? (GRADE_CSS[d.item.grade] || '#ffffff') : d.kind === 'credit' ? '#e8e2ff' : (ATTR_CSS[d.attr] || '#c9c4ee'); }
export class View {
  constructor(canvas, over, minimap) {
    this.canvas = canvas; this.over = over; this.og = over.getContext('2d'); this.mm = minimap; this.mg = minimap.getContext('2d');
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0524);
    this.scene.fog = new THREE.FogExp2(0x24104f, 0.006);
    this.cam = new THREE.PerspectiveCamera(CAM.fov, 1, 0.3, 1500);
    this.scene.add(new THREE.HemisphereLight(0x9a8cff, 0x2a1858, 2.1));
    this.runLight = new THREE.PointLight(0x9fd8ff, 6, 7, 2); this.scene.add(this.runLight);   // 러너 둘레만 살짝(세게 하면 바닥·몸이 하얗게 번짐 — 사용자 2026-12-16 "바닥이 하얗고 … 눈부시고")
    const sun = new THREE.DirectionalLight(0xffd8f0, 1.2); sun.position.set(-40, 80, 30); this.scene.add(sun);
    this.cityG = new THREE.Group(); this.arenaG = new THREE.Group(); this.fxG = new THREE.Group();
    this.scene.add(this.cityG, this.arenaG, this.fxG);
    // 건물 가리기: 러너와 카메라 사이, 들어간 건물의 지붕·위층을 잘라 안이 보이게(FLD-06 〔제안〕)
    this.cut = { runner: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3() }, room: { value: new THREE.Vector4(0, 0, 0, 999) } };
    this.instances = {};
    this.prev = new Map();
    this.labels = [];
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    const d = Math.min(devicePixelRatio, 2); this.over.width = w * d; this.over.height = h * d; this.og.setTransform(d, 0, 0, d, 0, 0);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  async load(base, onProgress) {
    const loader = new GLTFLoader();
    const get = (u) => new Promise((res, rej) => loader.load(base + u, res, (e) => onProgress?.(u, e.loaded, e.total), rej));
    const [city, runner, robot] = await Promise.all([get('assets/city_zone.glb'), get('assets/runner.glb'), get('assets/robot.glb')]);
    city.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name.startsWith('far_')) o.visible = true;
      const m = o.material; if (!m) return;
      const n = m.name || '';
      if (m.emissive && (m.emissiveMap || m.emissive.getHex() !== 0)) m.emissiveIntensity = n.startsWith('fac_') ? 1.1 : n === 'signs' ? 1.3 : 1.8;
      if (n === 'ground') { m.roughness = 0.9; m.metalness = 0; }   // 번들거림을 줄여 러너 둘레 빛이 하얗게 번지지 않게
      this.patchCut(m);
    });
    this.cityG.add(city.scene);
    // 러너: 칸 이름(slot_<칸>_<변형>, scripts/dungeon_art/README.md). 지금 모델에 없는 칸은 건너뛴다
    this.runner = runner.scene; this.slots = {}; this.gems = new Set();
    this.runner.traverse((o) => {
      const m = /^slot_(.+)_([^_]+)$/.exec(o.name || '');
      if (m) ((this.slots[m[1]] ||= {})[m[2]] ||= []).push(o);
      if (o.isMesh) { o.frustumCulled = false; if (o.material?.name === 'chip_gem') this.gems.add(o.material); if (o.material?.name === 'skin' && !o.material.userData.dim) { o.material.color.multiplyScalar(0.55); o.material.userData.dim = 1; } }   // 임시 모델 피부가 바닥 위에서 하얗게 떠 보여 어둡게(모델 파일은 안 고침)
    });
    // 동네 사람(NPC): 러너 모델을 옷 색만 바꿔 세운다(임시)
    this.runnerSrc = runner;
    // 몹: 로봇 모델 한 벌을 몹마다 복제해 움직인다(가까운 몹만, 멀면 둔다)
    this.robot = robot; this.robotH = new THREE.Box3().setFromObject(robot.scene).getSize(new THREE.Vector3()).y || 1;
    this.robotClips = Object.fromEntries(robot.animations.map((a) => [a.name, a]));
    this.mobObjs = new Map();
    this.mixer = new THREE.AnimationMixer(this.runner);
    this.clips = {}; runner.animations.forEach((a) => (this.clips[a.name.replace(/\..*$/, '').toLowerCase()] = a));
    this.ra = new RunnerAnim(this.mixer, this.clips); this.ra.locomote('idle');   // 걷기·달리기 + 겹쳐 재생하는 싸움 동작
    this.scene.add(this.runner);
    this.buildInstanced();
  }
  patchCut(m) {
    const u = this.cut;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRun: u.runner, uCam: u.cam, uRoom: u.room });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec3 uRun; uniform vec3 uCam; uniform vec4 uRoom;')
        .replace('void main() {', `void main() {
  if (vWp.y > uRoom.w && distance(vWp.xz, uRoom.xy) < uRoom.z) discard;
  if (uRoom.w < 900.0 && distance(vWp.xz, uRoom.xy) > uRoom.z + 0.8) discard;   // 건물 안에서는 바깥 도시를 지운다(단절)
  vec2 a = uRun.xz, b = uCam.xz, p = vWp.xz, ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  if (vWp.y > 2.6 && t > 0.02) { float rr = 2.6 + t * 9.0, dd = distance(p, a + ab * t); float f = smoothstep(rr, rr * 0.45, dd);
    ivec2 bi = ivec2(mod(gl_FragCoord.xy, 4.0)); float bm = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.)[bi.x + bi.y * 4];
    if (f * 0.88 > (bm + 0.5) / 16.0) discard; }`);   // 러너→카메라 사이 건물은 가운데일수록 성기게(반투명) 걷어 낸다 — 딱 잘리지 않고 가장자리는 서서히 보인다(사용자 2026-12-19 "건물 반투명")
    };
    m.needsUpdate = true;
  }
  fireAnim(name, opt) { (this.animSeen ||= new Set()).add(name); return this.ra.fire(name, opt); }   // 검사가 어떤 동작이 나갔는지 볼 수 있게 이름을 남긴다
  // 종류별 인스턴싱(DGE-09)
  buildInstanced() {
    const mk = (key, geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im); this.instances[key] = im; return im; };
    const glow = (c, o = 1) => new THREE.MeshStandardMaterial({ color: 0x111122, emissive: c, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.5, transparent: o < 1, opacity: o });
    const mobMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff });   // 빛과 상관없이 성질 색이 그대로 보이게
    // 몹은 사람·동물이 아닌 가상 오류 개체(CBT-02): 기하 도형
    mk('추격', new THREE.OctahedronGeometry(0.6), mobMat(), 400);
    mk('돌진', new THREE.ConeGeometry(0.7, 1.6, 4).rotateX(Math.PI / 2), mobMat(), 200);
    mk('원거리', new THREE.IcosahedronGeometry(0.55), mobMat(), 200);
    mk('무리', new THREE.TetrahedronGeometry(0.45), mobMat(), 400);
    mk('엘리트', new THREE.DodecahedronGeometry(1.4), mobMat(), 8);
    mk('보스', new THREE.TorusKnotGeometry(1.6, 0.5, 80, 10), mobMat(), 2);
    mk('shot', new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), 300);   // 몹 탄: 속성 색으로 빛남(하얀 공이 눈부셔서)
    mk('shotCore', new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 300);
    mk('teleC', new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TELE_COLOR, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }), 40);
    mk('teleF', new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }), 40);
    mk('teleL', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }), 40);   // 줄 예고: 화면을 덮지 않게 옅은 붉은색
    mk('area', new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }), 40);
    mk('box', new THREE.BoxGeometry(0.8, 0.6, 0.6), glow(0xffc04a), 64);
    mk('door', new THREE.PlaneGeometry(3, 2.6).translate(0, 1.3, 0), new THREE.MeshBasicMaterial({ color: 0x19f0ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), 128);
    // 입구 표시: 바닥 발판 + 위로 솟는 빛줄기 — 건물이 높아도 어디가 입구인지 멀리서 보이게(사용자 2026-12-19 "입구가 인지가 안 된다")
    this.doorPadMat = new THREE.MeshBasicMaterial({ color: 0x19f0ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
    mk('doorPad', new THREE.PlaneGeometry(3.4, 2.4).rotateX(-Math.PI / 2).translate(0, 0.07, 0), this.doorPadMat, 128);
    mk('doorBeam', new THREE.CylinderGeometry(0.05, 0.05, 9, 8, 1, true).translate(0, 4.5, 0), new THREE.MeshBasicMaterial({ color: 0x19f0ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }), 128);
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
    this.flashes = [];   // 스킬 원·봉인 고리 같은 짧은 그림
    this.hitT = new Map(); this.zoom = 1; this.zoomT = 1;   // 카메라 거리 배율(0.6~1.5)
    this.loot = [];      // 땅에 떨어진 보상 이름표 {x,y,text,c,t} — 다가가면 빨려 들어옴(장르 관례: 바닥 이름표)   // 몹 id → 맞고 번쩍이는 남은 시간
    // 빛나는 탄·줄기(더해지는 빛: 색을 줄이면 흐려진다), 채운 원(맞은 자리 불꽃·휩쓸기 판)
    this.boltMesh = (() => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 120); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
    this.discMesh = (() => { const im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 120); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
    this.flashMesh = this.instances.flash = (() => { const im = new THREE.InstancedMesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), 80); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
  }
  buildArena(shape, R, attr) {
    this.arenaG.clear();
    const col = ATTR_COLOR[attr] ?? 0xd06bff;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1240, roughness: 0.92, metalness: 0 }));
    const grid = new THREE.PolarGridHelper(R, 12, 6, 96, col, col); grid.material.transparent = true; grid.material.opacity = 0.25; grid.position.y = 0.02;
    const edge = new THREE.Mesh(new THREE.TorusGeometry(R, 0.12, 8, 128).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col }));
    edge.position.y = 0.1;
    this.arenaG.add(floor, grid, edge);
    for (const [px, py, pr] of ARENA_SHAPES[shape]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(pr * R, pr * R, 2.2, 24), new THREE.MeshStandardMaterial({ color: 0x1a1440, emissive: col, emissiveIntensity: 0.06, metalness: 0.6, roughness: 0.5 }));
      p.position.copy(V(px * R, py * R, 1.1)); this.arenaG.add(p);
    }
  }
  // 한 장면 그리기. a = 틱 사이 보간(0~1)
  render(s, prev, ctx, a, dt, hover) {
    this.dt = dt;
    this.og.clearRect(0, 0, innerWidth, innerHeight);
    if (!this.runner || !s || !s.runner) { this.renderer.render(this.scene, this.cam); return; }
    if (!this.mapImg) this.buildMinimap(ctx);
    const inRift = s.mode === 'rift';
    if (inRift && this.arenaKey !== s.run.rift + s.run.shape) { this.buildArena(s.run.shape, ctx.C['rft.arena_r'], s.run.attr); this.arenaKey = s.run.rift + s.run.shape; }
    this.cityG.visible = !inRift; this.arenaG.visible = inRift;
    this.scene.fog.density = inRift ? 0.012 : 0.006;
    const lerp = (o, key) => { const p = prev && prev.get(key); return p && !inRift === !p.rift ? [p.x + (o.x - p.x) * a, p.y + (o.y - p.y) * a] : [o.x, o.y]; };
    const R = s.runner, [rx, ry] = lerp(R, 'runner');
    // 러너
    this.runner.position.copy(V(rx, ry));
    const face = Math.atan2(R.fx, -R.fy);   // 모델 앞 = +Z, 게임 북쪽(+y) = 세상 -Z 라서 y 부호를 뒤집는다(전에는 남북이 거꾸로 보였음)
    this.runner.rotation.y = this.runner.rotation.y + angDiff(this.runner.rotation.y, face) * Math.min(1, dt * 12);
    this.rollS = ctx.C['cbt.roll_s'];
    this.ra.locomote(R.roll > 0 || R.moving > ctx.C['fld.walk_speed'] * 0.65 ? 'run' : R.moving > 0.3 ? 'walk' : 'idle');
    const down = s.mode === 'rift' && R.hp <= 0;                                   // 균열에서 쓰러지면 누운 채로, 다시 시작하면 일어남
    if (down && !this.downOn) { this.downOn = true; this.ra.fire('down'); } else if (!down && this.downOn) { this.downOn = false; this.ra.reset(); }
    this.ra.update(dt);
    if (R.guard > 0) { this.guardT = (this.guardT || 0) - dt; if (this.guardT <= 0) { this.guardT = 0.28; this.flashes.push({ kind: 'ring', x: R.x, y: R.y, r: 1.7, t: 0.4, T: 0.4, c: 0x66d9ff, grow: true }); } }   // 막(실드 계열)이 켜진 동안 푸른 고리가 퍼진다(SKL-14)
    // 몸짓(보기 전용): 구르기 = 크게 숙이고 낮아짐, 공격 = 겨눈 쪽으로 짧게 내지름. 지금 모델에 공격 동작이 없어 몸 전체를 기울인다
    this.atkT = Math.max(0, (this.atkT || 0) - dt);
    const clipRoll = !!this.ra.clips.roll, clipShot = !!this.ra.clips.shot;   // 동작이 들어 있으면 몸 기울이기 시늉은 쓰지 않는다
    const rollK = !clipRoll && R.roll > 0 ? Math.sin(Math.min(1, 1 - R.roll / sec0(ctx, 'cbt.roll_s')) * Math.PI) : 0, atkK = !clipShot ? Math.sin((this.atkT / 0.16) * Math.PI) * (this.atkT > 0 ? 1 : 0) : 0;
    this.runner.rotation.order = 'YXZ'; this.runner.rotation.x = rollK * 0.9 + atkK * 0.22;
    this.runner.scale.set(1, 1 - rollK * 0.35, 1);
    if (atkK > 0) { this.runner.position.x += Math.sin(face) * atkK * 0.25; this.runner.position.z += Math.cos(face) * atkK * 0.25; }
    this.foot.position.copy(V(rx, ry, 0.05)); this.runLight.position.copy(V(rx, ry, 3));
    this.foot.material.color.setHex(R.st.wet > 0 ? 0x3c7bff : R.st.heat > 0 ? 0xff6a2a : R.st.inf > 0 ? 0x6bff6b : 0x19f0ff);
    this.applyGear(s);
    // 카메라: 러너를 따라 남쪽 위에서
    const cm = inRift ? CAM_RIFT : CAM;
    const camT = V(rx, ry + cm.ahead, 0);
    this.zoom += (this.zoomT - this.zoom) * Math.min(1, dt * 8);
    const want = V(rx, ry - cm.back * this.zoom, cm.h * this.zoom);   // 휠로 가깝게·멀게(장르 관례). 비율만 바꾸므로 각도는 그대로
    this.cam.position.lerp(want, Math.min(1, dt * 6)); if (this.cam.position.distanceTo(want) > 40) this.cam.position.copy(want);
    this.cam.lookAt(camT);
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.5); const k = this.shake * this.shake * 0.35; this.cam.position.x += (Math.random() - .5) * k; this.cam.position.y += (Math.random() - .5) * k; }   // 흔들림(보기 전용, 규칙부와 무관)
    this.cut.runner.value.copy(V(rx, ry, 0)); this.cut.cam.value.copy(this.cam.position);
    const b = R.inB >= 0 && !inRift ? ctx.city.buildings[R.inB] : null;
    if (b) { const w = (b.box[2] - b.box[0]) / 2, h = (b.box[3] - b.box[1]) / 2; this.cut.room.value.set(b.c[0], -b.c[1], Math.sqrt(w * w + h * h) + 2, 3.2); }
    else this.cut.room.value.set(0, 0, 0, 9999);
    // 건물 안에서는 바깥과 단절: 바깥 도시·몹·사람·이름표·입구 표시를 보이지 않게(사용자 2026-12-19 "건물 안에 들어왔을 때는 외부랑 단절")
    this.room = b ? { x: b.c[0], y: b.c[1], r: this.cut.room.value.z + 0.8 } : null;
    const inRoom = (x, y) => !this.room || Math.hypot(x - this.room.x, y - this.room.y) <= this.room.r;
    // 몹
    const mobs = inRift ? s.cb.mobs : s.fieldMobs.filter((g) => !g.cleared && len2(g.home[0] - rx, g.home[1] - ry) < 140 * 140).flatMap((g) => g.mobs);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    const t = performance.now() / 1000;
    const bars = [];
    for (const k of ['추격', '돌진', '원거리', '무리', '엘리트', '보스']) this.instances[k].count = 0;
    const closeMobs = mobs.filter((m) => !m.sealed && inRoom(m.x, m.y) && len2(m.x - rx, m.y - ry) < 48 * 48).sort((p, q) => len2(p.x - rx, p.y - ry) - len2(q.x - rx, q.y - ry)).slice(0, 60);
    const keep = new Set();
    for (const m of closeMobs) {
      const [x, y] = lerp(m, m.id); keep.add(m.id);
      const o = this.mobObj(m);
      const px = o.root.position.x, pz = o.root.position.z;
      o.root.position.copy(V(x, y));
      const moved = Math.hypot(o.root.position.x - px, o.root.position.z - pz) / Math.max(dt, 1e-3);
      const face = Math.atan2(m.mode === 'dash' ? m.dx : (R.x - m.x), -(m.mode === 'dash' ? m.dy : (R.y - m.y)));
      o.root.rotation.y += angDiff(o.root.rotation.y, face) * Math.min(1, dt * 10);
      // 동작: 약화 = 쓰러짐, 방금 때림 = 주먹, 움직임 = 걷기·달리기, 아니면 서 있기
      const hitNow = m.cd > m.cdMax - 8 && m.cd > 0;
      const anim = m.weak ? 'Death' : m.mode === 'dash' ? 'Running' : m.busy > 0 || m.mode === 'windup' ? 'Jump' : hitNow ? 'Punch' : moved > 0.3 ? (moved > 4 ? 'Running' : 'Walking') : 'Idle';
      this.mobPlay(o, anim);
      o.mixer.update(dt);
      // 색: 성질 색, 상태(꺼짐·감전·과열)는 몸 빛으로
      C.setHex(m.weak ? 0x444455 : TRAIT_COLOR[m.trait] ?? 0xd06bff);
      o.main.color.copy(C);
      const glow = m.st.off > 0 ? 0x000000 : m.st.stun > 0 || m.st.shock > 0 ? 0x88ddff : m.st.heat > 0 ? 0xff3a00 : m.mark > 0 ? 0xe0b800 : m.st.inf > 0 ? 0x1f9a2a : m.seed ? 0x7fd62a : m.st.wet > 0 ? 0x1f4fc0 : m.boss ? 0x5a1400 : m.elite ? 0x4a3a00 : 0x000000;
      o.main.emissive.setHex(glow); o.main.emissiveIntensity = m.st.heat > 0 ? Math.min(1, m.st.heat / ctx.C['cbt.heat_max']) * 1.5 : 0.8;
      // 맞으면 몸 전체가 잠깐 하얗게 번쩍(장르 관례: 때린 손맛)
      const ht = this.hitT.get(m.id) || 0; if (ht > 0) this.hitT.set(m.id, ht - dt);
      for (const mt of o.mains) { mt.color.copy(o.main.color); }
      for (const mt of o.all) { if (ht > 0) { mt.emissive.setHex(0xffffff); mt.emissiveIntensity = 0.9 * (ht / 0.12); } else if (o.mains.includes(mt)) { mt.emissive.copy(o.main.emissive); mt.emissiveIntensity = o.main.emissiveIntensity; } else mt.emissive.setHex(0); }
      // 큰 몹(보스·엘리트)이 러너와 카메라 사이에 서면 반쯤 비친다 — 러너와 바닥 예고가 가려지지 않게
      const big = m.boss || m.elite, cover = big && y < ry && y > ry - (m.boss ? 9 : 5) && Math.abs(x - rx) < (m.boss ? 3.5 : 2);
      o.op = (o.op ?? 1) + ((cover ? 0.3 : 1) - (o.op ?? 1)) * Math.min(1, dt * 8);
      if (big) for (const mt of o.all) { if (!mt.transparent) { mt.transparent = true; mt.needsUpdate = true; } mt.opacity = o.op; mt.depthWrite = o.op > 0.95; }
      if (len2(x - rx, y - ry) < 32 * 32) bars.push([m, x, y]);
    }
    for (const [id, o] of this.mobObjs) if (!keep.has(id)) { this.scene.remove(o.root); this.mobObjs.delete(id); }
    this.drawNpcs(ctx, dt, inRift);
    // 탄
    { const im = this.instances.shot, L = s.cb.shots; im.count = Math.min(L.length, 300);
      const core = this.instances.shotCore; core.count = im.count;
      for (let i = 0; i < im.count; i++) { const b = L[i]; im.setMatrixAt(i, M.compose(V(b.x, b.y, 1), Q.identity(), S.setScalar(b.r * 1.15))); im.setColorAt(i, C.setHex(b.attr ? ATTR_COLOR[b.attr] : 0xff2bd6).multiplyScalar(0.8)); core.setMatrixAt(i, M.compose(V(b.x, b.y, 1), Q, S.setScalar(b.r * 0.35))); }
      core.instanceMatrix.needsUpdate = true;
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // 바닥 예고(CBT-05): 테두리 + 차오르는 안쪽
    { const c = this.instances.teleC, f = this.instances.teleF, l = this.instances.teleL; let nc = 0, nl = 0;
      const T0 = ctx.C['cbt.telegraph_s'] / ctx.dt;
      for (const e of s.cb.tele) {
        const fill = 1 - e.t / T0;
        if (e.kind === 'circle') { c.setMatrixAt(nc, M.compose(V(e.x, e.y, 0.06), Q.identity(), S.set(e.r, 1, e.r))); f.setMatrixAt(nc, M.compose(V(e.x, e.y, 0.05), Q.identity(), S.set(e.r * fill, 1, e.r * fill))); nc++; }
        else { Q.setFromEuler(new THREE.Euler(0, Math.atan2(-e.dx, e.dy), 0)); l.setMatrixAt(nl, M.compose(V(e.x, e.y, 0.05), Q, S.set(e.w, 1, e.l))); nl++; }
      }
      c.count = f.count = nc; l.count = nl; c.instanceMatrix.needsUpdate = f.instanceMatrix.needsUpdate = l.instanceMatrix.needsUpdate = true; }
    // 장판·김
    { const im = this.instances.area; im.count = Math.min(s.cb.areas.length, 40);
      s.cb.areas.slice(0, 40).forEach((e, i) => { im.setMatrixAt(i, M.compose(V(e.x, e.y, e.kind === 'steam' ? 0.8 : 0.04), Q.identity(), S.set(e.r, 1, e.r))); im.setColorAt(i, C.setHex(e.kind === 'steam' ? 0xffffff : ATTR_COLOR[e.attr] ?? 0x19f0ff)); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // 필드: 상자·문·균열 입구·탐지 화살표
    const boxI = this.instances.box, doorI = this.instances.door, padI = this.instances.doorPad, beamI = this.instances.doorBeam; let nb = 0, nd = 0;
    this.doorPadMat.opacity = 0.22 + 0.12 * Math.sin(t * 3);
    if (!inRift && !b) {
      for (const bd of ctx.city.buildings) {
        if (len2(bd.c[0] - rx, bd.c[1] - ry) > 70 * 70) continue;
        for (const d of bd.doors) if (nd < 128) { Q.setFromEuler(new THREE.Euler(0, Math.atan2(d[2], d[3]) + Math.PI / 2, 0)); { const dm = M.compose(V(d[0], d[1]), Q, S.set(1, 1, 1)); doorI.setMatrixAt(nd, dm); padI.setMatrixAt(nd, dm); beamI.setMatrixAt(nd, dm); nd++; } }
        const got = s.surveyed[bd.id] || 0;
        if (len2(bd.c[0] - rx, bd.c[1] - ry) > 45 * 45) continue;
        boxesOf(ctx, s.seed, bd.id).forEach(([x, y], i) => { if (!(got & (1 << i)) && nb < 64) boxI.setMatrixAt(nb++, M.compose(V(x, y, 0.3 + Math.abs(Math.sin(t * 3 + i)) * 0.15), Q.setFromEuler(new THREE.Euler(0, t + i, 0)), S.set(1, 1, 1))); });
      }
    }
    boxI.count = nb; doorI.count = padI.count = beamI.count = nd; boxI.instanceMatrix.needsUpdate = doorI.instanceMatrix.needsUpdate = padI.instanceMatrix.needsUpdate = beamI.instanceMatrix.needsUpdate = true;
    const ri = this.instances.rift, rr = this.instances.riftRing; let nr = 0;
    if (!inRift && !b) for (const r of s.rifts) { Q.setFromEuler(new THREE.Euler(0, t * 0.6 + nr, 0)); ri.setMatrixAt(nr, M.compose(V(r.x, r.y), Q, S.set(1 + 0.1 * Math.sin(t * 4 + nr), 1, 1))); rr.setMatrixAt(nr, M.compose(V(r.x, r.y, 0.06), Q.identity(), S.set(1, 1, 1))); nr++; }
    ri.count = rr.count = nr; ri.instanceMatrix.needsUpdate = rr.instanceMatrix.needsUpdate = true;
    const near = !inRift && s.rifts.length ? s.rifts.reduce((a2, r) => (len2(r.x - rx, r.y - ry) < len2(a2.x - rx, a2.y - ry) ? r : a2)) : null;
    this.arrow.visible = !!near && len2(near.x - rx, near.y - ry) > 10 * 10;
    if (near) { this.arrow.position.copy(V(rx + (near.x - rx) / Math.sqrt(len2(near.x - rx, near.y - ry)) * 2.2, ry + (near.y - ry) / Math.sqrt(len2(near.x - rx, near.y - ry)) * 2.2, 0.08)); this.arrow.rotation.y = Math.atan2(-(near.x - rx), near.y - ry); }   // 화살 앞 = -Z(전에는 남북이 거꾸로였음)
    // 짧은 그림(스킬 원·봉인·이어짐 줄)
    this.drawFlashes(dt, s);
    this.renderer.render(this.scene, this.cam);
    this.drawOverlay(s, ctx, bars, hover, rx, ry, inRift);
    this.drawMinimap(s, ctx, rx, ry, inRift, mobs);
    // Tab 큰 지도(장르 관례: 게임 위에 반투명으로 겹쳐 보며 걷는다)
    if (this.bigMap) {
      const W = Math.min(innerWidth, innerHeight) * 0.8, ox = (innerWidth - W) / 2, oy = (innerHeight - W) / 2 - 20;
      this.mapInto(this.og, ox, oy, W, W, inRift ? ctx.C['rft.arena_r'] * 2.4 : 420, s, ctx, rx, ry, inRift, mobs, 0.55);
    }
  }
  // 2D 판: 몹 체력 막대(다쳤거나 겨눴거나 엘리트·보스), 성질 칸(알아낸 것만 이름, 아니면 「?」), 균열 이름
  drawOverlay(s, ctx, bars, hover, rx, ry, inRift) {
    const g = this.og;
    g.font = '600 12px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (const [m, x, y] of bars) {
      if (m.boss) continue;                                  // 보스는 위 가운데 큰 막대
      const show = m.hp < m.max || m === hover || m.elite || m.weak || this.altShow;   // Alt 를 누르는 동안은 모든 몹(장르 관례)
      if (!show) continue;
      const [sx, sy, ok] = this.toScreen(x, y, (m.elite ? 3.2 : 1.9)); if (!ok) continue;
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
      const R = s.runner, [sx, sy, ok] = this.toScreen(rx, ry, 2.15);
      if (ok && R) { const w = 46, mh = maxHp(s, ctx), mm = ctx.C['cbt.mana_max'];
        g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 8);
        g.fillStyle = '#d81e46'; g.fillRect(sx - w / 2, sy, w * Math.max(0, Math.min(1, R.hp / mh)), 3.5);
        g.fillStyle = '#3c7bff'; g.fillRect(sx - w / 2, sy + 3.5, w * Math.max(0, Math.min(1, (R.mp ?? mm) / mm)), 2.5); }
    }
    if (hover && !hover.boss) {                              // 겨눈 몹 발밑 고리
      const [sx, sy, ok] = this.toScreen(hover.x, hover.y, 0); if (ok) { g.strokeStyle = 'rgba(255,90,120,.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(sx, sy, 18 * hover.r + 8, 9 * hover.r + 4, 0, 0, Math.PI * 2); g.stroke(); }
    }
    // 바닥 보상 이름표: 그 자리에 남는다. 자동으로 먹지 않고 눌러야 받는다 — 무엇인지 보고 고르게 이름·등급을 늘 보여 주고,
    // 지금 낀 것보다 나은 장비는 ▲, 못한 것은 ▼ 와 함께 흐리게(사용자 2026-12-19 "등급·이름·내가 필요한 걸 줍기 전에 인지하게")
    const dt = this.dt || 0, pickR = ctx.C['fld.pick_r']; this.labelRects = [];
    for (const d of (s.ground || []).filter((d) => (d.where || 'field') === s.mode)) {
      const dist = Math.hypot(d.x - rx, d.y - ry); if (dist > 45 || (this.room && Math.hypot(d.x - this.room.x, d.y - this.room.y) > this.room.r)) continue;
      const [sx, sy, ok] = this.toScreen(d.x, d.y, 0.2); if (!ok) continue;
      const reach = dist <= pickR, hov = this.hoverG === d.id, pulse = 0.6 + 0.4 * Math.sin(performance.now() / 250 + d.x), c = groundColor(d);
      const big = d.kind === 'item', dl = big ? gearDelta(s, ctx, d.item) : null, want = dl === null ? 1 : dl > 0.05 ? 2 : dl < -0.05 ? 0 : 1;
      const text = (big ? `${GRADE_KO[d.item.grade] || ''} ` : '') + groundText(d) + (want === 2 ? ' ▲' : want === 0 ? ' ▼' : '');
      if (big && d.item.grade >= 1) {                         // 좋은 장비: 땅에서 솟는 빛기둥(장르 관례 — 멀리서도 보이게)
        const gr = g.createLinearGradient(0, sy - 120, 0, sy); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, c);
        g.globalAlpha = 0.35 + 0.25 * pulse; g.fillStyle = gr; g.fillRect(sx - 3, sy - 120, 6, 120); g.globalAlpha = 1;
      }
      g.font = `700 ${big ? 16 : 14}px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      const w = g.measureText(text).width + 18, h = big ? 25 : 22;
      g.globalAlpha = hov ? 1 : (reach ? 0.95 : 0.7) * (want === 0 ? 0.5 : 1);
      g.fillStyle = hov ? 'rgba(40,36,70,.95)' : 'rgba(0,0,0,.82)'; g.fillRect(sx - w / 2, sy - h - 6, w, h);
      g.strokeStyle = want === 2 ? '#6bff9a' : c; g.lineWidth = (big ? 2 : 1) + (hov ? 2 : pulse * (reach ? 1 : 0.4)); g.strokeRect(sx - w / 2 + .5, sy - h - 5.5, w - 1, h - 1);
      g.fillStyle = c; g.fillText(text, sx, sy - (big ? 12 : 11));
      g.strokeStyle = c; g.globalAlpha = (reach ? 0.8 : 0.3) * pulse; g.beginPath(); g.ellipse(sx, sy, 16, 8, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      this.labelRects.push({ id: d.id, x0: sx - w / 2 - 3, x1: sx + w / 2 + 3, y0: sy - h - 9, y1: sy + 8 });
    }
    this.loot = this.loot.filter((l) => {
      l.t += dt; const d = Math.hypot(l.x - rx, l.y - ry);
      if (l.t > 0.6 && d < 1.3) l.pull += dt * 3; else if (l.pull > 0) l.pull += dt * 3; if (l.pull > 0) { l.x += (rx - l.x) * Math.min(1, l.pull); l.y += (ry - l.y) * Math.min(1, l.pull); }
      if (l.pull >= 1 || d > 80 || l.t > 90) return false;
      const [sx, sy, ok] = this.toScreen(l.x, l.y, 0.2); if (!ok) return true;
      g.font = `700 ${l.big ? 16 : 14}px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      const w = g.measureText(l.text).width + 18, h = l.big ? 25 : 22, al = 1 - Math.min(1, l.pull);
      g.globalAlpha = al; g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(sx - w / 2, sy - h, w, h);
      g.strokeStyle = l.c; g.lineWidth = l.big ? 2 : 1; g.strokeRect(sx - w / 2 + .5, sy - h + .5, w - 1, h - 1);
      g.fillStyle = l.c; g.fillText(l.text, sx, sy - (l.big ? 6 : 5)); g.globalAlpha = 1;
      return true;
    });
    if (!inRift && this.npcs) for (const n of this.npcs) {   // 동네 사람 이름(머리 위, 장르 관례)
      if (this.room && Math.hypot(n.x - this.room.x, n.y - this.room.y) > this.room.r) continue;
      if (len2(n.x - rx, n.y - ry) > 40 * 40) continue;
      const [sx, sy, ok] = this.toScreen(n.x, n.y, 2.2); if (!ok) continue;
      g.font = '700 13px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      const txt = n.name, w = g.measureText(txt).width + 14;
      g.fillStyle = 'rgba(6,3,16,.8)'; g.fillRect(sx - w / 2, sy - 19, w, 20);
      g.fillStyle = '#ffffff'; g.fillText(txt, sx, sy - 3);
      g.font = '600 11px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; g.fillStyle = '#9a94c8'; g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 3; g.strokeText(n.role, sx, sy - 21); g.fillText(n.role, sx, sy - 21);
    }
    if (!inRift && !this.room) for (const r of s.rifts) {                  // 균열 이름(땅 위 글자, 장르 관례)
      if (len2(r.x - rx, r.y - ry) > 45 * 45) continue;
      const [sx, sy, ok] = this.toScreen(r.x, r.y, 9.6); if (!ok) continue;
      const txt = `균열 — ${r.type}`; g.font = '700 13px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      const w = g.measureText(txt).width + 16;
      g.fillStyle = 'rgba(6,3,16,.85)'; g.fillRect(sx - w / 2, sy - 20, w, 22); g.strokeStyle = '#ff2bd6'; g.lineWidth = 1; g.strokeRect(sx - w / 2 + .5, sy - 19.5, w - 1, 21);
      g.fillStyle = '#ffc8f2'; g.fillText(txt, sx, sy - 3);
    }
  }
  // 미니맵 바탕: 땅 격자를 한 번 그려 둔다(벽 = 밝게, 건물 안 = 어둡게)
  buildMinimap(ctx) {
    const c = ctx.city, cv = document.createElement('canvas'); cv.width = c.n; cv.height = c.n;
    const g = cv.getContext('2d'), img = g.createImageData(c.n, c.n);
    for (let y = 0; y < c.n; y++) for (let x = 0; x < c.n; x++) {
      const v = c.g[y * c.n + x], i = ((c.n - 1 - y) * c.n + x) * 4;
      const col = v === 1 ? [120, 96, 210, 255] : v >= 2 ? [34, 24, 70, 255] : [0, 0, 0, 0];
      img.data.set(col, i);
    }
    g.putImageData(img, 0, 0); this.mapImg = cv;
    // 걸어 본 곳만 지도에 드러난다(장르 관례: 안개 걷기). 화면 전용, 새로 열면 다시 가려짐
    this.seen = document.createElement('canvas'); this.seen.width = cv.width; this.seen.height = cv.height;
    const sg = this.seen.getContext('2d'); sg.fillStyle = 'rgba(20,14,44,1)'; sg.fillRect(0, 0, cv.width, cv.height);
  }
  drawMinimap(s, ctx, rx, ry, inRift, mobs) {
    this.mg.clearRect(0, 0, this.mm.width, this.mm.height);
    this.mapInto(this.mg, 0, 0, this.mm.width, this.mm.height, inRift ? ctx.C['rft.arena_r'] * 2.4 : 110, s, ctx, rx, ry, inRift, mobs, 1);
  }
  // 지도 그리기: 미니맵(오른쪽 위)과 Tab 큰 지도가 같이 쓴다. span = 보이는 범위(m)
  mapInto(g, ox, oy, W, H, span, s, ctx, rx, ry, inRift, mobs, alpha) {
    const c = ctx.city, k = W / span;
    g.save(); g.beginPath(); g.rect(ox, oy, W, H); g.clip(); g.translate(ox, oy); g.globalAlpha = alpha;
    const P = (x, y) => [W / 2 + (x - rx) * k, H / 2 - (y - ry) * k];
    if (!inRift) {
      g.imageSmoothingEnabled = false;
      { const sg = this.seen.getContext('2d'), px = rx + c.half, py = c.n - (ry + c.half), RR = 34;
        if (alpha === 1) { sg.save(); sg.beginPath(); sg.arc(px, py, RR, 0, 7); sg.clip(); sg.drawImage(this.mapImg, px - RR, py - RR, RR * 2, RR * 2, px - RR, py - RR, RR * 2, RR * 2); sg.restore(); } }
      g.drawImage(this.seen, rx + c.half - span / 2, c.n - (ry + c.half) - span / 2, span, span, 0, 0, W, H);
      for (const r of s.rifts) { let [x, y] = P(r.x, r.y), cx = Math.max(6, Math.min(W - 6, x)), cy = Math.max(6, Math.min(H - 6, y));
        if (alpha === 1) { const dx = x - W / 2, dy = y - H / 2, q = Math.min(1, (W / 2 - 8) / (Math.hypot(dx, dy) || 1)); cx = W / 2 + dx * q; cy = H / 2 + dy * q; }   // 둥근 미니맵: 먼 균열은 테두리 안쪽에 점으로
        g.fillStyle = '#ff2bd6'; g.beginPath(); g.arc(cx, cy, x === cx && y === cy ? 5 : 3.5, 0, 7); g.fill(); }
      for (const bd of c.buildings) {
        if (len2(bd.c[0] - rx, bd.c[1] - ry) > span * span) continue;
        const got = s.surveyed[bd.id] || 0, n = ctx.C['fld.boxes'];
        if (got !== (1 << n) - 1) { const [x, y] = P(bd.c[0], bd.c[1]); g.fillStyle = 'rgba(255,192,74,.8)'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
      }
    } else {
      const A = ctx.C['rft.arena_r'], [cx, cy] = P(0, 0);
      g.strokeStyle = '#6a56b8'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, A * k, 0, 7); g.stroke();
      g.fillStyle = '#2a2058'; for (const [px, py, pr] of ARENA_SHAPES[s.run.shape]) { const [x, y] = P(px * A, py * A); g.beginPath(); g.arc(x, y, pr * A * k, 0, 7); g.fill(); }
    }
    for (const m of mobs) { if (m.sealed) continue; const [x, y] = P(m.x, m.y); if (x < 0 || y < 0 || x > W || y > H) continue; g.fillStyle = m.weak ? '#ffd21f' : m.boss ? '#ff9a3c' : m.elite ? '#ffe66b' : '#ff3a5a'; g.fillRect(x - (m.boss ? 3 : 1.5), y - (m.boss ? 3 : 1.5), m.boss ? 6 : 3, m.boss ? 6 : 3); }
    for (const d of (s.ground || []).filter((d) => (d.where || 'field') === s.mode)) { const [x, y] = P(d.x, d.y), r = d.kind === 'item' ? 3 : 2; g.fillStyle = groundColor(d); g.fillRect(x - r, y - r, r * 2, r * 2); }   // 바닥 보상(줍기 전) 점
    { const R = s.runner, fx = R.fx || 0, fy = R.fy || 1, a = Math.atan2(-fy, fx);   // 러너: 보는 쪽을 가리키는 화살표(장르 관례 — 지도에서 방향을 안다)
      g.save(); g.translate(W / 2, H / 2); g.rotate(a); g.fillStyle = '#19f0ff'; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(7, 0); g.lineTo(-4.5, 4.5); g.lineTo(-2, 0); g.lineTo(-4.5, -4.5); g.closePath(); g.stroke(); g.fill(); g.restore(); }
    if (alpha < 1 && !inRift) { g.globalAlpha = 1; g.font = '700 12px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      for (const r of s.rifts) { const [x, y] = P(r.x, r.y); if (x < 0 || y < 0 || x > W || y > H) continue; g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 3; g.strokeText(r.type, x, y - 7); g.fillStyle = '#ff8ef0'; g.fillText(r.type, x, y - 7); }
      if (this.npcs) for (const n of this.npcs) { const [x, y] = P(n.x, n.y); g.fillStyle = '#7dffb0'; g.fillRect(x - 3, y - 3, 6, 6); } }
    g.restore();
  }
  // 마우스 화면 자리 → 땅 위 게임 좌표(조준·겨눈 몹)
  screenToGround(px, py) {
    const v = new THREE.Vector2(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    const hit = new THREE.Vector3(); if (!this.ray.ray.intersectPlane(this.plane, hit)) return null;
    return [hit.x, -hit.z];
  }
  mobObj(m) {
    let o = this.mobObjs.get(m.id);
    if (o) return o;
    const root = SkeletonUtils.clone(this.robot.scene), k = m.boss ? '보스' : m.elite ? '엘리트' : m.type;
    root.scale.setScalar(MOB_H[k] / this.robotH);
    const mains = [], all = [];   // 한 조각에 재질이 여럿이라 Main 재질을 모두 모아 칠한다(하나만 칠하면 나머지가 원래 주황으로 남음)
    root.traverse((c) => { if (!c.isMesh) return; c.frustumCulled = false; c.material = c.material.clone(); all.push(c.material); if (c.material.name === 'Main') mains.push(c.material); });
    const main = { color: new THREE.Color(), emissive: new THREE.Color(), emissiveIntensity: 1 };
    const mixer = new THREE.AnimationMixer(root);
    o = { root, mixer, main, mains, all, act: null, name: '' };
    this.scene.add(root); this.mobObjs.set(m.id, o);
    return o;
  }
  mobPlay(o, name) {
    if (o.name === name) return;
    const clip = this.robotClips[name]; if (!clip) return;
    const a = o.mixer.clipAction(clip);
    if (name === 'Death' || name === 'Jump' || name === 'Punch') { a.setLoop(name === 'Death' ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true; }
    a.reset().play(); if (o.act) o.act.crossFadeTo(a, 0.15, false);
    o.act = a; o.name = name;
  }
  // 동네 사람: 시작 자리 둘레(필드에서만)
  drawNpcs(ctx, dt, inRift) {
    if (!this.npcs) {
      this.npcs = npcSpots(ctx).map((n) => {
        const root = SkeletonUtils.clone(this.runnerSrc.scene), tint = new THREE.Color(NPC_TINT[n.role] ?? 0xffffff);
        root.traverse((c) => { if (!c.isMesh) return; c.frustumCulled = false; c.material = c.material.clone(); if (c.material.name !== 'skin') c.material.color.lerp(tint, 0.6); else c.material.color.multiplyScalar(0.55); });
        root.position.copy(V(n.x, n.y)); root.rotation.y = 0;   // 남쪽(카메라 쪽)을 본다
        const mixer = new THREE.AnimationMixer(root), idle = this.runnerSrc.animations.find((a) => /idle/i.test(a.name));
        if (idle) mixer.clipAction(idle).play();
        mixer.update(Math.random() * 2);
        this.scene.add(root);
        return { ...n, root, mixer };
      });
    }
    for (const n of this.npcs) { n.root.visible = !inRift && (!this.room || Math.hypot(n.x - this.room.x, n.y - this.room.y) <= this.room.r); if (!inRift) n.mixer.update(dt); }
  }
  // 이번 틱의 fx 를 짧은 그림으로
  pushFx(fx) {
    for (const f of fx) {
      if (f.k === 'skill') { this.atkT = 0.16; this.fireAnim(ANIM_OF_SKILL[f.id] || ANIM_OF_SHAPE[(f.shape || '').replace(' ', '')] || 'shot'); }
      else if (f.k === 'roll') this.fireAnim('roll', { speed: (this.ra.clips.roll?.duration || 0.62) / (this.rollS || 0.5) });
      else if (f.k === 'flask') this.fireAnim('drink');
      else if (f.k === 'hurt' && this.ra.t - (this.hurtAt ?? -9) > 0.6) { this.hurtAt = this.ra.t; this.fireAnim('hurt'); }
      if (f.k === 'skill' && f.r && f.tx === undefined) {          // 둘레 스킬: 퍼지는 고리 + 잠깐 채운 판
        const c = SKILL_COLOR[f.id] ?? SHAPE_COLOR[f.shape] ?? 0x19f0ff;
        if (f.ult) { this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.r * 1.25, t: 0.5, T: 0.5, c: 0xffe66b, grow: true }); this.shake = Math.min(1, (this.shake || 0) + 0.3); }   // 궁극: 금빛 고리 + 흔들림
        this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.r, t: 0.3, T: 0.3, c, grow: true });
        this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: f.r, t: 0.18, T: 0.18, c });
      } else if (f.k === 'skill' && (f.id === '파동' || f.shape === '관통')) this.flashes.push({ kind: 'beam', x0: f.x, y0: f.y, x1: f.tx, y1: f.ty, w: Math.max(0.6, (f.r || 1) * 1.2), t: 0.28, T: 0.28, c: f.ult ? 0xffe66b : 0x9a5bff });
      else if (f.k === 'skill') this.flashes.push({ kind: 'bolt', x0: f.x, y0: f.y, x1: f.tx, y1: f.ty, t: 0.14, T: 0.14, c: 0x5ff6ff });   // 기본 공격: 날아가는 빛 탄
      else if (f.k === 'hit') { this.hitT.set(f.id, 0.12); this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: f.react ? 1.4 : 0.8, t: 0.16, T: 0.16, c: f.react ? 0xffffff : (ATTR_COLOR[f.attr] ?? 0xffe08a), shrink: true }); }
      else if (f.k === 'seed') { this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: 1.6, t: 0.3, T: 0.3, c: 0x9dff5f, grow: true }); this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: 1.1, t: 0.22, T: 0.22, c: 0xd8ffb0, shrink: true }); }   // 씨앗이 터짐
      else if (f.k === 'chain') this.flashes.push({ kind: 'line', x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, t: 0.2, c: ATTR_COLOR[f.attr || '전기'] });
      else if (f.k === 'weak') { this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: 2.2, t: 0.35, T: 0.35, c: 0xffd21f, grow: true }); this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: 1.6, t: 0.25, T: 0.25, c: 0xffffff, shrink: true }); this.shake = Math.min(1, (this.shake || 0) + 0.15); }   // 약화: 노란 고리 + 하얀 번쩍(쓰러지는 손맛)
      else if (f.k === 'seal') { this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: f.boss ? 4 : 1.8, t: 0.3, T: 0.3, c: 0xff2bd6, shrink: true }); this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.boss ? 5 : f.elite ? 3 : 1.4, t: 0.45, c: 0xff2bd6, grow: true }); }   // 봉인 = 강제 재부팅 고리(CBT-03) + 안쪽 빛 덩이
      else if (f.k === 'boom') { this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.r || 2, t: 0.2, c: TELE_COLOR }); this.shake = Math.min(1, (this.shake || 0) + 0.5); }
      else if (f.k === 'fieldClear') this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: 2.5, t: 0.3, T: 0.3, c: 0xffe08a });   // 보상은 엔진이 바닥에 떨군다(s.ground) — 아래 이름표
      else if (f.k === 'clear') this.flashes.push({ kind: 'disc', x: f.x, y: f.y, r: 2.5, t: 0.3, T: 0.3, c: 0xffe08a });
      else if (f.k === 'itemDrop') this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: 1.6, t: 0.5, T: 0.5, c: [0xd8d8e8, 0x8f9bff, 0xffe66b][f.grade] ?? 0xffffff, grow: true });   // 장비가 떨어지는 순간 등급 색 고리
      else if (f.k === 'pickup') this.loot.push({ x: f.x, y: f.y, text: groundText(f), c: groundColor(f), big: 0, t: 1, pull: 0.001 });   // 주운 이름표가 러너에게 빨려 들어간다
      else if (f.k === 'hurt' && f.v > 8) this.shake = Math.min(1, (this.shake || 0) + 0.3);
      else if (f.k === 'box') this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: 1.5, t: 0.4, c: 0xffc04a, grow: true });
    }
  }
  drawFlashes(dt, s) {
    const im = this.flashMesh, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
    const pos = this.lines.geometry.attributes.position.array, col = this.lines.geometry.attributes.color.array;
    let ni = 0, nl = 0, nd = 0, nb = 0;
    this.flashes = this.flashes.filter((f) => (f.t -= dt) > 0);
    for (const f of this.flashes) {
      if (f.kind === 'ring' && ni < 80) { const r = f.grow ? (f.T ? f.r * (0.5 + 0.6 * (1 - f.t / f.T)) : f.r * (1.4 - f.t)) : f.r; im.setMatrixAt(ni, M.compose(V(f.x, f.y, 0.12), Q, S.set(r, 1, r))); im.setColorAt(ni++, C.setHex(f.c)); }
      if (f.kind === 'disc' && nd < 120) { const k = f.t / f.T, r = f.shrink ? f.r * (0.6 + 0.6 * (1 - k)) : f.r; this.discMesh.setMatrixAt(nd, M.compose(V(f.x, f.y, 0.15), Q.identity(), S.set(r, 1, r))); this.discMesh.setColorAt(nd++, C.setHex(f.c).multiplyScalar(0.55 * k)); }
      if ((f.kind === 'bolt' || f.kind === 'beam') && nb < 120) {
        const dx = f.x1 - f.x0, dy = f.y1 - f.y0, L = Math.hypot(dx, dy) || 1, k = 1 - f.t / f.T;
        Q.setFromEuler(new THREE.Euler(0, Math.atan2(dx, -dy), 0));
        if (f.kind === 'bolt') { const head = Math.min(L, L * k * 1.15), seg = Math.min(1.6, head); const cx = f.x0 + dx / L * (head - seg / 2), cy = f.y0 + dy / L * (head - seg / 2);
          this.boltMesh.setMatrixAt(nb, M.compose(V(cx, cy, 1.1), Q, S.set(0.22, 0.22, seg))); this.boltMesh.setColorAt(nb++, C.setHex(f.c)); }
        else { this.boltMesh.setMatrixAt(nb, M.compose(V((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, 0.9), Q, S.set(f.w, 0.5, L))); this.boltMesh.setColorAt(nb++, C.setHex(f.c).multiplyScalar(f.t / f.T)); }
        Q.identity();
      }
      if (f.kind === 'line' && nl < 600) {
        const a = V(f.x0, f.y0, 1.1), b = V(f.x1, f.y1, 1.1); C.setHex(f.c);
        pos.set([a.x, a.y, a.z, b.x, b.y, b.z], nl * 6); col.set([C.r, C.g, C.b, C.r, C.g, C.b], nl * 6); nl++;
      }
    }
    // 연결됨 몹끼리 이어진 선(KNW-07 생김새)
    const mobs = s.mode === 'rift' ? s.cb.mobs : [];
    const linked = mobs.filter((m) => m.trait === '연결됨' && !m.weak);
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
  toScreen(x, y, h = 1.5) {
    const p = V(x, y, h).project(this.cam);
    return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight, p.z < 1];
  }
}
const len2 = (x, y) => x * x + y * y;
const sec0 = (ctx, k) => Math.max(1, Math.round(ctx.C[k] / ctx.dt));
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
