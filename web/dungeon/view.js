// 던전 게임 화면 — 규칙부 state 를 three.js 로 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 플레이어가 도시 구역(city_zone.glb)을 위에서 비스듬히 내려다보며 러너를 움직이고, 몹·탄·바닥 예고를 읽는다.
//   몹·탄·예고는 종류별 인스턴싱으로 한 번에 그린다(DGE-09). 휴대폰 세로 화면 기준 시점.
// 화면 숫자(색·카메라 거리·크기)는 보기 위한 값이라 계수 표가 아니라 여기 둔다. 게임 수치는 state·ctx.C 에서만 읽는다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARENA_SHAPES } from './engine/data.js';
import { boxesOf } from './engine/game.js';
import { loadLook, patchLook, lampCones, nightEnv } from './city_look.js';   // 구운 거리 빛·빛줄기(scripts/dungeon_art/preview 와 같이 씀)

// 게임 좌표(x 동, y 북) → three(x, 높이, -y)
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const ATTR_COLOR = { 전기: 0x5fd8ff, 물: 0x3c7bff, 열: 0xff6a2a, 바이러스: 0x6bff6b, null: 0xe6e4ff };
const TRAIT_COLOR = { '쇠 몸': 0x9aa7c7, '드러난 회로': 0x19f0ff, '냉각 약함': 0xff7a3a, '연결됨': 0x7dff6a, null: 0xd06bff };
const TELE_COLOR = 0xffd21f;          // 바닥 예고: 짙은 남보라 바닥과 확실히 대비되는 노랑(CBT-05)
const CAM = { h: 17, back: 11, ahead: 5, fov: 52 };       // 필드: 러너 뒤(남쪽) 위에서 내려다봄. 세로 화면에서 앞쪽이 더 보이게
const CAM_RIFT = { h: 27, back: 15, ahead: 9, fov: 52 };  // 균열 안: 싸움 공간(반지름 26 m)이 더 넓게 보이게

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a1416);
    this.scene.fog = new THREE.FogExp2(0x16282b, 0.006)      // 도시 렌더의 밤 안개(build_city.py NIGHT_FOG)와 같은 청록 남색 계열;
    this.cam = new THREE.PerspectiveCamera(CAM.fov, 1, 0.3, 1500);
    this.scene.add(new THREE.HemisphereLight(0xa8d0d0, 0x2e2a26, 1.15));
    this.scene.environment = nightEnv(r); this.scene.environmentIntensity = 0.55;
    this.runLight = new THREE.PointLight(0xbfe8ff, 18, 8, 2); this.scene.add(this.runLight);   // 러너 둘레를 밝혀 어두운 옷도 보이게
    const sun = new THREE.DirectionalLight(0xffe2c0, 0.45); sun.position.set(-40, 80, 30); this.scene.add(sun);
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
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  async load(base, onProgress) {
    const loader = new GLTFLoader();
    const get = (u) => new Promise((res, rej) => loader.load(base + u, res, (e) => onProgress?.(u, e.loaded, e.total), rej));
    const [city, runner, look] = await Promise.all([get('assets/city_zone.glb'), get('assets/runner.glb'), loadLook(base + 'assets/', this.renderer)]);
    look.u.uLk.value = 1.15;
    city.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name.startsWith('far_')) o.visible = true;
      const m = o.material; if (!m) return;
      const n = m.name || '';
      if (m.emissive && (m.emissiveMap || m.emissive.getHex() !== 0)) m.emissiveIntensity = n.startsWith('fac_') ? 1.1 : n === 'signs' || n === 'shop' || n === 'led' ? 1.2 : 1.8;
      this.patchCut(m); patchLook(m, look);
    });
    this.cityG.add(city.scene, lampCones(look, { strength: 0.05 }));
    // 러너: 칸 이름(slot_<칸>_<변형>, scripts/dungeon_art/README.md). 지금 모델에 없는 칸은 건너뛴다
    this.runner = runner.scene; this.slots = {}; this.gems = new Set();
    this.runner.traverse((o) => {
      const m = /^slot_(.+)_([^_]+)$/.exec(o.name || '');
      if (m) ((this.slots[m[1]] ||= {})[m[2]] ||= []).push(o);
      if (o.isMesh) { o.frustumCulled = false; if (o.material?.name === 'chip_gem') this.gems.add(o.material); }
    });
    this.mixer = new THREE.AnimationMixer(this.runner);
    this.clips = {}; runner.animations.forEach((a) => (this.clips[a.name.replace(/\..*$/, '').toLowerCase()] = a));
    this.anim = null; this.play('idle');
    this.scene.add(this.runner);
    this.buildInstanced();
  }
  patchCut(m) {
    const u = this.cut;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRun: u.runner, uCam: u.cam, uRoom: u.room });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
#ifdef USE_INSTANCING
  vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec3 uRun; uniform vec3 uCam; uniform vec4 uRoom;')
        .replace('void main() {', `void main() {
  if (vWp.y > uRoom.w && distance(vWp.xz, uRoom.xy) < uRoom.z) discard;
  vec2 a = uRun.xz, b = uCam.xz, p = vWp.xz, ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  if (vWp.y > 2.6 && t > 0.02 && distance(p, a + ab * t) < 7.0) discard;`);
    };
    m.needsUpdate = true;
  }
  play(name) {
    const clip = this.clips[name] || Object.values(this.clips)[0]; if (!clip || this.animName === name) return;
    const next = this.mixer.clipAction(clip);
    if (this.anim) { next.reset().play(); this.anim.crossFadeTo(next, 0.2, false); } else next.play();
    this.anim = next; this.animName = name;
  }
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
    mk('shot', new THREE.SphereGeometry(1, 10, 8), glow(0xffffff), 300);
    mk('teleC', new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TELE_COLOR, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }), 40);
    mk('teleF', new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TELE_COLOR, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }), 40);
    mk('teleL', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: TELE_COLOR, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), 40);
    mk('area', new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }), 40);
    mk('box', new THREE.BoxGeometry(0.8, 0.6, 0.6), glow(0xffc04a), 64);
    mk('door', new THREE.PlaneGeometry(3, 2.6).translate(0, 1.3, 0), new THREE.MeshBasicMaterial({ color: 0x19f0ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), 128);
    // 머리 위 성질 칸(KNW-07): 「?」 또는 성질 이름 그림
    for (const t of ['?', '쇠 몸', '드러난 회로', '냉각 약함', '연결됨', '약화']) {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d');
      g.fillStyle = 'rgba(10,6,30,.75)'; g.beginPath(); g.roundRect(4, 8, 120, 48, 12); g.fill();
      g.strokeStyle = t === '약화' ? '#ffd21f' : '#' + (TRAIT_COLOR[t] ?? 0xffffff).toString(16).padStart(6, '0'); g.lineWidth = 4; g.stroke();
      g.fillStyle = '#fff'; g.font = `bold ${t.length > 3 ? 22 : 34}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 33);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      mk('lab:' + t, new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }), 300).renderOrder = 10;
    }
    // 균열 입구: 세로로 찢긴 빛 + 바닥 고리
    this.riftMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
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
    this.flashMesh = this.instances.flash = (() => { const im = new THREE.InstancedMesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), 80); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; })();
  }
  buildArena(shape, R, attr) {
    this.arenaG.clear();
    const col = ATTR_COLOR[attr] ?? 0xd06bff;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x120c2e, roughness: 0.5, metalness: 0.3 }));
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
  render(s, prev, ctx, a, dt) {
    if (!this.runner || !s || !s.runner) { this.renderer.render(this.scene, this.cam); return; }
    const inRift = s.mode === 'rift';
    if (inRift && this.arenaKey !== s.run.rift + s.run.shape) { this.buildArena(s.run.shape, ctx.C['rft.arena_r'], s.run.attr); this.arenaKey = s.run.rift + s.run.shape; }
    this.cityG.visible = !inRift; this.arenaG.visible = inRift;
    this.scene.fog.density = inRift ? 0.012 : 0.006;
    const lerp = (o, key) => { const p = prev && prev.get(key); return p && !inRift === !p.rift ? [p.x + (o.x - p.x) * a, p.y + (o.y - p.y) * a] : [o.x, o.y]; };
    const R = s.runner, [rx, ry] = lerp(R, 'runner');
    // 러너
    this.runner.position.copy(V(rx, ry));
    const face = Math.atan2(R.fx, R.fy);
    this.runner.rotation.y = this.runner.rotation.y + angDiff(this.runner.rotation.y, face) * Math.min(1, dt * 12);
    this.play(R.moving > ctx.C['fld.walk_speed'] * 0.65 ? 'run' : R.moving > 0.3 ? 'walk' : 'idle');
    this.mixer.update(dt);
    this.foot.position.copy(V(rx, ry, 0.05)); this.runLight.position.copy(V(rx, ry, 2.6));
    this.foot.material.color.setHex(R.st.wet > 0 ? 0x3c7bff : R.st.heat > 0 ? 0xff6a2a : R.st.inf > 0 ? 0x6bff6b : 0x19f0ff);
    this.applyGear(s);
    // 카메라: 러너를 따라 남쪽 위에서
    const cm = inRift ? CAM_RIFT : CAM;
    const camT = V(rx, ry + cm.ahead, 0);
    const want = V(rx, ry - cm.back, cm.h);
    this.cam.position.lerp(want, Math.min(1, dt * 6)); if (this.cam.position.distanceTo(want) > 40) this.cam.position.copy(want);
    this.cam.lookAt(camT);
    this.cut.runner.value.copy(V(rx, ry, 0)); this.cut.cam.value.copy(this.cam.position);
    const b = R.inB >= 0 && !inRift ? ctx.city.buildings[R.inB] : null;
    if (b) { const w = (b.box[2] - b.box[0]) / 2, h = (b.box[3] - b.box[1]) / 2; this.cut.room.value.set(b.c[0], -b.c[1], Math.sqrt(w * w + h * h) + 2, 3.2); }
    else this.cut.room.value.set(0, 0, 0, 9999);
    // 몹
    const mobs = inRift ? s.cb.mobs : s.fieldMobs.filter((g) => !g.cleared && len2(g.home[0] - rx, g.home[1] - ry) < 140 * 140).flatMap((g) => g.mobs);
    const by = { 추격: [], 돌진: [], 원거리: [], 무리: [], 엘리트: [], 보스: [] };
    for (const m of mobs) if (!m.sealed) by[m.boss ? '보스' : m.elite ? '엘리트' : m.type].push(m);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    const t = performance.now() / 1000;
    const labs = { '?': [], '쇠 몸': [], '드러난 회로': [], '냉각 약함': [], '연결됨': [], 약화: [] };
    for (const [k, list] of Object.entries(by)) {
      const im = this.instances[k]; im.count = list.length;
      list.forEach((m, i) => {
        const [x, y] = lerp(m, m.id);
        const hop = m.weak ? 0 : Math.abs(Math.sin(t * 6 + i)) * 0.15;
        P.copy(V(x, y, (m.boss ? 2.4 : m.elite ? 1.6 : 0.8) + hop));
        Q.setFromEuler(new THREE.Euler(m.weak ? 0.6 : 0, Math.atan2(m.dx || (R.x - m.x), m.dy || (R.y - m.y)) + (k === '추격' || k === '무리' ? t * 2 : 0), 0));
        const sc = m.weak ? 0.75 + 0.1 * Math.sin(t * 20) : 1; S.set(sc, sc, sc);
        im.setMatrixAt(i, M.compose(P, Q, S));
        C.setHex(m.weak ? 0x555566 : TRAIT_COLOR[m.trait]);
        if (m.st.off > 0) C.setHex(0x222230); else if (m.st.stun > 0 || m.st.shock > 0) C.lerp(new THREE.Color(0xffffff), 0.6); else if (m.st.heat > 0) C.lerp(new THREE.Color(0xff3a00), Math.min(1, m.st.heat / ctx.C['cbt.heat_max']));
        im.setColorAt(i, C);
        // 머리 위 칸: 처음 만난 종류는 「?」, 알아내면 성질 이름(KNW-07). 약화되면 「약화」
        const lab = m.weak ? '약화' : s.traitSeen.includes(m.kind) ? m.trait || '?' : '?';
        if (len2(x - rx, y - ry) < 30 * 30) labs[lab].push([x, y, m.boss ? 5.6 : m.elite ? 3.8 : 2.1]);
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    Q.copy(this.cam.quaternion);
    for (const [k, list] of Object.entries(labs)) {
      const im = this.instances['lab:' + k]; im.count = Math.min(list.length, 300);
      for (let i = 0; i < im.count; i++) { const [x, y, h] = list[i]; im.setMatrixAt(i, M.compose(V(x, y, h), Q, S.set(1, 1, 1))); }
      im.instanceMatrix.needsUpdate = true;
    }
    // 탄
    { const im = this.instances.shot, L = s.cb.shots; im.count = Math.min(L.length, 300);
      for (let i = 0; i < im.count; i++) { const b = L[i]; im.setMatrixAt(i, M.compose(V(b.x, b.y, 1), Q.identity(), S.setScalar(b.r))); im.setColorAt(i, C.setHex(ATTR_COLOR[b.attr] ?? 0xff2bd6)); }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // 바닥 예고(CBT-05): 테두리 + 차오르는 안쪽
    { const c = this.instances.teleC, f = this.instances.teleF, l = this.instances.teleL; let nc = 0, nl = 0;
      const T0 = ctx.C['cbt.telegraph_s'] / ctx.dt;
      for (const e of s.cb.tele) {
        const fill = 1 - e.t / T0;
        if (e.kind === 'circle') { c.setMatrixAt(nc, M.compose(V(e.x, e.y, 0.06), Q.identity(), S.set(e.r, 1, e.r))); f.setMatrixAt(nc, M.compose(V(e.x, e.y, 0.05), Q.identity(), S.set(e.r * fill, 1, e.r * fill))); nc++; }
        else { Q.setFromEuler(new THREE.Euler(0, Math.atan2(e.dx, e.dy) + Math.PI, 0)); l.setMatrixAt(nl, M.compose(V(e.x, e.y, 0.05), Q, S.set(e.w, 1, e.l))); nl++; }
      }
      c.count = f.count = nc; l.count = nl; c.instanceMatrix.needsUpdate = f.instanceMatrix.needsUpdate = l.instanceMatrix.needsUpdate = true; }
    // 장판·김
    { const im = this.instances.area; im.count = Math.min(s.cb.areas.length, 40);
      s.cb.areas.slice(0, 40).forEach((e, i) => { im.setMatrixAt(i, M.compose(V(e.x, e.y, e.kind === 'steam' ? 0.8 : 0.04), Q.identity(), S.set(e.r, 1, e.r))); im.setColorAt(i, C.setHex(e.kind === 'steam' ? 0xffffff : ATTR_COLOR[e.attr] ?? 0x19f0ff)); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // 필드: 상자·문·균열 입구·탐지 화살표
    const boxI = this.instances.box, doorI = this.instances.door; let nb = 0, nd = 0;
    if (!inRift) {
      for (const bd of ctx.city.buildings) {
        if (len2(bd.c[0] - rx, bd.c[1] - ry) > 70 * 70) continue;
        for (const d of bd.doors) if (nd < 128) { Q.setFromEuler(new THREE.Euler(0, Math.atan2(d[2], d[3]) + Math.PI / 2, 0)); doorI.setMatrixAt(nd++, M.compose(V(d[0], d[1]), Q, S.set(1, 1, 1))); }
        const got = s.surveyed[bd.id] || 0;
        if (len2(bd.c[0] - rx, bd.c[1] - ry) > 45 * 45) continue;
        boxesOf(ctx, s.seed, bd.id).forEach(([x, y], i) => { if (!(got & (1 << i)) && nb < 64) boxI.setMatrixAt(nb++, M.compose(V(x, y, 0.3 + Math.abs(Math.sin(t * 3 + i)) * 0.15), Q.setFromEuler(new THREE.Euler(0, t + i, 0)), S.set(1, 1, 1))); });
      }
    }
    boxI.count = nb; doorI.count = nd; boxI.instanceMatrix.needsUpdate = doorI.instanceMatrix.needsUpdate = true;
    const ri = this.instances.rift, rr = this.instances.riftRing; let nr = 0;
    if (!inRift) for (const r of s.rifts) { Q.setFromEuler(new THREE.Euler(0, t * 0.6 + nr, 0)); ri.setMatrixAt(nr, M.compose(V(r.x, r.y), Q, S.set(1 + 0.1 * Math.sin(t * 4 + nr), 1, 1))); rr.setMatrixAt(nr, M.compose(V(r.x, r.y, 0.06), Q.identity(), S.set(1, 1, 1))); nr++; }
    ri.count = rr.count = nr; ri.instanceMatrix.needsUpdate = rr.instanceMatrix.needsUpdate = true;
    const near = !inRift && s.rifts.length ? s.rifts.reduce((a2, r) => (len2(r.x - rx, r.y - ry) < len2(a2.x - rx, a2.y - ry) ? r : a2)) : null;
    this.arrow.visible = !!near && len2(near.x - rx, near.y - ry) > 10 * 10;
    if (near) { this.arrow.position.copy(V(rx + (near.x - rx) / Math.sqrt(len2(near.x - rx, near.y - ry)) * 2.2, ry + (near.y - ry) / Math.sqrt(len2(near.x - rx, near.y - ry)) * 2.2, 0.08)); this.arrow.rotation.y = Math.atan2(near.x - rx, near.y - ry) + Math.PI; }
    // 짧은 그림(스킬 원·봉인·이어짐 줄)
    this.drawFlashes(dt, s);
    this.renderer.render(this.scene, this.cam);
  }
  // 이번 틱의 fx 를 짧은 그림으로
  pushFx(fx) {
    for (const f of fx) {
      if (f.k === 'skill' && f.r && f.tx === undefined) this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.r, t: 0.25, c: 0x19f0ff });
      else if (f.k === 'skill') this.flashes.push({ kind: 'line', x0: f.x, y0: f.y, x1: f.tx, y1: f.ty, t: f.id === '파동' ? 0.25 : 0.1, c: f.id === '파동' ? 0x9a5bff : 0x19f0ff });
      else if (f.k === 'chain') this.flashes.push({ kind: 'line', x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, t: 0.2, c: ATTR_COLOR[f.attr || '전기'] });
      else if (f.k === 'seal') this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.boss ? 5 : f.elite ? 3 : 1.4, t: 0.45, c: 0xff2bd6, grow: true });   // 봉인 = 강제 재부팅 고리(CBT-03)
      else if (f.k === 'boom') this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: f.r || 2, t: 0.2, c: TELE_COLOR });
      else if (f.k === 'box') this.flashes.push({ kind: 'ring', x: f.x, y: f.y, r: 1.5, t: 0.4, c: 0xffc04a, grow: true });
    }
  }
  drawFlashes(dt, s) {
    const im = this.flashMesh, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
    const pos = this.lines.geometry.attributes.position.array, col = this.lines.geometry.attributes.color.array;
    let ni = 0, nl = 0;
    this.flashes = this.flashes.filter((f) => (f.t -= dt) > 0);
    for (const f of this.flashes) {
      if (f.kind === 'ring' && ni < 80) { const r = f.grow ? f.r * (1.4 - f.t) : f.r; im.setMatrixAt(ni, M.compose(V(f.x, f.y, 0.12), Q, S.set(r, 1, r))); im.setColorAt(ni++, C.setHex(f.c)); }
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
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
