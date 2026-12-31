// 던전 규칙부 검사 — 같은 seed·같은 입력이면 같은 결과(DGE-01), 받은 state 를 바꾸지 않음, 규칙부에 시계·난수·삼각함수 없음(DGE-09).
// 존재 이유: 규칙부를 고칠 때 리플레이가 깨지거나 화면 쪽 값이 규칙에 새어 드는 것을 바로 잡는다.
import fs from 'node:fs';
import { makeCtx, newGame, makeMob, step, advance, planRift, landOf, mobsOf, upgradeSave, maxHp, maxMp, growTier, growBalanced, growBonus, GROW, jobGrade, jobScore, jobStat, jobConds, jobStars, skillSlots, sealTotal, skillDamage, hurtRunner, ultLeft, reachable, npcSpots, hitFx, skillCd } from '../../web/dungeon/engine/game.js';
import { TRAIT_ATTR, TRAIT_RESIST, PEN_TREE } from '../../web/dungeon/engine/data.js';
import { isRush, doorFront, atDoor, spotsOf, fitOf, fitRatio, chipFit, rushPlan, rushEdge, rushLeft, growMod, RUSH_ROOM } from '../../web/dungeon/engine/rush.js';
import { MOVES, movesOpen } from '../../web/dungeon/engine/moves.js';
import { dodge } from '../dungeon/dodge.mjs';
import { penPoints } from '../../web/dungeon/engine/pen.js';
import { isBoss, bossOf, bossEdge, lightBoss, nextBoss, BOSS_ROOM, bossPlan } from '../../web/dungeon/engine/boss.js';
import { SETS } from '../../web/dungeon/engine/bossmoves.js';
import { distMap } from '../../web/dungeon/engine/core.js';
import { jobWay, bagCount, synergyOn, clearGroup, wantAttr, xpNeed } from '../../web/dungeon/engine/game.js';
import { stageOf, echoes, finEvery, STAGES } from '../../web/dungeon/engine/stage.js';

const root = new URL('../../', import.meta.url);
const coef = JSON.parse(fs.readFileSync(new URL('web/dungeon/data/coef.json', root)));
const perZone = coef['rft.per_zone']; coef['rft.per_zone'] = 5;   // 외곽 균열은 닫혀 있지만(CTY-08) 엘리트·보스 규칙은 다음 건물이 쓰므로, 검사에서는 열어 놓고 계속 지킨다
const ctx = makeCtx(coef, JSON.parse(fs.readFileSync(new URL('web/dungeon/data/city.json', root))));
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } else console.log('✓', m); };

for (const f of fs.readdirSync(new URL('web/dungeon/engine/', root)).filter((f) => f.endsWith('.js'))) {
  const src = fs.readFileSync(new URL('web/dungeon/engine/' + f, root), 'utf8').replace(/\/\/.*$/gm, '');
  ok(!/Math\.(random|sin|cos|tan|atan)|Date\.now|performance\.now/.test(src), `engine/${f}: Math.random·Math.sin/cos·Date.now 없음`);
}
const still = (n) => Array.from({ length: n }, () => ({ x: 0, y: 0 }));
const begin = (seed) => structuredClone(step(newGame(seed, ctx), { t: 'pickArm', family: '사출' }, ctx));
// 첫 입구로 들어간 판. 싸움 검사는 둘레 15 m 가 트인 입구 자리에서 하려고 첫 무리를 그리로 옮긴다
function enterRift(s0, tier = 1) {
  let s = structuredClone(s0); const r = s.rifts[0]; s.runner.x = r.x; s.runner.y = r.y;
  s = structuredClone(step(s, { t: 'enter', rift: r.id, tier }, ctx));
  const g = s.run.groups[0]; g.home = [r.x, r.y]; for (const m of g.mobs) { m.x = m.hx = r.x; m.y = m.hy = r.y; m.attr = null; }   // 속성 없는 몹으로: 도시가 바뀌어 첫 입구가 열 건물이 되면 과열로 꺼져 스킬 검사가 엉뚱하게 깨진다
  return s;
}
// 정해진 입력 목록(도시에서 걷기 → 균열에 들어가 첫 무리 쪽으로)
function play(seed) {
  let s = step(newGame(seed, ctx), { t: 'pickArm', family: '사출' }, ctx);
  const sticks = Array.from({ length: 600 }, (_, i) => ({ x: (i % 200) < 100 ? 1 : -0.5, y: (i % 150) < 75 ? 0.3 : -1 }));
  s = advance(s, sticks, ctx);
  const r = s.rifts[0]; s = structuredClone(s); s.runner.x = r.x; s.runner.y = r.y;
  s = step(s, { t: 'enter', rift: r.id, tier: 1 }, ctx);
  const to = distMap(landOf(s, ctx), ...s.run.groups[0].home, 3);
  for (let i = 0; i < 400 && !s.run.dead; i++) { const d = to.dir(s.runner.x, s.runner.y) || [0, 0]; s = advance(s, [{ x: d[0], y: d[1] }], ctx); }
  return s;
}
const a = play('qa-1'), b = play('qa-1'), c = play('qa-2');
ok(JSON.stringify(a) === JSON.stringify(b), '같은 seed·같은 입력 → 같은 state');
ok(JSON.stringify(a) !== JSON.stringify(c), '다른 seed → 다른 state');
const before = JSON.stringify(a); advance(a, [{ x: 1, y: 0 }], ctx); step(a, { t: 'leave' }, ctx);
ok(JSON.stringify(a) === before, 'advance·step 은 받은 state 를 바꾸지 않음');
ok(a.mode === 'rift' && (a.run.groups[0].chasing || a.run.groups[0].cleared || a.run.dead), `균열에서 첫 무리와 싸움(남은 몹 ${mobsOf(a).length})`);
// 안전지대 도시(FLD-01): 몹이 없고, 공격이 나가지 않고, 체력이 줄지 않는다
{
  let s = begin('qa-city');
  ok(mobsOf(s).length === 0 && !s.fieldMobs, '도시에는 몹이 없음');
  s.runner.hp = 40; s.runner.st.inf = 100; s.runner.st.infDps = 50;
  s = advance(s, Array.from({ length: 60 }, () => ({ x: 0, y: 0, ax: s.runner.x + 5, ay: s.runner.y, cast: '기본 공격' })), ctx);
  ok(!s.fx.some((f) => f.k === 'skill' || f.k === 'dead') && s.runner.hp >= 1 && s.mode === 'field', '도시에서는 공격이 나가지 않고 쓰러지지 않음');
  // 보이는 물건은 막힌다(FLD-08): 여러 방향으로 달리고 굴러도 물건 속에 들어가지 않고, 문·동네 사람·자원은 걸어서 닿는다
  { let w = begin('qa-solid'), bad = 0; const R = reachable(ctx), DIR = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];
    for (let i = 0; i < 160; i++) { const [x, y] = DIR[(i * 5 + (i >> 3)) % 8]; w = advance(w, Array.from({ length: 30 }, (_, k) => ({ x, y, ax: 0, ay: 0, dodge: k === 0 && i % 4 === 0 })), ctx); const q = w.runner; if (ctx.city.prop(q.x, q.y) || ctx.city.solid(q.x, q.y)) bad++; }
    ok(bad === 0, '여기저기 달리고 굴러도 거리 물건 속에 들어가지 않음');
    let n0 = 0, stop = 0; const P = ctx.city.prop, wide = (x, y) => [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].every((d) => P(x + 0.5, y + d) && !P(x - 0.25, y + d) && ctx.city.at(x - 0.5, y + d) === 0 && ctx.city.at(x + 2, y + d) === 0);
    for (let y = -200; y < 200 && n0 < 20; y += 0.5) for (let x = -200; x < 200 && n0 < 20; x += 0.25) if (wide(x, y) && !P(x, y)) { n0++; w.runner.x = x; w.runner.y = y; w = advance(w, Array.from({ length: 20 }, () => ({ x: 1, y: 0, ax: 0, ay: 0 })), ctx); if (w.runner.x < x + 1.5 && !P(w.runner.x, w.runner.y)) stop++; x += 5; }
    ok(n0 >= 8 && stop === n0, `넓은 물건(차·노점) 은 지나가지 못함 ${stop}/${n0}곳`);
    ok(w.places.every((p) => { const [x, y] = doorFront(p, 3); return R.at(x, y) && !ctx.city.prop(...doorFront(p)); }) && npcSpots(ctx).every((n) => R.at(n.x, n.y)) && w.ground.every((d) => R.at(d.x, d.y)), '문·동네 사람·길가 자원은 물건에 막히지 않고 닿음');
    const n = npcSpots(ctx)[0]; w.runner.x = n.x - 3; w.runner.y = n.y; w = advance(w, Array.from({ length: 8 }, () => ({ x: 1, y: 0, ax: 0, ay: 0 })), ctx); let near = 9; for (let i = 0; i < 40; i++) { w = advance(w, [{ x: 1, y: 0, ax: 0, ay: 0 }], ctx); near = Math.min(near, Math.hypot(w.runner.x - n.x, w.runner.y - n.y)); }
    ok(near > ctx.C['fld.body_r'] - 0.01 && w.runner.x > n.x, '동네 사람을 뚫지 않고 비켜 감');
    const pl = rushPlan(ctx); ok(RUSH_ROOM.props.every(([, x, y]) => pl.land.solid(x, y)), '폭주 방의 물건은 그림 자리에서 막힘');
    for (const [n, room, plan] of [['폭주 방', RUSH_ROOM, pl], ['보스전 방', BOSS_ROOM, bossPlan(ctx)]]) { let miss = 0, open = 0; for (let x = -room.w / 2 + 0.5; x < room.w / 2; x++) for (let y = -room.h / 2 + 0.5; y < room.h / 2; y++) { if (plan.land.solid(x, y)) continue; open++; if (!(plan.from.at(x, y) >= 0)) miss++; }
      ok(room.slots.every(([a, b, c, d]) => plan.land.solid((a + c) / 2, (b + d) / 2)) && room.gates.every(([gx, gy]) => room.slots.every(([a, b, c, d]) => c <= gx - 3 || a >= gx + 3 || d <= gy - 3 || b >= gy + 3)) && !miss && open / (room.w * room.h) > 0.88, `${n}: 큰 설비 자리는 막히고, 문 앞 3 m 는 비고, 갇힌 칸이 없음(빈 바닥 ${Math.round(open / room.w / room.h * 100)}%)`); } }
  const x0 = s.runner.x; s = advance(s, [{ x: 1, y: 0, ax: 0, ay: 0, dodge: true }, ...still(9)], ctx);
  ok(s.fx.some((f) => f.k === 'roll') && Math.abs(s.runner.x - x0) > 2, '구르기는 도시에서도 됨');
  ok((s.acts['걷기'] || 0) === 0, '도시 걷기는 걷기 행동 수치에 세지 않음(SKL-02)');
}
// 불 켜진 문(CTY-08)과 90초 폭주(RSH)
{
  const C = ctx.C, sk = (level) => ({ level, xp: 0, xpBy: {}, embodied: false, branch: null });
  const real = makeCtx({ ...coef, 'rft.per_zone': perZone }, ctx.city.json || JSON.parse(fs.readFileSync(new URL('web/dungeon/data/city.json', root))));
  ok(newGame('qa-rush', real) && step(newGame('qa-rush', real), { t: 'pickArm', family: '날' }, real).rifts.length === 0, '실제 게임에는 외곽 균열이 없음');
  let s = begin('qa-rush'), no;
  ok([1, 2, 3, 4, 5].every((t) => s.places.filter((p) => p.tier === t).length === C['rsh.doors']) && new Set(s.places.map((p) => p.b)).size === s.places.length && s.places.every((p, i) => s.places.every((q, j) => i === j || Math.hypot(p.x - q.x, p.y - q.y) >= 20)), '등급마다 문이 정한 수만큼, 서로 다른 건물에 떨어져 켜짐');
  let bad = 0; for (let i = 0; i < 30; i++) for (const p of begin('qa-door' + i).places) { const [x, y] = doorFront(p); if (ctx.city.solid(x, y) || ctx.city.at(x, y) !== 0 || p.ny > -0.8) bad++; }
  ok(!bad, '문 앞은 늘 걸을 수 있는 바깥이고 카메라 쪽을 봄(30판 × 모든 문)');
  const p1 = s.places[0]; ok(step(s, { t: 'door', place: p1.id }, ctx).mode === 'field', '문에서 멀면 들어갈 수 없음');
  // 문으로 걸어 들어감(CTY-08): 모든 문에서 되고, 앞을 옆으로 지나갈 때는 들어가지 않는다
  let walk = 0, side = 0; for (const p of s.places) for (const off of [-0.8, 0, 0.8]) { const q = structuredClone(s); [q.runner.x, q.runner.y] = doorFront(p, 3); q.runner.x -= p.ny * off; q.runner.y += p.nx * off; if (advance(q, Array.from({ length: 20 }, () => ({ x: -p.nx, y: -p.ny })), ctx).mode === 'rift') walk++; if (!off) { [q.runner.x, q.runner.y] = doorFront(p, 1.2); if (advance(q, Array.from({ length: 6 }, () => ({ x: -p.ny, y: p.nx })), ctx).mode === 'rift') side++; } }
  ok(walk === s.places.length * 3 && !side, `문으로 걸으면 들어가고 지나가기만 하면 들어가지 않음 ${walk}/${s.places.length * 3}`);
  // 바로 입장(CTY-09, 테스트 기간)
  { const at = [s.runner.x, s.runner.y], q = step(s, { t: 'quick', tier: 3 }, ctx); ok(q.mode === 'rift' && q.run.tier === 3 && q.run.phase === 'fight' && step(q, { t: 'quick', tier: 1 }, ctx).run.tier === 3, '어디서나 등급을 골라 들어가고, 싸우는 도중에는 바꿀 수 없음');
    const o = step(q, { t: 'leave' }, ctx); ok(o.runner.x === at[0] && o.runner.y === at[1] && o.runner.fx === s.runner.fx && o.runner.fy === s.runner.fy, '바로 입장한 판에서 나오면 있던 자리에서 보던 쪽'); const d = structuredClone(q); d.run.dead = true; const r = step(d, { t: 'quick', tier: 1 }, ctx); ok(r.run.tier === 1 && !r.run.dead && r.run.time === 0 && r.runner.fieldX === at[0], '쓰러진 자리에서 다른 등급으로 바로 이어 함');
    ok(s.places.every((p) => p.found), '테스트 기간에는 모든 문이 지도에 보임'); }
  ctx.C['rsh.test_open'] = 0; s = begin('qa-rush'); ok(step(s, { t: 'quick', tier: 1 }, ctx).mode === 'field', '테스트 기간이 끝나면 바로 입장이 없음');   // 여기부터는 테스트 기간이 아닌 규칙으로
  no = step(s, { t: 'travel', place: p1.id }, ctx); ok(no.runner.x === s.runner.x, '찾지 못한 문으로는 바로 갈 수 없음');
  [s.runner.x, s.runner.y] = doorFront(p1, 3); s = structuredClone(advance(s, still(1), ctx)); ok(s.places[0].found, '가까이 가면 찾은 문이 됨'); ctx.C['rsh.test_open'] = 1;
  const enter = (s0, tier, l = ['휩쓸기', '파동', '잔상']) => { let q = structuredClone(s0); q.skills = Object.fromEntries(l.map((i) => [i, sk(1)])); q.equipped = l.slice(); const p = q.places.find((x) => x.tier === tier); [q.runner.x, q.runner.y] = doorFront(p); return step(q, { t: 'door', place: p.id }, ctx); };
  const tank = (q) => { q = structuredClone(q); q.runner.hp = 1e7; return q; }, to = (q, sec) => { while (q.run.phase === 'fight' && !q.run.dead && q.run.time * ctx.dt < sec) q = advance(q, [{ x: 0, y: 0 }], ctx); return q; };
  s = tank(enter(s, 1)); ok(isRush(s) && s.runner.x === 0 && s.cb.mobs.length === 0 && s.run.phase === 'fight', '들어가면 방 가운데에서 바로 시작');
  ok(RUSH_ROOM.pillars.every(([x, y]) => landOf(s, ctx).solid(x, y)) && landOf(s, ctx).solid(0, RUSH_ROOM.h / 2 + 0.5) && !landOf(s, ctx).solid(0, RUSH_ROOM.h / 2 - 0.5) && RUSH_ROOM.gates.every(([x, y]) => rushPlan(ctx).from.at(x * 0.9, y * 0.9) >= 0), '기둥과 벽은 막히고, 네 문에서 가운데까지 길이 이어짐');
  let q = to(s, 12); const far = q.cb.mobs.filter((m) => Math.hypot(m.x, m.y) > 26); ok(q.cb.mobs.length + q.run.seals > 10 && !far.length, `12초 안에 몹이 들어와 다가옴(${q.cb.mobs.length + q.run.seals}마리)`);
  q = to(q, 31); ok(q.run.phase === 'pick' && q.run.cards.length === 3 && new Set(q.run.cards.map((c) => c.id)).size === 3 && q.run.cards.every((c) => q.equipped.includes(c.id)), '30초에 멈추고, 카드 셋은 모두 내가 장착한 서로 다른 스킬');
  ok(new Set(q.run.cards.map((c) => c.how)).size === 3, '카드 셋은 크게·빠르게·세게가 하나씩');
  { const m = (id, how) => { const e = structuredClone(q); e.run.grown = { [id]: { [how]: 1 } }; return growMod(e, ctx, id); }; ok(m('휩쓸기', '세게').dmg > m('기본 공격', '세게').dmg && m('휩쓸기', '빠르게').cd < m('기본 공격', '빠르게').cd, '「세게」·「빠르게」는 드물게 나가는 스킬에서 더 큼'); }
  no = advance(q, still(20), ctx); ok(no.run.time === q.run.time && no.runner.hp === q.runner.hp && JSON.stringify(no.cb.mobs) === JSON.stringify(q.cb.mobs), '카드를 고르는 동안은 시간이 멈춤');
  q.run.cards[0] = { id: '휩쓸기', how: '크게' }; const i = 0, wide = (z) => { z = structuredClone(z); z.runner.cds = {}; z.runner.mp = 99; z.runner.x = z.runner.y = 0; z.cb.mobs = []; return advance(z, [{ x: 0, y: 0, ax: 3, ay: 0, cast: '휩쓸기' }], ctx).fx.find((f) => f.k === 'skill')?.r; };
  const r0 = wide(s); q = step(q, { t: 'grow', i }, ctx); ok(q.run.phase === 'fight' && Math.abs(wide(q) / r0 - 2) < 0.05, `휩쓸기를 고르면 도는 범위가 2배(${(wide(q) / r0).toFixed(2)})`);
  q = to(q, 61); ok(q.run.phase === 'pick', '60초에 한 번 더 고름'); q = to(step(q, { t: 'grow', i: 0 }, ctx), 95);
  ok(q.run.phase === 'loot' && rushLeft(q, ctx) === 0 && !q.cb.mobs.length && q.fx.some((f) => f.k === 'rushEnd'), `90초에 남은 몹이 모두 봉인됨(${q.run.seals}마리)`);
  { const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0); ok(sum(q.run.gave) > 0 && Object.keys(q.run.gave).every((k) => k && k !== 'null') && Object.values(q.run.gave).every((v) => v > 0 && Number.isFinite(v)), `이번 판 요약: 깎은 피해를 스킬마다 셈(${Object.entries(q.run.gave || {}).map(([k, v]) => k + ' ' + Math.round(v)).join(', ')})`); }
  ok(step({ ...structuredClone(q), runner: { ...q.runner, x: 15, y: 0 } }, { t: 'box' }, ctx).run.opened === false, '멀리서는 상자를 열 수 없음');
  const z = structuredClone(q); [z.runner.x, z.runner.y] = RUSH_ROOM.box; const o = step(z, { t: 'box' }, ctx), np = o.places.find((p) => p.tier === 1);
  ok(o.run.opened && o.credit > z.credit && o.places.length === s.places.length && !o.places.some((p) => p.id === p1.id) && np && step(o, { t: 'box' }, ctx).credit === o.credit, '상자를 열면 보상을 한 번 받고, 같은 등급의 문이 새로 켜짐'); ok(o.run.reward.relit === o.places.some((p) => p.b === p1.b), '같은 건물에 다시 켜졌는지 보상 창에 알림');
  const out = step(o, { t: 'leave' }, ctx); ok(out.mode === 'field' && Math.hypot(out.runner.x - p1.x, out.runner.y - p1.y) < 5 && !out.run, '나오면 들어간 문 앞'); { const w = structuredClone(o); w.runner.fx = -p1.nx; w.runner.fy = -p1.ny; const g = step(w, { t: 'leave' }, ctx).runner; ok(g.fx * p1.nx + g.fy * p1.ny > 0.99, '어디를 겨누다 나와도 문을 등지고 길을 봄'); }
  ok(wide(enter(out, 2)) === r0, '나가면 키운 스킬은 원래대로');
  // 쓰러짐: 상자만 없고 바로 다시
  let d = enter(begin('qa-rush'), 3); while (!d.run.dead) d = d.run.phase === 'pick' ? step(d, { t: 'grow', i: 0 }, ctx) : advance(d, still(1), ctx);
  const re = step(d, { t: 'restart' }, ctx); ok(d.places.find((p) => p.tier === 3).fails === 1 && re.run.time === 0 && re.run.seals === 0 && !Object.keys(re.run.grown).length && !re.run.dead && !re.cb.mobs.length && re.runner.hp === maxHp(re, ctx) && re.skills['휩쓸기'].xp >= d.skills['휩쓸기'].xp, '쓰러지면 바로 처음부터, 숙련은 그대로');
  ok(step(enter(begin('qa-rush'), 2), { t: 'leave' }, ctx).mode === 'field', '도중에도 그만둘 수 있음');
  // 몹 수와 몹마다 다른 움직임(RSH-02·07), 저절로 나가는 기본 공격(CBT-01)
  { const calm = (n) => Array.from({ length: n }, () => ({ x: 0, y: 0, ax: 9, ay: 0, cast: null })), auto = (n) => Array.from({ length: n }, () => ({ x: 0, y: 0, ax: 9, ay: 0, cast: null, auto: true }));
    let e = tank(enter(begin('qa-rush'), 1)), top = 0, early = 0; while (e.run.phase !== 'loot') { if (e.run.phase === 'pick') e = step(e, { t: 'grow', i: 0 }, ctx); e = advance(e, calm(5), ctx); top = Math.max(top, e.cb.mobs.length); if (e.run.time * ctx.dt < 10) early = Math.max(early, e.cb.mobs.length); }
    ok(top <= C['rsh.cap'][2] + 1 && early <= C['rsh.cap'][0], `아무것도 안 해도 몹은 ${C['rsh.cap'][2]}마리까지(처음 10초 ${early}, 가장 많을 때 ${top})`);
    const path = (type) => { const q = tank(enter(begin('qa-rush'), 1)); q.run.due = -1e6; const m = makeMob(q, ctx, type, 1, '연결됨', 12, 3, {}); Object.assign(m, { mode: 'chase', pack: 1, nth: 0, away: 0, hp: 1e6, max: 1e6 }); q.cb.mobs.push(m); let z = q, near = 99, off = 0, still = 0; for (let i = 0; i < 100; i++) { const a = z.cb.mobs[0], x = a.x, y = a.y; z = advance(z, calm(1), ctx); const b = z.cb.mobs[0]; near = Math.min(near, Math.hypot(b.x, b.y)); off = Math.max(off, Math.abs(b.y * 12 - b.x * 3) / 12.4); if (Math.hypot(b.x - x, b.y - y) < 0.02) still++; } return { near, off, still }; };
    const P = Object.fromEntries(['무리', '추격', '원거리', '돌진'].map((t) => [t, path(t)]));
    ok(P.원거리.near > 4 && P.추격.near < 2.5 && P.무리.near < 3.6 && P.추격.off > 1.5 && P.돌진.still >= 15, `몹마다 다가오는 법이 다름(가장 가까이: ${Object.entries(P).map(([k, v]) => k + ' ' + v.near.toFixed(1)).join(', ')})`);
    let g = tank(enter(begin('qa-rush'), 1)); g.run.due = -1e6; const m = makeMob(g, ctx, '추격', 1, '연결됨', -5, 0, {}); Object.assign(m, { mode: 'chase', pack: 1, nth: 0, away: 0, hp: 1e6, max: 1e6 }); g.cb.mobs.push(m);
    ok(advance(g, auto(2), ctx).cb.mobs[0].hp < 1e6 && advance(g, calm(2), ctx).cb.mobs[0].hp === 1e6, '누르지 않아도 기본 공격이 겨눈 쪽과 상관없이 가까운 적에게 나감'); }
  // 등급마다 다른 규칙(RSH-04)
  const el = (t) => { let e = to(tank(enter(begin('qa-rush'), t)), 25); return e.cb.mobs.some((m) => m.elite) || Object.keys(e.research).some((k) => k.includes('엘리트')); };
  ok(!el(2) && el(3), '3등급부터 엘리트가 섞임');
  const e5 = tank(enter(begin('qa-rush'), 5)); e5.runner.x = 19; const e4 = tank(enter(begin('qa-rush'), 4)); e4.runner.x = 19; const hurt = (e) => advance(e, still(11), ctx).fx.length !== undefined && 1e7 - advance({ ...e, cb: { ...e.cb, mobs: [] } }, still(11), ctx).runner.hp;
  ok(rushEdge(e5, ctx) === C['rsh.edge_m'][0] && rushEdge(e4, ctx) === 0 && hurt(e5) > 0 && hurt(e4) === 0, '5등급은 바닥 바깥쪽이 위험함');
  // 힘 단계(SKL-16): 작게 시작해 단계마다 새 동작이 붙고, 나가면 원래대로다
  { const at = (fam, picks, id, how, n) => { const e = tank(enter(begin('qa-rush'), 1, id ? [id] : [])); e.gear.arm.family = fam; e.run.due = -1e6; if (picks) e.run.grown = { 파동: { 세게: picks } }; if (n) e.run.grown = { [id]: { [how]: n } }; return e; };
    const hand = [0, 1, 2].map((v) => stageOf(at('날', v), ctx, '기본 공격')), many = at('날', 0); many.run.seals = 99; ok(hand.join() === '1,2,3' && stageOf(many, ctx, '기본 공격') === 1, `기본 공격은 카드를 고를 때만 오름(${hand.join('→')}단계), 봉인을 아무리 해도 도중에는 그대로`);
    { let e = tank(enter(begin('qa-rush'), 1, ['휩쓸기'])), set = new Set(); while (e.run.phase === 'fight') { set.add(stageOf(e, ctx, '기본 공격')); e = advance(e, [{ x: 0, y: 0, ax: 9, ay: 0, cast: null, auto: true }], ctx); } const i = e.run.cards.findIndex((c) => c.id !== '기본 공격'), id = e.run.cards[i].id; e = step(e, { t: 'grow', i }, ctx); const g = e.fx.find((f) => f.k === 'rushGrow'), o = advance(e, still(1), ctx); ok(set.size === 1 && g.hand === g.was + 1 && o.fx.some((f) => f.k === 'skill' && f.id === id), `30초 싸우는 동안 단계가 한 번도 안 바뀌고, 고르면 오르며 고른 스킬이 저절로 한 번 나감(${id})`); }
    const card = [0, 1, 2, 9].map((n) => stageOf(at('날', 0, '휩쓸기', '세게', n), ctx, '휩쓸기')); ok(card.join() === `1,2,3,${STAGES}`, `카드를 고를 때마다 스킬 힘 단계가 오르고 ${STAGES}에서 멈춤`);
    const put = (e, L) => { e.cb.mobs = L.map(([x, y]) => { const m = makeMob(e, ctx, '무리', 1, '연결됨', x, y, {}); return Object.assign(m, { mode: 'tired', timer: 1e5, hp: 1e6, max: 1e6 }); }); return e; };
    const run = (e, n, inp) => { const F = []; for (let i = 0; i < n; i++) { e = advance(e, [{ x: 0, y: 0, ax: 9, ay: 0, cast: i ? null : inp.cast, auto: inp.auto }], ctx); F.push(...e.fx); } return { e, F }; };
    const spot = { 날: [[2, 0], [3.4, 0]], 충격: [[2, 0], [2.4, 1.6]], 사출: [[2, 0], [2.6, 0.9], [2.6, -0.9]], 장치: [[2, 0], [2.5, 3]] };
    // 공격 한 번에 몇 마리가 맞는지: 1단계는 늘 한 마리, 마무리는 옆 몹까지
    for (const f of Object.keys(spot)) { const most = (v) => { let e = put(at(f, v), spot[f]), fin = 0, one = 0; for (let i = 0; i < 100; i++) { const was = e.cb.mobs.map((m) => m.hp); e = advance(e, [{ x: 0, y: 0, ax: 9, ay: 0, cast: null, auto: true }], ctx); const n = e.cb.mobs.filter((m, k) => m.hp < was[k]).length, F = e.fx.some((q) => q.k === 'fin' && q.fam === f); if (F) fin = Math.max(fin, n); else one = Math.max(one, n); } return [fin, one]; };
      const a = most(0), b = most(3); ok(a[0] === 0 && a[1] === 1 && b[0] > 1, `${f}: 1단계는 한 번에 ${a[1]}마리, 4단계 마무리는 ${b[0]}마리`); }
    ok(finEvery(ctx, 1) === 0 && finEvery(ctx, STAGES) < finEvery(ctx, 2), '단계가 높을수록 마무리가 자주 나감');
    const again = ['휩쓸기', '파동', '반격막'].map((id) => [0, C['skl.echo_at'][0] - 1, STAGES - 1].map((n) => run(put(at('날', 0, id, '세게', n), [[2, 0]]), 40, { cast: id }).F.filter((q) => q.k === 'echo').length > 0 ? 1 : 0).join('')); ok(again.every((v) => v === '011') && echoes(ctx, STAGES) === C['skl.echo_at'].length, `단계가 오르면 스킬이 저절로 이어짐(${again.join(' ')})`);
    const field = [0, STAGES - 1].map((n) => run(put(at('날', 0, '잔상', '세게', n), [[1, 0]]), 220, { cast: '잔상' }).F.some((q) => q.k === 'echo')); ok(!field[0] && field[1], '장판은 단계가 오르면 사라질 때 터짐'); }
  // 예고와 피할 틈(RSH-10): 예고 없이 아픈 일이 없고, 보고 비키면 맞지 않는다
  { const one = (type, x, y) => { const e = tank(enter(begin('qa-rush'), 1, [])); e.run.due = -1e6; const m = makeMob(e, ctx, type, 1, '드러난 회로', x, y, {}); e.cb.mobs = [Object.assign(m, { mode: 'chase', pack: 1, nth: 0, away: 0, hp: 1e6, max: 1e6 })]; return e; };
    const play = (type, x, y, move) => { let e = one(type, x, y), from = null, hit = null, n = 0; for (let i = 0; i < 300 && hit === null; i++) { const m = e.cb.mobs[0], on = m.mode === 'windup' || m.mode === 'aim'; if (on && from === null) from = i; if (!on && m.mode !== 'dash' && !e.cb.shots.length) from = null; const go = move && from !== null && i - from > 5, d = Math.hypot(m.x - e.runner.x, m.y - e.runner.y) || 1; e = advance(e, [{ x: go ? -(m.y - e.runner.y) / d : 0, y: go ? (m.x - e.runner.x) / d : 0, ax: 9, ay: 0, cast: null }], ctx); if (e.fx.some((f) => f.k === 'hurt')) { hit = from === null ? 0 : (i - from) * ctx.dt; n++; } } return hit; };
    for (const [t, x] of [['무리', 5], ['추격', 7], ['원거리', 8], ['돌진', 8]]) { const a = play(t, x, 1), b = play(t, x, 1, true); ok(a >= 0.55 && b === null, `${t}: 가만있으면 예고가 보이고 ${a?.toFixed(2)}초 뒤에 맞고, 0.3초 뒤에 옆으로 걸으면 15초 동안 한 번도 안 맞음`); }
    // 몹마다 공격 셋(RSH-11): 가만있으면 맞고, 예고가 뜬 0.3초 뒤부터 걷기만 하면 하나도 맞지 않는다
    { const foes = { 무리: [8, 5], 추격: [6, 1], 원거리: [8, 1], 돌진: [8, 1], 엘리트: [5, 1] }, again = {};
      for (const [type, [x, n]] of Object.entries(foes)) for (const [k, act] of MOVES[type].entries()) {
        const go = (eyes) => { let e = tank(enter(begin('qa-rush'), 1, [])), hurt = 0, used = 0, first = null; e.run.due = -1e6; e.run.time = 850; e.pen = { n: 0, on: [], walk: -1e9 }; const at = act === '튕겨 달리기' ? [13, 0] : [0, 0]; e.runner.x = at[0]; e.runner.y = at[1];
          e.cb.mobs = Array.from({ length: n }, (_, i) => Object.assign(makeMob(e, ctx, type === '엘리트' ? '추격' : type, 1, '드러난 회로', at[0] - x, at[1] + (i - (n - 1) / 2) * 1.1, { elite: type === '엘리트' }), { mode: 'chase', pack: 0, nth: i, away: 0, hp: 1e6, max: 1e6 }));
          for (let i = 0; i < 400; i++) { for (const m of e.cb.mobs) if (type !== '무리' && m.mode === 'chase') m.did = k - m.nth + 3; if (type === '무리') e.cb.mobs.forEach((m) => { if (m.mode === 'chase') m.pack = ((k - Math.floor(Math.floor((e.run.time * ctx.dt + m.pack * 0.37) / 0.85) / 3)) % 3 + 3) % 3; }); if (e.run.time >= 980) e.run.time = 850;
            const R = e.runner, far = Math.hypot(R.x - at[0], R.y - at[1]), quiet = !e.cb.tele.length && e.cb.shots.every((q) => (R.x - q.x) * q.vx + (R.y - q.y) * q.vy < 0) && e.cb.mobs.every((m) => m.mode === 'chase' || m.mode === 'tired'), w = eyes ? dodge(e, ctx) || (quiet && far > 1 ? [(at[0] - R.x) / far, (at[1] - R.y) / far] : null) : null;   // 잠잠하면(지나간 탄은 셈하지 않음) 가운데로 돌아온다: 구석에 몰려 맞는 것은 자리를 못 잡은 탓이라 따로 본다
            e = advance(e, [{ x: w ? w[0] : 0, y: w ? w[1] : 0, ax: 9, ay: 0, cast: null }], ctx); if (e.cb.mobs.some((m) => m.act === act && m.mode !== 'chase')) used++; const h = e.fx.filter((f) => f.k === 'hurt'); hurt += h.length; if (h.length && first === null) first = h[0].act || h[0].src; } return { used, hurt, first }; };
        const a = go(false), b = go(true); again[act] = b.hurt; ok(a.used + b.used > 0 && a.hurt > 0 && b.hurt === 0, `${type} 「${act}」: 가만있으면 20초에 ${a.hurt}번 맞고, 예고를 보고 걸으면 ${b.hurt}번(${a.used}·${b.used}${b.first ? ', ' + b.first : ''})`); }
      const early = enter(begin('qa-rush'), 1), top = enter(begin('qa-rush'), 1); top.run.tier = 3; ok(movesOpen(early, ctx) === 1 && movesOpen(top, ctx) === 3, '1등급은 한 가지로 시작해 시간이 지나며 셋까지 섞이고, 3등급부터는 처음부터 셋'); }
    let e = tank(enter(begin('qa-rush'), 2)), top = [0, 0, 0]; while (e.run.phase !== 'loot') { if (e.run.phase === 'pick') { e = step(e, { t: 'grow', i: 0 }, ctx); continue; } e = advance(e, still(1), ctx); const k = Math.min(2, Math.floor(e.run.time * ctx.dt / C['rsh.pick_s'])); top[k] = Math.max(top[k], e.cb.mobs.filter((m) => !m.elite && !m.weak && ['windup', 'aim', 'dash'].includes(m.mode)).reduce((L, m) => L.add(m.type === '무리' && m.act !== '물기' ? '떼' + m.pack : m.id), new Set()).size); }
    ok(top.every((v, k) => v > 0 && v <= C['rsh.at_once'][k]), `한꺼번에 덤비는 졸개는(떼는 하나로 셈) ${C['rsh.at_once'].join('·')}마리까지(가장 많을 때 ${top.join('·')})`);
    const z = enter(begin('qa-rush'), 1), h = z.runner.hp; hurtRunner(z, ctx, 5, null, '무리'); hurtRunner(z, ctx, 5, null, '추격'); const f = z.fx.filter((q) => q.k === 'hurt'); ok(Math.abs(h - z.runner.hp - 5) < 1e-6 && f.length === 1 && f[0].src === '무리', '한 대 맞으면 잠깐은 더 맞지 않고, 무엇에 맞았는지가 함께 나감');
    let v = enter(begin('qa-rush'), 1); v.run.due = -1e6; v.runner.hp = 2; v.runner.st.inf = 60; v.runner.st.infDps = 5; const L = []; for (let i = 0; i < 60; i++) { v = advance(v, still(1), ctx); L.push(...v.fx); } ok(v.runner.hp >= 1 && !v.run.dead && L.some((q) => q.k === 'infect'), '감염만으로는 쓰러지지 않고, 닳는 것이 1초마다 보임');
    let c = one('무리', 1.6, 0); while (!c.cb.tele.length) c = advance(c, still(1), ctx); c = structuredClone(c); c.cb.mobs = []; c = advance(c, still(1), ctx); ok(!c.cb.tele.length, '덤비려던 몹을 먼저 봉인하면 예고도 사라짐');
    let w = tank(enter(begin('qa-rush'), 1, [])), at1 = null; while (at1 === null && w.run.phase === 'fight') { w = advance(w, [{ x: 0, y: 0, ax: 9, ay: 0, cast: null, auto: true }], ctx); if (w.fx.some((q) => q.k === 'newSkill')) at1 = w.run.time * ctx.dt; } ok(at1 !== null && at1 < 25, `스킬이 없으면 첫 판 ${at1?.toFixed(0)}초에 첫 스킬이 생김`); }
  // 가두기와 이어지는 스킬 나무(SKL-17)
  { const at = (on, L, elite) => { const e = tank(enter(begin('qa-rush'), 1, [])); e.run.due = -1e6; e.pen = { n: 0, on: ['가두기', ...on], walk: 0 }; e.runner.x = 4; e.runner.y = 0; e.runner.cds = { '기본 공격': 1e6 }; e.cb.mobs = L.map(([x, y], i) => Object.assign(makeMob(e, ctx, elite && !i ? '추격' : '무리', 1, '연결됨', x, y, { elite: !!elite && !i }), { mode: 'chase', cd: 1e6, pack: 1, nth: i, away: 0, spd: 0, hp: 100, max: 100 })); return e; };
    const ring = (e, n, r = 4) => { const F = []; for (let i = 0; i < n; i++) { if (e.run.phase === 'pick') break; const d = Math.hypot(e.runner.x, e.runner.y) || 1, k = Math.max(-1, Math.min(1, r - d)), x = e.runner.x / d * k - e.runner.y / d, y = e.runner.y / d * k + e.runner.x / d; e = structuredClone(e); e.runner.cds = { '기본 공격': 1e6 }; e = advance(e, [{ x, y, ax: 0, ay: 0, cast: null }], ctx); F.push(...e.fx.map((f) => ({ ...f, t: i }))); if (F.some((f) => f.k === 'pen') && r) r = 4; } return { e, F, pen: F.find((f) => f.k === 'pen'), boom: F.find((f) => f.k === 'penBurst') }; };
    const three = [[0, 0], [0.9, 0.4], [-0.8, 0.5]], five = [...three, [0.3, -1], [-0.5, -0.9]];
    let w = tank(enter(begin('qa-rush'), 1, [])); w.run.due = -1e6; const F = []; for (let i = 0; i < 260; i++) { w = advance(w, [{ x: i % 80 < 40 ? 1 : -1, y: 0, ax: 0, ay: 0, cast: null }], ctx); F.push(...w.fx); } ok(F.filter((f) => f.k === 'penLearn').length === 1 && w.pen.on.join() === '가두기', `폭주에서 ${C['skl.pen_learn']} m 걸으면 가두기를 익힘`);
    const a = ring(at([], three), 130), held = a.e; ok(a.pen?.n === 3 && !a.boom && a.e.pen.n === 3, `몹 둘레를 한 바퀴 돌면 ${a.pen?.n}마리가 갇힘(${(a.pen?.t * ctx.dt).toFixed(1)}초), 터뜨리기를 익히기 전에는 터지지 않음`);
    ok(!ring(at([], []), 130).pen && !ring(at([], [[9, 0]]), 130).pen, '안에 몹이 없으면 이어지지 않음'); ok(!ring(at([], three), 130, 0.6).pen, '제자리에서 맴돌면 이어지지 않음');
    { let e = ring(at([], three), a.pen.t + 1).e; ok(e.cb.mobs.every((m) => m.mode === 'caught') && e.run.rest > 0 && !e.run.line.length, '갇힌 몹은 멎고, 줄은 잠깐 쉼'); for (let i = 0; i < C['skl.pen_hold'] / ctx.dt + 2; i++) e = advance(e, [{ x: 0, y: 0, ax: 0, ay: 0, cast: null }], ctx); ok(e.cb.mobs.length === 3 && e.cb.mobs.every((m) => m.mode !== 'caught'), `${C['skl.pen_hold']}초 뒤에 풀림`); }
    { const e = at([], three); e.cb.mobs[0].mode = 'windup'; e.cb.mobs[0].timer = 1e4; e.cb.tele = [{ kind: 'circle', x: 0, y: 0, r: 1.3, t: 1e4, T: 1e4, dmg: 5, src: e.cb.mobs[0].id }]; const q = ring(e, a.pen.t + 1).e; ok(!q.cb.tele.length, '덤비려던 몹을 가두면 예고가 사라짐'); }
    const b1 = ring(at(['터뜨리기'], [[0, 0]]), 130), b5 = ring(at(['터뜨리기'], five), 130), left = (r) => { const m = r.e.cb.mobs[0]; return m ? m.hp : 0; }; ok(b1.boom && b5.boom && left(b1) > left(b5) && Math.abs(100 - left(b1) - 100 * C['skl.pen_burst']['처음']) < 1, `터뜨리기: 하나 가두면 ${Math.round(100 - left(b1))}%, 다섯이면 ${Math.round(100 - left(b5))}% 깎임`);
    const all = ring(at(['터뜨리기', '모으기', '한 몸', '연쇄 터짐', '통째 봉인'], five), 130), few = ring(at(['터뜨리기', '통째 봉인'], three), 130), hard = ring(at(['터뜨리기', '통째 봉인'], five, true), 130); ok(all.boom.sealed === 5 && !few.boom.all && hard.boom.sealed === 4 && hard.e.cb.mobs.some((m) => m.elite && m.hp > 50), `통째 봉인: ${C['skl.pen_all']}마리부터 졸개가 모두 봉인, 엘리트는 남음`);
    const near = [...three, [6.5, 0]], pull = ring(at(['모으기'], near), 130), no = ring(at([], near), 130), spread = (e) => Math.max(...e.cb.mobs.slice(0, 3).map((m) => Math.hypot(m.x - pull.pen.x, m.y - pull.pen.y))); ok(pull.pen.n === 4 && no.pen.n < 5 && spread(pull.e) < 2, `모으기: 둘레의 몹까지 ${pull.pen.n}마리가 한 덩어리로`);
    { const e = ring(at(['모으기', '한 몸'], three), pull.pen.t + 14).e, h = e.cb.mobs.map((m) => m.hp); const q = structuredClone(e); q.runner.cds = {}; const o = advance(q, [{ x: 0, y: 0, ax: 0, ay: 0, cast: '기본 공격' }], ctx); ok(o.cb.mobs.filter((m, i) => m.hp < h[i] - 0.01).length === 3, '한 몸: 하나를 때리면 셋이 다 깎임'); }
    const burn = ring(at(['긴 줄', '불타는 울타리'], [...three, [0, 4.1]]), 170); ok(burn.e.cb.mobs.some((m) => m.hp < 100) && ring(at(['긴 줄'], [...three, [0, 4.1]]), 170).e.cb.mobs.every((m) => m.hp === 100), '불타는 울타리: 줄에 닿은 몹만 깎임');
    { const L = [...three, [-5.4, 0], [-7.2, 0]], far = (on) => ring(at(on, L), 130).e.cb.mobs.find((m) => m.x < -6.5)?.hp, set = (on) => { const e = at(on, L); e.cb.mobs.slice(0, 4).forEach((m) => (m.hp = 20)); return ring(e, 130).e.cb.mobs.find((m) => m.x < -6.5)?.hp; }; ok(set(['터뜨리기']) === 100 && set(['터뜨리기', '연쇄 터짐']) < 100 && far(['터뜨리기']) === 100, '연쇄 터짐: 안에서 봉인된 몹 둘레의 밖에 있던 몹까지 휘말림'); }
    // 고르기: 가둔 수가 기준을 넘으면 시간이 멈추고, 앞의 것을 익힌 스킬만 나온다
    { const e = at([], five); let q = ring(e, 200).e; ok(q.run.phase === 'pick' && q.run.cards.map((c) => c.node).join() === '모으기,터뜨리기,긴 줄', `${C['skl.pen_need'][0]}마리를 가두면 이어지는 스킬 셋 가운데 하나를 고름`); q = step(q, { t: 'grow', i: 1 }, ctx); ok(q.run.phase === 'fight' && q.pen.on.join() === '가두기,터뜨리기' && penPoints(q, ctx) === 0, '고르면 익히고 싸움이 이어짐'); q.pen.n = C['skl.pen_need'][1]; const r = advance(q, [{ x: 0, y: 0, ax: 9, ay: 0, cast: null }], ctx); ok(r.run.phase === 'pick' && r.run.cards.map((c) => c.node).join() === '모으기,긴 줄,연쇄 터짐', '익힌 것에서 이어지는 스킬이 새로 열림'); q = step(q, { t: 'leave' }, ctx); ok(q.pen.on.length === 2, '나가도 익힌 것은 남음');
      const full = at(PEN_TREE.map((x) => x.id).slice(1), three); full.pen.n = 999; ok(advance(full, still(1), ctx).run.phase === 'fight' && penPoints(full, ctx) === 0 && C['skl.pen_need'].length === PEN_TREE.length - 1, '모두 익히면 더 고르지 않음'); }
    { const e = ring(at(['터뜨리기'], five), 40).e; ok(e.run.line.length > 5 && !step({ ...structuredClone(e), run: { ...e.run, dead: true } }, { t: 'restart' }, ctx).run.line.length, '다시 시작하면 깔린 줄이 지워짐'); } }
  // 상성(CBT-12): 성질마다 잘 듣는 속성 ×1.5, 덜 듣는 속성 ×0.6. 칩이 없으면 그대로. 지친 몹은 빈틈
  { const at = (attr, trait, mode) => { const e = tank(enter(begin('qa-rush'), 1, [])); if (attr) { e.chips.push({ id: 'cx', attr }); e.gear.arm.chips = ['cx']; } const m = makeMob(e, ctx, '엘리트', 1, trait, 2, 0, { elite: true }); m.mode = mode || 'windup'; m.timer = 99; e.cb.mobs = [m]; e.run.due = 0; const o = advance(e, [{ x: 0, y: 0 }], ctx); return o.fx.find((f) => f.k === 'hit'); };
    const T = Object.keys(TRAIT_ATTR), base = at(null, T[0]).v, near = (f, k) => Math.abs(f.v / base - k) < 0.12;
    ok(base > 0 && T.every((t) => { const g = at(TRAIT_ATTR[t], t), b = at(TRAIT_RESIST[t], t); return near(g, C['cbt.weak_mult']) && g.eff === 1 && near(b, C['cbt.resist_mult']) && b.eff === -1; }), `상성: 잘 듣는 속성 ×${C['cbt.weak_mult']}, 덜 듣는 속성 ×${C['cbt.resist_mult']}`);
    ok(new Set(Object.values(TRAIT_ATTR)).size === 4 && new Set(Object.values(TRAIT_RESIST)).size === 4 && T.every((t) => TRAIT_ATTR[t] !== TRAIT_RESIST[t]), '어느 속성이나 잘 듣는 몹 하나, 덜 듣는 몹 하나');
    const o = at(null, T[0], 'tired'); ok(near(o, C['cbt.open_mult']) && o.react === '빈틈!', `지친 몹은 빈틈: 피해 ×${C['cbt.open_mult']}`);
    // 한 번에 깎을 수 있는 몫(CBT-13): 아무리 세도 작은 무리와 빈틈·가둔 몹 말고는 한 방에 사라지지 않는다
    { const one = (type, mode, attr, elite) => { const e = tank(enter(begin('qa-rush'), 1, [])); if (attr) { e.chips.push({ id: 'cx', attr }); e.gear.arm.chips = ['cx']; } const m = makeMob(e, ctx, type, 1, T[0], 2, 0, { elite }); m.hp = m.max = 1; m.mode = mode; m.timer = 99; e.cb.mobs = [m]; e.run.due = 0; const q = advance(e, [{ x: 0, y: 0 }], ctx).cb.mobs.find((x) => x.id === m.id && !x.weak && !x.sealed); return q ? +(1 - q.hp).toFixed(2) : 1; }, H = C['cbt.hit_max'], L = [one('추격', 'windup'), one('추격', 'windup', TRAIT_ATTR[T[0]]), one('엘리트', 'windup', null, true), one('추격', 'tired'), one('무리', 'windup')];
      ok(L.join() === [H['졸개'], H['잘 듣는 속성'], H['엘리트'], 1, 1].join(), `한 번에 깎는 몫: 졸개 ${L[0]}, 잘 듣는 속성 ${L[1]}, 엘리트 ${L[2]}, 지친 몹 ${L[3]}, 작은 무리 ${L[4]}`); }
    // 감전: 기본 공격으로 계속 쳐도 몹이 내내 얼어 있지 않고, 전기가 덜 듣는 몸은 걸리지 않는다(CBT-08)
    const ice = (trait) => { let e = tank(enter(begin('qa-rush'), 1, [])), n = 0; e.chips.push({ id: 'cx', attr: '전기' }); e.gear.arm.chips = ['cx']; const m = makeMob(e, ctx, '엘리트', 1, trait, 3, 0, { elite: true }); m.hp = m.max = 1e7; e.cb.mobs = [m]; for (let k = 0; k < 200; k++) { e = advance(e, [{ x: 0, y: 0 }], ctx); if (e.cb.mobs.find((x) => x.id === m.id)?.st.shock > 0) n++; } return n / 200; };
    { const a = ice('쇠 몸'), b = ice('드러난 회로'); ok(a > 0.1 && a < 0.4 && b === 0, `전기로 계속 쳐도 얼어 있는 때는 ${Math.round(a * 100)}%, 덜 듣는 몸은 ${Math.round(b * 100)}%`); }
    // 막기: 피부·골격 칩과 같은 속성이면 덜 아프다
    const hit = (guard) => { const e = tank(enter(begin('qa-rush'), 1, [])); if (guard) { e.chips.push({ id: 'cs', attr: guard }); e.gear.skin.chips = ['cs']; } const h = e.runner.hp; hurtRunner(e, ctx, 10, '전기', '무리'); return h - e.runner.hp; }; ok(Math.abs(hit('전기') / hit(null) - C['ger.chip_block']) < 1e-6 && hit('물') === hit(null), `피부·골격 칩이 같은 속성이면 받는 피해 ×${C['ger.chip_block']}`);
    // 문 이름표: 성질을 아는 몹에게만 칩의 상성을 셈한다
    const e = begin('qa-rush'), p = e.places.find((q) => q.trait); e.chips.push({ id: 'cx', attr: TRAIT_ATTR[p.trait] }); e.gear.arm.chips = ['cx']; const r0 = fitRatio(e, ctx, p.tier, p); e.traitSeen.push(p.trait + ' 무리'); ok(chipFit(e, p) === 1 && Math.abs(fitRatio(e, ctx, p.tier, p) / r0 - C['rsh.fit_attr'][1]) < 1e-9, '문 이름표: 성질을 알면 칩의 상성까지 셈함');
    // 멈춤은 이어서 걸리지 않는다: 물 칩으로 계속 때려도 움직일 틈이 있다
    { let e = tank(enter(begin('qa-rush'), 1, [])); e.chips.push({ id: 'cx', attr: '물' }); e.gear.arm.chips = ['cx']; const m = makeMob(e, ctx, '추격', 1, '드러난 회로', 4, 0); m.hp = m.max = 1e6; e.cb.mobs = [m]; e.run.due = -99; let on = 0; for (let i = 0; i < 200; i++) { e = advance(e, [{ x: 0, y: 0 }], ctx); if (e.cb.mobs.find((q) => q.id === m.id)?.st.stun > 0) on++; } ok(on > 10 && on < 100, `멈춤이 끝없이 이어지지 않음(10초 중 ${(on * ctx.dt).toFixed(1)}초)`); }
    // 행동 보상은 뒤로 갈수록 조금씩만: 끝없이 곱해져 한 방에 끝나지 않게
    const g = (n) => { const e = begin('qa-rush'); e.grow = { 때리기: n * C['skl.grow_unit']['때리기'] }; return growBonus(e, ctx, '때리기') / C['skl.grow_bonus']['때리기']; }; ok(Math.abs(g(10) - 10) < 1e-9 && g(20) > g(10) && g(1000) > g(200) && g(1e6) < C['skl.grow_soft'][0] + C['skl.grow_soft'][1], `행동 보상: 10단계 ${g(10)}, 100단계 ${g(100).toFixed(0)}, 1000단계 ${g(1000).toFixed(0)}`); }
  // 처음 하는 사람: 스킬이 없으면 기본 공격의 세 가지 키우기
  let n = to(tank(enter(begin('qa-rush'), 1, [])), 29); n = structuredClone(n); n.skills = {}; n.equipped = []; n.acts = {}; n = to(n, 31); ok(n.run.cards.length === 3 && n.run.cards.every((c) => c.id === '기본 공격') && new Set(n.run.cards.map((c) => c.how)).size === 3, '스킬이 없으면 기본 공격을 크게·빠르게·세게');
  ok((q.acts['처치:사출'] || 0) <= q.run.seals * C['rsh.count'] + 1e-6, `많이 봉인해도 행동 수치는 적게 쌓임(봉인 ${q.run.seals} → ${Math.round(q.acts['처치:사출'] || 0)})`);
  ok(fitOf(begin('qa-rush'), ctx, 1) === '알맞음' && fitOf(begin('qa-rush'), ctx, 5) === '벅참', '처음 러너에게 1등급은 알맞음, 5등급은 벅참');
}
// 외곽 입구(RFT-01, 04)와 찾은 입구로 바로 이동(FLD-05)
{
  let s = begin('qa-gate'); const C = ctx.C;
  ok(s.rifts.length === C['rft.per_zone'] && s.rifts.every((r) => Math.max(Math.abs(r.x), Math.abs(r.y)) >= C['rft.outer_m']), `입구 ${s.rifts.length}곳이 모두 외곽 띠에 있음`);
  ok(s.rifts.every((r, i) => s.rifts.every((q, j) => i === j || Math.hypot(r.x - q.x, r.y - q.y) >= C['rft.min_gap'])), `입구끼리 ${C['rft.min_gap']} m 넘게 떨어짐`);
  const r = s.rifts[1]; let no = step(s, { t: 'travel', rift: r.id }, ctx);
  ok(no.runner.x === s.runner.x && no.fx.some((f) => f.k === 'deny'), '찾지 못한 입구로는 바로 갈 수 없음');
  const home = [s.runner.x, s.runner.y]; s.runner.x = r.x + C['fld.find_m'] - 2; s.runner.y = r.y; s = structuredClone(advance(s, still(1), ctx));
  ok(s.rifts[1].found && s.fx.some((f) => f.k === 'found'), '가까이 가면 찾은 입구가 됨');
  [s.runner.x, s.runner.y] = home; s = step(s, { t: 'travel', rift: r.id }, ctx);
  ok(Math.hypot(s.runner.x - r.x, s.runner.y - r.y) <= C['rft.enter_r'] * 2, '찾은 입구로 바로 이동');
  s = step(s, { t: 'enter', rift: r.id, tier: 1 }, ctx); ok(s.mode === 'rift', '도착한 자리에서 바로 들어갈 수 있음');
  ok(step(s, { t: 'travel', rift: s.rifts[2].id }, ctx).runner.x === s.runner.x, '균열 안에서는 바로 이동이 안 됨');
}
// 길가 자원(FLD-04): 개수·간격·걸어서 닿는 바닥, 눌러 줍기, 균열을 정리하면 다시 참
{
  let s = begin('qa-road'); const C = ctx.C, road = (z) => z.ground.filter((d) => d.road);
  ok(road(s).length === C['fld.road_n'] && road(s).every((d) => d.kind === 'mat' && d.attr && ctx.city.at(d.x, d.y) === 0), `길가 자원 ${road(s).length}개가 바닥에 있음`);
  const to = distMap(ctx.city, s.runner.x, s.runner.y); ok(road(s).every((d) => to.at(d.x, d.y) > 0), '길가 자원은 모두 걸어서 닿음');
  const d = road(s)[0]; s.runner.x = d.x; s.runner.y = d.y; s = structuredClone(advance(s, still(5), ctx));
  ok(road(s).length === C['fld.road_n'], '위에 서 있어도 자동으로 줍지 않음');
  s = step(s, { t: 'pick', id: d.id }, ctx); ok(road(s).length === C['fld.road_n'] - 1 && s.materials[d.attr] === C['fld.road_mat'], `눌러 주우면 ${d.attr} 재료 +${C['fld.road_mat']}`);
  s = advance(s, still(200), ctx); ok(road(s).length === C['fld.road_n'] - 1, '시간이 지나도 다시 차지 않음(DG-09)');
  s = finish(enterRift(s)); ok(s.run.phase === 'done' && road(s).length === C['fld.road_n'], '균열을 정리하면 길가 자원이 다시 참');
  ok(s.rifts.length === C['rft.per_zone'] && s.zones.z0.purify === C['cty.purify_per_rift'], '정리한 입구 대신 새 입구가 생기고 정화도가 오름');
}
// 엘리트를 봉인하고 보스 자리로 가면 보스가 깨어난다 → 보스를 봉인하면 판 끝(RFT-05)
function finish(s) {
  const p = planRift(ctx, s.run.x, s.run.y); s = structuredClone(s);
  for (const m of s.run.groups.find((g) => g.elite).mobs) { m.weak = m.sealed = true; }
  s = structuredClone(advance(s, still(1), ctx)); s.runner.x = p.front[0]; s.runner.y = p.front[1];
  s = structuredClone(advance(s, still(2), ctx)); for (const m of s.cb.mobs) { m.weak = m.sealed = true; }
  return advance(s, still(2), ctx);
}
{
  const s0 = enterRift(begin('qa-rift')), C = ctx.C, p = planRift(ctx, s0.run.x, s0.run.y);
  ok(s0.run.groups.filter((g) => !g.elite).length === C['rft.groups'] && s0.run.groups.some((g) => g.elite), `무리 ${C['rft.groups']}개와 엘리트가 미리 서 있음`);
  ok(mobsOf(s0).every((m) => !p.land.solid(m.x, m.y)), '벽 속에 선 몹이 없음');
  ok(p.homes.every((h) => p.from.at(...h) > 0) && p.land.open(...p.boss, C['rft.boss_open']), `모든 무리에 걸어서 닿고 보스 둘레 ${C['rft.boss_open']} m 가 트임(길 ${Math.round(p.length)} m)`);
  let s = structuredClone(s0); s.runner.x = p.front[0]; s.runner.y = p.front[1]; s.runner.hp = 1e9; s = advance(s, still(3), ctx);
  ok(s.run.phase === 'go' && !s.cb.mobs.some((m) => m.boss), '엘리트를 봉인하기 전에는 보스가 깨어나지 않음');
  const done = finish(s0); ok(done.run.phase === 'done' && done.run.groups.filter((g) => !g.cleared).length === C['rft.groups'], '무리를 다 잡지 않아도 보스까지 갈 수 있음');
  // 과열 용광로(공장 균열)만 두 번 변신한다: 절반 = 제자리에 선 공장, 1/4 = 다시 움직이고 돌진을 더함(CBT-05)
  { const boss = (type) => { let b = structuredClone(s0); b.run.type = type; b.runner.hp = 1e9; for (const m of b.run.groups.find((g) => g.elite).mobs) m.weak = m.sealed = true; b = structuredClone(advance(b, still(1), ctx)); b.runner.x = p.front[0]; b.runner.y = p.front[1]; b = structuredClone(advance(b, still(1), ctx)); b.runner.cds = { '기본 공격': 99999 }; b.equipped = []; return b; }, it = (b) => b.cb.mobs.find((m) => m.boss);
    const drop = (b, k, sec) => { b = structuredClone(b); const m = it(b); m.hp = m.max * k; m.mode = 'chase'; m.busy = 0; m.pending = null; m.st.inf = m.st.heat = 0; const at = [m.x, m.y]; b = structuredClone(advance(b, still(sec), ctx)); return [b, Math.hypot(it(b).x - at[0], it(b).y - at[1])]; };
    let [f, d2] = drop(boss('기계 구역'), 0.5, 2); ok(it(f).phase === 2 && d2 < 0.5 && !it(f).pats.includes('돌진') && it(f).pats.length > 0, `용광로는 절반에서 공장이 되어 제자리에 섬(움직임 ${d2.toFixed(1)} m)`);
    [f] = drop(f, 0.25, 2); ok(it(f).phase === 3 && it(f).pats.includes('돌진'), '용광로는 1/4 에서 두 번째로 변신해 돌진을 더함');
    let [g] = drop(boss('네온 시장'), 0.5, 1); [g] = drop(g, 0.2, 1); ok(it(g).phase === 2, '다른 보스는 한 번만 바뀜'); }
  // 알아채기·포기: 벽이 없고 가까우면 쫓아오고, 자리에서 멀리 끌려 나오면 돌아가 체력을 되찾는다
  s = structuredClone(s0); s.runner.hp = 1e9; const x = s.run.x, y = s.run.y; s.runner.x = x + 8; s = structuredClone(advance(s, still(1), ctx));
  ok(s.run.groups[0].chasing && s.fx.some((f) => f.k === 'aggro'), '가까이 가면 무리가 알아챔');
  const g = s.run.groups[0]; g.home = [x + 500, y]; g.mobs.forEach((m) => { m.hp = 1; m.st.inf = 0; }); s.equipped = []; s.runner.cds = { '기본 공격': 9999 }; s = advance(s, still(1), ctx);
  ok(s.run.groups[0].returning && s.run.groups[0].mobs.every((m) => m.hp === m.max) && s.acts['따돌림'] === 1, '자리에서 멀어지면 포기하고 체력을 되찾음, 따돌림에 셈');
  // 쓰러지면 입구에서, 정리한 무리는 그대로(RFT-08)
  s = structuredClone(s0); s.run.groups[1].cleared = true; s.run.groups[1].mobs.forEach((m) => { m.sealed = m.weak = true; }); s.run.groups[2].mobs[0].hp = 1; s.runner.x += 5; s.run.dead = true; s.runner.hp = 0;
  s = step(s, { t: 'restart' }, ctx);
  ok(!s.run.dead && s.runner.x === s.run.x && s.runner.hp === maxHp(s, ctx) && s.run.groups[1].cleared && !s.run.groups[0].cleared && s.run.groups[2].mobs[0].hp === s.run.groups[2].mobs[0].max, '입구에서 다시: 체력 가득, 정리한 무리는 다시 안 나오고 남은 무리는 회복');
  // 입구에서 나가기(RFT-05)
  s = structuredClone(s0); s.runner.x += 15; ok(step(s, { t: 'leave' }, ctx).mode === 'rift', '입구에서 멀면 나갈 수 없음');
  s.runner.x -= 15; s.ground.push({ id: 'gL', kind: 'credit', v: 7, x: s.runner.x, y: s.runner.y, where: 'rift' }, { id: 'gM', kind: 'credit', v: 9, x: s.runner.x + 1, y: s.runner.y, where: 'rift' });
  s = step(step(s, { t: 'pick', id: 'gL' }, ctx), { t: 'leave' }, ctx);
  ok(s.mode === 'field' && s.credit === 7 && !s.ground.some((d) => d.where === 'rift') && s.rifts.some((r) => r.x === s0.run.x) && s.zones.z0.purify === 0, '입구로 돌아오면 나갈 수 있고 주운 것만 남음(정화도·상자 없음, 입구 그대로)');
}
// 예전 저장(v1): 도시 몹과 하던 균열만 지우고 나머지는 그대로
{
  const s = begin('qa-old'); s.v = 1; s.fieldMobs = [{ id: 'g0', mobs: [] }]; s.zones.z0.purify = 32; s.zones.z0.fieldPurify = 2; s.credit = 55; s.skills['파동'] = { level: 2, xp: 1, xpBy: {}, embodied: false, branch: null }; delete s.roadSeq;
  s.rifts = [{ id: 'r0', zone: 'z0', x: 10.5, y: 10.5, type: '생활망', attr: '물', trait: null, tiers: [1, 2], cleared: false }]; s.mode = 'rift'; s.run = { rift: 'r0', wave: 1, phase: 'wave' }; s.runner.fieldX = 3.5; s.runner.fieldY = 4.5; s.ground = [{ id: 'g1', kind: 'mat', attr: '물', v: 1, x: 1, y: 1 }];
  const u = upgradeSave(s, ctx);
  ok(u.v === 3 && u.places.length === ctx.C['cty.tiers'] * ctx.C['rsh.doors'] && !u.fieldMobs && u.mode === 'field' && !u.run && u.runner.x === 3.5 && u.credit === 55 && u.skills['파동'].level === 2 && u.zones.z0.purify === 32, '예전 저장: 몹·하던 균열만 지우고 재화·스킬·정화도는 그대로');
  ok(u.rifts.length === ctx.C['rft.per_zone'] && u.ground.some((d) => d.id === 'g1') && u.ground.filter((d) => d.road).length === ctx.C['fld.road_n'] && upgradeSave(u, ctx) === u, '예전 저장: 외곽 입구·길가 자원을 새로 놓고, 한 번만 바꿈');
  { const few = structuredClone(u); few.places = few.places.filter((p, i, l) => l.findIndex((q) => q.tier === p.tier) === i); const w = upgradeSave(few, ctx); ok(few.places.length === 5 && w.places.length === u.places.length && w.credit === 55 && few.places.every((p) => w.places.some((q) => q.id === p.id)), '문이 다섯이던 저장: 있던 문은 두고 모자란 문만 더 켬'); }
  ok(advance(u, still(5), ctx).mode === 'field', '바꾼 저장으로 바로 이어서 할 수 있음');
}
// 줍기: 무리를 정리하면 재화가 바닥에 떨어지고, 자동으로 먹지 않고 눌러야('pick') 더해진다
const lootOf = (s) => s.ground.filter((d) => d.where === 'rift');
{
  let s = enterRift(begin('qa-pick'));
  for (const m of s.run.groups[0].mobs) { m.sealed = true; m.weak = true; }
  const c0 = s.credit;
  s = structuredClone(advance(s, still(1), ctx));
  ok(lootOf(s).length === 1 && lootOf(s)[0].kind === 'credit' && s.credit === c0 && s.run.groups[0].cleared, '무리 정리 → 재화가 바닥에, 줍기 전 크롬 그대로');
  const d = structuredClone(lootOf(s)[0]);
  s.runner.x = d.x + 12; s = structuredClone(step(s, { t: 'pick', id: d.id }, ctx));
  ok(lootOf(s).length === 1 && s.fx.some((f) => f.k === 'deny'), '멀리서는 주울 수 없음');
  s.runner.x = d.x; s.runner.y = d.y; s = structuredClone(advance(s, still(20), ctx));
  ok(lootOf(s).length === 1 && s.credit === c0, '위에 서 있어도 자동으로 먹지 않음');
  s = step(s, { t: 'pick', id: d.id }, ctx);
  ok(lootOf(s).length === 0 && s.credit > c0, `눌러서 받음(크롬 ${c0} → ${Math.round(s.credit)})`);
}
// 균열 안에서는 도시 바닥의 것을 줍지 못한다 — 나온 뒤에 그대로 남아 있다
{
  let s = enterRift(begin('qa-pick2'));
  s.ground = [{ id: 'g9', kind: 'credit', v: 5, x: s.runner.x, y: s.runner.y }];   // 러너 바로 밑
  s = step(s, { t: 'pick', id: 'g9' }, ctx);
  ok(s.mode === 'rift' && s.ground.length === 1 && s.credit === 0, '균열 안에서는 도시 바닥의 것을 줍지 않음');
}
// 몹이 장비를 떨군다: 엘리트를 여럿 봉인하면 바닥에 장비가 생기고, 주워야 가방에 들어간다. 보스를 봉인한 판은 남은 것을 챙기고, 쓰러진 판은 못 챙긴다
{
  let s = enterRift(begin('qa-drop'));
  const g = s.run.groups[0], n = g.mobs.length;
  for (const m of g.mobs) { m.elite = true; m.hp = 0; m.weak = true; }   // 약해진 엘리트를 러너 자리에
  const bag0 = s.gear.bag.length + s.chips.length;
  s = structuredClone(advance(s, still(Math.ceil(ctx.C['cbt.seal_s'] / ctx.dt) + 5), ctx));
  const items = s.ground.filter((d) => d.kind === 'item').length;
  ok(items > 0 && s.gear.bag.length + s.chips.length === bag0, `엘리트 ${n}마리 봉인 → 장비 ${items}개가 바닥에(엘리트 확률 ${ctx.C['rft.mob_drop']['엘리트']})`);
  // 떨어진 장비는 눌러 주울 때만 가방에 든다
  const far = { kind: 'part', id: 'pX', slot: 'skin', family: null, grade: 1, up: 0, chips: [] };
  s.ground = [{ id: 'gF', kind: 'item', item: far, x: s.runner.x, y: s.runner.y, where: 'rift' }];
  const b1 = s.gear.bag.length;
  s = structuredClone(advance(s, still(5), ctx));
  ok(s.gear.bag.length === b1 && s.ground.length === 1, '위에 서 있어도 장비를 자동으로 줍지 않음');
  s = structuredClone(step(s, { t: 'pick', id: 'gF' }, ctx));
  ok(s.gear.bag.length === b1 + 1 && s.ground.length === 0 && s.gear.bag.some((p) => p.id === 'pX'), '눌러서 줍으면 장비가 가방에 들어감');
  const it = { kind: 'chip', id: 'cX', attr: '전기', grade: 0, up: 0 };
  s.ground = [{ id: 'gR', kind: 'item', item: it, x: s.runner.x + 30, y: s.runner.y, where: 'rift' }];
  const c0 = s.chips.length, done = structuredClone(s); done.run.phase = 'done';
  const left = step(done, { t: 'leave' }, ctx);
  ok(left.mode === 'field' && left.chips.length === c0 + 1 && left.ground.length === 0, '보스를 봉인하고 나가면 줍지 않은 장비를 챙겨 나옴');
  const dead = structuredClone(s); dead.run.dead = true;
  const left2 = step(dead, { t: 'leave' }, ctx);
  ok(left2.chips.length === c0 && left2.ground.length === 0, '쓰러진 판은 바닥 장비를 못 챙김');
}
// 합성(GER-09): 같은 칸·같은 등급 3개 → 한 등급 위, 강화는 가장 높은 것. 다른 칸이 섞이거나 모자라면 안 됨
{
  let s = step(newGame('qa-merge', ctx), { t: 'pickArm', family: '사출' }, ctx);
  s = structuredClone(s);
  const P = (id, slot, grade, up) => ({ id, slot, family: null, grade, up, chips: [] });
  s.gear.bag = [P('a', 'skin', 0, 0), P('b', 'skin', 0, 2), P('c', 'skin', 0, 1), P('d', 'nerve', 0, 0)];
  s.chips = [{ id: 'x', attr: '열', grade: 1, up: 0 }, { id: 'y', attr: '열', grade: 1, up: 3 }, { id: 'z', attr: '열', grade: 1, up: 0 }];
  const bad = step(s, { t: 'merge', ids: ['a', 'b', 'd'] }, ctx);
  ok(bad.gear.bag.length === 4, '다른 칸이 섞이면 합성 안 됨');
  const few = step(s, { t: 'merge', ids: ['a', 'b'] }, ctx);
  ok(few.gear.bag.length === 4, '2개로는 합성 안 됨');
  const m = step(s, { t: 'merge', ids: ['a', 'b', 'c'] }, ctx);
  const made = m.gear.bag.find((p) => !['a', 'b', 'c', 'd'].includes(p.id));
  ok(m.gear.bag.length === 2 && made && made.slot === 'skin' && made.grade === 1 && made.up === 2, `피부 부품 3개 → 등급 1 하나, 강화 +${made?.up}(가장 높은 것)`);
  const mc = step(s, { t: 'merge', ids: ['x', 'y', 'z'] }, ctx);
  ok(mc.chips.length === 1 && mc.chips[0].grade === 2 && mc.chips[0].attr === '열' && mc.chips[0].up === 3, '열 칩 3개 → 등급 2 하나');
  const topc = structuredClone(mc); topc.chips.push({ ...topc.chips[0], id: 'y2' }, { ...topc.chips[0], id: 'y3' });
  const nt = step(topc, { t: 'merge', ids: topc.chips.map((c) => c.id) }, ctx);
  ok(nt.chips.length === 3, '가장 높은 등급은 합성 안 됨');
  const lk = step(s, { t: 'lock', item: 'b' }, ctx), lm = step(lk, { t: 'merge', ids: ['a', 'b', 'c'] }, ctx);   // 잠그기(GER-14)
  ok(lk.gear.bag.find((p) => p.id === 'b').lock && lm.gear.bag.length === 4 && step(step(lk, { t: 'lock', item: 'b' }, ctx), { t: 'merge', ids: ['a', 'b', 'c'] }, ctx).gear.bag.length === 2, '잠근 것은 합성에 쓰이지 않고, 풀면 된다');
  {   // 차림 세트(GER-15)
    let q = step(newGame('qa-set', ctx), { t: 'pickArm', family: '사출' }, ctx); const A = q.gear.arm.id;
    q = structuredClone(q); q.chips = [{ id: 'k1', attr: '열', grade: 0, up: 0 }]; q.gear.bag = ['m1', 'm2', 'm3'].map((id) => ({ id, slot: 'arm', family: '날', grade: 0, up: 0, chips: [] })); q.skills = { 가: { level: 1, xp: 0 }, 나: { level: 1, xp: 0 } }; q.equipped = [];
    q = step(step(q, { t: 'plug', chip: 'k1', part: 'arm' }, ctx), { t: 'setSave', i: 0 }, ctx);
    q = step(step(step(q, { t: 'fit', item: 'm1' }, ctx), { t: 'plug', chip: null, part: 'arm' }, ctx), { t: 'setSave', i: 1 }, ctx);
    const u = step(q, { t: 'setUse', i: 0 }, ctx), v = step(u, { t: 'setUse', i: 1 }, ctx);
    ok(u.gear.arm.id === A && u.gear.arm.chips[0] === 'k1' && u.gear.bag.length === 3 && v.gear.arm.id === 'm1' && !v.gear.arm.chips.length && v.gear.bag.length === 3, '세트로 갈아입으면 부품과 칩이 그대로 돌아오고 물건 수는 그대로');
    const c2 = structuredClone(u); c2.chips.push({ id: 'k2', attr: '물', grade: 0, up: 0 }); const sw = step(c2, { t: 'plug', chip: 'k2', part: 'arm' }, ctx), out = step(sw, { t: 'plug', chip: 'k2', part: 'arm', off: true }, ctx);
    ok(sw.gear.arm.chips.join() === 'k2' && !out.gear.arm.chips.length && out.chips.length === 2, '다른 칩을 꽂으면 바뀌고, 빼면 칩은 가방에 남는다');
    const lost = step(u, { t: 'merge', ids: ['m1', 'm2', 'm3'] }, ctx); ok(lost.gear.bag.length === 3, '세트에 담은 것은 합성에 쓰이지 않음');
    const inb = structuredClone(u); inb.mode = 'rift'; ok(step(inb, { t: 'setUse', i: 1 }, ctx).gear.arm.id === A && step(u, { t: 'setUse', i: 2 }, ctx).gear.arm.id === A, '건물 안에서는 갈아입지 못하고, 빈 세트는 아무 일도 없음');
  }
}
// 행동으로 크는 러너(SKL-15): 한 만큼 센다(제한 없음), 단계 = 양 ÷ 단위, 보상이 붙음, 고르게 하면 ×배
{
  let s = step(newGame('qa-grow', ctx), { t: 'pickArm', family: '사출' }, ctx);
  const U = ctx.C['skl.grow_unit'];
  const x0 = s.runner.x, y0 = s.runner.y;
  s = advance(s, Array.from({ length: 120 }, () => ({ x: 1, y: 0 })), ctx);
  const walked = s.grow?.['걷기'] || 0;
  ok(walked > 1, `몹이 없어도 걸은 만큼 셈(${Math.round(walked)} m)`);
  s = structuredClone(s); const hp0 = maxHp(s, ctx);
  s.grow = { ...(s.grow || {}), 버티기: U['버티기'] * 3 };
  ok(growTier(s, ctx, '버티기') === 3 && Math.abs(maxHp(s, ctx) / hp0 - (1 + 3 * ctx.C['skl.grow_bonus']['버티기'])) < 1e-9, `버티기 3단계 → 최대 체력 ×${(maxHp(s, ctx) / hp0).toFixed(2)}`);
  ok(!growBalanced(s, ctx), '한 행동만 높으면 고른 러너 꺼짐');
  s.grow = Object.fromEntries(GROW.map((k) => [k, U[k] * 2]));
  ok(growBalanced(s, ctx) && Math.abs(growBonus(s, ctx, '걷기') - 2 * ctx.C['skl.grow_bonus']['걷기'] * ctx.C['skl.grow_balance_mult']) < 1e-9, '모두 2단계 → 고른 러너, 보상 ×1.2');
  // 단계가 오를 때 알림, 쉼터에서 쉬면 휴식으로 셈
  s = structuredClone(s); s.grow['걷기'] = U['걷기'] * 3 - 0.5;
  s = advance(s, Array.from({ length: 30 }, () => ({ x: 1, y: 0 })), ctx);
  ok(s.fx.some((f) => f.k === 'growUp' && f.act === '걷기' && f.tier === 3), '걷기 단계가 오르면 growUp 알림');
}
// 하다 보면 열리는 직업(SKL-14): 조건이 차면 저절로 열리고 등급이 오름, 상위·최상위, 러너 격(칭호), 지속 능력·변형·궁극
{
  const C = ctx.C, U = C['skl.grow_unit'], T = C['skl.job_tier'];
  const fresh = () => structuredClone(step(newGame('qa-job', ctx), { t: 'pickArm', family: '사출' }, ctx));
  const setTier = (s, ks, n) => { s.grow = { ...(s.grow || {}) }; for (const k of ks) s.grow[k] = U[k] * n; return s; };
  const tick1 = (s) => advance(s, [{ x: 0, y: 0 }], ctx);
  let s = tick1(fresh());
  ok(Object.values(s.jobs).every((g) => g === 0) && s.rank === 0, '처음엔 직업이 없고 격 0(러너)');
  // 한 행동만 높으면 안 열림, 주 행동 둘이 5단계가 되면 그 자리에서 열림(레인메이커 = 때리기·봉인)
  s = tick1(setTier(structuredClone(s), ['때리기'], T[0]));
  ok(jobGrade(s, '레인메이커') === 0, '주 행동 하나만 5단계면 안 열림');
  s = tick1(setTier(structuredClone(s), ['때리기', '봉인'], T[0]));
  ok(jobGrade(s, '레인메이커') === 1 && s.fx.some((f) => f.k === 'jobUp' && f.job === '레인메이커' && f.grade === 1), '둘 다 5단계 → 레인메이커 Ⅰ + jobUp 알림');
  ok(!!s.skills['디지털 비'] && s.equipped.includes('디지털 비'), 'Ⅰ등급 → 직업 스킬(디지털 비)이 생기고 칸에 들어감');
  ok(s.rank === 1 && jobScore(s) === 1, '직업 점수 1 → 러너 격 1(견습 러너)');
  // 지속 능력은 Ⅱ등급부터. 숙련(스킬 단계)도 조건
  s = tick1(setTier(structuredClone(s), ['때리기', '봉인'], T[1]));
  ok(jobGrade(s, '레인메이커') === 1, '행동만 10단계로는 Ⅱ 안 됨(스킬 숙련 3 필요)');
  s = structuredClone(s); s.skills['디지털 비'].level = C['skl.job_mastery'][1]; s = tick1(s);
  ok(jobGrade(s, '레인메이커') === 2, '숙련 3 + 10단계 → Ⅱ등급');
  const x1 = structuredClone(s); x1.jobs['레인메이커'] = 1;
  ok(Math.abs(jobStat(s, ctx, '피해') - 0.05) < 1e-9 && Math.abs(skillDamage(s, ctx, '기본 공격') / skillDamage(x1, ctx, '기본 공격') - 1.05) < 1e-9, `Ⅱ등급 → 지속 능력 피해 +${jobStat(s, ctx, '피해')}(같은 상태에서 Ⅰ 대비 ×1.05)`);
  // 등급은 내려가지 않음
  const down = tick1(setTier(structuredClone(s), ['때리기', '봉인'], 0));
  ok(jobGrade(down, '레인메이커') === 2, '행동 기록이 줄어도 등급은 내려가지 않음');
  // 변형: Ⅲ 이상 기본 직업만, 고르면 피해·범위·재사용이 바뀜
  ok(step(s, { t: 'variant', job: '레인메이커', pick: '세게' }, ctx).jobVar?.['레인메이커'] === undefined, 'Ⅱ등급은 변형을 못 고름');
  let v = structuredClone(s); v.jobs['레인메이커'] = 3;
  const d3 = skillDamage(v, ctx, '디지털 비'), v2 = step(v, { t: 'variant', job: '레인메이커', pick: '세게' }, ctx);
  ok(v2.jobVar['레인메이커'] === '세게' && Math.abs(skillDamage(v2, ctx, '디지털 비') / d3 - C['skl.job_variant']['세게']) < 1e-9, '변형 「세게」 → 직업 스킬 피해 ×1.3');
  // 상위 직업: 이웃 둘이 모두 Ⅱ 이면 Ⅰ(클라우드 시더 = 레인메이커·아카이버)
  let u = structuredClone(s); u.jobs['아카이버'] = 2; u = tick1(u);
  ok(jobGrade(u, '클라우드 시더') === 1 && !!u.skills['씨앗비'], '이웃 둘이 Ⅱ → 상위 직업 클라우드 시더 Ⅰ + 합성 스킬');
  let u2 = structuredClone(u); u2.jobs['레인메이커'] = 3; u2.jobs['아카이버'] = 3; u2 = tick1(u2);
  ok(jobGrade(u2, '클라우드 시더') === 2, '둘이 Ⅲ → 상위 Ⅱ');
  ok(Math.abs(jobStat(u2, ctx, '피해') - 0.05 * (1 + C.tables.ranks[u2.rank]['지속 능력 늘림'] + C['skl.job_combo_mult'])) < 1e-9, '상위 Ⅱ → 부모 지속 능력 +50%');
  s = enterRift(s);   // 여기부터는 싸움이 있어야 하므로 균열 안에서
  // 궁극: Ⅳ 기본 직업의 스킬은 skl.job_ult_every 번에 한 번 크게(범위·피해 ×)
  const M = C['skl.job_ult_every'], cast = (ult4, count) => {
    let z = structuredClone(s); z.jobs['레인메이커'] = ult4 ? 4 : 3; z.jobUlt = { '디지털 비': count };
    z.equipped = ['디지털 비']; z.skills['디지털 비'].level = 0;
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length);
    z.runner.x = g.home[0]; z.runner.y = g.home[1];
    g.mobs.forEach((m, i) => { m.x = g.home[0] + 1 + i * 0.1; m.y = g.home[1]; m.mode = 'chase'; });
    g.chasing = true;
    z.runner.cds = {}; z.runner.hp = 1e9;
    return advance(z, [{ x: 0, y: 0 }], ctx);
  };
  const plain = cast(true, 0), big = cast(true, M - 1), g3 = cast(false, M - 1);
  const fx = (z) => z.fx.find((f) => f.k === 'skill' && f.id === '디지털 비');
  ok(fx(plain) && !fx(plain).ult, '궁극 차례가 아니면 보통 크기');
  ok(fx(big)?.ult === true && Math.abs(fx(big).r / fx(plain).r - C['skl.job_ult_mult']['범위']) < 1e-9, `${M}번째는 궁극 — 범위 ×${C['skl.job_ult_mult']['범위']}`);
  ok(fx(g3) && !fx(g3).ult, 'Ⅲ등급은 궁극 없음(Ⅳ부터)');
  ok(big.jobUlt['디지털 비'] === M, '쓸 때마다 궁극 세는 수가 늚');
  const hitMobs = (z) => z.run.groups.flatMap((g) => g.mobs).filter((m) => m.hp < m.max && !m.weak);   // 약해진 몹은 상태가 지워짐
  ok(hitMobs(plain).length > 0 && hitMobs(plain).every((m) => m.st.wet > 0), '디지털 비 부가 효과: 맞은 몹이 젖음');
  {
    let z = structuredClone(s); z.jobs['스캐너'] = 1; z.skills['스캔'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['스캔'];
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1];
    g.mobs.forEach((m, i) => { m.x = g.home[0] + 3 + i * 0.1; m.y = g.home[1]; m.mode = 'chase'; }); g.chasing = true; z.runner.cds = {}; z.runner.hp = 1e9;
    const kinds = g.mobs.map((m) => m.kind); z.traitSeen = [];
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    ok(z.fx.some((f) => f.k === 'skill' && f.id === '스캔') && kinds.some((k) => z.traitSeen.includes(k)), '스캔 부가 효과: 맞은 몹의 성질이 드러남');
  }
  // 오버라이터: 상위 셋 Ⅰ + 고른 러너 → Ⅰ
  let o = fresh();
  for (const n of ['클라우드 시더', '덤프 러너', '그리드 위버']) o.jobs[n] = 1;
  o = tick1(o);
  ok(jobGrade(o, '오버라이터') === 0, '고른 러너가 꺼져 있으면 오버라이터 안 열림');
  o = structuredClone(o); o.grow = Object.fromEntries(GROW.map((k) => [k, U[k] * 2])); o = tick1(o);
  ok(jobGrade(o, '오버라이터') === 1 && !!o.skills['덮어쓰기'], '상위 셋 Ⅰ + 고른 러너 → 오버라이터 Ⅰ + 덮어쓰기');
  // 데이터(아카이버): 봉인할수록 조각이 쌓여 다음 한 번의 피해가 커지고, 쓰면 비워진다
  {
    const run = (pile) => {
      let z = structuredClone(s); z.jobs['아카이버'] = 1; z.skills['데이터'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['데이터']; z.jobData = pile; z.runner.cds = { '기본 공격': 9999 };
      const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1];
      g.mobs.forEach((m, i) => { m.x = g.home[0] + 1 + i * 0.1; m.y = g.home[1]; m.mode = 'chase'; m.hp = m.max = 1e6; }); g.chasing = true; z.runner.hp = 1e9;
      return advance(z, [{ x: 0, y: 0 }], ctx);
    };
    const D = ctx.C['skl.job_data'], a0 = run(0), a10 = run(D['최대']);
    const v = (z) => z.fx.find((f) => f.k === 'hit')?.v;
    ok(v(a0) > 0 && Math.abs(v(a10) / v(a0) - (1 + D['최대'] * D['쌓임당'])) < 0.05, `데이터: 조각 ${D['최대']}개 → 피해 ×${1 + D['최대'] * D['쌓임당']}`);
    ok(a10.jobData === 0, '데이터를 쓰면 조각이 비워짐');
    let sl = structuredClone(s); sl.jobs['아카이버'] = 1; const g2 = sl.run.groups.find((x) => !x.cleared && x.mobs.length);
    for (const m of g2.mobs) { m.sealed = true; m.weak = true; } sl.runner.x = g2.home[0]; sl.runner.y = g2.home[1];
    sl = advance(sl, [{ x: 0, y: 0 }], ctx);
    const g3 = sl.run.groups.find((x) => x.id === g2.id), n = g3.mobs.length; g3.cleared = false;
    for (const m of g3.mobs) { m.sealed = false; m.weak = true; m.seal = 0; m.hp = 0; m.x = g3.home[0] + 0.3; m.y = g3.home[1]; }
    sl.jobData = 0;
    sl = advance(sl, Array.from({ length: Math.ceil(ctx.C['cbt.seal_s'] / ctx.dt) + 3 }, () => ({ x: 0, y: 0 })), ctx);
    ok(sl.jobData === Math.min(D['최대'], n), `봉인 ${n}마리 → 데이터 조각 ${sl.jobData}개`);
  }
  // 표시(스캐너): 스캔에 맞은 몹은 잠시 무엇에 맞든 더 아프고, 시간이 지나면 사라짐
  {
    let z = structuredClone(s); z.jobs['스캐너'] = 1; z.skills['스캔'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['스캔']; z.runner.cds = { '기본 공격': 9999 }; z.runner.iframe = 9999;
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1];
    for (const o of z.run.groups) if (o !== g) o.cleared = true;
    g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0] + 2; m.y = g.home[1]; if (i > 0) m.weak = true; }); g.chasing = true;
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    const m0 = () => z.run.groups.find((x) => x.id === g.id).mobs[0];
    ok(m0().mark > 0, '표시: 스캔에 맞은 몹에 약점이 드러남');
    z.runner.cds = { '기본 공격': 0, '스캔': 9999 };   // 이제 기본 공격만 나가게
    const withMark = advance(structuredClone(z), [{ x: 0, y: 0 }], ctx);
    z.run.groups.find((x) => x.id === g.id).mobs[0].mark = 0;
    const plain = advance(structuredClone(z), [{ x: 0, y: 0 }], ctx);
    const hit = (st) => st.fx.find((f) => f.k === 'hit' && f.id === g.mobs[0].id)?.v;
    ok(hit(withMark) > 0 && hit(plain) > 0 && Math.abs(hit(withMark) / hit(plain) - (1 + ctx.C['skl.job_mark']['피해'])) < 0.15, `표시: 표시된 몹은 같은 공격에 피해 ×${1 + ctx.C['skl.job_mark']['피해']}(${hit(plain)} → ${hit(withMark)})`);
  }
  // 스킬 칸 궁극 표시: 궁극이 없으면 null, 있으면 남은 횟수(1 = 다음이 궁극)
  {
    const z = structuredClone(s); z.skills['디지털 비'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null };
    z.jobs['레인메이커'] = 3; const a = ultLeft(z, ctx, '디지털 비');
    z.jobs['레인메이커'] = 4; z.jobUlt = { '디지털 비': ctx.C['skl.job_ult_every'] - 1 }; const b = ultLeft(z, ctx, '디지털 비');
    ok(a === null && b === 1 && ultLeft(z, ctx, '기본 공격') === null, `궁극 표시: Ⅲ등급 없음, Ⅳ등급 ${ctx.C['skl.job_ult_every'] - 1}번 쓴 뒤 「다음이 궁극」`);
  }
  // 쓰러지면 마지막에 맞은 것을 알려 줌
  {
    let z = structuredClone(s); z.equipped = []; z.runner.cds = { '기본 공격': 9999 };
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 0.5;
    for (const o of z.run.groups) if (o !== g) o.cleared = true;
    g.mobs.forEach((m, i) => { m.mode = 'chase'; m.x = g.home[0] + 0.5; m.y = g.home[1]; m.cd = 0; }); g.chasing = true;
    z = advance(z, Array.from({ length: 40 }, () => ({ x: 0, y: 0 })), ctx);
    const d = z.fx.find((f) => f.k === 'dead');
    ok(d && d.by && d.by.v > 0 && typeof d.by.src === 'string' && d.by.src !== '알 수 없음', `쓰러짐 알림에 마지막에 맞은 것(${d?.by?.src}, 피해 ${d?.by?.v})`);
  }
  // 단비(레인메이커): 맞은 몹마다 러너 체력이 참
  {
    let z = structuredClone(s); z.jobs['레인메이커'] = 1; z.skills['디지털 비'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['디지털 비']; z.runner.cds = { '기본 공격': 9999 };
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1];
    for (const o of z.run.groups) if (o !== g) o.cleared = true;
    g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0] + 1 + i * 0.1; m.y = g.home[1]; if (i >= 3) m.weak = true; }); g.chasing = true;
    z.runner.hp = 5; z.runner.iframe = 99;   // 몹에게 맞지 않게
    const mx = maxHp(z, ctx);
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    const n = z.fx.filter((f) => f.k === 'hit').length;
    ok(n === 3 && Math.abs(z.runner.hp - (5 + 3 * mx * ctx.C['skl.job_rain'])) < 0.05, `단비: 3마리 맞히면 체력 +${(z.runner.hp - 5).toFixed(2)}`);
  }
  // 곪음(덤프 러너): 감염된 몹은 장판 피해가 더 든다
  {
    const lose = (infected) => {
      let z = structuredClone(s); z.jobs['덤프 러너'] = 1; z.equipped = [];
      const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 1e9;
      for (const o of z.run.groups) if (o !== g) o.cleared = true;
      g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0]; m.y = g.home[1]; if (i > 0) m.weak = true; }); g.chasing = true;
      const m0 = g.mobs[0]; if (infected) { m0.st.inf = 99999; m0.st.infDps = 0; }
      z.cb.areas.push({ kind: 'trap', id: '쏟아짐', x: g.home[0], y: g.home[1], r: 3, t: 5, dps: 100, attr: null });
      z.cb.areas[0].t = 2;
      z = advance(z, [{ x: 0, y: 0 }], ctx);
      const mm = z.run.groups.find((x) => x.id === g.id).mobs[0]; return m0.max - mm.hp;
    };
    const a = lose(false), b = lose(true);
    const want = 100 * ctx.C['skl.job_fester'] * ctx.dt;   // 감염 자체의 틱 피해는 둘 다 같으므로 차이만 본다
    ok(a > 0 && Math.abs((b - a) - want) < want * 0.1, `곪음: 감염된 몹은 장판 피해가 +${Math.round(ctx.C['skl.job_fester'] * 100)}%(틱당 ${(b - a).toFixed(2)} 더)`);
  }
  // 씨앗(클라우드 시더): 맞은 몹이 잠시 뒤 한 번 더 터짐
  {
    let z = structuredClone(s); z.jobs['클라우드 시더'] = 1; z.skills['씨앗비'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['씨앗비']; z.runner.cds = { '기본 공격': 9999 };
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 1e9;
    for (const o of z.run.groups) if (o !== g) o.cleared = true;
    g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0] + 1.5; m.y = g.home[1]; if (i > 0) m.weak = true; }); g.chasing = true;
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    const first = z.fx.filter((f) => f.k === 'hit').length, seeded = !!z.run.groups.find((x) => x.id === g.id).mobs[0].seed;
    z.runner.cds = { '기본 공격': 9999, '씨앗비': 9999 };
    const hp0 = z.run.groups.find((x) => x.id === g.id).mobs[0].hp;
    z = advance(z, Array.from({ length: Math.ceil(ctx.C['skl.job_seed']['뒤'] / ctx.dt) + 2 }, () => ({ x: 0, y: 0 })), ctx);
    ok(seeded && first === 1, '씨앗: 맞은 몹에 씨앗이 심김');
    ok(!z.run.groups.find((x) => x.id === g.id).mobs[0].seed && z.run.groups.find((x) => x.id === g.id).mobs[0].hp < hp0, '씨앗: 시간이 지나면 한 번 더 터지고(체력 줄어듦) 사라짐');
  }
  // 따라붙음(하드와이어): 깔린 장판이 러너를 따라다님
  {
    let z = structuredClone(s); z.jobs['하드와이어'] = 1; z.skills['회로'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['회로']; z.runner.cds = { '기본 공격': 9999 };
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 1e9;
    for (const o of z.run.groups) if (o !== g) o.cleared = true;
    g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0] + 1.5; m.y = g.home[1]; if (i > 0) m.weak = true; }); g.chasing = true;
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    const ry0 = z.runner.y;
    z = advance(z, Array.from({ length: 30 }, () => ({ x: 0, y: 1 })), ctx);   // 러너가 움직임
    const a = z.cb.areas.find((q) => q.id === '회로');
    ok(a && Math.abs(z.runner.y - ry0) > 1 && Math.abs(a.y - z.runner.y) < 1e-6 && Math.abs(a.x - z.runner.x) < 1e-6, '따라붙음: 회로 장판이 러너 자리를 따라다님');
  }
  // 먼 곳(브로드캐스터): 같은 줄에서 먼 몹이 더 아픔
  {
    let z = structuredClone(s); z.jobs['브로드캐스터'] = 1; z.skills['신호'] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = ['신호']; z.runner.cds = { '기본 공격': 9999 };
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 1e9;
    for (const o of z.run.groups) if (o !== g) o.cleared = true;
    g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0] + (i === 0 ? 3 : 13); m.y = g.home[1]; if (i > 1) m.weak = true; }); g.chasing = true;
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    const hs = z.fx.filter((f) => f.k === 'hit').sort((a, b) => a.x - b.x);
    ok(hs.length === 2 && hs[1].v > hs[0].v * 1.3, `먼 곳: 가까운 몹 ${hs[0]?.v} < 먼 몹 ${hs[1]?.v}`);
  }
  // 막(실드): 쓰면 잠깐 받는 피해가 줄어듦 / 이음(링커): 한 줄에 이어 맞은 몹이 많을수록 더 아픔
  {
    const setup = (jobId, skill, nMobs) => {
      let z = structuredClone(s); z.jobs[jobId] = 1; z.skills[skill] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null }; z.equipped = [skill]; z.runner.cds = { '기본 공격': 9999 };
      const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 1e9; z.runner.fx = 1; z.runner.fy = 0;
      for (const o of z.run.groups) if (o !== g) o.cleared = true;   // 다른 무리가 줄에 걸리지 않게
      g.mobs.forEach((m, i) => { m.hp = m.max = 1e6; m.mode = 'chase'; m.x = g.home[0] + 2 + i * 0.4; m.y = g.home[1]; if (i >= nMobs) m.weak = true; }); g.chasing = true;
      return advance(z, [{ x: 0, y: 0 }], ctx);
    };
    const gz = setup('실드', '인터페이스', 3);
    ok(gz.runner.guard > 0, `막: 인터페이스를 쓰면 ${ctx.C['skl.job_guard']['시간']}초 동안 받는 피해 줄어듦`);
    const hit = (guard) => {
      let z = structuredClone(s); z.equipped = []; z.runner.cds = { '기본 공격': 9999 };
      const g = z.run.groups.find((x) => !x.cleared && x.mobs.length); z.runner.x = g.home[0]; z.runner.y = g.home[1]; z.runner.hp = 1000; z.runner.guard = guard;
      for (const o of z.run.groups) if (o !== g) o.cleared = true;
      g.mobs.forEach((m, i) => { m.mode = 'chase'; m.x = g.home[0] + 0.8 + i * 0.01; m.y = g.home[1]; }); g.chasing = true;
      z = advance(z, Array.from({ length: 60 }, () => ({ x: 0, y: 0 })), ctx);
      return 1000 - z.runner.hp;
    };
    const lost0 = hit(0), lost1 = hit(9999);
    ok(lost0 > 0 && Math.abs(lost1 / lost0 - ctx.C['skl.job_guard']['받는 피해']) < 0.1, `막이 켜져 있으면 받는 피해 ×${ctx.C['skl.job_guard']['받는 피해']}(${Math.round(lost0)} → ${Math.round(lost1)})`);
    const one = setup('링커', '네트워크', 1), three = setup('링커', '네트워크', 3);
    const hv = (z) => z.fx.find((f) => f.k === 'hit')?.v;
    ok(hv(one) > 0 && Math.abs(hv(three) / hv(one) - (1 + 2 * ctx.C['skl.job_link'])) < 0.15,   // 피해가 정수로 반올림돼 나옴
        `이음: 세 마리를 한 줄에 맞히면 한 마리 피해 ×${1 + 2 * ctx.C['skl.job_link']}`);
  }
  // 덮어쓰기(오버라이터 Ⅰ): 쓰면 잠깐 다른 스킬의 재사용 시간이 0
  {
    let z = structuredClone(s); z.jobs['오버라이터'] = 1;
    for (const id of ['덮어쓰기', '디지털 비']) z.skills[id] = z.skills[id] || { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null };
    z.equipped = ['덮어쓰기', '디지털 비'];
    const g = z.run.groups.find((x) => !x.cleared && x.mobs.length);
    z.runner.x = g.home[0]; z.runner.y = g.home[1];
    g.mobs.forEach((m, i) => { m.x = g.home[0] + 1 + i * 0.1; m.y = g.home[1]; m.mode = 'chase'; }); g.chasing = true;
    z.runner.cds = { '디지털 비': 9999 }; z.runner.hp = 1e9;
    z = advance(z, [{ x: 0, y: 0 }], ctx);
    ok(z.runner.ow > 0 && z.runner.cds['디지털 비'] === 0 && z.fx.some((f) => f.k === 'skill' && f.id === '덮어쓰기'), '덮어쓰기 → 다른 스킬 재사용 시간이 바로 0');
  }
  // 러너 격: 점수가 기준을 넘으면 칭호가 저절로, 격 3 부터 스킬 칸 +1
  let r = fresh(); const names = Object.keys(ctx.jobs);
  r.jobs = {}; let pts = 0; for (const n of names) { if (pts >= C.tables.ranks[3]['직업 점수']) break; r.jobs[n] = 1; pts++; }
  for (const n of names) { if (pts >= C.tables.ranks[3]['직업 점수']) break; if ((r.jobs[n] || 0) < 2) { r.jobs[n] = 2; pts++; } }
  r = tick1(r);
  ok(r.rank === 3 && jobScore(r) >= 14, `직업 점수 ${jobScore(r)} → 러너 격 ${r.rank}(${C.tables.ranks[r.rank]['칭호']})`);
  ok(skillSlots(r, ctx) === C['skl.slots'] + 1, `격 3 → 스킬 칸 ${skillSlots(r, ctx)}개`);
  ok(JSON.stringify(tick1(structuredClone(r))) === JSON.stringify(tick1(structuredClone(r))), '직업 계산도 같은 입력 → 같은 결과');
}
{   // 스킬 칸을 비워도 나머지 칸은 제자리(SKL-09)
  let s = structuredClone(begin(5)); for (const id of ['휩쓸기', '파동', '잔상']) s.skills[id] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null };
  s = step(s, { t: 'equip', slots: ['휩쓸기', null, '잔상'] }, ctx); ok(JSON.stringify(s.equipped) === JSON.stringify(['휩쓸기', null, '잔상']), '가운데 칸을 비워도 뒤 스킬이 제자리');
  s = structuredClone(s); s.skills = structuredClone(s.skills); s.sets = [{ parts: {}, skills: ['휩쓸기', null, '없는 스킬'] }, null, null];
  const q = step(structuredClone(s), { t: 'equip', slots: ['휩쓸기', '휩쓸기', null] }, ctx); ok(JSON.stringify(q.equipped) === JSON.stringify(['휩쓸기']), '같은 스킬은 한 번만, 뒤쪽 빈 칸은 적지 않음');
  let r = advance(structuredClone(s), Array(40).fill({ x: 0, y: 0 }), ctx); ok(r.t === s.t + 40 && r.equipped[1] === null, '빈 칸이 있어도 도시 계산이 멈추지 않음');
  r = step(structuredClone(s), { t: 'quick', tier: 1 }, ctx); r = advance(r, Array(200).fill({ x: 1, y: 0 }), ctx); ok(r.mode === 'rift' && r.run && r.equipped[1] === null, '빈 칸을 둔 채 90초 폭주에 들어가 싸움');
}
{   // 봉인한 몹 수(CBT-10): 폭주에서도 실제 마릿수로 세고, 세지 않던 예전 저장은 연구 점수에서 이어 센다
  let s = step(structuredClone(begin(6)), { t: 'quick', tier: 1 }, ctx); s = advance(s, Array(600).fill({ x: 0, y: 0 }), ctx);
  ok(s.run.seals > 0 && sealTotal(s) === s.run.seals, `폭주에서 봉인한 수(${s.run.seals})가 기록과 같음(${sealTotal(s)})`);
  ok(sealTotal({ research: { a: 3.5, b: 2 } }) === 5, '예전 저장은 연구 점수로 이어 셈');
}
{   // 등급이 오르면 까다로운 몹이 일찍 섞인다(RSH-04). 수는 그대로다
  const K = {}; let most = 0; for (const tier of [1, 5]) { K[tier] = new Set(); for (const seed of [11, 12, 13, 14, 15, 16]) { let s = structuredClone(step(structuredClone(begin(seed)), { t: 'quick', tier }, ctx)); for (let i = 0; i < 25 / ctx.dt && s.run.phase === 'fight'; i++) { s.runner.hp = 1e6; s = advance(s, [{ x: 0, y: 0 }], ctx); for (const m of s.cb.mobs) if (!m.elite) K[tier].add(m.type); most = Math.max(most, s.cb.mobs.filter((m) => !m.elite).length); } } }
  const hard = (q) => q.has('원거리') || q.has('돌진'); ok(!hard(K[1]) && hard(K[5]), `처음 25초에 나오는 몹: 1등급은 ${[...K[1]].join('·')}, 5등급은 ${[...K[5]].join('·')}`);
  ok(most <= ctx.C['rsh.cap'][0], `처음 30초에 살아 있는 졸개는 ${ctx.C['rsh.cap'][0]}마리까지(${most})`);
}
// ───────── 보스전(BOS) ─────────
{
  const idle = (n) => Array(n).fill({ x: 0, y: 0 }), open = (seed, z = 60) => { const s = begin(seed); s.zones.z0.purify = z; return s; }, doors = (s) => s.places.filter((p) => p.kind === 'boss');
  const lit = (s, ...a) => { const q = structuredClone(s); lightBoss(q, ctx, ...a); return q; }, near = coef['cty.boss_at'] - 1;
  ok(!doors(lit(open(3, near))).length && doors(lit(open(3))).length === 1, `보스 문은 정화도 ${coef['cty.boss_at']}% 부터 하나`);
  { const s = lit(open(3)), p = doors(s)[0]; ok(p.boss === 'dragon' && p.tier === 1 && s.places.every((q) => q === p || q.b !== p.b), `처음은 간판 용, 새 러너에게는 1등급, 다른 문과 겹치지 않는 건물(${p.b})`);
    const t = structuredClone(s); for (const k of ['arm', 'skin']) { t.gear[k].grade = 2; t.gear[k].up = 5; } lightBoss(t, ctx); const d = doors(t); ok(d.length === 1 && d[0].tier > 1 && fitOf(t, ctx, d[0].tier) !== '벅참' && (d[0].tier === 5 || fitOf(t, ctx, d[0].tier + 1) === '벅참'), `힘이 자라면 벅차지 않은 가장 높은 등급(${d[0].tier})으로 옮김`);
    // 문으로 걸어 들어가 끝까지
    let r = structuredClone(s); [r.runner.x, r.runner.y] = doorFront(p); r = step(r, { t: 'door', place: p.id }, ctx); ok(isBoss(r) && r.run.phase === 'go' && bossOf(r).mode === 'idle' && r.cb.mobs.length === 1, '들어가면 보스 하나가 안쪽에서 기다림');
    r = advance(r, idle(200), ctx); ok(r.run.phase === 'go' && r.run.time === 0, '다가가지 않으면 깨어나지 않고 시간도 재지 않음');
    let hit = structuredClone(r); bossOf(hit).hp -= 1; hit = advance(hit, idle(1), ctx); ok(hit.run.phase === 'fight', '멀리서 먼저 때려도 깨어남');
    r = structuredClone(r); r.runner.y = BOSS_ROOM.boss[1] - 6; r = advance(r, idle(2), ctx); ok(r.run.phase === 'fight' && bossOf(r).mode !== 'idle', '가까이 가면 깨어남');
    r = structuredClone(r); { const m = bossOf(r); m.hp = 0.001; m.phase = 2; r.runner.x = m.x; r.runner.y = m.y - m.r - 1; r.runner.hp = 1e9; }
    for (let i = 0; i < 400 && r.run.phase !== 'loot'; i++) { const m = bossOf(r); r = advance(r, [{ x: 0, y: 0, ax: m?.x || 0, ay: m?.y || 0, auto: true, cast: '기본 공격' }], ctx); }
    ok(r.run.phase === 'loot' && !r.cb.mobs.length && !r.run.opened, '체력을 다 깎고 곁에 서면 봉인되고 상자가 남음');
    r = structuredClone(r); [r.runner.x, r.runner.y] = [BOSS_ROOM.box[0], BOSS_ROOM.box[1] - 1.5]; const w = step(r, { t: 'box' }, ctx), rw = w.run.reward;
    ok(w.zones.z0.purify === Math.min(100, 60 + coef['cty.purify_per_boss']) && w.credit > r.credit && rw.first && w.chips.length === r.chips.length + 1 && w.chips.some((c) => c.attr === '전기'), `상자: 정화도 ${w.zones.z0.purify}%, 크롬, 첫 봉인 전기 칩`);
    ok(nextBoss(w) === 'furnace' && doors(w).length === 1 && doors(w)[0].boss === 'furnace' && doors(w)[0].b !== p.b, '이기면 문이 다른 건물로 옮기고 과열 용광로 차례');
    ok(w.bossWins.dragon.n === 1 && w.bossWins.dragon.best[1] > 0, `가장 빨리 이긴 시간이 남음(${w.bossWins.dragon.best[1]}초)`);
    const twice = step(w, { t: 'box' }, ctx); ok(twice.credit === w.credit, '상자는 한 번만 열림');
    const again = upgradeSave(structuredClone(w), ctx); ok(JSON.stringify(again.places) === JSON.stringify(w.places) && again.bossWins.dragon.n === 1, '저장했다 불러와도 보스 문과 기록이 그대로');
    let q = step(w, { t: 'quick', tier: 1, boss: 'dragon' }, ctx); q = structuredClone(q); q.run.phase = 'loot'; q.cb.mobs = []; [q.runner.x, q.runner.y] = [BOSS_ROOM.box[0], BOSS_ROOM.box[1] - 1.5]; const z = step(q, { t: 'box' }, ctx); ok(z.run.opened && !z.run.reward.first && !z.run.reward.chip, '같은 보스를 또 이기면 첫 칩은 없음'); }
  { const old = open(4, 80); delete old.bossWins; ok(doors(upgradeSave(old, ctx)).length === 1, '정화도가 이미 높은 예전 저장은 불러오면 보스 문이 켜짐'); }
  // 과열 용광로: 두 번 변신, 공장일 때만 바깥 바닥이 아픔
  { let s = structuredClone(step(begin(5), { t: 'quick', tier: 1, boss: 'furnace' }, ctx)); ok(isBoss(s) && s.run.boss === 'furnace' && s.run.attr === '열', '바로 입장으로 고른 보스가 나옴');
    s.run.phase = 'fight'; const m = bossOf(s); m.mode = 'chase'; m.hp = m.max * 0.45; [s.runner.x, s.runner.y] = [0, -BOSS_ROOM.h / 2 + 1]; s.runner.hp = 1e6; s = structuredClone(advance(s, idle(1), ctx)); ok(bossOf(s).phase === 2 && bossEdge(s, ctx) === coef['bos.edge_m'], '체력 절반에서 공장이 되고 바깥 바닥이 달아오름');
    s = advance(s, idle(Math.round(0.9 / ctx.dt)), ctx); const h0 = s.run.took?.['위험한 바닥'] || 0; s = advance(s, idle(Math.round(2 / ctx.dt)), ctx); ok(!h0 && s.run.took['위험한 바닥'] > 0, '붉게 보인 뒤에야 아픔');
    s = structuredClone(s); bossOf(s).mode = 'chase'; bossOf(s).hp = bossOf(s).max * 0.2; s = advance(s, idle(1), ctx); ok(bossOf(s).phase === 3 && bossEdge(s, ctx) === 0, '작아지면 바닥이 식음');
    s = structuredClone(s); s.runner.hp = 0.001; s.runner.roll = 0; hurtRunner(s, ctx, 50, null, '보스'); for (let i = 0; i < 5 && !s.run.dead; i++) s = advance(s, idle(1), ctx); ok(s.run.dead, '쓰러짐');
    const c = s.credit; s = step(s, { t: 'restart' }, ctx); ok(!s.run.dead && s.run.phase === 'go' && bossOf(s).hp === bossOf(s).max && s.runner.hp === maxHp(s, ctx) && s.credit === c, '바로 다시: 보스도 러너도 체력 가득, 잃은 것 없음');
    s = step(s, { t: 'leave' }, ctx); ok(s.mode === 'field', '도시로 나갈 수 있음'); }
  // 몰아치고 지친다·변신하는 동안 싸움이 멈춘다(BOS-06·07)
  const bout = (boss, phase = 1) => { const s = structuredClone(step(begin(5), { t: 'quick', tier: 1, boss }, ctx)); s.run.phase = 'fight'; const m = bossOf(s); m.mode = 'chase'; m.phase = phase; [s.runner.x, s.runner.y] = [0, -5]; s.runner.hp = 1e6; return s; };
  for (const [b, sets] of Object.entries(SETS)) sets.forEach((L, k) => { let s = bout(b, k + 1), rest = 0, acts = new Set(), blind = 0; for (let i = 0; i < 45 / ctx.dt; i++) { const n = s.cb.tele.length + s.cb.shots.length, h = s.run.took?.['보스의 돌진'] || 0; s = advance(s, idle(1), ctx); rest += s.fx.some((f) => f.k === 'bossOpen'); for (const f of s.fx) { if (f.k === 'pattern') acts.add(f.p); if (f.k === 'hurt' && !n && f.src !== '위험한 바닥' && f.src !== '보스의 돌진') blind++; } }
    ok(rest >= 2 && L.every((a) => acts.has(a)) && !blind, `${b} ${k + 1}단계: 45초에 ${rest}번 지치고 공격 ${acts.size}가지가 모두 나오며, 예고 없이 맞는 일이 없음`); });
  { let s = bout('dragon'), m = bossOf(s); m.hp = m.max * 0.51; s.cb.shots.push({ x: 9, y: 9, vx: 0, vy: 1, r: 0.4, dmg: 1, t: 99 }); hitFx(s, ctx, '기본 공격', m, m.max * 9, null); const kept = m.hp; s = structuredClone(advance(s, idle(1), ctx)); m = bossOf(s);
    ok(kept === m.max * 0.5 && m.mode === 'shift' && m.phase === 2 && s.fx.some((f) => f.k === 'shift') && !s.cb.shots.length, '아무리 세게 때려도 변신을 건너뛰지 않고, 변신하면 탄이 사라짐');
    const h = m.hp; hitFx(s, ctx, '기본 공격', m, 999, null); ok(m.hp === h, '변신하는 동안은 다치지 않음'); let n = 0, warned = false; while (bossOf(s).mode === 'shift' && n++ < 200) { warned ||= s.cb.tele.length > 0; s = advance(s, idle(1), ctx); } ok(Math.abs(n * ctx.dt - coef['bos.shift_s']) < 0.2 && warned, `변신은 ${(n * ctx.dt).toFixed(1)}초, 끝에 둘레가 터질 것을 먼저 보임`); }
}
// ───────── 간발의 회피와 과부하(EDG) ─────────
{
  const roll = { x: 1, y: 0, ax: 1, ay: 0, auto: true, dodge: true }, base = () => { const s = structuredClone(step(begin(5), { t: 'quick', tier: 1 }, ctx)); const m = makeMob(s, ctx, '추격', 1, null, 3, 0, {}); m.mode = 'windup'; m.timer = 30; m.act = '할퀴기'; m.hp = m.max = 1e6; s.cb.mobs = [m]; s.runner.x = s.runner.y = 0; return s; };
  const put = (s, t) => { s.cb.tele = [{ id: 1, kind: 'circle', x: 0, y: 0, r: 2, t, T: 20, dmg: 10, src: s.cb.mobs[0].id }]; return s; }, w = Math.round(coef['edg.window_s'] / ctx.dt);
  let s = structuredClone(advance(put(base(), w - 1), [roll], ctx)); ok(s.fx.some((f) => f.k === 'edge') && s.run.slow > 0 && s.run.rage >= coef['edg.gain_edge'] && s.cb.mobs[0].mode === 'tired' && s.cb.mobs[0].hp < 1e6 && !s.cb.tele.length, '맞기 직전에 구르면 느려지고 반격이 터지고 하던 공격이 끊김');
  { const t0 = s.run.time, x0 = s.runner.x, q = advance(s, Array(20).fill({ x: 0, y: 1, ax: 0, ay: 9, auto: false }), ctx); ok(q.run.time - t0 <= 6 && Math.hypot(q.runner.x - x0, q.runner.y) > 3, `느려진 1초 동안 남은 시간은 ${((q.run.time - t0) * ctx.dt).toFixed(2)}초만 가고 러너는 제 속도`); }
  let e = advance(put(base(), w + 8), [roll], ctx); ok(!e.fx.some((f) => f.k === 'edge') && !(e.run.slow > 0), '너무 일찍 구르면 간발이 아님'); e = advance(e, [...Array(8).fill({ x: 0, y: 0, ax: 1, ay: 0 }), roll], ctx); ok(e.runner.roll === 0, '그때는 바로 다시 구를 수 없음');
  s = base(); s.run.rage = 99; let z = advance(s, [{ x: 0, y: 0, ax: 1, ay: 0, burst: true }], ctx); ok(!(z.run.over > 0), '덜 차면 과부하가 나가지 않음');
  s = base(); s.run.rage = 100; s.equipped = []; const cd = skillCd(s, ctx, '기본 공격'); s.cb.shots = [{ x: 3, y: 3, vx: 0, vy: 0.1, r: 0.4, dmg: 1, t: 99 }]; z = advance(s, [{ x: 0, y: 0, ax: 1, ay: 0, burst: true }], ctx); ok(z.run.over > 0 && z.run.rage === 0 && !z.cb.shots.length && z.cb.mobs[0].hp < 1e6 && skillCd(z, ctx, '기본 공격') < cd * 0.5, '가득 차면 둘레가 터지고 탄이 사라지고 공격이 빨라짐');
  z = advance(z, Array(Math.ceil(coef['edg.over_s'] / ctx.dt) + 1).fill({ x: 0, y: 0, ax: 1, ay: 0 }), ctx); ok(!(z.run.over > 0) && skillCd(z, ctx, '기본 공격') === cd, '시간이 지나면 제자리로');
}
{
  const idle = (n) => Array(n).fill({ x: 0, y: 0 });
  { const run = () => JSON.stringify(advance(step(begin(9), { t: 'quick', tier: 2, boss: 'furnace' }, ctx), Array.from({ length: 1200 }, (_, i) => ({ x: Math.sign((i % 80) - 40) * 0.6, y: i < 100 ? 1 : 0, auto: true, cast: '기본 공격' })), ctx)); ok(run() === run(), '보스전도 같은 seed·입력이면 같은 결과'); }
}
{ // 안팎 크기(CTY-08)와 가는 길(SKL-18)
  const S = spotsOf(ctx), per = Object.values(S).map((L) => new Set(L.map((q) => q.b)).size), all = Object.values(S).flat(); ok(all.every((q) => ctx.city.buildings[q.b].area >= coef['rsh.area_m2']) && per.length === 5 && Math.max(...per) - Math.min(...per) <= 1, `문은 방이 들어갈 큰 건물에만 달리고 등급마다 고르게 나뉨(${per.join('·')}채)`);
  { const s = structuredClone(begin(3)), small = ctx.city.spots.find((q) => ctx.city.buildings[q[4]].area < 200); Object.assign(s.places.find((p) => p.kind === 'rush'), { b: small[4], x: small[0], y: small[1] }); const u = upgradeSave(s, ctx); ok(u.places.every((p) => all.some((q) => q.b === p.b)) && u.places.filter((p) => p.kind === 'rush').length === 5 * coef['rsh.doors'], '작은 건물에 켜져 있던 옛 저장의 문은 큰 건물로 옮겨 켜짐'); }
  { const s = structuredClone(begin(3)), J = coef.tables.jobs.filter((j) => j['종류'] === '기본'), j = J[2], acts = j['주 행동'].split('·'); s.grow = { ...(s.grow || {}), [acts[0]]: coef['skl.grow_unit'][acts[0]] * 1.5 }; const w = jobWay(s, ctx), me = w.list.find((q) => q.id === j['임시 직업']); ok(w.list.length === J.length && me.v > 0 && w.list[0].v >= me.v && w.list.every((q) => q.v >= 0 && q.v <= 1 && q.ups.length), `한 행동만큼 가는 길이 차고 가장 앞선 길이 먼저 나옴(${w.list[0].id} ${(w.list[0].v * 100).toFixed(0)}%)`); }
}
{ // 상자 장비 골라 받기(RSH-05)와 가방 한도·버리기(GER-14)
  const open = (n) => { let s = structuredClone(step(begin(7), { t: 'quick', tier: 1 }, ctx)); s.run.phase = 'loot'; s.cb.mobs = []; s.pity.drop = 99; [s.runner.x, s.runner.y] = [RUSH_ROOM.box[0], RUSH_ROOM.box[1] - 1.5]; s.chips = []; s.gear.bag = Array.from({ length: n }, (_, i) => ({ id: 'z' + i, slot: 'skin', grade: 0, up: 0, chips: [], lock: i === 0 })); return step(s, { t: 'box' }, ctx); };
  const s = open(0), d = s.ground.find((q) => q.box), got = step(s, { t: 'pick', id: d.id }, ctx), left = step(s, { t: 'leave' }, ctx), M = coef['ger.bag_max']; ok(s.run.reward.item && bagCount(s) === 0 && bagCount(got) === 1 && bagCount(left) === 0 && !left.ground.some((q) => q.box), '상자 장비는 저절로 들어오지 않고, 넣으면 들어오고 두고 나가면 없음');
  const f = open(M), fd = f.ground.find((q) => q.box), no = step(f, { t: 'pick', id: fd.id }, ctx), cut = step(no, { t: 'toss', ids: ['z0', 'z1', 'z2', f.gear.arm.id] }, ctx), yes = step(cut, { t: 'pick', id: fd.id }, ctx); ok(bagCount(no) === M && no.ground.some((q) => q.id === fd.id) && bagCount(cut) === M - 2 && cut.gear.arm && cut.gear.bag.some((p) => p.id === 'z0') && bagCount(yes) === M - 1 && bagCount(step(cut, { t: 'untoss' }, ctx)) === M && step(cut, { t: 'untoss' }, ctx).tossed === null && step(cut, { t: 'lockAll', ids: ['z3', 'z4'], on: true }, ctx).gear.bag.filter((p) => p.lock).length === 3, `가방이 ${M}개로 차면 줍지 못하고 바닥에 남으며, 버리면 주울 수 있음. 잠근 것과 낀 것은 안 버려지고, 버린 것은 되찾음`);
}
{ // 장비가 하는 일이 모두 있는지(GER-01·GER-13)와 따돌리기(SKL-15): 강화해도 달라지지 않거나 아무리 해도 자라지 않는 것이 없게
  const s = structuredClone(begin(3)), put = (slot, up, chipUp) => { const q = structuredClone(s); q.chips = [{ id: 'cx', attr: '열', grade: 1, up: chipUp }]; q.gear[slot].up = up; q.gear[slot].chips = ['cx']; return q; }, burn = (q) => { q = structuredClone(step(q, { t: 'quick', tier: 1 }, ctx)); const h = q.runner.hp; hurtRunner(q, ctx, 20, '열', '검사'); return h - q.runner.hp; };
  ok(maxMp(s, ctx) === 60 && maxMp(put('nerve', 5, 0), ctx) > 60, `신경을 강화하면 마나가 늚(${maxMp(s, ctx)} → ${maxMp(put('nerve', 5, 0), ctx)})`);
  ok(skillDamage(put('arm', 0, 5), ctx, '기본 공격') > skillDamage(put('arm', 0, 0), ctx, '기본 공격') && burn(put('skin', 0, 5)) < burn(put('skin', 0, 0)), '칩을 강화하면 팔에서는 더 세고 피부에서는 덜 아픔');
  ok(fitRatio(put('arm', 0, 5), ctx, 3) > fitRatio(put('arm', 0, 0), ctx, 3), '문 이름표도 칩의 세기를 셈함');
  const chase = (hit, tier) => { const q = structuredClone(step(begin(5), { t: 'quick', tier: 1 }, ctx)); q.grow ||= {}; q.grow['따돌리기'] = tier * coef['skl.grow_unit']['따돌리기']; const m = makeMob(q, ctx, '추격', 1, null, hit ? 1 : 9, 0, {}); Object.assign(m, { mode: 'dash', act: '되돌아 덮치기', step: 1, timer: 0.1, dx: hit ? -1 : 1, dy: 0, hitOnce: false, since: q.t, hp: 1e6, max: 1e6 }); q.cb.mobs = [m]; q.runner.x = q.runner.y = 0; q.runner.safe = 0; const z = advance(q, [{ x: 0, y: 0, ax: 1, ay: 0 }], ctx); return [(z.grow['따돌리기'] || 0) - q.grow['따돌리기'], z.cb.mobs[0].timer, z.cb.mobs[0].mode]; };
  const [miss, t0, mode] = chase(false, 0), [hit] = chase(true, 0), [, t5] = chase(false, 5); ok(miss === 1 && hit === 0 && mode === 'tired' && t5 > t0, `덤빈 추격이 헛치고 지치면 따돌린 것으로 세고(맞으면 안 셈), 자란 만큼 더 오래 지침(${t0} → ${t5} 틱)`);
}
{ // 구간 힌트(SKL-05): 정한 숙련에 이른 순간, 그 속성 지식이 없을 때만 한 번 알린다
  const up = (lv, know) => { const q = structuredClone(step(begin(5), { t: 'quick', tier: 1 }, ctx)); q.fx = []; q.chips = [{ id: 'cx', attr: '열', grade: 0, up: 0 }]; q.gear.arm.chips = ['cx']; q.skills = {}; for (const id of ['파동', '휩쓸기']) q.skills[id] = { level: lv, xp: xpNeed(ctx, lv) - 1, xpBy: {}, embodied: false, branch: null }; q.equipped = ['파동', '휩쓸기']; q.knowledge = know ? ['열#0'] : []; q.fired = { 파동: 1, 휩쓸기: 1 }; clearGroup(q, ctx, 1); return q; };
  const at = coef['skl.hint_levels'][0], h = (q) => q.fx.filter((f) => f.k === 'hint'), a = up(at - 1, false); ok(h(a).length === 1 && h(a)[0].attr === '열' && wantAttr(a, ctx, '파동') === '열' && !h(up(at - 1, true)).length && !h(up(at - 2, false)).length && !wantAttr(up(at - 2, false), ctx, '파동'), `숙련 ${at}단계에 이르면 모르는 속성의 지식을 얻으라고 한 번 알려 줌`);
}
{ // 시너지와 깊이 이해(SKL-06·SKL-10~12): 화면이 약속한 일이 정말 일어나는지
  const make = (know, chip, two) => { let q = structuredClone(step(begin(5), { t: 'quick', tier: 1 }, ctx)); q.skills = { ...q.skills, 파동: { level: 1, xp: 0, xpBy: {} }, 휩쓸기: { level: 1, xp: 0, xpBy: {} } }; q.equipped = ['파동', '휩쓸기']; q.chips = [{ id: 'cx', attr: chip, grade: 0, up: 0 }]; q.gear.arm.chips = ['cx']; q.knowledge = Array.from({ length: know }, (_, i) => '열#' + i); q.fired = { 파동: 2, ...(two ? { 휩쓸기: 1 } : {}) }; clearGroup(q, ctx, 1); return q; };
  const N = coef['knw.principle_n'], on = make(N, '열', true); ok(synergyOn(on, '열') && on.fx.some((f) => f.k === 'insight') && !make(N - 1, '열', true).insights?.length && !make(N, '전기', true).insights?.length && !make(N, '열', false).insights?.length, '지식을 모으고 그 칩으로 스킬 둘을 함께 써야만 시너지가 열림');
  const off = structuredClone(on); off.equipped = ['파동']; const heat = (q) => { q = structuredClone(q); const m = makeMob(q, ctx, '돌진', 1, '쇠 몸', 3, 0, {}); m.hp = m.max = 1e6; q.cb.mobs = [m]; hitFx(q, ctx, '파동', m, 5, '열'); return m.st.heat; }; ok(!synergyOn(off, '열') && Math.abs(heat(on) / heat(off) - coef['skl.synergy_mult']) < 0.01, `둘을 끼고 있으면 과열이 ${coef['skl.synergy_mult']}배 빨리 차고, 하나를 빼면 꺼짐`);
}
if (fail) process.exit(1);
