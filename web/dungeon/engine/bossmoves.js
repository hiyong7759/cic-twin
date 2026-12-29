// 규칙부 — 보스전의 박자와 변신(BOS-06·07). 화면을 모른다(DGE-01).
// 존재 이유: 전에는 공격 두세 가지가 저마다의 간격으로 끝없이 되풀이돼 몰아치는 때도 쉴 때도 없었고, 변신은 공격 동작에 덮여 보이지 않았다
//   (사용자 2026-12-29 "존나 재미없다. 변신도 안 하고 뭐 긴장감도 없고"). 그래서 정해진 순서로 이어 몰아치고, 그 뒤에는 지쳐 빈틈을 보이며, 변신하는 동안은 싸움이 멈춘다.
// 바뀌는 정보(보스 m): act 지금 하는 공격, n 그 공격의 몇 번째 동작, wait 다음 동작까지 틱, left 이번에 남은 공격 수, gap 다음 공격까지, turn 순서에서 몇 번째, stag 비틀거림 쌓임, mode 'leap'·'dash'·'tired'·'shift'
import { rng, len, dsin, dcos, PI } from './core.js';
import { addTele, hurtRunner, note, sec, moveBody, moveRunner, solidAt, toRunner } from './game.js';

// 보스와 단계마다 도는 공격의 순서. 무작위가 아니라서 몇 번 해 보면 읽을 수 있다
export const SETS = {
  dragon: [['내려찍기', '전기탄', '돌진'], ['휩쓸기', '번개 바닥', '돌진', '내려찍기', '전기탄']],
  furnace: [['돌진', '쇳물 비', '내려찍기'], ['불줄기', '쇳물 비', '전기탄'], ['돌진', '내려찍기', '휩쓸기', '돌진']] };
const setOf = (s, m) => SETS[s.run.boss][m.phase - 1], at = (L, m) => L[Math.min(L.length, m.phase) - 1];
const T = (ctx, m) => sec(ctx, at(ctx.C['bos.tele_s'], m));
const tele = (s, ctx, m, q, k = 1) => addTele(s, ctx, { x: m.x, y: m.y, t: T(ctx, m), dmg: m.dmg * k, attr: m.attr, src: m.id, by: '보스의 ' + m.act, ...q });

const tight = (s, ctx, x, y) => [-1, 1].some((i) => [-1, 1].some((j) => solidAt(s, ctx, x + i * 0.9, y + j * 0.9)));   // 뛰어내린 자리가 벽이나 기둥 속이 아니게
// 공격 하나 = 동작 n 을 차례로. 돌려주는 값 = 다음 동작까지 틱(0 이면 끝)
const ACTS = {
  '내려찍기'(s, ctx, m, n) {                 // 러너가 선 자리로 뛰어올라 떨어진다. 멀리서 때리기만 하는 것도 안전하지 않다
    if (n >= (m.phase > 1 ? 3 : 1)) { m.mode = 'chase'; return 0; }
    let { x, y } = s.runner; for (let i = 0; i < 30 && tight(s, ctx, x, y); i++) { x *= 0.93; y *= 0.93; }
    const t = Math.round(T(ctx, m) * (n ? 0.8 : 1)); Object.assign(m, { mode: 'leap', timer: t, lt: t, from: [m.x, m.y], to: [x, y] }); tele(s, ctx, m, { kind: 'circle', x, y, r: ctx.C['bos.leap_r'], t }); return t + 1;
  },
  '돌진'(s, ctx, m, n) {
    if (n % 2) { m.mode = 'dash'; m.timer = m.runL; m.hitOnce = false; return Math.ceil(m.runL / (ctx.C['cbt.dash_speed'] * ctx.dt)) + 2; }
    if (n / 2 >= m.phase) return 0;
    const R = s.runner, d = len(R.x - m.x, R.y - m.y) || 1; m.dx = (R.x - m.x) / d; m.dy = (R.y - m.y) / d; m.runL = 0;
    while (m.runL < Math.min(d + 7, ctx.C['cbt.boss_dash']) && !solidAt(s, ctx, m.x + m.dx * (m.runL + 1), m.y + m.dy * (m.runL + 1))) m.runL++;
    const t = Math.round(T(ctx, m) * (n ? 0.65 : 1)); tele(s, ctx, m, { kind: 'line', dx: m.dx, dy: m.dy, l: m.runL, w: m.r * 2, t, dmg: 0 }); return t;
  },
  '전기탄'(s, ctx, m, n) {                   // 둥글게 퍼지는 탄이 겹겹이. 사이로 빠져나간다
    const C = ctx.C, last = n > 1 + m.phase, t = n ? sec(ctx, 0.5) : Math.round(T(ctx, m) * 0.8); if (!last) tele(s, ctx, m, { kind: 'circle', r: m.r + 2, t, more: n > 0 }, 0.8); if (!n) return t;   // 몸 둘레가 먼저 달아오른다: 바짝 붙어 있다가 예고 없이 맞지 않게
    const N = C['bos.shots'], off = (n % 2) * PI / N + rng(s.seed, 'mob', 'boss', s.run.time) * 0.2;
    for (let i = 0; i < N; i++) { const a = off + i * 2 * PI / N; s.cb.shots.push({ x: m.x + dcos(a) * m.r, y: m.y + dsin(a) * m.r, vx: dcos(a) * C['cbt.shot_speed'] * 0.8, vy: dsin(a) * C['cbt.shot_speed'] * 0.8, r: C['cbt.shot_r'] * 1.4, dmg: m.dmg * 0.8, attr: m.attr, t: sec(ctx, 3) }); }
    return last ? 0 : t;
  },
  '휩쓸기'(s, ctx, m, n) {                   // 안쪽을 친 뒤 바깥을 친다: 먼저 물러났다가 바로 안으로 붙는다
    if (n === 2) return 0; const r = ctx.C['bos.sweep_r'], t = Math.round(T(ctx, m) * (n ? 0.85 : 1)); tele(s, ctx, m, n ? { kind: 'ring', r0: r, r: r * 2.2, t, more: true } : { kind: 'circle', r, t }); return t;
  },
  '번개 바닥'(s, ctx, m, n) {                // 러너가 선 자리에 하나씩. 멈추지 않으면 비껴간다
    if (n === 6) return 0; tele(s, ctx, m, { kind: 'circle', x: s.runner.x, y: s.runner.y, r: ctx.C['bos.bolt_r'], more: n > 0 }, 0.8); return sec(ctx, 0.35);
  },
  '쇳물 비'(s, ctx, m, n) {                  // 방 곳곳에 한꺼번에. 하나는 꼭 러너 자리
    if (n > m.phase) return 0; const R = s.runner;
    for (let i = 0; i < 8; i++) { const a = (i + rng(s.seed, 'mob', 'rain', s.run.time, i)) * PI / 3.5, q = i ? 3.5 + 6 * rng(s.seed, 'mob', 'rainr', s.run.time, i) : 0; tele(s, ctx, m, { kind: 'circle', x: R.x + dcos(a) * q, y: R.y + dsin(a) * q, r: ctx.C['bos.bolt_r'], more: i > 0 }, 0.8); }
    return Math.round(T(ctx, m) * 0.9);
  },
  '불줄기'(s, ctx, m, n) {                   // 공장에서 뻗은 불줄기 셋이 돌아간다: 도는 쪽으로 같이 걷거나 사이를 굴러 넘는다
    if (n === 9) return 0; if (!n) m.a0 = rng(s.seed, 'mob', 'beam', s.run.time) * 2 * PI;
    for (let i = 0; i < 3; i++) { const a = m.a0 + i * 2 * PI / 3 + n * PI / 10; tele(s, ctx, m, { kind: 'line', dx: dcos(a), dy: dsin(a), l: 20, w: ctx.C['bos.beam_w'], more: n > 0 || i > 0 }, 0.8); }
    return sec(ctx, 0.4);
  } };
export const BOSS_ACTS = Object.keys(ACTS);

// 다음 변신까지 깎을 수 있는 체력의 바닥. 큰 한 방이 변신을 건너뛰지 않게 한다
const turnAt = (ctx, m) => (m.phase === 1 ? ctx.C['cbt.boss_phase_at'] : m.twice && m.phase === 2 ? ctx.C['cbt.boss_last_at'] : 0);
export const bossFloor = (ctx, m) => m.max * turnAt(ctx, m);
const rested = (ctx, m) => { m.mode = 'chase'; m.act = null; m.busy = 0; m.left = at(ctx.C['bos.combo'], m); m.gap = sec(ctx, 0.5); };
export function tireBoss(s, ctx, m, t) { m.mode = 'tired'; m.timer = sec(ctx, t); m.act = null; m.busy = 0; m.stag = 0; s.cb.tele = s.cb.tele.filter((q) => q.src !== m.id); note(s, 'bossOpen', { x: m.x, y: m.y, t }); }
// 간발·과부하에 맞을 때마다 쌓인다. 다 쌓이면 하던 공격을 멈추고 비틀거린다
export function stagger(s, ctx, m) { if (m.mode === 'tired' || m.mode === 'shift') return; m.stag = (m.stag || 0) + 1; if (m.stag >= ctx.C['bos.stagger_n']) tireBoss(s, ctx, m, ctx.C['bos.stagger_s']); }

function beginShift(s, ctx, m) {             // 변신(BOS-07): 싸움이 멈추고, 끝나는 순간 둘레가 터진다
  m.phase++; m.hp = Math.max(m.hp, 1); m.mode = 'shift'; m.timer = sec(ctx, ctx.C['bos.shift_s']); m.act = null; m.busy = 0; m.turnNo = 0; m.stag = 0; s.run.slow = 0;
  s.cb.shots = []; s.cb.tele = []; s.cb.areas = s.cb.areas.filter((a) => a.kind === 'trap'); m.pats = setOf(s, m); note(s, 'shift', { phase: m.phase, x: m.x, y: m.y, boss: s.run.boss });
}
function shiftTick(s, ctx, m, d, ux, uy) {
  const C = ctx.C, burst = sec(ctx, C['bos.burst_warn']), full = sec(ctx, C['bos.shift_s']);
  if (m.timer > full - sec(ctx, 0.6) && d < 9) moveRunner(s, ctx, ux * 14 * ctx.dt, uy * 14 * ctx.dt);   // 밀려난다
  if (m.timer === burst) { m.act = '변신 폭발'; tele(s, ctx, m, { kind: 'circle', r: C['bos.burst_r'], t: burst }); }
  if (--m.timer <= 0) { rested(ctx, m); note(s, 'shiftEnd', { phase: m.phase, x: m.x, y: m.y }); }
}
export function bossAct(s, ctx, m, d, ux, uy, spd) {
  const C = ctx.C, R = s.runner; if (m.left === undefined) { m.pats = setOf(s, m); rested(ctx, m); }
  if (m.mode === 'shift') return shiftTick(s, ctx, m, d, ux, uy);
  if (m.hp <= bossFloor(ctx, m)) return beginShift(s, ctx, m);
  if (m.mode === 'tired') { if (--m.timer <= 0) rested(ctx, m); return; }
  if (m.mode === 'leap') { const k = Math.min(1, Math.max(0, 1 - (m.timer - 1) / m.lt) * 1.6 - 0.6); if (k > 0) { m.x = m.from[0] + (m.to[0] - m.from[0]) * k; m.y = m.from[1] + (m.to[1] - m.from[1]) * k; } if (m.timer > 0) m.timer--; }
  if (m.mode === 'dash') {
    const st = C['cbt.dash_speed'] * ctx.dt, x = m.x, y = m.y; moveBody(s, ctx, m, m.dx * st, m.dy * st, m.r); m.timer -= st;
    if (!m.hitOnce && len(R.x - m.x, R.y - m.y) < m.r + C['cbt.runner_r']) { m.hitOnce = true; hurtRunner(s, ctx, m.dmg, m.attr, '보스의 돌진', m); }
    if (m.timer <= 0 || len(m.x - x, m.y - y) < st * 0.3) { m.mode = 'chase'; m.wait = Math.min(m.wait, 2); }
  }
  if (m.act) {
    if (--m.wait > 0) return; m.wait = ACTS[m.act](s, ctx, m, m.n++); m.busy = m.wait; if (m.wait) return;
    m.act = null; m.mode = 'chase'; if (--m.left <= 0) return tireBoss(s, ctx, m, at(C['bos.rest_s'], m)); m.gap = sec(ctx, at(C['bos.gap_s'], m)); return;
  }
  if (--m.gap <= 0) { const L = setOf(s, m); m.act = L[(m.turnNo = (m.turnNo || 0) + 1) % L.length]; m.n = 0; m.wait = 1; note(s, 'pattern', { p: m.act }); return; }
  if (d > m.range + m.r && !(m.twice && m.phase === 2)) { const v = toRunner(s, ctx, m); spd *= m.phase === 3 ? C['cbt.elite_rage'] : 1; moveBody(s, ctx, m, v[0] * spd, v[1] * spd, m.r); }
}
