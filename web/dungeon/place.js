// 싸움터 건물의 그림 — 길가의 불 켜진 문(CTY-08)과 90초 폭주 방(RSH-02). 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 문은 그 건물 외벽에 붙은 진짜 입구처럼 보여야 하고(사용자 2026-12-19 "입구가 외벽이랑 언매칭"), 안은 바깥과 끊긴 그 건물만의 방이어야 한다.
//   그래서 새 재질을 만들지 않고 도시 그림(네온시티)의 벽·바닥·소품을 그대로 빌려 짓는다. 벽·기둥 자리는 규칙부 RUSH_ROOM 과 같다(보이는 벽 = 부딪히는 벽).
// 바뀌는 정보: 켜진 문 목록, 남은 시간 글자판, 문 불빛, 보상 상자, 위험한 바닥 너비 — 모두 state 를 읽기만 한다.
import { SIDE } from './rim.js';
import * as THREE from 'three';
import { RUSH_ROOM, rushLeft, rushEdge } from './engine/rush.js';
import { isBoss, bossEdge } from './engine/boss.js';
import { PLACE_NAME, BOSS_IDS } from './engine/data.js';
import { RoomSet } from './roomset.js';

export const PLACE_COLOR = { rush: 0xff3fb4, boss: 0xff7a2a };   // 보스전은 주황: 멀리서도 폭주의 분홍 문과 갈린다(BOS-01)
const GATE = 0xff7a2a;
const css = (c) => '#' + c.toString(16).padStart(6, '0');
const FONT = '"Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';

// 도시 그림의 재질·소품 빌리기(도시 전용 자르기·구운 빛은 clone 할 때 빠진다)
export function borrow(view, root = view.cityG) {
  if (view.placeKit) return view.placeKit;
  const M = {}, P = {};
  root.traverse((o) => {
    if (o.isInstancedMesh) { if (o.name !== 'lamp_cones') P[o.name.replace(/_-?\d+_-?\d+$/, '')] ||= o; return; }
    if (o.isMesh && o.material.name && !M[o.material.name]) { const m = o.material.clone(); m.side = THREE.DoubleSide; M[o.material.name] = m; }
  });
  return (view.placeKit = { M, P });
}
let glowT = null;
function glowTex() {
  if (glowT) return glowT;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return (glowT = new THREE.CanvasTexture(c));
}
function drawText(cv, txt, col, size) {      // 네온 글자: 색 번짐 위에 흰 심
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${size}px ${FONT}`;
  g.shadowColor = col; g.shadowBlur = 38; g.fillStyle = col; g.fillText(txt, cv.width / 2, cv.height * 0.54); g.shadowBlur = 14; g.fillStyle = '#fff'; g.globalAlpha = 0.82; g.fillText(txt, cv.width / 2, cv.height * 0.54); g.globalAlpha = 1; g.shadowBlur = 0;
}
// 짓는 도구. 좌표는 게임 좌표(x 동, y 북)에서 (ox, oy) 를 더한 것
function kit(view, G, ox = 0, oy = 0) {
  const { M, P } = borrow(view), W = (x, y, h = 0) => new THREE.Vector3(ox + x, h, -(oy + y)), add = (o) => (G.add(o), o), neonM = {};
  const lit = (c, k = 1) => (neonM[c + ':' + k] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5 * k) }));
  const T = {
    M, W, add, lit,
    box(m, x, y, z, w, d, h, rot = 0) { const o = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'string' ? M[m] : m)); o.position.copy(W(x, y, z + h / 2)); o.rotation.y = rot; return o; },
    neon(c, x0, y0, x1, y1, z, t = 0.07, k = 1) { const o = add(new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), t, t), lit(c, k))); o.position.copy(W((x0 + x1) / 2, (y0 + y1) / 2, z)); o.rotation.y = Math.atan2(y1 - y0, x1 - x0); return o; },
    post(c, x, y, z0, z1, t = 0.08) { const o = add(new THREE.Mesh(new THREE.BoxGeometry(t, z1 - z0, t), lit(c))); o.position.copy(W(x, y, (z0 + z1) / 2)); return o; },
    floor(m, w, h, u) { const g = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / u, uv.getY(i) * h / u); g.setAttribute('uv1', uv); const mt = M[m].clone(); mt.roughnessMap = null; mt.roughness = 0.85; const o = add(new THREE.Mesh(g, mt)); o.position.copy(W(w / 2, h / 2)); return o; },
    // 벽: 도시 건물 외벽 그림을 안쪽 벽에 그대로. 뒤로 0.5 m 두께를 준다
    wall(m, x0, y0, x1, y1, h, uo, vo, c) {
      const L = Math.hypot(x1 - x0, y1 - y0), g = new THREE.PlaneGeometry(L, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uo + uv.getX(i) * L / 15.3, vo - uv.getY(i) * h / 22.3);
      const mt = M[m].clone(); mt.emissiveIntensity = 0.95; const o = add(new THREE.Mesh(g, mt)), a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, t = 0.5;
      o.position.copy(W(cx, cy, h / 2)); o.rotation.y = a;
      T.box('trim_d', cx + nx * t / 2, cy + ny * t / 2, h - 0.06, L + t * 2, t, 0.12, a); T.box('trim_d', cx + nx * (t / 2 + 0.02), cy + ny * (t / 2 + 0.02), 0, L + t * 2, t - 0.02, h - 0.06, a); T.box('trim_c', cx - nx * 0.06, cy - ny * 0.06, 0, L, 0.12, 0.35, a);
      T.neon(c, x0 - nx * 0.05, y0 - ny * 0.05, x1 - nx * 0.05, y1 - ny * 0.05, h + 0.02);
    },
    pool(c, x, y, r, k = 0.5) { const o = add(new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: c, transparent: true, opacity: k, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); o.position.copy(W(x, y, 0.03)); return o; },
    light(c, x, y, z, i, d) { const o = add(new THREE.PointLight(c, i, d, 1.6)); o.position.copy(W(x, y, z)); return o; },
    ring(c, x, y, r, w, o) { const m = add(new THREE.Mesh(new THREE.RingGeometry(r - w, r + w, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o }))); m.position.copy(W(x, y, 0.03)); return m; },
    beam(c, x, y, r, h, k) { const q = document.createElement('canvas'); q.width = 4; q.height = 128; const g = q.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = l; g.fillRect(0, 0, 4, 128);
      const o = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 24, 1, true), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(q), color: c, transparent: true, opacity: k, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }))); o.position.copy(W(x, y, h / 2)); return o; },
    sign(txt, c, x, y, z, w, h, size = 170) { const cv = document.createElement('canvas'); cv.width = Math.round(256 * w / h); cv.height = 256; drawText(cv, txt, css(c), size); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const o = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }))); o.position.copy(W(x, y, z)); o.userData = { cv, t }; return o; },
    prop(name, x, y, h, rot = 0) { const src = P['i_' + name] || P['p_' + name]; if (!src) return null;   // 도시 그림에서 빠진 소품은 건너뛴다(그림은 다른 작업에서 바뀐다)
      src.geometry.computeBoundingBox(); const b = src.geometry.boundingBox, gl = P['p_' + name + '_1'], m0 = new THREE.Matrix4(), sc = new THREE.Vector3(); src.getMatrixAt(0, m0); m0.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
      const k = h / ((b.max.y - b.min.y) * Math.abs(sc.y)), g2 = new THREE.Group(); g2.position.copy(W(x, y)); g2.rotation.y = rot;
      for (const s of [src, gl]) if (s) { const m = new THREE.Mesh(s.geometry, M[s.material.name] || (M[s.material.name] = s.material.clone())); m.scale.copy(sc).multiplyScalar(k); m.position.set(-(b.min.x + b.max.x) / 2 * sc.x * k, -b.min.y * sc.y * k, -(b.min.z + b.max.z) / 2 * sc.z * k); g2.add(m); }
      return add(g2); },
    // 어두운 문 안: 아래로 갈수록 색이 번지는 셔터
    gate(c, x, y, w, h, rot) { const q = document.createElement('canvas'); q.width = 128; q.height = 96; const g = q.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 96); l.addColorStop(0, '#020203'); l.addColorStop(0.45, '#0a0605'); l.addColorStop(1, css(c)); g.fillStyle = l; g.fillRect(0, 0, 128, 96); g.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 6; i++) g.fillRect(0, i * 9, 128, 3);
      const v = g.createLinearGradient(0, 0, 128, 0); v.addColorStop(0, 'rgba(0,0,0,.8)'); v.addColorStop(0.25, 'rgba(0,0,0,0)'); v.addColorStop(0.75, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.8)'); g.fillStyle = v; g.fillRect(0, 0, 128, 96);
      const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; const o = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }))); o.position.copy(W(x, y, h / 2)); o.rotation.y = rot; return o; },
  };
  return T;
}

// ───────── 길가의 불 켜진 문 ─────────
export class Doors {
  constructor(view) {
    this.view = view; this.G = new THREE.Group(); view.scene.add(this.G); this.key = '';
    this.light = new THREE.PointLight(0xffffff, 0, 14, 1.6); view.scene.add(this.light);   // 불빛은 하나를 가장 가까운 문에 옮겨 단다(문마다 달면 도시 전체가 느려진다)
  }
  update(places, rx, ry, show, city) {
    this.city = city;
    const key = places.map((p) => `${p.id}@${p.x},${p.y}`).join();   // 번호만 견주면 안 된다: 첫 화면 뒤의 도시와 새 판·다른 저장 칸이 같은 번호(d1…)를 쓰되 자리가 달라, 새로 시작하면 문 열다섯 중 열이 안 보였다
    if (key !== this.key && (show || !this.key)) {   // 바뀐 문만, 도시에 있을 때만 다시 짓는다: 전부 다시 지으면 보상 상자를 여는 순간 0.6초 멈췄다(2026-12-23)
      this.key = key; const want = new Map(places.map((p) => [p.id, p]));
      for (const g of [...this.G.children]) { const p = want.get(g.userData.p.id); if (p && p.x === g.userData.p.x && p.y === g.userData.p.y) { g.userData.p = p; want.delete(p.id); continue; } g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); } }); this.G.remove(g); }
      for (const p of want.values()) this.G.add(this.make(p));
    }
    let near = null, bd = 60;
    for (const g of this.G.children) { const p = g.userData.p, d = Math.hypot(p.x - rx, p.y - ry); g.visible = show && d < 130 && !this.behind(p, rx, ry); if (g.visible && d < bd) { bd = d; near = p; } }   // 러너가 그 건물 뒤에 있으면 문이 러너를 가리지 않게 숨긴다
    this.light.intensity = near ? 60 : 0;
    if (near) { this.light.color.setHex(PLACE_COLOR[near.kind]); this.light.position.set(near.x + near.nx * 2.6, 2.6, -(near.y + near.ny * 2.6)); }
  }
  behind(p, rx, ry) { return !this.view.chase.on && ry > p.y + 0.5 && ry < p.y + 16 && Math.abs(p.x - rx) < 9; }
  make(p) {
    const g = new THREE.Group(), T = kit(this.view, g), c = PLACE_COLOR[p.kind], out = this.proud(p); g.userData.p = p;
    g.position.set(p.x + p.nx * out, Math.max(...[1, 2, 3, 4, 5].map((d) => this.city.height(p.x + p.nx * d, p.y + p.ny * d))) + 0.03, -(p.y + p.ny * out));   // 앞 보도 위에: 바닥 빛이 보도에 묻히지 않게
    g.rotation.y = Math.atan2(p.nx, -p.ny);
    T.box('trim_d', 0, 0.1, 0, 4.4, 0.9, 3.7); T.gate(c, 0, -0.4, 3.4, 3, 0); for (const q of [-1.7, 1.7]) T.post(c, q, -0.46, 0, 3, 0.12); T.neon(c, -1.7, -0.46, 1.7, -0.46, 3, 0.12);
    T.box('metal_d', 0, -0.3, 3.5, 5.4, 0.7, 1.5); T.sign(PLACE_NAME[p.kind], c, 0, -0.68, 4.25, 5, 1.3, 190); T.neon(c, -2.7, -0.66, 2.7, -0.66, 3.5); T.neon(c, -2.7, -0.66, 2.7, -0.66, 5); T.pool(c, 0, -3, 5.4, 0.75);
    return g;
  }
  // 외벽에 튀어나온 것(차양·간판)이 있으면 그 앞으로 내어 단다: 앞에서 벽 쪽으로 빛을 쏘아 가장 앞에 있는 면을 찾는다
  proud(p) {
    let best = 0;   // 건물별로 추려 둔 벽면만 본다(occlude.js): 도시의 모든 면을 훑으면 싸움터에서 나와 새 문이 켜지는 순간 화면이 0.5초 멈췄다
    for (const w of [-2.4, 0, 2.4]) for (const h of [1.6, 4.2]) best = Math.max(best, 2.5 - this.view.occ.free(p.x + p.nx * 2.5 - p.ny * w, p.y + p.ny * 2.5 + p.nx * w, h, -p.nx, -p.ny, 0, 2.5, [0]));
    return Math.min(best, 1.6);
  }
}

// ───────── 90초 폭주 방 ─────────
const PILLAR_H = 1.5;   // 가슴 높이. 3.4 m 였을 때는 기둥 뒤의 몹과 바닥 예고가 통째로 가려져, 보이지 않는 데서 맞았다
// 보스전 방(BOS-02)도 이것으로 짓는다: 크기·기둥·문·색만 다르고, 불빛 수와 재질이 같아야 들어갈 때 그림 처리 프로그램을 새로 만들지 않는다
// 건물 용도(몹 속성)마다 방이 다르다(RSH-12): 벽 그림 · 네온 색 · 벽에 붙은 물건. 막는 자리는 규칙부 표(RUSH_ROOM.props) 그대로라 물건만 바꿔 놓는다
// 왜: 어느 건물에 들어가도 같은 방이라 판마다 똑같아 보였다. 문 불빛(주황)과 겹치지 않게 열은 노랑으로 한다
const DRESS = {
  전기: { wall: 'fac_vio', neon: 0xff3fb4, swap: {} },
  물: { wall: 'fac_blu', neon: 0x3f8cff, swap: { vending: ['bench', 0.9], barrier: ['bags1', 0.8] } },
  열: { wall: 'fac_rust', neon: 0xffc23a, swap: { vending: ['powerbox', 1.8], bench: ['cone', 0.8], bags2: ['dumpster', 1.3] } },
  바이러스: { wall: 'fac_mint', neon: 0x43e08a, swap: { vending: ['kiosk', 2.2], barrier: ['bollard', 0.9] } },
};
const TIER_FLOOR = [[0.30, 0.36, 0.42], [0.30, 0.34, 0.44], [0.33, 0.32, 0.45], [0.37, 0.30, 0.42], [0.42, 0.28, 0.36]];   // 등급이 오를수록 바닥이 붉게 어두워진다
export class RushRoom {
  constructor(view, room = RUSH_ROOM, kind = 'rush') {
    this.room = room; const { w: W, h: H, pillars, gates, box } = room, c = PLACE_COLOR[kind], G = (this.G = new THREE.Group()), T = kit(view, G, -W / 2, -H / 2), X = (x) => x + W / 2, Y = (y) => y + H / 2;
    this.view = view; view.scene.add(G);
    // 무대는 어둡고 색이 빠져야 인물과 스킬이 선다(본뜬 것: 어센트·하데스 2·소울스톤 서바이버의 싸움 화면). 전에는 바닥이 밝은 보라라 분홍 스킬과 붉은 몹이 묻혔다
    const floor = (this.floorM = T.floor('walk', W, H, 7).material); floor.color.setRGB(...TIER_FLOOR[0]); this.T = T; this.tint = [];
    const from = G.children.length; T.wall(kind === 'rush' ? 'fac_vio' : 'fac_dark', 0, H, W, H, 4.2, 0.1, 0.5, c); T.wall('fac_dark', W, H, W, 0, 3.4, 0.2, 0.5, c); T.wall('fac_dark', 0, 0, 0, H, 3.4, 0.3, 0.5, c); T.wall('fac_dark', W, 0, 0, 0, 0.9, 0.2, 0.5, c);   // 남쪽 벽은 낮게(카메라를 가리지 않게)
    this.wallM = G.children.slice(from).map((o) => o.material).filter((m) => /^fac_/.test(m.name)); const rr = H * 0.34; T.ring(0x2a4a5e, X(0), Y(0), rr, 0.05, 0.5);   // 방 가운데 표시는 스킬 고리로 헷갈리지 않게 흐린 줄 하나만
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; T.neon(i % 3 ? 0x14283a : 0x24506a, X(Math.cos(a) * rr), Y(Math.sin(a) * rr), X(Math.cos(a) * (rr + 1.6)), Y(Math.sin(a) * (rr + 1.6)), 0.03, 0.05, 0.7); }
    for (const [px, py] of pillars) { const x = X(px), y = Y(py); T.box('conc', x, y, 0, 1.9, 1.9, PILLAR_H); T.box('trim_d', x, y, PILLAR_H, 2.1, 2.1, 0.14); for (const s of [-1, 1]) { T.neon(c, x - 1, y + s, x + 1, y + s, PILLAR_H + 0.07, 0.05); T.neon(c, x + s, y - 1, x + s, y + 1, PILLAR_H + 0.07, 0.05); } this.tint.push(T.pool(c, x, y, 2.8, 0.1).material); }   // 기둥의 빛은 위 테두리 한 줄만: 세부는 물건으로 채운다(roomset.js)
    // 몹이 들어오는 주황 문 넷. 버티면 꺼진다
    this.lights = new THREE.Group(); G.add(this.lights); const L = kit(view, this.lights, -W / 2, -H / 2);
    for (const [gx, gy, dx, dy] of gates) { const x = X(gx), y = Y(gy), ix = -Math.sign(gx) * 0.3, iy = -Math.sign(gy) * 0.3, z = gy < 0 ? 0.9 : 3, wx = dx * 2.4, wy = dy * 2.4, rot = dx ? 0 : Math.PI / 2; T.gate(0x101318, x + ix * 0.4, y + iy * 0.4, 4.8, z, rot); L.gate(0xff6a1e, x + ix * 0.6, y + iy * 0.6, 4.8, z, rot); L.neon(GATE, x + ix - wx, y + iy - wy, x + ix + wx, y + iy + wy, z, 0.12); for (const s of [-1, 1]) L.post(GATE, x + ix + wx * s, y + iy + wy * s, 0, z, 0.12); L.pool(GATE, x + ix * 5, y + iy * 5, 3.2, 0.4); }
    this.set = new RoomSet(new THREE.Group(), room, kind === 'rush' ? Object.keys(DRESS) : BOSS_IDS, this.floorM); G.add(this.set.G);
    if (kind !== 'rush') T.sign(PLACE_NAME[kind], c, W / 2, H - 0.15, 2.4, 7.6, 1.9); else { T.sign(PLACE_NAME.rush, c, 5.4, H - 0.15, 2.3, 7.6, 1.9); this.clock = T.sign('90', 0xffffff, W - 5.4, H - 0.15, 2.3, 4.6, 2.3, 210); this.clockTxt = ''; }   // 보스전은 시간 제한이 없어 남은 시간 판도 없다
    this.sets = {}; for (const a of kind === 'rush' ? Object.keys(DRESS) : ['']) { const g = (this.sets[a] = new THREE.Group()), K = kit(view, g, -W / 2, -H / 2), sw = DRESS[a]?.swap || {}; G.add(g); g.visible = !a; for (const [name, x, y, h, r] of room.props) { const [n2, h2] = sw[name] || [name, h]; K.prop(n2, X(x), Y(y), h2, Math.PI / 2 * r); } }
    T.light(0xbfe0ff, W / 2, H / 2, 9, 95, 34); this.tint.push(T.light(c, 3, H - 3, 4, 60, 15)); T.light(0x2fa8ff, W - 3, 4, 4, 55, 16); T.light(0x2fa8ff, 3, 4, 4, 45, 16); this.tint.push(T.light(c, W - 3, H - 3, 4, 60, 15));   // 가운데는 희고 차갑게, 색은 구석에만
    // 등급: 북쪽 벽의 큰 글자와 바닥 고리 수
    if (kind === 'rush') { this.tierSign = T.sign('1등급', c, 11, H - 0.15, 2.3, 2.9, 1.3, 150); this.rings = [0, 1, 2, 3].map((i) => T.ring(0x3a5a70, X(0), Y(0), rr - 0.5 - i * 0.4, 0.04, 0.55)); this.neonM = T.lit(c); }
    // 위험한 바닥(RSH-04): 네 변을 따라 넓어지는 띠
    this.edgeM = new THREE.MeshBasicMaterial({ color: SIDE.hot, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }); this.edges = [0, 1, 2, 3].map(() => T.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.edgeM))); this.edgeL = [0, 1, 2, 3].map(() => T.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 1), T.lit(SIDE.hot)))); this.edge = 0;
    // 보상 상자: 닫힌 것과 연 것을 둘 다 지어 두고 바꿔 보인다
    this.chests = [false, true].map((open) => { const g = new THREE.Group(); g.visible = false; G.add(g); chest(kit(view, g, 0, 0), box[0], box[1], 0xffc04a, open); return g; });
  }
  // 들어갈 때 한 번: 그 건물의 용도와 등급으로 차려입는다. 재질과 불빛 수는 그대로 두고 색과 그림만 바꾼다(싸우는 중에 그림 처리 프로그램을 새로 만들지 않게)
  dress(attr, tier, boss) {
    if (!this.neonM) return this.set.show(boss);
    this.set.show(DRESS[attr] ? attr : '전기'); const D = DRESS[attr] || DRESS.전기, src = this.T.M[D.wall];
    for (const a in this.sets) this.sets[a].visible = DRESS[a] === D;
    if (src) for (const m of this.wallM) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k] && src[k]) m[k] = src[k];
    this.neonM.color.setHex(D.neon).multiplyScalar(1.5); for (const q of this.tint) q.color.setHex(D.neon); this.floorM.color.setRGB(...TIER_FLOOR[tier - 1]); this.rings.forEach((r, i) => { r.visible = i < tier - 1; });
    const { cv, t } = this.tierSign.userData; drawText(cv, `${tier}등급`, css(D.neon), 150); t.needsUpdate = true;
  }
  alarm() { this.ringT = 3; }   // 사방 몰이(RSH-09) 예고: 네 문의 불이 3초 동안 천천히 세 번 어두워졌다 밝아진다
  // 보상 상자: 버티면 위에서 떨어져 내려앉고, 열면 0.8초 떨며 부풀다가 터지듯 열린다(보기 전용 — 보상은 누른 순간 규칙이 이미 정했다)
  chest(loot, opened, t) {
    const [shut, open] = this.chests, [bx, by] = this.room.box, v = this.view.fxv;
    if (!loot) { shut.visible = open.visible = false; this.fall = this.open0 = null; return; }
    if (this.fall == null) { this.fall = t + (opened ? -9 : 0.55); this.landed = opened; this.open0 = opened ? -9 : null; }
    if (opened && this.open0 == null) this.open0 = t;
    const k = (t - this.fall) / 0.4, q = opened ? t - this.open0 : -1, wild = q >= 0 && q < 0.8;
    shut.visible = k > 0 && (!opened || wild); open.visible = opened && !wild;
    if (k >= 1 && !this.landed) { this.landed = true; v.land(bx, by); }
    if (wild && t > (this.suck || 0)) { this.suck = t + 0.05; v.gather(bx, by, this.view.boxHex || 0xffc04a); }
    if (opened && !wild && this.open0 > 0 && this.burst !== this.open0) { this.burst = this.open0; v.jackpot(bx, by, this.view.boxHex || 0xffc04a); }
    const p = wild ? q / 0.8 : 0, z = 1 + 0.16 * p * p, a = Math.sin(t * 70) * 0.05 * p; shut.scale.setScalar(z); shut.rotation.z = a; shut.position.set(bx * (1 - z), (k < 1 ? 12 * (1 - Math.max(0, k) ** 2) : 0) - Math.abs(a) * 0.4, -by * (1 - z));
  }
  update(s, ctx, t) {
    const run = s.run, left = this.clock ? Math.ceil(rushLeft(s, ctx)) : 0, loot = run.phase === 'loot', txt = loot ? '끝' : String(left);
    if (this.clock && txt !== this.clockTxt) { this.clockTxt = txt; const { cv, t: tex } = this.clock.userData; drawText(cv, txt, loot ? '#7dffb0' : left <= 30 ? '#ff5a4a' : left <= 60 ? '#ffe066' : '#ffffff', 210); tex.needsUpdate = true; }
    const now = performance.now() / 1000, dt = Math.min(0.1, now - (this.ringAt || now)); this.ringAt = now; this.ringT = Math.max(0, (this.ringT || 0) - dt); this.lights.visible = !loot && !(this.ringT > 0 && this.ringT % 1 > 0.62); this.chest(loot, run.opened, t);
    const want = isBoss(s) ? bossEdge(s, ctx) : rushEdge(s, ctx), { w: W, h: H } = this.room; this.edge += (want - this.edge) * 0.08; if (Math.abs(want - this.edge) < 0.01) this.edge = want;
    this.edgeM.color.setHex(SIDE.hot); const e = this.edge, on = e > 0.05; this.edgeM.opacity = 0.3 + 0.12 * Math.sin(t * 5);
    [[0, H / 2 - e / 2, W, e], [0, -H / 2 + e / 2, W, e], [-W / 2 + e / 2, 0, e, H - e * 2], [W / 2 - e / 2, 0, e, H - e * 2]].forEach(([x, y, w, h], i) => { const m = this.edges[i], l = this.edgeL[i], sx = i === 2 ? 1 : i === 3 ? -1 : 0, sy = i === 0 ? -1 : i === 1 ? 1 : 0; m.visible = l.visible = on; if (!on) return; m.position.set(x, 0.045, -y); m.scale.set(w, 1, h); l.position.set(x + sx * e / 2, 0.05, -(y + sy * e / 2)); l.scale.set(i < 2 ? W - e * 2 : 0.08, 1, i < 2 ? 0.08 : h); });
  }
}
// 도시 건물 안의 상자(FLD-03). 90초 폭주의 보상 상자와 같은 모양을 작게 줄여 써서, 처음 보아도 여는 것인 줄 안다
// 왜 따로 두나: 건물 안에서는 바깥 것을 모두 지우는데(ba6f6e2) 상자까지 함께 지워져, 있는데도 보이지 않았다. 여기서는 지금 있는 건물 것만 그린다
// 연 상자는 잠깐 열린 채 있다가 사라진다 — 남겨 두면 러너가 뚫고 지나간다
export class RoomBoxes {
  constructor(view, n = 3) {
    this.view = view; this.id = -1; this.at = [];
    this.set = Array.from({ length: n }, () => { const G = new THREE.Group(); G.visible = false; view.scene.add(G); const [shut, open] = [false, true].map((o) => { const g = new THREE.Group(); G.add(g); chest(kit(view, g, 0, 0), 0, 0, 0xffc04a, o, true); return g; }); return { G, shut, open }; });
  }
  update(id, list, got, h, t) {
    if (id !== this.id) { this.id = id; this.at = list.map((_, i) => (got & (1 << i) ? -9 : null)); }
    this.set.forEach((q, i) => {
      const p = list[i]; if (!p) { q.G.visible = false; return; }
      const won = !!(got & (1 << i)); if (won && this.at[i] == null) this.at[i] = t; if (!won) this.at[i] = null;
      const k = won ? t - this.at[i] : 0, z = 0.6 * (won ? Math.min(1, Math.max(0, (0.9 - k) / 0.25)) : 1 + 0.03 * Math.sin(t * 3 + i));
      q.G.visible = z > 0.01; q.shut.visible = !won; q.open.visible = won; q.G.position.set(p[0], h, -p[1]); q.G.scale.setScalar(Math.max(0.01, z));
    });
  }
}
function chest(T, x, y, c, open, warm = false) {   // warm = 연 뒤에도 노란 채로(잠깐만 보이는 작은 상자)
  const w = 1.5, d = 1, h = 0.7, body = open && !warm ? 'metal_d' : new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.35, emissive: c, emissiveIntensity: 0.32 });
  T.box(body, x, y, 0, w, d, h); T.box('metal', x, y, 0.08, w + 0.04, d + 0.04, 0.12);
  if (open) { const l = T.box(warm ? body : 'metal_d', x, y + d * 0.62, h * 0.55, w, d, 0.22); l.rotation.x = -1.15; T.box('trim_d', x, y, h - 0.02, w * 0.86, d * 0.8, 0.03); return; }
  T.box(body, x, y, h, w + 0.06, d + 0.06, 0.22); for (const q of [-0.36, 0.36]) T.box('metal_d', x + q * w, y, 0, 0.16, d + 0.1, h + 0.25);
  for (const s of [-1, 1]) { T.neon(c, x - w / 2, y + s * (d / 2 + 0.04), x + w / 2, y + s * (d / 2 + 0.04), h + 0.02, 0.08); T.neon(c, x + s * (w / 2 + 0.04), y - d / 2, x + s * (w / 2 + 0.04), y + d / 2, h + 0.02, 0.08); }
  T.pool(c, x, y, 2.6, 0.55); T.beam(c, x, y, 0.5, 4.2, 0.22);
}
