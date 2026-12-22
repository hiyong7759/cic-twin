// 화면 없는 실행기(DGE-06) — 90초 폭주(RSH)를 정해진 움직임으로 여러 seed 돌려 버티는 비율·봉인 수·남은 체력을 잰다.
// 존재 이유: 몹이 들어오는 수·체력 같은 계수를 바꿨을 때, 등급과 러너 성장마다 어려움이 「여유·알맞음·벅참」 이름표와 맞는지 숫자로 본다.
// 사용: node scripts/dungeon/headless_rush.mjs [판 수=12] [rsh.mob_hp=0.5 …]
import fs from 'node:fs';
import { makeCtx, newGame, step, advance, landOf, mobsOf, skillCd } from '../../web/dungeon/engine/game.js';
import { doorFront, fitOf, fitRatio, rushEdge, RUSH_ROOM } from '../../web/dungeon/engine/rush.js';
import { len } from '../../web/dungeon/engine/core.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../../web/dungeon/data/' + f, import.meta.url)));
const coef = J('coef.json'); for (const a of process.argv.slice(3)) { const [k, v] = a.split('='); if (!(k in coef)) throw new Error('없는 계수 ' + k); coef[k] = JSON.parse(v); }   // 고치기 전에 값만 바꿔 재 보기
const ctx = makeCtx(coef, J('city.json')), N = +(process.argv[2] || 12);
const sk = (l) => ({ level: l, xp: 0, xpBy: {}, embodied: false, branch: null });
// 러너 성장 다섯 단계: 처음, 한두 시간, 하루, 오래, 다 키움
const BUILDS = { 처음: [0, 0, []], '스킬 둘': [0, 2, [['휩쓸기', 1], ['파동', 1]]], '스킬 셋+마법': [1, 3, [['휩쓸기', 4], ['파동', 3], ['잔상', 2]]], '희귀 강화': [2, 5, [['휩쓸기', 8], ['파동', 7], ['반격막', 6]]], 끝까지: [2, 10, [['휩쓸기', 10], ['파동', 10], ['반격막', 10]]] };
export function begin(seed, tier, build) {
  let s = structuredClone(step(newGame(seed, ctx), { t: 'pickArm', family: '날' }, ctx)); const [g, up, L] = BUILDS[build];
  for (const k of ['arm', 'skin']) { s.gear[k].grade = g; s.gear[k].up = up; } for (const [id, l] of L) { s.skills[id] = sk(l); s.equipped.push(id); }
  const p = s.places.find((q) => q.tier === tier); [s.runner.x, s.runner.y] = doorFront(p); const fit = `${fitOf(s, ctx, tier)}(${fitRatio(s, ctx, tier).toFixed(2)})`;
  return [step(s, { t: 'door', place: p.id }, ctx), fit];
}
// 사람 비슷한 손: 몰린 곳에서 멀어지며 원을 그리고, 재사용이 되면 스킬, 아니면 기본 공격을 가장 가까운 몹에게. good=false 는 거의 서서 싸움
function hand(s, good) {
  const R = s.runner, land = landOf(s, ctx), mobs = mobsOf(s); let fx = 0, fy = 0, near = null, nd = 1e9;
  for (const m of mobs) { const d = len(m.x - R.x, m.y - R.y) || 1; if (d < nd) { nd = d; near = m; } if (d < 7) { fx += (R.x - m.x) / (d * d); fy += (R.y - m.y) / (d * d); } }
  let x = 0, y = 0; const l = len(fx, fy);
  if (l > 0.12) { x = fx / l; y = fy / l; const w = 0.55; [x, y] = [x - y * w, y + x * w]; }
  const e = rushEdge(s, ctx) + 2.5, H = RUSH_ROOM; if (Math.abs(R.x) > H.w / 2 - e) x = -Math.sign(R.x) * 1.4; if (Math.abs(R.y) > H.h / 2 - e) y = -Math.sign(R.y) * 1.4;
  if (!good) { x *= 0.25; y *= 0.25; }
  const n = mobs.filter((m) => len(m.x - R.x, m.y - R.y) < 6).length, id = s.equipped.find((q) => !(R.cds[q] > 0) && R.mp >= ctx.skills[q]['마나'] && n >= 3) || '기본 공격';
  const inp = { x, y, ax: near ? near.x : R.x + 1, ay: near ? near.y : R.y, cast: near && nd < 11 ? id : null };
  if (good && n > 9 && R.roll <= 0 && s.t % 24 === 0) inp.dodge = true;
  if (R.hp < 45 && R.flasks[0] >= 1 && !R.heal.length) inp.flask = 0;
  return inp;
}
export function run(seed, tier, build, good) {
  let [s, fit] = begin(seed, tier, build), peak = 0, late = 0, ln = 0;
  while (s.run.phase !== 'loot' && !s.run.dead) { if (s.run.phase === 'pick') s = step(s, { t: 'grow', i: 0 }, ctx); s = advance(s, [hand(s, good)], ctx); peak = Math.max(peak, s.cb.mobs.length); if (s.run.time * ctx.dt > 65) { late += s.cb.mobs.length; ln++; } }
  return { fit, attr: s.run.attr, trait: s.run.trait, live: !s.run.dead, t: s.run.time * ctx.dt, seals: s.run.seals, hp: Math.max(0, s.runner.hp), peak, late: ln ? late / ln : 0, acts: s.acts['처치:날'] || 0, drops: s.ground.filter((d) => d.where === 'rift').length, by: s.run.dead ? s.lastHit?.src : '' };
}
if (process.env.BY) {   // BY=<등급>: 건물 속성·몹 성질마다 버티는 비율(장비 두 단계) — 이름표와 상관없이 갈리는 것이 있는지
  const T = {}; for (const bd of ['스킬 둘', '희귀 강화']) for (let i = 0; i < 20; i++) { const r = run('b' + i, +process.env.BY, bd, true), k = `${r.attr}/${r.trait} ${bd}`; const q = (T[k] ||= { n: 0, live: 0, seals: 0, t: 0, by: {} }); q.n++; q.live += r.live; q.seals += r.seals; q.t += r.t; if (r.by) q.by[r.by] = (q.by[r.by] || 0) + 1; }
  for (const [k, q] of Object.entries(T).sort()) console.log(k, `${q.live}/${q.n}`, '봉인', Math.round(q.seals / q.n), Math.round(q.t / q.n) + '초', JSON.stringify(q.by)); process.exit(0);
}
const a = run('same', 1, '스킬 둘', true), b = run('same', 1, '스킬 둘', true); console.log('같은 seed 두 번:', JSON.stringify(a) === JSON.stringify(b) ? '같음' : '다름 ✗');
console.log('성장 | 등급 | 이름표 | 버팀(잘/서서) | 쓰러진 때 | 봉인 | 남은 체력 | 끝 30초 평균/가장 많던 몹 | 떨어진 장비');
const avg = (l, f) => (l.length ? Math.round(l.reduce((p, q) => p + f(q), 0) / l.length) : '-');
const only = process.env.ONLY;   // ONLY=처음: 성장 하나만(여러 개를 동시에 돌려 빨리 보기)
for (const bd of Object.keys(BUILDS).filter((k) => !only || k === only)) for (let t = 1; t <= 5; t++) {
  const g = [], w = []; for (let i = 0; i < N; i++) { g.push(run('r' + i, t, bd, true)); if (i < N / 2) w.push(run('r' + i, t, bd, false)); }
  const live = g.filter((r) => r.live), dead = g.filter((r) => !r.live);
  if (N) console.log(`${bd} | ${t} | ${g[0].fit} | ${Math.round(live.length / N * 100)}% / ${Math.round(w.filter((r) => r.live).length / w.length * 100)}% | ${avg(dead, (r) => r.t)}초 ${[...new Set(dead.map((r) => r.by))].join('·')} | ${avg(g, (r) => r.seals)} | ${avg(live, (r) => r.hp)} | ${avg(live, (r) => r.late)}/${avg(g, (r) => r.peak)} | ${avg(g, (r) => r.drops * 10) / 10}`);
}
