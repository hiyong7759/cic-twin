// 싸움터 방의 세부(RSH-12, BOS-02) — 벽의 뼈대·배관·환기구, 문틀, 구석의 큰 설비, 벽 너머 구조물, 바닥의 이음매·얼룩·금.
// 존재 이유: 방이 매끈한 바닥과 빈 벽뿐이라 "너무 단촐"했다(사용자 2026-12-31). 빛을 더하지 않고 물건과 닳은 자국으로 채운다: 이펙트가 과하다는 말을 두 번 들었고,
//   밝은 것이 늘면 적과 노란 공격 예고가 묻힌다. 그래서 색은 어둡고 탁하게, 움직이는 것은 없고, 노랑·빨강은 쓰지 않는다.
// 그리는 값: 방 하나의 물건을 한 덩어리로 합쳐 두 번에 그린다(칠한 것 하나, 작은 표시등 하나). 재질이 모두 같아 싸우는 중에 그림 처리 프로그램이 새로 생기지 않는다.
// 막는 자리는 규칙부 표(room.slots)와 같다(FLD-08). 벽에 붙인 것은 0.4 m 안쪽이라 막지 않는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lcg = (n) => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296);
const C = { dark: 0x23262f, steel: 0x4a5160, pale: 0x717a88, conc: 0x565861, rust: 0x5d4034, wood: 0x5b4a3a, black: 0x14161c, blue: 0x35506e, green: 0x3c5d50, plum: 0x54405f, cream: 0x8b8573, copper: 0x7a5540 };
let paintM = null, lampM = null;
function grime() {   // 칠이 벗겨지고 때 묻은 결: 큰 면이 매끈한 상자로 보이지 않게
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = lcg(7); g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const v = r() < 0.6 ? 70 : 250; g.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.1})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 14, 1 + r() * 5); }
  for (let i = 0; i < 26; i++) { const x = r() * 256, y = r() * 200, l = 20 + r() * 70, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(40,34,32,.4)'); q.addColorStop(1, 'rgba(40,34,32,0)'); g.fillStyle = q; g.fillRect(x, y, 1 + r() * 4, l); }   // 흘러내린 자국
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const mats = () => { paintM ||= new THREE.MeshStandardMaterial({ map: grime(), vertexColors: true, roughness: 0.72, metalness: 0.2 }); lampM ||= new THREE.MeshBasicMaterial({ vertexColors: true }); };

// 상자·통을 모아 한 덩어리로. 좌표는 게임 좌표(x 동, y 북, z 위), 방 가운데가 0
class Heap {
  constructor() { this.L = []; this.E = []; }
  put(geo, col, m, lamp) {
    geo.applyMatrix4(m); const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, k = new THREE.Color(col), a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const f = lamp ? 1 : 0.55 + 0.45 * Math.min(1, Math.max(0, p.getY(i)) / 1.4), nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); a[i * 3] = k.r * f; a[i * 3 + 1] = k.g * f; a[i * 3 + 2] = k.b * f; uv.setXY(i, (nx > 0.6 ? p.getZ(i) : p.getX(i)) / 2.6, (ny > 0.6 ? p.getZ(i) : p.getY(i)) / 2.6); }   // 바닥에 닿은 쪽은 어둡게
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); (lamp ? this.E : this.L).push(geo); return this;
  }
  at(x, y, z, rot = 0, tx = 0, tz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler(tx, rot, tz, 'YXZ')), new THREE.Vector3(1, 1, 1)); }
  box(col, x, y, z, w, d, h, rot = 0, tx = 0, tz = 0) { return this.put(new THREE.BoxGeometry(w, h, d), col, this.at(x, y, z + h / 2, rot, tx, tz)); }
  cyl(col, x, y, z, r, h, seg = 12, r2 = r) { return this.put(new THREE.CylinderGeometry(r2, r, h, seg), col, this.at(x, y, z + h / 2)); }
  pipe(col, x0, y0, z0, x1, y1, z1, r = 0.09, seg = 7) { const a = new THREE.Vector3(x0, z0, -y0), b = new THREE.Vector3(x1, z1, -y1), d = b.clone().sub(a), l = d.length(); return this.put(new THREE.CylinderGeometry(r, r, l, seg), col, new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); }
  ring(col, x, y, z, r, t, rot = 0, tx = 0) { return this.put(new THREE.TorusGeometry(r, t, 5, 16), col, this.at(x, y, z, rot, tx)); }
  lamp(col, x, y, z, w = 0.08, d = 0.08, h = 0.08) { return this.put(new THREE.BoxGeometry(w, h, d), col, this.at(x, y, z), true); }
  build(G) { mats(); for (const [L, m] of [[this.L, paintM], [this.E, lampM]]) if (L.length) { const o = new THREE.Mesh(mergeGeometries(L), m); G.add(o); for (const g of L) g.dispose(); } return G; }
}

// ───────── 큰 설비: 막는 칸 [x0, y0, x1, y1] 안에 세운다. low = 남쪽 벽이라 러너를 가리지 않게 낮게 ─────────
const LED = { 전기: 0x8a5c9c, 물: 0x4a78b0, 열: 0x9c6a3c, 바이러스: 0x4c9a72 };
const crate = (h, r, x, y, s, col = C.wood) => { const a = (r() - 0.5) * 0.5; h.box(col, x, y, 0, s, s, s * 0.8, a); h.box(C.dark, x, y, s * 0.36, s * 1.03, s * 1.03, 0.07, a); };
const barrel = (h, x, y, col, k = 1) => { h.cyl(col, x, y, 0, 0.34 * k, 0.95 * k); for (const z of [0.06, 0.45, 0.88]) h.cyl(C.dark, x, y, z * k, 0.365 * k, 0.05); };
const wheel = (h, x, y, z, rot) => { h.ring(C.rust, x, y, z, 0.2, 0.035, rot); h.box(C.rust, x, y, z - 0.02, 0.38, 0.04, 0.04, rot); h.box(C.rust, x, y, z - 0.19, 0.04, 0.04, 0.38, rot); };
const KIT = {
  전기(h, r, [x0, y0, x1, y1], low) {   // 변압기와 배전반, 전선 타래
    const w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    if (low) { h.cyl(C.wood, x - w * 0.22, y, 0, 0.45, 0.1); h.cyl(C.black, x - w * 0.22, y, 0.1, 0.32, 0.45); h.cyl(C.wood, x - w * 0.22, y, 0.55, 0.45, 0.1); crate(h, r, x + w * 0.22, y, 0.7, C.steel); return; }
    if (Math.min(w, d) >= 2) { h.box(C.dark, x, y, 0, w * 0.86, d * 0.86, 0.18); h.box(C.steel, x, y, 0.18, w * 0.6, d * 0.6, 1.5); for (let i = 0; i < 7; i++) { const q = (i - 3) * w * 0.085; h.box(C.pale, x + q, y - d * 0.34, 0.35, 0.05, d * 0.14, 1.1); h.box(C.pale, x + q, y + d * 0.34, 0.35, 0.05, d * 0.14, 1.1); } for (const q of [-0.4, 0, 0.4]) { for (let i = 0; i < 4; i++) h.cyl(C.cream, x + q, y, 1.7 + i * 0.12, 0.13 - (i % 2) * 0.05, 0.12, 9); h.pipe(C.black, x + q, y, 2.2, x + q, y1 + 0.1, 3, 0.04, 5); } return; }
    const along = w >= d, n = Math.max(2, Math.round(Math.max(w, d))), s = Math.max(w, d) / n; for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * s, X = along ? x + q : x, Y = along ? y : y + q, hh = 1.75 + (i % 2) * 0.15; h.box(i % 2 ? C.steel : C.dark, X, Y, 0, along ? s * 0.94 : 0.75, along ? 0.75 : s * 0.94, hh); const f = along ? [0, -0.39] : [x > 0 ? -0.39 : 0.39, 0]; h.box(C.black, X + f[0], Y + f[1], 0.9, along ? s * 0.6 : 0.03, along ? 0.03 : s * 0.6, 0.55); for (let k = 0; k < 3; k++) h.lamp(LED.전기, X + f[0] * 1.03 + (along ? (k - 1) * 0.16 : 0), Y + f[1] * 1.03 + (along ? 0 : (k - 1) * 0.16), hh - 0.18, 0.05, 0.05, 0.05); }
  },
  물(h, r, [x0, y0, x1, y1], low) {   // 물탱크와 펌프, 밸브
    const w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    if (low) { h.box(C.dark, x, y, 0, w * 0.8, d * 0.6, 0.12); h.pipe(C.blue, x - w * 0.32, y, 0.42, x + w * 0.12, y, 0.42, 0.28, 12); h.cyl(C.steel, x + w * 0.26, y, 0.1, 0.24, 0.6); h.pipe(C.pale, x + w * 0.26, y, 0.6, x + w * 0.26, y0 + 0.05, 0.6, 0.08); return; }
    if (Math.min(w, d) >= 2) { const q = Math.min(w, d) * 0.4; h.cyl(C.dark, x, y, 0, q * 1.12, 0.2, 18); h.cyl(C.blue, x, y, 0.2, q, 1.9, 18); h.cyl(C.blue, x, y, 2.1, q, 0.28, 18, q * 0.55); for (const z of [0.55, 1.2, 1.85]) h.cyl(C.steel, x, y, z, q * 1.03, 0.07, 18); for (let i = 0; i < 6; i++) h.box(C.pale, x, y - q - 0.07, 0.35 + i * 0.3, 0.36, 0.05, 0.05); h.pipe(C.pale, x, y, 2.3, x, y1 + 0.2, 2.9, 0.12); return; }
    const along = w >= d, L = Math.max(w, d); for (const [z, t, c] of [[0.35, 0.16, C.blue], [0.95, 0.12, C.steel], [1.4, 0.09, C.copper]]) along ? h.pipe(c, x0 + 0.1, y, z, x1 - 0.1, y, z, t, 10) : h.pipe(c, x, y0 + 0.1, z, x, y1 - 0.1, z, t, 10);
    for (let i = 0; i < 3; i++) { const q = (i - 1) * L * 0.33, X = along ? x + q : x, Y = along ? y : y + q; h.box(C.dark, X, Y, 0, along ? 0.12 : 0.5, along ? 0.5 : 0.12, 1.6); if (i !== 1) wheel(h, along ? X + 0.3 : x + (x > 0 ? -0.3 : 0.3), along ? y - 0.3 : Y + 0.3, 0.95, along ? 0 : Math.PI / 2); }
  },
  열(h, r, [x0, y0, x1, y1], low) {   // 화로와 굴뚝, 드럼통과 쇳덩이
    const w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    if (low) { h.box(C.wood, x, y, 0, w * 0.8, d * 0.7, 0.12); for (let l = 0; l < 3; l++) for (let i = 0; i < 4 - l; i++) h.box(l % 2 ? C.steel : C.pale, x + (i - (3 - l) / 2) * w * 0.18, y, 0.12 + l * 0.17, w * 0.15, d * 0.55, 0.16); return; }
    if (Math.min(w, d) >= 2) { h.box(C.dark, x, y, 0, w * 0.88, d * 0.88, 0.25); h.box(C.rust, x, y, 0.25, w * 0.74, d * 0.74, 1.35); h.box(C.dark, x, y, 1.6, w * 0.8, d * 0.8, 0.14); h.cyl(C.steel, x, y + d * 0.1, 1.74, 0.36, 2.2, 12, 0.28); for (const z of [2.3, 3.1]) h.cyl(C.dark, x, y + d * 0.1, z, 0.39, 0.09); h.box(C.black, x, y - d * 0.375, 0.45, w * 0.4, 0.06, 0.6); for (let i = 0; i < 4; i++) h.box(C.steel, x, y - d * 0.385, 0.52 + i * 0.13, w * 0.36, 0.06, 0.04); h.lamp(0x6e3416, x, y - d * 0.36, 0.72, w * 0.34, 0.05, 0.4); return; }
    const along = w >= d, L = Math.max(w, d), n = Math.floor(L / 0.8); for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 0.8; barrel(h, along ? x + q : x + (r() - 0.5) * 0.15, along ? y + (r() - 0.5) * 0.15 : y + q, i % 3 ? C.rust : C.steel); } if (n > 2) barrel(h, along ? x - 0.4 : x, along ? y : y - 0.4, C.dark, 0.98);
  },
  바이러스(h, r, [x0, y0, x1, y1], low) {   // 서버 장과 배양 통, 가스통
    const w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    if (low) { h.box(C.pale, x, y, 0, w * 0.75, d * 0.6, 0.55); h.box(C.dark, x, y, 0.55, w * 0.8, d * 0.66, 0.08); h.box(C.green, x, y, 0.2, w * 0.77, d * 0.62, 0.12); return; }
    if (Math.min(w, d) >= 2) { h.cyl(C.dark, x, y, 0, 0.85, 0.4, 16); h.cyl(C.green, x, y, 0.4, 0.62, 1.45, 16); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; h.box(C.steel, x + Math.cos(a) * 0.68, y + Math.sin(a) * 0.68, 0.4, 0.09, 0.09, 1.45, a); } h.cyl(C.dark, x, y, 1.85, 0.85, 0.35, 16, 0.6); h.pipe(C.black, x, y, 2.1, x + 0.4, y1 + 0.1, 2.8, 0.08); for (const q of [-1, 1]) { h.cyl(C.pale, x + q * w * 0.4, y - d * 0.25, 0, 0.17, 1.2, 10); h.cyl(C.dark, x + q * w * 0.4, y - d * 0.25, 1.2, 0.08, 0.14, 8); } return; }
    const along = w >= d, n = Math.max(2, Math.round(Math.max(w, d))), s = Math.max(w, d) / n; for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * s, X = along ? x + q : x, Y = along ? y : y + q, f = along ? [0, -1] : [x > 0 ? -1 : 1, 0]; h.box(C.dark, X, Y, 0, along ? s * 0.92 : 0.8, along ? 0.8 : s * 0.92, 1.9); for (let k = 0; k < 7; k++) { h.box(k % 3 ? C.black : C.steel, X + f[0] * 0.41, Y + f[1] * 0.41, 0.2 + k * 0.23, along ? s * 0.76 : 0.04, along ? 0.04 : s * 0.76, 0.17); if (r() < 0.55) h.lamp(LED.바이러스, X + f[0] * 0.44 + (along ? (r() - 0.5) * s * 0.5 : 0), Y + f[1] * 0.44 + (along ? 0 : (r() - 0.5) * s * 0.5), 0.29 + k * 0.23, 0.05, 0.05, 0.04); } }
  },
  // 간판 용의 방 = 간판 무덤: 부서진 간판이 기대고 쌓여 있다. 불은 모두 꺼져 있다
  dragon(h, r, [x0, y0, x1, y1], low) {
    const w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2, n = low ? 3 : Math.min(w, d) >= 2 ? 8 : 4;
    h.box(C.dark, x, y, 0, w * 0.9, d * 0.86, 0.12);
    for (let i = 0; i < n; i++) { const sw = 0.8 + r() * Math.min(1.1, Math.max(w, d) * 0.3), sh = (low ? 0.4 : 0.6) + r() * (low ? 0.25 : 0.9), px = x + (r() - 0.5) * w * 0.55, py = y + (r() - 0.5) * d * 0.5, a = (r() - 0.5) * 0.9 + (w >= d ? 0 : Math.PI / 2), lean = -(0.2 + r() * 0.5), z = low ? 0.1 : r() * 0.5, col = [C.plum, C.blue, C.green, C.rust, C.cream][Math.floor(r() * 5)];
      h.box(C.steel, px, py, z, sw, 0.14, sh, a, lean); h.box(col, px, py, z + 0.05, sw - 0.12, 0.17, sh - 0.1, a, lean); for (let k = 0; k < 2; k++) h.box(C.cream, px, py, z + sh * (0.3 + k * 0.32), sw * (0.35 + r() * 0.3), 0.19, 0.07, a, lean); }   // 틀 · 빛바랜 판 · 지워진 글줄
    if (!low && Math.min(w, d) >= 2) { h.pipe(C.steel, x - w * 0.3, y + d * 0.3, 0, x - w * 0.3, y + d * 0.3, 3.4, 0.08); h.ring(C.plum, x - w * 0.3, y + d * 0.3, 2.8, 0.62, 0.07); h.box(C.dark, x - w * 0.3, y + d * 0.3, 2.35, 0.85, 0.1, 0.9); }
  },
  // 과열 용광로의 방 = 주물 공장: 쇳물 바가지, 거푸집, 쌓인 쇳덩이
  furnace(h, r, [x0, y0, x1, y1], low) {
    const w = x1 - x0, d = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    if (low || Math.min(w, d) < 2) return KIT.열(h, r, [x0, y0, x1, y1], low);
    for (const q of [-1, 1]) { h.box(C.steel, x + q * w * 0.4, y, 0, 0.22, 0.22, 2.7); h.box(C.dark, x + q * w * 0.4, y, 0, 0.55, 0.7, 0.2); } h.box(C.steel, x, y, 2.6, w * 0.95, 0.3, 0.26); for (const q of [-0.45, 0.45]) h.pipe(C.black, x + q, y, 2.6, x + q, y, 1.35, 0.035, 5);
    h.cyl(C.rust, x, y, 0.35, 0.5, 1, 16, 0.68); h.cyl(C.dark, x, y, 1.3, 0.72, 0.1, 16); h.cyl(C.black, x, y, 1.36, 0.6, 0.06, 16); for (const z of [0.55, 0.95]) h.cyl(C.dark, x, y, z, 0.6, 0.07, 16); for (let i = 0; i < 3; i++) h.box(C.pale, x + (i - 1) * 0.42, y - d * 0.36, 0, 0.34, 0.6, 0.2);
  },
};

// ───────── 벽의 뼈대와 붙박이, 문틀, 기둥, 벽 너머 ─────────
function shell(h, r, room, id) {
  const X = room.w / 2, Y = room.h / 2, hot = id === '열' || id === 'furnace', main = { 전기: C.steel, 물: C.blue, 열: C.rust, 바이러스: C.green, dragon: C.plum, furnace: C.rust }[id];
  const clear = (side, q, m = 3.2) => !room.gates.some(([gx, gy]) => (side === 'n' ? gy > 0 : side === 's' ? gy < 0 : side === 'e' ? gx > 0 : gx < 0) && Math.abs(q - (gy ? gx : gy)) < m);
  const on = (side, q, off) => ({ n: [q, Y - off, 0], s: [q, -Y + off, 0], e: [X - off, q, Math.PI / 2], w: [-X + off, q, Math.PI / 2] })[side];
  for (const [side, L, top] of [['n', X, 1.35], ['e', Y, 3.3], ['w', Y, 3.3], ['s', X, 0.75]]) {
    const step = 3.1, n = Math.floor(L * 2 / step);
    for (let i = 0; i <= n; i++) { const q = -L + 0.35 + i * (L * 2 - 0.7) / n; if (!clear(side, q)) continue; const [x, y, a] = on(side, q, 0.16); h.box(C.steel, x, y, 0, 0.34, 0.3, top, a); h.box(C.dark, x, y, 0, 0.5, 0.42, 0.28, a); if (side !== 's') for (const z of [0.5, top - 0.2]) h.box(C.pale, ...on(side, q, 0.32).slice(0, 2), z, 0.1, 0.05, 0.1, a); }   // 세로 뼈대와 받침, 볼트
    for (let q = -L + 0.6; q < L - 0.6; q += 1.2) if (clear(side, q + 0.6, 3)) { const [x, y, a] = on(side, q + 0.6, 0.08); h.box(C.dark, x, y, 0, 1.16, 0.18, 0.22, a); }   // 걸레받이
  }
  // 옆벽: 배관 두 줄과 걸쇠, 환기구, 두꺼비집
  for (const side of ['e', 'w']) {
    for (const [y0, y1] of [[-Y + 0.4, -3], [3, Y - 0.4]]) for (const [z, t, c] of [[2.5, 0.13, main], [2.15, 0.07, C.pale]]) { const a = on(side, y0, 0.24), b = on(side, y1, 0.24); h.pipe(c, a[0], a[1], z, b[0], b[1], z, t, 8); const e = y0 < 0 ? b : a; h.pipe(c, e[0], e[1], z, e[0], e[1], 3.3, t, 8); }
    for (const q of [-Y * 0.72, Y * 0.42]) { const [x, y, a] = on(side, q, 0.14); h.box(C.dark, x, y, 1, 1.5, 0.22, 0.9, a); for (let k = 0; k < 5; k++) h.box(C.pale, ...on(side, q, 0.27).slice(0, 2), 1.1 + k * 0.15, 1.3, 0.05, 0.05, a); }
    const [x, y, a] = on(side, -Y * 0.42, 0.16); h.box(C.pale, x, y, 0.9, 0.7, 0.24, 1, a); h.box(C.dark, ...on(side, -Y * 0.42, 0.29).slice(0, 2), 1, 0.5, 0.03, 0.8, a); h.pipe(C.black, x, y, 1.9, x, y, 3.3, 0.05, 6);
  }
  // 북쪽 벽: 간판 아래로 낮은 판·환기 날개, 전선 다발
  for (let q = -X + 1.9; q < X - 1; q += 3.1) if (clear('n', q, 3.4)) { const i = Math.round((q + X) / 3.1) % 3; if (i === 0) { h.ring(C.dark, q, Y - 0.16, 0.8, 0.46, 0.09); h.box(C.steel, q, Y - 0.14, 0.76, 0.84, 0.05, 0.1); h.box(C.steel, q, Y - 0.14, 0.38, 0.1, 0.05, 0.84); } else if (i === 1) { h.box(C.dark, q, Y - 0.12, 0.35, 1.9, 0.14, 0.85); for (let k = 0; k < 4; k++) h.box(main, q - 0.66 + k * 0.44, Y - 0.2, 0.45, 0.34, 0.05, 0.65); } else { for (let k = 0; k < 3; k++) h.pipe(k ? C.black : main, q - 1.1, Y - 0.16, 0.5 + k * 0.17, q + 1.1, Y - 0.16, 0.5 + k * 0.17, 0.055, 6); h.box(C.steel, q, Y - 0.2, 0.38, 0.2, 0.2, 0.7); } }
  // 문틀: 두꺼운 기둥과 말린 셔터 통, 문턱
  for (const [gx, gy, dx, dy] of room.gates) { const side = gy > 0 ? 'n' : gy < 0 ? 's' : gx > 0 ? 'e' : 'w', c = gy ? gx : gy, z = side === 's' ? 0.9 : 3.05; for (const s of [-1, 1]) { const [x, y, a] = on(side, c + s * 2.75, 0.2); h.box(C.dark, x, y, 0, 0.5, 0.4, z + 0.1, a); for (let k = 0; k < Math.floor(z / 0.42); k++) h.box(k % 2 ? C.cream : C.black, ...on(side, c + s * 2.75, 0.41).slice(0, 2), 0.1 + k * 0.42, 0.36, 0.03, 0.2, a, 0, 0); } if (side !== 's') { const [x, y, a] = on(side, c, 0.16); h.box(C.dark, x, y, z, 5.9, 0.36, 0.42, a); h.box(C.steel, ...on(side, c, 0.36).slice(0, 2), z + 0.1, 5.5, 0.05, 0.08, a); } }
  // 기둥: 발판, 모서리 쇠, 배관, 위의 덮개
  for (const [x, y] of room.pillars) { h.box(C.dark, x, y, 0, 2.3, 2.3, 0.16); for (const s of [-1, 1]) for (const t of [-1, 1]) { h.box(C.steel, x + s * 0.93, y + t * 0.93, 0.16, 0.2, 0.2, 1.3); h.box(C.pale, x + s * 1.03, y + t * 1.03, 0.16, 0.14, 0.14, 0.06); } for (const s of [-1, 1]) { h.box(C.conc, x, y + s * 0.97, 0.35, 1.2, 0.05, 0.75); h.box(main, x + s * 0.97, y, 0.35, 0.05, 1.2, 0.75); } h.box(C.dark, x, y, 1.62, 1.3, 1.3, 0.1); for (let k = 0; k < 5; k++) h.box(C.steel, x, y - 0.44 + k * 0.22, 1.7, 1.1, 0.07, 0.06); h.pipe(C.black, x + 0.95, y - 0.6, 0.1, x + 0.95, y - 0.6, 1.6, 0.05, 6); }
  // 벽 너머: 검은 빈칸이던 곳에 통풍관·탱크·들보. 안보다 어두워 무대가 먼저 보인다
  for (const [x, y, w, d] of [[0, Y + 6, X * 2 + 24, 11], [0, -Y - 6, X * 2 + 24, 11], [X + 6.2, 0, 11.4, Y * 2 + 1], [-X - 6.2, 0, 11.4, Y * 2 + 1]]) h.box(C.black, x, y, -0.5, w, d, 0.4);
  for (let q = -X - 5; q <= X + 5; q += 5) { h.box(C.dark, q, Y + 5, -0.1, 0.4, 0.4, 6); h.box(C.dark, q, Y + 2.8, 5, 0.3, 4.6, 0.3); }
  h.box(C.dark, 0, Y + 5, 5.6, X * 2 + 11, 0.5, 0.5); h.pipe(C.steel, -X - 6, Y + 2, 4.7, X + 6, Y + 2, 4.7, 0.5, 12); h.pipe(main, -X - 6, Y + 3.3, 4, X + 6, Y + 3.3, 4, 0.28, 10); for (let q = -X - 4; q < X + 5; q += 3.4) h.pipe(C.dark, q, Y + 2, 4.7, q + 0.12, Y + 2, 4.7, 0.57, 12);
  for (let i = 0; i < 9; i++) { const q = -X - 3 + i * (X * 2 + 6) / 8; if (i % 3 === 1) { h.cyl(main, q, Y + 7, 0, 1.3, 3.8, 14); h.cyl(C.dark, q, Y + 7, 3.8, 1.3, 0.5, 14, 0.5); } else h.box(i % 2 ? C.dark : C.steel, q, Y + 7.4, 0, 2.6, 2, 2 + r() * 2.6); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const q = -Y + 1 + i * (Y * 2 - 2) / 5, k = i % 3; if (k === 0) { h.cyl(C.steel, s * (X + 3.2), q, 0, 1.1, 3.2 + r(), 14); h.cyl(C.dark, s * (X + 3.2), q, 1.6, 1.16, 0.12, 14); } else if (k === 1) h.box(C.dark, s * (X + 3), q, 0, 2.6, 2.4, 2.4 + r() * 1.4); else { h.box(C.steel, s * (X + 2.6), q, 0, 1.6, 2.6, 1.6); for (let v = 0; v < 4; v++) h.box(C.black, s * (X + 2.6), q - 0.9 + v * 0.6, 1.6, 1.4, 0.25, 0.12); } }
  for (const s of [-1, 1]) { h.pipe(main, s * (X + 1.4), -Y - 4, 3.6, s * (X + 1.4), Y + 3, 3.6, 0.34, 10); for (let q = -Y; q < Y; q += 2.8) h.box(C.dark, s * (X + 1.4), q, 0, 0.18, 0.18, 3.6); }
  for (const [y, t, c] of [[-Y - 1.6, 0.24, main], [-Y - 2.3, 0.14, C.steel], [-Y - 2.8, 0.14, C.pale]]) h.pipe(c, -X - 5, y, 0.05, X + 5, y, 0.05, t, 8); for (let q = -X; q <= X; q += 4) h.box(C.dark, q, -Y - 2.1, -0.1, 0.24, 2.2, 0.5);
  if (id === 'dragon') for (const [q, w, z] of [[-9.6, 4.4, 1.5], [9.6, 4.4, 1.7]]) { h.box(C.steel, q, Y - 0.2, z, w, 0.12, 0.12); h.box(C.steel, q, Y - 0.2, z + 1.7, w, 0.12, 0.12); for (const s of [-1, 0, 1]) h.box(C.steel, q + s * w * 0.48, Y - 0.2, z, 0.12, 0.12, 1.8); h.box(C.plum, q - w * 0.22, Y - 0.22, z + 0.25, w * 0.34, 0.1, 1.3, 0, 0, 0.12); h.box(C.blue, q + w * 0.25, Y - 0.22, z + 0.35, w * 0.36, 0.1, 1.1, 0, 0, -0.07); }   // 불 꺼진 간판 틀
  if (hot) for (const [q, k] of [[-X * 0.62, 1], [-X * 0.62 + 1.42, 0.62], [X * 0.62, 0.9]]) if (id === 'furnace') { h.put(new THREE.CylinderGeometry(0.85 * k, 0.85 * k, 0.16, 20), C.rust, h.at(q, Y - 0.2, 2.4, 0, Math.PI / 2)); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; h.box(C.rust, q + Math.cos(a) * 0.92 * k, Y - 0.2, 2.4 + Math.sin(a) * 0.92 * k - 0.11 * k, 0.24 * k, 0.16, 0.22 * k, 0, 0, a); } h.put(new THREE.CylinderGeometry(0.24 * k, 0.24 * k, 0.3, 10), C.dark, h.at(q, Y - 0.26, 2.4, 0, Math.PI / 2)); }   // 멈춘 톱니
}

// ───────── 바닥: 이음매·얼룩·금·닳은 길. 그림 한 장을 바닥 재질에 섞는다(한 번에 그린다) ─────────
const PX = 64;
function paintFloor(cv, room, id) {
  const W = room.w, H = room.h, g = cv.getContext('2d'), r = lcg(11 + id.charCodeAt(0) + id.length * 97), X = (x) => (x + W / 2) * PX, Y = (y) => (H / 2 - y) * PX; g.clearRect(0, 0, cv.width, cv.height);
  const rect = (c, x0, y0, x1, y1) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * PX, (y1 - y0) * PX); }, line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w * PX; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }, D = (a) => `rgba(6,8,14,${a})`, P = (a) => `rgba(150,158,176,${a})`;
  const blot = (x, y, q, c, a) => { const f = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), q * PX); f.addColorStop(0, `rgba(${c},${a})`); f.addColorStop(0.6, `rgba(${c},${a * 0.6})`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.fillRect(X(x - q), Y(y + q), q * 2 * PX, q * 2 * PX); };
  const grate = (x0, y0, x1, y1) => { rect(D(0.75), x0, y0, x1, y1); const h = x1 - x0 > y1 - y0; for (let q = (h ? x0 : y0) + 0.1; q < (h ? x1 : y1); q += 0.2) rect(P(0.2), ...(h ? [q, y0 + 0.05, q + 0.07, y1 - 0.05] : [x0 + 0.05, q, x1 - 0.05, q + 0.07])); g.strokeStyle = P(0.28); g.lineWidth = 3; g.strokeRect(X(x0), Y(y1), (x1 - x0) * PX, (y1 - y0) * PX); };
  const plate = (x0, y0, x1, y1, a = 0.16) => { rect(`rgba(110,120,140,${a})`, x0, y0, x1, y1); g.strokeStyle = D(0.6); g.lineWidth = 3; g.strokeRect(X(x0), Y(y1), (x1 - x0) * PX, (y1 - y0) * PX); for (const x of [x0 + 0.14, x1 - 0.14]) for (const y of [y0 + 0.14, y1 - 0.14]) { g.fillStyle = D(0.7); g.beginPath(); g.arc(X(x), Y(y), 4, 0, 7); g.fill(); } };
  const metal = id === '열' || id === 'furnace', s = metal ? 2 : 4;
  // 판 하나하나의 밝기가 조금씩 다르고, 사이에 이음매가 있다
  for (let x = -W / 2; x < W / 2; x += s) for (let y = -H / 2; y < H / 2; y += s) { const v = r(); rect(v < 0.5 ? D(v * 0.3) : P((v - 0.5) * 0.14), x, y, Math.min(W / 2, x + s), Math.min(H / 2, y + s)); if (metal) for (const [a, b] of [[0.12, 0.12], [s - 0.12, 0.12], [0.12, s - 0.12], [s - 0.12, s - 0.12]]) { g.fillStyle = P(0.22); g.beginPath(); g.arc(X(x + a), Y(y + b), 3, 0, 7); g.fill(); } }
  for (let x = -W / 2 + s; x < W / 2; x += s) { line(D(0.55), 0.05, [x, -H / 2], [x, H / 2]); line(P(0.1), 0.02, [x + 0.04, -H / 2], [x + 0.04, H / 2]); } for (let y = -H / 2 + s; y < H / 2; y += s) { line(D(0.55), 0.05, [-W / 2, y], [W / 2, y]); line(P(0.1), 0.02, [-W / 2, y - 0.04], [W / 2, y - 0.04]); }
  for (let i = 0; i < 46; i++) blot((r() - 0.5) * W, (r() - 0.5) * H, 0.4 + r() * 1.9, metal ? '10,8,8' : '8,12,20', 0.14 + r() * 0.26);
  // 금: 가운데로 갈수록 드물다
  for (let i = 0; i < 20; i++) { let x = (r() - 0.5) * W, y = (r() - 0.5) * H, a = r() * 6.3; if (Math.hypot(x, y) < 3) continue; const L = [[x, y]]; for (let k = 0; k < 5 + r() * 7; k++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 0.4; y += Math.sin(a) * 0.4; L.push([x, y]); if (r() < 0.25) line(D(0.5), 0.02, [x, y], [x + Math.cos(a + 1) * 0.5, y + Math.sin(a + 1) * 0.5]); } line(D(0.65), 0.035, ...L); }
  for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * W, y = (r() - 0.5) * H, a = r() * 3.14, l = 0.3 + r() * 1.4; line(P(0.06 + r() * 0.1), 0.02, [x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]); }   // 긁힌 자국
  // 문에서 안으로 난 닳은 길과 문턱의 빗금(빛바랜 회백색: 노란 예고와 헷갈리지 않게)
  for (const [gx, gy] of room.gates) { const nx = -Math.sign(gx), ny = -Math.sign(gy); for (let k = 0; k < 7; k++) blot(gx + nx * (0.8 + k), gy + ny * (0.8 + k), 2.1, '120,126,140', 0.06); for (let q = -2.4; q < 2.4; q += 0.48) { g.fillStyle = 'rgba(150,146,132,.3)'; g.beginPath(); for (const [i, [u, v]] of [[q, 0.55], [q + 0.24, 0.55], [q + 0.44, 1.05], [q + 0.2, 1.05]].entries()) { const x = gx ? gx + nx * v : gx + u, y = gx ? u : gy + ny * v; i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); } g.fill(); } }
  // 장소마다 다른 바닥
  const wx = W / 2, hy = H / 2;
  if (id === '전기') { for (const y of [-hy + 2.6, hy - 2.6]) { rect(D(0.5), -wx + 2, y - 0.28, wx - 2, y + 0.28); for (let x = -wx + 2; x < wx - 2; x += 1.5) plate(x + 0.03, y - 0.26, x + 1.47, y + 0.26, 0.2); } for (const [x, y] of [[-4, 0], [4, 0], [0, -6]]) plate(x - 0.7, y - 0.7, x + 0.7, y + 0.7); }
  if (id === '물') { for (const x of [-wx + 3, wx - 3]) grate(x - 0.3, -hy + 1.5, x + 0.3, hy - 1.5); for (const y of [-hy + 2, hy - 2]) grate(-wx + 3.4, y - 0.25, wx - 3.4, y + 0.25); for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * W * 0.9, y = (r() - 0.5) * H * 0.9; for (let k = 0; k < 7; k++) blot(x + (r() - 0.5) * 2.2, y + (r() - 0.5) * 1.3, 0.35 + r() * 0.7, '6,14,30', 0.42); for (let k = 0; k < 4; k++) { const u = x + (r() - 0.5) * 1.8, v = y + (r() - 0.5); line(P(0.12), 0.025, [u, v], [u + 0.3 + r() * 0.5, v + 0.03]); } } }   // 젖은 자리: 또렷한 테두리를 두지 않아 장판·예고와 헷갈리지 않는다
  if (id === '열') { for (const y of [-1.1, 1.1]) line(P(0.22), 0.12, [-wx, y], [wx, y]); for (let x = -wx + 0.5; x < wx; x += 1) rect(D(0.35), x, -1.5, x + 0.26, 1.5); grate(-4, -8.6, 4, -7.8); grate(-4, 7.6, 4, 8.4); }   // 짐수레 길
  if (id === '바이러스') { for (let x = -wx + 1; x < wx; x += 1.73) for (let y = -hy + 1, k = 0; y < hy; y += 1.5, k++) { g.strokeStyle = P(0.075); g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](X(x + (k % 2) * 0.865 + Math.cos(a)), Y(y + Math.sin(a))); } g.stroke(); } for (const [a, b, c] of [[-wx + 2, hy - 2, -5], [wx - 2, hy - 2, 5], [wx - 2, -hy + 2, 6]]) { const p = [[a, b]]; for (let i = 1; i < 8; i++) p.push([a + (c - a) * i / 8 + Math.sin(i * 1.7) * 0.5, b - Math.sign(b) * i * 0.35]); line(D(0.75), 0.16, ...p); line(P(0.12), 0.04, ...p); } }   // 육각 타일과 끌린 호스
  if (id === 'dragon') { g.strokeStyle = P(0.09); for (const [q, w] of [[9.3, 0.3], [6, 0.12], [5.6, 0.05]]) { g.lineWidth = w * PX; for (let i = 0; i < 14; i++) { if (r() < 0.25) continue; g.beginPath(); g.arc(X(0), Y(0), q * PX, i * 0.449, i * 0.449 + 0.38); g.stroke(); } } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; plate(Math.cos(a) * 7.6 - 0.5, Math.sin(a) * 7.6 - 0.5, Math.cos(a) * 7.6 + 0.5, Math.sin(a) * 7.6 + 0.5, 0.14); } for (let i = 0; i < 150; i++) { const x = (r() - 0.5) * W, y = (r() - 0.5) * H; if (Math.hypot(x / wx, y / hy) < 0.7) continue; g.fillStyle = ['rgba(120,110,150,.4)', 'rgba(100,130,160,.4)', P(0.3)][i % 3]; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x + r() * 0.24), Y(y + r() * 0.2)); g.lineTo(X(x + r() * 0.2), Y(y - r() * 0.2)); g.fill(); } }   // 간판이 서 있던 자리와 깨진 유리
  if (id === 'furnace') { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.save(); g.translate(X(0), Y(0)); g.rotate(a); g.fillStyle = D(0.7); g.fillRect(4.6 * PX, -0.35 * PX, 6 * PX, 0.7 * PX); g.fillStyle = P(0.2); for (let q = 4.7; q < 10.5; q += 0.24) g.fillRect(q * PX, -0.3 * PX, 0.08 * PX, 0.6 * PX); g.restore(); } g.strokeStyle = D(0.6); g.lineWidth = 0.28 * PX; g.beginPath(); g.arc(X(0), Y(0), 4.3 * PX, 0, 7); g.stroke(); g.strokeStyle = P(0.18); g.lineWidth = 0.05 * PX; for (const q of [4.12, 4.48]) { g.beginPath(); g.arc(X(0), Y(0), q * PX, 0, 7); g.stroke(); } for (let i = 0; i < 16; i++) blot((r() - 0.5) * 9, (r() - 0.5) * 9, 1 + r() * 1.4, '14,9,8', 0.3); }   // 쇳물이 흐르던 홈
  // 벽·기둥·설비 밑의 그늘: 물건이 바닥에 놓여 보이게
  for (const [x0, y0, x1, y1, dx, dy] of [[-wx, hy - 1.6, wx, hy, 0, 1], [-wx, -hy, wx, -hy + 1.2, 0, -1], [wx - 1.6, -hy, wx, hy, 1, 0], [-wx, -hy, -wx + 1.6, hy, -1, 0]]) { const f = g.createLinearGradient(X(dx > 0 ? x1 : dx < 0 ? x0 : 0), Y(dy > 0 ? y1 : dy < 0 ? y0 : 0), X(dx > 0 ? x0 : dx < 0 ? x1 : 0), Y(dy > 0 ? y0 : dy < 0 ? y1 : 0)); f.addColorStop(0, D(0.6)); f.addColorStop(1, D(0)); g.fillStyle = f; g.fillRect(X(x0), Y(y1), (x1 - x0) * PX, (y1 - y0) * PX); }
  g.save(); g.shadowColor = '#04060c'; g.shadowBlur = 36; g.fillStyle = D(0.7); for (const [x, y] of room.pillars) g.fillRect(X(x - 1.15), Y(y + 1.15), 2.3 * PX, 2.3 * PX); for (const [x0, y0, x1, y1] of room.slots) g.fillRect(X(x0 + 0.1), Y(y1 - 0.1), (x1 - x0 - 0.2) * PX, (y1 - y0 - 0.2) * PX); g.restore();
}

/** 방 하나의 세부. ids = 모습 이름들(폭주: 속성 넷, 보스전: 보스 이름). show(id) 로 그 모습만 보인다 */
export class RoomSet {
  constructor(G, room, ids, floorM) {
    this.G = G; this.room = room; this.sets = {}; this.id = '';
    for (const id of ids) { const g = (this.sets[id] = new THREE.Group()), h = new Heap(), r = lcg(id.charCodeAt(0) * 31 + id.length); shell(h, r, room, id); for (const q of room.slots) KIT[id](h, r, q, q[1] < 0 && q[1] <= -room.h / 2); h.build(g); G.add(g); }
    const cv = (this.cv = document.createElement('canvas')); cv.width = room.w * PX; cv.height = room.h * PX; this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mixInto(floorM);
    this.show(ids[0]);
  }
  // 바닥 그림을 바닥 재질 안에서 섞는다. 존재 이유: 투명한 판으로 위에 덮으면 화면을 거의 채우는 바닥의 빛을 두 번 셈한다(방을 꾸민 뒤 한 장 그리는 값의 1할이 이것이었다. 2026-12-31 잰 값)
  mixInto(m) {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), size = new THREE.Vector2(this.room.w, this.room.h); m.customProgramCacheKey = () => key() + 'roomfloor';
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r); sh.uniforms.uRoomPic = { value: this.tex }; sh.uniforms.uRoomSize = { value: size };
      sh.vertexShader = 'uniform vec2 uRoomSize; varying vec2 vRoomUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoomUv = vec2(position.x, -position.z) / uRoomSize + 0.5;');
      sh.fragmentShader = 'uniform sampler2D uRoomPic; varying vec2 vRoomUv;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nvec4 roomPic = texture2D(uRoomPic, vRoomUv); diffuseColor.rgb = mix(diffuseColor.rgb, roomPic.rgb, roomPic.a);');
    }; m.needsUpdate = true;
  }
  show(id) { if (!this.sets[id]) id = Object.keys(this.sets)[0]; if (id === this.id) return; this.id = id; for (const k in this.sets) this.sets[k].visible = k === id; paintFloor(this.cv, this.room, id); this.tex.needsUpdate = true; }
}
