// 자동차 모양. 왜: 상자 두 개를 겹친 차는 장난감처럼 보이므로, 옆모습 단면을 앞뒤로 이어 붙인 차체에 유리창·바퀴·등을 따로 달아 승용·경차·SUV·화물·버스·택시가 멀리서도 구분되게 한다.
// 실제 차종·상표·번호판 글자는 넣지 않는다(지어낸 정보가 되므로 번호판은 빈 판). 좌표: 앞 = +x, 위 = +y, 오른쪽 = +z, 바닥 y = 0, 단위 m.
// 차종마다 가까운 모양(약 600~780 삼각형)·먼 모양(약 160~230)·아주 먼 모양(약 40)을 만들어 거리로 바꿔 그린다. 바뀌는 정보: 없음(시각·하늘은 look.js 의 U). 쓰는 곳: traffic.js.
import * as THREE from "three";
import { U, GLSL, LITE } from "./look.js";

// 재질: [색, 칠(차마다 다른 색을 곱함), 비치는 정도, 빛(1 전조등 2 후미등 3 지붕등)]
const MAT = {
  paint: [0xffffff, 1, .45, 0], white: [0xe4e6e6, 0, .3, 0], glass: [0x0b0f12, 0, 1, 0], dark: [0x141618, 0, .06, 0], line: [0x0a0b0c, 0, 0, 0], tyre: [0x121213, 0, 0, 0], rim: [0x9aa0a5, 0, .3, 0],
  head: [0xaab3ba, 0, .7, 1], tail: [0x7d0f10, 0, .5, 2], plate: [0xdfe2dc, 0, .1, 0], steel: [0x7c8286, 0, .15, 0], cap: [0xe9dfb8, 0, .3, 3],
};
/** 삼각형을 모아 형상으로. 꺾인 각이 작은 면끼리는 법선을 이어 매끈하게 보인다 */
function builder() {
  const T = [], v = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tri = (a, b, c, m) => { const n = cross(v(a, b), v(a, c)), l = Math.hypot(...n); if (l > 1e-7) T.push({ p: [a, b, c], n: n.map((x) => x / l), w: l, m }); };
  const quad = (a, b, c, d, m) => { tri(a, b, c, m); tri(a, c, d, m); };
  const flip = (p) => [p[0], p[1], -p[2]];
  return {
    tri, quad,
    /** 오른쪽 면을 그리고 왼쪽에 거울처럼 하나 더 */
    both(a, b, c, d, m) { quad(a, b, c, d, m); quad(flip(d), flip(c), flip(b), flip(a), m); },
    /** 바깥쪽이 dir 을 향하도록 볼록 다각형을 채운다 */
    poly(ps, dir, m) { const n = cross(v(ps[0], ps[1]), v(ps[0], ps[2])), q = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0 ? [...ps].reverse() : ps; for (let i = 1; i < q.length - 1; i++) tri(q[0], q[i], q[i + 1], m); },
    box(x0, x1, y0, y1, z0, z1, m, top = m) {
      const p = (x, y, z) => [x, y, z];
      this.poly([p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)], [1, 0, 0], m); this.poly([p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1)], [-1, 0, 0], m);
      this.poly([p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)], [0, 1, 0], top);
      this.poly([p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0)], [0, 0, -1], m); this.poly([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], [0, 0, 1], m);
    },
    done() {
      const at = new Map(), key = (p) => p.map((x) => Math.round(x * 2000)).join(); for (const t of T) for (const p of t.p) { const k = key(p); at.has(k) ? at.get(k).push(t) : at.set(k, [t]); }
      const N = T.length * 3, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), k3 = new Float32Array(N * 3), c = new THREE.Color(); let i = 0;
      for (const t of T) for (const p of t.p) {
        let n = [0, 0, 0]; for (const o of at.get(key(p))) if (o.n[0] * t.n[0] + o.n[1] * t.n[1] + o.n[2] * t.n[2] > .72) n = n.map((x, j) => x + o.n[j] * o.w);
        const l = Math.hypot(...n) || 1, m = MAT[t.m]; c.set(m[0]); pos.set(p, i * 3); nor.set(n.map((x) => x / l), i * 3); col.set([c.r, c.g, c.b], i * 3); k3.set(m.slice(1), i * 3); i++;
      }
      const g = new THREE.BufferGeometry(); for (const [n, a] of [["position", pos], ["normal", nor], ["color", col], ["aK", k3]]) g.setAttribute(n, new THREE.BufferAttribute(a, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
    },
  };
}
const lerp = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** 단면 하나의 오른쪽 반. s = [앞뒤 자리 x, 반폭, 밑, 어깨 높이, 지붕(보닛) 높이, 지붕 반폭]. 0 밑가운데 1 밑 2 문턱 3 등 아래 4 어깨 5 지붕 모서리 6 지붕 7 지붕 가운데 */
function ring([x, hw, yb, ys, yt, tw]) {
  const ym = ys - Math.min(.17, (ys - yb) * .4), y2 = yb + Math.min(.16, (ym - yb) * .45);
  return [[x, yb, 0], [x, yb, hw * .88], [x, y2, hw], [x, ym, hw], [x, ys, hw * .975], [x, yt - .035, tw], [x, yt, tw * .62], [x, yt + .015, 0]];
}
/** 볼록 다각형 [[x, y]…] 을 x = a 에서 자른다. dir 1 = a 보다 뒤쪽만, -1 = 앞쪽만 남긴다 */
function clip(ps, a, dir) {
  const o = [], inn = (p) => (a - p[0]) * dir >= -1e-9;
  ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length]; if (inn(p)) o.push(p); if (inn(p) !== inn(q)) { const t = (a - p[0]) / (q[0] - p[0]); o.push([a, lerp(p[1], q[1], t)]); } }); return o;
}
/** 단면들을 이어 차체를 만든다. mat(i, k) = 앞에서 i 번째 칸·단면 k 번째 띠의 재질 */
function loft(B, st, { ks = [1, 2, 3, 4, 5, 6, 7], mat = () => "paint", front = () => "paint", back = front } = {}) {
  const R = st.map(ring);
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < ks.length - 1; j++) { const a = ks[j], b = ks[j + 1]; B.both(R[i][a], R[i][b], R[i + 1][b], R[i + 1][a], mat(i, a)); }
  for (const [r, dir, f] of [[R[0], 1, front], [R[R.length - 1], -1, back]]) for (let j = 0; j < ks.length - 1 && ks[j] < 5; j++) { const a = r[ks[j]], b = r[ks[j + 1]]; B.poly([a, b, [b[0], b[1], -b[2]], [a[0], a[1], -a[2]]], [dir, 0, 0], f(ks[j])); }
  for (const [r, dir] of [[R[0], 1], [R[R.length - 1], -1]]) B.poly([r[5], r[6], r[7], [r[6][0], r[6][1], -r[6][2]], [r[5][0], r[5][1], -r[5][2]]], [dir, 0, 0], "paint");
  /** 옆면에서 (x, y) 자리의 바깥쪽 z */
  const z = (x, y) => {
    let i = 0; while (i < R.length - 2 && R[i + 1][0][0] > x) i++; const t = Math.min(1, Math.max(0, (R[i][0][0] - x) / (R[i][0][0] - R[i + 1][0][0]))), q = R[i].map((p, k) => mix3(p, R[i + 1][k], t));
    for (let k = 1; k < 5; k++) if (y <= q[k + 1][1] || k === 4) return lerp(q[k][2], q[k + 1][2], Math.min(1, Math.max(0, (y - q[k][1]) / (q[k + 1][1] - q[k][1] || 1)))); return q[4][2];
  };
  return {
    z,
    /** 옆면에 붙는 판(창문·문틈). side 0 = 양쪽, 1 오른쪽, -1 왼쪽 */
    side(ps, m, off = .012, side = 0) {
      for (let i = 0; i < R.length - 1; i++) {                 // 단면 사이마다 잘라 붙여야 꺾인 차체 속으로 묻히지 않는다
        const q = clip(clip(ps, R[i][0][0], 1), R[i + 1][0][0], -1); if (q.length < 3) continue;
        for (const s of side ? [side] : [1, -1]) B.poly(q.map(([x, y]) => [x, y, s * (z(x, y) + off)]), [0, 0, s], m);
      }
    },
    /** 문틈: 문턱에서 창 밑까지 가는 세로줄 */
    seam(x, side = 0) { const i = Math.max(0, R.findIndex((r) => r[0][0] < x) - 1), r = R[i], lv = [r[2][1], r[3][1], r[4][1] - .012]; for (let k = 0; k < 2; k++) this.side([[x - .008, lv[k]], [x - .008, lv[k + 1]], [x + .008, lv[k + 1]], [x + .008, lv[k]]], "line", .005, side); },
    /** 단면 i 와 i+1 사이의 윗면에 붙는 유리(앞유리·뒷유리) */
    pane(i, v0 = .07, v1 = .95, u = .92, m = "glass") {
      const pt = (r, w) => { const a = Math.abs(w), p = a <= .62 ? mix3(r[7], r[6], a / .62) : mix3(r[6], r[5], (a - .62) / .38); return [p[0], p[1], w < 0 ? -p[2] : p[2]]; }, us = [-u, -.62, 0, .62, u], dx = R[i][7][1] < R[i + 1][7][1] ? 1 : -1;
      const n = [dx * .6, .8, 0], at = (w, v) => { const p = mix3(pt(R[i], w), pt(R[i + 1], w), v); return [p[0] + n[0] * .012, p[1] + n[1] * .012, p[2]]; };
      for (let k = 0; k < 4; k++) B.poly([at(us[k], v0), at(us[k], v1), at(us[k + 1], v1), at(us[k + 1], v0)], n, m);
    },
  };
}
/** 바퀴 네 개(가까운 모양): 타이어 + 휠 살 5개 + 차체에 파인 것처럼 보이는 어두운 둥근 자리 */
function wheels(B, body, xs, r, zo, near) {
  const n = near ? 14 : 8, W = .2, pt = (x, z, a, q) => [x + Math.cos(a) * q, r + Math.sin(a) * q, z];
  for (const x of xs) {
    if (near && body) { const ra = r + .07, ps = []; for (let k = 0; k <= 10; k++) { const a = -.35 + (Math.PI + .7) * k / 10; ps.push([x + Math.cos(a) * ra, r + Math.sin(a) * ra]); } body.side(ps, "line", .028); }
    for (const s of [1, -1]) {
      const z = s * zo, zi = s * (zo - W), d = [0, 0, s];
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.28319, b = (k + 1) / n * 6.28319, mid = (a + b) / 2;
        if (near || Math.sin(mid) < .6) B.poly([pt(x, z, a, r), pt(x, z, b, r), pt(x, zi, b, r), pt(x, zi, a, r)], [Math.cos(mid), Math.sin(mid), 0], "tyre");
        if (near) { B.poly([pt(x, z, a, r), pt(x, z, b, r), pt(x, z, b, r * .68), pt(x, z, a, r * .68)], d, "tyre"); B.tri(...(s > 0 ? [[x, r, z - .03], pt(x, z - .03, a, r * .68), pt(x, z - .03, b, r * .68)] : [[x, r, z + .03], pt(x, z + .03, b, r * .68), pt(x, z + .03, a, r * .68)]), "line"); }
      }
      if (near) { for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28319 + .3, w = .16; B.poly([pt(x, z - s * .012, a - w * 2.2, r * .2), pt(x, z - s * .012, a - w, r * .67), pt(x, z - s * .012, a + w, r * .67), pt(x, z - s * .012, a + w * 2.2, r * .2)], d, "rim"); } B.poly(Array.from({ length: 8 }, (_, k) => pt(x, z - s * .01, k / 8 * 6.28319, r * .24)), d, "rim"); }
      else { B.poly(Array.from({ length: 8 }, (_, k) => pt(x, z, k / 8 * 6.28319, r)), d, "tyre"); B.poly(Array.from({ length: 6 }, (_, k) => pt(x, z + s * .008, k / 6 * 6.28319, r * .6)), d, "steel"); }
    }
  }
}

// ---------- 승용·경차·SUV: 단면 표만 다르고 만드는 법은 같다 ----------
const CAR = {
  sedan: { st: [[2.34, .66, .30, .68, .74, .56], [2.27, .83, .22, .74, .81, .72], [2.02, .90, .20, .80, .88, .80], [1.40, .925, .20, .88, .96, .82], [.98, .93, .20, .92, 1.00, .80], [.12, .93, .20, .94, 1.42, .60], [-.45, .93, .20, .95, 1.455, .62], [-1.02, .93, .20, .96, 1.41, .60], [-1.72, .925, .20, .98, 1.08, .74], [-2.10, .90, .22, .97, 1.05, .76], [-2.27, .80, .27, .90, 1.00, .70], [-2.34, .64, .36, .74, .90, .56]],
    ws: 4, rg: 7, far: [0, 2, 4, 5, 7, 8, 10, 11], win: [[[.74, .985], [.10, 1.345], [-.40, 1.375], [-.40, .995]], [[-.46, .995], [-.46, 1.375], [-1.00, 1.335], [-1.45, 1.13], [-1.45, 1.01]]], cut: [.72, -.43, -1.12], wh: [1.40, -1.36], r: .33 },
  compact: { st: [[1.78, .60, .30, .76, .84, .52], [1.72, .74, .23, .82, .91, .66], [1.50, .79, .20, .87, .98, .70], [1.08, .80, .20, .92, 1.02, .70], [.34, .80, .20, .95, 1.47, .56], [-.40, .80, .20, .96, 1.51, .58], [-1.25, .80, .20, .98, 1.46, .56], [-1.62, .79, .22, .98, 1.06, .68], [-1.73, .74, .27, .90, 1.00, .64], [-1.78, .62, .36, .70, .86, .52]],
    ws: 3, rg: 6, far: [0, 2, 3, 4, 6, 7, 9], win: [[[.84, 1.00], [.30, 1.38], [-.24, 1.42], [-.24, 1.01]], [[-.30, 1.01], [-.30, 1.42], [-1.16, 1.38], [-1.38, 1.18], [-1.38, 1.03]]], cut: [.80, -.27, -.98], wh: [1.17, -1.17], r: .28 },
  suv: { st: [[2.36, .74, .36, .88, .97, .64], [2.29, .88, .27, .96, 1.05, .78], [2.05, .94, .24, 1.00, 1.10, .84], [1.35, .96, .24, 1.03, 1.13, .84], [.98, .965, .24, 1.06, 1.17, .82], [.30, .965, .24, 1.08, 1.65, .66], [-.60, .965, .24, 1.09, 1.70, .68], [-1.65, .96, .24, 1.10, 1.66, .66], [-2.14, .945, .26, 1.10, 1.20, .80], [-2.28, .90, .30, 1.02, 1.14, .78], [-2.35, .78, .40, .82, 1.00, .66]],
    ws: 4, rg: 7, far: [0, 2, 4, 5, 7, 8, 10], win: [[[.76, 1.13], [.26, 1.56], [-.36, 1.60], [-.36, 1.14]], [[-.42, 1.14], [-.42, 1.60], [-1.10, 1.60], [-1.10, 1.15]], [[-1.16, 1.15], [-1.16, 1.59], [-1.62, 1.55], [-1.88, 1.33], [-1.88, 1.18]]], cut: [.74, -.39, -1.13], wh: [1.42, -1.38], r: .37, clad: true, rail: true },
};
function sedanLike(q, near, taxi) {
  const B = builder(), n = q.st.length - 1;
  if (!near) {
    const st = q.far.map((i) => q.st[i]), b = loft(B, st, { ks: [1, 4, 5, 7], front: (k) => (k === 1 ? "dark" : "paint") }), f = q.st[1], e = q.st[n - 1];
    b.pane(q.far.indexOf(q.ws), 0, 1, 1); b.pane(q.far.indexOf(q.rg), 0, 1, 1);
for (const w of q.win) b.side(w, "glass", .03);
    for (const [s, x, m] of [[f, q.st[0][0] + .02, "head"], [e, q.st[n][0] - .02, "tail"]]) for (const z of [1, -1]) B.poly([[x, s[3] - .15, z * s[1] * .42], [x, s[3], z * s[1] * .42], [x - Math.sign(x) * .1, s[3], z * s[1] * .98], [x - Math.sign(x) * .1, s[3] - .15, z * s[1] * .98]], [Math.sign(x), 0, 0], m);
    wheels(B, null, q.wh, q.r, q.st[4][1] + .015, false); return B.done();
  }
  const low = q.clad ? "dark" : "paint";
  const b = loft(B, q.st, { mat: (i, k) => (k === 3 && i < 2 ? "head" : k === 3 && i >= n - 2 ? "tail" : k === 1 ? "dark" : k === 2 && q.clad && i > 1 && i < n - 2 ? "paint" : k < 2 ? low : "paint"), front: (k) => (k < 3 ? "dark" : "paint"), back: (k) => (k < 2 ? "dark" : "paint") });
  b.pane(q.ws); b.pane(q.rg, .10, .92, .88);
  for (const w of q.win) b.side(w, "glass", .032);
  const belt = q.st[4][3] - .01; for (const x of q.cut) b.seam(x);
  for (const x of q.cut.slice(1)) b.side([[x + .10, belt - .10], [x + .10, belt - .07], [x + .26, belt - .07], [x + .26, belt - .10]], "dark", .016);   // 문손잡이
  const f = q.st[0], e = q.st[n], m = q.win[0][0], g = f[1] * .62;
  B.poly([[f[0] + .008, f[3] - .13, -g], [f[0] + .008, f[3] - .025, -g], [f[0] + .008, f[3] - .025, g], [f[0] + .008, f[3] - .13, g]], [1, 0, 0], "dark");        // 앞 통풍구
  B.poly([[f[0] + .012, f[2] + .02, -.26], [f[0] + .012, f[2] + .13, -.26], [f[0] + .012, f[2] + .13, .26], [f[0] + .012, f[2] + .02, .26]], [1, 0, 0], "plate");
  B.poly([[e[0] - .012, e[3] - .16, -.26], [e[0] - .012, e[3] - .05, -.26], [e[0] - .012, e[3] - .05, .26], [e[0] - .012, e[3] - .16, .26]], [-1, 0, 0], "plate");
  for (const s of [1, -1]) { const z = b.z(m[0], m[1]) * s; B.box(m[0] - .02, m[0] + .10, m[1] + .02, m[1] + .15, Math.min(z + s * .04, z + s * .20), Math.max(z + s * .04, z + s * .20), "paint"); }      // 옆거울
  if (q.rail) for (const s of [1, -1]) B.box(-1.5, .1, 1.67, 1.71, s * .60 - .02, s * .60 + .02, "steel");
  if (taxi) B.box(-.32, -.14, 1.46, 1.60, -.30, .30, "cap");
  wheels(B, b, q.wh, q.r, Math.max(...q.st.map((s) => s[1])) + .035, true); return B.done();
}
/** 1톤 화물: 운전석이 앞바퀴 위에 있는 차. box = 뒤가 상자인 탑차, 아니면 옆판이 있는 짐칸 */
function truck(near, box) {
  const B = builder(), st = [[2.54, .72, .36, .98, 1.08, .62], [2.49, .83, .32, 1.05, 1.16, .74], [2.40, .86, .30, 1.10, 1.22, .77], [1.98, .87, .30, 1.14, 1.92, .72], [1.50, .87, .30, 1.15, 1.97, .73], [1.02, .87, .30, 1.15, 1.95, .72]];
  const b = loft(B, near ? st : [st[0], st[2], st[3], st[5]], { ks: near ? undefined : [1, 4, 5, 7], mat: (i, k) => (near && k === 3 && i < 2 ? "head" : k === 1 && near ? "dark" : "paint"), front: (k) => (k < 3 ? "dark" : "paint"), back: (k) => (k === 4 ? "glass" : "paint") });
  b.pane(near ? 2 : 1, .06, .93, .93); b.side([[2.20, 1.19], [1.94, 1.82], [1.22, 1.87], [1.22, 1.19]], "glass");
  B.box(-2.45, 1.0, .40, .66, -.42, .42, "line");
  if (box) { B.box(-2.55, .92, .72, 2.50, -.88, .88, "white"); if (near) { B.box(-2.56, .93, .70, .78, -.89, .89, "steel"); B.box(-2.565, -2.54, .80, 2.45, -.012, .012, "line"); for (const z of [-.55, .55]) B.box(-2.58, -2.55, .85, 2.42, z - .015, z + .015, "steel"); } }
  else if (near) { B.box(-2.55, .94, .72, .80, -.87, .87, "steel"); for (const s of [1, -1]) B.box(-2.55, .94, .72, 1.18, Math.min(s * .83, s * .88), Math.max(s * .83, s * .88), "paint"); B.box(-2.56, -2.51, .72, 1.18, -.88, .88, "paint"); B.box(.90, .95, .72, 1.62, -.80, .80, "steel"); }
  else B.box(-2.55, .94, .72, 1.18, -.88, .88, "paint", "steel");
  for (const s of [1, -1]) {
    B.poly([[-2.57, .52, s * .50], [-2.57, .66, s * .50], [-2.57, .66, s * .84], [-2.57, .52, s * .84]], [-1, 0, 0], "tail");
    if (near) { const z = s * .98; B.box(2.12, 2.20, 1.25, 1.62, Math.min(z, z + s * .16), Math.max(z, z + s * .16), "dark"); b.seam(1.15, s); }
    else B.poly([[2.55, .84, s * .40], [2.55, .98, s * .40], [2.47, .98, s * .84], [2.47, .84, s * .84]], [1, 0, 0], "head");
  }
  B.box(-2.56, -2.50, .50, .68, -.86, .86, "dark"); if (near) { B.poly([[-2.575, .50, -.26], [-2.575, .61, -.26], [-2.575, .61, .26], [-2.575, .50, .26]], [-1, 0, 0], "plate"); B.poly([[2.552, .42, -.26], [2.552, .53, -.26], [2.552, .53, .26], [2.552, .42, .26]], [1, 0, 0], "plate"); }
  wheels(B, near ? b : null, [1.72, -1.60], .31, .905, near); return B.done();
}
/** 시내버스: 창 띠와 앞유리가 이어진 상자형. 문은 오른쪽(우측통행) */
function bus(near) {
  const B = builder(), st = [[5.45, 1.08, .42, 1.10, 2.95, 1.00], [5.36, 1.21, .34, 1.15, 3.02, 1.12], [5.00, 1.25, .32, 1.15, 3.06, 1.17], [-5.10, 1.25, .32, 1.15, 3.06, 1.17], [-5.38, 1.21, .34, 1.15, 3.02, 1.12], [-5.45, 1.08, .42, 1.15, 2.95, 1.00]], n = 4;
  const b = loft(B, near ? st : [st[0], st[2], st[3], st[5]], { ks: near ? undefined : [1, 4, 5, 7], mat: (i, k) => (near && k === 3 && i < 2 ? "head" : near && k === 3 && i >= n - 1 ? "tail" : k === 1 && near ? "dark" : k === 4 && near ? "dark" : k > 4 ? "white" : "paint"), front: (k) => (k === 4 ? "glass" : k === 1 ? "dark" : "paint"), back: (k) => (k === 1 ? "dark" : "paint") });
  if (near) {
    const door = [[4.86, 3.86], [.55, -.75]];
    for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const a = 4.90 - i * 1.225, e = a - 1.15; if (s > 0 && door.some(([p, q]) => a > q + .1 && e < p - .1)) continue; b.side([[a, 1.24], [a, 2.62], [e, 2.62], [e, 1.24]], "glass", .012, s); }
    for (const [p, q] of door) { b.side([[p, .46], [p, 2.62], [q, 2.62], [q, .46]], "glass", .014, 1); const m = (p + q) / 2; b.side([[m - .02, .46], [m - .02, 2.62], [m + .02, 2.62], [m + .02, .46]], "dark", .02, 1); }
    B.box(-3.6, -1.0, 3.05, 3.27, -.78, .78, "white"); B.box(5.44, 5.47, 2.62, 2.92, -.92, .92, "line");
    B.poly([[-5.462, 1.75, -.85], [-5.462, 2.65, -.80], [-5.462, 2.65, .80], [-5.462, 1.75, .85]], [-1, 0, 0], "glass"); for (const s of [-1, 1]) B.box(5.42, 5.62, 1.75, 2.30, s * 1.27 - .09, s * 1.27 + .09, "dark");
    B.poly([[5.462, .47, -.26], [5.462, .58, -.26], [5.462, .58, .26], [5.462, .47, .26]], [1, 0, 0], "plate"); B.poly([[-5.462, .62, -.26], [-5.462, .73, -.26], [-5.462, .73, .26], [-5.462, .62, .26]], [-1, 0, 0], "plate");
  } else {
    b.side([[4.95, 1.22], [4.95, 2.64], [-4.95, 2.64], [-4.95, 1.22]], "glass"); B.box(-3.6, -1.0, 3.05, 3.27, -.78, .78, "white");
    for (const s of [1, -1]) { B.poly([[5.47, .92, s * .62], [5.47, 1.08, s * .62], [5.40, 1.08, s * 1.18], [5.40, .92, s * 1.18]], [1, 0, 0], "head"); B.poly([[-5.47, .92, s * .75], [-5.47, 1.12, s * .75], [-5.40, 1.12, s * 1.18], [-5.40, .92, s * 1.18]], [-1, 0, 0], "tail"); }
  }
  wheels(B, near ? b : null, [2.80, -2.90], .48, 1.285, near); return B.done();
}

/** 차체 재질 하나를 모든 차가 함께 쓴다: 칠은 차마다 다른 색, 유리와 칠에는 하늘과 건너편 거리가 비친다 */
function carMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide }); m.userData.look = true;                       // 밤 거리 빛을 여기서 직접 받는다(look.js litByStreet 를 덧씌우지 않게)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = "attribute vec3 aK; attribute float aBr; varying vec3 vK, vWp, vWn; varying float vBr;\n" + sh.vertexShader.replace("#include <color_vertex>", "vColor = color; vK = aK; vBr = aBr;\n#ifdef USE_INSTANCING_COLOR\n vColor *= mix( vec3( 1. ), instanceColor, aK.x );\n#endif")
      .replace("#include <project_vertex>", "#include <project_vertex>\n { mat4 M = modelMatrix;\n#ifdef USE_INSTANCING\n M = M * instanceMatrix;\n#endif\n vWp = ( M * vec4( transformed, 1. ) ).xyz; vWn = mat3( M ) * normal; }");
    sh.fragmentShader = "varying vec3 vK, vWp, vWn; varying float vBr;\n" + GLSL + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * streetLight( vWp ) * .75;
      if ( vK.z > .5 ) totalEmissiveRadiance += vK.z < 1.5 ? vec3( 1., .90, .72 ) * uNight * 3.4 : vK.z < 2.5 ? vec3( 1., .018, .010 ) * ( .06 + uNight * 1.1 + vBr * ( .75 + uNight * 2.4 ) ) : vec3( 1., .78, .42 ) * uNight * 1.1;`)
      .replace("#include <opaque_fragment>", `{ vec3 V = normalize( vWp - cameraPosition ), N = normalize( vWn ); float c = 1. - max( dot( - V, N ), 0. ), c2 = c * c;
      vec3 r = reflCol( reflect( V, N ), .35 ); outgoingLight += r * vK.y * ( .10 + .62 * c2 * c2 * c ) * mix( 1., .5, uNight );
      outgoingLight += uSunC * vK.y * .9 * pow( max( dot( reflect( V, N ), uSunD ), 0. ), 90. ); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "car"; return m;
}
/** 차 밑 바닥에 까는 판: 낮에는 차체 그늘, 밤에는 전조등이 비춘 자리와 후미등의 붉은 빛. 차마다 (길이, 폭)을 instanceColor 로 받는다 */
function floorMesh(count) {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.ShaderMaterial({ uniforms: { uNight: U.uNight }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform float uNight; varying vec2 p, d; varying float b; void main(){ d = instanceColor.xy * .5; b = instanceColor.z; float far = step( .01, uNight );
      p = vec2( position.x < 0. ? - d.x - 1.2 - 1.6 * far : d.x + 1. + 14. * far, position.z * ( d.y + .7 + 2.6 * far ) ); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( p.x, .02, p.y, 1. ); }`,
    fragmentShader: `uniform float uNight; varying vec2 p, d; varying float b;
      void main(){ vec2 q = max( abs( p ) - d + vec2( .25, .15 ), 0. ); float a = .62 * ( 1. - smoothstep( 0., .75, length( q ) ) );
        float x = p.x - d.x; vec3 c = vec3( 0. );
        if ( uNight > .01 ) { float s = .55 + .13 * max( x, 0. ), u1 = ( p.y - d.y * .62 ) / s, u2 = ( p.y + d.y * .62 ) / s, l = exp( - u1 * u1 ) + exp( - u2 * u2 );
          c = vec3( 1., .88, .68 ) * ${LITE ? ".038" : ".065"} * l * smoothstep( -.1, 1.6, x ) * pow( 1. - smoothstep( 0., 14., x ), 1.6 );
          c += vec3( 1., .06, .03 ) * ( .035 + .05 * b ) * ( 1. - smoothstep( 0., 2.4, - x - 2. * d.x ) ) * step( x, - 2. * d.x + .1 ) * ( 1. - smoothstep( d.y * .7, d.y + 1., abs( p.y ) ) ); }
        gl_FragColor = vec4( c * uNight, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  m.userData.look = true; const f = new THREE.InstancedMesh(g, m, count); f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); f.renderOrder = 1; return f;
}

/** 차종 표: 길이·폭(그늘), 먼 모양의 이름 */
export const SHAPES = {
  sedan: { L: 4.68, W: 1.86, far: "sedan", make: () => sedanLike(CAR.sedan, true) }, taxi: { L: 4.68, W: 1.86, far: "sedan", make: () => sedanLike(CAR.sedan, true, true) },
  compact: { L: 3.56, W: 1.6, far: "compact", make: () => sedanLike(CAR.compact, true) }, suv: { L: 4.71, W: 1.93, far: "suv", make: () => sedanLike(CAR.suv, true) },
  truck: { L: 5.1, W: 1.76, far: "truck", make: () => truck(true, false) }, boxtruck: { L: 5.1, W: 1.76, far: "boxtruck", make: () => truck(true, true) }, bus: { L: 10.9, W: 2.5, far: "bus", make: () => bus(true) },
};
const FAR = { sedan: () => sedanLike(CAR.sedan, false), compact: () => sedanLike(CAR.compact, false), suv: () => sedanLike(CAR.suv, false), truck: () => truck(false, false), boxtruck: () => truck(false, true), bus: () => bus(false) };
/** 가까운 모양을 그리는 거리(m) */
export const NEAR = LITE ? 45 : 130, MID = LITE ? 220 : 520;      // MID 밖은 바퀴·유리판 없이 색만 나눈 점 같은 모양
/** 아주 먼 모양(약 30 삼각형): 아래 차체와 위 유리·지붕 상자. h = [어깨 높이, 전체 높이], c = [유리칸 뒤 x, 앞 x] */
function dot(L, W, h, c, top = "paint", low = "paint") { const B = builder(), x = L / 2; B.box(-x, x, .28, h[0], -W / 2, W / 2, low); B.box(c[0], c[1], h[0], h[1], -W * .42, W * .42, "glass", top); B.box(x - .02, x + .03, h[0] - .28, h[0] - .12, -W * .42, W * .42, "head"); B.box(-x - .03, -x + .02, h[0] - .28, h[0] - .12, -W * .42, W * .42, "tail"); return B.done(); }
const DOT = { sedan: () => dot(4.6, 1.84, [.96, 1.44], [-1.5, .7]), compact: () => dot(3.5, 1.58, [.96, 1.48], [-1.5, .75]), suv: () => dot(4.6, 1.9, [1.1, 1.68], [-2.0, .8]), truck: () => dot(5.1, 1.74, [1.15, 1.94], [1.02, 2.4]), boxtruck: () => { const B = builder(); B.box(-2.55, .92, .4, 2.5, -.88, .88, "white"); B.box(1, 2.5, .3, 1.15, -.86, .86, "paint"); B.box(1.02, 2.3, 1.15, 1.94, -.76, .76, "glass", "paint"); return B.done(); }, bus: () => dot(10.9, 2.48, [1.18, 3.06], [-5.4, 5.4], "white") };
/** 차 묶음을 만든다. counts = 차종별 대수. put(차종, 단계 0 가까움 1 멂 2 아주 멂, 행렬, 색, 바닥 판, 브레이크 0~1) 을 차마다 부르고 begin/end 로 감싼다 */
export function createCarMeshes(counts) {
  const mat = carMaterial(), group = new THREE.Group(), near = {}, far = {}, dots = {}, all = [];
  const mk = (g, n, shadow) => { const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); const br = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); br.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aBr", br); m.castShadow = shadow; m.frustumCulled = false; m.count = 0; m.visible = false; group.add(m); all.push(m); return m; };
  const farN = {}; for (const [k, n] of Object.entries(counts)) if (n) { near[k] = mk(SHAPES[k].make(), n, true); farN[SHAPES[k].far] = (farN[SHAPES[k].far] || 0) + n; }
  for (const [k, n] of Object.entries(farN)) { far[k] = mk(FAR[k](), n, !LITE); dots[k] = mk(DOT[k](), n, false); }
  const total = Object.values(counts).reduce((a, b) => a + b, 0), floor = floorMesh(total); floor.frustumCulled = false; floor.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(floor);
  return {
    group, all,
    begin() { for (const m of all) m.count = 0; floor.count = 0; },
    put(kind, lod, m4, col, ground, brake = 0) {
      const s = SHAPES[kind], m = lod === 0 ? near[kind] : (lod === 1 ? far : dots)[s.far], i = m.count++;
      m.setMatrixAt(i, m4);
      col.toArray(m.instanceColor.array, i * 3); m.geometry.attributes.aBr.setX(i, brake);
      if (ground) { const j = floor.count++; floor.setMatrixAt(j, m4); floor.instanceColor.setXYZ(j, s.L, s.W, brake); }
    },
    end() { for (const m of [...all, floor]) { m.visible = m.count > 0; for (const [a, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3], [m.geometry.attributes.aBr, 1]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * n); a.needsUpdate = true; } } },
    get drawn() { return all.reduce((a, m) => a + m.count, 0); },
  };
}
