// 예고를 보고 비키는 손(RSH-10·RSH-11): 예고가 뜨고 react 초 뒤부터, 위험한 자리 밖의 가장 가까운 곳으로 걷기만 한다(구르지 않음).
// 존재 이유: 모든 공격이 정말 걸어서 피해지는지, 보고 피하는 사람에게 얼마나 어려운지를 화면 없이 잰다. 검사(dungeon_test.mjs)와 실행기(headless_rush.mjs)가 같이 쓴다
import { inTele, landOf } from '../../web/dungeon/engine/game.js';
import { danger } from '../../web/dungeon/engine/edge.js';
import { aimRays, leaping } from '../../web/dungeon/engine/moves.js';
const lane = (x, y, dx, dy, l, w) => ({ kind: 'line', x, y, dx, dy, l, w });
// miss = 놓치는 몫(0~1): 사람은 여럿이 겹치면 못 보는 것이 있다. 같은 예고는 끝까지 보거나 끝까지 놓친다
const seen = (key, miss) => { let h = 7; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) % 9973; return (h * 7919 % 9973) / 9973 >= miss; };
export function threats(s, ctx, react, miss = 0) {
  const C = ctx.C, late = react / ctx.dt, L = s.cb.tele.filter((t) => t.T - t.t >= late && seen(t.src + ':' + t.id, miss));
  for (const m of s.cb.mobs) { if (m.weak || m.sealed || !seen(m.id + ':' + (m.did || 0), miss)) continue; if (m.mode === 'aim' && C['rsh.shooter']['겨눔 초'] / ctx.dt - m.timer >= late) for (const [x, y] of aimRays(m, ctx)) L.push(lane(m.x, m.y, x, y, 14, C['cbt.shot_r'] * 2 + 0.2)); if (m.mode === 'dash' && !leaping(m)) L.push(lane(m.x, m.y, m.dx, m.dy, m.timer + 0.5, m.r * 2 + 0.3)); }
  for (const b of s.cb.shots) { if (!seen(b.vx.toFixed(4), miss)) continue; const v = Math.hypot(b.vx, b.vy) || 1; L.push(lane(b.x, b.y, b.vx / v, b.vy / v, 7, b.r * 2 + 0.2)); }
  return L;
}
export function dodge(s, ctx, react = 0.3, miss = 0) {   // 걸을 쪽 [x, y]. 위험하지 않으면 null
  const R = s.runner, land = landOf(s, ctx), pad = ctx.C['cbt.runner_r'] + 0.12, L = threats(s, ctx, react, miss), bad = (x, y) => L.reduce((n, t) => n + inTele(t, x, y, pad), 0), here = bad(R.x, R.y); if (!here) return null;
  let best = null, bv = 1e9;
  for (let r = 0.4; r <= 5; r += 0.4) for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, x = R.x + Math.cos(a) * r, y = R.y + Math.sin(a) * r; if (!land.clear(R.x, R.y, x, y, ctx.C['cbt.wall_r'])) continue; const v = bad(x, y) * 6 + r; if (v < bv) { bv = v; best = [Math.cos(a), Math.sin(a)]; } }
  return best;
}
// 간발로 구르는 손(EDG-01): 곧 닿는 공격 가운데 rate 만큼만 때를 맞춰 구른다. 과부하는 차면 적이 둘레에 있을 때 쓴다(EDG-02)
export function press(s, ctx, rate, inp) {
  const R = s.runner; if (rate && R.roll <= 0 && !(R.rest > 0) && danger(s, ctx) && !seen('e' + Math.floor(s.t / 10), rate)) inp.dodge = true;
  if (rate && s.run.rage >= 100 && s.cb.mobs.some((m) => !m.weak && m.mode !== 'shift' && Math.hypot(m.x - R.x, m.y - R.y) < 6 + m.r)) inp.burst = true;
  return inp;
}
