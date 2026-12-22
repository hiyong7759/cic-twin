// 규칙부 — 싸움터 건물의 불 켜진 문(CTY-08)과 「90초 폭주」 한 판(RSH). 화면을 모른다(DGE-01).
// 존재 이유: 싸움은 건물 안에서만 하고 건물마다 노는 법이 다르다. 90초 폭주는 사방에서 밀려오는 몹을 90초 동안 쓸어버리는 맛 하나만 준다.
//   새 능력을 주지 않는다 — 30초마다 「내 스킬」 하나를 골라 이 방 안에서만 키우고, 나가면 원래대로다. 그래야 밖에서 키운 것이 여기서도 쓸모 있다.
// 바뀌는 정보: s.places(불 켜진 문 — 등급마다 rsh.doors 개), s.run(kind 'rush' 인 판: 지난 시간·봉인 수·키운 스킬·고를 카드·상자)
// 숫자는 ctx.C 의 rsh.*, 등급별 규칙은 docs/games/dungeon/modules/rsh.md. 몹·피해·봉인은 game.js 의 것을 그대로 쓴다.
import { rng, pickW, dsin, dcos, PI, len, makeLand, distMap } from './core.js';
import * as D from './data.js';
import { makeMob, sealMob, hurtRunner, note, standUp, landOf, maxHp, maxMp, clearGroup, dropItem, fillRoad, startPoint, reachable, armPower, skillSlots, castTrail, sec, tw } from './game.js';

export const isRush = (s) => s.mode === 'rift' && s.run?.kind === 'rush';

// ───────── 불 켜진 문(CTY-08) ─────────
// 등급은 자리가 정한다: 시작 자리에서 멀수록 높다(rsh.ring_m 마다 한 등급). 러너를 따라 강해지지 않는다
const tierAt = (ctx, x, y) => { const [sx, sy] = startPoint(ctx); return Math.min(ctx.C['cty.tiers'], 1 + Math.floor(len(x - sx, y - sy) / ctx.C['rsh.ring_m'])); };
function spotsOf(ctx) {
  if (ctx.cache.spots) return ctx.cache.spots;
  const R = reachable(ctx), B = ctx.city.buildings, out = {};
  for (const [x, y, nx, ny, b] of ctx.city.spots) if (B[b].area >= ctx.C['rsh.area_m2'] && R.at(x + nx * 3, y + ny * 3) && [2, 2.5, 3].every((d) => !ctx.city.prop(x + nx * d, y + ny * d))) (out[tierAt(ctx, x, y)] ||= []).push({ x, y, nx, ny, b });
  return (ctx.cache.spots = out);
}
// 등급마다 문을 rsh.doors 개씩 켠다. 테스트 기간(rsh.test_open)에는 처음부터 큰 지도에 보인다(CTY-09). 하나를 끝내면 그 문이 꺼지고 같은 거리의 다른 건물에 켜진다. 첫 1등급 문은 시작 자리에서 가장 가까운 곳
export function lightDoors(s, ctx, not = -1) {
  if (!s.places) s.places = [];
  const [sx, sy] = startPoint(ctx), C = ctx.C;
  for (let tier = 1; tier <= C['cty.tiers']; tier++) while (s.places.filter((p) => p.tier === tier).length < C['rsh.doors']) {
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
export function fitRatio(s, ctx, tier) {
  const C = ctx.C, power = armPower(s, ctx) / C['ger.base_power']['팔'] * (1 + C['rsh.fit_skill'] * s.equipped.length) * maxHp(s, ctx) / C['cbt.player_hp'];
  return power / C['rsh.need'][tier - 1];
}
export function fitOf(s, ctx, tier) {
  const C = ctx.C, r = fitRatio(s, ctx, tier);
  return r < C['rsh.fit'][0] ? '벅참' : r > C['rsh.fit'][1] ? '여유' : '알맞음';
}

// ───────── 방(RSH-02) ─────────
// 늘 같은 모양이라 state 에 넣지 않는다. 가운데가 (0, 0), 기둥 넷, 몹이 들어오는 문 넷(북·남·서·동)
export const RUSH_ROOM = { w: 40, h: 28, n: 64, pillars: [[-10, -6], [10, -6], [-10, 6], [10, 6]], pillarR: 1, gates: [[0, 14, 1, 0], [0, -14, 1, 0], [-20, 0, 0, 1], [20, 0, 0, 1]], box: [0, 3.6],
  // 벽에 붙은 물건: [그림 이름, x, y, 높이, 돌린 90도 수, 막는 칸 x0, y0, x1, y1]. 그림(place.js)과 막는 자리가 어긋나지 않게 한 표를 같이 쓴다
  props: [['vending', -17, 13.4, 2, 3, -18, 13, -15, 14], ['vending', -15.7, 13.4, 2, 3], ['vending', 15.7, 13.4, 2, 3, 15, 13, 18, 14], ['vending', 17, 13.4, 2, 3],
    ['bench', -19.4, -8, 0.8, 0, -20, -9, -19, -7], ['bench', 19.4, 8, 0.8, 0, 19, 7, 20, 9], ['barrier', -15, -13.4, 0.9, 0, -16, -14, -14, -13], ['barrier', 14, -13.4, 0.9, 0, 13, -14, 15, -13], ['bags2', -19, 10, 0.9, 0, -20, 9, -18, 11]] };
export function rushPlan(ctx) {
  if (ctx.cache.rushPlan) return ctx.cache.rushPlan;
  const { w, h, n, pillars, pillarR: r } = RUSH_ROOM, g = new Int32Array(n * n).fill(1), put = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[(y + n / 2) * n + x + n / 2] = v; };
  put(-w / 2, -h / 2, w / 2, h / 2, 0); for (const [x, y] of pillars) put(x - r, y - r, x + r, y + r, 1);
  for (const [, , , , , x0, y0, x1, y1] of RUSH_ROOM.props) if (x0 !== undefined) put(x0, y0, x1, y1, 1);
  const land = makeLand(g, n, -n / 2, -n / 2), at = distMap(land, 0, 0);
  return (ctx.cache.rushPlan = { cx: 0, cy: 0, w: n / 2, land, from: at, back: at, boss: [0, 0], front: [0, 0], homes: [], length: 0 });
}

// ───────── 한 판(RSH-01) ─────────
export function startRush(s, ctx, p) {
  const [fx, fy] = doorFront(p, 3);
  s.runner.fieldX = fx; s.runner.fieldY = fy;
  s.run = { kind: 'rush', rift: p.id, place: p.id, x: 0, y: 0, tier: p.tier, attr: p.attr, trait: p.trait, type: '90초 폭주', groups: [], dead: false, deaths: 0, reward: null };
  s.mode = 'rift'; restartRush(s, ctx);
  note(s, 'rushStart', { tier: p.tier });
}
export function restartRush(s, ctx) {        // 바로 다시: 이 판의 봉인 수와 키운 스킬만 처음으로. 숙련·행동 기록은 그대로(RSH-05)
  s.ground = s.ground.filter((d) => d.where !== 'rift');
  Object.assign(s.run, { phase: 'fight', time: 0, due: 0, born: 0, seals: 0, grown: {}, cards: null, trail: 0, opened: false, startT: s.t, atBoss: false });
  standUp(s, ctx, 0, 0);
}
export const rushLeft = (s, ctx) => Math.max(0, ctx.C['rsh.time_s'] - s.run.time * ctx.dt);
const third = (s, ctx) => Math.min(2, Math.floor(s.run.time * ctx.dt / ctx.C['rsh.pick_s']));   // 0·1·2 = 처음·가운데·끝 30초
// 바닥 바깥쪽 위험한 띠의 너비(5등급부터, RSH-04)
export const rushEdge = (s, ctx) => (s.run.tier >= ctx.C['rsh.edge_tier'] && s.run.phase !== 'loot' ? ctx.C['rsh.edge_m'][third(s, ctx)] : 0);

export function rushTick(s, ctx, moved) {
  const C = ctx.C, run = s.run, R = s.runner;
  if (run.phase !== 'fight') return;
  run.time++;
  const k = third(s, ctx), T = run.time * ctx.dt;
  if (T >= C['rsh.time_s']) return endRush(s, ctx);
  if (run.time % sec(ctx, C['rsh.pick_s']) === 0) { clearGroup(s, ctx, run.tier); run.cards = dealCards(s, ctx, k); run.phase = 'pick'; note(s, 'rushPick'); return; }
  // 몹: 한 문에서 rsh.pack 마리씩, 문을 돌아가며. 살아 있는 수는 rsh.cap 까지
  run.due += C['rsh.rate'][k] * ctx.dt;
  while (run.due >= 1) { run.due -= 1; if (s.cb.mobs.length < C['rsh.cap']) spawn(s, ctx, pickW(D.RUSH_MIX[k], rng(s.seed, 'mob', run.rift, run.deaths, 'type', run.born)), k); }
  if (run.tier >= C['rsh.elite_tier'] && C['rsh.elite_at'].some((q) => run.time === sec(ctx, q))) { const m = spawn(s, ctx, '추격', k, true); note(s, 'elite', { type: m.type }); }
  // 위험한 바닥(5등급부터): 반 초마다 최대 체력의 몫만큼. 구르는 동안은 지나갈 수 있다
  const e = rushEdge(s, ctx), H = RUSH_ROOM;
  if (e && run.time % sec(ctx, 0.5) === 0 && R.roll <= 0 && (Math.abs(R.x) > H.w / 2 - e || Math.abs(R.y) > H.h / 2 - e)) hurtRunner(s, ctx, maxHp(s, ctx) * C['rsh.edge_hit'], null, '위험한 바닥');
  // 키운 장판 스킬: 밟은 자리마다 남는다
  run.trail += moved;
  if (run.trail >= C['rsh.trail_m']) { run.trail = 0; for (const id of s.equipped) if (ctx.skills[id]['모양'] === '장판' && grown(s, id, '크게')) castTrail(s, ctx, id); }
}
function spawn(s, ctx, type, k, elite = false) {
  const C = ctx.C, run = s.run, i = run.born++, g = RUSH_ROOM.gates[Math.floor(i / C['rsh.pack']) % 4], w = (rng(s.seed, 'mob', run.rift, run.deaths, 'side', i) * 2 - 1) * 2;
  const x = g[0] * 0.95 + g[2] * w, y = g[1] * 0.94 + g[3] * w, trait = run.trait || D.TRAITS[Math.floor(rng(s.seed, 'mob', run.rift, i, 'trait') * D.TRAITS.length)];
  const m = makeMob(s, ctx, type, run.tier, trait, x, y, { attr: run.attr, elite });
  m.hp = m.max = m.max * (elite ? C['rsh.elite_hp'] : C['rsh.mob_hp']); m.dmg *= elite ? 1 : C['rsh.mob_dmg']; m.mode = 'chase'; m.cd = Math.floor(m.cdMax / 2);
  s.cb.mobs.push(m); return m;
}
// 90초를 버팀: 남은 몹이 한꺼번에 봉인되고 가운데에 보상 상자가 생긴다. 이때 봉인된 몹은 행동 기록에 세지 않는다(가만히 버틴 것과 쓸어버린 것을 같게 치지 않게)
function endRush(s, ctx) {
  const run = s.run, left = s.cb.mobs.filter((m) => !m.sealed);
  note(s, 'rushEnd', { n: left.length, at: left.map((m) => [m.x, m.y]) });
  run.seals += left.length; run.phase = 'loot'; clearGroup(s, ctx, run.tier);
  s.cb.mobs = []; s.cb.shots = []; s.cb.tele = []; s.cb.areas = []; s.runner.st = { ...s.runner.st, wet: 0, shock: 0, stun: 0, off: 0, heat: 0, inf: 0 };
}
export const nearBox = (s, ctx) => isRush(s) && s.run.phase === 'loot' && !s.run.opened && len(RUSH_ROOM.box[0] - s.runner.x, RUSH_ROOM.box[1] - s.runner.y) <= ctx.C['fld.pick_r'];
// 보상 상자(RSH-05): 재화·재료, 장비는 운 보정과 함께. 이 문은 꺼지고 다른 건물에 켜진다
export function openRushBox(s, ctx) {
  const C = ctx.C, run = s.run, p = s.places.find((q) => q.id === run.place), attr = run.attr || D.ATTRS[Math.floor(rng(s.seed, 'drop', run.rift, 'mat') * 4)];
  const rw = { credit: Math.round(C['rsh.credit'] * tw(ctx, run.tier)), mat: C['rsh.mat'], attr, item: null, seals: run.seals };
  s.credit += rw.credit; s.materials[attr] = (s.materials[attr] || 0) + rw.mat;
  if (rng(s.seed, 'drop', run.rift, run.tier, 'roll') < C['rft.drop_chance'] || s.pity.drop + 1 >= C['ger.pity']) { rw.item = dropItem(s, ctx, run.tier, run.rift); s.pity.drop = 0; } else s.pity.drop += 1;
  s.zones.z0.purify = Math.min(100, s.zones.z0.purify + C['rsh.purify']);
  s.best = Math.max(s.best || 0, run.seals);
  if (run.tier >= s.openTier && s.openTier < C['cty.tiers']) s.openTier = run.tier + 1;
  s.places = s.places.filter((q) => q !== p); lightDoors(s, ctx, p.b); fillRoad(s, ctx);
  run.opened = true; run.reward = rw; note(s, 'rushBox', rw);
}

// ───────── 이 안에서만 키우기(RSH-03) ─────────
// 카드 = 내 스킬 하나 + 키우는 법. 스킬이 셋 이상이면 서로 다른 스킬 셋을 「크게」, 모자라면 같은 스킬의 다른 키우기로 채운다
export const grown = (s, id, how) => (isRush(s) && s.run.grown[id]?.[how]) || 0;
function dealCards(s, ctx, k) {
  const own = ['기본 공격', ...s.equipped.slice(0, skillSlots(s, ctx))].filter((id) => ctx.skills[id]['모양'] !== '덮어쓰기'), out = [], left = own.slice();
  if (left.length > 3) left.shift();                                   // 스킬이 넉넉하면 기본 공격은 빼고 고르게
  while (out.length < 3 && left.length) out.push({ id: left.splice(Math.floor(rng(s.seed, 'mob', s.run.rift, s.run.deaths, 'card', k, out.length) * left.length), 1)[0], how: '크게' });
  for (const how of ['빠르게', '세게']) for (const id of own.slice().reverse()) if (out.length < 3) out.push({ id, how });
  return out;
}
export function pickCard(s, ctx, i) {
  const c = s.run.cards[i], g = (s.run.grown[c.id] ||= {});
  g[c.how] = (g[c.how] || 0) + 1; s.run.cards = null; s.run.phase = 'fight'; s.runner.cds = {}; s.runner.mp = maxMp(s, ctx);
  note(s, 'rushGrow', { id: c.id, how: c.how, n: g[c.how] });
}
// 키운 만큼: 둘레·밀침 = 도는 범위, 관통 = 갈래, 한 명 = 맞은 자리에서 터짐, 장판 = 밟은 자리마다(두 번째부터 넓게). 세게·빠르게는 모양과 상관없음
export function growMod(s, ctx, id) {
  if (!isRush(s) || !s.run.grown[id]) return null;
  const C = ctx.C, sh = ctx.skills[id]['모양'], n = grown(s, id, '크게'), W = (q) => (q > 0 ? C['rsh.grow_wide'] * C['rsh.grow_more'] ** (q - 1) : 1);
  return { dmg: 1 + C['rsh.grow_dmg'] * grown(s, id, '세게'), cd: C['rsh.grow_cd'] ** grown(s, id, '빠르게'), wide: sh === '둘레' || sh === '밀침' ? W(n) : sh === '장판' ? W(n - 1) : 1,
    rays: sh === '관통' ? 1 + 2 * n : 1, burst: sh === '한 명' ? C['rsh.burst_r'] * (n > 0 ? C['rsh.grow_more'] ** (n - 1) : 0) : 0 };
}
export function raysOf(ux, uy, n) {          // 조준 쪽을 가운데로 부채꼴 n 갈래(한 갈래 사이 20°)
  return Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * PI / 9, c = dcos(a), q = dsin(a); return [ux * c - uy * q, ux * q + uy * c]; });
}
