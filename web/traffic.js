// 차량(도로 중심선 그래프 주행)과 보행자(보도 순환) — 모두 InstancedMesh 로 그린다.
import * as THREE from "three";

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
const CAR_TYPES = [                     // [길이, 폭, 차체높이, 캐빈높이, 캐빈길이비, 가중치, 색상들]
  { name: "sedan", L: 4.6, W: 1.85, H: 0.75, CH: 0.6, CL: 0.5, w: 50, cols: [0xf2f2f2, 0x1c1c1c, 0x8a8f96, 0xc8ccd2, 0x2a3f6b, 0x7a1f24] },
  { name: "suv", L: 4.8, W: 1.95, H: 0.95, CH: 0.75, CL: 0.62, w: 30, cols: [0xffffff, 0x222222, 0x5b636b, 0x3d4a3a, 0xb7b09e] },
  { name: "truck", L: 6.5, W: 2.2, H: 1.4, CH: 1.1, CL: 0.25, w: 8, cols: [0x2f62b5, 0xe8e8e8, 0x9aa0a6] },
  { name: "bus", L: 11, W: 2.5, H: 2.2, CH: 0.9, CL: 0.92, w: 6, cols: [0x2b8c3e, 0x2a64c4, 0xd9481e] },
  { name: "taxi", L: 4.6, W: 1.85, H: 0.75, CH: 0.6, CL: 0.5, w: 6, cols: [0xf2b705, 0xe7e2d6] },
];
export function makeCars(scene, roadsData, minH, count = 600) {
  const roads = roadsData.map((r) => ({ ...makePath(r.p, minH), lanes: r.l, f: r.f, t: r.t }));
  const adj = new Map();
  roads.forEach((r, i) => { for (const n of [r.f, r.t]) { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(i); } });
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const wheelG = new THREE.CylinderGeometry(0.34, 0.34, 1, 10); wheelG.rotateX(Math.PI / 2);
  const body = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), count);
  const cabin = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0x29323b }), count);
  const wheels = new THREE.InstancedMesh(wheelG, new THREE.MeshLambertMaterial({ color: 0x111111 }), count * 2);   // 앞·뒤 축
  // 전조등·후미등: 밤에 emissive 를 올림
  const headMat = new THREE.MeshLambertMaterial({ color: 0xe8e8e0, emissive: 0xfff4d6, emissiveIntensity: 0 });
  const tailMat = new THREE.MeshLambertMaterial({ color: 0x8a1d1d, emissive: 0xff2a1a, emissiveIntensity: 0 });
  const heads = new THREE.InstancedMesh(box, headMat, count), tails = new THREE.InstancedMesh(box, tailMat, count);
  body.castShadow = cabin.castShadow = true;
  const total = CAR_TYPES.reduce((s, t) => s + t.w, 0);
  // 큰길일수록 차가 많게: 가중치 = 차로수² × 길이
  const wts = roads.map((r) => (r.len < 30 ? 0 : r.lanes * r.lanes * r.len)), wsum = wts.reduce((a, b) => a + b, 0);   // 30m 미만 토막길에는 차를 두지 않는다
  if (!wsum) return null;                                   // 둘 길이 없으면 만들지 않는다 (부르는 쪽이 다음 기회에 다시 시도)
  const pickRoad = () => { let x = rand() * wsum; for (let i = 0; i < roads.length; i++) if ((x -= wts[i]) < 0) return i; return 0; };
  const cars = [];
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    let r = rand() * total, T = CAR_TYPES[0];
    for (const t of CAR_TYPES) { if ((r -= t.w) < 0) { T = t; break; } }
    const ri = pickRoad();
    const dir = rand() < 0.5 ? 1 : -1;
    cars.push({ T, r: ri, dir, s: rand() * roads[ri].len, seg: 0, lane: Math.floor(rand() * roads[ri].lanes),
      v: (T.name === "bus" || T.name === "truck" ? 8 : 10) + rand() * 6, col: new THREE.Color(pick(T.cols)), far: false });
    body.setColorAt(i, col.set(0xffffff));
  }
  const group = new THREE.Group(); group.add(body, cabin, wheels, heads, tails); scene.add(group);
  // 가까운 차만 앞쪽 슬롯에 몰아 담고 count 를 줄여 그림 (먼 차는 그리기 비용 0). 인스턴스가 움직이므로 컬링은 끔
  for (const m of [body, cabin, wheels, heads, tails]) m.frustumCulled = false;
  const owner = new Int32Array(count).fill(-1);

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
  const right = new THREE.Vector3(), tmp = new THREE.Vector3(), base = new THREE.Vector3();
  const FAR2 = 1500 * 1500;
  let frame = 0, colorsDirty = false;
  function update(dt, cam) {
    if (!group.visible) return;
    frame++;
    let j = 0;                                               // 이번 프레임에 채운 슬롯 수
    cars.forEach((c, i) => {
      c.s += c.v * dt * c.dir;
      if (c.s > roads[c.r].len || c.s < 0) nextRoad(c);
      if (c.far && (frame + i) % 20) return;                 // 먼 차: 이동만 하고 20프레임마다 거리만 재확인
      const R = roads[c.r];
      c.seg = sample(R, c.s, c.seg, P, Dv);
      if (c.dir < 0) Dv.negate();
      right.set(-Dv.z, 0, Dv.x).normalize();                  // 진행 방향의 오른쪽 (우측 통행)
      P.addScaledVector(right, R.lanes === 1 ? 1.4 : 1.0 + c.lane * 3.0);   // 측정(traffic_check.py) 기반 차로 오프셋
      c.far = !!cam && (P.x - cam.x) ** 2 + (P.z - cam.z) ** 2 > FAR2;
      if (c.far) return;
      const slot = j++;
      if (owner[slot] !== i) { owner[slot] = i; body.setColorAt(slot, c.col); colorsDirty = true; }
      const yaw = Math.atan2(-Dv.z, Dv.x), pitch = Math.asin(Math.max(-0.3, Math.min(0.3, Dv.y)));
      q.setFromEuler(e.set(0, yaw, pitch, "YZX"));
      const T = c.T;
      m4.compose(base.copy(P).addScaledVector(UP, 0.3), q, sc.set(T.L, T.H, T.W)); body.setMatrixAt(slot, m4);
      tmp.set(T.L * (T.name === "truck" ? 0.36 : -0.05), 0.3 + T.H, 0).applyQuaternion(q).add(P);   // 트럭은 캐빈이 앞쪽
      m4.compose(tmp, q, sc.set(T.L * T.CL, T.CH, T.W * 0.92)); cabin.setMatrixAt(slot, m4);
      for (const [k, fx] of [[0, 0.32], [1, -0.32]]) {
        tmp.set(T.L * fx, 0.34, 0).applyQuaternion(q).add(P);
        m4.compose(tmp, q, sc.set(1, 1, T.W * 1.02)); wheels.setMatrixAt(slot * 2 + k, m4);
      }
      tmp.set(T.L / 2 + 0.02, 0.3 + T.H * 0.45, 0).applyQuaternion(q).add(P);
      m4.compose(tmp, q, sc.set(0.08, 0.16, T.W * 0.82)); heads.setMatrixAt(slot, m4);
      tmp.set(-T.L / 2 - 0.02, 0.3 + T.H * 0.5, 0).applyQuaternion(q).add(P);
      m4.compose(tmp, q, sc.set(0.08, 0.14, T.W * 0.82)); tails.setMatrixAt(slot, m4);
    });
    body.count = cabin.count = heads.count = tails.count = j; wheels.count = j * 2;
    if (colorsDirty) { body.instanceColor.needsUpdate = true; colorsDirty = false; }
    body.instanceMatrix.needsUpdate = cabin.instanceMatrix.needsUpdate = wheels.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = tails.instanceMatrix.needsUpdate = true;
  }
  const setNight = (n) => { headMat.emissiveIntensity = n * 3; tailMat.emissiveIntensity = 0.15 + n * 2.5; };
  return { group, update, count, setNight, get drawn() { return body.count; } };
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
