// 화면 없는 실행기(DGE-06) — 새 러너로 시작해 폭주를 이어서 여러 판 하며, 등급이 언제 오르고 무엇을 얻는지 잰다.
// 존재 이유: 다른 실행기는 「그 등급에 알맞은 러너」를 만들어 놓고 한 판만 잰다. 정말 그 러너가 되기까지 몇 판이 걸리는지, 재화·재료·장비가 막히거나 남아도는지는 처음부터 이어서 해 봐야 보인다.
// 사용: node scripts/dungeon/headless_life.mjs [이어 할 판=40] [씨앗=a] [계수=값 …]   SUM=1: 한 줄로만. 여러 씨앗은 따로 띄워 동시에 돌린다
import fs from 'node:fs';
import { makeCtx, newGame, step, advance, landOf, mobsOf, maxHp, castSize, upgradeCost, GROW, growTier } from '../../web/dungeon/engine/game.js';
import { fitOf, fitRatio, rushEdge, RUSH_ROOM } from '../../web/dungeon/engine/rush.js';
import { dodge, press } from './dodge.mjs';
import { len } from '../../web/dungeon/engine/core.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../../web/dungeon/data/' + f, import.meta.url)));
const coef = J('coef.json'); for (const a of process.argv.slice(4)) { const [k, v] = a.split('='); if (!(k in coef)) throw new Error('없는 계수 ' + k); coef[k] = JSON.parse(v); }
const ctx = makeCtx(coef, J('city.json')), RUNS = +(process.argv[2] || 40), SEED = process.argv[3] || 'a', C = ctx.C, SUM = !!process.env.SUM;
const EYE = +(process.env.EYES || 0.45), MISS = +(process.env.MISS || 0.35), EDGE = +(process.env.EDGE || 0.25);   // 사람에 가까운 손(RSH-11)
function hand(s) {   // 몰린 곳에서 멀어지며 돌고, 예고를 보고 비키고, 스킬은 셋이 닿을 때 쓴다
  const R = s.runner, mobs = mobsOf(s); let fx = 0, fy = 0, near = null, nd = 1e9, x = 0, y = 0;
  for (const m of mobs) { const d = len(m.x - R.x, m.y - R.y) || 1; if (d < nd) { nd = d; near = m; } if (d < 7) { fx += (R.x - m.x) / (d * d); fy += (R.y - m.y) / (d * d); } }
  const l = len(fx, fy); if (l > 0.12) { x = fx / l; y = fy / l; [x, y] = [x - y * 0.55, y + x * 0.55]; }
  const e = rushEdge(s, ctx) + 2.5, H = RUSH_ROOM; if (Math.abs(R.x) > H.w / 2 - e) x = -Math.sign(R.x) * 1.4; if (Math.abs(R.y) > H.h / 2 - e) y = -Math.sign(R.y) * 1.4;
  const w = dodge(s, ctx, EYE, MISS); if (w) [x, y] = w;
  const reach = (id) => { const k = ctx.skills[id]; if (k['모양'] !== '둘레' && k['모양'] !== '밀침') return mobs.length > 1; const r = castSize(s, ctx, id).r; return mobs.filter((m) => len(m.x - R.x, m.y - R.y) < r + m.r).length >= 3; };
  const id = s.equipped.find((q) => q && !(R.cds[q] > 0) && R.mp >= ctx.skills[q]['마나'] && reach(q)) || '기본 공격';
  const inp = { x, y, ax: near ? near.x : R.x + 1, ay: near ? near.y : R.y, auto: true, cast: near && nd < 11 ? id : null };
  if (R.hp < maxHp(s, ctx) * 0.4 && R.flasks[0] >= 1 && !R.heal.length) inp.flask = 0;
  return press(s, ctx, EDGE, inp);
}
let s = step(newGame('life' + SEED, ctx), { t: 'pickArm', family: process.env.FAM || '날' }, ctx);
const go = (a) => { const n = step(s, a, ctx); const ok = !n.fx.some((f) => f.k === 'deny'); if (ok) s = n; return ok; };
const pw = (p) => (p ? C['ger.grades'][p.grade] * (1 + C['ger.upgrade_step'] * p.up) : 0);
function tidy() {   // 판 사이: 나은 부품을 끼고, 칩을 꽂고, 셋이 모이면 합치고, 남은 돈으로 강화한다
  for (let n = 0; n < 9; n++) { const G = {}, on = new Set(['arm', 'skin', 'nerve'].flatMap((k) => s.gear[k]?.chips || [])); for (const p of s.gear.bag) (G[p.slot + p.grade] ||= []).push(p.id); for (const c of s.chips) if (!on.has(c.id)) (G['c' + c.attr + c.grade] ||= []).push(c.id); const L = Object.values(G).find((q) => q.length >= 3 && go({ t: 'merge', ids: q.slice(0, 3) })); if (!L) break; }
  for (const k of ['arm', 'skin', 'nerve']) { const b = s.gear.bag.filter((p) => p.slot === k && (k !== 'arm' || p.family === s.gear.arm.family)).sort((p, q) => q.grade - p.grade || q.up - p.up)[0]; if (b && (b.grade > s.gear[k].grade || pw(b) > pw(s.gear[k]))) go({ t: 'fit', item: b.id }); }
  for (const k of ['arm', 'skin', 'nerve']) { const on = new Set(['arm', 'skin', 'nerve'].flatMap((q) => s.gear[q]?.chips || [])), c = s.chips.filter((q) => !on.has(q.id)).sort((p, q) => q.grade - p.grade)[0]; if (c && !s.gear[k].chips.length) go({ t: 'plug', part: k, chip: c.id }); }
  for (let n = 0; n < 20; n++) { const L = ['arm', 'skin', 'nerve'].flatMap((k) => [s.gear[k], ...s.chips.filter((c) => s.gear[k].chips.includes(c.id))]).filter((p) => p.up < C['ger.max_upgrade']).sort((p, q) => p.up - q.up); if (!L.some((p) => go({ t: 'upgrade', item: p.id }))) break; }
}
const rows = [], first = {}; let secs = 0, fails = 0;
if (!SUM) console.log('판 | 등급 | 이름표 | 결과 | 봉인 | 남은 체력% | 얻은 장비(부품/칩) | 재화·재료 | 팔·피부 | 스킬 숙련 | 행동 단계 | 직업');
for (let i = 1; i <= RUNS; i++) {
  tidy(); let tier = 1; for (let t = 1; t <= 5; t++) if (fitOf(s, ctx, t) !== '벅참') tier = t;
  if (fails >= 2 && tier > 1) tier--;   // 두 번 이어 지면 한 등급 내려간다
  const fit = fitRatio(s, ctx, tier).toFixed(2), had = { ...s.skills }; s = step(s, { t: 'quick', tier }, ctx); first[tier] ||= i;
  while (s.run.phase !== 'loot' && !s.run.dead) { if (s.run.phase === 'pick') s = step(s, { t: 'grow', i: i % 3 % s.run.cards.length }, ctx); s = advance(s, [hand(s)], ctx); }
  const live = !s.run.dead, seals = s.run.seals, hp = Math.max(0, s.runner.hp) / maxHp(s, ctx) * 100, time = s.run.time * ctx.dt; secs += time; fails = live ? 0 : fails + 1; let got = [0, 0];
  if (live) { const [bx, by] = RUSH_ROOM.box; s.runner.x = bx; s.runner.y = by - 1; s = step(s, { t: 'box' }, ctx); for (const d of s.ground.filter((q) => q.where === 'rift')) { got[d.item?.kind === 'chip' ? 1 : 0]++; go({ t: 'pick', id: d.id }); } }
  const box = s.run.reward; s = step(s, { t: 'leave' }, ctx);
  rows.push({ tier, live, seals, got, time });
  if (!SUM) console.log(`${i} | ${tier} | ${fit} | ${live ? '버팀' : Math.round(time) + '초에 쓰러짐(' + s.lastHit?.src + ')'} | ${seals} | ${Math.round(hp)} | ${got.join('/')}${box?.item ? '+상자' : ''} | ${s.credit}·${Object.values(s.materials).reduce((a, b) => a + b, 0)} | ${['arm', 'skin'].map((k) => s.gear[k].grade + '+' + s.gear[k].up).join(' ')} | ${Object.entries(s.skills).map(([k, v]) => k + v.level + (had[k] ? '' : '★')).join(' ')} | ${GROW.map((k) => growTier(s, ctx, k)).join('.')} | ${Object.entries(s.jobs).map(([k, v]) => k + v).join(' ')}`);
}
const T = (t) => rows.filter((r) => r.tier === t), p = (L) => (L.length ? Math.round(L.filter((r) => r.live).length / L.length * 100) + '%' : '-');
console.log(`${SEED}: 처음 간 판 ${[1, 2, 3, 4, 5].map((t) => first[t] || '-').join('/')} · 등급별 버팀 ${[1, 2, 3, 4, 5].map((t) => p(T(t)) + '(' + T(t).length + ')').join(' ')} · 싸운 시간 ${Math.round(secs / 60)}분 · 남은 재화 ${s.credit} 재료 ${Object.values(s.materials).reduce((a, b) => a + b, 0)} · 팔 ${s.gear.arm.grade}+${s.gear.arm.up} 피부 ${s.gear.skin.grade}+${s.gear.skin.up} · 가방 ${s.gear.bag.length} 칩 ${s.chips.length}`);
