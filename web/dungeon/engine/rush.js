// 규칙부 — 싸움터 건물의 불 켜진 문(CTY-08)과 「90초 폭주」 한 판(RSH). 화면을 모른다(DGE-01).
// 존재 이유: 싸움은 건물 안에서만 하고 건물마다 노는 법이 다르다. 90초 폭주는 사방에서 밀려오는 몹을 90초 동안 쓸어버리는 맛 하나만 준다.
//   새 능력을 주지 않는다 — 30초마다 「내 스킬」 하나를 골라 이 방 안에서만 키우고, 나가면 원래대로다. 그래야 밖에서 키운 것이 여기서도 쓸모 있다.
// 바뀌는 정보: s.places(불 켜진 문 — 등급마다 rsh.doors 개), s.run(kind 'rush' 인 판: 지난 시간·봉인 수·키운 스킬·고를 카드·상자)
// 숫자는 ctx.C 의 rsh.*, 등급별 규칙은 docs/games/dungeon/modules/rsh.md. 몹·피해·봉인은 game.js 의 것을 그대로 쓴다.
import { rng, pickW, dsin, dcos, PI, len, makeLand, distMap } from './core.js';
import * as D from './data.js';
import { makeMob, sealMob, hurtRunner, note, standUp, landOf, maxHp, maxMp, clearGroup, dropPrize, fillRoad, startPoint, reachable, armPower, armChipPow, armAttr, attrFit, skillSlots, sealTotal, worn, castTrail, sec, tw, moveBody, toRunner, addTele, srcOf, blocked } from './game.js';
import { stageOf } from './stage.js';
import { lightBoss, inRoom, roomOf } from './boss.js';
import { edgeReset } from './edge.js';
import { penTick, penReset, penPick } from './pen.js';
import { MOVES, movesOpen, nextMove, packMove, clawAt, pounceAt, shootAt, aimRays, chargeAt, stompAt, bigAt, windupTick, dashTick } from './moves.js';

export const isRush = (s) => s.mode === 'rift' && s.run?.kind === 'rush';

// ───────── 불 켜진 문(CTY-08) ─────────
// 등급은 자리가 정한다: 시작 자리에서 멀수록 높다. 들어갈 수 있는 건물을 가까운 순서로 줄 세워 등급 수만큼 고르게 나눈다. 러너를 따라 강해지지 않는다
// 안이 들어갈 만큼 큰 건물(rsh.area_m2)만 쓴다. 왜: 13 m 짜리 건물로 들어가면 40 m 방이 나와 안팎이 딴 곳 같았다(사용자 2026-12-31 "건물 안으로 들어갔을 때 크기나 이런 게 너무 차이가 나서")
export function spotsOf(ctx) {
  if (ctx.cache.spots) return ctx.cache.spots;
  const R = reachable(ctx), B = ctx.city.buildings, near = new Map(), out = {}, L = [], [sx, sy] = startPoint(ctx);
  for (const [x, y, nx, ny, b] of ctx.city.spots) if (B[b].area >= ctx.C['rsh.area_m2'] && R.at(x + nx * 3, y + ny * 3) && [2, 2.5, 3].every((d) => !ctx.city.prop(x + nx * d, y + ny * d))) { L.push({ x, y, nx, ny, b }); near.set(b, Math.min(near.get(b) ?? Infinity, len(x - sx, y - sy))); }
  const rank = [...near.keys()].sort((a, b) => near.get(a) - near.get(b) || a - b), N = ctx.C['cty.tiers'];
  for (const q of L) (out[1 + Math.floor(rank.indexOf(q.b) * N / rank.length)] ||= []).push(q);
  return (ctx.cache.spots = out);
}
// 등급마다 문을 rsh.doors 개씩 켠다. 테스트 기간(rsh.test_open)에는 처음부터 큰 지도에 보인다(CTY-09). 하나를 끝내면 그 문이 꺼지고 같은 거리의 다른 건물에 켜진다. 첫 1등급 문은 시작 자리에서 가장 가까운 곳
export function lightDoors(s, ctx, not = -1) {
  if (!s.places) s.places = [];
  const [sx, sy] = startPoint(ctx), C = ctx.C;
  for (let tier = 1; tier <= C['cty.tiers']; tier++) while (s.places.filter((p) => p.kind === 'rush' && p.tier === tier).length < C['rsh.doors']) {
    const k = s.placeSeq = (s.placeSeq || 0) + 1;
    const can = (spotsOf(ctx)[tier] || []).filter((q) => s.places.every((p) => p.b !== q.b)), other = can.filter((q) => q.b !== not), all = other.length ? other : can, far = all.filter((q) => s.places.every((p) => len(p.x - q.x, p.y - q.y) >= C['rsh.gap_m'])), list = far.length ? far : all;
    if (!list.length) break;
    const q = k === 1 ? list.reduce((a, b) => (len(b.x - sx, b.y - sy) < len(a.x - sx, a.y - sy) ? b : a)) : list[Math.floor(rng(s.seed, 'spawn', 'place', k) * list.length)];
    const type = D.RIFT_TYPES[ctx.city.buildings[q.b].use] || D.RIFT_TYPES._;
    s.places.push({ id: 'd' + k, kind: 'rush', ...q, tier, attr: type.attr, trait: type.trait, found: false, fails: 0 });
  }
  if (C['rsh.test_open']) for (const p of s.places) p.found = true;
  s.places.sort((a, b) => a.tier - b.tier);
}
export const doorFront = (p, d = 2) => [p.x + p.nx * d, p.y + p.ny * d];   // 문 앞에 서는 자리
export const atDoor = (s, ctx, p) => { const [x, y] = doorFront(p); return len(x - s.runner.x, y - s.runner.y) <= ctx.C['rsh.enter_r']; };
// 문으로 걸어 들어가는 중인 문: 벽에 닿을 만큼 가까이에서 문 쪽으로 걸을 때만. 앞을 지나가기만 하면 들어가지 않는다
export const walkIn = (s, sx, sy) => { const R = s.runner, l = len(sx, sy); return l < 0.05 ? null : s.places.find((p) => { const x = R.x - p.x, y = R.y - p.y, d = x * p.nx + y * p.ny; return d > -0.5 && d < 1.6 && Math.abs(x * p.ny - y * p.nx) < 1.2 && (sx * p.nx + sy * p.ny) / l < -0.7; }); };
// 나에게 맞는지(문 앞 이름표): 팔 강도와 스킬 수·체력을 그 등급에 필요한 힘(rsh.need — 화면 없는 실행기로 잰 값)과 견준다. 막지는 않는다 — 벅찬 곳에 들어가 보는 것도 고르는 것
// 문을 함께 주면(p) 그 건물 몹의 성질을 알 때 팔 칩의 상성까지 본다(CBT-12). 모르는 성질은 말하지 않는다(KNW-07)
export const knownTrait = (s, trait) => !!trait && s.traitSeen.some((k) => k.startsWith(trait + ' '));
export const chipFit = (s, p) => (p && knownTrait(s, p.trait) ? attrFit(armAttr(s), p.trait) : 0);
export function fitRatio(s, ctx, tier, p) {
  const C = ctx.C, sk = worn(s).reduce((a, id) => a + 1 + C['skl.power_per_level'] * (s.skills[id]?.level || 0), 0), attr = armAttr(s), know = attr && s.knowledge.some((k) => k.startsWith(attr + '#')) ? C['knw.bonus'] : 1;   // 스킬은 숙련까지 본다. 예전에는 개수만 세어 끝까지 익힌 러너에게도 벅차다고 했다
  const power = armPower(s, ctx) * armChipPow(s, ctx) / C['ger.base_power']['팔'] * (1 + C['rsh.fit_skill'] * sk) * know * maxHp(s, ctx) / C['cbt.player_hp'];
  const f = chipFit(s, p); return power * (f ? C['rsh.fit_attr'][f > 0 ? 1 : 0] : 1) / C['rsh.need'][tier - 1];
}
export function fitOf(s, ctx, tier, p) {
  const C = ctx.C, r = fitRatio(s, ctx, tier, p);
  return r < C['rsh.fit'][0] ? '벅참' : r > C['rsh.fit'][1] ? '여유' : '알맞음';
}

// ───────── 방(RSH-02) ─────────
// 늘 같은 모양이라 state 에 넣지 않는다. 가운데가 (0, 0), 기둥 넷, 몹이 들어오는 문 넷(북·남·서·동)
// 크기는 문이 달리는 건물(rsh.area_m2 이상)의 속과 비슷하게 잡는다
export const RUSH_ROOM = { w: 32, h: 22, n: 64, pillars: [[-8, -5], [8, -5], [-8, 5], [8, 5]], pillarR: 1, gates: [[0, 11, 1, 0], [0, -11, 1, 0], [-16, 0, 0, 1], [16, 0, 0, 1]], box: [0, 3.2],
  // 벽에 붙은 물건: [그림 이름, x, y, 높이, 돌린 90도 수, 막는 칸 x0, y0, x1, y1]. 그림(place.js)과 막는 자리가 어긋나지 않게 한 표를 같이 쓴다
  props: [['vending', -13, 10.4, 2, 3, -14, 10, -11, 11], ['vending', -11.7, 10.4, 2, 3], ['vending', 11.7, 10.4, 2, 3, 11, 10, 14, 11], ['vending', 13, 10.4, 2, 3],
    ['bench', -15.4, -6, 0.8, 0, -16, -7, -15, -5], ['bench', 15.4, 6, 0.8, 0, 15, 5, 16, 7], ['barrier', -11, -10.4, 0.9, 0, -12, -11, -10, -10], ['barrier', 11, -10.4, 0.9, 0, 10, -11, 12, -10], ['bags2', -15, 8, 0.9, 0, -16, 7, -14, 9]],
  // 큰 설비가 막는 칸 [x0, y0, x1, y1](RSH-12). 무엇이 서는지는 건물마다 다르고(roomset.js) 자리는 같다. 문 앞과 가운데는 비운다
  slots: [[-16, 9, -14, 11], [14, 9, 16, 11], [-8, 10, -5, 11], [5, 10, 8, 11], [-16, -11, -14, -9], [14, -11, 16, -9], [-7, -11, -4, -10], [4, -11, 7, -10], [-16, 3, -15, 6], [15, -6, 16, -3]] };
export const rushPlan = (ctx) => (ctx.cache.rushPlan ||= roomPlan(RUSH_ROOM));
export function roomPlan(room) {             // 방 하나의 걸을 수 있는 땅과 거리 지도(폭주 방·보스 방)
  const { w, h, n, pillars, pillarR: r } = room, g = new Int32Array(n * n).fill(1), put = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[(y + n / 2) * n + x + n / 2] = v; };
  put(-w / 2, -h / 2, w / 2, h / 2, 0); for (const [x, y] of pillars) put(x - r, y - r, x + r, y + r, 1);
  for (const [, , , , , x0, y0, x1, y1] of room.props) if (x0 !== undefined) put(x0, y0, x1, y1, 1);
  for (const q of room.slots) put(...q, 1);
  const land = makeLand(g, n, -n / 2, -n / 2), at = distMap(land, 0, 0);
  return { cx: 0, cy: 0, w: n / 2, land, from: at, back: at, boss: [0, 0], front: [0, 0], homes: [], length: 0 };
}

// ───────── 한 판(RSH-01) ─────────
export function startRush(s, ctx, p) {
  const [fx, fy] = doorFront(p, 3);
  s.runner.fieldX = fx; s.runner.fieldY = fy;
  s.run = { kind: 'rush', rift: p.id, place: p.id, x: 0, y: 0, tier: p.tier, attr: p.attr, trait: p.trait, type: '90초 폭주', groups: [], dead: false, deaths: 0, reward: null, out: [p.nx, p.ny] };   // out: 나올 때 보는 쪽(문을 등지고 길 쪽)
  s.quick = p.tier;   // 등급 고르는 창이 마지막에 한 등급을 골라 둔 채 뜨게(CTY-09)
  s.mode = 'rift'; restartRush(s, ctx);
  note(s, 'rushStart', { tier: p.tier });
}
export function restartRush(s, ctx) {        // 바로 다시: 이 판의 봉인 수와 키운 스킬만 처음으로. 숙련·행동 기록은 그대로(RSH-05)
  s.ground = s.ground.filter((d) => d.where !== 'rift');
  Object.assign(s.run, { phase: 'fight', time: 0, due: ctx.C['rsh.first'], born: 0, packs: 0, gate: -1, at: [0, 0], v: [0, 0], seals: 0, grown: {}, cards: null, trail: 0, opened: false, startT: s.t, atBoss: false }); penReset(s.run); edgeReset(s);
  standUp(s, ctx, 0, 0);
}
export const rushLeft = (s, ctx) => Math.max(0, ctx.C['rsh.time_s'] - s.run.time * ctx.dt);
const third = (s, ctx) => Math.min(2, Math.floor(s.run.time * ctx.dt / ctx.C['rsh.pick_s']));   // 0·1·2 = 처음·가운데·끝 30초
// 몹 섞임을 등급만큼 앞당긴다(RSH-04). 왜: 어느 등급이든 처음 20초는 한 대도 맞지 않고 그 시간의 30%는 곁에 몹이 없었다. 수를 늘리면 안 보이므로(사용자 2026-12-23 "너무 많으니까 제대로 안 보이네") 까다로운 몹이 일찍 나오게 한다
const mixAt = (s, ctx) => Math.min(2, Math.floor((s.run.time * ctx.dt + ctx.C['rsh.mix_early'][s.run.tier - 1]) / ctx.C['rsh.pick_s']));
// 바닥 바깥쪽 위험한 띠의 너비(5등급부터, RSH-04)
export const rushEdge = (s, ctx) => (s.run.tier >= ctx.C['rsh.edge_tier'] && s.run.phase !== 'loot' ? ctx.C['rsh.edge_m'][third(s, ctx)] : 0);

export function rushTick(s, ctx, moved) {
  const C = ctx.C, run = s.run, R = s.runner;
  if (run.phase !== 'fight') return;
  run.time++;
  const k = third(s, ctx), T = run.time * ctx.dt;
  if (T >= C['rsh.time_s']) return endRush(s, ctx);
  const deal = C['rsh.pick_at'].findIndex((q) => run.time === sec(ctx, q));
  if (deal >= 0) { clearGroup(s, ctx, run.tier); run.cards = dealCards(s, ctx, deal); run.phase = 'pick'; note(s, 'rushPick'); return; }
  if (penTick(s, ctx, moved)) return;   // 가두기와 이어지는 스킬(SKL-17)
  run.v = [run.v[0] * 0.8 + (R.x - run.at[0]) / ctx.dt * 0.2, run.v[1] * 0.8 + (R.y - run.at[1]) / ctx.dt * 0.2]; run.at = [R.x, R.y];   // 러너가 가는 쪽(추격이 앞지르는 데 쓴다)
  // 몹: 같은 몹끼리 한 떼로, 앞 떼와 다른 문에서. 들어오는 빠르기는 시간에 따라 고르게 는다. 다 치웠으면 다음 떼가 서둘러 온다
  const q = T / C['rsh.pick_s'], rate = C['rsh.rate'][k] + (C['rsh.rate'][k + 1] - C['rsh.rate'][k]) * (q - k), type = pickW(D.RUSH_MIX[mixAt(s, ctx)], rng(s.seed, 'mob', run.rift, run.deaths, 'type', run.packs)), n = C['rsh.pack'][type];
  run.due = Math.min(run.due + rate * ctx.dt * (s.cb.mobs.length > C['rsh.thin'] ? 1 : C['rsh.hurry']), Math.max(n, 1) + 1);
  // 사방 몰이(RSH-09): 잠깐 숨을 고른 뒤 네 문에서 약한 무리가 한꺼번에 밀려온다. 이 앞뒤로는 다른 떼가 들어오지 않는다
  const wave = C['rsh.surge_at'].findIndex((q) => T >= q - C['rsh.surge_calm'] && T < q + 1), calm = wave >= 0;
  if (calm && run.time === sec(ctx, C['rsh.surge_at'][wave] - C['rsh.surge_warn'])) note(s, 'surgeWarn');
  if (calm && run.time === sec(ctx, C['rsh.surge_at'][wave])) {
    const each = Math.min(C['rsh.surge_n'][wave], Math.floor((C['rsh.cap'][k] - s.cb.mobs.length) / 4));
    for (let g = 0; g < 4 && each > 0; g++) { run.gate = g; run.packs++; for (let i = 0; i < each; i++) { const m = spawn(s, ctx, '무리', i); m.hp = m.max = m.max * C['rsh.surge_hp']; } }
    note(s, 'surge', { n: each * 4 });
  }
  if (!calm && run.due >= n && s.cb.mobs.length + n <= C['rsh.cap'][k]) {
    run.due -= n; run.packs++; run.gate = (run.gate + 1 + Math.floor(rng(s.seed, 'mob', run.rift, run.deaths, 'gate', run.packs) * 3) + 4) % 4;
    for (let i = 0; i < n; i++) spawn(s, ctx, type, i);
    const g = RUSH_ROOM.gates[run.gate]; note(s, 'pack', { x: g[0] * 0.93, y: g[1] * 0.92, type, n });
  }
  if (run.tier >= C['rsh.elite_tier'] && C['rsh.elite_at'].some((q) => run.time === sec(ctx, q))) { const m = spawn(s, ctx, '추격', 0, true); note(s, 'elite', { type: m.type }); }
  // 위험한 바닥(5등급부터): 반 초마다 최대 체력의 몫만큼. 구르는 동안은 지나갈 수 있다
  const e = rushEdge(s, ctx), H = RUSH_ROOM;
  if (e && run.time % sec(ctx, 0.5) === 0 && R.roll <= 0 && (Math.abs(R.x) > H.w / 2 - e || Math.abs(R.y) > H.h / 2 - e)) hurtRunner(s, ctx, maxHp(s, ctx) * C['rsh.edge_hit'], null, '위험한 바닥');
  // 키운 장판 스킬: 밟은 자리마다 남는다
  run.trail += moved;
  if (run.trail >= C['rsh.trail_m']) { run.trail = 0; for (const id of worn(s)) if (ctx.skills[id]['모양'] === '장판' && grown(s, id, '크게')) castTrail(s, ctx, id); }
}
function spawn(s, ctx, type, nth, elite = false) {   // nth = 한 떼에서 몇 번째
  const C = ctx.C, run = s.run, i = run.born++, g = RUSH_ROOM.gates[Math.max(0, run.gate)], w = ((nth * 2 + 1) / (elite ? 1 : C['rsh.pack'][type]) - 1) * 2;
  const x = g[0] * 0.95 + g[2] * (elite ? 0 : w), y = g[1] * 0.94 + g[3] * (elite ? 0 : w), trait = run.trait || D.TRAITS[Math.floor(rng(s.seed, 'mob', run.rift, i, 'trait') * D.TRAITS.length)];
  const m = makeMob(s, ctx, type, run.tier, trait, x, y, { attr: run.attr, elite });
  m.hp = m.max = m.max * (elite ? C['rsh.elite_hp'] : C['rsh.mob_hp']); m.dmg *= elite ? 1 : C['rsh.mob_dmg']; m.mode = 'chase'; m.cd = Math.floor(m.cdMax / 2); m.pack = run.packs; m.nth = nth; m.away = 0;
  s.cb.mobs.push(m); return m;
}

// ───────── 몹마다 다른 움직임(RSH-07) ─────────
// 왜: 모두 곧장 달려오면 어디로 피해도 같아서 재미가 없었다(사용자 2026-12-23 "몹들이 따라오는 패턴이 너무 똑같아서 재미없고, 그 패턴이 몹들이 각각 달라야 되거든").
//   몹마다 대답이 하나씩 다르다 — 무리: 덤비기 직전에 빠져나가거나 한꺼번에 쓸기, 추격: 방향을 꺾기, 원거리: 겨누는 동안 옆으로 걷거나 먼저 치기, 돌진: 줄 밖으로 나가 지친 틈을 치기, 엘리트: 내려치기 전에 물러나기
// 무작위 없이 들어온 순서(pack·nth)로만 갈리므로 같은 seed 는 늘 같은 판이다
export function rushMob(s, ctx, m, d, ux, uy, spd, hidden) {
  const C = ctx.C, R = s.runner, dt = ctx.dt, T = s.run.time * dt, side = (m.pack + m.nth) % 2 ? 1 : -1, land = landOf(s, ctx), H = RUSH_ROOM;
  const go = (tx, ty, q) => {   // 그 자리 쪽으로. 방 밖이나 기둥 속이면 길 찾기로 돌아간다
    tx = Math.max(1 - H.w / 2, Math.min(H.w / 2 - 1, tx)); ty = Math.max(1 - H.h / 2, Math.min(H.h / 2 - 1, ty));
    const dx = tx - m.x, dy = ty - m.y, l = len(dx, dy); if (l < 0.1) return; const f = land.clear(m.x, m.y, tx, ty, C['cbt.wall_r']) ? [dx / l, dy / l] : toRunner(s, ctx, m), n = Math.min(l, spd * q); moveBody(s, ctx, m, f[0] * n, f[1] * n, m.r);
  };
  const around = (r, q) => {    // 거리를 두고 옆으로 돈다. 벽이나 기둥에 막히면 도는 쪽을 바꾼다
    const w = m.turn || side, k = Math.max(-1, Math.min(1, (d - r) / 2)), x = m.x, y = m.y, vx = ux * k - uy * w * (1 - Math.abs(k) * 0.6), vy = uy * k + ux * w * (1 - Math.abs(k) * 0.6), l = len(vx, vy) || 1;
    moveBody(s, ctx, m, vx / l * spd * q, vy / l * spd * q, m.r); if (len(m.x - x, m.y - y) < spd * q * 0.4) m.turn = -w;
  };
  // 덤빌 차례: 한꺼번에 덤비는 수를 묶어 예고가 겹치지 않게 한다. 예고 없이 닿기만 해서 아픈 몹은 없다(RSH-10)
  const busy = () => s.cb.mobs.filter((q) => (q.mode === 'windup' || q.mode === 'aim' || q.mode === 'dash') && !q.elite && !q.weak), herd = (L) => L.some((q) => q.type === '무리' && q.act !== '물기');
  const turn1 = () => { const L = busy(); return !herd(L) && L.length < C['rsh.at_once'][third(s, ctx)]; }, alone = () => busy().length <= third(s, ctx);   // 떼로 덤비는 동안은 다른 몹이 끼어들지 않고, 떼는 덤비는 몹이 거의 없을 때만 나선다
  if (m.mode === 'caught') return;   // 울타리에 갇혔다: 풀릴 때까지 아무것도 못 한다(SKL-17)
  if (m.mode === 'tired') { if (--m.timer <= 0) m.mode = 'chase'; return; }
  if (m.mode === 'dash') return dashTick(s, ctx, m);
  if (m.mode === 'windup') return windupTick(s, ctx, m);
  if (m.mode === 'aim') {
    if (m.timer > sec(ctx, C['rsh.shooter']['굳힘 초'])) { m.dx = ux; m.dy = uy; }   // 쏘기 조금 전부터는 방향을 굳힌다 — 그때 옆으로 걸으면 빗나간다
    if (--m.timer <= 0) { m.step++; if (m.act === '쏘기' && m.step < C['rsh.shooter']['연발']) m.timer = sec(ctx, C['rsh.shooter']['연발 사이 초']); else { m.mode = 'chase'; m.cd = m.cdMax; } note(s, 'fire', { id: m.id, x: m.x, y: m.y, dx: m.dx, dy: m.dy, act: m.act }); for (const [x, y] of aimRays(m, ctx)) s.cb.shots.push({ x: m.x, y: m.y, vx: x * C['rsh.shot_speed'], vy: y * C['rsh.shot_speed'], r: C['cbt.shot_r'], dmg: m.dmg, attr: m.attr, act: m.act, t: sec(ctx, m.range * 1.5 / C['rsh.shot_speed']) }); }
    return;
  }
  if (hidden) return;
  const act = nextMove(s, ctx, m);   // 이번에 할 공격(RSH-11)
  if (m.elite) {                                 // 엘리트: 천천히 곧장 다가와 크게 친다
    const P = C['rsh.slam'];
    if (d < P['반경 m'] * (act === '십자 치기' ? 1.5 : 0.8) && m.cd <= 0) return bigAt(s, ctx, m, ux, uy, act);
    if (d > 1.8) go(R.x, R.y, 1); return;
  }
  if (m.type === '원거리') {
    const P = C['rsh.shooter'], see = !blocked(s, ctx, m.x, m.y, R.x, R.y);
    if (see && d <= m.range && m.cd <= 0 && turn1()) return shootAt(s, ctx, m, ux, uy, act);
    if (!see || d > P['거리 m'] + 4) go(R.x, R.y, 1.2); else around(P['거리 m'], P['도는 배']); return;
  }
  if (m.type === '돌진') {
    const P = C['rsh.charger'];
    if (act === '발 구르기' && m.cd <= 0) { if (d < C['rsh.stomp']['다가오는 m'] && turn1()) return stompAt(s, ctx, m); go(R.x, R.y, 1.5); return; }   // 바짝 다가와 발을 구른다
    if (d < m.range && m.cd <= 0 && turn1() && !blocked(s, ctx, m.x, m.y, R.x, R.y)) return chargeAt(s, ctx, m, ux, uy, act);
    if (d > m.range) go(R.x, R.y, 1.4); else around(P['거리 m'], P['도는 배']); return;
  }
  if (m.type === '추격') {                       // 추격: 러너가 가는 앞쪽 옆으로 돌아가다가 가까워지면 덮친다
    const P = C['rsh.hunter'];
    if (d < P['덮치는 m']) {   // 웅크렸다가 뛰어올라 내리꽂히거나, 줄을 긋고 달려들었다 되돌아온다. 비키면 잠깐 지친다
      if (act === '할퀴기' && m.cd <= 0) { if (d < C['rsh.claw']['다가오는 m'] && turn1()) return clawAt(s, ctx, m, ux, uy); go(R.x, R.y, 1.2); return; }
      if (m.cd <= 0 && turn1() && !blocked(s, ctx, m.x, m.y, R.x, R.y)) return pounceAt(s, ctx, m, d, ux, uy, act);
      around(P['덮치는 m'] - 0.6, 0.8); return;
    }
    const w = P['옆 m'] * side * Math.min(1, (d - P['덮치는 m']) / 5); go(R.x + s.run.v[0] * P['앞지름 초'] - uy * w, R.y + s.run.v[1] * P['앞지름 초'] + ux * w, 1.15); return;
  }
  // 무리: 한 떼가 박자를 맞춰 뛰다 멈추고, 뱀처럼 구불거리며 다가와 둘레에 벌려 선 뒤 한꺼번에 덤빈다
  const P = C['rsh.swarm'], beat = P['뛰는 초'] + P['쉬는 초'], b = (T + m.pack * 0.37) % beat, run = b < P['뛰는 초'], turn = Math.floor((T + m.pack * 0.37) / beat);
  if (m.away > 0) { m.away--; go(R.x - ux * 6, R.y - uy * 6, 1); return; }
  const how = MOVES['무리'][(m.pack + Math.floor(turn / 3)) % Math.min(3, movesOpen(s, ctx))], call = () => how !== '물기' && m.cd <= 0 && turn1() && alone() && !blocked(s, ctx, m.x, m.y, R.x, R.y) && packMove(s, ctx, m, how);   // 같은 떼는 같은 박자에 같은 것을 한다
  if (d > P['둘러싸는 m'] + 2.5) {
    if (how === '떼로 달리기' && d < C['rsh.pack_run']['부르는 m'] && call()) return;
    const w = dsin(T * 2.2 + m.pack * 1.7) * P['흔들 m'], l = Math.min(1, d / 10); go(R.x - uy * w * l * 2, R.y + ux * w * l * 2, run ? P['뛰는 배'] : 0.2); return; }
  if ((turn + m.pack) % 3 === 0 && run) {
    if (call()) return;
      // 세 박자에 한 번 덤빈다: 앞발을 들고 발밑에 작은 원을 채운 뒤 문다
    if (d > m.range + m.r + C['cbt.runner_r']) go(R.x, R.y, P['뛰는 배']); else if (m.cd <= 0 && turn1()) { m.act = '물기'; m.did = (m.did || 0) + 1; m.mode = 'windup'; m.timer = sec(ctx, P['무는 초']); addTele(s, ctx, { kind: 'circle', x: m.x + ux * 0.8, y: m.y + uy * 0.8, r: P['무는 m'], t: m.timer, dmg: m.dmg, attr: m.attr, src: m.id, by: srcOf(m) }); } return;
  }
  const a = m.pack * 2.4 + m.nth * 2 * PI / C['rsh.pack']['무리'] + T * 0.5 * side; go(R.x + dcos(a) * P['둘러싸는 m'], R.y + dsin(a) * P['둘러싸는 m'], run ? 1.2 : 0.3);
}
// 90초를 버팀: 남은 몹이 한꺼번에 봉인되고 가운데에 보상 상자가 생긴다. 이때 봉인된 몹은 행동 기록에 세지 않는다(가만히 버틴 것과 쓸어버린 것을 같게 치지 않게)
function endRush(s, ctx) {
  const run = s.run, left = s.cb.mobs.filter((m) => !m.sealed);
  note(s, 'rushEnd', { n: left.length, at: left.map((m) => [m.x, m.y]) });
  s.seals = sealTotal(s) + left.length; run.seals += left.length; run.phase = 'loot'; clearGroup(s, ctx, run.tier);
  s.cb.mobs = []; s.cb.shots = []; s.cb.tele = []; s.cb.areas = []; penReset(run); s.runner.st = { ...s.runner.st, wet: 0, shock: 0, stun: 0, off: 0, heat: 0, inf: 0 };
}
export const nearBox = (s, ctx) => inRoom(s) && s.run.phase === 'loot' && !s.run.opened && len(roomOf(s).box[0] - s.runner.x, roomOf(s).box[1] - s.runner.y) <= ctx.C['fld.pick_r'];
// 보상 상자(RSH-05): 재화·재료, 장비는 운 보정과 함께. 이 문은 꺼지고 다른 건물에 켜진다
export function openRushBox(s, ctx) {
  const C = ctx.C, run = s.run, p = s.places.find((q) => q.id === run.place), attr = run.attr || D.ATTRS[Math.floor(rng(s.seed, 'drop', run.rift, 'mat') * 4)];
  const rw = { credit: Math.round(C['rsh.credit'] * tw(ctx, run.tier)), mat: C['rsh.mat'][run.tier - 1], attr, item: null, seals: run.seals, best: !!s.bests?.[run.tier] && run.seals > s.bests[run.tier] };   // 신기록은 같은 등급끼리 견준다
  s.credit += rw.credit; s.materials[attr] = (s.materials[attr] || 0) + rw.mat;
  if (rng(s.seed, 'drop', run.rift, run.tier, 'roll') < C['rft.drop_chance'] || s.pity.drop + 1 >= C['ger.pity']) { rw.item = dropPrize(s, ctx, run.tier, run.rift); s.pity.drop = 0; } else s.pity.drop += 1;
  s.zones.z0.purify = Math.min(100, s.zones.z0.purify + C['rsh.purify']);
  s.best = Math.max(s.best || 0, run.seals); s.bests = { ...s.bests, [run.tier]: Math.max(s.bests?.[run.tier] || 0, run.seals) };
  if (run.tier >= s.openTier && s.openTier < C['cty.tiers']) s.openTier = run.tier + 1;
  s.places = s.places.filter((q) => q !== p); lightDoors(s, ctx, p.b); rw.relit = s.places.some((q) => q.b === p.b); fillRoad(s, ctx); lightBoss(s, ctx);   // relit: 남은 건물이 없어 같은 건물에 다시 켜졌는지(CTY-08)
  run.opened = true; run.reward = rw; note(s, 'rushBox', rw);
}

// ───────── 이 안에서만 키우기(RSH-03) ─────────
// 카드 = 내 스킬 하나 + 키우는 법. 스킬이 셋 이상이면 서로 다른 스킬 셋을 「크게」, 모자라면 같은 스킬의 다른 키우기로 채운다
export const grown = (s, id, how) => (isRush(s) && s.run.grown[id]?.[how]) || 0;
function dealCards(s, ctx, k) {
  const own = ['기본 공격', ...s.equipped.slice(0, skillSlots(s, ctx)).filter(Boolean)].filter((id) => ctx.skills[id]['모양'] !== '덮어쓰기'), out = [], left = own.slice();
  if (left.length > 3) left.shift();                                   // 스킬이 넉넉하면 기본 공격은 빼고 고르게
  const mix = left.length >= 3 ? ['크게', '빠르게', '세게'] : ['크게', '크게'];   // 스킬이 셋 넘으면 서로 다른 스킬 셋에 서로 다른 셋을. 왜: 「크게」만 세 장이면 어느 스킬이냐만 남고, 그림도 셋이 같았다
  while (out.length < 3 && left.length) out.push({ id: left.splice(Math.floor(rng(s.seed, 'mob', s.run.rift, s.run.deaths, 'card', k, out.length) * left.length), 1)[0], how: mix[out.length] });
  for (const how of ['빠르게', '세게']) for (const id of own.slice().reverse()) if (out.length < 3) out.push({ id, how });
  return out;
}
export function pickCard(s, ctx, i) {
  if (s.run.cards[i].node) return penPick(s, s.run.cards[i].node);   // 가두기에서 이어지는 스킬(SKL-17): 나가도 남는다
  const c = s.run.cards[i], g = (s.run.grown[c.id] ||= {}), was = stageOf(s, ctx, '기본 공격');
  g[c.how] = (g[c.how] || 0) + 1; s.run.cards = null; s.run.phase = 'fight'; s.runner.cds = {}; s.runner.mp = maxMp(s, ctx);
  note(s, 'rushGrow', { id: c.id, how: c.how, n: g[c.how], stage: stageOf(s, ctx, c.id), was, hand: stageOf(s, ctx, '기본 공격') });
  if (c.id !== '기본 공격') s.run.show = c.id;   // 다시 시작하자마자 고른 스킬이 한 번 저절로 나간다 — 무엇이 달라졌는지 눈으로 본다(RSH-03)
}
// 키운 만큼: 둘레·밀침 = 도는 범위, 관통 = 갈래, 한 명 = 맞은 자리에서 터짐, 장판 = 밟은 자리마다(두 번째부터 넓게). 세게·빠르게는 모양과 상관없음
// 「빠르게·세게」 한 장의 값. 스킬은 기본 공격보다 드물게 나가므로 한 장이 더 크다. 왜: 같은 값이면 스킬에 붙은 두 카드는 「크게」의 절반도 못 해 고를 까닭이 없었다
export const growStep = (ctx, id) => { const q = id === '기본 공격' ? 0 : 1; return { dmg: ctx.C['rsh.grow_dmg'][q], cd: ctx.C['rsh.grow_cd'][q] }; };
export function growMod(s, ctx, id) {
  if (!isRush(s) || !s.run.grown[id]) return null;
  const C = ctx.C, sh = ctx.skills[id]['모양'], b = growStep(ctx, id), n = grown(s, id, '크게'), W = (q) => (q > 0 ? C['rsh.grow_wide'] * C['rsh.grow_more'] ** (q - 1) : 1);
  return { dmg: 1 + b.dmg * grown(s, id, '세게'), cd: b.cd ** grown(s, id, '빠르게'), wide: sh === '둘레' || sh === '밀침' ? W(n) : sh === '장판' ? W(n - 1) : 1,
    rays: sh === '관통' ? 1 + 2 * n : 1, burst: sh === '한 명' ? C['rsh.burst_r'] * (n > 0 ? C['rsh.grow_more'] ** (n - 1) : 0) : 0 };
}
export function raysOf(ux, uy, n) {          // 조준 쪽을 가운데로 부채꼴 n 갈래(한 갈래 사이 20°)
  return Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * PI / 9, c = dcos(a), q = dsin(a); return [ux * c - uy * q, ux * q + uy * c]; });
}
