// 건물 안(FLD-06): 들어간 건물의 바닥·벽·가구를 그 가게답게 짓는다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 문틈으로는 불 켜진 가게가 보이는데 들어가면 길바닥과 바깥벽 뒷면이 나와 딴 곳 같았다(사용자 2026-12-22 "입구랑 안에랑 너무 다르고").
//   그래서 문이 달린 가게 앞면의 종류(city.json look)로 문틈 색·바닥·벽·가구를 한 벌로 맞춘다. 벽 자리와 가구 자리는 땅 자료 그대로라 보이는 것 = 부딪히는 것.
// 방법: 건물 벽을 위에서 내려다본 윤곽(mask)을 들어갈 때 한 번 그린다. 도시 그림은 윤곽 밖을 지우고, 안쪽을 보는 벽면에만 실내 벽 그림을 입힌다(view.js patchCut).
import * as THREE from 'three';

// 바닥·벽은 어둑한 중간 밝기로 둔다(흰 바닥은 눈이 부시다 — 사용자 2026-12-19). light = 문틈과 천장 등의 색
export const LOOKS = {
  shelf: { floor: ['tile', '#59656b', '#4c575d'], wall: '#6d7d85', trim: '#2c353a', light: '#cfeaff', furn: 1.45 },
  cafe: { floor: ['wood', '#6b4a30', '#5a3d27'], wall: '#7d6148', trim: '#33241a', light: '#ffd29a', furn: 0.8 },
  bar: { floor: ['wood', '#55352a', '#472b22'], wall: '#6b4038', trim: '#2a1714', light: '#ffb070', furn: 1.05 },
  clinic: { floor: ['tile', '#54706d', '#49625f'], wall: '#7b9b97', trim: '#2b4340', light: '#b6fff0', furn: 1 },
  arcade: { floor: ['carpet', '#352a55', '#43346b'], wall: '#4a3a70', trim: '#1d1633', light: '#d9a0ff', furn: 1.6 },
  repair: { floor: ['conc', '#56524c', '#4b4842'], wall: '#6e665b', trim: '#2c2822', light: '#ffd8a0', furn: 1.05 },
  garage: { floor: ['conc', '#4d5052', '#434648'], wall: '#5f6468', trim: '#26292b', light: '#ffe2b0', furn: 1.15 },
  lobby: { floor: ['tile', '#64594c', '#574d42'], wall: '#7f6f5b', trim: '#352c22', light: '#ffdcae', furn: 0.6 },
  plain: { floor: ['tile', '#54524f', '#494745'], wall: '#686460', trim: '#2a2826', light: '#ffe0b8', furn: 0.7 },
};
const PX = 5, MAX = 2048, WALL_W = 6, WALL_H = 3.2;       // 윤곽 1 m 의 칸 수, 바닥 그림 한 변 최대(px), 벽 그림 한 장의 폭·높이(m)
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const rnd = (k) => { let s = k * 2654435761 >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); };
const GOODS = ['#b05c46', '#bca05c', '#608468', '#5c7496', '#c4beb0', '#96607a', '#464a50'];

export class Room {
  constructor(view) {
    this.view = view; this.id = -1; this.G = new THREE.Group(); view.scene.add(this.G); this.walls = {};
    this.uni = { uMask: { value: null }, uMaskAt: { value: new THREE.Vector4(0, 0, 1, 1) }, uWallT: { value: null }, uEdge: { value: new THREE.Color() } };
  }
  // 들어간 건물이 바뀌면 다시 짓는다. id = 건물 번호(밖이면 -1)
  enter(id, city, occ, h) {
    if (id === this.id) return; this.id = id;
    this.G.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { if (!m.map?.userData.keep) m.map?.dispose(); m.dispose(); } } }); this.G.clear(); this.uni.uMask.value?.dispose(); this.uni.uMask.value = null;
    if (id < 0) return;
    const b = city.buildings[id], L = LOOKS[b.look] || LOOKS.plain, x0 = b.box[0] - city.half - 3, y0 = b.box[1] - city.half - 3, w = b.box[2] - b.box[0] + 7, d = b.box[3] - b.box[1] + 7;
    const { mask, wall } = this.outline(city, occ, id, x0, y0, w, d), furn = this.furniture(city, x0, y0, w, d, mask, wall);
    this.uni.uMask.value = this.maskTex(mask, w * PX, d * PX); this.uni.uMaskAt.value.set(x0, -(y0 + d), 1 / w, 1 / d);
    this.uni.uWallT.value = this.walls[b.look] ||= wallTex(b.look, L); this.uni.uEdge.value.set(L.trim).convertLinearToSRGB();
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(this.floor(b, L, x0, y0, w, d, mask, furn)), alphaTest: 0.5 })); f.position.set(x0 + w / 2, h, -(y0 + d / 2)); this.G.add(f);
    // 천장: 뒤따라가는 시점에서 벽 위로 까만 하늘이 보이지 않게. 아래에서만 보인다(위에서 내려다보면 없는 것과 같다)
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(this.ceiling(L, w, d, mask)), alphaTest: 0.5 })); c.position.set(x0 + w / 2, WALL_H, -(y0 + d / 2)); this.G.add(c);
    for (const [fx, fy, fw, fd] of furn) this.G.add(piece(b.look, L, fx, fy, fw, fd, h));
  }
  // 벽을 허리 높이에서 자른 윤곽선을 그리고, 건물 안 칸에서 번져 나가 안쪽을 칠한다. 땅 자료의 벽 칸 밖으로는 번지지 않는다
  outline(city, occ, id, x0, y0, w, d) {
    const W = w * PX, H = d * PX, wall = new Uint8Array(W * H), mask = new Uint8Array(W * H), ids = new Set([id + 1]), q = [], CUT = 1.2;
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) { const o = occ.owner(x0 + x + 0.5, y0 + y + 0.5, 99); if (o) ids.add(o); }
    for (const { o, at, w: p, all: ix } of occ.parts) {
      if (!/^(fac_|conc|skel)/.test(o.material.name || o.name)) continue;
      for (const k of ids) for (let t = at[k] * 3; t < at[k + 1] * 3; t += 3) {
        const c = []; for (let e = 0; e < 3; e++) { const a = ix[t + e] * 3, z = ix[t + (e + 1) % 3] * 3, u = p[a + 1] - CUT, v = p[z + 1] - CUT; if (u < 0 === v < 0) continue; const s = u / (u - v); c.push([(p[a] + (p[z] - p[a]) * s - x0) * PX, (-(p[a + 2] + (p[z + 2] - p[a + 2]) * s) - y0) * PX]); }
        if (c.length < 2) continue; const n = Math.ceil(Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) * 2) + 1;
        for (let i = 0; i <= n; i++) { const X = Math.floor(c[0][0] + (c[1][0] - c[0][0]) * i / n), Y = Math.floor(c[0][1] + (c[1][1] - c[0][1]) * i / n); if (X >= 0 && Y >= 0 && X < W && Y < H) wall[Y * W + X] = 1; }
      }
    }
    const land = (X, Y) => city.at(x0 + (X + 0.5) / PX, y0 + (Y + 0.5) / PX), b = city.buildings[id];
    const deep = (x, y) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([i, j]) => city.at(x + i, y + j) === id + 2);   // 문 자리처럼 벽을 뚫은 칸에서 시작하면 밖으로 샌다
    seed: for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) if (deep(x0 + x + 0.5, y0 + y + 0.5)) { const i = Math.floor((y + 0.5) * PX) * W + Math.floor((x + 0.5) * PX); if (!wall[i]) { mask[i] = 1; q.push(i); break seed; } }
    while (q.length) { const i = q.pop(), X = i % W, Y = (i - X) / W; for (const [j, ok] of [[i - 1, X > 0], [i + 1, X < W - 1], [i - W, Y > 0], [i + W, Y < H - 1]]) if (ok && !mask[j] && !wall[j] && land(j % W, Math.floor(j / W)) !== 0) { mask[j] = 1; q.push(j); } }
    if (mask.reduce((a, v) => a + v, 0) < b.area * PX * PX * 0.5) for (let i = 0; i < mask.length; i++) if (land(i % W, Math.floor(i / W)) === id + 2) mask[i] = 1;   // 윤곽을 못 채우면 땅 자료의 칸으로 대신한다
    return { mask, wall };
  }
  maskTex(mask, W, H) {      // R = 안, G = 안에서 벽 두께(0.6 m)까지
    const px = new Uint8Array(W * H * 4), R = 3; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { const at = ((H - 1 - y) * W + x) * 4; px[at] = 255; if (x && x < W - 1 && y && y < H - 1 && mask[y * W + x - 1] && mask[y * W + x + 1] && mask[(y - 1) * W + x] && mask[(y + 1) * W + x]) { px[at + 1] = 255; continue; } for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = x + i, Y = H - 1 - y + j; if (X >= 0 && Y >= 0 && X < W && Y < H) px[(Y * W + X) * 4 + 1] = 255; } }
    const t = new THREE.DataTexture(px, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  // 가구: 안쪽에 있는 못 지나가는 칸 가운데 벽이 지나지 않는 칸. 이어진 칸을 네모로 묶는다 [x, y, 폭, 깊이]
  furniture(city, x0, y0, w, d, mask, wall) {
    const W = w * PX, on = new Uint8Array(w * d), out = [];
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) { if (city.at(x0 + x + 0.5, y0 + y + 0.5) !== 1) continue; let ok = 1; for (let j = 0; j < PX && ok; j++) for (let i = 0; i < PX; i++) { const k = (y * PX + j) * W + x * PX + i; if (wall[k] || !mask[k]) { ok = 0; break; } } on[y * w + x] = ok; }
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) { let a = 1, c = 1; while (x + a < w && on[y * w + x + a]) a++; for (; y + c < d; c++) { let full = 1; for (let i = 0; i < a; i++) if (!on[(y + c) * w + x + i]) full = 0; if (!full) break; } for (let j = 0; j < c; j++) on.fill(0, (y + j) * w + x, (y + j) * w + x + a); out.push([x0 + x, y0 + y, a, c]); }
    return out;
  }
  // 바닥 그림: 무늬 + 천장 등이 떨어뜨린 빛 + 벽·가구 둘레의 그늘 + 문에서 들어오는 길
  ceiling(L, w, d, mask) {   // 바닥에 떨어지는 빛 자리(7 m 마다) 위에 긴 등. 판을 뒤집어 붙이므로 위아래를 바꿔 그린다
    const k = 10, cv = canvas(w * k, d * k), g = cv.getContext('2d'), m = canvas(w * PX, d * PX), mg = m.getContext('2d'), im = mg.createImageData(m.width, m.height);
    g.fillStyle = L.trim; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i <= w; i += 2) g.fillRect(i * k, 0, 1, cv.height); for (let i = 0; i <= d; i += 2) g.fillRect(0, i * k, cv.width, 1);
    for (let y = 5; y < d; y += 7) for (let x = 5; x < w; x += 7) { const X = x * k, Y = cv.height - y * k, q = g.createRadialGradient(X, Y, 0, X, Y, 2.6 * k); q.addColorStop(0, L.light); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.3; g.fillStyle = q; g.fillRect(X - 3 * k, Y - 3 * k, 6 * k, 6 * k); g.globalAlpha = 1; g.fillStyle = L.light; g.fillRect(X - 1.1 * k, Y - 0.16 * k, 2.2 * k, 0.32 * k); }
    for (let i = 0; i < mask.length; i++) im.data[i * 4 + 3] = mask[i] ? 255 : 0; mg.putImageData(im, 0, 0); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = false; g.drawImage(m, 0, 0, cv.width, cv.height); return cv;
  }
  floor(b, L, x0, y0, w, d, mask, furn) {
    const k = Math.min(24, MAX / Math.max(w, d)), cv = canvas(Math.round(w * k), Math.round(d * k)), g = cv.getContext('2d'), R = rnd(b.id + 7), [kind, c0, c1] = L.floor, X = (x) => (x - x0) * k, Y = (y) => cv.height - (y - y0) * k;
    g.fillStyle = c0; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = c1;
    if (kind === 'tile') { for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) if ((x + y) % 2) g.fillRect(x * k, y * k, k, k); g.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i <= w; i++) g.fillRect(i * k, 0, 1, cv.height); for (let i = 0; i <= d; i++) g.fillRect(0, i * k, cv.width, 1); }
    else if (kind === 'wood') for (let y = 0; y < d * 4; y++) { for (let x = -R() * 3; x < w; x += 3) { g.globalAlpha = R(); g.fillRect(x * k, y * k / 4, 3 * k - 1, k / 4 - 1); } g.globalAlpha = 0.35; g.fillStyle = '#1a0f08'; g.fillRect(0, y * k / 4, cv.width, 1); g.fillStyle = c1; g.globalAlpha = 1; }
    else if (kind === 'carpet') for (let y = 0; y < d; y++) for (let x = (y % 2) * 1; x < w; x += 2) { g.beginPath(); g.moveTo((x + 0.5) * k, y * k); g.lineTo((x + 1) * k, (y + 0.5) * k); g.lineTo((x + 0.5) * k, (y + 1) * k); g.lineTo(x * k, (y + 0.5) * k); g.fill(); }
    else { for (let i = 0; i < w * d / 5; i++) { g.globalAlpha = 0.25 * R(); g.beginPath(); g.ellipse(R() * cv.width, R() * cv.height, (0.4 + R() * 1.4) * k, (0.3 + R()) * k, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i <= w; i += 4) g.fillRect(i * k, 0, 1.5, cv.height); for (let i = 0; i <= d; i += 4) g.fillRect(0, i * k, cv.width, 1.5); }
    const pool = (x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'lighter';
    for (let y = 5; y < d; y += 7) for (let x = 5; x < w; x += 7) pool(x * k, y * k, 5.2 * k, L.light, 0.34);
    for (const o of b.doors) pool(X(o[0] - o[2] * 1.8), Y(o[1] - o[3] * 1.8), 3.6 * k, L.light, 0.4);
    g.globalCompositeOperation = 'source-over';
    for (const [fx, fy, fw, fd] of furn) { g.fillStyle = 'rgba(0,0,0,.4)'; g.filter = `blur(${Math.round(k * 0.25)}px)`; g.fillRect(X(fx - 0.2), Y(fy + fd + 0.1), (fw + 0.4) * k, (fd + 0.4) * k); g.filter = 'none'; }
    // 윤곽대로 오려 내고, 벽 밑은 어둡게
    const m = canvas(w * PX, d * PX), mg = m.getContext('2d'), im = mg.createImageData(m.width, m.height); for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) im.data[((m.height - 1 - y) * m.width + x) * 4 + 3] = mask[y * m.width + x] ? 255 : 0; mg.putImageData(im, 0, 0);
    const ao = canvas(cv.width, cv.height), ag = ao.getContext('2d'); ag.fillStyle = '#000'; ag.fillRect(0, 0, ao.width, ao.height); ag.globalCompositeOperation = 'destination-out'; ag.filter = `blur(${Math.round(k * 0.5)}px)`; ag.drawImage(m, 0, 0, ao.width, ao.height);
    g.globalAlpha = 0.75; g.drawImage(ao, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; const fat = canvas(cv.width, cv.height), fg = fat.getContext('2d'); for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) fg.drawImage(m, i * k * 0.3, j * k * 0.3, cv.width, cv.height); g.drawImage(fat, 0, 0); g.globalCompositeOperation = 'source-over';
    return cv;
  }
}
// 실내 벽 한 장(6 m × 3.2 m): 가게 종류마다 벽을 따라 놓인 것까지 그린다
function wallTex(look, L) {
  const K = 80, cv = canvas(WALL_W * K, WALL_H * K), g = cv.getContext('2d'), R = rnd(look.length * 31 + look.charCodeAt(0)), W = cv.width, H = cv.height, box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x * K, H - (y + h) * K, w * K, h * K); };
  const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, L.wall); l.addColorStop(1, L.trim); g.fillStyle = l; g.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) box('rgba(0,0,0,.22)', i, 0, 0.03, WALL_H);
  const shelf = (x, w, rows, top) => { box(L.trim, x, 0.2, w, top); for (let r = 0; r < rows; r++) { const y = 0.3 + r * (top - 0.15) / rows; for (let i = x + 0.05; i < x + w - 0.12;) { const s = 0.06 + R() * 0.12; box(GOODS[Math.floor(R() * GOODS.length)], i, y, s, 0.14 + R() * 0.2); i += s + 0.015; } box(L.wall, x, y - 0.05, w, 0.05); box('rgba(255,255,255,.35)', x, y - 0.01, w, 0.012); } };
  if (look === 'shelf') { shelf(0.1, 3.8, 5, 2.2); box('#11181c', 4.1, 0.2, 1.8, 2.2); box('#a9d8ec', 4.2, 0.4, 0.75, 1.85); box('#a9d8ec', 5.05, 0.4, 0.75, 1.85); for (let r = 0; r < 5; r++) for (let i = 0; i < 12; i++) box(GOODS[Math.floor(R() * 7)], 4.24 + i * 0.13 + (i > 5 ? 0.08 : 0), 0.45 + r * 0.36, 0.09, 0.25); }
  else if (look === 'bar') { shelf(0.3, 3.2, 3, 2.1); box('#1b0e0c', 3.9, 0.9, 1.6, 1.3); box('#e07a4a', 4, 1, 1.4, 1.1); box('#5a1a16', 4.1, 1.1, 1.2, 0.9); }
  else if (look === 'cafe') { box('#4a3322', 0, 0.2, 6, 1); for (let i = 0; i < 12; i++) box('#5d422d', i * 0.5 + 0.04, 0.25, 0.42, 0.9); for (const x of [0.6, 2.6, 4.6]) { box('#2a1c12', x, 1.5, 0.9, 0.7); box('#c89a62', x + 0.06, 1.56, 0.78, 0.58); } }
  else if (look === 'clinic') { box('#a9c8c3', 0.2, 0.2, 2.6, 0.9); box('#c4dedb', 0.2, 1.6, 2.6, 0.7); for (let i = 0; i < 4; i++) { box('#6f918c', 0.2 + i * 0.65, 0.25, 0.02, 0.8); box('#6f918c', 0.2 + i * 0.65, 1.65, 0.02, 0.6); } box('#d8f6f0', 3.8, 1.3, 1, 1); box('#1c8a78', 4.2, 1.42, 0.2, 0.76); box('#1c8a78', 3.92, 1.7, 0.76, 0.2); }
  else if (look === 'arcade') { for (let i = 0; i < 6; i++) { const c = ['#ff5cc8', '#5ce6ff', '#ffd25c', '#8c6cff', '#5cffa8', '#ff7c5c'][i]; box('#120c22', i + 0.08, 0.1, 0.84, 1.9); box(c, i + 0.16, 1.1, 0.68, 0.5); box('#120c22', i + 0.22, 1.16, 0.56, 0.38); box(c, i + 0.3, 1.24, 0.2 + R() * 0.2, 0.2); box(c, i + 0.12, 1.78, 0.76, 0.14); } }
  else if (look === 'repair') { box('#3a342c', 0.2, 1.1, 3.6, 1.3); for (let i = 0; i < 26; i++) box(['#8a8f92', '#b0763c', '#5b7f86'][i % 3], 0.35 + (i % 13) * 0.26, 1.3 + Math.floor(i / 13) * 0.55, 0.07, 0.2 + R() * 0.2); box('#4a4238', 0.2, 0.2, 3.6, 0.75); shelf(4.1, 1.7, 4, 2.1); }
  else if (look === 'garage') { for (let i = 0; i < 9; i++) box(i % 2 ? '#51565a' : '#585e62', 0.2, 0.2 + i * 0.25, 3.4, 0.24); box('#c9a23a', 0.2, 0.2, 3.4, 0.14); box('#7a4a34', 4.2, 0, 0.12, WALL_H); box('#7a4a34', 4.5, 0, 0.08, WALL_H); box('#8a3a30', 5, 1, 0.5, 0.7); }
  else if (look === 'lobby') { for (let i = 0; i < 6; i++) { box('#6a5a46', i + 0.12, 0.3, 0.76, 2.4); } for (const x of [1, 3, 5]) { box(L.light, x - 0.06, 1.7, 0.12, 0.5); const q = g.createRadialGradient(x * K, H - 1.95 * K, 0, x * K, H - 1.95 * K, 70); q.addColorStop(0, 'rgba(255,220,170,.6)'); q.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); } }
  else { box('rgba(0,0,0,.18)', 0, 0.2, 6, 0.9); box('#3a3d40', 2.2, 0.1, 1, 2.1); box('#585d61', 2.28, 0.1, 0.84, 2.02); box('#d8c9a0', 3, 1, 0.05, 0.16); box('#8b7a5c', 4.4, 1.3, 0.8, 0.6); }
  box(L.trim, 0, 0, 6, 0.2); box(L.light, 0, WALL_H - 0.06, 6, 0.06);
  const t = tex(cv); t.wrapS = THREE.RepeatWrapping; return t;
}
// 문틈으로 들여다보이는 방(밖에서 볼 때): 문 자리 네모 안에 폭 6 m·깊이 5 m 방을 눈길을 따라 그려, 걸어가며 보면 안쪽 벽이 옆으로 밀려 보인다.
// 왜: 전에는 어느 문이나 똑같은 빈 복도 그림이라 들어가면 딴 곳 같았다. 벽 그림은 들어갔을 때의 벽(wallTex)과 같은 것을 쓴다
export function peekMat() {
  const keys = Object.keys(LOOKS), cv = canvas(240 * 3, 128 * 3), g = cv.getContext('2d');
  keys.forEach((k, i) => { const t = wallTex(k, LOOKS[k]); g.drawImage(t.image, (i % 3) * 240, Math.floor(i / 3) * 128, 240, 128); });
  const map = tex(cv); map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  const floors = keys.map((k) => new THREE.Color(LOOKS[k].floor[1])), lights = keys.map((k) => new THREE.Color(LOOKS[k].light));
  return new THREE.ShaderMaterial({ name: 'peek', uniforms: { uMap: { value: map }, uFloor: { value: floors }, uLight: { value: lights } },
    vertexShader: `attribute vec2 aLook; varying vec3 vP, vE; varying vec2 vL;
      void main() { vP = position; vL = aLook; vec4 w = instanceMatrix * vec4(position, 1.0); vE = transpose(mat3(instanceMatrix)) * (cameraPosition - instanceMatrix[3].xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uFloor[9], uLight[9]; varying vec3 vP, vE; varying vec2 vL;
      vec3 wall(vec2 q, float i) { q = clamp(vec2(fract(q.x), q.y), vec2(0.004, 0.008), vec2(0.996, 0.992)); return texture2D(uMap, vec2((mod(i, 3.0) + q.x) / 3.0, 1.0 - (floor(i / 3.0) + 1.0 - q.y) / 3.0)).rgb; }
      void main() {
        const float W = 3.0, H = 3.2, D = 5.0; float i = floor(vL.x + 0.5); vec3 d = normalize(vP - vE), p = vec3(vP.xy, 0.0), li = uLight[int(i)], c;
        float tx = ((d.x > 0.0 ? W : -W) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ty = ((d.y > 0.0 ? H : 0.0) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), tz = -D / min(d.z, -1e-3), t = min(min(abs(tx), abs(ty)), tz); vec3 q = p + d * t;
        float deep = clamp(-q.z / D, 0.0, 1.0), lamp = 0.45 + 0.75 * smoothstep(0.0, 0.75, deep);
        if (t == tz) c = wall(vec2(q.x / 6.0 + 0.5, q.y / H), i) * 1.15;
        else if (t == abs(tx)) c = wall(vec2(-q.z / 6.0, q.y / H), i) * 0.85;
        else if (d.y > 0.0) { float s = step(abs(q.x), 1.1) * step(abs(fract(-q.z / 2.5) - 0.5), 0.12); c = mix(li * 0.10, li * 1.3, s); }
        else { vec2 e = abs(fract(q.xz / 1.2) - 0.5); c = uFloor[int(i)] * (1.0 - 0.35 * step(0.475, max(e.x, e.y))) * 1.35 + li * 0.10 * exp(-3.0 * abs(deep - 0.55)); }
        c *= mix(vec3(1.0), li, 0.45) * lamp * (t == tz || t == abs(tx) ? 0.75 + 0.35 * q.y / H : 1.0);
        gl_FragColor = vec4(c * vL.y, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
// 가구 하나. 높이는 러너가 가려지지 않게 낮게
const sideT = {};
function piece(look, L, x, y, w, d, h) {
  const H = L.furn, t = (sideT[look] ||= (() => { const cv = canvas(128, 128), g = cv.getContext('2d'), R = rnd(look.length + 5), box = (c, a, b, u, v) => { g.fillStyle = c; g.fillRect(a, b, u, v); }; box(L.trim, 0, 0, 128, 128);
    if (look === 'shelf' || look === 'repair' || look === 'bar') for (let r = 0; r < 4; r++) { for (let i = 3; i < 120;) { const s = 6 + R() * 12; box(GOODS[Math.floor(R() * 7)], i, r * 32 + 8 + R() * 8, s, 22); i += s + 2; } box(L.wall, 0, r * 32 + 28, 128, 4); }
    else if (look === 'arcade') { box('#0f0a1e', 6, 0, 116, 128); box('#5ce6ff', 20, 16, 88, 48); box('#150d2a', 26, 22, 76, 36); box('#ff5cc8', 34, 30, 30, 18); box('#ffd25c', 20, 78, 88, 6); }
    else if (look === 'garage') { box('#6b5236', 0, 0, 128, 128); for (let i = 0; i < 4; i++) box('#51401f', 0, i * 32, 128, 3); box('#51401f', 0, 0, 8, 128); box('#51401f', 120, 0, 8, 128); }
    else { box(L.wall, 4, 4, 120, 120); box(L.trim, 62, 4, 3, 120); box(L.light, 0, 0, 128, 5); }
    const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); const m = tex(cv); m.userData.keep = true; m.wrapS = THREE.RepeatWrapping; return m; })());
  const geo = new THREE.BoxGeometry(w - 0.1, H, d - 0.1), uv = geo.attributes.uv; for (let f = 0; f < 6; f++) { const n = f < 2 ? d : w; if (f === 2 || f === 3) continue; for (let i = 0; i < 4; i++) uv.setX(f * 4 + i, uv.getX(f * 4 + i) * n); }
  const s = (k) => new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k) }), top = new THREE.MeshBasicMaterial({ color: new THREE.Color(L.wall).multiplyScalar(1.15) }), a = s(0.75), b = s(0.95), m = new THREE.Mesh(geo, [a, a, top, top, b, b]);
  m.position.set(x + w / 2, h + H / 2, -(y + d / 2)); return m;
}
