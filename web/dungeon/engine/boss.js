// 규칙부 — 보스 전용 건물(BOS)의 문과 한 판. 화면을 모른다(DGE-01).
// 존재 이유: 90초 폭주는 졸개를 쓸어버리는 맛이라, 키운 힘으로 큰 적 하나를 읽고 피하며 쓰러뜨릴 곳이 따로 있어야 한다
//   (사용자 2026-12-29 "보스전은 어떻게 하지?" → 「보스 전용 건물」을 고름, "그냥 바로 구현해").
// 바뀌는 정보: s.places 의 보스 문 하나(kind 'boss'), s.run(kind 'boss' 인 판), s.bossWins(보스마다 이긴 수·등급마다 가장 빠른 시간)
// 숫자는 ctx.C 의 bos.*, 규칙은 docs/games/dungeon/modules/bos.md. 보스의 공격과 변신은 game.js 의 것(CBT-05)을 그대로 쓴다.
import { rng, len } from './core.js';
import * as D from './data.js';
import { hurtRunner, note, standUp, maxHp, clearGroup, dropPrize, fillRoad, makeBoss, sec, tw } from './game.js';
import { edgeReset } from './edge.js';
import { SETS } from './bossmoves.js';
import { isRush, spotsOf, fitRatio, roomPlan, doorFront, RUSH_ROOM } from './rush.js';

export const isBoss = (s) => s.mode === 'rift' && s.run?.kind === 'boss';
export const inRoom = (s) => isRush(s) || isBoss(s);                       // 싸움터 건물 안(90초 폭주·보스전)
export const bossOf = (s) => s.cb.mobs.find((m) => m.boss && !m.sealed);

// ───────── 방(BOS-02) ─────────
// 폭주 방보다 좁고 기둥이 구석에 있어 가운데가 넓다. 보스는 안쪽에서 기다리고 러너는 남쪽 문으로 들어온다
export const BOSS_ROOM = { w: 30, h: 24, n: 64, pillars: [[-10, -6], [10, -6], [-10, 6], [10, 6]], pillarR: 1, gates: [[0, -12, 1, 0]], box: [0, 3.2], from: [0, -9.5], boss: [0, 2],
  props: [['barrier', -12, -11.4, 0.9, 0, -13, -12, -11, -11], ['barrier', 12, -11.4, 0.9, 0, 11, -12, 13, -11]],
  slots: [[-15, 10, -13, 12], [13, 10, 15, 12], [-9, 11, -5, 12], [5, 11, 9, 12], [-15, -12, -13, -10], [13, -12, 15, -10]] };   // slots: 큰 설비가 막는 칸(BOS-02). 구석과 북쪽 벽에만: 옆벽까지 채우니 용광로를 피할 자리가 모자랐다(보고 피한 승률 93 → 79%)
export const roomOf = (s) => (isBoss(s) ? BOSS_ROOM : RUSH_ROOM);
export const bossPlan = (ctx) => (ctx.cache.bossPlan ||= roomPlan(BOSS_ROOM));

// ───────── 문(BOS-01) ─────────
const winsOf = (s, b) => s.bossWins?.[b]?.n || 0;
export const nextBoss = (s) => D.BOSS_IDS[D.BOSS_IDS.reduce((n, b) => n + winsOf(s, b), 0) % D.BOSS_IDS.length];   // 간판 용부터 번갈아
const doorOf = (s, boss, tier, q) => ({ kind: 'boss', boss, tier, attr: D.BOSSES[boss].attr, trait: D.BOSSES[boss].trait, found: false, fails: 0, ...q });
// 정화도가 cty.boss_at 이상이면 보스 문 하나를 켠다. 벅차지 않은 가장 높은 등급으로, 힘이 자라 더 높은 등급이 알맞아지면 옮긴다
export function lightBoss(s, ctx, not = -1) {
  const C = ctx.C, old = s.places.find((p) => p.kind === 'boss'); if (s.zones.z0.purify < C['cty.boss_at']) return;
  let tier = 1; for (let t = 2; t <= C['cty.tiers']; t++) if (fitRatio(s, ctx, t) >= C['rsh.fit'][0]) tier = t;
  if (old && old.tier >= tier) return;
  s.places = s.places.filter((p) => p !== old);
  // 그 등급 거리에 빈 건물이 없으면 가까운 등급의 거리에서 찾는다(등급마다 대여섯 채뿐이다)
  for (let d = 0; d < C['cty.tiers']; d++) for (const t of d ? [tier + d, tier - d] : [tier]) {
    const L = (spotsOf(ctx)[t] || []).filter((q) => q.b !== not && s.places.every((p) => p.b !== q.b)); if (!L.length) continue;
    const k = s.placeSeq = (s.placeSeq || 0) + 1;
    s.places.push(doorOf(s, nextBoss(s), tier, { id: 'd' + k, ...L[Math.floor(rng(s.seed, 'spawn', 'boss', k) * L.length)], found: true }));   // 켜진 문은 지도에 바로 보인다: 하나뿐이라 찾아 헤매게 하지 않는다
    s.places.sort((a, b) => a.tier - b.tier); if (!old) note(s, 'bossDoor', { boss: nextBoss(s), tier }); return;
  }
}
// 바로 입장(CTY-09, 테스트 기간): 문 없이 등급과 보스를 골라 들어간다
export const quickBoss = (s, tier, boss) => doorOf(s, D.BOSSES[boss] ? boss : nextBoss(s), tier, { id: 'boss-' + boss + tier, x: s.runner.x, y: s.runner.y, nx: 0, ny: 0 });

// ───────── 한 판(BOS-03~05) ─────────
export function startBossRun(s, ctx, p) {
  [s.runner.fieldX, s.runner.fieldY] = doorFront(p, 3);
  s.run = { kind: 'boss', boss: p.boss, rift: p.id, place: p.id, x: 0, y: 0, tier: p.tier, attr: p.attr, trait: p.trait, type: '보스전', groups: [], dead: false, deaths: 0, reward: null, out: [p.nx, p.ny] };
  s.quick = p.tier; s.mode = 'rift'; restartBoss(s, ctx);
  note(s, 'bossStart', { tier: p.tier, boss: p.boss });
}
export function restartBoss(s, ctx) {        // 바로 다시: 보스는 체력을 모두 되찾고 안쪽에서 기다린다
  const C = ctx.C, run = s.run; s.ground = s.ground.filter((d) => d.where !== 'rift');
  Object.assign(run, { phase: 'go', time: 0, seals: 0, grown: {}, cards: null, opened: false, hot: 0, startT: s.t, atBoss: false });
  edgeReset(s); standUp(s, ctx, ...BOSS_ROOM.from); s.runner.fx = 0; s.runner.fy = 1;
  const m = makeBoss(s, ctx, ...BOSS_ROOM.boss, run.boss === 'furnace'); m.hp = m.max = m.max * C['bos.hp'][run.tier - 1]; m.dmg *= C['bos.dmg'][run.tier - 1]; m.mode = 'idle'; m.pats = SETS[run.boss][0];
  s.cb.mobs.push(m);
}
// 과열 용광로가 공장인 동안 바깥 바닥이 달아오른다: 먼저 붉게 보이고 cbt.telegraph_s 뒤부터 아프다
const factory = (s) => { const m = bossOf(s); return !!m && m.twice && m.phase === 2 && !m.weak; };
export const bossEdge = (s, ctx) => (factory(s) ? ctx.C['bos.edge_m'] : 0);
export function bossRunTick(s, ctx) {
  const C = ctx.C, run = s.run, R = s.runner, m = bossOf(s);
  if (run.phase === 'loot') return;
  if (run.phase === 'go') {                  // 다가가거나 먼저 때리면 깨어난다. 그 전에는 시간을 재지 않는다
    if (len(m.x - R.x, m.y - R.y) > C['bos.near'] && m.hp >= m.max && !m.weak) return;
    run.phase = 'fight'; m.mode = 'chase'; note(s, 'boss', { pats: m.pats });
  }
  run.time++;
  if (!m) return winBoss(s, ctx);
  const e = bossEdge(s, ctx); run.hot = e ? run.hot + 1 : 0;
  if (e && run.hot > sec(ctx, C['cbt.telegraph_s']) && run.time % sec(ctx, 0.5) === 0 && R.roll <= 0 && (Math.abs(R.x) > BOSS_ROOM.w / 2 - e || Math.abs(R.y) > BOSS_ROOM.h / 2 - e)) hurtRunner(s, ctx, maxHp(s, ctx) * C['rsh.edge_hit'], null, '위험한 바닥');
}
function winBoss(s, ctx) {                   // 보스를 봉인함: 부른 졸개도 함께 흩어지고 상자가 떨어진다
  const run = s.run; run.phase = 'loot'; clearGroup(s, ctx, run.tier);
  s.cb.mobs = []; s.cb.shots = []; s.cb.tele = []; s.cb.areas = []; s.runner.st = { ...s.runner.st, wet: 0, shock: 0, stun: 0, off: 0, heat: 0, inf: 0 };
  note(s, 'bossWin', { boss: run.boss, sec: run.time * ctx.dt });
}
// 보상 상자(BOS-05): 재화·재료·장비, 정화도, 그 보스를 처음 이겼으면 속성 칩 하나. 문은 다른 건물로 옮기고 다음 보스가 기다린다
export function openBossBox(s, ctx) {
  const C = ctx.C, run = s.run, b = run.boss, p = s.places.find((q) => q.id === run.place), was = s.bossWins?.[b] || { n: 0, best: {} }, t = Math.round(run.time * ctx.dt * 10) / 10, old = was.best[run.tier], key = run.rift + ':' + was.n;   // key: 같은 문을 바로 입장으로 되풀이해도 늘 같은 것이 나오지 않게
  const rw = { boss: b, credit: Math.round(C['rft.reward_credit'] * tw(ctx, run.tier)), mat: C['bos.mat'][run.tier - 1], attr: run.attr, item: null, sec: t, best: old !== undefined && t < old, first: !was.n };
  s.credit += rw.credit; s.materials[rw.attr] = (s.materials[rw.attr] || 0) + rw.mat;
  if (rng(s.seed, 'drop', key, run.tier, 'roll') < C['rft.drop_chance'] || s.pity.drop + 1 >= C['ger.pity']) { rw.item = dropPrize(s, ctx, run.tier, key); s.pity.drop = 0; } else s.pity.drop += 1;
  if (rw.first) { rw.chip = { kind: 'chip', id: 'c' + (++s.itemSeq), attr: D.BOSSES[b].attr, grade: 0, up: 0 }; const { kind, ...c } = rw.chip; s.chips.push(c); }
  s.zones.z0.purify = Math.min(100, s.zones.z0.purify + C['cty.purify_per_boss']);
  s.bossWins = { ...s.bossWins, [b]: { n: was.n + 1, best: { ...was.best, [run.tier]: old === undefined ? t : Math.min(old, t) } } };
  if (run.tier >= s.openTier && s.openTier < C['cty.tiers']) s.openTier = run.tier + 1;
  s.places = s.places.filter((q) => q.kind !== 'boss'); lightBoss(s, ctx, p ? p.b : -1); s.fx = s.fx.filter((f) => f.k !== 'bossDoor'); fillRoad(s, ctx);
  rw.next = nextBoss(s); run.opened = true; run.reward = rw; note(s, 'bossBox', rw);
}
