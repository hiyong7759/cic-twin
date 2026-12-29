// 화면 없는 실행기(DGE-06) — 90초 폭주(RSH)를 정해진 움직임으로 여러 seed 돌려 버티는 비율·봉인 수·남은 체력을 잰다.
// 존재 이유: 몹이 들어오는 수·체력 같은 계수를 바꿨을 때, 등급과 러너 성장마다 어려움이 「여유·알맞음·벅참」 이름표와 맞는지 숫자로 본다.
// 사용: node scripts/dungeon/headless_rush.mjs [판 수=12] [rsh.mob_hp=0.5 …]
import fs from 'node:fs';
import { makeCtx, newGame, step, advance, landOf, mobsOf, skillCd, maxHp, castSize, GROW } from '../../web/dungeon/engine/game.js';
import { doorFront, fitOf, fitRatio, rushEdge, RUSH_ROOM } from '../../web/dungeon/engine/rush.js';
import { penTry } from '../../web/dungeon/engine/pen.js';
import { TRAIT_ATTR, TRAIT_RESIST, PEN_TREE } from '../../web/dungeon/engine/data.js';
import { dodge } from './dodge.mjs';
import { len } from '../../web/dungeon/engine/core.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../../web/dungeon/data/' + f, import.meta.url)));
const coef = J('coef.json'); for (const a of process.argv.slice(3)) { const [k, v] = a.split('='); if (!(k in coef)) throw new Error('없는 계수 ' + k); coef[k] = JSON.parse(v); }   // 고치기 전에 값만 바꿔 재 보기
const ctx = makeCtx(coef, J('city.json')), N = +(process.argv[2] || 12);
const sk = (l) => ({ level: l, xp: 0, xpBy: {}, embodied: false, branch: null });
// 러너 성장: [팔·피부 등급, 강화, 스킬 숙련들, 행동 단계, 지식, 직업 등급들]. 등급마다 하나씩 알맞은 러너가 있고, 끝에 「다 키움」을 하나 더 둔다
const BUILDS = { 처음: [0, 0, []], '1등급 뒤': [0, 3, [['휩쓸기', 1], ['파동', 1]], 2], 마법: [1, 3, [['휩쓸기', 4], ['파동', 3], ['잔상', 2]], 5], 희귀: [2, 3, [['휩쓸기', 6], ['파동', 6], ['디지털 비', 3]], 10, 1, [['레인메이커', 2]]],
  끝까지: [2, 5, [['휩쓸기', 10], ['반격막', 9], ['디지털 비', 7]], 18, 1, [['레인메이커', 3], ['실드', 2]]], '다 키움': [2, 5, [['씨앗비', 10], ['전력망', 10], ['중계 사슬', 10], ['데이터', 10], ['휩쓸기', 10]], 40, 1, [['레인메이커', 4], ['아카이버', 4], ['하드와이어', 4], ['링커', 4], ['브로드캐스터', 4], ['클라우드 시더', 3], ['그리드 위버', 3], ['릴레이', 3]]] };
// FAM=충격: 팔 계열을 바꿔 재기(기본 공격 마무리가 계열마다 달라 치우치지 않는지)
const PEN = process.env.PEN === undefined ? null : +process.env.PEN;   // PEN=<수>: 가두기 나무에서 익힌 수(0 = 없음)
const EYES = process.env.EYES === undefined ? null : +(process.env.EYES || 0.3);   // EYES=0.3: 예고가 뜨고 이만큼 뒤부터 걸어서 비키는 손, MISS=0.33: 셋에 하나는 놓침(RSH-11). 사람에 가까운 기준은 EYES=0.45 MISS=0.35
const ACTS = {};   // 몹이 어떤 공격을 몇 번 했는지(ACTS=1 이면 끝에 보여 준다)
const ONE = !!process.env.ONE, ONES = {}, ALLIN = { n: 0, full: 0, by: {} };   // ONE=1: 한 순간(0.05초)에 몹 체력을 얼마나 깎는지 — 스킬 하나가 한꺼번에 너무 많이 깎는지(사용자 2026-12-23 "스킬이 한 번에 너무 데미지가 팍 들어가")
function oneTick(s, was, g0) {
  if (s.run.phase === 'loot' || s.run.dead) return;   // 시간이 다 되면 남은 몹이 한꺼번에 치워진다. 그것은 때린 것이 아니다
  const by = Object.keys(s.run.gave || {}).filter((k) => s.run.gave[k] > (g0[k] || 0)), one = by.length === 1 ? by[0] : null, now = new Map(s.cb.mobs.map((m) => [m.id, m]));
  for (const [id, m] of was) { if (m.weak || m.sealed || m.elite || m.mode === 'caught' || m.mode === 'tired') continue; const q = now.get(id), cut = (m.hp - (q ? Math.max(0, q.hp) : 0)) / m.max; if (cut < 0.02) continue; if (!q || q.sealed || q.weak) { ALLIN.n++; const k = (ALLIN.by[m.type] ||= [0, 0]); k[0]++; if (m.hp > m.max * 0.95) { ALLIN.full++; k[1]++; } } if (one) { const o = (ONES[one] ||= []); o.push(cut); } }
}
let PENON = null;   // 가두기 나무에서 이것만 익힌 러너(PENS 로 잴 때)
let ring = null; const RING = +(process.env.RING || 3.5), LOOP = !!process.env.LOOP;   // LOOP=1: 몹 둘레를 돌며 가두는 손(SKL-17)
const CHIP = process.env.CHIP;   // CHIP=맞음|틀림: 팔 칩의 상성까지 재기. 비우면 칩 없음
export function begin(seed, tier, build, force = {}) {   // force: { attr, trait } 건물 몹, chip 팔 칩 속성
  let s = structuredClone(step(newGame(seed, ctx), { t: 'pickArm', family: process.env.FAM || '날' }, ctx)); const [g, up, L, act = 0, know = 0, jobs = []] = BUILDS[build];
  for (const k of ['arm', 'skin']) { s.gear[k].grade = g; s.gear[k].up = up; } for (const [id, l] of L) { s.skills[id] = sk(l); s.equipped.push(id); }
  s.grow = {}; for (const k of GROW) s.grow[k] = act * ctx.C['skl.grow_unit'][k]; for (const [j, q] of jobs) s.jobs[j] = q; if (build === '다 키움') s.rank = 5;
  const p = s.places.find((q) => q.tier === tier); [s.runner.x, s.runner.y] = doorFront(p); if (force.trait) { p.attr = force.attr; p.trait = force.trait; }
  { const T = PEN_TREE.map((q) => q.id), k = PEN ?? Math.max(0, tier * 2 - 2); s.pen = { n: k ? ctx.C['skl.pen_need'][k - 2] || 0 : 0, on: T.slice(0, k), walk: 0 }; if (PENON) s.pen = { n: 0, on: [...PENON], walk: PENON.length ? 0 : -1e9 }; }   // 가두기 나무(SKL-17): 등급마다 둘씩 더 익힌 러너
  if (force.chip) { s.chips.push({ id: 'cx', attr: force.chip }); s.gear.arm.chips = ['cx']; }
  if (CHIP) { const T = p.trait || '쇠 몸', a = CHIP === '맞음' ? TRAIT_ATTR[T] : TRAIT_RESIST[T]; s.chips.push({ id: 'cx', attr: a }); s.gear.arm.chips = ['cx']; if (know) s.knowledge.push(a + '#1'); }
  const fit = `${fitOf(s, ctx, tier)}(${fitRatio(s, ctx, tier).toFixed(2)})`;
  return [step(s, { t: 'door', place: p.id }, ctx), fit];
}
// 사람 비슷한 손: 몰린 곳에서 멀어지며 원을 그리고, 재사용이 되면 스킬, 아니면 기본 공격을 가장 가까운 몹에게. good=false 는 거의 서서 싸움
let HOW = process.env.HOW ? { id: process.env.HOW.split(':')[0], how: process.env.HOW.split(':')[1] } : null;   // 이 카드만 고르게(CARDS 로 잴 때, 또는 HOW=파동:세게)
const pickHow = (cards) => { cards[0] = { ...HOW }; return 0; };
let OWN = null;   // 이 스킬만 쓰게(SKILLS 로 잴 때). 싸우다 저절로 생긴 스킬이 빈칸을 채워 섞이면 무엇을 쟀는지 알 수 없다
// 러너 둘레만 치는 스킬은 셋이 닿을 때 쓴다(멀리서 헛치면 그 스킬이 약하게 재진다)
const reaches = (s, id, mobs) => { const k = ctx.skills[id]; if (k['모양'] !== '둘레' && k['모양'] !== '밀침') return true; const r = castSize(s, ctx, id).r; return mobs.filter((m) => len(m.x - s.runner.x, m.y - s.runner.y) < r + m.r).length >= 3; };
function hand(s, good) {
  const R = s.runner, land = landOf(s, ctx), mobs = mobsOf(s); let fx = 0, fy = 0, near = null, nd = 1e9;
  for (const m of mobs) { const d = len(m.x - R.x, m.y - R.y) || 1; if (d < nd) { nd = d; near = m; } if (d < 7) { fx += (R.x - m.x) / (d * d); fy += (R.y - m.y) / (d * d); } }
  let x = 0, y = 0; const l = len(fx, fy);
  if (l > 0.12) { x = fx / l; y = fy / l; const w = 0.55; [x, y] = [x - y * w, y + x * w]; }
  const e = rushEdge(s, ctx) + 2.5, H = RUSH_ROOM; if (Math.abs(R.x) > H.w / 2 - e) x = -Math.sign(R.x) * 1.4; if (Math.abs(R.y) > H.h / 2 - e) y = -Math.sign(R.y) * 1.4;
  if (LOOP && good && s.pen?.on.length && !(s.run.rest > 0)) {   // 한 자리를 정해 그 둘레를 돈다(쫓아오는 몹이 안쪽으로 모인다). 닫을 수 있으면 옛 자리로 곧장
    const near6 = mobs.filter((m) => !m.weak && len(m.x - R.x, m.y - R.y) < 9);
    if (!ring || !s.run.line.length || s.t - ring.t > 130) ring = near6.length < 2 ? null : (() => { let cx = near6.reduce((q, m) => q + m.x, 0) / near6.length, cy = near6.reduce((q, m) => q + m.y, 0) / near6.length, d = len(cx - R.x, cy - R.y) || 1; const r = RING; cx = R.x + (cx - R.x) / d * r; cy = R.y + (cy - R.y) / d * r; return { cx: Math.max(e + r - H.w / 2, Math.min(H.w / 2 - e - r, cx)), cy: Math.max(e + r - H.h / 2, Math.min(H.h / 2 - e - r, cy)), r, t: s.t }; })();
    if (ring) { const dx = R.x - ring.cx, dy = R.y - ring.cy, d = len(dx, dy) || 1, k = Math.max(-1, Math.min(1, (ring.r - d) / 1.5)); x = dx / d * k - dy / d; y = dy / d * k + dx / d; const T = penTry(s, ctx, 4); if (T) { x = T.pts[0][0] - R.x; y = T.pts[0][1] - R.y; } const l = len(x, y) || 1; x /= l; y /= l; }
  } else ring = null;
  if (!good) { x *= 0.25; y *= 0.25; } else if (EYES !== null) { const w = dodge(s, ctx, EYES, +(process.env.MISS || 0)); if (w) [x, y] = w; }
  const n = mobs.filter((m) => len(m.x - R.x, m.y - R.y) < 6).length, id = s.equipped.find((q) => reaches(s, q, mobs) && (!OWN || OWN.includes(q)) && !(R.cds[q] > 0) && R.mp >= ctx.skills[q]['마나'] && n >= 3) || '기본 공격';
  const inp = { x, y, ax: near ? near.x : R.x + 1, ay: near ? near.y : R.y, auto: true, cast: near && nd < 11 ? id : null };
  if (good && n > 9 && R.roll <= 0 && s.t % 24 === 0) inp.dodge = true;
  if (R.hp < maxHp(s, ctx) * 0.4 && R.flasks[0] >= 1 && !R.heal.length) inp.flask = 0;
  return inp;
}
export function run(seed, tier, build, good, force) {
  let [s, fit] = begin(seed, tier, build, force), peak = 0, late = 0, ln = 0, flasks = 0, pens = 0, caught = 0; const hits = {}, big = [], holds = [];
  while (s.run.phase !== 'loot' && !s.run.dead) { if (s.run.phase === 'pick') s = step(s, { t: 'grow', i: s.run.cards[0].node ? 0 : Math.max(0, OWN ? s.run.cards.findIndex((c) => OWN.includes(c.id)) : HOW ? pickHow(s.run.cards) : 0) }, ctx); { const inp = hand(s, good), was = ONE && new Map(s.cb.mobs.map((m) => [m.id, { ...m }])), g0 = ONE && { ...s.run.gave }; if (inp.flask === 0) flasks++; s = advance(s, [inp], ctx); if (ONE) oneTick(s, was, g0); if (process.env.ACTS) for (const m of s.cb.mobs) if (m.act && m.did !== m._d) { m._d = m.did; const k = (m.elite ? '엘리트' : m.type) + ' ' + m.act; ACTS[k] = (ACTS[k] || 0) + 1; } } for (const f of s.fx) if (f.k === 'hit') hits[f.id] = (hits[f.id] || 0) + 1; else if (f.k === 'pen') { pens++; caught += f.n; const q = s.run.pens.at(-1); holds.push({ t: s.run.time, ids: q.ids, n: q.n, done: 0 }); } for (const h of holds) if (s.run.time - h.t <= 3 / ctx.dt) h.done = h.ids.filter((i) => !s.cb.mobs.some((m) => m.id === i && !m.sealed && !m.weak)).length; peak = Math.max(peak, s.cb.mobs.length); if (s.run.time * ctx.dt > 65) { late += s.cb.mobs.length; ln++; } }
  const gave = s.run.gave || {}, all = Object.values(gave).reduce((q, w) => q + w, 0) || 1; return { swept: holds.reduce((q, h) => q + h.done, 0), share: Object.fromEntries(Object.entries(gave).map(([k, v]) => [k, v / all])), fit, attr: s.run.attr, trait: s.run.trait, pens, caught, live: !s.run.dead, t: s.run.time * ctx.dt, seals: s.run.seals, hp: Math.max(0, s.runner.hp) / maxHp(s, ctx) * 100, flasks, hits: Object.values(hits).reduce((a, b) => a + b, 0) / Math.max(1, s.run.seals), took: Object.values(s.run.took || {}).reduce((a, b) => a + b, 0) / maxHp(s, ctx) * 100, peak, late: ln ? late / ln : 0, acts: s.acts['처치:날'] || 0, drops: s.ground.filter((d) => d.where === 'rift').length, by: s.run.dead ? s.lastHit?.src : '' };
}
if (process.env.BY) {   // BY=<등급>: 건물 속성·몹 성질마다 버티는 비율(장비 두 단계) — 이름표와 상관없이 갈리는 것이 있는지
  const T = {}; for (const bd of (process.env.BD || '1등급 뒤').split(',')) for (let i = 0; i < 90; i++) { const r = run('b' + i, +process.env.BY, bd, true), k = `${r.attr}/${r.trait} ${bd}`; const q = (T[k] ||= { n: 0, live: 0, seals: 0, t: 0, by: {} }); q.n++; q.live += r.live; q.seals += r.seals; q.t += r.t; if (r.by) q.by[r.by] = (q.by[r.by] || 0) + 1; }
  for (const [k, q] of Object.entries(T).sort()) console.log(k, `${q.live}/${q.n}`, '봉인', Math.round(q.seals / q.n), Math.round(q.t / q.n) + '초', JSON.stringify(q.by)); process.exit(0);
}
const line = (name, g) => { const n = g.length, m = (f) => g.reduce((p, q) => p + f(q), 0) / n; console.log(`${name} | ${Math.round(m((r) => r.live) * 100)}% | ${Math.round(m((r) => r.t))} | ${Math.round(m((r) => r.seals / r.t * 90))} | ${m((r) => r.hits).toFixed(1)} | ${Math.round(m((r) => r.took))} | ${[...new Set(g.flatMap((r) => Object.keys(r.share)))].map((k) => [k, m((r) => r.share[k] || 0)]).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(' · ')}`); };
if (process.env.CARDS) {   // CARDS=<등급>: 카드를 늘 한 가지로만 골랐을 때 — 언제나 가장 좋은 카드가 있으면 고르는 재미가 없다. 원하는 카드가 나오게 패를 손본다
  const T = +process.env.CARDS, bd = process.env.BD || '1등급 뒤'; console.log(`카드(${bd}, ${T}등급) | 버팀 | 초 | 90초로 친 봉인 | 한 마리에 맞힌 수 | 맞은 피해% | 깎은 몫`);
  for (const id of ['기본 공격', ...BUILDS[bd][2].map((q) => q[0])]) for (const how of ['크게', '빠르게', '세게']) { HOW = { id, how }; line(`${id} ${how}`, Array.from({ length: N }, (_, i) => run('c' + i, T, bd, true))); } process.exit(0);
}
if (process.env.SKILLS) {   // SKILLS=<등급>: 스킬 하나만 숙련 5로 끼우고 견준다 — 너무 세거나 쓸모없는 스킬이 있는지. 상성을 빼려고 칩은 없다
  const T = +process.env.SKILLS; console.log(`스킬(${T}등급) | 버팀 | 초 | 90초로 친 봉인 | 한 마리에 맞힌 수 | 맞은 피해% | 깎은 몫`); const L = ['없음', ...Object.keys(ctx.skills).filter((k) => k !== '기본 공격' && ctx.skills[k]['모양'] !== '덮어쓰기')].filter((k) => !process.env.PICK || process.env.PICK.split(',').includes(k));   // PICK=회로,잔상: 이 스킬만
  for (const id of L) { OWN = [id]; BUILDS._ = [1, 3, id === '없음' ? [] : [[id, 5]], 5]; line(id, Array.from({ length: N }, (_, i) => run('s' + i, T, '_', true))); } process.exit(0);
}
if (process.env.PENS) {   // PENS=<등급>: 가두기 나무의 갈래마다 견준다 — 고르는 것마다 값을 하는지. LOOP=1 과 함께 쓴다
  const T = +process.env.PENS, bd = process.env.BD || ['처음', '1등급 뒤', '마법', '희귀', '끝까지'][T - 1], P = '가두기'; ctx.C['skl.pen_need'] = ctx.C['skl.pen_need'].map(() => 1e9);
  console.log(`가두기 나무(${bd}, ${T}등급) | 버팀 | 초 | 90초로 친 봉인 | 한 마리에 맞힌 수 | 맞은 피해% | 깎은 몫(줄 앞은 가둔 번과 한 번에 가둔 마리)`);
  for (const on of [[], [P], [P, '모으기'], [P, '터뜨리기'], [P, '긴 줄'], [P, '모으기', '한 몸'], [P, '터뜨리기', '연쇄 터짐'], [P, '긴 줄', '불타는 울타리'], [P, '모으기', '터뜨리기'], [P, '모으기', '한 몸', '터뜨리기', '연쇄 터짐'], [P, '모으기', '한 몸', '터뜨리기', '연쇄 터짐', '통째 봉인'], PEN_TREE.map((q) => q.id)]) { PENON = on; ring = null; const g = Array.from({ length: N }, (_, i) => run('p' + i, T, bd, true)); process.stdout.write(`${(g.reduce((a, r) => a + r.pens, 0) / N).toFixed(1)}번 ${(g.reduce((a, r) => a + r.caught, 0) / Math.max(1, g.reduce((a, r) => a + r.pens, 0))).toFixed(1)}마리, 3초 안에 봉인 ${Math.round(g.reduce((a, r) => a + r.swept, 0) / Math.max(1, g.reduce((a, r) => a + r.caught, 0)) * 100)}% | `); line(on.length ? on.slice(1).join('+') || '가두기만' : '없음', g); } process.exit(0);
}
if (process.env.FIT) {   // FIT=<등급>: 몹 성질 넷 × 팔 칩 다섯(없음 포함) — 상성이 실제로 얼마나 가르는지, 성질끼리 어려움이 치우치지 않는지
  const T = +process.env.FIT; console.log(`몹/칩(${T}등급) | 버팀 | 초 | 90초로 친 봉인 | 한 마리에 맞힌 수 | 맞은 피해% | 깎은 몫`);
  for (const [trait, attr] of [['쇠 몸', '전기'], ['드러난 회로', '물'], ['냉각 약함', '열'], ['연결됨', '바이러스']]) for (const chip of [null, '전기', '물', '열', '바이러스']) line(`${trait}/${chip || '없음'}${chip === TRAIT_ATTR[trait] ? ' ▲' : chip === TRAIT_RESIST[trait] ? ' ▼' : ''}`, Array.from({ length: N }, (_, i) => run('f' + i, T, process.env.BD || '1등급 뒤', true, { attr, trait, chip }))); process.exit(0);
}
if (process.env.FLOW) {   // FLOW=1: 90초를 5초씩 나눠 긴장이 어떻게 흐르는지 — 늘어지는 곳이나 갑자기 몰리는 곳이 있는지. EYES·MISS 와 함께 쓴다
  const names = ['처음', '1등급 뒤', '마법', '희귀', '끝까지'];
  for (let t = 1; t <= 5; t++) {
    const B = Array.from({ length: 18 }, () => ({ n: 0, took: 0, seals: 0, mobs: 0, acts: 0, calm: 0, low: 0 })); let live = 0, close = 0;
    for (let i = 0; i < N; i++) {
      let [s] = begin('r' + i, t, names[t - 1]), least = 1; ring = null;
      while (s.run.phase !== 'loot' && !s.run.dead) {
        if (s.run.phase === 'pick') s = step(s, { t: 'grow', i: 0 }, ctx); const h = s.runner.hp, z = s.run.seals, b = B[Math.min(17, Math.floor(s.run.time * ctx.dt / 5))]; s = advance(s, [hand(s, true)], ctx); if (s.run.phase === 'loot') break;
        const M = maxHp(s, ctx), L = mobsOf(s); b.n++; b.took += Math.max(0, h - s.runner.hp) / M; b.seals += s.run.seals - z; b.mobs += L.length; b.calm += !L.some((m) => len(m.x - s.runner.x, m.y - s.runner.y) < 9); b.low += s.runner.hp < M * 0.35; least = Math.min(least, s.runner.hp / M);
        for (const m of s.cb.mobs) if (m.act && m.did !== m._d) { m._d = m.did; b.acts++; }
      }
      live += !s.run.dead; close += !s.run.dead && least < 0.35;
    }
    const row = (k, f) => console.log('  ' + k.padEnd(8), B.map((b) => String(b.n ? f(b) : '-').padStart(4)).join(''));
    console.log(`${t}등급(${names[t - 1]}) 버팀 ${Math.round(live / N * 100)}% · 그 가운데 체력 35% 아래까지 갔다 온 판 ${Math.round(close / Math.max(1, live) * 100)}%`); row('초', (b) => B.indexOf(b) * 5);
    row('맞은%', (b) => Math.round(b.took / N * 100)); row('봉인', (b) => (b.seals / N).toFixed(1)); row('살아있는', (b) => (b.mobs / b.n).toFixed(1)); row('공격', (b) => (b.acts / N).toFixed(1)); row('한가%', (b) => Math.round(b.calm / b.n * 100)); row('위태%', (b) => Math.round(b.low / b.n * 100));
  } process.exit(0);
}
const a = run('same', 1, '1등급 뒤', true), b = run('same', 1, '1등급 뒤', true); console.log('같은 seed 두 번:', JSON.stringify(a) === JSON.stringify(b) ? '같음' : '다름 ✗');
console.log('성장 | 등급 | 이름표 | 버팀(잘/서서) | 쓰러진 때 | 봉인 | 남은 체력% | 물약 | 맞은 피해% | 한 마리에 맞힌 수 | 끝 30초 평균/가장 많던 몹 | 떨어진 장비 | 가둔 번/마리');
const avg = (l, f) => (l.length ? Math.round(l.reduce((p, q) => p + f(q), 0) / l.length) : '-');
const only = process.env.ONLY;   // ONLY=처음: 성장 하나만(여러 개를 동시에 돌려 빨리 보기)
for (const bd of Object.keys(BUILDS).filter((k) => !only || k === only)) for (let t = 1; t <= 5; t++) { if (process.env.TIER && +process.env.TIER !== t) continue;
  const g = [], w = []; for (let i = 0; i < N; i++) { g.push(run('r' + i, t, bd, true)); if (i < N / 2) w.push(run('r' + i, t, bd, false)); }
  const live = g.filter((r) => r.live), dead = g.filter((r) => !r.live);
  if (N) console.log(`${bd} | ${t} | ${g[0].fit} | ${Math.round(live.length / N * 100)}% / ${Math.round(w.filter((r) => r.live).length / w.length * 100)}% | ${avg(dead, (r) => r.t)}초 ${[...new Set(dead.map((r) => r.by))].join('·')} | ${avg(g, (r) => r.seals)} | ${avg(live, (r) => r.hp)} | ${avg(g, (r) => r.flasks * 10) / 10} | ${avg(g, (r) => r.took)} | ${avg(g, (r) => r.hits * 10) / 10} | ${avg(live, (r) => r.late)}/${avg(g, (r) => r.peak)} | ${avg(g, (r) => r.drops * 10) / 10} | ${avg(g, (r) => r.pens * 10) / 10}/${avg(g, (r) => r.caught)}`);
}
if (process.env.ACTS) console.log('공격마다 판당 몇 번:', Object.entries(ACTS).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / N / 1.5).toFixed(1)}`).join(' · '));
if (ONE) { console.log(`봉인 ${ALLIN.n} 가운데 멀쩡하던 몹이(가둔 몹·지친 몹 빼고) 한 순간에 사라진 것 ${(ALLIN.full / ALLIN.n * 100).toFixed(1)}% (${Object.entries(ALLIN.by).map(([k, [n, f]]) => `${k} ${Math.round(f / n * 100)}%`).join(' · ')})`); for (const [k, L] of Object.entries(ONES).sort((a, b) => b[1].length - a[1].length)) { L.sort((a, b) => a - b); console.log(`  ${k}: ${L.length}번, 가운데 ${Math.round(L[L.length >> 1] * 100)}%, 큰 쪽 10% ${Math.round(L[Math.floor(L.length * 0.9)] * 100)}%, 절반 넘게 깎은 것 ${Math.round(L.filter((v) => v >= 0.5).length / L.length * 100)}%`); } }
