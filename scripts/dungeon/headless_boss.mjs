// 화면 없는 실행기(DGE-06) — 보스전(BOS)을 정해진 움직임으로 여러 seed 돌려 이기는 비율·걸린 시간·맞은 피해를 잰다.
// 존재 이유: bos.hp·bos.dmg 를 바꿨을 때 알맞은 러너가 bos.target_min 분 안팎에 끝내는지, 서서 때리기만 해도 이겨 버리지 않는지 숫자로 본다.
// 사용: node scripts/dungeon/headless_boss.mjs [판 수=8] [bos.hp=[1,1,1,1,1] …]   ONLY=<보스> TIER=<등급> ALL=1(성장마다 모든 등급)
import fs from 'node:fs';
import { makeCtx, newGame, step, advance, landOf, mobsOf, maxHp, castSize } from '../../web/dungeon/engine/game.js';
import { fitOf, fitRatio } from '../../web/dungeon/engine/rush.js';
import { bossOf, bossEdge, BOSS_ROOM } from '../../web/dungeon/engine/boss.js';
import { BOSSES, BOSS_IDS } from '../../web/dungeon/engine/data.js';
import { len } from '../../web/dungeon/engine/core.js';
import { dodge, press } from './dodge.mjs';
import { BUILDS, dress } from './builds.mjs';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../../web/dungeon/data/' + f, import.meta.url)));
const coef = J('coef.json'); for (const a of process.argv.slice(3)) { const [k, v] = a.split('='); if (!(k in coef)) throw new Error('없는 계수 ' + k); coef[k] = JSON.parse(v); }
const ctx = makeCtx(coef, J('city.json')), N = +(process.argv[2] || 8), LIMIT = 600 / ctx.dt, NAMES = Object.keys(BUILDS);
// 사람 비슷한 손: 사거리 끝을 지키며 보스 둘레를 돌고, 예고가 뜨고 react 초 뒤부터 비킨다(miss 만큼은 놓침). 약해지면 곁으로 가서 봉인한다
function hand(s, how) {
  const R = s.runner, m = bossOf(s); if (!m) return { x: 0, y: 0 };   // 막 봉인한 순간
  const near = mobsOf(s).filter((q) => !q.weak).sort((a, b) => len(a.x - R.x, a.y - R.y) - len(b.x - R.x, b.y - R.y))[0] || m, d = len(m.x - R.x, m.y - R.y) || 1, ux = (m.x - R.x) / d, uy = (m.y - R.y) / d;
  const reach = castSize(s, ctx, '기본 공격').r || 3, want = m.weak ? m.r + 1.2 : m.r + reach * 0.7, k = Math.max(-1, Math.min(1, (d - want) / 1.5)); let x = ux * k - uy * (m.weak ? 0 : 0.6), y = uy * k + ux * (m.weak ? 0 : 0.6);
  if (how.stand) { x = ux * Math.max(0, k); y = uy * Math.max(0, k); }
  else { const e = bossEdge(s, ctx); if (e) { if (Math.abs(R.x) > BOSS_ROOM.w / 2 - e - 0.6) x = -Math.sign(R.x) * 1.4; if (Math.abs(R.y) > BOSS_ROOM.h / 2 - e - 0.6) y = -Math.sign(R.y) * 1.4; } const w = dodge(s, ctx, how.react, how.miss); if (w) [x, y] = w; }
  const id = s.run.phase === 'go' ? null : s.equipped.find((q) => !(R.cds[q] > 0) && R.mp >= ctx.skills[q]['마나'] && d < 9) || '기본 공격';
  const inp = { x, y, ax: near.x, ay: near.y, auto: true, cast: id }; if (R.hp < maxHp(s, ctx) * 0.4 && R.flasks[0] >= 1 && !R.heal.length) inp.flask = 0;
  return press(s, ctx, how.edge, inp);
}
export function run(seed, tier, build, boss, how) {
  let s = structuredClone(step(newGame(seed, ctx), { t: 'pickArm', family: process.env.FAM || '날' }, ctx)); dress(s, ctx, build);
  const fit = `${fitOf(s, ctx, tier)}(${fitRatio(s, ctx, tier).toFixed(2)})`; s = step(s, { t: 'quick', tier, boss }, ctx); let left = 1, overs = 0;
  while (s.run.phase !== 'loot' && !s.run.dead && s.run.time < LIMIT) { s = advance(s, [hand(s, how)], ctx); overs += s.fx.some((f) => f.k === 'overload'); const m = bossOf(s); if (m) left = Math.max(0, m.hp / m.max); }
  return { fit, live: s.run.phase === 'loot', t: s.run.time * ctx.dt, left, took: Object.values(s.run.took || {}).reduce((a, b) => a + b, 0) / maxHp(s, ctx) * 100, by: s.run.dead ? s.lastHit?.src : '', edges: s.run.edges, overs };
}
const avg = (l, f) => (l.length ? Math.round(l.reduce((p, q) => p + f(q), 0) / l.length) : '-'), EYE = { react: 0.45, miss: 0.35, edge: +(process.env.EDGE || 0.4) };   // EDGE = 간발로 구르는 몫(기본 0.4)
console.log('보스 | 성장 | 등급 | 이름표 | 이김(보고 피함/서서) | 이긴 초 | 진 초 · 남은 보스 체력% | 맞은 피해% | 간발·과부하 | 쓰러뜨린 것');
for (const b of BOSS_IDS) if (!process.env.ONLY || process.env.ONLY === b) for (const [i, bd] of NAMES.entries()) for (let t = 1; t <= 5; t++) {
  if (process.env.TIER && +process.env.TIER !== t) continue; if (!process.env.ALL && Math.min(i, 4) + 1 !== t) continue;
  const g = Array.from({ length: N }, (_, k) => run('r' + k, t, bd, b, EYE)), w = Array.from({ length: N }, (_, k) => run('r' + k, t, bd, b, { stand: true })), live = g.filter((r) => r.live), dead = g.filter((r) => !r.live);
  console.log(`${BOSSES[b].name} | ${bd} | ${t} | ${g[0].fit} | ${Math.round(live.length / N * 100)}% / ${Math.round(w.filter((r) => r.live).length / N * 100)}% | ${avg(live, (r) => r.t)} | ${avg(dead, (r) => r.t)} · ${avg(dead, (r) => r.left * 100)} | ${avg(g, (r) => r.took)} | ${avg(g, (r) => r.edges)}·${avg(g, (r) => r.overs)} | ${[...new Set(dead.map((r) => r.by))].join('·')}`);
}
