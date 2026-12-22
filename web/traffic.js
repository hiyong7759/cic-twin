// 차량(도로 중심선 그래프 주행)과 보행자(보도 순환) — 모두 InstancedMesh 로 그린다. 차 모양은 cars.js.
import * as THREE from "three";
import { createCarMeshes, NEAR, MID } from "./cars.js";

const rand = (() => { let s = 12345; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();   // 결정적 난수
const pick = (a) => a[Math.floor(rand() * a.length)];

// 경로: [[x,y,z]...] → 누적 길이 포함 구조
function makePath(p, minH) {
  const pts = p.map(([x, y, z]) => new THREE.Vector3(x, y - minH, z));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
// s 위치의 점과 진행 방향 (seg 힌트로 탐색 비용 절감)
function sample(path, s, hint, outP, outD) {
  let i = Math.min(Math.max(hint, 0), path.pts.length - 2);
  while (i < path.pts.length - 2 && path.cum[i + 1] < s) i++;
  while (i > 0 && path.cum[i] > s) i--;
  const a = path.pts[i], b = path.pts[i + 1], L = path.cum[i + 1] - path.cum[i] || 1;
  const t = Math.min(Math.max((s - path.cum[i]) / L, 0), 1);
  outP.lerpVectors(a, b, t);
  outD.subVectors(b, a).normalize();
  return i;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), P = new THREE.Vector3(), Dv = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// ---------- 차량 ----------
const CAR_TYPES = [                     // 모양 이름(cars.js SHAPES), 가중치, 색(흰·검정·회색이 많은 거리에 맞춘 임의 값)
  { name: "sedan", w: 38, cols: [0xe9eaea, 0xe9eaea, 0x17181a, 0x17181a, 0x6d7278, 0xa9adb1, 0x24344f, 0x5a1a1e] },
  { name: "compact", w: 12, cols: [0xeceded, 0xeceded, 0xb9bdbd, 0x8b9a9f, 0x93231f, 0x3d6d86, 0xd8cda8] },
  { name: "suv", w: 30, cols: [0xeeefef, 0xeeefef, 0x1a1b1d, 0x1a1b1d, 0x565c61, 0x35402f, 0x9c968a, 0x26374d] },
  { name: "truck", w: 5, cols: [0x25519a, 0x25519a, 0xe4e6e6] },
  { name: "boxtruck", w: 3, cols: [0xe4e6e6, 0x25519a] },
  { name: "bus", w: 6, cols: [0x2b7c3c, 0x2458a8, 0xb8431c] },
  { name: "taxi", w: 6, cols: [0xd9a514, 0xdcd9cf, 0xb9bdc1] },
];
const SINK = 0.1;                       // 경로는 땅보다 0.15m 위에 있다(자료). 바퀴가 떠 보이지 않게 내리는 높이(m)
/** ground(x, z) = 땅 높이. 주면 가까운 차의 앞뒤를 땅에 붙인다. 땅과 1.5m 넘게 다르면(다리·지하차도) 경로 높이를 그대로 쓴다 */
export function makeCars(scene, roadsData, minH, count = 600, ground = null) {
  const roads = roadsData.map((r) => ({ ...makePath(r.p, minH), lanes: r.l, f: r.f, t: r.t }));
  const adj = new Map();
  roads.forEach((r, i) => { for (const n of [r.f, r.t]) { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(i); } });
  const total = CAR_TYPES.reduce((s, t) => s + t.w, 0);
  // 큰길일수록 차가 많게: 가중치 = 차로수² × 길이
  const wts = roads.map((r) => (r.len < 30 ? 0 : r.lanes * r.lanes * r.len)), wsum = wts.reduce((a, b) => a + b, 0);   // 30m 미만 토막길에는 차를 두지 않는다
  if (!wsum) return null;                                   // 둘 길이 없으면 만들지 않는다 (부르는 쪽이 다음 기회에 다시 시도)
  const pickRoad = () => { let x = rand() * wsum; for (let i = 0; i < roads.length; i++) if ((x -= wts[i]) < 0) return i; return 0; };
  const cars = [], counts = {};
  for (let i = 0; i < count; i++) {
    let r = rand() * total, T = CAR_TYPES[0];
    for (const t of CAR_TYPES) { if ((r -= t.w) < 0) { T = t; break; } }
    const ri = pickRoad();
    const dir = rand() < 0.5 ? 1 : -1;
    counts[T.name] = (counts[T.name] || 0) + 1;
    cars.push({ T, r: ri, dir, s: rand() * roads[ri].len, seg: 0, lane: Math.floor(rand() * roads[ri].lanes),
      v: (/bus|truck/.test(T.name) ? 8 : 10) + rand() * 6, col: new THREE.Color(pick(T.cols)), far: false });
  }
  // 이번 프레임에 보이는 차만 차종 묶음에 담는다: 가까우면 자세한 모양, 멀면 단순한 모양, 더 멀면 그리지 않는다
  const mesh = createCarMeshes(counts), { group } = mesh; scene.add(group);

  function nextRoad(c) {
    const R = roads[c.r], node = c.dir > 0 ? R.t : R.f;
    const opts = (adj.get(node) || []).filter((i) => i !== c.r);
    let ni = c.r;                                           // 막다른 길이면 유턴
    if (opts.length) {                                       // 차로가 많은 길을 더 자주 선택
      let x = rand() * opts.reduce((s, i) => s + roads[i].lanes, 0);
      ni = opts.find((i) => (x -= roads[i].lanes) < 0) ?? opts[0];
    }
    const N = roads[ni];
    c.dir = ni === c.r ? -c.dir : N.f === node ? 1 : -1;
    c.r = ni; c.s = c.dir > 0 ? 0 : N.len; c.seg = c.dir > 0 ? 0 : N.pts.length - 2;
    c.lane = Math.min(c.lane, N.lanes - 1);
  }
  const right = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), ball = new THREE.Sphere(new THREE.Vector3(), 12);
  const FAR2 = 1500 * 1500, FLOOR2 = (NEAR * 2.5) ** 2;      // 차 밑 그늘·전조등 자리는 가까운 차에만
  let frame = 0;
  /** view = 카메라 시야(THREE.Frustum). 주면 화면 밖 차는 담지 않는다(움직임은 계속된다) */
  function update(dt, cam, view) {
    if (!group.visible) return;
    frame++;
    mesh.begin();
    cars.forEach((c, i) => {
      c.s += c.v * dt * c.dir;
      if (c.s > roads[c.r].len || c.s < 0) nextRoad(c);
      if (c.far && (frame + i) % 20) return;                 // 먼 차: 이동만 하고 20프레임마다 거리만 재확인
      const R = roads[c.r];
      c.seg = sample(R, c.s, c.seg, P, Dv);
      if (c.dir < 0) Dv.negate();
      right.set(-Dv.z, 0, Dv.x).normalize();                  // 진행 방향의 오른쪽 (우측 통행)
      P.addScaledVector(right, R.lanes === 1 ? 1.4 : 1.0 + c.lane * 3.0);   // 측정(traffic_check.py) 기반 차로 오프셋
      const d2 = cam ? (P.x - cam.x) ** 2 + (P.y - cam.y) ** 2 + (P.z - cam.z) ** 2 : 0;
      c.far = !!cam && (P.x - cam.x) ** 2 + (P.z - cam.z) ** 2 > FAR2;
      if (c.far) return;
      ball.center.copy(P); if (view && d2 > 3600 && !view.intersectsSphere(ball)) return;      // 60m 안은 화면 밖이어도 그림자가 들어올 수 있어 그린다
      const yaw = Math.atan2(-Dv.z, Dv.x); let pitch = Math.asin(Math.max(-0.3, Math.min(0.3, Dv.y)));
      P.y -= SINK;
      if (ground && d2 < FLOOR2) {
        const a = ground(P.x + Dv.x * 1.4, P.z + Dv.z * 1.4), b = ground(P.x - Dv.x * 1.4, P.z - Dv.z * 1.4);
        if (a !== null && b !== null && Math.abs((a + b) / 2 - P.y) < 1.5) { P.y = (a + b) / 2 + 0.02; pitch = Math.max(-0.3, Math.min(0.3, Math.atan2(a - b, 2.8))); }
      }
      mesh.put(c.T.name, d2 < NEAR * NEAR ? 0 : d2 < MID * MID ? 1 : 2, m4.compose(P, q.setFromEuler(e.set(0, yaw, pitch, "YZX")), ONE), c.col, d2 < FLOOR2);
    });
    mesh.end();
  }
  return { group, update, count, meshes: mesh.all, setNight() {}, get drawn() { return mesh.drawn; } };       // 등은 look.js 의 밤 값(uNight)을 셰이더가 바로 읽는다
}

// ---------- 보행자 ----------
const SHIRTS = [0xd94b4b, 0x3f6fd8, 0xf2f2f2, 0x222222, 0x3f9b5b, 0xf2c14e, 0x8e5cc4, 0xe68a3c, 0x6c7a89, 0xf08fb0, 0x2bb0b0];
const PANTS = [0x2b3445, 0x1d1d1d, 0x5a6b82, 0x8a7b62, 0xc9c2b2, 0x3a4a6b];
const SKIN = [0xf1d0b5, 0xe3b896, 0xc99a74, 0x9d7050];
const HAIR = [0x1a1a1a, 0x2f2018, 0x5a3a22, 0x8c8c8c, 0xb08850];
export function makePeople(scene, walksData, minH, count = 1500) {
  const paths = walksData.map((w) => makePath(w, minH));
  if (!paths.length) count = 0;                             // 불러온 조각에 보도가 없으면 사람 없이 둔다
  const box = (w, h, d, y) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, y, 0); return g; };
  const G = {
    torso: box(0.42, 0.58, 0.24, 0), head: new THREE.SphereGeometry(0.12, 8, 6), hair: (() => { const g = new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); return g; })(),
    leg: box(0.15, 0.8, 0.16, -0.4), arm: box(0.11, 0.6, 0.12, -0.3),
  };
  const mk = (g, n = count) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), n); return m; };
  const M = { torso: mk(G.torso), head: mk(G.head), hair: mk(G.hair), legL: mk(G.leg), legR: mk(G.leg), armL: mk(G.arm), armR: mk(G.arm) };
  const people = [];
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const pi = Math.floor(rand() * paths.length);
    const child = rand() < 0.15;
    const p = { path: pi, s: rand() * paths[pi].len, seg: 0, dir: rand() < 0.5 ? 1 : -1, side: (rand() - 0.5) * 1.4,
      v: (child ? 0.9 : 1.1) + rand() * 0.5, k: child ? 0.68 + rand() * 0.1 : 0.92 + rand() * 0.16, ph: rand() * 6.28,
      stop: rand() < 0.12 };                                   // 일부는 서 있음
    p.cols = { shirt: new THREE.Color(pick(SHIRTS)), pants: new THREE.Color(pick(PANTS)), skin: new THREE.Color(pick(SKIN)), hair: new THREE.Color(pick(HAIR)) };
    people.push(p);
    for (const m of Object.values(M)) m.setColorAt(i, c.set(0xffffff));
  }
  const group = new THREE.Group(); Object.values(M).forEach((m) => { m.frustumCulled = false; group.add(m); }); scene.add(group);
  const owner = new Int32Array(count).fill(-1);
  const PART_COL = { torso: "shirt", armL: "shirt", armR: "shirt", legL: "pants", legR: "pants", head: "skin", hair: "hair" };
  const rq = new THREE.Quaternion(), swing = new THREE.Quaternion(), X = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), side = new THREE.Vector3();
  let t = 0;
  const q2 = new THREE.Quaternion();
  let curK = 1;
  function put(mesh, i, x, y, z, sw) {          // 로컬 (x 앞, y 위, z 옆) 위치에 부위 배치, sw = 앞뒤 흔들림 각
    V.set(x, y, z).applyQuaternion(rq).add(P);
    swing.setFromAxisAngle(X, sw);
    m4.compose(V, q2.copy(rq).multiply(swing), sc.setScalar(curK)); mesh.setMatrixAt(i, m4);
  }
  const FAR2 = 600 * 600;
  let frame = 0, colorsDirty = false;
  function update(dt, cam) {
    if (!group.visible) return;
    t += dt; frame++;
    let j = 0;
    people.forEach((p, i) => {
      const path = paths[p.path];
      if (!p.stop) { p.s = (p.s + p.v * dt * p.dir + path.len) % path.len; }
      if (p.far && (frame + i) % 30) return;                 // 먼 보행자: 이동만
      p.seg = sample(path, p.s, p.seg, P, Dv);
      p.far = !!cam && (P.x - cam.x) ** 2 + (P.z - cam.z) ** 2 > FAR2;
      if (p.far) return;
      const slot = j++;
      if (owner[slot] !== i) { owner[slot] = i; for (const [k, m] of Object.entries(M)) m.setColorAt(slot, p.cols[PART_COL[k]]); colorsDirty = true; }
      if (p.dir < 0) Dv.negate();
      side.set(-Dv.z, 0, Dv.x).normalize(); P.addScaledVector(side, p.side);
      rq.setFromAxisAngle(UP, Math.atan2(-Dv.z, Dv.x));
      curK = p.k;
      const k = p.k, a = p.stop ? 0 : Math.sin(t * p.v * 5.5 + p.ph) * 0.5;
      put(M.legL, slot, 0, 0.8 * k, 0.09 * k, a);
      put(M.legR, slot, 0, 0.8 * k, -0.09 * k, -a);
      put(M.torso, slot, 0, 1.1 * k, 0, 0);
      put(M.armL, slot, 0, 1.36 * k, 0.27 * k, -a * 0.8);
      put(M.armR, slot, 0, 1.36 * k, -0.27 * k, a * 0.8);
      put(M.head, slot, 0, 1.55 * k, 0, 0);
      put(M.hair, slot, 0, 1.57 * k, 0, 0);
    });
    Object.values(M).forEach((m) => { m.count = j; m.instanceMatrix.needsUpdate = true; if (colorsDirty) m.instanceColor.needsUpdate = true; });
    colorsDirty = false;
  }
  return { group, update, count, get drawn() { return M.torso.count; } };
}
