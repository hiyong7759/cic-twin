// 보행자: 보도를 걷고, 서로 비켜 가고, 차도 앞에서 돌아서거나 횡단보도로 건너고, 업장이 많은 곳과 낮에 더 많다. 모양은 people.js.
// 사람 수·시간대 비율·옷차림은 임의 값이고 실제 유동인구 자료가 아니다. 걷는 길은 조각의 walks(보도 둘레 선), 업장이 많은 곳은 건물의 업장 수(biz).
// 바뀌는 정보: 시각(look.js uHour)에 따라 나와 있는 사람 수, 계절(화면의 계절 선택)에 따라 옷차림.
import * as THREE from "three";
import { rand, makePath, sample } from "./traffic.js";
import { share } from "./drive.js";
import { U } from "./look.js";
import { createPeopleMeshes, rowOf, WEAR, KIDS, P_NEAR, P_MID, STRIDE } from "./people.js";

const HOURS = [.05, .03, .02, .02, .03, .08, .22, .55, .85, .75, .75, .85, 1, .95, .85, .85, .9, .95, 1, .9, .7, .48, .28, .13];
const KID_HOURS = [0, 0, 0, 0, 0, 0, .05, .5, .9, .35, .3, .35, .5, .7, 1, 1, 1, .9, .7, .45, .2, .06, 0, 0];
const HALF = [2.9, 5.5, 9, 12];                              // 차로 수별로 보도 선이 이보다 안쪽이면 차도 위(m, 보도 선과 도로 가운데 선의 거리를 재서 정함)
const CROSS = 9, STEP = 3, CELL = 24, HOT = 45;              // 걸어서 건너는 골목 어귀의 최대 폭, 살피는 간격, 격자 크기, 업장 둘레(m)

/** 보도 선에서 차도 위 토막을 빼고 걸을 수 있는 구간을 만든다. 골목(한 차로) 어귀는 짧으면 건널목으로 이어 준다 */
function stretches(paths, roads) {
  const grid = new Map(), key = (x, z) => x * 65536 + z, put = (x, z, v) => { const k = key(x, z), l = grid.get(k); l ? l.push(v) : grid.set(k, [v]); };
  for (const r of roads) { const h = HALF[Math.min(r.l, 4) - 1]; for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], v = [a[0], a[2], b[0] - a[0], b[2] - a[2], h, r.l]; for (let x = Math.floor((Math.min(a[0], b[0]) - h) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + h) / CELL); x++) for (let z = Math.floor((Math.min(a[2], b[2]) - h) / CELL); z <= Math.floor((Math.max(a[2], b[2]) + h) / CELL); z++) put(x, z, v); } }
  const on = (x, z) => { let m = 0; for (const [ax, az, dx, dz, h, l] of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ex = x - ax - t * dx, ez = z - az - t * dz; if (ex * ex + ez * ez < h * h) m = Math.max(m, l); } return m; };
  const out = [], P = new THREE.Vector3(), D = new THREE.Vector3();
  paths.forEach((path, pi) => {
    const n = Math.floor(path.len / STEP); if (n < 4) return;
    const lane = new Uint8Array(n), xz = new Float32Array(n * 2); let seg = 0; for (let i = 0; i < n; i++) { seg = sample(path, i * STEP, seg, P, D); lane[i] = on(P.x, P.z); xz[i * 2] = P.x; xz[i * 2 + 1] = P.z; }
    let s0 = 0; while (s0 < n && !lane[s0]) s0++;
    if (s0 === n) { out.push({ pi, a: 0, n, loop: true, cross: [], xz }); return; }
    // 막힌 곳 하나에서 시작해 한 바퀴 돌며 구간을 나눈다
    let cur = null;
    for (let k = 0; k <= n;) {
      const i = (s0 + k) % n; let j = k; while (j < n && !!lane[(s0 + j) % n] === !!lane[i]) j++;
      if (k >= n) break;
      if (lane[i]) { let big = 0; for (let q = k; q < j; q++) big = Math.max(big, lane[(s0 + q) % n]); if (cur && big < 2 && (j - k) * STEP <= CROSS && j < n) cur.cross.push([(s0 + k - 1) * STEP, (s0 + j) * STEP]); else cur = null; }
      else if (cur) cur.n = s0 + j - cur.i0; else { cur = { pi, i0: s0 + k, a: (s0 + k) * STEP, n: j - k, cross: [], xz }; out.push(cur); }
      k = j;
    }
  });
  return out.filter((o) => o.n * STEP > 9);
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), P = new THREE.Vector3(), Dv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** opt = {ground(x, z) 땅 높이, roads 조각의 도로, hot [{x, z, n 업장 수}], season, cars 차 목록(건널목에서 살핀다)} */
export function makePeople(scene, walksData, minH, count, { ground = null, roads = [], hot = [], season = "autumn", cars = [], sheet = null } = {}) {
  const paths = walksData.map((w) => makePath(w, minH)), runs = stretches(paths, roads), wear = WEAR[season] || WEAR.autumn;
  // 자리마다 가중치: 기본 + 둘레 업장 수
  const hg = new Map(); for (const h of hot) { const k = Math.floor(h.x / HOT) * 65536 + Math.floor(h.z / HOT); hg.set(k, (hg.get(k) || 0) + h.n); }
  const spots = []; let sum = 0;
  for (const r of runs) { const i0 = r.a / STEP, n0 = r.xz.length / 2; for (let i = 2; i < r.n - 1; i += 6) { const k = ((i0 + i) % n0) * 2, X = Math.floor(r.xz[k] / HOT), Z = Math.floor(r.xz[k + 1] / HOT); let h = 0; for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) h += (hg.get((X + x) * 65536 + Z + z) || 0) * (x || z ? .4 : 1); sum += .22 + Math.min(2.6, h * .07); spots.push([sum, r, r.a + i * STEP]); } }
  if (!spots.length) count = 0;                             // 불러온 조각에 보도가 없으면 사람 없이 둔다
  const spot = () => { const x = rand() * sum; let a = 0, b = spots.length - 1; while (a < b) { const m = (a + b) >> 1; spots[m][0] < x ? (a = m + 1) : (b = m); } return spots[a]; };
  const kinds = Object.keys(wear), kid = kinds.find((k) => KIDS.includes(k)), adults = kinds.filter((k) => k !== kid), wsum = adults.reduce((a, k) => a + wear[k], 0), counts = Object.fromEntries(kinds.map((k) => [k, 0]));
  const people = [];
  const dress = (p, child) => { let r = rand() * wsum; p.child = child; p.kind = child ? kid : adults.find((k) => (r -= wear[k]) < 0) ?? adults[0]; const f = rand(); p.k = child ? .64 + f * .16 : (["man", "padding", "tee"].includes(p.kind) ? .96 : .89) + f * .07; p.row = rowOf(season, Math.floor(rand() * 1e6)); counts[p.kind]++; return p; };      // k = 몸 자료의 키 1.78m 에 곱하는 배율
  while (people.length < count) {
    const [, r, h] = spot(), R = 50 + rand() * 130, still = rand() < .12, dir = rand() < .5 ? 1 : -1, group = rand() < (still ? .5 : .2) && people.length < count - 1;
    const p = dress({ r, path: paths[r.pi], s: h, seg: 0, dir, lo: r.loop ? h - R : Math.max(r.a + .5, h - R), hi: r.loop ? h + R : Math.min(r.a + (r.n - 1) * STEP - .5, h + R), v0: 1.1 + rand() * .45, ph: rand(), still, wait: 0, home: still ? (rand() < .5 ? .75 : -.75) : .12 + rand() * .6, sway: .12 + rand() * .08, yaw: 0, rank: rand(), mate: null }, !still && !group && rand() < .1);
    p.w = p.dir * p.home; p.face = rand() * 6.28; p.v = p.child ? p.v0 * .85 : p.v0; people.push(p);
    if (group) { const c = dress({ r, path: p.path, seg: 0, ph: rand(), still, wait: 0, sway: .15, yaw: 0, rank: p.rank, mate: p, ds: rand() * .3 - .15, look: -1 }, rand() < .4); if (still) p.look = 1; if (c.child) p.v *= .85; p.home = .68; p.w = p.dir * .68; people.push(c); }      // 둘이 나란히: 같이 걷거나 마주 보고 서 있다
  }
  // ---------- 횡단보도: 보도를 걷다가 횡단보도 끝을 지나면 가끔 건너편 보도로 건너간다 ----------
  const ZC = 8, zg = new Map(), links = new Map(); let zebraV = -1;      // zg: 걷는 구간의 점 격자, links: 구간 → 닿은 횡단보도 [{ s, cr, side }]
  for (const r of runs) { const n0 = r.xz.length / 2, i0 = Math.round(r.a / STEP); for (let i = 0; i < r.n; i++) { const k = ((i0 + i) % n0) * 2, q = Math.floor(r.xz[k] / ZC) * 65536 + Math.floor(r.xz[k + 1] / ZC), l = zg.get(q), v = [r, r.a + i * STEP, r.xz[k], r.xz[k + 1]]; l ? l.push(v) : zg.set(q, [v]); } }
  /** 횡단보도 끝에서 가장 가까운 보도 자리(8m 안) */
  const nearRun = ([x, z]) => { let best = 8, o = null; const X = Math.floor(x / ZC), Z = Math.floor(z / ZC); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const v of zg.get((X + a) * 65536 + Z + b) || []) { const d = Math.hypot(v[2] - x, v[3] - z); if (d < best) { best = d; o = v; } } return o; };
  function link() {
    zebraV = sheet.zebraV; links.clear();
    for (const c of sheet.zebras) { c.ends = [nearRun(c.A), nearRun(c.B)]; if (!c.ends[0] || !c.ends[1]) continue; c.ends.forEach((v, side) => { const l = links.get(v[0]), o = { s: v[1], cr: c, side }; l ? l.push(o) : links.set(v[0], [o]); }); }
  }
  /** 지금 건너기 시작해도 되는가: 횡단보도로 다가오거나 교차로 안에서 이쪽으로 도는 차가 없어야 한다. 멈춰 있는 차는 괜찮다 */
  function calm(c) { return !cars.some((o) => { if (o.off || o.far) return false; const d = Math.hypot(o.X - c.x, o.Z - c.z); return d < o.L / 2 + 3 || (o.go ? d < 30 : o.v > .6 && d < 11 + o.v * 2.4); }); }
  /** 건너기 시작: 지금 자리 → 횡단보도 이쪽 끝 → 저쪽 끝 → 건너편 보도 */
  function depart(p, l) {
    const c = l.cr, a = l.side ? c.B : c.A, b = l.side ? c.A : c.B, to = c.ends[1 - l.side], j = (rand() - .5) * 1.8, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, ox = -dz / L * j, oz = dx / L * j;      // j = 폭 3m 안에서 비낀 자리
    p.cx = { c, to, pts: [[p.X, p.Z], [a[0] + ox, a[1] + oz], [b[0] + ox, b[1] + oz], [to[2], to[3]]], i: 0, d: 0, wait: 0 };
  }
  function cross(p, dt) {
    const x = p.cx; p.step = 0;
    if (x.i === 1 && !x.go) { if ((x.c.hold > 0 && x.c.left > 6) || calm(x.c)) { x.go = true; } else { x.wait += dt; p.ph = (p.ph + dt * p.sway) % 1; if (x.wait > 45) { p.cx = null; p.seen = false; } return; } }      // 오래 못 건너면 그냥 가던 길로
    const a = x.pts[x.i], b = x.pts[x.i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), v = p.v * (x.i === 1 ? 1.12 : 1), m = Math.min(v * dt, l - x.d);
    if (x.i === 1) { x.c.hold = .7; x.c.left = Math.max(x.c.left || 0, l - x.d); } x.d += v * dt; p.step = m; p.ph = (p.ph + m / (STRIDE * p.k)) % 1;
    if (x.d >= l) { x.i++; x.d = 0; if (x.i === 2) x.c.rest = 14; if (x.i > 2) { const [r, s] = x.to, R = 40 + rand() * 120; Object.assign(p, { r, path: paths[r.pi], s, seg: 0, w: 0, dir: rand() < .5 ? 1 : -1, lo: r.loop ? s - R : Math.max(r.a + .5, s - R), hi: r.loop ? s + R : Math.min(r.a + (r.n - 1) * STEP - .5, s + R), cx: null, tired: 25 }); } }
  }
  const mesh = createPeopleMeshes(counts), { group } = mesh; scene.add(group);
  const ball = new THREE.Sphere(new THREE.Vector3(), 2), FAR2 = 600 * 600, FLOOR2 = P_MID * P_MID, ZR2 = 230 * 230;      // ZR = 횡단보도 자리를 재 둔 범위(도로판, roadsheet.js)
  let frame = 0, hourAt = -9; const near = new Map();
  /** 시각에 맞춰 나와 있는 사람을 바꾼다. 보이는 사람은 눈앞에서 없애지 않는다(시각을 크게 옮겼을 때만 한꺼번에) */
  function setHour() {
    const h = U.uHour.value, a = share(HOURS, h), b = share(KID_HOURS, h), jump = Math.abs(h - hourAt) > .3; hourAt = h;
    for (const p of people) { const off = p.rank > (p.child || p.mate?.child ? Math.min(b, a) : a); if (off !== !!p.off && (jump || !p.seen)) p.off = off; }
    for (const p of people) if (p.mate?.off) p.off = true;
  }
  /** 건널목 앞: 가까이 오는 차가 있으면 기다린다 */
  function clear(p, c) { sample(p.path, ((c[0] + c[1]) / 2 % p.path.len + p.path.len) % p.path.len, 0, P, Dv); return !cars.some((o) => !o.off && !o.far && (o.X - P.x) ** 2 + (o.Z - P.z) ** 2 < (o.v > 1 ? 22 : 5) ** 2); }
  function walk(p, dt) {
    if (p.mate) { const m = p.mate; p.r = m.r; p.path = m.path; p.dir = m.dir; p.s = m.s + (m.still ? .8 : p.ds); p.w = m.still ? m.w : m.w - m.dir * .62; p.wait = m.wait; if (!m.still && !(m.wait > 0)) p.ph = (p.ph + (m.step || 0) / (STRIDE * p.k)) % 1; else p.ph = (p.ph + dt * p.sway) % 1; return; }
    if (p.cx) return cross(p, dt);
    if (p.still) { p.ph = (p.ph + dt * p.sway) % 1; return; }
    if (p.wait > 0) { p.wait -= dt; p.step = 0; p.ph = (p.ph + dt * p.sway) % 1; if (p.wait > 0) return; if (p.turn) { p.turn = false; p.dir = -p.dir; } }
    let v = p.v, push = 0; const L = p.near && near.get(p.path);
    if (L) for (const o of L) if (o !== p && o.mate !== p) { const ds = (o.s - p.s) * p.dir, dw = o.w - p.w; if (Math.abs(ds) < 1.5 && Math.abs(dw) < .62) { push -= Math.sign(dw || p.home - .4) * (.62 - Math.abs(dw)) * 3; if (ds > 0 && ds < .75 && Math.abs(dw) < .35) v = Math.min(v, o.still || o.wait > 0 || o.dir !== p.dir ? .35 : o.v * .8); } }      // 앞사람과 겹치면 옆으로 비켜 지나간다
    p.w = Math.max(-.95, Math.min(.95, p.w + (push + (p.dir * p.home - p.w) * .5) * dt)); 
    const m = v * dt, next = p.s + m * p.dir;
    if (next > p.hi || next < p.lo) { p.wait = 1.5 + rand() * 5; p.turn = true; return; }
    if (p.r.cross.length && !p.child) for (const c of p.r.cross) { const e = p.dir > 0 ? c[0] : c[1]; if ((p.s - e) * p.dir <= 0 && (next - e) * p.dir > 0 && !clear(p, c)) { p.wait = .8; p.step = 0; return; } }
    if (p.tired > 0) p.tired -= dt; else if (p.close0 && links.size) for (const l of links.get(p.r) || []) { let e = l.s; if (p.r.loop) e += Math.round((p.s - e) / p.path.len) * p.path.len; if ((p.s - e) * p.dir <= 0 && (next - e) * p.dir > 0) { p.tired = 12; if (!(l.cr.rest > 0) && rand() < .6) { depart(p, l); return; } } }
    p.s = next; p.step = m; p.ph = (p.ph + m / (STRIDE * p.k)) % 1;      // 나아간 거리만큼 걸음이 돌아 발이 미끄러지지 않는다
  }
  /** view = 카메라 시야(THREE.Frustum). 주면 화면 밖 사람은 담지 않는다(움직임은 계속된다) */
  function update(dt, cam, view) {
    if (!group.visible) { if (sheet) for (const c of sheet.zebras) c.hold = 0; return; }
    if (sheet) { if (zebraV !== sheet.zebraV) link(); for (const c of sheet.zebras) { c.hold = Math.max(0, c.hold - dt); c.rest = Math.max(0, c.rest - dt); c.left = 0; } }
    if (frame++ % 20 === 0 || Math.abs(U.uHour.value - hourAt) > .3) setHour();
    near.clear(); for (const p of people) if (p.near && !p.off) { const l = near.get(p.path); l ? l.push(p) : near.set(p.path, [p]); }
    mesh.begin();
    people.forEach((p, i) => {
      const was = p.seen; p.seen = false; if (p.off) { p.near = false; return; }
      walk(p, dt);
      if (p.far && (frame + i) % 30) return;                 // 먼 보행자: 이동만
      if (view && !was && p.close === false && (frame + i) % 4) return;      // 화면 밖 사람은 네 프레임에 한 번만 자리를 다시 잡는다
      p.seg = sample(p.path, (p.s % p.path.len + p.path.len) % p.path.len, p.seg, P, Dv);
      const h = Math.hypot(Dv.x, Dv.z) || 1; P.x -= Dv.z / h * p.w; P.z += Dv.x / h * p.w;      // w = 보도 선에서 오른쪽으로 비낀 거리(선의 방향 기준)
      const lead = p.mate || p, x = lead.cx; if (x && lead.X !== undefined) { const a = x.pts[x.i], b = x.pts[x.i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, x.d / l), o = p.mate ? .62 : 0; Dv.set((b[0] - a[0]) / l, 0, (b[1] - a[1]) / l); P.x = a[0] + (b[0] - a[0]) * t - Dv.z * o; P.z = a[1] + (b[1] - a[1]) * t + Dv.x * o; }
      p.X = P.x; p.Z = P.z; p.far = !!cam && (P.x - cam.x) ** 2 + (P.z - cam.z) ** 2 > FAR2;
      if (p.far) { p.near = p.close0 = false; return; }
      const d2 = cam ? (P.x - cam.x) ** 2 + (P.y - cam.y) ** 2 + (P.z - cam.z) ** 2 : 0; p.near = d2 < FLOOR2; p.close = d2 < 900; p.close0 = d2 < ZR2;
      const sg = x ? 1 : p.still && p.look ? p.look : p.dir, to = p.still && !p.look ? p.face : Math.atan2(-Dv.z * sg, Dv.x * sg), dy = Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)); p.yaw += p.set ? dy * Math.min(1, dt * 5) : dy; p.set = true;      // 몸은 천천히 돌린다
      ball.center.copy(P); if (view && d2 > 400 && !view.intersectsSphere(ball)) return;       // 20m 안은 화면 밖이어도 그림자가 들어올 수 있어 그린다
      p.seen = true;
      if (ground && (p.near || x)) { const y = ground(P.x, P.z); if (y !== null && Math.abs(y - P.y) < 1.5) P.y = y + 0.01; }
      m4.compose(P, q.setFromAxisAngle(UP, p.yaw), sc.setScalar(p.k));
      mesh.put(p.kind, d2 < P_NEAR * P_NEAR ? 0 : d2 < P_MID * P_MID ? 1 : 2, m4, p.ph, p.row, !p.still && !(p.wait > 0) && !(x && x.i === 1 && !x.go));
    });
    mesh.end();
  }
  return { group, update, count, list: people, meshes: mesh.all, get drawn() { return mesh.drawn; } };
}
