// 차의 움직임: 앞차와 간격을 두고, 교차로에서 멈췄다 차례로 가고, 횡단보도에 사람이 있으면 기다리고, 모퉁이에서 속도를 줄이고, 버스는 정류장에 선다. 왜: 서로 뚫고 지나가는 차는 장난감처럼 보인다.
// 실제 신호 자료가 없어 신호 시간·순서는 꾸밈이다: 큰길 셋 이상이 만나는 곳은 들어오는 길마다 차례로(기다리는 차가 있는 길만), 골목이 큰길에 붙는 곳은 큰길 먼저, 골목끼리는 먼저 온 차부터.
// 바뀌는 정보: 없음(도로 연결·차로 수는 조각의 roads). 쓰는 곳: traffic.js. 그림과 상관없는 계산만 있다.
const ACC = 1.7, BRK = 2.6, GAP = 2.2, HEAD = 1.1;           // 가속·편한 감속(m/s²), 멈췄을 때 앞차와의 틈(m), 앞차와 두는 시간(초)
const GREEN = 11, CLEAR = 2.5;                                 // 길 하나가 가는 시간, 다음 길까지 비우는 시간(초)
const RJ = 5, LINE = 2.7;                                    // 교차로 모서리 반경, 횡단보도 뒤 정지선까지(roadsheet.js 가 그리는 자리와 같다)

/** 하루 중 다니는 차·사람의 비율(임의 값, 실제 교통량 아님). t = 0~24 시 */
export const share = (list, t) => { const i = Math.floor(t) % 24, a = list[i], b = list[(i + 1) % 24]; return a + (b - a) * (t % 1); };
export const CAR_HOURS = [.14, .1, .08, .08, .12, .25, .5, .85, 1, .9, .85, .85, .85, .85, .85, .9, .95, 1, 1, .85, .7, .55, .38, .24];

/** roads = [{len, lanes, f, t, pts}], cars = [{r, dir, s, lane, v0, L}]. wide(마디) = 바닥에서 잰 가장 넓은 길의 폭(아직 안 쟀으면 undefined). step(dt) 가 차마다 s·v·r·dir·lane 을 고치고, 길이 바뀐 차는 c.turned = true */
export function makeDrive(roads, cars, rand, wide = null, zebra = null) {
  /** 사람이 건너는 중인 횡단보도가 길 i 의 끝 e(0 시작, 1 끝)에 있는가 */
  const walked = (i, e) => (zebra?.(roads[i].src, e)?.hold || 0) > 0;
  const adj = new Map(); roads.forEach((r, i) => { for (const n of r.f === r.t ? [r.f] : [r.f, r.t]) (adj.get(n) || adj.set(n, []).get(n)).push(i); });
  const at = (r, end) => r.pts[end ? r.pts.length - 1 : 0];
  /** 마디(end = 0 시작, 1 끝)에서 길 안쪽을 보는 방향 */
  const face = (r, end) => { const p = r.pts, a = at(r, end); let i = end ? p.length - 1 : 0; const st = end ? -1 : 1; let b = a; while (p[i + st] && Math.hypot(b.x - a.x, b.z - a.z) < 6) { i += st; b = p[i]; } const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
  const nodes = new Map();
  for (const [k, rs] of adj) {
    const big = rs.filter((i) => roads[i].lanes > 1), w = Math.max(...rs.map((i) => roads[i].lanes * 6.5 + 1)) / 2, n = { k, rs, stop: w + RJ + LINE, base: w + RJ + LINE, who: null, t: 0, kind: rs.length < 3 ? "pass" : big.length > 2 ? "signal" : big.length ? "yield" : "first", ask: [], cur: 0, end: rand() * GREEN };
    rs.forEach((i, j) => { n["i" + i] = j; }); nodes.set(k, n);
  }
  const lists = roads.flatMap(() => [[], []]); let used = [], clock = 0;
  const node = (c) => nodes.get(c.dir > 0 ? roads[c.r].t : roads[c.r].f), prog = (c) => (c.dir > 0 ? c.s : roads[c.r].len - c.s);
  /** 다음 길을 미리 고른다: 차로가 많은 길을 더 자주, 되돌아 꺾는 길은 피한다 */
  function plan(c) {
    const R = roads[c.r], end = c.dir > 0 ? 1 : 0, nk = end ? R.t : R.f, rs = nodes.get(nk).rs, a = face(R, end), o = [];
    let sum = 0; for (const i of rs) if (i !== c.r) { const N = roads[i], e = N.f === nk ? 0 : 1, b = face(N, e), cs = -(a[0] * b[0] + a[1] * b[1]), w = N.lanes * (cs < -.6 ? .01 : cs > .7 ? 2 : 1); o.push([i, e ? -1 : 1, cs, w]); sum += w; }
    let x = rand() * sum; const p = o.find((q) => (x -= q[3]) < 0) || o[0] || [c.r, -c.dir, -1];
    c.nr = p[0]; c.nd = p[1]; c.nl = c.bus ? roads[c.nr].lanes - 1 : Math.min(c.lane, roads[c.nr].lanes - 1); c.vt = p[2] > .92 ? 99 : p[2] > .3 ? 7 : p[2] > -.6 ? 4.5 : 2.6;
  }
  for (const c of cars) { c.v = c.v0 * .6; c.trav = 99; c.vc = 99; c.brake = 0; plan(c); }
  /** 안 보이는 곳에서 서로 기다리다 꼬인 차를 빈 길로 옮긴다 */
  function relocate(c) {
    const i = Math.floor(rand() * roads.length), R = roads[i]; if (R.len < 40) return;
    const o = [c.r, c.dir, c.s, c.lane]; c.r = i; c.dir = rand() < .5 ? 1 : -1; c.s = R.len * (.2 + .3 * rand()); c.lane = c.bus ? R.lanes - 1 : Math.min(c.lane, R.lanes - 1);
    if (!free(c)) { [c.r, c.dir, c.s, c.lane] = o; return; }
    if (c.hold) c.hold.who = null; for (const n of [nodes.get(roads[o[0]].f), nodes.get(roads[o[0]].t)]) if (n.who === c) n.who = null;
    c.hold = null; c.served = null; c.dwell = null; c.still = 0; c.go = false; c.since = 0; c.v = 0; c.a = 0; c.gap = 1; c.trav = 99; c.vc = 99; c.far = true; c.turned = true; plan(c);
  }
  const free = (c) => { const u = prog(c); return lists[c.r * 2 + (c.dir > 0 ? 1 : 0)].every((o) => o.lane !== c.lane || Math.abs(prog(o) - u) > (o.L + c.L) / 2 + 3); };
  /** 교차로에 들어가도 되는가 */
  function open(c, n, d) {
    if (n.kind === "pass") return true;
    if (walked(c.r, c.dir > 0 ? 1 : 0) || walked(c.nr, c.nd > 0 ? 0 : 1)) { if (n.kind === "signal") n.ask[n["i" + c.r]] = clock; return false; }      // 들어설 때나 빠져나갈 때 밟을 횡단보도에 사람이 있으면 정지선에서 기다린다
    const ahead = lists[c.nr * 2 + (c.nd > 0 ? 1 : 0)]; for (let k = ahead.length - 1; k >= 0; k--) if (ahead[k] !== c && ahead[k].lane === c.nl) { if (ahead[k].v < 1.5 && ahead[k].u < ahead[k].L / 2 + c.L + GAP) return false; break; }      // 건너편에 들어갈 자리가 없으면 교차로를 막지 않고 기다린다
    if (n.kind === "signal") {                                // 들어오는 길마다 차례로. 기다리는 차가 없는 길은 건너뛴다
      const j = n["i" + c.r], N = n.rs.length; n.ask[j] = clock;
      if (n.cur === j) { if (clock < n.end) return true; } else if (clock < n.end && clock - (n.ask[n.cur] ?? -9) > 1.5) n.end = clock;
      if (clock < n.end + CLEAR) return false;
      for (let k = 1; k <= N; k++) { const q = (n.cur + k) % N; if (clock - (n.ask[q] ?? -9) < .5) { n.cur = q; n.end = clock + GREEN; break; } }
      return n.cur === j && clock < n.end;
    }
    if (n.kind === "yield" && roads[c.r].lanes > 1) return true;
    if (n.who && n.who !== c) { if (clock - n.t < 9) return false; n.who = null; }
    if (d > 3) return false;                                  // 정지선 앞까지 와서 차례를 잡는다
    if (n.kind === "yield" && clock - c.since < 14) for (const i of n.rs) if (roads[i].lanes > 1) { const dr = at(roads[i], 1) && roads[i].t === (c.dir > 0 ? roads[c.r].t : roads[c.r].f) ? 1 : 0; for (const o of lists[i * 2 + dr]) { const q = roads[i].len - prog(o); if (q < 38 && o.v > 1) return false; } }
    n.who = c; n.t = clock; return true;
  }
  /** 버스: 앞에 정류장이 있으면 그 자리까지의 거리(+간격)를 돌려준다. 다 와서 멈추면 잠시 서 있다가 떠난다. 정류장 위치는 자료, 서는 시간은 꾸밈 */
  function busStop(c, R) {
    let best = 1e3; for (const s of R.stops || []) {
      if (s.dir !== c.dir || c.lane !== R.lanes - 1 || c.served === s) continue; const d = (c.dir > 0 ? s.s : R.len - s.s) - c.u; if (d < -1.5 || d > 70) continue;
      if (d < 2.5 && c.v < .4) { c.dwell ??= clock + 7 + rand() * 7; if (clock > c.dwell) { c.served = s; c.dwell = null; continue; } }
      best = Math.min(best, Math.max(d, 0) + GAP);
    }
    return best;
  }
  /** 앞차·교차로를 보고 속도 변화를 정한다. 무거워서 0.1초 남짓에 한 번만 한다 */
  function look() {
    for (const l of used) l.length = 0; used = [];
    for (const c of cars) { if (c.off) continue; c.u = prog(c); const l = lists[c.r * 2 + (c.dir > 0 ? 1 : 0)]; if (!l.length) used.push(l); l.push(c); }
    for (const l of used) l.sort((a, b) => b.u - a.u);
    for (const l of used) for (let j = 0; j < l.length; j++) {
      const c = l[j], R = roads[c.r], rest = R.len - c.u; let gap = 1e3, dv = 0;
      for (let k = j - 1; k >= 0; k--) if (l[k].lane === c.lane) { gap = l[k].u - c.u - (l[k].L + c.L) / 2; dv = c.v - l[k].v; break; }
      if (gap > 60 && rest < 60) { const m = lists[c.nr * 2 + (c.nd > 0 ? 1 : 0)]; for (let k = m.length - 1; k >= 0; k--) if (m[k] !== c && m[k].lane === c.nl) { const g = rest + m[k].u - (m[k].L + c.L) / 2; if (g < gap) { gap = g; dv = c.v - m[k].v; } break; } }
      const n = node(c); if (wide && rest < 60 && n.kind !== "pass") { const w = wide(n.k); n.stop = w ? w / 2 + RJ + LINE : n.base; }
      const stop = Math.min(n.stop, R.len * .5) + c.L / 2 + .3, d = rest - stop;       // d = 정지선까지
      if (!c.go && d < 45 && n.kind !== "pass") {
        if (d < c.v * c.v / (2 * 4.5) - 1 && n.kind === "signal") c.go = true;                                 // 이미 멈출 수 없는 거리
        else if (open(c, n, d)) { if (d < 3) c.go = true; }
        else { if (c.v < .5 && !(c.since > 0)) c.since = clock; if (d + GAP < gap) { gap = Math.max(d, 0) + GAP; dv = c.v; } }
      }
      // 이미 들어선 차도 앞 횡단보도에 사람이 있으면 그 앞에서 멈춘다(제 길 끝의 것, 돌아 나갈 길의 것, 막 들어선 길의 것)
      const zs = (i, e, d0, sg) => { const z = zebra(roads[i].src, e); if (!z || !(z.hold > 0)) return; const g = d0 + sg * z.s - 1.6 - c.L / 2; if (g > -1.5 && g + .8 < gap) { gap = Math.max(g, 0) + .8; dv = c.v; } };
      if (zebra) { if (rest < 60) { zs(c.r, c.dir > 0 ? 1 : 0, rest, -1); zs(c.nr, c.nd > 0 ? 0 : 1, rest, 1); } if (c.u < 40) zs(c.r, c.dir > 0 ? 0 : 1, -c.u, 1); }
      if (c.bus) { const st = busStop(c, R); if (st < gap) { gap = st; dv = c.v; } }
      let v0 = Math.min(c.v0, c.vc, Math.sqrt(c.vt * c.vt + 2 * 1.8 * Math.max(rest - 4, 0)));
      const want = GAP + Math.max(0, c.v * HEAD + c.v * dv / (2 * Math.sqrt(ACC * BRK))), a = Math.max(-7, ACC * (1 - (c.v / Math.max(v0, .5)) ** 4 - (want / Math.max(gap, .1)) ** 2));
      c.a = a; c.gap = gap;
    }
  }
  /** 정한 대로 움직인다(매 프레임) */
  function move(dt) {
    for (const c of cars) {
      if (c.off) continue;
      const v = Math.max(0, c.v + c.a * dt); let m = Math.min((c.v + v) / 2 * dt, Math.max(0, c.gap - .8)); c.v = c.gap < .9 ? 0 : v; if (c.gap < .9) m = 0; c.gap -= m;
      c.still = c.v < .3 ? (c.still || 0) + dt : 0; if (c.still > 50 && !c.seen) { relocate(c); continue; }
      c.brake = c.v < .3 || c.a < -.7 ? Math.min(1, c.brake + dt * 6) : Math.max(0, c.brake - dt * 4);
      c.s += m * c.dir; c.trav += m; if (c.trav > 9) c.vc = 99;
      const R = roads[c.r]; if (c.hold && c.trav > 5 + c.L) { if (c.hold.who === c) c.hold.who = null; c.hold = null; }
      if (c.s > R.len || c.s < 0) {
        const n = node(c), over = c.dir > 0 ? c.s - R.len : -c.s; if (n.who === c) c.hold = n;
        c.r = c.nr; c.dir = c.nd; c.lane = c.nl; c.vc = c.vt; c.trav = over; c.go = false; c.since = 0; c.turned = true; c.served = null; c.dwell = null;
        const N = roads[c.r], u = Math.min(over, N.len); c.s = c.dir > 0 ? u : N.len - u; plan(c);
      }
    }
  }
  let acc = 1; for (const c of cars) { c.a = 0; c.gap = 0; }
  return { nodes, free, step(dt) { for (let n = Math.ceil(dt / .1 - 1e-6), i = 0; i < n; i++) { const t = dt / n; clock += t; acc += t; if (acc >= .11) { look(); acc = 0; } move(t); } } };      // free(c): 뺐던 차를 다시 넣을 자리가 있는가
}
