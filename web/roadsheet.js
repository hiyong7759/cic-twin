// 도로 바닥을 또렷하게: 차선·횡단보도·정지선·보도 경계를 도로 선 자료로 다시 그린다. 왜: 바닥 그림은 한 점이 약 0.5m 라 가까이서 차선이 뭉개진다.
// 새 자료를 만들지 않는다. 도로 가운데 선·차로 수는 조각의 roads, 차도 폭·보도 폭은 바닥 그림의 단면을 읽어 잰다(자료에 폭이 없음). 놓는 규칙(중앙선·점선 간격·횡단보도 자리)은
// 바닥 그림을 칠한 규칙(scripts/paint_ground.py)과 같게 해 위치가 바뀌지 않는다. 폭을 못 잰 길은 건드리지 않고 원래 그림을 그대로 보인다.
// 방법: 카메라 둘레를 위에서 본 그림 '도로판'(가까운 판·넓은 판)에 도형으로 그려 두고, 바닥 재질(terrain.js)이 자기 자리의 값을 읽는다.
// 바뀌는 정보: 불러온 조각의 도로와 바닥 그림. 쓰는 곳: main.js(tick), ground.js·terrain.js(ROAD).
import * as THREE from "three";
import { LITE } from "./look.js";

const SIZE = LITE ? 1536 : 2048, WIDE = LITE ? 90 : 150, CLOSE = 38;      // 도로판 한 변(px), 덮는 반경(m): 넓은 판 15cm/px(휴대폰 12cm/px), 가까운 판 4cm/px(컴퓨터만)
const REACH = WIDE + 70;                                    // 이 안의 도로로 도형을 만든다(m)
const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
/** 바닥 재질이 읽는 값. 판의 네 값 = 흰 칠, 노란 칠, 차도(0.7, 바퀴 자국은 1), 보도(0.8, 연석 1, 교차로 모서리 후보 0.5) */
export const ROAD = { uRw: { value: none }, uRc: { value: none }, uRa: { value: none }, uRwR: { value: new THREE.Vector3(1e7, 1e7, 1) }, uRcR: { value: new THREE.Vector3(1e7, 1e7, 1) }, uRk: { value: 0 } };

const LW = 0.2, RJ = 5;                                      // 선 폭(m), 교차로 모서리 반경(paint_ground 와 같은 5m)
export function createRoadSheet({ renderer, tiles, index, camera }) {
  const { width: W, depth: D, iw, ih, nx: NX, ny: NY, minH } = index;
  const cvs = document.createElement("canvas"), PXR = Math.ceil((REACH + 30) / W * iw); cvs.width = cvs.height = PXR * 2;
  const cx = cvs.getContext("2d", { willReadFrequently: true });
  let img = null, ox = 0, oz = 0;
  /** 가운데 c 둘레의 바닥 그림을 한 장에 모아 읽는다 */
  function grab(c) {
    ox = Math.round((c.x + W / 2) / W * iw) - PXR; oz = Math.round((c.z + D / 2) / D * ih) - PXR; cx.clearRect(0, 0, PXR * 2, PXR * 2);
    for (const T of tiles.all) if (T.gMesh && T.gl === 0) { const w = T.m.win; if (w[2] > ox && w[0] < ox + PXR * 2 && w[3] > oz && w[1] < oz + PXR * 2) cx.drawImage(T.gMesh.material.map.image, w[0] - ox, w[1] - oz); }
    img = cx.getImageData(0, 0, PXR * 2, PXR * 2).data;
  }
  /** 고도 격자 칸 (j, i) 의 땅 높이(m, 화면 좌표). 조각이 없으면 null */
  let last = null; const has = (t, j, i) => t.hb && j >= t.m.j[0] && j <= t.m.j[1] && i >= t.m.i[0] && i <= t.m.i[1];
  const cell = (j, i) => { const T = last && has(last, j, i) ? last : tiles.all.find((t) => has(t, j, i)); if (!T) return null; last = T; return T.hb[(i - T.m.ext[2]) * (T.m.ext[1] - T.m.ext[0] + 1) + j - T.m.ext[0]] - minH; };
  const groundY = (x, z) => cell(Math.round((x + W / 2) / W * (NX - 1)), Math.round((z + D / 2) / D * (NY - 1))) ?? 0;
  /** (x, z) 의 땅 높이를 칸 사이까지 이어서 읽는다(자동차 바퀴를 땅에 붙일 때). 조각이 없으면 null */
  function ground(x, z) {
    const u = (x + W / 2) / W * (NX - 1), v = (z + D / 2) / D * (NY - 1), j = Math.floor(u), i = Math.floor(v), a = cell(j, i), b = cell(j + 1, i), c = cell(j, i + 1), d = cell(j + 1, i + 1);
    if (a === null || b === null || c === null || d === null) return null; const s = u - j, t = v - i; return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
  }
  /** 바닥 그림의 (x, z) 색(0~255). 그림이 아직 없으면 null */
  const at = (x, z, o) => {
    const px = (x + W / 2) / W * iw - ox - .5, pz = (z + D / 2) / D * ih - oz - .5, x0 = Math.floor(px), z0 = Math.floor(pz); if (x0 < 0 || z0 < 0 || x0 > PXR * 2 - 2 || z0 > PXR * 2 - 2) return null;
    const i = (z0 * PXR * 2 + x0) * 4, j = i + PXR * 8, u = px - x0, v = pz - z0; if (!img[i + 3] || !img[j + 7]) return null;
    for (let k = 0; k < 3; k++) o[k] = (img[i + k] * (1 - u) + img[i + 4 + k] * u) * (1 - v) + (img[j + k] * (1 - u) + img[j + 4 + k] * u) * v;
    return o;
  };

  // ---------- 길 하나의 모양 ----------
  /** 점을 솎고(0.1m 반올림 때문에 촘촘한 점은 방향이 튄다) 누적 길이·법선을 붙인다 */
  function shapeOf(r) {
    const p = [r.p[0]]; for (let i = 1; i < r.p.length - 1; i++) { const a = p[p.length - 1], b = r.p[i], e = r.p[r.p.length - 1]; if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 2 && Math.hypot(b[0] - e[0], b[2] - e[2]) > 2) p.push(b); } p.push(r.p[r.p.length - 1]);
    const n = p.length, X = p.map((q) => q[0]), Z = p.map((q) => q[2]), S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
    const N = X.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });      // 진행 방향의 오른쪽(위에서 볼 때)
    const g = { X, Z, S, N, L: S[n - 1], ang: Math.atan2(Z[n - 1] - Z[0], X[n - 1] - X[0]), box: [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)] };
    g.pt = (s) => { let i = 0; while (i < n - 2 && S[i + 1] < s) i++; const t = Math.min(1, Math.max(0, (s - S[i]) / (S[i + 1] - S[i] || 1))); return [X[i] + (X[i + 1] - X[i]) * t, Z[i] + (Z[i + 1] - Z[i]) * t, N[i][0] + (N[i + 1][0] - N[i][0]) * t, N[i][1] + (N[i + 1][1] - N[i][1]) * t]; };
    return g;
  }
  const c3 = [0, 0, 0], med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  /** 바닥 그림의 단면에서 차도 폭·보도 폭을 잰다. 반환 { cw, walk } · 못 쟀으면 false · 그림이 아직 없으면 null */
  function measure(g, lanes) {
    const n = Math.min(20, Math.max(5, Math.round(g.L / 3))), step = .25, K = 76, halves = [], prof = new Float32Array(K), cnt = new Uint16Array(K); let miss = 0, yel = 0; const rows = [];
    for (let q = 0; q < n; q++) {
      const [x, z, nx, nz] = g.pt(g.L * (.25 + .5 * q / (n - 1))), mid = at(x, z, c3); if (!mid) { miss++; continue; }
      const yellow = mid[0] - mid[2] > 45; yel += yellow;
      if (!yellow && (mid[0] + mid[1] + mid[2]) / 3 > 125) continue;
      const side = [1, -1].map((sg) => {
        const l = []; for (let k = 0; k < K; k++) { const c = at(x + nx * sg * k * step, z + nz * sg * k * step, c3); if (!c) return null; l.push(c[0] - c[2] > 45 ? 90 : (c[0] + c[1] + c[2]) / 3 + (Math.max(...c) - Math.min(...c) > 26 ? 80 : 0)); }
        let last = 1; for (let k = 2; k < K; k++) { if (l[k] < 128) last = k; else if (k - last > 7) break; }      // 1.75m 넘게 아스팔트가 아니면 차도 끝
        const a = l[last], b = l[Math.min(K - 1, last + 1)]; return [(last + (b > a ? Math.min(1, (128 - a) / (b - a)) : 0)) * step, l];
      });
      if (!side[0] || !side[1]) { miss++; continue; }
      const h = Math.min(side[0][0], side[1][0]) + (yellow ? .64 : 0); halves.push(h); rows.push(...side.map((s) => s[1]));    // 노란 선이 있는 자리는 흰 가장자리선(차도 끝 0.4m 안쪽)에서 멈춘 값이라 더한다
    }
    if (halves.length < 3) g.why = `n${halves.length}`; if (halves.length < 3) return miss > n / 2 ? null : false;
    const half = med(halves), cw = half * 2; if (cw < 3 || cw > lanes * 7.4 + 16) { g.why = `cw${Math.round(cw)}`; return false; }
    for (let k = 0; k < K; k++) prof[k] = med(rows.map((r) => r[k]));
    const mean = (a, b) => { let s = 0, c = 0; for (let k = Math.round(a / step); k <= b / step && k < K; k++) { s += prof[k]; c++; } return s / (c || 1); };
    const cand = cw < 4.8 ? [] : cw < 7 ? [1.5] : cw < 9 ? [1.5, 2.5] : cw < 14 ? [2.5] : cw < 15 ? [2.5, 3] : [3];      // 보도 폭은 도로 폭에 따라 정해져 있다(scripts/scene/roadnet.py)
    let walk = 0, best = 6; for (const w of cand) { const d = Math.abs(mean(half + w + .5, half + w + 1.25) - mean(half + .5, half + w - .5)); if (d > best) { best = d; walk = w; } }
    if (cw >= 9 && !walk) walk = cand[cand.length - 1];
    return { cw, walk, marked: yel > halves.length * .3 || cw >= 5.5 };
  }

  // ---------- 도형 ----------
  let P, V, A;
  const tri = (a, b, c, va, vb, vc) => { P.push(...a, ...b, ...c); V.push(...va, ...vb, ...vc); };
  /** 길을 따라 s0~s1, 옆으로 o0~o1 의 띠. v0·v1 = 양 옆의 값 */
  function strip(g, s0, s1, o0, o1, v0, v1 = v0) {
    if (s1 - s0 < .05) return; const ss = [s0, ...g.S.filter((s) => s > s0 + .05 && s < s1 - .05), s1]; let last = null;
    for (const s of ss) { const [x, z, nx, nz] = g.pt(s), a = [x + nx * o0, z + nz * o0], b = [x + nx * o1, z + nz * o1]; if (last) { tri(last[0], last[1], b, v0, v1, v1); tri(last[0], b, a, v0, v1, v0); } last = [a, b]; }
  }
  const WHITE = [255, 0, 0, 0], YEL = [0, 255, 0, 0], ASP = [0, 0, 178, 0], TRK = [0, 0, 255, 0], WALK = [0, 0, 0, 204], CURB = [0, 0, 0, 255], MAYBE = [0, 0, 0, 128];      // 값 1 = 255
  const info = new WeakMap();                                 // 길 → { g, m } (한 번 잰 폭은 다시 재지 않는다)
  const zebra = new WeakMap(); let zebras = [], zebraV = 0;      // 길 → [앞끝 횡단보도, 뒤끝 횡단보도]. 사람이 건너고(walkers.js) 차가 기다리는 데(drive.js) 쓴다
  let junction = new Map();                                    // 마디 → 거기 닿은 가장 넓은 차도 폭(m). 차가 정지선 앞에 서는 데 쓴다(drive.js)
  function build(c) {
    const t0 = performance.now(), roads = [], deg = new Map(), wid = new Map(); let wait = 0;
    for (const T of tiles.all) if (T.data === 2) for (const r of [...T.roads, ...T.roadsL]) { for (const k of [r.f, r.t]) deg.set(k, (deg.get(k) || 0) + 1); if (r.p.some((q) => Math.abs(q[0] - c.x) < REACH && Math.abs(q[2] - c.z) < REACH)) roads.push(r); }
    const todo = roads.filter((r) => !info.get(r)?.m && info.get(r)?.m !== false);
    if (todo.length) { grab(c); for (const r of todo) { const o = info.get(r) || { g: shapeOf(r) }; o.m = measure(o.g, r.l); if (o.m === null) { wait++; } info.set(r, o); } img = null; }
    P = []; V = []; A = []; const t1 = performance.now();
    const node = new Map();
    for (const r of roads) { const { g, m } = info.get(r), cw = m ? m.cw : r.l * 6.5 + 1; for (const [k, i] of [[r.f, 0], [r.t, g.X.length - 1]]) { wid.set(k, Math.max(wid.get(k) || 0, cw)); node.set(k, [g.X[i], g.Z[i]]); } }
    const jn = [...node].filter(([k]) => deg.get(k) >= 3).map(([k, q]) => ({ k, x: q[0], z: q[1], r: wid.get(k) / 2 })), J = new Map(jn.map((n) => [n.k, n]));
    const turn = (g) => { const t = g.ang / (Math.PI / 2); return t - Math.floor(t); };                         // 길 방향(직각 단위): 보도 블록·땜질을 길에 맞춰 놓는 데 쓴다
    const main = new Map(); for (const r of roads) for (const k of [r.f, r.t]) { const o = info.get(r), w = o.m ? o.m.cw : 0; if (!main.has(k) || main.get(k)[0] < w) main.set(k, [w, turn(o.g)]); }
    // 교차로 모서리: 이웃한 두 길의 가장자리를 반경 5m 로 둥글게 잇는다. 각도가 너무 뾰족하거나 폭을 못 잰 길이 끼면 그 교차로는 바닥 그림을 보고 가른다(MAYBE)
    const from0 = new Map();                                   // 길 → 보도가 시작하는 자리 [[앞끝 오른쪽, 앞끝 왼쪽], [뒤끝 오른쪽, 뒤끝 왼쪽]]
    for (const r of roads) from0.set(r, [[r.f], [r.t]].map(([k]) => { const v = J.has(k) ? J.get(k).r + RJ + 1 : 0; return [v, v]; }));
    const parts = [], pack = () => [new Float32Array(P), new Uint8Array(V), new Float32Array(A)];     // 점 자리, 네 값, 방향
    const paintA = (v0, a) => { for (let q = v0; q < P.length / 2; q++) A[q] = a; };
    for (const n of jn) {
      const arms = []; let maybe = false;
      for (const r of roads) for (const end of [0, 1]) if ((end ? r.t : r.f) === n.k) {
        const { g, m } = info.get(r), q = (d) => g.pt(Math.min(g.L, Math.max(0, end ? g.L - d : d))), a = q(3), b = q(14), far = q(24);
        const ang = Math.atan2(b[1] - n.z, b[0] - n.x), bend = Math.abs(Math.sin(Math.atan2(far[1] - a[1], far[0] - a[0]) - ang)); arms.push({ r, end, g, m, ang, ok: m && bend < .12 && g.L > 8 });
      }
      arms.sort((a, b) => a.ang - b.ang);
      arms.forEach((a, i) => {
        const b = arms[(i + 1) % arms.length], th = (b.ang - a.ang + 6.28319) % 6.28319; if (arms.length < 2) return;
        if (!a.ok || !b.ok) { maybe = true; return; }
        const set = (o, plus, v) => { from0.get(o.r)[o.end][plus === !o.end ? 0 : 1] = Math.max(0, v); };       // plus = 각도가 커지는 쪽 옆면
        if (th > 2.8) { set(a, true, 0); set(b, false, 0); return; }
        const sn = Math.sin(th), cs = Math.cos(th), da = [Math.cos(a.ang), Math.sin(a.ang)], db = [Math.cos(b.ang), Math.sin(b.ang)];
        const corner = (ha, hb) => { const s = (hb + ha * cs) / sn, t = (ha + hb * cs) / sn; return { s, t, x: n.x + da[0] * s - da[1] * ha, z: n.z + da[1] * s + da[0] * ha }; };
        const c0 = corner(a.m.cw / 2, b.m.cw / 2), tl = RJ / Math.tan(th / 2);
        if (th < .5 || c0.s + tl > a.g.L || c0.t + tl > b.g.L) { maybe = true; return; }
        set(a, true, c0.s); set(b, false, c0.t);
        const fillet = (c, val, ring) => {                    // 모서리 점 c 와 두 가장자리 사이를 채우고, ring 이면 그 바깥에 연석을 두른다
          const L = RJ / Math.sin(th / 2), mx = da[0] + db[0], mz = da[1] + db[1], ml = Math.hypot(mx, mz), ox = c.x + mx / ml * L, oz_ = c.z + mz / ml * L, p0 = [c.x, c.z], N = 10; let last = null;
          const a0 = Math.atan2(c.z + da[1] * tl - oz_, c.x + da[0] * tl - ox); let d = Math.atan2(c.z + db[1] * tl - oz_, c.x + db[0] * tl - ox) - a0; d = Math.atan2(Math.sin(d), Math.cos(d));
          for (let k = 0; k <= N; k++) {
            const t = a0 + d * k / N, e = [ox + Math.cos(t) * RJ, oz_ + Math.sin(t) * RJ], f = [ox + Math.cos(t) * (RJ - .18), oz_ + Math.sin(t) * (RJ - .18)];
            if (last) { tri(p0, last[0], e, val, val, val); if (ring) { tri(last[0], last[1], f, CURB, CURB, CURB); tri(last[0], f, e, CURB, CURB, CURB); } } last = [e, f];
          }
        };
        const v0 = P.length / 2, wa = a.m.walk, wb = b.m.walk; fillet(c0, ASP, wa || wb);
        if (wa && wb) fillet(corner(a.m.cw / 2 + wa, b.m.cw / 2 + wb), WALK, false);
        paintA(v0, turn(a.g));
      });
      if (maybe) { const v0 = P.length / 2, R = (n.r + 9) * 1.35; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, b = (i + 1) / 20 * 6.2832; tri([n.x, n.z], [n.x + Math.cos(a) * R, n.z + Math.sin(a) * R], [n.x + Math.cos(b) * R, n.z + Math.sin(b) * R], MAYBE, MAYBE, MAYBE); } paintA(v0, main.get(n.k)[1]); }
    }
    // 두 길이 겹쳐 놓인 곳(갈라지는 차로)은 넓은 길의 선만 남긴다: 겹친 선은 실제 도로에 없는 모양이다
    const rank = (r) => { const m = info.get(r).m; return m ? m.cw + r.l * .01 : 0; };
    const wider = (r) => {
      const g = info.get(r).g, k0 = rank(r), i0 = roads.indexOf(r), b = g.box;
      return roads.filter((o, i) => { if (o === r || !(rank(o) > k0 || (rank(o) === k0 && i < i0))) return false; const q = info.get(o).g.box; return q[0] < b[1] + 20 && q[1] > b[0] - 20 && q[2] < b[3] + 20 && q[3] > b[2] - 20; }).map((o) => info.get(o));
    };
    const covered = (near) => (x, z) => near.some(({ g: q, m }) => {
      for (let i = 0; i < q.X.length - 1; i++) { const dx = q.X[i + 1] - q.X[i], dz = q.Z[i + 1] - q.Z[i], l2 = dx * dx + dz * dz || 1, t = ((x - q.X[i]) * dx + (z - q.Z[i]) * dz) / l2, S = q.S[i] + t * Math.sqrt(l2);
          if (t >= 0 && t <= 1 && S > .5 && S < q.L - .5 && Math.hypot(x - q.X[i] - dx * t, z - q.Z[i] - dz * t) < m.cw / 2 - .1) return true; }
      return false;
    });
    zebras = []; for (const r of roads) { const { g, m } = info.get(r), z = zebra.get(r) || [null, null]; zebra.set(r, z); if (!m || !m.marked || m.cw < 5.4) { z[0] = z[1] = null; continue; }
      [r.f, r.t].forEach((k, e) => { const n = J.get(k); if (!n || g.L < n.r + RJ + 4) { z[e] = null; return; } const s = n.r + RJ, [x, z_, nx, nz] = g.pt(e ? g.L - s : s), h = m.cw / 2 + .5; Object.assign(z[e] ||= { hold: 0, rest: 0, r, e }, { k, s, x, z: z_, h, A: [x + nx * h, z_ + nz * h], B: [x - nx * h, z_ - nz * h] }); zebras.push(z[e]); }); } zebraV++;
    for (const r of roads) {
      const o = info.get(r), { g, m } = o; if (!m) continue;
      const h = m.cw / 2, a = J.get(r.f), b = J.get(r.t), w = m.walk, near = wider(r), all = [P, V, A];
      const others = jn.filter((n) => n !== a && n !== b && Math.hypot(n.x - g.X[0], n.z - g.Z[0]) < g.L + n.r + RJ);
      // 이웃이 그대로인 길은 지난번 도형을 다시 쓴다(카메라가 움직일 때마다 멈칫하지 않게)
      const key = [a?.r, b?.r, ...from0.get(r).flat(), near.length, ...others.map((n) => n.k + "_" + n.r)].join();
      if (o.key !== key) {
        o.key = key; P = []; V = []; A = [];
        strip(g, 0, g.L, -h, h, ASP);
        const F = from0.get(r);
        if (w) for (const s of [1, -1]) { const e0 = F[0][s > 0 ? 0 : 1], e1 = g.L - F[1][s > 0 ? 0 : 1]; strip(g, e0, e1, s * h, s * (h + w), WALK); strip(g, e0, e1, s * h, s * (h + .18), CURB); }
        if (m.marked && m.cw >= 5.4) {
          const lw = Math.min(m.cw / (2 * r.l), 3.6), cross = [a, b].map((n) => (n && g.L >= n.r + RJ + 4 ? n.r + RJ : 0));
          const t0 = a ? (cross[0] ? cross[0] + 2.3 : a.r + RJ) : 0, t1 = g.L - (b ? (cross[1] ? cross[1] + 2.3 : b.r + RJ) : 0);
          // 다른 교차로 안을 지나는 토막은 선을 끊는다
          const runs = []; let from = null;
          for (let s = t0; ; s = Math.min(s + 1, t1)) { const [x, z] = g.pt(s), ok = s <= t1 && others.every((n) => Math.hypot(n.x - x, n.z - z) > n.r + RJ); if (ok && from === null) from = s; if ((!ok || s >= t1) && from !== null) { runs.push([from, s]); from = null; } if (s >= t1) break; }
          const hid = covered(near), line = (s0, s1, o, wd, v) => { let u = null; const n = Math.max(1, Math.ceil((s1 - s0) / 1.5)); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, [x, z, nx, nz] = g.pt(s), no = hid(x + nx * o, z + nz * o); if (!no && u === null) u = s; if ((no || i === n) && u !== null) { strip(g, u, s, o - wd / 2, o + wd / 2, v); u = null; } } };
          for (const [s0, s1] of runs) {
            for (const o of [.2, -.2]) line(s0, s1, o, LW * .8, YEL);
            for (const s of [1, -1]) {
              line(s0, s1, s * (h - .4), LW, WHITE);
              for (let k = 1; k < r.l; k++) for (let q = s0; q < s1; q += 8) line(q, Math.min(q + 3, s1), s * k * lw, LW, WHITE);
            }
          }
          for (const s of [1, -1]) for (let k = 0; k < r.l; k++) for (const o of [.8, -.8]) { const u = s * (k + .5) * Math.min(lw, h - .4) + o; strip(g, t0, t1, u - .45, u, ASP, TRK); strip(g, t0, t1, u, u + .45, TRK, ASP); }     // 바퀴가 자주 지나는 자리
          cross.forEach((s, i) => {
            if (!s) return; const at_ = (d) => (i ? g.L - s - d : s + d), hw = h - .3;
            for (let k = -hw + .25; k < hw; k += 1) strip(g, Math.min(at_(-1.5), at_(1.5)), Math.max(at_(-1.5), at_(1.5)), k - .25, k + .25, WHITE);
            const q = [at_(2.3), at_(2.7)].sort((x, y) => x - y); i ? strip(g, q[0], q[1], .3, hw, WHITE) : strip(g, q[0], q[1], -hw, -.3, WHITE);      // 정지선은 교차로로 들어오는 차로에만(우측통행)
          });
        }
        paintA(0, turn(g)); o.part = pack(); [P, V, A] = all;
      }
      parts.push(o.part);
    }
    parts.push(pack());
    let n = 0; for (const q of parts) n += q[2].length; const buf = [new Float32Array(n * 2), new Uint8Array(n * 4), new Float32Array(n)]; let at_ = 0;
    for (const q of parts) { buf[0].set(q[0], at_ * 2); buf[1].set(q[1], at_ * 4); buf[2].set(q[2], at_); at_ += q[2].length; }
    if (geo) geo.dispose();
    geo = new THREE.BufferGeometry(); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); geo.setAttribute("position", new THREE.BufferAttribute(buf[0], 2)); geo.setAttribute("v", new THREE.BufferAttribute(buf[1], 4, true)); if (!LITE) geo.setAttribute("a", new THREE.BufferAttribute(buf[2], 1));
    mesh.geometry = geo; P = V = A = null; junction = wid; return { roads: roads.length, wait, list: roads, n, ms: [t1 - t0, performance.now() - t1] };
  }

  // ---------- 위에서 본 판으로 굽기 ----------
  let geo = null;
  const VS = "varying vec4 q; varying float g; void main(){ BODY gl_Position = projectionMatrix * viewMatrix * vec4( position, 1. ); }";
  const mat = new THREE.ShaderMaterial({ vertexShader: "attribute vec4 v;" + VS.replace("BODY", "q = v; g = 0.;"), fragmentShader: "varying vec4 q; void main(){ gl_FragColor = q; }", side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const matA = LITE ? null : new THREE.ShaderMaterial({ vertexShader: "attribute float a; attribute vec4 v;" + VS.replace("BODY", "q = v; g = a;"), fragmentShader: "varying vec4 q; varying float g; void main(){ if ( max( q.a, q.b ) < .3 ) discard; gl_FragColor = vec4( g, 0., 0., 1. ); }", side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; const scn = new THREE.Scene(); scn.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  const target = (o = {}) => { const t = new THREE.WebGLRenderTarget(o.size || SIZE, o.size || SIZE, { depthBuffer: false, samples: o.near ? 0 : 4, generateMipmaps: !o.near, minFilter: o.near ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter, magFilter: o.near ? THREE.NearestFilter : THREE.LinearFilter }); t.texture.anisotropy = o.near ? 1 : LITE ? 2 : 8; return t; };
  let rw = null, rc = null, ra = null;
  function bake(t, c, R, m) {
    const px = R * 2 / t.width, x = Math.round(c.x / px) * px, z = Math.round(c.z / px) * px;           // 점 격자에 맞춰 옮겨 선이 떨리지 않게
    Object.assign(cam, { left: x - R, right: x + R, bottom: z - R, top: z + R }); cam.updateProjectionMatrix(); mesh.material = m;
    const was = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), au = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scn, cam); renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.shadowMap.needsUpdate = au;
    return [x, z];
  }
  let built = null, wide = null, close = null, stamp = "", state = { roads: 0, wait: 0 }; const fwd = new THREE.Vector3(), c = new THREE.Vector3();
  return {
    get state() { return state; }, zebra: (r, e) => zebra.get(r)?.[e] || null, get zebras() { return zebras; }, get zebraV() { return zebraV; }, ground, groundY, wide: (k) => junction.get(k), laneW: (r) => { const w = info.get(r)?.m?.cw; return w ? Math.min(w / (2 * r.l), 3.6) : null; }, list: () => (state.list || []).map((r) => { const { g, m } = info.get(r); const [x, z] = g.pt(g.L / 2); return { l: r.l, L: g.L, m, why: g.why, x, z, d: Math.hypot(x - built.x, z - built.z) }; }),
    /** 카메라가 움직였거나 새 조각이 왔을 때만 다시 그린다 (0.2초마다 불림) */
    tick(aim) {
      const h = camera.position.y - groundY(camera.position.x, camera.position.z); if (h > 420) { ROAD.uRk.value = 0; return; }
      camera.getWorldDirection(fwd); const f = Math.hypot(fwd.x, fwd.z) || 1, d = Math.min(WIDE * .72, Math.hypot(aim.x - camera.position.x, aim.z - camera.position.z)); c.set(camera.position.x + fwd.x / f * d, 0, camera.position.z + fwd.z / f * d);
      const st = `${tiles.loaded.data}:${tiles.all.filter((T) => T.gl === 0).length}`, moved = !built || Math.hypot(built.x - c.x, built.z - c.z) > 45;
      if (moved || (st !== stamp && (state.wait || !state.roads || stamp.split(":")[0] !== st.split(":")[0]))) { state = build(c); built = c.clone(); wide = close = null; }
      stamp = st; if (!state.roads) { ROAD.uRk.value = 0; return; }
      if (!wide || Math.hypot(wide.x - c.x, wide.z - c.z) > 12) { rw ??= target(); const [x, z] = bake(rw, c, WIDE, mat); wide = c.clone(); ROAD.uRw.value = rw.texture; ROAD.uRwR.value.set(x, z, WIDE); if (!LITE) { ra ??= target({ size: 1024, near: true }); bake(ra, { x, z }, WIDE, matA); ROAD.uRa.value = ra.texture; } }
      if (!LITE && h < 60) { const k = Math.min(CLOSE * .7, d), x = camera.position.x + fwd.x / f * k, z = camera.position.z + fwd.z / f * k; if (!close || Math.hypot(close.x - x, close.z - z) > 6) { rc ??= target(); const q = bake(rc, { x, z }, CLOSE, mat); close = { x, z }; ROAD.uRc.value = rc.texture; ROAD.uRcR.value.set(q[0], q[1], CLOSE); } }
      ROAD.uRk.value = Math.min(1, (420 - h) / 120);              // 높이 올라가면 서서히 원래 그림으로
    },
  };
}
