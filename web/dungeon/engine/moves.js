// 규칙부 — 90초 폭주에서 몹이 덤비는 법(RSH-11). 화면을 모른다(DGE-01).
// 존재 이유: 몹마다 공격이 하나뿐이라 한 번 보면 끝까지 같은 대답만 하면 됐다(사용자 2026-12-24 "그리고 적 패턴이 너무 단순하다").
//   그래서 몹마다 공격이 셋이고, 셋의 대답이 서로 다르다 — 비키기만 하면 되는 것 옆에 「안으로 붙기」「계속 걷기」「사이에 서기」「두 번 비키기」가 섞인다.
//   첫 공격은 처음부터, 둘째·셋째는 시간이 지나며 섞인다(rsh.move_at). 등급이 오르면 더 일찍 나온다.
// 지키는 것(RSH-10): 모든 공격은 바닥에 먼저 그려지고, 보고 0.3초 뒤에 걷기만 해도 피할 수 있다. 무작위 없이 들어온 순서와 덤빈 횟수로만 갈린다.
// 바뀌는 정보: m.act = 지금 하는 공격 이름, m.did = 덤빈 횟수, m.step = 이어지는 공격에서 몇 번째인지
import { len, dsin, dcos, PI } from './core.js';
import { grow, growBonus, jobStat, addTele, hurtRunner, moveBody, sec, landOf, srcOf } from './game.js';

export const MOVES = {
  무리: ['물기', '떼로 달리기', '조여들기'], 추격: ['덮치기', '되돌아 덮치기', '할퀴기'], 원거리: ['쏘기', '세 갈래', '따라 떨구기'],
  돌진: ['달려들기', '튕겨 달리기', '발 구르기'], 엘리트: ['내려치기', '안팎 치기', '십자 치기'] };
// 지금 쓸 수 있는 공격의 수: 시간이 지나며 하나씩 는다. 등급마다 그 시간이 짧아진다
export const movesOpen = (s, ctx) => { const T = s.run.time * ctx.dt, q = ctx.C['rsh.move_tier'][Math.min(s.run.tier, 5) - 1]; return 1 + ctx.C['rsh.move_at'].filter((t) => T >= t * q).length; };
// 이번에 할 공격: 열린 것을 돌아가며 쓴다. 들어온 순서가 다르면 다른 것부터
export const nextMove = (s, ctx, m) => { const L = MOVES[m.elite ? '엘리트' : m.type], n = Math.min(L.length, movesOpen(s, ctx)); return L[(m.pack + m.nth + (m.did || 0)) % n]; };

const begin = (s, m, act, mode, t) => { m.since = s.t; m.act = act; m.mode = mode; m.timer = t; m.step = 0; m.did = (m.did || 0) + 1; };
const lane = (s, ctx, m, dx, dy, l, more) => addTele(s, ctx, { kind: 'line', x: m.x, y: m.y, dx, dy, l, w: m.r * 2 + ctx.C['cbt.runner_r'], t: m.timer, dmg: 0, src: m.id, follow: true, more });
// 큰 동작 뒤 지친다. 쫓아와 덤빈 몹(추격·돌진·엘리트)이 그동안 한 대도 못 맞혔으면 따돌린 것으로 센다(SKL-15). 따돌리기가 자란 만큼 더 오래 지친다
const tire = (s, ctx, m, t) => {
  if ((m.elite || m.type === '추격' || m.type === '돌진') && !((s.runner.hurtAt ?? -1) >= m.since)) grow(s, ctx, '따돌리기', 1);
  m.mode = 'tired'; m.timer = sec(ctx, t * (1 + growBonus(s, ctx, '따돌리기') + jobStat(s, ctx, '알아챔'))); m.cd = m.cdMax;
};
const turned = (x, y, a) => { const c = dcos(a), q = dsin(a); return [x * c - y * q, x * q + y * c]; };

// ── 무리: 한 떼가 함께 덤빈다. 이끄는 몹이 없고, 먼저 때가 된 몹이 떼를 부른다 ──
export function packMove(s, ctx, m, act) {
  const C = ctx.C, P = C['rsh.pack_run'], R = s.runner, L = s.cb.mobs.filter((q) => q.pack === m.pack && q.type === '무리' && !q.elite && !q.weak && !q.sealed && q.mode === 'chase' && len(q.x - R.x, q.y - R.y) < 9);
  if (L.length < 2) return false;
  if (len(L.reduce((a, q) => a + q.x, 0) / L.length - R.x, L.reduce((a, q) => a + q.y, 0) / L.length - R.y) < 2) act = '조여들기';   // 이미 둘러쌌으면 한쪽으로 달릴 수 없다
  const cx = L.reduce((a, q) => a + q.x, 0) / L.length, cy = L.reduce((a, q) => a + q.y, 0) / L.length, D = len(R.x - cx, R.y - cy) || 1;
  for (const q of L) {
    const d = len(R.x - q.x, R.y - q.y) || 1; begin(s, q, act, 'windup', sec(ctx, P[act === '조여들기' ? '조임 초' : '예고 초']));
    if (act === '떼로 달리기') { q.dx = (R.x - cx) / D; q.dy = (R.y - cy) / D; q.run = D + P['지나침 m']; }        // 나란히 한 방향으로: 띠 옆으로 나간다
    else { q.dx = (R.x - q.x) / d; q.dy = (R.y - q.y) / d; q.run = d + P['지나침 m'] * 0.5; }                      // 사방에서 가운데로: 줄과 줄 사이로 나간다
    lane(s, ctx, q, q.dx, q.dy, q.run, q !== L[0]);
  }
  return true;
}
// ── 추격 ──
export function clawAt(s, ctx, m, ux, uy) { const P = ctx.C['rsh.claw']; begin(s, m, '할퀴기', 'windup', sec(ctx, P['예고 초'])); m.dx = ux; m.dy = uy; addTele(s, ctx, { kind: 'cone', x: m.x, y: m.y, dx: ux, dy: uy, r: P['반경 m'], cos: dcos(P['반각 도'] * PI / 180), t: m.timer, dmg: m.dmg, attr: m.attr, src: m.id, by: srcOf(m), act: m.act }); }
// 「덮치기」는 뛰어올라 러너가 서 있던 자리에 내리꽂힌다: 곧게 달려드는 돌진·떼와 바닥 모양도 대답도 다르게(줄 옆이 아니라 원 밖). 날아가는 동안 몸에 스치는 것으로는 아프지 않다
export const leaping = (m) => m.act === '덮치기' && m.mode === 'dash';
export function pounceAt(s, ctx, m, d, ux, uy, act) { const P = ctx.C['rsh.hunter'];
  if (act === '덮치기') { begin(s, m, act, 'windup', sec(ctx, P['웅크림 초'])); m.dx = ux; m.dy = uy; m.run = d; addTele(s, ctx, { kind: 'circle', x: s.runner.x, y: s.runner.y, r: P['내리꽂는 m'], t: m.timer + sec(ctx, P['나는 초']), dmg: m.dmg, attr: m.attr, src: m.id, by: srcOf(m), act }); return; }
  begin(s, m, act, 'windup', sec(ctx, P['웅크림 초'])); m.dx = ux; m.dy = uy; m.run = d + P['지나침 m']; lane(s, ctx, m, ux, uy, m.run); }
// ── 원거리 ──
export function shootAt(s, ctx, m, ux, uy, act) {
  const P = ctx.C['rsh.shooter'];
  if (act === '따라 떨구기') begin(s, m, act, 'windup', sec(ctx, P['떨굼 사이 초']) * 3 + 1); else begin(s, m, act, 'aim', sec(ctx, P['겨눔 초'])); m.dx = ux; m.dy = uy;
}
export const aimRays = (m, ctx) => (m.act === '세 갈래' ? [-1, 0, 1].map((k) => turned(m.dx, m.dy, k * ctx.C['rsh.shooter']['벌림 도'] * PI / 180)) : [[m.dx, m.dy]]);   // 화면이 겨누는 띠를 그리는 데도 쓴다
// ── 돌진 ──
// 벽까지 달릴 길과 튕겨 나갈 길을 처음부터 다 보여 준다
function bounce(s, ctx, m, ux, uy) {
  const land = landOf(s, ctx), P = ctx.C['rsh.charger'], r = Math.min(m.r, ctx.C['cbt.wall_r']), st = 0.25, open = (x, y) => !land.solid(x - r, y - r) && !land.solid(x + r, y - r) && !land.solid(x - r, y + r) && !land.solid(x + r, y + r), free = (x, y, dx, dy) => open(x + dx * st, y + dy * st);   // 몸이 실제로 막히는 셈(moveBody)과 같게
  let x = m.x, y = m.y, l = 0; while (l < P['벽까지 m'] && free(x, y, ux, uy)) { x += ux * st; y += uy * st; l += st; }
  if (l >= P['벽까지 m'] || l < 2) return null;                  // 벽이 너무 멀거나 코앞이면 튕기지 않는다
  const fx = !free(x, y, Math.sign(ux) || 1, 0), fy = !free(x, y, 0, Math.sign(uy) || 1), bx = fx || !fy ? -ux : ux, by2 = fy || !fx ? -uy : uy;
  let l2 = 0, a = x, b = y; while (l2 < P['튕긴 m'] && free(a, b, bx, by2)) { a += bx * st; b += by2 * st; l2 += st; }
  return l2 < 3 ? null : { l, x, y, bx, by: by2, l2 };
}
export function chargeAt(s, ctx, m, ux, uy, act) {
  const C = ctx.C, w = m.r * 2 + C['cbt.runner_r'] * 2, b = act === '튕겨 달리기' ? bounce(s, ctx, m, ux, uy) : null;
  begin(s, m, b ? act : '달려들기', 'windup', sec(ctx, C['cbt.telegraph_s'])); m.dx = ux; m.dy = uy; m.run = b ? b.l : m.range * 1.3; m.next = b ? [b.bx, b.by, b.l2] : null;
  addTele(s, ctx, { kind: 'line', x: m.x, y: m.y, dx: ux, dy: uy, l: m.run, w, t: m.timer, dmg: 0, src: m.id, follow: true });
  if (b) addTele(s, ctx, { kind: 'line', x: b.x, y: b.y, dx: b.bx, dy: b.by, l: b.l2, w, t: m.timer + Math.floor(b.l / (C['cbt.dash_speed'] * ctx.dt)), dmg: 0, src: m.id, more: true });
}
const ring = (s, ctx, m, r0, r, t, k, more) => addTele(s, ctx, { kind: 'ring', x: m.x, y: m.y, r0, r, t, dmg: m.dmg * k, attr: m.attr, src: m.id, by: srcOf(m), act: m.act, more });
export function stompAt(s, ctx, m) { const P = ctx.C['rsh.stomp']; begin(s, m, '발 구르기', 'windup', sec(ctx, P['예고 초'])); ring(s, ctx, m, P['안쪽 m'], P['바깥 m'], m.timer, 1); }
// ── 엘리트 ──
const cross = (s, ctx, m, a, t, more) => { const P = ctx.C['rsh.cross']; for (const k of [0, 1]) { const [dx, dy] = turned(m.dx, m.dy, a + k * PI / 2); addTele(s, ctx, { kind: 'line', x: m.x - dx * P['길이 m'], y: m.y - dy * P['길이 m'], dx, dy, l: P['길이 m'] * 2, w: P['너비 m'], both: true, t, dmg: m.dmg * P['피해 배'], attr: m.attr, src: m.id, by: srcOf(m), act: m.act, more: more || k > 0 }); } };
export function bigAt(s, ctx, m, ux, uy, act) {
  const C = ctx.C, P = C['rsh.slam']; begin(s, m, act, 'windup', sec(ctx, C['cbt.telegraph_s'])); m.dx = ux; m.dy = uy;
  if (act === '십자 치기') cross(s, ctx, m, 0, m.timer); else addTele(s, ctx, { kind: 'circle', x: m.x, y: m.y, r: P['반경 m'], t: m.timer, dmg: m.dmg * P['피해 배'], attr: m.attr, src: m.id, by: srcOf(m), act: m.act });
}

// 예고가 다 찬 뒤: 이어지는 것이 있으면 잇고, 없으면 지친다. 몸을 웅크린 동안 하는 일(따라 떨구기)도 여기서
export function windupTick(s, ctx, m) {
  const C = ctx.C, R = s.runner; m.timer--;
  if (m.act === '따라 떨구기') {                                 // 러너가 서 있던 자리에 하나씩 떨어진다: 멈추지 않고 걸으면 모두 비껴간다
    const P = C['rsh.shooter'], e = sec(ctx, P['떨굼 사이 초']); if (m.step < 3 && m.timer <= e * (3 - m.step)) { addTele(s, ctx, { kind: 'circle', x: R.x, y: R.y, r: P['떨굼 m'], t: sec(ctx, P['떨굼 초']), dmg: m.dmg, attr: m.attr, src: m.id, by: srcOf(m), act: m.act, more: m.step > 0 }); m.step++; }
  }
  if (m.timer > 0) return;
  if (m.elite) {
    if (m.act !== '내려치기' && m.step === 0) { m.step = 1; m.timer = sec(ctx, C['rsh.slam']['이음 초']); if (m.act === '십자 치기') cross(s, ctx, m, PI / 4, m.timer, true); else ring(s, ctx, m, C['rsh.slam']['반경 m'], C['rsh.slam']['바깥 m'], m.timer, C['rsh.slam']['피해 배'], true); return; }
    return tire(s, ctx, m, C['rsh.slam']['지침 초']);
  }
  if (m.act === '할퀴기') return tire(s, ctx, m, C['rsh.hunter']['지침 초']);
  if (m.act === '발 구르기') return tire(s, ctx, m, C['rsh.stomp']['지침 초']);
  if (m.act === '따라 떨구기') return tire(s, ctx, m, C['rsh.shooter']['지침 초']);
  if (m.act === '물기') { m.mode = 'chase'; m.cd = m.cdMax; m.away = sec(ctx, C['rsh.swarm']['물러남 초']); return; }
  m.mode = 'dash'; m.timer = m.run; m.hitOnce = false;
}
export function dashTick(s, ctx, m) {
  const C = ctx.C, R = s.runner, leap = leaping(m), st = leap ? m.run / sec(ctx, C['rsh.hunter']['나는 초']) : (m.type === '무리' ? C['rsh.pack_run']['빠르기'] : C['cbt.dash_speed']) * ctx.dt, x = m.x, y = m.y;
  moveBody(s, ctx, m, m.dx * st, m.dy * st, m.r); m.timer -= st;
  if (!leap && !m.hitOnce && len(R.x - m.x, R.y - m.y) < m.r + C['cbt.runner_r']) { m.hitOnce = true; hurtRunner(s, ctx, m.dmg, m.attr, srcOf(m), m); }
  if (m.timer > 0 && len(m.x - x, m.y - y) >= st * 0.3) return;
  if (m.act === '튕겨 달리기' && m.next) { [m.dx, m.dy, m.timer] = m.next; m.next = null; m.hitOnce = false; return; }
  if (m.act === '되돌아 덮치기' && m.step === 0) {                // 지나친 자리에서 몸을 돌려 한 번 더. 그 뒤에는 더 오래 지친다
    const dx = R.x - m.x, dy = R.y - m.y, d = len(dx, dy) || 1, P = C['rsh.hunter']; m.step = 1; m.mode = 'windup'; m.timer = sec(ctx, P['되돌아 초']); m.dx = dx / d; m.dy = dy / d; m.run = Math.min(d, 8) + P['지나침 m']; lane(s, ctx, m, m.dx, m.dy, m.run, true); return;
  }
  if (m.type === '무리') return tire(s, ctx, m, C['rsh.pack_run']['지침 초']);
  tire(s, ctx, m, C[m.type === '추격' ? 'rsh.hunter' : 'rsh.charger']['지침 초'] * (m.step ? 1.5 : 1));
}
