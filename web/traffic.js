// 차량(도로 중심선 그래프 주행)을 InstancedMesh 로 놓는다. 차의 움직임(간격·교차로)은 drive.js, 차 모양은 cars.js, 보행자는 walkers.js.
import * as THREE from "three";
import { createCarMeshes, SHAPES, NEAR, MID } from "./cars.js";
import { makeDrive, share, CAR_HOURS } from "./drive.js";
import { U } from "./look.js";

export const rand = (() => { let s = 12345; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();   // 결정적 난수
const pick = (a) => a[Math.floor(rand() * a.length)];

// 경로: [[x,y,z]...] → 누적 길이 포함 구조
export function makePath(p, minH) {
  const pts = p.map(([x, y, z]) => new THREE.Vector3(x, y - minH, z));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
// s 위치의 점과 진행 방향 (seg 힌트로 탐색 비용 절감)
export function sample(path, s, hint, outP, outD) {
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
export function makeCars(scene, roadsData, minH, count = 600, ground = null, sheet = null, stops = []) {
  const roads = roadsData.map((r) => ({ ...makePath(r.p, minH), src: r, lanes: r.l, f: r.f, t: r.t }));
  const total = CAR_TYPES.reduce((s, t) => s + t.w, 0);
  // 큰길일수록 차가 많게: 가중치 = 차로수² × 길이
  const wts = roads.map((r) => (r.len < 30 ? 0 : r.lanes * r.lanes * r.len)), wsum = wts.reduce((a, b) => a + b, 0);   // 30m 미만 토막길에는 차를 두지 않는다
  if (!wsum) return null;                                   // 둘 길이 없으면 만들지 않는다 (부르는 쪽이 다음 기회에 다시 시도)
  const pickRoad = () => { let x = rand() * wsum; for (let i = 0; i < roads.length; i++) if ((x -= wts[i]) < 0) return i; return 0; };
  // 정류장(자료의 위치)을 가장 가까운 길의 옆에 붙인다: 길 위 자리 s 와 그쪽으로 지나는 방향(우측통행)
  const Q = new THREE.Vector3(); for (const st of stops) {
    const x = st.x, z = -st.n; let best = 26, hit = null;                 // 26m = 넓은 길 가운데 선에서 보도 안쪽 정류장까지
    for (const r of roads) for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (d < best) { best = d; hit = [r, r.cum[i] + t * (r.cum[i + 1] - r.cum[i]), (x - a.x) * -dz + (z - a.z) * dx > 0 ? 1 : -1]; } }
    if (!hit) continue; const [r, s0, dir] = hit, m = r.lanes * 3.3 + 16; if (r.len < m * 2) continue;      // 교차로에 너무 붙은 자리는 버스가 정지선과 겹치지 않게 안쪽으로 옮기고, 짧은 길이면 뺀다
    const s = Math.min(r.len - m, Math.max(m, s0)); (r.stops ??= []).push({ s, dir, id: st.id });
  }
  const cars = [], counts = {};
  for (let i = 0; i < count; i++) {
    let r = rand() * total, T = CAR_TYPES[0];
    for (const t of CAR_TYPES) { if ((r -= t.w) < 0) { T = t; break; } }
    const ri = pickRoad();
    const dir = rand() < 0.5 ? 1 : -1;
    counts[T.name] = (counts[T.name] || 0) + 1;
    cars.push({ T, r: ri, dir, s: rand() * roads[ri].len, seg: 0, lane: T.name === "bus" ? roads[ri].lanes - 1 : Math.floor(rand() * roads[ri].lanes), bus: T.name === "bus", L: SHAPES[T.name].L,
      v0: (/bus|truck/.test(T.name) ? 8 : 10) + rand() * 4, rank: (i + .5) / count, yaw: 0, X: 0, Z: 0, k: 0, col: new THREE.Color(pick(T.cols)), far: false });
  }
  // 이번 프레임에 보이는 차만 차종 묶음에 담는다: 가까우면 자세한 모양, 멀면 단순한 모양, 더 멀면 그리지 않는다
  const mesh = createCarMeshes(counts), { group } = mesh; scene.add(group);

  const drive = makeDrive(roads, cars, rand, sheet?.wide, sheet?.zebra); let hourAt = -9;
  /** 시각에 맞춰 다니는 차 수를 바꾼다. 보이는 차는 눈앞에서 없애지 않고, 시각을 크게 옮겼을 때만 한꺼번에 바꾼다 */
  function setHour() {
    const h = U.uHour.value, k = share(CAR_HOURS, h), jump = Math.abs(h - hourAt) > .3; hourAt = h;
    for (const c of cars) { const off = c.rank > k; if (off !== !!c.off && (jump || c.far || !c.seen) && (off || drive.free(c))) c.off = off; }
  }
  setHour(); drive.step(12);                                  // 처음에 겹쳐 놓인 차들이 간격을 찾을 시간
  const right = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), ball = new THREE.Sphere(new THREE.Vector3(), 13);
  const FAR2 = 1500 * 1500, FLOOR2 = (NEAR * 2.5) ** 2;      // 차 밑 그늘·전조등 자리는 가까운 차에만
  let frame = 0;
  /** view = 카메라 시야(THREE.Frustum). 주면 화면 밖 차는 담지 않는다(움직임은 계속된다) */
  function update(dt, cam, view) {
    if (!group.visible) return;
    if (frame++ % 20 === 0 || Math.abs(U.uHour.value - hourAt) > .3) setHour();
    if (dt > 0) drive.step(dt);
    mesh.begin();
    cars.forEach((c, i) => {
      if (c.off) { c.seen = false; return; }
      if (c.far && (frame + i) % 20) { c.seen = false; return; }             // 먼 차: 이동만 하고 20프레임마다 거리만 재확인
      if (view && !c.seen && c.near === false && (frame + i) % 4) return;      // 화면 밖 차는 네 프레임에 한 번만 자리를 다시 잡는다(휴대폰 계산을 줄이려고)
      const R = roads[c.r];
      c.seg = sample(R, c.s, c.seg, P, Dv);
      if (c.dir < 0) Dv.negate();
      right.set(-Dv.z, 0, Dv.x).normalize();                  // 진행 방향의 오른쪽 (우측 통행)
      const lw = R.lanes > 1 && ((frame + c.r) % 32 && R.lw !== undefined ? R.lw : (R.lw = sheet?.laneW(R.src) ?? null)), lat = R.lanes === 1 ? 1.4 : lw ? (c.lane + 0.5) * lw : 1.0 + c.lane * 3.0;      // 차로 가운데. 바닥에서 폭을 잰 길은 그 폭으로, 아니면 어림(traffic_check.py 로 확인)
      c.lat = c.turned || c.lat === undefined || !c.seen ? lat : c.lat + (lat - c.lat) * Math.min(1, dt * 1.5); P.addScaledVector(right, c.lat);
      let yaw = Math.atan2(-Dv.z, Dv.x);
      if (c.turned) { c.turned = false; c.t0 = c.trav; c.k = c.far ? 0 : 1; c.ox = c.X - P.x; c.oz = c.Z - P.z; c.oy = Math.atan2(Math.sin(c.yaw - yaw), Math.cos(c.yaw - yaw)); if (Math.hypot(c.ox, c.oz) > 14) c.k = 0; }      // 모퉁이: 앞길에서 있던 자리·방향에서 새 길로 부드럽게 옮겨 간다
      if (c.k > 0) { const w = Math.max(0, 1 - (c.trav - c.t0) / Math.max(7, Math.hypot(c.ox, c.oz) * 1.8)); c.k = w * w * (3 - 2 * w); P.x += c.ox * c.k; P.z += c.oz * c.k; yaw += c.oy * c.k; const h = Math.hypot(Dv.x, Dv.z); Dv.x = Math.cos(yaw) * h; Dv.z = -Math.sin(yaw) * h; }
      c.X = P.x; c.Z = P.z; c.yaw = yaw; c.seen = false;
      const d2 = cam ? (P.x - cam.x) ** 2 + (P.y - cam.y) ** 2 + (P.z - cam.z) ** 2 : 0;
      c.far = !!cam && (P.x - cam.x) ** 2 + (P.z - cam.z) ** 2 > FAR2;
      if (c.far) return;
      c.near = d2 < 6400; ball.center.copy(P); if (view && d2 > 3600 && !view.intersectsSphere(ball)) return;      // 60m 안은 화면 밖이어도 그림자가 들어올 수 있어 그린다
      c.seen = true; let pitch = Math.asin(Math.max(-0.3, Math.min(0.3, Dv.y)));
      P.y -= SINK;
      if (ground && d2 < FLOOR2) {
        const a = ground(P.x + Dv.x * 1.4, P.z + Dv.z * 1.4), b = ground(P.x - Dv.x * 1.4, P.z - Dv.z * 1.4);
        if (a !== null && b !== null && Math.abs((a + b) / 2 - P.y) < 1.5) { P.y = (a + b) / 2 + 0.02; pitch = Math.max(-0.3, Math.min(0.3, Math.atan2(a - b, 2.8))); }
      }
      mesh.put(c.T.name, d2 < NEAR * NEAR ? 0 : d2 < MID * MID ? 1 : 2, m4.compose(P, q.setFromEuler(e.set(0, yaw, pitch, "YZX")), ONE), c.col, d2 < FLOOR2, c.brake);
    });
    mesh.end();
  }
  return { group, update, count, list: cars, roads, meshes: mesh.all, setNight() {}, get drawn() { return mesh.drawn; } };       // 등은 look.js 의 밤 값(uNight)을 셰이더가 바로 읽는다
}
