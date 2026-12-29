// 규칙부 — 「가두기」와 거기서 이어지는 스킬 나무(SKL-17). 90초 폭주 안에서만 쓴다. 화면을 모른다(DGE-01).
// 존재 이유: 피하고 쏘고 맞히는 것은 다른 게임에도 있다(사용자 2026-12-24 "단순하게 피하고 쏘고 맞추고 이런 것은 다른 게임에 이미 있잖아. 뭔가 다른 기믹").
//   그래서 도망치던 발길이 공격이 된다 — 달린 자리에 빛줄이 남고, 몹 둘레를 한 바퀴 돌아 줄을 이으면 안의 몹이 갇힌다.
//   가두기 하나로 끝나지 않는다: 먼저 가두기를 익히고, 많이 가둘수록 이어지는 스킬을 하나씩 골라 붙인다(사용자 2026-12-24 "가두기를 먼저 익히고 그 다음에 또 다른 스킬을 … 텍스트리를 탈 수 있게").
// 누르는 단추는 늘지 않는다. 스킬 칸도 차지하지 않는다.
// 바뀌는 정보: s.pen = { n: 지금까지 가둔 몹, on: 익힌 스킬 이름들, walk: 익히기 전 폭주에서 걸은 m }(없으면 아직 시작 전 — 예전 저장도 그대로 쓴다)
//   s.run.line = 지금 깔린 빛줄 [x, y, 놓은 때], s.run.pens = 닫힌 울타리(안의 몹 번호·남은 때), s.run.rest = 다음 줄이 나올 때까지
import { len, inPoly } from './core.js';
import * as D from './data.js';
import { note, sec, moveBody, drain, mobsOf } from './game.js';

const NODE = Object.fromEntries(D.PEN_TREE.map((q) => [q.id, q]));
export const penHas = (s, id) => !!s.pen?.on.includes(id);
const next = (s) => D.PEN_TREE.filter((q) => q.from.length && !penHas(s, q.id) && q.from.every((f) => penHas(s, f)));
// 고를 수 있는 수 = 넘은 기준의 수 − 이미 고른 수
export const penPoints = (s, ctx) => (penHas(s, D.PEN_ROOT) ? Math.min(ctx.C['skl.pen_need'].filter((n) => s.pen.n >= n).length - (s.pen.on.length - 1), next(s).length) : 0);
export const penNext = (s, ctx) => ctx.C['skl.pen_need'][Math.max(0, (s.pen?.on.length || 1) - 1)] ?? null;   // 다음 스킬까지 가둬야 하는 수(모두 익혔으면 null)
export const penLife = (s, ctx) => ctx.C['skl.pen_line'] * (penHas(s, '긴 줄') ? ctx.C['skl.pen_long'] : 1);
export const penReset = (run) => Object.assign(run, { line: [], pens: [], rest: 0, penWait: 0 });
const area = (P) => Math.abs(P.reduce((a, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return a + x * v - u * y; }, 0)) / 2;

// 지금 줄을 이으면 갇힐 몹: 화면이 「이어라」 점선과 안에 든 몹 수를 보여 주는 데도 쓴다. reach = 이만큼 가까운 자리까지 본다
export function penTry(s, ctx, reach) {
  const L = s.run.line, R = s.runner, C = ctx.C; if (!L || L.length < 8) return null;
  let far = 0, best = null, bd = reach;
  for (let i = L.length - 1, x = R.x, y = R.y; i >= 0; i--) { far += len(L[i][0] - x, L[i][1] - y); [x, y] = L[i]; const d = len(x - R.x, y - R.y); if (far >= C['skl.pen_path'] && d < bd) { bd = d; best = i; } }
  if (best === null) return null;
  const pts = [...L.slice(best).map((q) => [q[0], q[1]]), [R.x, R.y]]; if (area(pts) < C['skl.pen_area']) return null;
  const mobs = s.cb.mobs.filter((m) => !m.weak && !m.sealed && m.mode !== 'caught' && (inPoly(m.x, m.y, pts) || nearLine(m, pts, C['skl.pen_edge'])));   // 줄에 걸친 몹까지 — 쫓아오는 몹은 늘 줄 가까이에 있다
  return mobs.some((m) => inPoly(m.x, m.y, pts)) ? { pts, mobs, gap: bd } : null;
}
function close(s, ctx, { pts, mobs }) {
  const C = ctx.C, run = s.run, mid = (k) => mobs.reduce((a, m) => a + m[k], 0) / mobs.length, x = mid('x'), y = mid('y');
  if (penHas(s, '모으기')) for (const m of s.cb.mobs) if (!mobs.includes(m) && !m.weak && !m.sealed && m.mode !== 'caught' && len(m.x - x, m.y - y) < C['skl.pen_pull_r']) mobs.push(m);   // 밖에 있던 몹까지 빨려 든다
  const n = mobs.length, ids = mobs.map((m) => m.id);
  for (const m of mobs) m.mode = 'caught';                      // 덤비려던 것도 멎는다
  s.cb.tele = s.cb.tele.filter((t) => !ids.includes(t.src));
  const hold = sec(ctx, C['skl.pen_hold']), burn = penHas(s, '불타는 울타리') ? sec(ctx, C['skl.pen_burn_s']) : 0;
  run.pens.push({ pts, ids, n, x, y, t: 0, hold, burst: penHas(s, '터뜨리기') ? sec(ctx, C['skl.pen_burst_at']) : -1, end: Math.max(hold, burn), burn });
  run.line = []; run.rest = sec(ctx, C['skl.pen_rest'] * (penHas(s, '긴 줄') ? C['skl.pen_long_rest'] : 1)); run.penWait = sec(ctx, 0.5);
  s.pen.n += n; note(s, 'pen', { pts, n, x, y });
}
// 한꺼번에 터뜨리기: 많이 가둘수록 세다. 엘리트는 덜 받는다
function burst(s, ctx, p, mobs) {
  const C = ctx.C, B = C['skl.pen_burst'], q = Math.min(1, B['처음'] + B['한 마리마다'] * (p.n - 1)), all = penHas(s, '통째 봉인') && p.n >= C['skl.pen_all'], out = []; let sealed = 0;
  for (const m of mobs) { const at = [m.x, m.y]; drain(s, ctx, m, m.max * (m.elite ? q * (all ? C['skl.pen_all_elite'] : B['엘리트']) : all ? 1 : q), '터뜨리기'); if (m.sealed || m.weak) { sealed++; out.push(at); } }
  note(s, 'penBurst', { x: p.x, y: p.y, n: p.n, sealed, all });
  if (!penHas(s, '연쇄 터짐')) return;
  const K = C['skl.pen_chain'], hit = new Map();                // 안에서 봉인된 몹마다 한 번 더: 한 몹이 여러 번 휘말려도 몇 번까지만
  for (const [x, y] of out) { note(s, 'penChain', { x, y, r: K['반경'] }); for (const m of s.cb.mobs) if (!m.weak && !m.sealed && len(m.x - x, m.y - y) < K['반경'] + m.r) hit.set(m, Math.min(K['겹침'], (hit.get(m) || 0) + 1)); }
  for (const [m, k] of hit) drain(s, ctx, m, m.max * K['몫'] * k * (m.elite ? B['엘리트'] : 1), '연쇄 터짐');
}
// 폭주의 한 틱마다. 고를 것이 생기면 true — 카드를 고르는 동안 시간이 멈춘다
export function penTick(s, ctx, moved) {
  const C = ctx.C, run = s.run, R = s.runner; if (!run.pens) penReset(run);
  const P = (s.pen ||= { n: 0, on: [], walk: 0 });
  if (!penHas(s, D.PEN_ROOT)) { P.walk += moved; if (P.walk >= C['skl.pen_learn']) { P.on.push(D.PEN_ROOT); note(s, 'penLearn', { id: D.PEN_ROOT }); } return false; }
  // 1) 닫힌 울타리
  for (const p of run.pens) {
    p.t++; const inn = s.cb.mobs.filter((m) => m.mode === 'caught' && p.ids.includes(m.id) && !m.weak);
    if (penHas(s, '모으기') && p.t <= sec(ctx, C['skl.pen_pull_s'])) for (const m of inn) { const dx = p.x - m.x, dy = p.y - m.y, d = len(dx, dy), v = Math.min(d, C['skl.pen_pull'] * ctx.dt * (m.elite ? 0.5 : 1)); if (d > 0.3) moveBody(s, ctx, m, dx / d * v, dy / d * v, m.r); }
    if (p.t === p.burst) burst(s, ctx, p, inn);
    if (p.t < p.burn && p.t % sec(ctx, 0.5) === 0) for (const m of mobsOf(s)) if (!m.weak && !m.sealed && nearLine(m, p.pts, C['skl.pen_burn_w'] + m.r)) drain(s, ctx, m, m.max * C['skl.pen_burn'] * 0.5 * (m.elite ? C['skl.pen_burst']['엘리트'] : 1), '불타는 울타리');
    if (p.t === p.hold) for (const m of inn) { m.mode = 'chase'; m.cd = Math.max(m.cd, Math.floor(m.cdMax / 2)); }
  }
  run.pens = run.pens.filter((p) => p.t < p.end);
  // 2) 빛줄: 달린 자리를 남기고, 옛 자리에 닿으면 잇는다. 닫은 뒤에는 잠깐 쉰다
  if (run.rest > 0) run.rest--;
  else {
    const L = run.line, old = run.time - sec(ctx, penLife(s, ctx)), e = L.at(-1); while (L.length && L[0][2] < old) L.shift();
    if (!e || len(R.x - e[0], R.y - e[1]) >= 0.3) L.push([R.x, R.y, run.time]);
    const t = penTry(s, ctx, C['skl.pen_join']); if (t) close(s, ctx, t);
  }
  // 3) 이어지는 스킬 고르기: 터지는 것까지 보고 나서
  if (run.penWait > 0 && !s.cb.mobs.some((m) => m.mode === 'caught')) run.penWait--;
  if (run.pens.length || run.penWait > 0 || penPoints(s, ctx) < 1) return false;
  run.cards = next(s).slice(0, 3).map((q) => ({ node: q.id })); run.phase = 'pick'; note(s, 'rushPick'); return true;
}
const nearLine = (m, P, w) => P.some(([ax, ay], i) => { const [bx, by] = P[(i + 1) % P.length], dx = bx - ax, dy = by - ay, q = Math.max(0, Math.min(1, ((m.x - ax) * dx + (m.y - ay) * dy) / (dx * dx + dy * dy || 1))); return len(m.x - ax - dx * q, m.y - ay - dy * q) < w; });
export function penPick(s, id) { if (!penHas(s, id) && NODE[id]) { s.pen.on.push(id); note(s, 'penUp', { id }); } s.run.cards = null; s.run.phase = 'fight'; }
// 한 몸: 갇힌 몹 하나가 맞으면 같은 울타리 안의 몹이 함께 아프다
export function penShare(s, ctx, m, dmg) {
  const p = penHas(s, '한 몸') && s.run?.pens?.find((q) => q.ids.includes(m.id)); if (!p) return;
  for (const o of s.cb.mobs) if (o !== m && o.mode === 'caught' && !o.weak && p.ids.includes(o.id)) drain(s, ctx, o, dmg * ctx.C['skl.pen_share'], '한 몸', true);
}
