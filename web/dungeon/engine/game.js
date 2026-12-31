// 규칙부(엔진) — 던전 게임 한 판의 모든 규칙을 계산한다. 화면을 모른다(DGE-01~05, DG-04).
// 존재 이유: 싸움이 없는 도시를 걸으며 모으고(FLD), 불 켜진 문으로 건물에 들어가 싸우고(CTY-08·RSH·CBT), 행동이 쌓여 스킬이 생기고(SKL), 지식과 부품이 모이는(KNW·GER)
//   규칙을 화면과 떼어 둔다. 그래야 화면 없는 실행기(DGE-06)로 같은 판을 돌려 판 길이·죽는 비율을 잴 수 있다.
// 겉으로 내놓는 것은 둘: step(state, action, ctx) — 메뉴·입구 같은 한 번 행동(DGE-04),
//   advance(state, inputs, ctx) — 틱 입력 목록만큼 고정 틱을 돌림(CBT-07). 둘 다 받은 state 를 바꾸지 않고 새 state 를 돌려준다.
//   틱 입력 = {x, y}(이동) + PC 직접 조작일 때 {ax, ay(조준 자리), cast(누르고 있는 스킬), dodge(구르기), flask(0 체력·1 마나)}.
//   ax 가 없으면(화면 없는 실행기) 스킬은 예전처럼 저절로 나간다.
// 숫자는 모두 ctx.C(coef.json = 설계 문서 「구현」 표)에서 읽는다(DG-08). 규칙 원문은 docs/games/dungeon/.
import { rng, pick, pickW, dsin, dcos, PI, len, clamp, loadCity, makeLand, distMap } from './core.js';
import * as D from './data.js';
import { isRush, rushMob, lightDoors, atDoor, walkIn, doorFront, rushPlan, startRush, restartRush, rushTick, nearBox, spotsOf, openRushBox, pickCard, growMod, raysOf } from './rush.js';
import { isBoss, inRoom, roomOf, bossPlan, startBossRun, restartBoss, bossRunTick, openBossBox, lightBoss, quickBoss } from './boss.js';
import { penShare } from './pen.js';
import { stageOf, stageSize, echoes, finEvery, finSize } from './stage.js';
import { tryEdge, overload, worldTurn, edgeTick, over, gain } from './edge.js';
import { bossAct, bossFloor } from './bossmoves.js';

const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

// ───────── 준비 ─────────
// 계수·도시 자료를 묶는다. 게임 내내 바뀌지 않는 것만 담는다(state 에 넣지 않음)
export function makeCtx(coef, cityJson) {
  const city = loadCity(cityJson);
  const T = coef.tables;
  const ctx = {
    C: coef, city,
    skills: Object.fromEntries(T.skills.map((r) => [r['임시 스킬'], r])),
    jobs: Object.fromEntries(T.jobs.map((r) => [r['임시 직업'], r])),
    jobOfSkill: Object.fromEntries(T.jobs.map((r) => [r['스킬'], r['임시 직업']])),   // 직업 스킬 → 직업(SKL-14)
    mobs: Object.fromEntries(T.mobs.map((r) => [r['몹 유형'], r])),
    patterns: Object.fromEntries(T.patterns.map((r) => [r['보스 패턴'], r])),
    dt: coef['cbt.tick_ms'] / 1000,
    cache: {},
  };
  return ctx;
}
// 스킬 칸(SKL-09): equipped 는 칸 차례 그대로이고 비운 칸은 null 이다. 하나를 빼도 나머지의 키가 바뀌지 않게
export const worn = (s) => s.equipped.filter(Boolean);
const slotList = (s, ctx, L) => { const q = L.map((id, i) => (id && s.skills[id] && L.indexOf(id) === i ? id : null)).slice(0, skillSlots(s, ctx)); while (q.length && !q[q.length - 1]) q.pop(); return q; };
function equipFree(s, ctx, id) { const i = s.equipped.indexOf(null); if (i >= 0) s.equipped[i] = id; else if (s.equipped.length < skillSlots(s, ctx)) s.equipped.push(id); }
export const sec = (ctx, s) => Math.max(1, Math.round(s / ctx.dt));           // 초 → 틱 수
export const tw = (ctx, tier) => ctx.C['cty.tier_weight'][tier - 1];          // 등급 배수(CTY 표)

// 건물 안 상자 자리(FLD-03): 건물 번호와 seed 로 정한다. 자리는 늘 같아서 state 에 넣지 않는다
export function boxesOf(ctx, seed, bid) {
  const key = seed + ':' + bid;
  if (ctx.cache[key]) return ctx.cache[key];
  const b = ctx.city.buildings[bid], [x0, y0, x1, y1] = b.box, out = [];
  const nb = ctx.C['fld.boxes'];
  for (let k = 0, tries = 0; out.length < nb && tries < 200; tries++) {
    const x = x0 + Math.floor(rng(seed, 'survey', bid, 'bx', tries) * (x1 - x0 + 1)) + 0.5 - ctx.city.half;
    const y = y0 + Math.floor(rng(seed, 'survey', bid, 'by', tries) * (y1 - y0 + 1)) + 0.5 - ctx.city.half;
    if (ctx.city.at(x, y) !== 2 + bid || ctx.city.prop(x, y)) continue;
    if (out.some((o) => len(o[0] - x, o[1] - y) < 2)) continue;
    if (tries < 160 && b.doors.some((d) => len(d[0] - x, d[1] - y) < 2.5)) continue;   // 문턱에 놓이면 입구를 가린다. 아주 좁은 방은 어쩔 수 없이 둔다
    out.push([x, y]); k++;
  }
  ctx.cache[key] = out;
  return out;
}

// 새 판(흐름 「처음 시작」 1~2). 팔 부품은 pickArm 행동으로 고른다(SKL-14)
export function newGame(seed, ctx) {
  const C = ctx.C;
  const s = {
    v: 3, seed: String(seed), t: 0, mode: 'start',
    runner: null,
    openTier: 1,                                                       // CTY-06
    zones: { z0: { tier: C['cty.zone_tier'], purify: 0 } },
    places: [], placeSeq: 0,                                            // 불 켜진 문(CTY-08)
    rifts: [], riftSeq: 0,                                              // 외곽 균열. 지금은 열지 않는다(rft.per_zone 0) — 엘리트·보스 규칙은 다음 건물이 쓴다
    run: null,                                                          // 균열 판. 몹 무리는 run.groups 에(RFT-05)
    roadSeq: 0,                                                         // 길가 자원을 놓은 횟수(FLD-04)
    ground: [], groundSeq: 0,                                          // 바닥에 떨어진 보상 — 걸어가 줍는다(FLD 줍기)
    cb: { mobs: [], shots: [], tele: [], areas: [], seq: 0 },          // 지금 싸움 중인 것(판 안의 몹·탄·예고·장판)
    acts: {}, skills: {}, equipped: [], jobs: {}, jobVar: {}, jobUlt: {}, rank: 0,
    knowledge: [], pieces: {}, research: {}, traitSeen: [],
    surveyed: {}, pity: { survey: 0, drop: 0 }, insights: [],
    gear: { arm: null, skin: null, nerve: null, bag: [] }, chips: [], itemSeq: 0,
    materials: {}, credit: 0, craft: { level: 0, xp: 0 },
    settings: { assist: false }, deathsAssist: 0,
    fired: {},                                                          // 무리를 정리할 때까지 스킬마다 발동한 수(SKL-03)
    fx: [], log: [],
  };
  return s;
}

function newPart(s, slot, family, grade) {
  return { id: 'p' + (++s.itemSeq), slot, family: slot === 'arm' ? family : null, grade, up: 0, chips: [] };
}
const partPower = (ctx, p) => (p ? ctx.C['ger.base_power'][D.PART_BASE_KEY[p.slot]] * ctx.C['ger.grades'][p.grade] * (1 + ctx.C['ger.upgrade_step'] * p.up) : 0); // GER-02
export const armPower = (s, ctx) => partPower(ctx, s.gear.arm);
export const maxMp = (s, ctx) => ctx.C['cbt.mana_max'] + partPower(ctx, s.gear.nerve) * ctx.C['ger.nerve_mana'];   // 신경 부품 = 마나(GER-01)
export const maxHp = (s, ctx) => (ctx.C['cbt.player_hp'] + partPower(ctx, s.gear.skin) * ctx.C['ger.armor_hp']) * (1 + growBonus(s, ctx, '버티기') + jobStat(s, ctx, '체력'));  // GER-01, 버티기 보상(SKL-15), 직업 지속 능력(SKL-14)
// ───────── 행동으로 크는 러너(SKL-15) ─────────
// 존재 이유: 레벨 막대 하나 대신 행동 8가지를 제한 없이 한 만큼 세고, 단계마다 그 행동에 맞는 보상을 영구로 붙인다.
//   단계 = 쌓인 양 ÷ skl.grow_unit(단계마다 같은 양). 가장 낮은 단계 ÷ 가장 높은 단계 ≥ skl.grow_balance 이면 「고른 러너」(보상 × skl.grow_balance_mult)
export const GROW = ['걷기', '때리기', '버티기', '피하기', '봉인', '조사', '따돌리기', '휴식'];
export function growTier(s, ctx, k) { return Math.floor(((s.grow || {})[k] || 0) / ctx.C['skl.grow_unit'][k]); }
export function growBalanced(s, ctx) {
  const t = GROW.map((k) => growTier(s, ctx, k)), mx = Math.max(...t);
  return mx > 0 && Math.min(...t) / mx >= ctx.C['skl.grow_balance'];
}
// 보상은 처음 몇 단계는 그대로, 그 뒤로는 조금씩만 커진다. 왜: 끝없이 곱해지자 오래 한 러너가 무엇이든 한 방에 끝냈다(사용자 2026-12-23 "너무 쉬워"). 단계는 그대로 끝없이 오른다
export function growEff(ctx, t) { const [a, b] = ctx.C['skl.grow_soft']; return t <= a ? t : a + (t - a) * b / (t - a + b); }
export function growBonus(s, ctx, k) { return growEff(ctx, growTier(s, ctx, k)) * ctx.C['skl.grow_bonus'][k] * (growBalanced(s, ctx) ? ctx.C['skl.grow_balance_mult'] : 1); }
export function grow(s, ctx, k, n) {
  if (!(n > 0)) return;
  if (!s.grow) s.grow = {};
  const before = growTier(s, ctx, k), bal = growBalanced(s, ctx);
  s.grow[k] = (s.grow[k] || 0) + n;
  const after = growTier(s, ctx, k);
  if (after > before) note(s, 'growUp', { act: k, tier: after });
  if (!bal && growBalanced(s, ctx)) note(s, 'balanced', {});
}
// ───────── 하다 보면 열리는 직업(SKL-14) ─────────
// 존재 이유: 직업을 처음에 고르지 않고, 행동 단계(SKL-15)와 직업 스킬 숙련이 조건을 채우면 직업이 열리고 등급이 오른다.
//   가진 직업이 많고 높을수록 러너 격(칭호)이 오른다. 직업 표·격 표는 impl_coef.md 「임시 직업」「러너 격」.
//   바뀌는 정보: s.jobs(직업별 등급, 내려가지 않음), s.jobVar(변형), s.jobUlt(궁극 세는 수), s.rank(러너 격)
export const GRADE = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'];
export const jobGrade = (s, id) => (s.jobs || {})[id] || 0;
export const jobMax = (j) => (j['종류'] === '기본' ? 4 : 3);
export const jobTitles = (j) => j['칭호'].split(' · ');
export const jobScore = (s) => Object.values(s.jobs || {}).reduce((a, g) => a + g, 0);
export const skillSlots = (s, ctx) => ctx.C['skl.slots'] + (ctx.C.tables.ranks[s.rank || 0]['스킬 칸 더'] || 0);
// 등급 g 로 오르는 조건 목록 [{label, have, need}]
export function jobConds(s, ctx, id, g) {
  const C = ctx.C, j = ctx.jobs[id];
  if (j['종류'] === '기본') {
    const need = C['skl.job_tier'][g - 1], out = j['주 행동'].split('·').map((k) => ({ label: `${k} 단계`, have: growTier(s, ctx, k), need }));
    const m = C['skl.job_mastery'][g - 1];
    if (m > 0) out.push({ label: `${j['스킬']} 숙련`, have: s.skills[j['스킬']]?.level || 0, need: m });
    return out;
  }
  if (j['종류'] === '상위') return j['부모'].split('·').map((p) => ({ label: `${p} 등급`, have: jobGrade(s, p), need: g + 1 }));
  const ups = C.tables.jobs.filter((x) => x['종류'] === '상위').map((x) => jobGrade(s, x['임시 직업']));
  const out = [{ label: `상위 직업 ${GRADE[g]}등급`, have: ups.filter((v) => v >= g).length, need: C['skl.job_over_need'][g - 1] }];
  if (g === 1) out.push({ label: '고른 러너', have: growBalanced(s, ctx) ? 1 : 0, need: 1 });
  return out;
}
// 가는 길(SKL-18): 기본 직업마다 다음 등급까지 찬 몫(0~1)과 거기서 이어지는 상위 직업. 가장 앞선 것이 먼저다. 단계 사이도 보이게 행동 수치의 소수까지 센다
export function jobWay(s, ctx) {
  const jobs = ctx.C.tables.jobs, part = (id) => { const j = ctx.jobs[id], g = jobGrade(s, id); if (g >= jobMax(j)) return 1; const L = jobConds(s, ctx, id, g + 1), K = j['종류'] === '기본' ? j['주 행동'].split('·') : [];
    return L.reduce((a, c, i) => a + Math.min(1, (K[i] ? ((s.grow || {})[K[i]] || 0) / ctx.C['skl.grow_unit'][K[i]] : c.have) / c.need), 0) / L.length; };
  const base = (id) => { const g = jobGrade(s, id); return { id, skill: ctx.jobs[id]['스킬'], grade: g, next: g < jobMax(ctx.jobs[id]), v: part(id) }; };
  const list = jobs.filter((j) => j['종류'] === '기본').map((j) => { const id = j['임시 직업'], q = base(id), L = q.next ? jobConds(s, ctx, id, q.grade + 1) : [];
    return { ...q, conds: L, acts: j['주 행동'].split('·').map((name, i) => ({ name, have: growTier(s, ctx, name), need: L[i]?.need ?? ctx.C['skl.job_tier'][3] })), ups: jobs.filter((u) => u['종류'] === '상위' && u['부모'].split('·').includes(id)).map((u) => ({ ...base(u['임시 직업']), mate: u['부모'].split('·').find((p) => p !== id) })) }; });
  return { list: list.sort((a, b) => b.next - a.next || b.grade + b.v - a.grade - a.v), over: base(jobs.find((j) => j['종류'] === '최상')['임시 직업']) };
}
// 별: 기본 직업 Ⅳ 뒤 주 행동 단계 합이 늘 때마다 하나(오버라이터 Ⅲ 이면 두 배로 쌓임)
export function jobStars(s, ctx, id) {
  const j = ctx.jobs[id]; if (!j || j['종류'] !== '기본' || jobGrade(s, id) < 4) return 0;
  const sum = j['주 행동'].split('·').reduce((a, k) => a + growTier(s, ctx, k), 0) - 2 * ctx.C['skl.job_tier'][3];
  return Math.max(0, Math.floor(sum * (jobGrade(s, '오버라이터') >= 3 ? 2 : 1) / ctx.C['skl.job_star']));
}
// 직업 스킬에 붙는 것: 변형(넓게·세게·빠르게, Ⅲ), 별, 궁극(Ⅳ 기본 · Ⅲ 상위)
function jobSkillMod(s, ctx, skillId) {
  const m = jobMod(s, ctx, skillId), g = growMod(s, ctx, skillId);   // 90초 폭주 안에서 키운 만큼을 얹는다(RSH-03)
  return g ? { ...m, dmg: m.dmg * g.dmg, wide: m.wide * g.wide, cd: m.cd * g.cd } : m;
}
function jobMod(s, ctx, skillId) {
  const id = ctx.jobOfSkill[skillId], out = { dmg: 1, wide: 1, cd: 1, ultOn: false };
  if (!id) return out;
  const j = ctx.jobs[id], g = jobGrade(s, id), V = ctx.C['skl.job_variant'], pick = g >= 3 && j['종류'] === '기본' ? (s.jobVar || {})[id] : null;
  if (pick === '세게') out.dmg *= V['세게']; if (pick === '넓게') out.wide = V['넓게']; if (pick === '빠르게') out.cd = V['빠르게'];
  out.dmg *= 1 + jobStars(s, ctx, id) * ctx.C['skl.job_star_bonus'];
  out.ultOn = j['종류'] === '기본' ? g >= 4 : j['종류'] === '상위' ? g >= 3 : false;
  return out;
}
// 지속 능력: Ⅱ등급부터 장착과 상관없이 늘 붙는다. × (1 + 러너 격 몫 + 오버라이터 Ⅱ 몫 + 열린 상위 직업마다 skl.job_combo_mult)
export function jobStat(s, ctx, stat) {
  if (!s.jobs) return 0;
  const C = ctx.C; let sum = 0, up = null;
  for (const j of C.tables.jobs) {
    if (j['종류'] !== '기본' || j['능력'] !== stat || jobGrade(s, j['임시 직업']) < 2) continue;
    if (up === null) up = C.tables.ranks[s.rank || 0]['지속 능력 늘림'] + (jobGrade(s, '오버라이터') >= 2 ? C['skl.job_over_mult'] : 0);
    const combo = C.tables.jobs.filter((x) => x['종류'] === '상위' && jobGrade(s, x['임시 직업']) >= 2 && x['부모'].split('·').includes(j['임시 직업'])).length;
    sum += j['값'] * (1 + up + combo * C['skl.job_combo_mult']);
  }
  return sum;
}
function giveSkill(s, ctx, id) {
  if (s.skills[id]) return;
  s.skills[id] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null };
  equipFree(s, ctx, id);
  note(s, 'newSkill', { id });
}
function jobTick(s, ctx) {
  if (!s.jobs) { s.jobs = {}; s.jobVar = {}; s.jobUlt = {}; s.rank = 0; }
  const C = ctx.C;
  for (const j of C.tables.jobs) {
    const id = j['임시 직업'], have = s.jobs[id] || 0;
    let g = have;
    for (let k = jobMax(j); k > have; k--) if (jobConds(s, ctx, id, k).every((c) => c.have >= c.need)) { g = k; break; }
    if (g > have) { s.jobs[id] = g; note(s, 'jobUp', { job: id, grade: g, title: jobTitles(j)[g - 1] }); }
    if (g >= 1) giveSkill(s, ctx, j['스킬']);
  }
  const pts = jobScore(s), R = C.tables.ranks;
  let r = s.rank || 0;
  while (r + 1 < R.length && pts >= R[r + 1]['직업 점수']) r++;
  if (r > (s.rank || 0)) { s.rank = r; note(s, 'rankUp', { rank: r, title: R[r]['칭호'] }); }
}

const chipOf = (s, slot) => { const p = s.gear[slot]; if (!p || !p.chips.length) return null; return s.chips.find((c) => c.id === p.chips[0]) || null; };
export const armAttr = (s) => chipOf(s, 'arm')?.attr || null;           // GER-13 팔 칩 = 나가는 속성
const skinAttr = (s) => chipOf(s, 'skin')?.attr || null;                // GER-13 피부·골격 칩 = 막기
// 칩의 세기(GER-13): 등급과 강화만큼 칩이 하는 일이 커진다. 왜: 등급과 강화가 있는데 아무것도 달라지지 않아, 재화를 써서 강화해도 헛것이었다
export const chipPow = (ctx, c) => (c ? 1 + ctx.C['ger.chip_power'] * (ctx.C['ger.grades'][c.grade || 0] * (1 + ctx.C['ger.upgrade_step'] * (c.up || 0)) - 1) : 1);
export const armChipPow = (s, ctx) => chipPow(ctx, chipOf(s, 'arm'));
const nerveBoost = (s, ctx, attr) => { const c = chipOf(s, 'nerve'); return c?.attr === attr ? ctx.C['ger.chip_boost'] * chipPow(ctx, c) : 1; };   // GER-13 신경 칩 = 키우기
// 시너지(SKL-10~12): 같은 속성 지식이 다 모이고(원리) 그 칩을 팔에 꽂은 채 스킬 둘을 함께 쓰면 그 짝이 열리고, 둘을 끼고 있는 동안 그 속성의 반응이 커진다.
// 왜: 화면에는 「시너지 준비됨」이 떴는데 그 뒤로 아무 일도 없어 지식을 더 모을 까닭이 없었다
export const pairOf = (a, b, attr) => [a, b].sort().join('+') + ':' + attr;
export const synergyOn = (s, attr) => { if (!attr || armAttr(s) !== attr || !s.insights?.length) return null; const W = worn(s); return s.insights.find((q) => { const [ab, t] = q.split(':'); return t === attr && ab.split('+').every((id) => W.includes(id)); }) || null; };
const boost = (s, ctx, attr) => nerveBoost(s, ctx, attr) * (synergyOn(s, attr) ? ctx.C['skl.synergy_mult'] : 1);
function findInsight(s, ctx) {               // 무리를 정리한 때마다: 이번에 함께 쓴 스킬 짝을 연다. 확률은 없다
  const attr = armAttr(s); if (!attr || knowCount(s, attr) < ctx.C['knw.principle_n']) return;
  const L = worn(s).filter((id) => s.fired[id] > 0), had = !!synergyOn(s, attr), fresh = []; s.insights ||= [];
  L.forEach((a, i) => L.slice(i + 1).forEach((b) => { const k = pairOf(a, b, attr); if (!s.insights.includes(k)) { s.insights.push(k); fresh.push([a, b]); } }));
  if (fresh.length) note(s, 'insight', { attr, pair: fresh[0], n: fresh.length, first: !had });
}
const famMod = (s, ctx, what) => ctx.C['ger.family_mod'][s.gear.arm?.family]?.[what] ?? 1;            // GER-03
const knowCount = (s, attr) => s.knowledge.filter((k) => k.startsWith(attr + '#')).length;
// 지금 싸움에 있는 몹: 균열 무리의 몹 + 보스·보스가 부른 몹. 도시에는 몹이 없다(FLD-01)
export const mobsOf = (s) => (s.mode === 'rift' && s.run ? s.run.groups.filter((g) => !g.cleared).flatMap((g) => g.mobs).concat(s.cb.mobs) : []);
const noSt = () => ({ wet: 0, shock: 0, stun: 0, off: 0, heat: 0, inf: 0, infDps: 0 });

export function note(s, k, o = {}) { s.fx.push({ k, ...o }); }

// ───────── 도시에 놓기: 외곽 입구·길가 자원 ─────────
// 시작 자리에서 걸어서 닿는 칸(건물 안을 지나는 것 포함). 갇힌 마당에 입구·자원을 두지 않으려고
export function reachable(ctx) {
  if (ctx.cache.reach) return ctx.cache.reach;
  const { g, n, x0, y0, prop } = ctx.city, ok = new Uint8Array(n * n), q = new Int32Array(n * n), [sx, sy] = startPoint(ctx);
  // 칸 가운데와, 건너온 칸과의 사이가 모두 거리 물건에 막히지 않아야 닿는다
  let h = 0, t = 0; const put = (i, from = i) => { if (ok[i] || g[i] === 1) return; const x = x0 + i % n + 0.5, y = y0 + Math.floor(i / n) + 0.5, d = from - i, ux = d === 1 ? 1 : d === -1 ? -1 : 0, uy = d === n ? 1 : d === -n ? -1 : 0;
    if (prop(x, y) || prop(x + ux * 0.25, y + uy * 0.25) || prop(x + ux * 0.5, y + uy * 0.5) || prop(x + ux * 0.75, y + uy * 0.75)) return; ok[i] = 1; q[t++] = i; };
  put(Math.floor(sy - y0) * n + Math.floor(sx - x0));
  while (h < t) { const i = q[h++], x = i % n; if (x > 0) put(i - 1, i); if (x < n - 1) put(i + 1, i); if (i >= n) put(i - n, i); if (i < n * n - n) put(i + n, i); }
  return (ctx.cache.reach = { at: (x, y) => ok[Math.floor(y - y0) * n + Math.floor(x - x0)] === 1 });
}
// 입구가 될 수 있는 자리(RFT-01): 가운데에서 가로나 세로로 rft.outer_m 넘게 떨어진 바깥 띠의 트인 바닥
function gateSpots(ctx) {
  if (ctx.cache.gates) return ctx.cache.gates;
  const C = ctx.C, h = ctx.city.half - 20, out = [], R = reachable(ctx);
  for (let y = -h; y < h; y += 4) for (let x = -h; x < h; x += 4) {
    if (Math.max(Math.abs(x), Math.abs(y)) < C['rft.outer_m'] || !ctx.city.openWall(x + 0.5, y + 0.5, C['rft.open_m']) || !R.at(x, y)) continue;
    out.push([x + 0.5, y + 0.5]);
  }
  return (ctx.cache.gates = out);
}
function nearestBuilding(ctx, x, y) {
  let best = null, bd = 1e18;
  for (const b of ctx.city.buildings) { const d = (b.c[0] - x) ** 2 + (b.c[1] - y) ** 2; if (d < bd) { bd = d; best = b; } }
  return best;
}
// 균열 하나 놓기(RFT-01~03, RFT-06). 후보 몇을 뽑아 이미 열린 입구들에서 가장 먼 곳에 둔다(한쪽에 몰리지 않게)
function spawnRift(s, ctx, zone) {
  const C = ctx.C, idx = s.riftSeq++, all = gateSpots(ctx), cand = [];
  for (let tr = 0; tr < 400 && cand.length < 12; tr++) {
    const [x, y] = pick(all, rng(s.seed, 'spawn', zone, idx, tr));
    const gap = Math.min(1e9, ...s.rifts.filter((r) => !r.cleared).map((r) => len(r.x - x, r.y - y)));
    if (gap < C['rft.min_gap']) continue;
    if (s.runner && len(s.runner.x - x, s.runner.y - y) < C['rft.enter_r'] * 3) continue;
    cand.push({ x, y, gap });
  }
  cand.sort((a, b) => b.gap - a.gap);
  const p = cand.find((c) => planRift(ctx, c.x, c.y)); if (!p) return;
  const b = nearestBuilding(ctx, p.x, p.y), type = D.RIFT_TYPES[b?.use] || D.RIFT_TYPES._, zt = s.zones[zone].tier;
  s.rifts.push({ id: 'r' + idx, zone, x: p.x, y: p.y, type: type.name, attr: type.attr, trait: type.trait, tiers: [zt, Math.min(C['cty.tiers'], zt + 1)], cleared: false, found: false });
}
// 길가 자원(FLD-04): 바닥에 재료 덩어리를 fld.road_n 개까지 채운다. 속성은 가까운 건물 용도(KNW-02)
//   처음과 균열을 하나 정리할 때마다 채운다 — 시계로 채우지 않는다(DG-07, DG-09)
export function fillRoad(s, ctx) {
  const C = ctx.C, h = ctx.city.half - 10, R = reachable(ctx), road = s.ground.filter((d) => d.road);
  for (let tr = 0; tr < 2000 && road.length < C['fld.road_n']; tr++) {
    const k = s.roadSeq++, x = Math.floor((rng(s.seed, 'road', k, 'x') * 2 - 1) * h) + 0.5, y = Math.floor((rng(s.seed, 'road', k, 'y') * 2 - 1) * h) + 0.5;
    if (!R.at(x, y) || !ctx.city.open(x, y, 2) || road.some((d) => len(d.x - x, d.y - y) < C['fld.road_gap'])) continue;
    const d = { id: 'g' + (++s.groundSeq), kind: 'mat', attr: D.USE_ATTR[nearestBuilding(ctx, x, y)?.use] || pick(D.ATTRS, rng(s.seed, 'road', k, 'attr')), v: C['fld.road_mat'], x, y, where: 'field', road: true };
    road.push(d); s.ground.push(d);
  }
}
function openCity(s, ctx) {                 // 불 켜진 문(등급마다 rsh.doors 개)과 길가 자원을 놓는다
  for (let i = 0; i < ctx.C['rft.per_zone']; i++) spawnRift(s, ctx, 'z0');
  lightDoors(s, ctx);
  fillRoad(s, ctx);
}
// 가방에 든 수(GER-14): 부품과 꽂지 않은 칩. 낀 것과 꽂은 것은 세지 않는다. 한도는 새로 줍는 것만 막는다 — 칩을 빼거나 갈아입다가 물건이 사라지는 일은 없다
export const bagCount = (s) => { const on = new Set(D.PARTS.flatMap((k) => s.gear[k]?.chips || [])); return s.gear.bag.length + s.chips.filter((c) => !on.has(c.id)).length; };
export const bagFull = (s, ctx) => bagCount(s) >= ctx.C['ger.bag_max'];
// 세트에 담긴 물건인지(GER-15): 합성에서 빼려고 본다
export const inSets = (s, id) => (s.sets || []).some((q) => q && Object.values(q.parts).some((w) => w.id === id || w.chips.includes(id)));
// 예전 저장을 지금 규칙으로(v1 = 도시에 몹이 있던 때, v2 = 외곽 균열이 있던 때): 도시 몹과 하던 균열·입구만 지우고, 장비·스킬·지식·진행은 그대로 둔다
export function upgradeSave(state, ctx) {
  // 안이 들어가지 않는 작은 건물에 켜져 있던 문은 거둔다(CTY-08). 지금 들어가 있는 문은 그 판이 끝날 때까지 둔다
  if (state?.v >= 3 && state.mode !== 'start') { const ok = (p) => p.id === state.run?.place || Object.entries(spotsOf(ctx)).some(([t, L]) => (p.kind === 'boss' || +t === p.tier) && L.some((q) => q.b === p.b)); if (!state.places.every(ok)) state = { ...state, places: state.places.filter(ok) }; }
  if (state?.v >= 3 && state.mode !== 'start' && (state.places.filter((p) => p.kind === 'rush').length < ctx.C['cty.tiers'] * ctx.C['rsh.doors'] || (state.zones.z0.purify >= ctx.C['cty.boss_at'] && !state.places.some((p) => p.kind === 'boss')) || (ctx.C['rsh.test_open'] && state.places.some((p) => !p.found)))) { const s = clone(state); s.fx = []; lightDoors(s, ctx); lightBoss(s, ctx); s.fx = []; return s; }   // 문을 늘리기 전 저장: 모자란 문만 더 켠다(CTY-09)
  if (!state || state.v >= 3) return state;
  const s = clone(state);
  s.v = 3; s.fx = []; s.places = []; s.placeSeq = 0; delete s.fieldMobs; for (const z of Object.values(s.zones)) delete z.fieldPurify;
  s.roadSeq = s.roadSeq || 0; s.groundSeq = s.groundSeq || 0; s.ground = (s.ground || []).filter((d) => (d.where || 'field') === 'field');
  if (s.mode === 'start') return s;
  if (s.mode === 'rift') { s.mode = 'field'; s.runner.x = s.runner.fieldX; s.runner.y = s.runner.fieldY; }
  s.run = null; s.cb = { mobs: [], shots: [], tele: [], areas: [], seq: s.cb.seq };
  s.runner.hp = maxHp(s, ctx); s.runner.st = noSt(); s.rifts = [];
  openCity(s, ctx);
  return s;
}
// 균열이 될 거리(RFT-05): 입구 둘레 한 변 rft.zone_m 의 도시를 잘라 온다. 건물은 통째로 막힌 덩어리가 된다.
//   보스 = 둘레 rft.boss_open 이 트인 곳 가운데 입구에서 가장 먼 곳. 무리·엘리트는 그 길을 따라 서로 떨어뜨려 놓는다.
//   같은 입구는 늘 같은 모양이라 state 에 넣지 않는다. 보스 자리가 없으면 null
export function planRift(ctx, x, y) {
  const key = 'rift:' + x + ',' + y; if (key in ctx.cache) return ctx.cache[key];
  const C = ctx.C, c = ctx.city, n = C['rft.zone_m'], W = n / 2, L = D.RIFT_LAYOUT, off = W - C['rft.gate_in'], lim = c.half - W;
  const wide = Math.abs(x) >= Math.abs(y), sg = (v) => (v > 0 ? 1 : -1);   // 도시 가운데 쪽으로 펼친다: 입구는 바깥 가장자리 가까이
  const cx = clamp(Math.floor(x - (wide ? sg(x) * off : 0)), -lim, lim), cy = clamp(Math.floor(y - (wide ? 0 : sg(y) * off)), -lim, lim);
  const g = new Int32Array(n * n).fill(1), floor = (i, j) => c.at(cx - W + i + 0.5, cy - W + j + 0.5) === 0;
  // 바닥 두 칸(2 m)이 네모로 트인 곳만 남긴다 — 폭 1 m 틈은 몸이 끼므로 벽으로 친다
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) if (floor(i, j) && floor(i + 1, j) && floor(i, j + 1) && floor(i + 1, j + 1)) g[j * n + i] = g[j * n + i + 1] = g[(j + 1) * n + i] = g[(j + 1) * n + i + 1] = 0;
  const land = makeLand(g, n, cx - W, cy - W), from = distMap(land, x, y), cells = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const px = cx - W + i + 0.5, py = cy - W + j + 0.5, d = from.at(px, py); if (d >= 0) cells.push([px, py, d]); }
  // 보스 자리: 둘레가 트인 가장 먼 칸
  let boss = null; for (const q of cells) if ((!boss || q[2] > boss[2]) && land.open(q[0], q[1], C['rft.boss_open'])) boss = q;
  if (!boss || boss[2] < W) return (ctx.cache[key] = null);
  const back = distMap(land, boss[0], boss[1]), len0 = boss[2], homes = [];
  // 길 길이 비율 f 근처에서, 이미 놓은 자리들과 가장 멀리 떨어진 트인 칸
  const place = (lo, hi, others, near = 1e9) => {
    let best = null, bs = -1;
    for (const q of cells) { const b = back.at(q[0], q[1]); if (q[2] < lo || q[2] > hi || b > near || q[2] + b > len0 + L.detour || !land.open(q[0], q[1], 2)) continue; const sc = Math.min(...others.map((o) => len(o[0] - q[0], o[1] - q[1]))); if (sc > bs) { bs = sc; best = q; } }
    return best;
  };
  const N = C['rft.groups'];
  for (let k = 0; k < N; k++) {
    const f = L.first + (L.last - L.first) * (N > 1 ? k / (N - 1) : 0);
    const h = place((f - L.band) * len0, (f + L.band) * len0, [[x, y], [boss[0], boss[1]], ...homes]); if (h) homes.push(h);
  }
  if (homes.length < N) return (ctx.cache[key] = null);
  const elite = place(len0 - L.elite - 3, len0 - L.elite + 3, homes, L.elite + 4) || boss;
  let front = [boss[0], boss[1]]; while (back.at(front[0], front[1]) < L.front) { const d = from.dir(front[0], front[1]); if (!d) break; front = [front[0] + d[0], front[1] + d[1]]; }
  return (ctx.cache[key] = { cx, cy, w: W, land, from, back, boss: [boss[0], boss[1]], length: len0, homes: homes.map((h) => [h[0], h[1]]), elite: [elite[0], elite[1]], front });
}
// 지금 서 있는 땅: 도시, 또는 하고 있는 균열의 변형된 거리
export const planOf = (s, ctx) => (isRush(s) ? rushPlan(ctx) : isBoss(s) ? bossPlan(ctx) : planRift(ctx, s.run.x, s.run.y));
export const landOf = (s, ctx) => (s.mode === 'rift' && s.run ? planOf(s, ctx).land : ctx.city);
// 균열 무리 하나(RFT-05). 알아채기 전에는 제자리에 서 있다
function makeGroup(s, ctx, id, home, types, n, opt = {}) {
  const C = ctx.C, run = s.run, land = landOf(s, ctx), g = { id, home: [home[0], home[1]], tier: run.tier, elite: !!opt.elite, chasing: false, returning: false, cleared: false, fledAt: -1e9, mobs: [] };
  for (let i = 0; i < n; i++) {
    const a = rng(s.seed, 'mob', run.rift, id, i, 'a') * 2 * PI, rr = n > 1 ? C['rft.group_r'] * Math.sqrt(rng(s.seed, 'mob', run.rift, id, i, 'r')) : 0;
    let mx = home[0] + dcos(a) * rr, my = home[1] + dsin(a) * rr;
    if (land.at(mx, my) !== 0 || land.blocked(home[0], home[1], mx, my)) { mx = home[0]; my = home[1]; }
    const m = makeMob(s, ctx, types[i % types.length], run.tier, mobTrait(s, [id, i]), mx, my, { ...opt, attr: run.attr });
    m.g = id; m.hx = mx; m.hy = my; g.mobs.push(m);
  }
  run.groups.push(g);
}
function pickTypes(s, ctx, key) {          // 한 무리에 섞는 유형(CBT-02, cbt.wave_types 가지)
  const pool = D.MINION_TYPES.slice(), out = [];
  for (let i = 0; i < ctx.C['cbt.wave_types'] && pool.length; i++) out.push(pool.splice(Math.floor(rng(s.seed, 'mob', ...key, 'type', i) * pool.length), 1)[0]);
  return out;
}
export function makeMob(s, ctx, type, tier, trait, x, y, opt = {}) {
  const row = ctx.mobs[opt.elite ? '엘리트' : opt.boss ? '보스' : type];
  const w = ctx.C['cty.tier_hp'][tier - 1], h = ctx.C['cty.tier_dmg'][tier - 1];   // 체력과 때리는 힘은 따로 오른다. 러너의 체력은 피해만큼 빨리 자라지 않는다
  return {
    id: 'm' + (++s.cb.seq), type, kind: (trait || '오류') + ' ' + (opt.boss ? '보스' : opt.elite ? '엘리트' : type),
    trait, tier, x, y, hp: row['체력'] * w, max: row['체력'] * w, r: row['반경 m'],
    spd: ctx.C['rft.mob_speed'] * row['속도 배'], dmg: row['피해'] * h, cdMax: sec(ctx, row['공격 간격 초']), range: row['사거리 m'],
    cd: 0, st: noSt(),
    mode: 'idle', timer: 0, dx: 0, dy: 0, elite: !!opt.elite, boss: !!opt.boss, weak: false, seal: 0, hitOnce: false,
    attr: opt.attr || null,
  };
}

// ───────── 한 번 행동(DGE-04) ─────────
export function step(state, action, ctx) {
  const s = clone(state); s.fx = [];
  const C = ctx.C, a = action;
  const menuOk = s.mode === 'field';                                    // 도시에서는 언제나, 균열 안에서는 안 됨(RFT-07)
  const ok = (cond, why) => { if (!cond) note(s, 'deny', { why }); return cond; };
  switch (a.t) {
    case 'pickArm': {                                                   // 시작 팔 부품(SKL-14), 흐름 「처음 시작」 3~5
      if (!ok(s.mode === 'start' && D.FAMILIES.includes(a.family), '지금은 고를 수 없음')) break;
      s.gear.arm = newPart(s, 'arm', a.family, 0); s.gear.skin = newPart(s, 'skin', null, 0); s.gear.nerve = newPart(s, 'nerve', null, 0);
      const st = startPoint(ctx);
      s.runner = newRunner(s, ctx, st[0], st[1]);
      s.mode = 'field';
      openCity(s, ctx);
      break;
    }
    case 'door': {                                                      // 불 켜진 문으로 들어간다(CTY-08). 등급은 자리가 정하고, 벅찬 곳도 막지 않는다
      const p = s.places.find((x) => x.id === a.place);
      if (!ok(s.mode === 'field' && p, '들어갈 수 없음')) break;
      if (!ok(atDoor(s, ctx, p), '문에서 멀다')) break;
      enterPlace(s, ctx, p);
      break;
    }
    case 'quick': {                                                     // 바로 입장(CTY-09, 테스트 기간만): 도시 어디서나, 또는 한 판이 끝난 자리에서 등급을 골라 들어간다. 나오면 있던 자리
      if (!ok(C['rsh.test_open'] && (s.mode === 'field' || (inRoom(s) && (s.run.dead || s.run.opened))), '지금은 들어갈 수 없음')) break;
      const L = s.places.filter((x) => x.kind === 'rush' && x.tier === a.tier), p = a.boss ? quickBoss(s, clamp(Math.round(a.tier) || 1, 1, C['cty.tiers']), a.boss) : L.find((x) => x.id === (a.place || s.run?.place)) || L[0];   // place: 그 등급의 문 셋 가운데 고른 것, boss: 고른 보스(BOS-01)
      if (!ok(p, '그 등급의 문이 없음')) break;
      if (s.mode === 'rift') leaveRun(s, ctx);
      const at = [s.runner.x, s.runner.y], face = [s.runner.fx, s.runner.fy]; enterPlace(s, ctx, p); [s.runner.fieldX, s.runner.fieldY] = at; s.run.out = face;
      break;
    }
    case 'grow': {                                                      // 90초 폭주: 이 안에서만 키울 스킬 고르기(RSH-03)
      if (!ok(isRush(s) && s.run.phase === 'pick' && s.run.cards[a.i], '지금은 고를 수 없음')) break;
      pickCard(s, ctx, a.i);
      break;
    }
    case 'box': {                                                       // 90초 폭주: 보상 상자 열기(RSH-05)
      if (!ok(nearBox(s, ctx), '상자에서 멀다')) break;
      if (isBoss(s)) openBossBox(s, ctx); else openRushBox(s, ctx);
      break;
    }
    case 'enter': {                                                     // 입구에서 등급을 고르고 들어간다(RFT-03, RFT-05)
      const r = s.rifts.find((x) => x.id === a.rift && !x.cleared);
      if (!ok(s.mode === 'field' && r, '들어갈 수 없음')) break;
      if (!ok(len(r.x - s.runner.x, r.y - s.runner.y) <= C['rft.enter_r'] * 2, '입구에서 멀다')) break;
      if (!ok(a.tier >= r.tiers[0] && a.tier <= r.tiers[1] && a.tier <= s.openTier, '잠긴 등급')) break;
      startRun(s, ctx, r, a.tier);
      break;
    }
    case 'travel': {                                                    // 찾은 문으로 바로 이동(FLD-05). 되풀이해 걷지 않게(DG-03)
      const p = s.places.find((x) => x.id === a.place), r = p || s.rifts.find((x) => x.id === a.rift && !x.cleared);
      if (!ok(s.mode === 'field' && r, '갈 수 없음')) break;
      if (!ok(r.found, '아직 찾지 못한 문')) break;
      [s.runner.x, s.runner.y] = p ? doorFront(p, 3) : [r.x, r.y - C['rft.enter_r']];
      s.runner.roll = 0; note(s, 'travel', { id: r.id });
      break;
    }
    case 'retryBoss': {                                                 // 보스 앞에서 다시(RFT-08)
      if (!ok(s.run && s.run.dead && s.run.atBoss, '보스 앞이 아님')) break;
      const p = planRift(ctx, s.run.x, s.run.y);
      standUp(s, ctx, p.front[0], p.front[1]); startBoss(s, ctx);
      break;
    }
    case 'restart': {                                                   // 입구에서 다시: 정리한 무리는 다시 나오지 않는다(RFT-08, DG-03)
      if (!ok(s.run && s.run.dead, '판이 끝나지 않음')) break;
      if (isBoss(s)) { restartBoss(s, ctx); break; }
      if (isRush(s)) { restartRush(s, ctx); break; }                    // 처음부터 바로 다시(RSH-05)
      s.run.atBoss = false; s.run.phase = 'go';
      standUp(s, ctx, s.run.x, s.run.y);
      break;
    }
    case 'leave': {                                                     // 나가기: 90초 폭주는 언제든(상자를 열지 않았으면 상자만 없음, RSH-05). 균열은(RFT-05) 끝났거나 쓰러졌을 때, 또는 입구로 걸어 돌아왔을 때
      if (!ok(s.run && (inRoom(s) || s.run.dead || s.run.phase === 'done' || atGate(s, ctx)), '입구로 돌아가야 나갈 수 있음')) break;
      leaveRun(s, ctx);
      break;
    }
    case 'pick': {                                                      // 줍기(RFT-09): 이름표를 눌러 받는다. 거리 fld.pick_r 안에서만. 상자를 연 뒤에는 결과 창에서 골라 받으므로 거리를 보지 않는다
      const d = (s.ground || []).find((x) => x.id === a.id && (x.where || 'field') === s.mode);
      if (!ok(d, '이미 없는 보상')) break;
      if (!ok((inRoom(s) && s.run.opened) || len(d.x - s.runner.x, d.y - s.runner.y) <= C['fld.pick_r'], '너무 멀다 — 가까이 가서 줍기')) break;
      if (!ok(d.kind !== 'item' || !bagFull(s, ctx), `가방이 가득 찼다(${bagCount(s)} / ${C['ger.bag_max']}) — 버리거나 합친 뒤 줍는다`)) break;
      s.ground = s.ground.filter((x) => x !== d);
      takeDrop(s, d);
      break;
    }
    case 'equip': {                                                     // SKL-09
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      s.equipped = slotList(s, ctx, a.slots || []);
      break;
    }
    case 'variant': {                                                   // 직업 스킬 변형 고르기(SKL-14 Ⅲ등급)
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      const j = ctx.jobs[a.job]; if (!ok(j && j['종류'] === '기본' && jobGrade(s, a.job) >= 3, 'Ⅲ등급 기본 직업만 변형을 고른다')) break;
      if (!ok(C['skl.job_variant'][a.pick] !== undefined, '없는 변형')) break;
      if (!s.jobVar) s.jobVar = {};
      s.jobVar[a.job] = a.pick;
      break;
    }
    case 'fit': {                                                       // 개조 부품 끼우기(GER-01)
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      const i = s.gear.bag.findIndex((p) => p.id === a.item); if (!ok(i >= 0, '없는 부품')) break;
      const p = s.gear.bag[i], old = s.gear[p.slot];
      s.gear.bag.splice(i, 1, ...(old ? [old] : [])); s.gear[p.slot] = p;   // 벗은 것은 끼운 것이 있던 자리로: 나머지가 당겨지면 가리키던 물건이 바뀌어 엉뚱한 것을 강화하게 된다(GER-14)
      if (old) { p.chips = old.chips; old.chips = []; }   // 꽂힌 칩은 새 부품으로 옮긴다
      s.runner.hp = Math.min(s.runner.hp, maxHp(s, ctx));
      break;
    }
    case 'plug': {                                                      // 속성 칩 꽂기·빼기(GER-13). 판 밖에서 비용 없이
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      const part = s.gear[a.part]; if (!ok(part, '없는 부위')) break;
      for (const k of D.PARTS) if (s.gear[k]) s.gear[k].chips = s.gear[k].chips.filter((c) => c !== a.chip);
      if (a.off) break;                                                 // 이 칩만 뺀다
      if (a.chip && s.chips.some((c) => c.id === a.chip)) part.chips = [a.chip].concat(part.chips.filter((c) => c !== a.chip)).slice(0, C['ger.chip_slots']);
      else part.chips = [];
      break;
    }
    case 'upgrade': {                                                   // 강화는 실패하지 않는다(GER-08)
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      const it = findItem(s, a.item); if (!ok(it, '없는 물건')) break;
      if (!ok(it.up < C['ger.max_upgrade'], '최대 강화')) break;
      const cost = upgradeCost(s, ctx, it);
      if (!ok(s.credit >= cost.credit && totalMat(s) >= cost.mat, '재화·재료가 모자람')) break;
      s.credit -= cost.credit; takeMat(s, cost.mat);
      it.up += 1;
      note(s, 'upgrade', { item: it.id, up: it.up });
      break;
    }
    case 'merge': {                                                     // 합성(GER-09): 같은 칸·같은 등급 ger.merge_n 개 → 한 등급 위 하나. 강화는 가장 높은 것, 결과는 확정
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      const ids = [...new Set(a.ids || [])], n = C['ger.merge_n'];
      const plugged = new Set(D.PARTS.flatMap((k) => s.gear[k]?.chips || []));
      const parts = ids.map((id) => s.gear.bag.find((p) => p.id === id)), chips = ids.map((id) => s.chips.find((c) => c.id === id && !plugged.has(id)));
      const list = parts.every(Boolean) ? parts : chips.every(Boolean) ? chips : null;
      if (!ok(list && list.length === n, `같은 것 ${n}개가 필요함`)) break;
      if (!ok(!list.some((x) => x.lock), '잠근 것은 합성에 쓸 수 없음')) break;
      if (!ok(!list.some((x) => inSets(s, x.id)), '세트에 담은 것은 합성에 쓸 수 없음')) break;
      const f = list[0], chip = list === chips;
      if (!ok(list.every((x) => x.grade === f.grade && (chip ? x.attr === f.attr : x.slot === f.slot)), '같은 칸·같은 등급만')) break;
      if (!ok(f.grade < C['ger.grades'].length - 1, '가장 높은 등급')) break;
      const best = list.reduce((m, x) => (x.up > m.up ? x : m), f);
      const made = chip ? { id: 'c' + (++s.itemSeq), attr: f.attr, grade: f.grade + 1, up: best.up }
        : { ...newPart(s, f.slot, best.family, f.grade + 1), up: best.up };
      if (chip) { s.chips = s.chips.filter((c) => !ids.includes(c.id)); s.chips.push(made); }
      else { s.gear.bag = s.gear.bag.filter((p) => !ids.includes(p.id)); s.gear.bag.push(made); }   // 합성한 부품에 꽂혀 있던 칩은 빠져 가방으로
      note(s, 'merge', { item: made, chip });
      break;
    }
    case 'lock': {                                                      // 잠그기·풀기(GER-14): 잠근 것은 합성에 쓰이지 않는다. 건물 안에서도 된다
      const it = findItem(s, a.item); if (!ok(it, '없는 물건')) break;
      it.lock = !it.lock; break;
    }
    case 'toss': {                                                      // 버리기(GER-14): 받는 것은 없다. 마지막에 버린 묶음 하나는 되찾을 수 있다. 잠근 것·세트에 담은 것·끼운 것은 버리지 않는다. 건물 안에서도 된다
      const on = new Set(D.PARTS.flatMap((k) => s.gear[k]?.chips || [])), ids = new Set((a.ids || []).filter((id) => { const it = s.gear.bag.find((p) => p.id === id) || s.chips.find((c) => c.id === id && !on.has(id)); return it && !it.lock && !inSets(s, id); }));
      if (!ok(ids.size, '버릴 수 있는 것이 없음')) break;
      s.tossed = { bag: s.gear.bag.filter((p) => ids.has(p.id)), chips: s.chips.filter((c) => ids.has(c.id)) };
      s.gear.bag = s.gear.bag.filter((p) => !ids.has(p.id)); s.chips = s.chips.filter((c) => !ids.has(c.id));
      note(s, 'toss', { n: ids.size });
      break;
    }
    case 'untoss': {                                                    // 마지막에 버린 것 되찾기(GER-14)
      const q = s.tossed; if (!ok(q, '되찾을 것이 없음')) break;
      s.gear.bag.push(...q.bag); s.chips.push(...q.chips); s.tossed = null;
      note(s, 'untoss', { n: q.bag.length + q.chips.length });
      break;
    }
    case 'lockAll': {                                                   // 고른 것을 한 번에 잠그기·풀기(GER-14)
      for (const id of a.ids || []) { const it = findItem(s, id); if (it) it.lock = !!a.on; }
      break;
    }
    case 'setSave': {                                                   // 차림 세트(GER-15): 지금 낀 부품·칩·스킬 칸을 한 벌로 기억한다. 물건은 그대로 있고 번호만 적는다
      if (!ok([0, 1, 2].includes(a.i), '없는 세트')) break;
      if (!s.sets) s.sets = [null, null, null];
      s.sets[a.i] = { parts: Object.fromEntries(D.PARTS.filter((k) => s.gear[k]).map((k) => [k, { id: s.gear[k].id, chips: [...s.gear[k].chips] }])), skills: [...s.equipped] };
      break;
    }
    case 'setUse': {                                                    // 세트로 갈아입기(GER-15)
      if (!ok(menuOk, '건물 안에서는 바꿀 수 없음')) break;
      const q = s.sets?.[a.i]; if (!ok(q, '빈 세트')) break;
      const old = D.PARTS.map((k) => s.gear[k]).filter(Boolean); for (const p of old) p.chips = [];
      for (const k of D.PARTS) {
        const w = q.parts[k], i = w ? s.gear.bag.findIndex((p) => p.id === w.id) : -1;
        if (i >= 0) { const [p] = s.gear.bag.splice(i, 1, ...(s.gear[k] ? [s.gear[k]] : [])); s.gear[k] = p; }
        else if (!w && s.gear[k] && k !== 'arm') { s.gear.bag.push(s.gear[k]); s.gear[k] = null; }   // 담을 때 비어 있던 자리는 비운다(팔은 늘 있어야 한다)
        if (s.gear[k]) s.gear[k].chips = w ? w.chips.filter((c) => s.chips.some((x) => x.id === c)).slice(0, C['ger.chip_slots']) : [];
      }
      s.equipped = slotList(s, ctx, q.skills);
      s.runner.hp = Math.min(s.runner.hp, maxHp(s, ctx));
      break;
    }
    case 'talk': {                                                      // 동네 사람에게 말 걸기. 쉼터는 체력·마나·물약을 채운다
      const n = npcSpots(ctx).find((x) => x.id === a.npc);
      if (!ok(s.mode === 'field' && n && len(n.x - s.runner.x, n.y - s.runner.y) <= C['fld.npc_r'], '가까이 가서 말 걸기')) break;
      if (n.role === '쉼터') { grow(s, ctx, '휴식', 1); s.runner.hp = maxHp(s, ctx); s.runner.st = noSt(); refill(s, ctx); note(s, 'rest'); }
      else note(s, 'talk', { npc: n.id });
      break;
    }
    case 'assist': s.settings.assist = !!a.on; s.deathsAssist = 0; break; // CBT-06
    default: note(s, 'deny', { why: '모르는 행동' });
  }
  if (a.t !== 'assist') s.log.push(a);
  return s;
}
function findItem(s, id) {
  for (const k of D.PARTS) if (s.gear[k]?.id === id) return s.gear[k];
  return s.gear.bag.find((p) => p.id === id) || s.chips.find((c) => c.id === id) || null;
}
// 강화 비용(GER-08): 재화 = ger.upgrade_base × ger.upgrade_growth^강화, 재료 ger.upgrade_mat 개
export function upgradeCost(s, ctx, it) {
  return { credit: Math.round(ctx.C['ger.upgrade_base'] * ctx.C['ger.upgrade_growth'] ** it.up), mat: ctx.C['ger.upgrade_mat'] };
}
const totalMat = (s) => Object.values(s.materials).reduce((a, b) => a + Math.floor(b), 0);
function takeMat(s, n) {                     // 가장 많이 가진 속성 재료부터 쓴다(어느 재료를 쓸지는 정해지지 않음 — 보고 「결정할 것」)
  while (n > 0) {
    const k = Object.keys(s.materials).sort((a, b) => s.materials[b] - s.materials[a] || (a < b ? -1 : 1))[0];
    if (!k || s.materials[k] < 1) return;
    s.materials[k] -= 1; n--;
  }
}

// 동네 사람 자리: 시작 자리 둘레 fld.npc_ring 에서 트인 바닥(자리는 늘 같아서 state 에 넣지 않는다)
export function npcSpots(ctx) {
  if (ctx.cache.npcs) return ctx.cache.npcs;
  const [sx, sy] = startPoint(ctx), R = ctx.C['fld.npc_ring'], out = [];
  D.NPCS.forEach((n, i) => {
    for (const see of [true, false]) for (let k = 0; k < 32; k++) {
      const a = (i / D.NPCS.length + k / 32) * 2 * PI + PI / 2, x = Math.round(sx + dcos(a) * R) + 0.5, y = Math.round(sy + dsin(a) * R) + 0.5;
      if (ctx.city.open(x, y, 1) && (!see || inView(ctx, x, y, 2)) && out.every((o) => len(o.x - x, o.y - y) > R * 0.7)) { out.push({ ...n, x, y }); return; }
    }
    out.push({ ...n, x: sx + 1.5 * (i + 1), y: sy });
  });
  return (ctx.cache.npcs = out);
}
// 카메라(남쪽)에서 이 자리가 보이는지: 남쪽 fld.view_m 안에, 좌우 w m 폭으로 건물이 없다
const inView = (ctx, x, y, w) => { for (let d = 1; d <= ctx.C['fld.view_m']; d++) for (let e = -w; e <= w; e += 2) if (ctx.city.at(x + e, y - d) !== 0) return false; return true; };
export function startPoint(ctx) {                   // 시작 자리: 구역 가운데에서 가장 가까운 트인 바닥. 첫 화면에서 러너와 동네 사람이 건물에 가리지 않는 곳
  if (ctx.cache.start) return ctx.cache.start;
  for (const see of [true, false]) for (let r = 0; r < 300; r += 2) for (let a = 0; a < 16; a++) {
    const x = Math.round(dcos(a * PI / 8) * r) + 0.5, y = Math.round(dsin(a * PI / 8) * r) + 0.5;
    if (ctx.city.open(x, y, 3) && (!see || inView(ctx, x, y, 8))) return (ctx.cache.start = [x, y]);
  }
  return [0.5, 0.5];
}
function newRunner(s, ctx, x, y) {
  const F = ctx.C['cbt.flask_max'];
  return { x, y, hp: maxHp(s, ctx), mp: maxMp(s, ctx), fx: 1, fy: 0, moving: 0, st: noSt(), cds: {}, inB: -1, tank: 0, fieldX: x, fieldY: y,
    roll: 0, rdx: 0, rdy: 0, flasks: [F, F], heal: [], cast: null };
}

// ───────── 균열 판(RFT-05, 07, 08) ─────────
function startRun(s, ctx, rift, tier) {
  const C = ctx.C, p = planRift(ctx, rift.x, rift.y), N = C['cbt.base_count'] + tier * C['cbt.count_per_tier'];
  s.runner.fieldX = rift.x; s.runner.fieldY = rift.y - C['rft.enter_r'];   // 나오면 입구 앞
  s.run = { rift: rift.id, x: rift.x, y: rift.y, tier, attr: rift.attr, trait: rift.trait, type: rift.type, phase: 'go', groups: [], atBoss: false, dead: false, startT: s.t, bossT: 0, deaths: 0, reward: null };
  s.mode = 'rift';
  // 무리 rft.groups 개(CBT-02: 수 = cbt.base_count + 등급 × cbt.count_per_tier)와 보스 앞 엘리트를 미리 세워 둔다
  p.homes.forEach((h, k) => makeGroup(s, ctx, 'g' + k, h, pickTypes(s, ctx, [rift.id, 'g', k]), N));
  makeGroup(s, ctx, 'elite', p.elite, [pick(D.MINION_TYPES, rng(s.seed, 'mob', rift.id, 'elite'))], 1, { elite: true });
  standUp(s, ctx, rift.x, rift.y);
  note(s, 'enter', { rift: rift.id, tier });
}
export const atGate = (s, ctx) => s.mode === 'rift' && !!s.run && len(s.runner.x - s.run.x, s.runner.y - s.run.y) <= ctx.C['rft.enter_r'] * 2;
// 판 시작·입구에서 다시·보스 앞에서 다시: (x, y) 에서 체력 가득으로 선다. 남은 무리는 제자리에서 체력을 되찾는다(RFT-08)
export function standUp(s, ctx, x, y) {
  s.run.dead = false;
  s.cb.mobs = []; s.cb.shots = []; s.cb.tele = []; s.cb.areas = [];
  for (const g of s.run.groups) { if (g.cleared) continue; g.chasing = g.returning = false; for (const m of g.mobs) if (!m.sealed) Object.assign(m, { x: m.hx, y: m.hy, hp: m.max, st: noSt(), mode: 'idle', cd: 0, timer: 0, weak: false, seal: 0, seed: null, mark: 0 }); }
  s.runner.x = x; s.runner.y = y;
  s.runner.hp = maxHp(s, ctx); s.runner.st = noSt();
  s.runner.cds = {}; s.runner.tank = 0; s.runner.guard = 0; s.runner.iframe = 0; refill(s, ctx);
  s.fired = {};
}
const mobTrait = (s, key) => s.run.trait || pick(D.TRAITS, rng(s.seed, 'mob', s.run.rift, ...key, 'trait'));   // 야생 오류는 섞임
export const twiceBoss = (run) => run.type === D.RIFT_TYPES.공장.name;   // 두 번 변신하는 보스 = 공장(기계 구역)의 과열 용광로(CBT-05)
const enterPlace = (s, ctx, p) => (p.kind === 'boss' ? startBossRun : startRush)(s, ctx, p);   // 불 켜진 문의 건물마다 다른 판
function startBoss(s, ctx) {                 // 보스: 패턴 cbt.boss_patterns 개(CBT-05)
  const run = s.run; run.phase = 'boss'; run.atBoss = true; run.bossT = s.t;
  const m = makeBoss(s, ctx, ...planRift(ctx, run.x, run.y).boss, twiceBoss(run)); m.mode = 'chase'; s.cb.mobs.push(m);
  note(s, 'boss', { pats: m.pats });
}
export function makeBoss(s, ctx, x, y, twice) {   // 이 판의 보스 하나: 쓸 공격과 2단계에 더할 공격을 고른다
  const C = ctx.C, run = s.run;
  const [lo, hi] = C['cbt.boss_patterns'];
  const nPat = lo + Math.floor(rng(s.seed, 'mob', run.rift, 'npat') * (hi - lo + 1));
  const pool = D.BOSS_PATTERNS.slice(), pats = [];
  for (let i = 0; i < nPat; i++) pats.push(pool.splice(Math.floor(rng(s.seed, 'mob', run.rift, 'pat', i) * pool.length), 1)[0]);
  const extra = pool.length ? pool[Math.floor(rng(s.seed, 'mob', run.rift, 'pat2') * pool.length)] : null;   // 2단계에 더하는 패턴
  const m = makeMob(s, ctx, '보스', run.tier, mobTrait(s, ['b']), x, y, { boss: true, attr: run.attr });
  m.pats = pats; m.extra = extra; m.phase = 1; m.pcd = {}; m.busy = 0; m.twice = twice;
  pats.forEach((p, i) => (m.pcd[p] = sec(ctx, 1.5 + i)));          // 첫 패턴은 바로 쏟아지지 않게 어긋나게(초 단위 계수가 아님: 순서만 엇갈림)
  return m;
}
function refill(s, ctx) {                   // 판 시작·보스 앞 다시·나가기: 마나·물약 가득
  const R = s.runner, F = ctx.C['cbt.flask_max'];
  R.mp = maxMp(s, ctx); R.flasks = [F, F]; R.heal = []; R.roll = 0;
}
function leaveRun(s, ctx) {
  // 보스를 봉인한 판은 줍지 않은 것도 챙겨 나온다(판이 멈춰 걸을 수 없으므로). 도중에 걸어 나오면 주운 것만 남고, 쓰러진 판은 그 판 보상이 없다
  if (s.ground) { for (const d of s.ground) if (d.where === 'rift' && s.run?.phase === 'done') takeDrop(s, d); s.ground = s.ground.filter((d) => d.where !== 'rift'); }
  s.mode = 'field';
  s.cb = { mobs: [], shots: [], tele: [], areas: [], seq: s.cb.seq };
  s.runner.x = s.runner.fieldX; s.runner.y = s.runner.fieldY; if (s.run?.out) [s.runner.fx, s.runner.fy] = s.run.out;   // 싸움터에서 마지막으로 겨눈 쪽을 그대로 보면, 나오자마자 벽 앞이었다
  s.runner.hp = maxHp(s, ctx); s.runner.st = noSt(); refill(s, ctx);
  s.run = null;
  note(s, 'leave');
}

// ───────── 고정 틱(CBT-07) ─────────
// sticks: 틱마다 {x, y} (길이 0~1 = 기울인 만큼). 받은 state 는 그대로 두고 새 state 를 돌려준다
export function advance(state, sticks, ctx) {
  const s = clone(state); s.fx = [];
  for (const st of sticks) tick(s, st, ctx);
  return s;
}
function tick(s, stick, ctx) {
  if (s.mode === 'start' || (s.run && (s.run.dead || s.run.phase === 'done' || s.run.phase === 'pick'))) return;   // 카드를 고르는 동안은 시간이 멈춘다(RSH-03)
  s.t++;
  const C = ctx.C, dt = ctx.dt, R = s.runner, inRift = s.mode === 'rift';
  // 1) 이동(FLD-02): 기울인 방향으로, 기울인 만큼 빠르게. 감전·멈춤·꺼짐이면 못 움직임(CBT-08)
  if (R.mp === undefined) Object.assign(R, { mp: maxMp(s, ctx), roll: 0, rdx: 0, rdy: 0, flasks: [C['cbt.flask_max'], C['cbt.flask_max']], heal: [], cast: null });   // 예전 저장 이어받기
  const manual = stick && stick.ax !== undefined;
  let sx = stick?.x || 0, sy = stick?.y || 0; const sl = len(sx, sy);
  if (sl > 1) { sx /= sl; sy /= sl; }
  const frozen = R.st.shock > 0 || R.st.stun > 0 || R.st.off > 0;
  if (frozen) { sx = 0; sy = 0; }
  // 구르기(Space): 움직이는 쪽(없으면 조준 쪽)으로 cbt.roll_m. 구르는 동안 맞지 않는다
  if (manual && stick.dodge && R.roll <= 0 && !frozen && !(inRoom(s) && R.rest > 0)) {
    if (inRoom(s)) { R.rest = sec(ctx, C['cbt.roll_s'] + C['edg.rest_s']); tryEdge(s, ctx); }   // 맞기 직전이면 간발의 회피(EDG-01)
    let dx = sx, dy = sy;
    if (len(dx, dy) < 0.05) { dx = stick.ax - R.x; dy = stick.ay - R.y; }
    if (len(dx, dy) < 1e-6) { dx = R.fx; dy = R.fy; }
    const dl = len(dx, dy) || 1, n = sec(ctx, C['cbt.roll_s']);
    R.roll = n; R.rdx = dx / dl * C['cbt.roll_m'] / n; R.rdy = dy / dl * C['cbt.roll_m'] / n;
    R.fx = dx / dl; R.fy = dy / dl;
    note(s, 'roll', { x: R.x, y: R.y });
  }
  // 물약(1 체력, 2 마나): cbt.flask_s 동안 나눠 찬다. 같은 물약이 차는 중이면 다시 못 마신다
  if (manual && stick.flask !== undefined && stick.flask !== null) {
    const k = stick.flask;
    if (R.flasks[k] >= 1 && !R.heal.some((h) => h.k === k)) {
      R.flasks[k] -= 1;
      const n = sec(ctx, C['cbt.flask_s']), tot = k === 0 ? maxHp(s, ctx) * C['cbt.flask_heal'] * (1 + growBonus(s, ctx, '휴식')) : maxMp(s, ctx) * C['cbt.mflask_heal'];   // 휴식 보상: 체력 물약이 더 찬다(SKL-15)
      R.heal.push({ k, per: tot / n, t: n });
      note(s, 'flask', { k });
    } else note(s, 'flaskEmpty', { k });
  }
  for (const h of R.heal) { if (h.k === 0) R.hp = Math.min(maxHp(s, ctx), R.hp + h.per); else R.mp = Math.min(maxMp(s, ctx), R.mp + h.per); h.t--; }
  R.heal = R.heal.filter((h) => h.t > 0);
  R.mp = Math.min(maxMp(s, ctx), R.mp + (C['cbt.mana_regen'] + partPower(ctx, s.gear.nerve) * C['ger.nerve_regen']) * dt);
  const sp = C['fld.walk_speed'] * dt * (1 + growBonus(s, ctx, '걷기') + jobStat(s, ctx, '이동')) * (over(s) ? C['edg.over_speed'] : 1);   // 걷기 보상(SKL-15), 직업 지속 능력(SKL-14)
  const ox = R.x, oy = R.y;
  if (R.iframe > 0) R.iframe--;
  if (R.safe > 0) R.safe--;
  if (R.ow > 0) R.ow--;
  if (R.guard > 0) R.guard--;
  if (R.roll > 0) { R.roll--; moveRunner(s, ctx, R.rdx, R.rdy); if (R.roll === 0) R.iframe = sec(ctx, growBonus(s, ctx, '피하기')); }   // 피하기 보상: 구르기 뒤 맞지 않는 시간(SKL-15)
  else moveRunner(s, ctx, sx * sp, sy * sp);
  const moved = len(R.x - ox, R.y - oy);
  R.moving = R.roll > 0 ? 0 : moved / dt;
  grow(s, ctx, '걷기', moved);   // 어디서든 움직인 만큼(SKL-15)
  if (R.roll <= 0 && sl > 0.05) { R.fx = sx / Math.max(sl, 1e-9); R.fy = sy / Math.max(sl, 1e-9); }
  // 2) 도시: 싸움이 없다(FLD-01). 건물 상자·입구 찾기만 보고 끝낸다
  if (!inRift) {
    for (const id of Object.keys(R.cds)) if (R.cds[id] > 0) R.cds[id]--;
    R.cast = null; statusTick(s, ctx, R, true); R.hp = Math.max(1, R.hp);
    fieldTick(s, ctx); jobTick(s, ctx);
    const p = walkIn(s, sx, sy); if (p) enterPlace(s, ctx, p);   // 문으로 걸어 들어감(CTY-08)
    return;
  }
  if (moved > 0) addAct(s, ctx, '걷기', moved);   // 걷기 행동 수치는 균열 안에서만(SKL-02)
  const world = !inRoom(s) || (edgeTick(s), worldTurn(s, ctx, R.x - ox, R.y - oy));   // 간발의 회피로 느려진 동안 몹·탄·예고·남은 시간은 드물게만 움직인다(EDG-01)
  if (!world) ; else if (isRush(s)) rushTick(s, ctx, moved); else if (isBoss(s)) bossRunTick(s, ctx); else riftTick(s, ctx);
  if (s.run.phase === 'pick') return;
  // 3) 몹 움직임과 공격
  const all = mobsOf(s);
  if (world) { for (const m of all) mobTick(s, ctx, m); separate(s, ctx, all); }
  if (manual && stick.burst) overload(s, ctx);   // 과부하(EDG-02)
  // 4) 러너 공격(CBT-01): 기본 공격은 저절로 가장 가까운 적에게, 스킬은 누르는 동안. 화면 없는 실행기는 모두 자동
  const calm = isBoss(s) && s.run.phase === 'go';   // 기다리는 보스를 저절로 때려 깨우지 않는다(BOS-02)
  if (manual) { manualFire(s, ctx, all, stick); if (stick.auto && stick.cast !== '기본 공격' && !calm) autoBasic(s, ctx, all); } else if (!calm) autoFire(s, ctx, all);
  // 5) 탄·예고·장판
  if (world) { shotsTick(s, ctx, all); teleTick(s, ctx, all); }
  areasTick(s, ctx, all);
  // 6) 상태 시간 줄이기·감염 피해
  statusTick(s, ctx, R, true);
  if (world) for (const m of all) statusTick(s, ctx, m, false);
  // 7) 봉인(CBT-03)·정리
  sealTick(s, ctx, all);
  jobTick(s, ctx);
  // 8) 죽음
  if (R.hp <= 0) onDeath(s, ctx);
}
// 몸 하나를 벽에 막히며 움직인다(축마다 따로 미끄러짐). 큰 몹도 골목을 지나게 벽에 닿는 반지름은 cbt.wall_r(반 칸 아래)까지만 본다
export function moveBody(s, ctx, b, dx, dy, r0) {
  const c = landOf(s, ctx), r = Math.min(r0, ctx.C['cbt.wall_r']), free = (x, y) => !c.solid(x - r, y - r) && !c.solid(x + r, y - r) && !c.solid(x - r, y + r) && !c.solid(x + r, y + r);
  if (dx && dy && free(b.x + dx, b.y + dy)) { b.x += dx; b.y += dy; return; }   // 비스듬히 먼저: 엇갈린 골목에서 두 축이 서로 막지 않게
  if (free(b.x + dx, b.y)) b.x += dx;
  if (free(b.x, b.y + dy)) b.y += dy;
}
// 러너는 벽 말고도 거리 물건·동네 사람·보상 상자에 막힌다(FLD-08). 정면으로 막히면 비스듬히 비켜 간다 — 볼라드 하나에 멈춰 서지 않게
//   이미 겹친 자리(예전 저장, 발밑에 생긴 상자)에서는 막지 않아 언제나 빠져나올 수 있다
export function moveRunner(s, ctx, dx, dy) {
  const R = s.runner, C = ctx.C, c = landOf(s, ctx), r = C['cbt.wall_r'], f = C['fld.body_r'], room = inRoom(s);
  if (!dx && !dy) return;
  const prop = s.mode !== 'rift' && !ctx.city.prop(R.x, R.y) ? ctx.city.prop : null;
  const round = s.mode !== 'rift' ? npcSpots(ctx).map((n) => [n.x, n.y]) : room && s.run.phase === 'loot' ? [roomOf(s).box] : [];
  const free = (x, y) => !c.solid(x - r, y - r) && !c.solid(x + r, y - r) && !c.solid(x - r, y + r) && !c.solid(x + r, y + r) && !prop?.(x, y)
    && !round.some(([bx, by]) => { const d = len(bx - x, by - y); return d < f && d < len(bx - R.x, by - R.y); });
  const go = (x, y) => free(R.x + x, R.y + y) && (R.x += x, R.y += y, true);
  if (go(dx, dy)) return;
  // 옆으로 1 m 안에 앞이 트인 자리가 있으면 가까운 쪽으로 비켜 간다. 노점·차처럼 넓은 것 앞에서는 멈춘다
  if (prop || round.length) {
    const l = len(dx, dy), ux = dx / l, uy = dy / l;
    for (let w = 0.25; w <= 1; w += 0.25) for (const q of [1, -1]) { const x = R.x - uy * w * q, y = R.y + ux * w * q; if (free(x, y) && free(x + ux * 0.25, y + uy * 0.25) && free(x + ux * 0.5, y + uy * 0.5) && go(-uy * l * q, ux * l * q)) return; }
  }
  if (dx) go(dx, 0); if (dy) go(0, dy);
}
export const blocked = (s, ctx, x0, y0, x1, y1) => landOf(s, ctx).blocked(x0, y0, x1, y1);
export const solidAt = (s, ctx, x, y) => landOf(s, ctx).solid(x, y);
// 몹이 러너 쪽으로 가는 방향: 곧장 보이면 곧장, 벽이 막으면 돌아가는 길로
export function toRunner(s, ctx, m) {
  const R = s.runner, land = landOf(s, ctx);
  if (!land.clear(m.x, m.y, R.x, R.y, ctx.C['cbt.wall_r'])) {
    const k = s.run.rift + ':' + Math.floor(R.x) + ',' + Math.floor(R.y);   // 러너가 다른 칸으로 옮길 때만 다시 센다
    if (ctx.cache.flowKey !== k) { ctx.cache.flowKey = k; ctx.cache.flow = distMap(land, R.x, R.y, 3); }
    const d = ctx.cache.flow.dir(m.x, m.y); if (d) return d;
  }
  const dx = R.x - m.x, dy = R.y - m.y, d = len(dx, dy) || 1e-9; return [dx / d, dy / d];
}

// ───────── 도시(FLD) ─────────
function fieldTick(s, ctx) {
  const C = ctx.C, R = s.runner, c = ctx.city;
  const v = c.at(R.x, R.y); R.inB = v >= 2 ? v - 2 : -1;
  // 상자: 닿으면 열린다(FLD-03, FLD-06). 쫓기는 동안에도 열 수 있다
  if (R.inB >= 0) {
    const bid = R.inB, boxes = boxesOf(ctx, s.seed, bid), got = s.surveyed[bid] || 0;
    if (got >= 0) boxes.forEach(([bx, by], i) => {
      if ((s.surveyed[bid] || 0) & (1 << i)) return;
      if (len(bx - R.x, by - R.y) > C['fld.box_r']) return;
      s.surveyed[bid] = (s.surveyed[bid] || 0) | (1 << i);
      note(s, 'box', { bid, i, x: bx, y: by });
      if (s.surveyed[bid] === (1 << boxes.length) - 1) surveyDone(s, ctx, bid);
    });
  }
  // 문 찾기(FLD-05): fld.find_m 안까지 가 본 문은 큰 지도에 남고 바로 이동할 수 있다
  for (const r of s.rifts) if (!r.found && len(r.x - R.x, r.y - R.y) <= C['fld.find_m']) { r.found = true; note(s, 'found', { type: r.type }); }
  for (const p of s.places) if (!p.found && len(p.x - R.x, p.y - R.y) <= C['fld.find_m']) { p.found = true; note(s, 'found', { type: D.PLACE_NAME[p.kind], tier: p.tier }); }
}
// 균열 무리: 알아채기(rft.aggro_m)·포기(자리 기준 rft.leash_m, RFT-05). 따돌리기 보상으로 알아채는 거리가 준다(절반까지, SKL-15)
function groupsTick(s, ctx) {
  const C = ctx.C, R = s.runner, land = landOf(s, ctx);
  const aggroR = C['rft.aggro_m'] * Math.max(0.5, 1 - growBonus(s, ctx, '따돌리기') - jobStat(s, ctx, '알아챔'));
  for (const g of s.run.groups) {
    if (g.cleared) continue;
    const live = g.mobs.filter((m) => !m.weak);
    if (!g.chasing && !g.returning && live.some((m) => len(m.x - R.x, m.y - R.y) < aggroR && !land.blocked(m.x, m.y, R.x, R.y))) wake(s, g);   // 벽 너머는 알아채지 못한다
    if (g.chasing && live.some((m) => len(m.x - g.home[0], m.y - g.home[1]) > C['rft.leash_m'])) {
      g.chasing = false; g.returning = true;
      for (const m of g.mobs) if (!m.weak) { m.mode = 'return'; m.hp = m.max; m.st = noSt(); }
      note(s, 'leash', { g: g.id }); grow(s, ctx, '따돌리기', 1);
      if ((s.t - g.fledAt) * ctx.dt >= C['skl.flee_cd']) addAct(s, ctx, '따돌림', 1);   // 같은 무리는 skl.flee_cd 안에 다시 안 셈(SKL-02)
      g.fledAt = s.t;
    }
    if (g.returning && g.mobs.every((m) => m.weak || m.mode === 'idle')) g.returning = false;
  }
}
function wake(s, g) {
  g.chasing = true; for (const m of g.mobs) if (!m.weak) m.mode = 'chase';
  if (g.elite) note(s, 'elite', { type: g.mobs[0].type }); else note(s, 'aggro', { g: g.id, x: g.home[0], y: g.home[1] });
}
// 건물 하나를 다 열었을 때(FLD-03): 그 건물 용도 속성의 지식 조각을 늘 하나 이상
function surveyDone(s, ctx, bid) {
  const C = ctx.C, b = ctx.city.buildings[bid];
  let attr = D.USE_ATTR[b.use];
  if (knowCount(s, attr) >= C['knw.per_attr']) {             // 이미 다 모은 속성 → 덜 모은 속성으로 바꿔 준다
    attr = D.ATTRS.slice().sort((a, c) => knowCount(s, a) - knowCount(s, c) || (s.pieces[a] || 0) - (s.pieces[c] || 0))[0];
  }
  let grade = pickW(C['fld.survey_grade'], rng(s.seed, 'survey', bid, 'grade'));
  if (grade === '보통' && s.pity.survey >= C['fld.survey_pity']) grade = '좋음';   // 운 보정
  s.pity.survey = grade === '보통' ? s.pity.survey + 1 : 0;
  const res = { bid, grade, attr, pieces: 0, mat: 0, know: false };
  if (grade === '드묾') { addKnowledge(s, ctx, attr); res.know = true; }
  else {
    res.pieces = C['fld.survey_pieces'][grade] + (rng(s.seed, 'survey', bid, 'grow') < growBonus(s, ctx, '조사') + jobStat(s, ctx, '조각') ? 1 : 0);   // 조사 보상: 조각 하나 더(SKL-15)
    addPieces(s, ctx, attr, res.pieces);
    if (grade === '좋음') { res.mat = C['fld.survey_mat']; s.materials[attr] = (s.materials[attr] || 0) + res.mat; }
  }
  addAct(s, ctx, '조사', 1); grow(s, ctx, '조사', 1);
  note(s, 'survey', res);
}
function addPieces(s, ctx, attr, n) {      // 조각이 모이면 지식(KNW-03)
  s.pieces[attr] = (s.pieces[attr] || 0) + n;
  while (s.pieces[attr] >= ctx.C['knw.pieces'] && knowCount(s, attr) < ctx.C['knw.per_attr']) { s.pieces[attr] -= ctx.C['knw.pieces']; addKnowledge(s, ctx, attr); }
}
const topAttr = (k) => Object.entries(k.xpBy || {}).filter(([a]) => a !== '없음').sort((a, b) => b[1] - a[1])[0]?.[0];   // 그 스킬을 익히며 가장 많이 꽂았던 칩의 속성(SKL-03)
// 구간 힌트(SKL-05): 꽤 익힌 스킬인데 그 속성의 지식이 하나도 없으면 무엇을 얻으면 되는지. 없으면 undefined
export const wantAttr = (s, ctx, id) => { const k = s.skills[id], a = k && k.level >= ctx.C['skl.hint_levels'][0] && topAttr(k); return a && !knowCount(s, a) ? a : undefined; };
function addKnowledge(s, ctx, attr) {
  const n = knowCount(s, attr);
  if (n >= ctx.C['knw.per_attr']) return;
  if (n === 0) for (const [id, k] of Object.entries(s.skills)) { if (k.level > 0 && !k.embodied && topAttr(k) === attr) { k.embodied = true; note(s, 'embody', { id, attr }); } }   // 체득(SKL-06): 모르는 채 익힌 스킬은 그 속성을 처음 알 때 더 깊이 이해한다
  s.knowledge.push(attr + '#' + n);
  note(s, 'knowledge', { attr, n: n + 1 });
  if (n + 1 === ctx.C['knw.principle_n']) note(s, 'principle', { attr });   // 원리 = 화면에서 「시너지 준비됨」(KNW-05, KNW-08)
}
// ───────── 균열 진행(RFT-05) ─────────
// 무리 여섯을 지나 엘리트를 봉인하고 보스 자리에 가까이 가면 보스가 깨어난다. 무리를 다 잡지 않아도 갈 수 있다
function riftTick(s, ctx) {
  const run = s.run, C = ctx.C, R = s.runner;
  groupsTick(s, ctx);
  if (run.phase === 'go' && run.groups.every((g) => !g.elite || g.cleared)) {
    const b = planRift(ctx, run.x, run.y).boss;
    if (len(b[0] - R.x, b[1] - R.y) <= C['rft.boss_near']) startBoss(s, ctx);
  } else if (run.phase === 'boss' && s.cb.mobs.every((m) => !m.boss)) {   // 보스를 봉인하면 끝(남은 몹은 흩어진다)
    clearGroup(s, ctx, run.tier);
    finishRun(s, ctx);
  }
}
// 몹 무리 하나를 정리했을 때(DGE-05 clearGroup): 숙련 경험(SKL-03)
export function clearGroup(s, ctx, tier) {
  const C = ctx.C, tot = Object.values(s.fired).reduce((a, b) => a + b, 0);
  if (tot > 0 && tier >= s.openTier - C['skl.weak_gap'] + 1 - 1 && !(tier <= s.openTier - C['skl.weak_gap'])) {
    for (const [id, n] of Object.entries(s.fired)) if (id !== '기본 공격' && s.skills[id]) addXp(s, ctx, id, C['skl.xp_clear'] * tw(ctx, tier) * (n / tot));
  }
  findInsight(s, ctx); s.fired = {};
}
// 판 끝: 보스 정리 → 상자(RFT-09), 정화도(CTY-04), 다음 등급(CTY-06), 균열이 사라지고 새 균열(RFT-02)
function finishRun(s, ctx) {
  const C = ctx.C, run = s.run, rift = s.rifts.find((r) => r.id === run.rift);
  const attr = run.attr || pick(D.ATTRS, rng(s.seed, 'drop', run.rift, 'mat'));
  const rw = { credit: Math.round(C['rft.reward_credit'] * tw(ctx, run.tier)), mat: C['rft.reward_mat'], attr, item: null, minutes: (s.t - run.startT) * ctx.dt / 60 };
  s.credit += rw.credit; s.materials[attr] = (s.materials[attr] || 0) + rw.mat;
  // 장비: 보스 상자에서 rft.drop_chance, 운 보정 ger.pity(GER-05)
  const roll = rng(s.seed, 'drop', run.rift, run.tier, 'roll');
  if (roll < C['rft.drop_chance'] || s.pity.drop + 1 >= C['ger.pity']) { rw.item = dropItem(s, ctx, run.tier, run.rift); s.pity.drop = 0; }
  else s.pity.drop += 1;
  const z = s.zones[rift.zone];
  z.purify = Math.min(100, z.purify + C['cty.purify_per_rift']);
  if (run.tier >= s.openTier && s.openTier < C['cty.tiers']) { s.openTier = run.tier + 1; rw.opened = s.openTier; }
  rift.cleared = true;
  s.rifts = s.rifts.filter((r) => !r.cleared);
  spawnRift(s, ctx, rift.zone);             // 새 균열이 생기는 때는 검토 중(RFT-02) — 지금은 바로 (보고 「결정할 것」)
  fillRoad(s, ctx);                         // 길가 자원이 다시 찬다(FLD-04)
  run.phase = 'done'; run.reward = rw;
  note(s, 'clear', { ...rw, x: s.runner.x, y: s.runner.y });
}
export function dropItem(s, ctx, tier, key) { const it = rollItem(s, ctx, tier, key); giveItem(s, it); return it; }
// 상자에서 나온 장비는 상자 앞에 놓인다: 받을지는 사람이 정한다(RSH-05). 왜: 열기만 하면 다 들어와 필요 없는 것까지 쌓였다(사용자 2026-12-31)
export function dropPrize(s, ctx, tier, key) {
  const item = rollItem(s, ctx, tier, key), [bx, by] = roomOf(s).box, R = s.runner;
  s.ground.push({ id: 'g' + (++s.groundSeq), kind: 'item', item, x: (bx + R.x) / 2, y: (by + R.y) / 2, where: 'rift', box: true });
  return item;
}
// 장비를 받는다(균열 보스 상자는 바로, 바닥의 것은 주울 때)
function giveItem(s, it) {
  const { kind, ...rest } = it;
  if (kind === 'chip') s.chips.push(rest); else s.gear.bag.push(rest);
}
// 장비 하나를 굴린다(아직 가방에 넣지 않음)
function rollItem(s, ctx, tier, key) {       // GER-04, GER-05, GER-13
  const C = ctx.C, r = (k) => rng(s.seed, 'drop', key, tier, k);
  const odds = C['ger.grade_odds'][tier - 1];
  let a = r('grade'), grade = 0;
  for (let i = 0; i < odds.length; i++) { a -= odds[i]; if (a < 0) { grade = i; break; } }
  const smart = r('smart') < C['ger.smart_share'];
  if (r('chip') < C['ger.chip_share']) {
    const attr = smart && armAttr(s) ? armAttr(s) : pick(D.ATTRS, r('attr'));
    return { kind: 'chip', id: 'c' + (++s.itemSeq), attr, grade, up: 0 };
  }
  const slot = pick(D.PARTS, r('slot'));
  const fam = slot === 'arm' ? (smart ? s.gear.arm.family : pick(D.FAMILIES, r('fam'))) : null;
  return { kind: 'part', ...newPart(s, slot, fam, grade) };
}

// ───────── 몹(CBT-02, CBT-05) ─────────
function mobTick(s, ctx, m) {
  if (m.weak || m.sealed) return;
  const C = ctx.C, R = s.runner, dt = ctx.dt;
  if (m.cd > 0) m.cd--;
  if (m.st.stun > 0 || m.st.off > 0 || m.st.shock > 0) return;          // 멈춤·꺼짐·감전(CBT-08)
  const dx = R.x - m.x, dy = R.y - m.y, d = len(dx, dy) || 1e-9, ux = dx / d, uy = dy / d;
  let spd = m.spd * dt;
  if (m.elite && m.hp < m.max * C['cbt.boss_phase_at']) spd *= C['cbt.elite_rage'];   // 엘리트: 체력이 줄면 빨라짐(CBT-02)
  if (m.mode === 'idle') return;
  if (m.mode === 'return') {                // 자리로 돌아간다(RFT-05)
    const hx = m.hx - m.x, hy = m.hy - m.y, hd = len(hx, hy);
    if (hd < 0.5) { m.mode = 'idle'; return; }
    const f = !blocked(s, ctx, m.x, m.y, m.hx, m.hy) ? [hx / hd, hy / hd] : null;
    if (f) moveBody(s, ctx, m, f[0] * spd * 1.5, f[1] * spd * 1.5, m.r);
    else { m.x = m.hx; m.y = m.hy; m.mode = 'idle'; }
    return;
  }
  // 김 속에 있는 러너는 몹이 보지 못한다(CBT-08 5 「시야를 가린다」)
  const hidden = s.cb.areas.some((a) => a.kind === 'steam' && len(a.x - R.x, a.y - R.y) < a.r);
  const toward = () => {
    const dir = toRunner(s, ctx, m);
    moveBody(s, ctx, m, dir[0] * spd, dir[1] * spd, m.r);
  };
  if (isRush(s)) return rushMob(s, ctx, m, d, ux, uy, spd, hidden);   // 90초 폭주: 몹마다 움직임이 다르다(RSH-07)
  if (m.boss && isBoss(s)) return bossAct(s, ctx, m, d, ux, uy, spd);   // 보스전의 박자와 변신(BOS-06·07)
  if (m.boss) return bossTick(s, ctx, m, d, ux, uy, spd, hidden);
  switch (m.type) {
    case '돌진': {                          // 바닥에 줄을 예고한 뒤 직선 돌진
      if (m.mode === 'dash') {
        const step = C['cbt.dash_speed'] * dt;
        const bx = m.x, by = m.y; moveBody(s, ctx, m, m.dx * step, m.dy * step, m.r);
        m.timer -= step;
        if (!m.hitOnce && len(R.x - m.x, R.y - m.y) < m.r + C['cbt.runner_r']) { m.hitOnce = true; hurtRunner(s, ctx, m.dmg, m.attr, srcOf(m), m); }
        if (m.timer <= 0 || len(m.x - bx, m.y - by) < step * 0.3) { m.mode = 'chase'; m.cd = m.cdMax; }
        return;
      }
      if (m.mode === 'windup') { if (--m.timer <= 0) { m.mode = 'dash'; m.timer = m.range * 1.3; m.hitOnce = false; } return; }
      if (d < m.range && m.cd <= 0 && !hidden && !blocked(s, ctx, m.x, m.y, R.x, R.y)) {
        m.mode = 'windup'; m.timer = sec(ctx, C['cbt.telegraph_s']); m.dx = ux; m.dy = uy;
        addTele(s, ctx, { kind: 'line', x: m.x, y: m.y, dx: ux, dy: uy, l: m.range * 1.3, w: m.r * 2 + C['cbt.runner_r'] * 2, t: m.timer, dmg: 0, src: m.id, follow: true });
        return;
      }
      if (!hidden) toward();
      return;
    }
    case '원거리': {                        // 멀리서 쏨. 너무 가까우면 물러남
      if (hidden) return;
      const see = !blocked(s, ctx, m.x, m.y, R.x, R.y);
      if (d > m.range * 0.9 || !see) toward();
      else if (d < m.range * 0.45) moveBody(s, ctx, m, -ux * spd, -uy * spd, m.r);
      if (see && d <= m.range && m.cd <= 0) {
        m.cd = m.cdMax;
        s.cb.shots.push({ x: m.x, y: m.y, vx: ux * C['cbt.shot_speed'], vy: uy * C['cbt.shot_speed'], r: C['cbt.shot_r'], dmg: m.dmg, attr: m.attr, t: sec(ctx, m.range * 1.5 / C['cbt.shot_speed']) });
      }
      return;
    }
    default: {                              // 추격·무리: 곧장 다가와 닿으면 때림
      if (hidden) return;
      if (d > m.range + m.r) toward();
      if (d <= m.range + m.r + C['cbt.runner_r'] && m.cd <= 0) { m.cd = m.cdMax; hurtRunner(s, ctx, m.dmg, m.attr, srcOf(m), m); }
    }
  }
}
function bossTick(s, ctx, m, d, ux, uy, spd, hidden) {
  const C = ctx.C, R = s.runner, P = ctx.patterns;
  if (m.phase === 1 && m.hp <= m.max * C['cbt.boss_phase_at']) {     // 2단계: 패턴 하나를 더한다(CBT-05)
    m.phase = 2; if (m.twice) { m.pats = m.pats.filter((p) => p !== '돌진'); if (m.extra === '돌진') m.extra = null; if (!m.pats.length && !m.extra) m.extra = '장판'; }   // 러너를 가둔 공장: 제자리에 서서 싸운다
    if (m.extra) { m.pats.push(m.extra); m.pcd[m.extra] = sec(ctx, C['cbt.telegraph_s']); }
    note(s, 'phase2', { pat: m.extra });
  }
  if (m.twice && m.phase === 2 && m.hp <= m.max * C['cbt.boss_last_at']) {   // 두 번째 변신: 공장을 통째로 빨아들여 작고 빠른 놈이 된다. 이제 들이받는다
    m.phase = 3; if (!m.pats.includes('돌진')) m.pats.push('돌진'); m.pcd['돌진'] = sec(ctx, C['cbt.telegraph_s']); note(s, 'phase3', {});
  }
  if (m.phase === 3) spd *= C['cbt.elite_rage'];
  if (m.mode === 'dash') {
    const step = C['cbt.dash_speed'] * ctx.dt;
    const bx = m.x, by = m.y; moveBody(s, ctx, m, m.dx * step, m.dy * step, m.r); m.timer -= step;
    if (!m.hitOnce && len(R.x - m.x, R.y - m.y) < m.r + C['cbt.runner_r']) { m.hitOnce = true; hurtRunner(s, ctx, m.dmg * P['돌진']['피해 배'], m.attr, srcOf(m), m); }
    if (m.timer <= 0 || len(m.x - bx, m.y - by) < step * 0.3) m.mode = 'chase';   // 벽에 부딪히면 멈춘다
    return;
  }
  if (m.busy > 0) { if (--m.busy === 0 && m.pending) { firePattern(s, ctx, m, m.pending, ux, uy); m.pending = null; } return; }
  for (const p of m.pats) if (m.pcd[p] > 0) m.pcd[p]--;
  const ready = m.pats.find((p) => m.pcd[p] <= 0);
  if (ready && !hidden) { startPattern(s, ctx, m, ready, ux, uy); m.pcd[ready] = sec(ctx, P[ready]['간격 초']); return; }
  if (d > m.range + m.r) { if (m.twice && m.phase === 2) return; const v = toRunner(s, ctx, m); moveBody(s, ctx, m, v[0] * spd, v[1] * spd, m.r); }
  else if (m.cd <= 0) { m.cd = m.cdMax; hurtRunner(s, ctx, m.dmg, m.attr, srcOf(m), m); }
}
// 큰 공격은 바닥에 범위를 cbt.telegraph_s 먼저 보인다(CBT-05)
function startPattern(s, ctx, m, p, ux, uy) {
  const C = ctx.C, P = ctx.patterns[p], T = sec(ctx, C['cbt.telegraph_s']), R = s.runner;
  note(s, 'pattern', { p });
  if (p === '돌진') {
    m.dx = ux; m.dy = uy; m.busy = T; m.pending = p; m.runL = 0;   // 달릴 길이: 벽까지, 길어도 cbt.boss_dash
    while (m.runL < C['cbt.boss_dash'] && !solidAt(s, ctx, m.x + ux * (m.runL + 1), m.y + uy * (m.runL + 1))) m.runL += 1;
    addTele(s, ctx, { kind: 'line', x: m.x, y: m.y, dx: ux, dy: uy, l: m.runL, w: P['크기 m'], t: T, dmg: 0, src: m.id });
  } else if (p === '장판') {
    for (let i = 0; i < P['수']; i++) {
      const a = rng(s.seed, 'mob', s.run.rift, 'zone', s.t, i) * 2 * PI, rr = i === 0 ? 0 : P['크기 m'] * 1.5;
      addTele(s, ctx, { kind: 'circle', x: R.x + dcos(a) * rr, y: R.y + dsin(a) * rr, r: P['크기 m'], t: T, dmg: m.dmg * P['피해 배'], attr: m.attr, src: m.id });
    }
  } else { m.busy = Math.max(1, Math.round(T / 2)); m.pending = p; }   // 탄막·소환·따라붙기는 짧게 모은 뒤 바로
}
function firePattern(s, ctx, m, p, ux, uy) {
  const C = ctx.C, P = ctx.patterns[p];
  if (p === '돌진') { m.mode = 'dash'; m.timer = m.runL; m.hitOnce = false; }
  else if (p === '탄막') {
    const n = P['수'], off = rng(s.seed, 'mob', s.run.rift, 'bar', s.t) * 2 * PI;
    for (let i = 0; i < n; i++) {
      const a = off + i * 2 * PI / n;
      s.cb.shots.push({ x: m.x, y: m.y, vx: dcos(a) * C['cbt.shot_speed'], vy: dsin(a) * C['cbt.shot_speed'], r: C['cbt.shot_r'] * 1.5, dmg: m.dmg * P['피해 배'], attr: m.attr, t: sec(ctx, C['cbt.boss_shot'] / C['cbt.shot_speed']) });
    }
  } else if (p === '소환') {
    for (let i = 0; i < P['수']; i++) {
      const a = i * 2 * PI / P['수'];
      const wx = m.x + dcos(a) * (m.r + 1.5), wy = m.y + dsin(a) * (m.r + 1.5), wall = solidAt(s, ctx, wx, wy);
      const mm = makeMob(s, ctx, '무리', s.run.tier, m.trait, wall ? m.x : wx, wall ? m.y : wy, { attr: m.attr });
      mm.mode = 'chase'; s.cb.mobs.push(mm);
    }
  } else if (p === '따라붙기') {
    for (let i = 0; i < P['수']; i++) {
      const a = i * 2 * PI / P['수'];
      s.cb.shots.push({ x: m.x + dcos(a) * m.r, y: m.y + dsin(a) * m.r, vx: 0, vy: 0, r: P['크기 m'] * 0.5, dmg: m.dmg * P['피해 배'], attr: m.attr, t: sec(ctx, P['지속 초']), homing: C['rft.mob_speed'] });
    }
  }
}
export function addTele(s, ctx, t) { t.id = ++s.cb.seq; t.T = t.t; t.wasIn = false; s.cb.tele.push(t); }
function separate(s, ctx, mobs) {           // 몹끼리 겹치지 않게 살짝 민다
  const live = mobs.filter((m) => !m.weak && !m.sealed && m.mode !== 'idle'), gap = isRush(s) ? ctx.C['rsh.gap'] : 1;   // 폭주 방에서는 더 띄워 한 마리 한 마리가 보이게(RSH-02)
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d = len(dx, dy), rr = (a.r + b.r) * gap;
    if (d < rr && d > 1e-6) {
      const push = (rr - d) * 0.5, ux = dx / d, uy = dy / d;
      if (!a.boss) moveBody(s, ctx, a, -ux * push, -uy * push, a.r);
      if (!b.boss) moveBody(s, ctx, b, ux * push, uy * push, b.r);
    }
  }
}

// ───────── 러너 공격(CBT-01, CBT-04, SKL) ─────────
// 스킬 피해 = 팔 강도 × 스킬 위력 × 숙련 배율 × 지식 보정 × 계열 보정 × 시너지(CBT-04). 무작위 없음
export function skillDamage(s, ctx, id) {
  const C = ctx.C, sk = ctx.skills[id], lv = s.skills[id]?.level || 0, attr = armAttr(s);
  const mastery = 1 + C['skl.power_per_level'] * lv;                                            // SKL-04
  const embodied = !!s.skills[id]?.embodied;
  const know = attr && knowCount(s, attr) > 0 ? 1 + (C['knw.bonus'] - 1) * (embodied ? C['skl.embody_mult'] : 1) : 1;  // KNW-04
  const hand = id === '기본 공격' ? (1 + growBonus(s, ctx, '때리기')) * (isRush(s) ? C['rsh.hand'] : 1) : 1;                        // 때리기 보상(SKL-15)
  return partPower(ctx, s.gear.arm) * armChipPow(s, ctx) * sk['위력'] * mastery * know * famMod(s, ctx, '피해') * hand * (1 + jobStat(s, ctx, '피해')) * jobSkillMod(s, ctx, id).dmg;   // 직업: 지속 능력·세게·별(SKL-14)
}
export const skillCd = (s, ctx, id) => ctx.skills[id]['재사용 초'] * (isRush(s) && id !== '기본 공격' ? ctx.C['rsh.skill_cd'] : 1) * (over(s) ? ctx.C['edg.over_cd'] : 1) * famMod(s, ctx, '재사용') * jobSkillMod(s, ctx, id).cd;
const skillRange = (s, ctx, id) => ctx.skills[id]['사거리 m'] * famMod(s, ctx, '사거리') * (1 + jobStat(s, ctx, '사거리')) * jobSkillMod(s, ctx, id).wide;
const shapeOf = (ctx, id) => ctx.skills[id]['모양'];
// 이번에 나가는 한 번의 크기. 직업 스킬이 궁극 차례(skl.job_ult_every 번째)면 피해·범위가 커진다(SKL-14 Ⅳ)
// 궁극까지 남은 횟수(1 = 다음 한 번이 궁극). 궁극이 없는 스킬이면 null — 스킬 칸 표시용
export function ultLeft(s, ctx, id) {
  if (!ctx.jobOfSkill?.[id] || !jobSkillMod(s, ctx, id).ultOn) return null;
  const N = ctx.C['skl.job_ult_every']; return N - (((s.jobUlt || {})[id] || 0) % N);
}
function castMods(s, ctx, id) {
  const sk = ctx.skills[id], m = jobSkillMod(s, ctx, id), U = ctx.C['skl.job_ult_mult'];
  const ult = m.ultOn && ((s.jobUlt || {})[id] || 0) % ctx.C['skl.job_ult_every'] === ctx.C['skl.job_ult_every'] - 1;
  const pile = id === '데이터' ? 1 + (s.jobData || 0) * ctx.C['skl.job_data']['쌓임당'] : 1;   // 모았다가 터뜨림
  const g = growMod(s, ctx, id), stage = stageOf(s, ctx, id), z = stageSize(s, ctx, id), rad = sk['반경 m'] * m.wide * z * (ult ? U['범위'] : 1);
  return { ult, stage, ends: [], dmg: (ult ? U['피해'] : 1) * pile, rad: g ? Math.min(rad, Math.max(sk['반경 m'], ctx.C['rsh.grow_cap'])) : rad, reach: (ult ? U['범위'] : 1) * z, rays: g?.rays || 1, burst: Math.max(g?.burst || 0, over(s) ? ctx.C['edg.over_burst'] : 0), big: !!g };
}
// 지금 단계의 크기(화면 설명·실행기가 읽는다): r = 반경, l = 사거리
export const castSize = (s, ctx, id) => { const M = castMods(s, ctx, id); return { r: M.rad, l: skillRange(s, ctx, id) * M.reach }; };
// 관통이 터질 자리: 맨 끝에 맞은 몹, 그다음은 맨 앞에 맞은 몹. 아무도 안 맞았으면 줄 끝
const endsOf = (R, ux, uy, on, L) => { const P = on.map(([, p]) => p).sort((a, b) => b - a), q = P.length ? [P[0], P[P.length - 1]] : [L]; return q.map((d) => [R.x + ux * d, R.y + uy * d]); };
// 이음(링커 계열): 한 줄에 이어 맞은 몹이 많을수록 한 마리 한 마리가 더 아프다(SKL-14)
const linkMult = (ctx, id, n) => (ctx.skills[id]['부가'] === '이음' && n > 1 ? 1 + ctx.C['skl.job_link'] * (n - 1) : 1);
// 먼 곳(신호 계열): 줄 끝에 가까운 몹일수록 더 아프다(가장 먼 끝에서 skl.job_far 만큼 더)
const farMult = (ctx, id, f) => (ctx.skills[id]['부가'] === '먼 곳' ? 1 + ctx.C['skl.job_far'] * Math.max(0, Math.min(1, f)) : 1);
function castDone(s, ctx, id, M) {                                   // 나간 뒤: 재사용 시간·궁극 세기. 덮어쓰기 중이면 다른 스킬은 바로 다시
  const R = s.runner; echoPut(s, ctx, id, M);
  if (ctx.skills[id]['부가'] === '막') s.runner.guard = sec(ctx, ctx.C['skl.job_guard']['시간']);   // 막(실드 계열): 몇 초 동안 받는 피해가 줄어듦
  if (id === '데이터') s.jobData = 0;                                  // 터뜨리면 비워진다
  R.cds[id] = R.ow > 0 && id !== '덮어쓰기' ? 0 : sec(ctx, skillCd(s, ctx, id));
  if (ctx.jobOfSkill[id] && jobSkillMod(s, ctx, id).ultOn) { if (!s.jobUlt) s.jobUlt = {}; s.jobUlt[id] = (s.jobUlt[id] || 0) + 1; }
}
function overwrite(s, ctx) {                                          // 덮어쓰기: 잠깐 모든 재사용 시간 0(SKL-14 오버라이터)
  const R = s.runner; R.ow = sec(ctx, ctx.C['skl.job_over_s']);
  for (const k of Object.keys(R.cds)) if (k !== '덮어쓰기') R.cds[k] = 0;
  note(s, 'skill', { id: '덮어쓰기', x: R.x, y: R.y, r: 6, shape: '덮어쓰기' });
}
// 키운 기본 공격: 맞은 자리에서 터져 둘레 몹도 같이 맞는다(RSH-03)
function burst(s, ctx, id, t, r, dmg, attr, live) {
  if (!r) return;
  for (const m of live) if (m !== t && !m.weak && len(m.x - t.x, m.y - t.y) < r + m.r) hitFx(s, ctx, id, m, dmg, attr);
  note(s, 'burst', { x: t.x, y: t.y, r });
}
// ───────── 단계마다 붙는 동작(SKL-16) ─────────
// 기본 공격 한 번. 단계가 오르면 몇 번째마다 마무리 한 방이 된다: 팔 계열마다 모양이 다르고 단계마다 커진다
function strike(s, ctx, t, M, dmg, attr, live, ux, uy) {
  const C = ctx.C, n = finEvery(ctx, M.stage), fin = n > 0 && (s.cb.combo = (s.cb.combo || 0) + 1) >= n; if (fin) s.cb.combo = 0;
  hitFx(s, ctx, '기본 공격', t, dmg * (fin ? C['skl.fin_dmg'] : 1), attr); burst(s, ctx, '기본 공격', t, M.burst, dmg, attr, live);
  if (isRush(s)) s.runner.mp = Math.min(maxMp(s, ctx), s.runner.mp + C['rsh.mana_hit']);   // 기본 공격은 마나를 채우고, 스킬이 그 마나로 쓸어버린다(RSH-03)
  if (fin) finish(s, ctx, t, M.stage, dmg * C['skl.fin_side'], attr, live, ux, uy);
  return fin;
}
function finish(s, ctx, t, st, dmg, attr, live, ux, uy) {
  const id = '기본 공격', R = s.runner, x = R.x, y = R.y, fam = s.gear.arm.family, q = finSize(ctx, fam, st), L = skillRange(s, ctx, id), to = [], hit = (m) => hitFx(s, ctx, id, m, dmg, attr);
  const on = live.filter((m) => m !== t && !m.weak && !m.sealed && !blocked(s, ctx, x, y, m.x, m.y)), along = (m, vx, vy) => (m.x - x) * vx + (m.y - y) * vy, off = (m, vx, vy) => Math.abs((m.x - x) * vy - (m.y - y) * vx);
  if (fam === '날') { for (const m of on) { const p = along(m, ux, uy); if (p > 0 && p < L + m.r && off(m, ux, uy) < q + m.r) hit(m); } to.push([x + ux * L, y + uy * L]); }                   // 칼바람: 줄 위의 몹을 모두 벤다
  else if (fam === '충격') { for (const m of on) if (len(m.x - t.x, m.y - t.y) < q + m.r) hit(m); }                                                                                             // 내려찍기: 맞은 몹 둘레가 함께 맞는다
  else if (fam === '장치') { let c = t; const seen = new Set([t]); for (let i = 0; i < q; i++) { let b = null, bd = ctx.C['skl.fin_hop']; for (const m of on) { const d = len(m.x - c.x, m.y - c.y); if (!seen.has(m) && d < bd) { bd = d; b = m; } } if (!b) break; seen.add(b); to.push([b.x, b.y]); hit(b); c = b; } }   // 이어 붙기: 가까운 몹으로 건너뛴다
  else for (const [vx, vy] of raysOf(ux, uy, q)) { if (vx * ux + vy * uy > 0.9999) continue; let b = null, bd = L; for (const m of on) { const p = along(m, vx, vy); if (p > 0 && p < bd && off(m, vx, vy) < ctx.C['cbt.shot_r'] + m.r) { bd = p; b = m; } } to.push([x + vx * bd, y + vy * bd]); if (b) hit(b); }   // 부채 탄: 여러 갈래로 갈라진다
  note(s, 'fin', { fam, x, y, tx: t.x, ty: t.y, r: q, to, stage: st });
}
// 이어치기: 한 번 쓴 스킬이 잠시 뒤 저절로 한 번 더. 둘레·밀침은 지금 자리에서 더 넓게, 관통은 줄 끝에서 터짐, 장판은 사라질 때 터짐
const echoDmg = (ctx, sh, dmg) => dmg * ctx.C[sh === '장판' ? 'skl.echo_field' : 'skl.echo_dmg'];
function echoPut(s, ctx, id, M) {
  const sh = shapeOf(ctx, id), n = echoes(ctx, M.stage); if (!n || !M.hit || sh === '한 명' || sh === '덮어쓰기' || sh === '장판') return;
  for (let k = 1; k <= n; k++) (s.cb.echo ||= []).push({ id, sh, k, t: sec(ctx, ctx.C['skl.echo_s'] * k), r: sh === '관통' ? ctx.C['skl.echo_r'] : M.rad * ctx.C['skl.echo_grow'] ** k, dmg: echoDmg(ctx, sh, M.hit), stage: M.stage, at: sh === '관통' ? M.ends.map((e) => e[Math.min(k, e.length) - 1]) : null });
}
function blast(s, ctx, e, x, y, mobs) {   // 이어치기 한 번이 x·y 에서
  const attr = armAttr(s);
  for (const m of mobs) {
    if (m.weak || m.sealed || len(m.x - x, m.y - y) >= e.r + m.r) continue; hitFx(s, ctx, e.id, m, e.dmg, attr);
    if (e.sh === '밀침' && !m.boss) { const dx = m.x - x, dy = m.y - y, d = len(dx, dy) || 1; moveBody(s, ctx, m, dx / d * e.r * 0.3, dy / d * e.r * 0.3, m.r); }
  }
  note(s, 'echo', { id: e.id, shape: e.sh, x, y, r: e.r, n: e.k, stage: e.stage });
}
function echoTick(s, ctx, mobs) {
  if (!s.cb.echo?.length) return; const keep = [];
  for (const e of s.cb.echo) { if (--e.t > 0) keep.push(e); else for (const [x, y] of e.at || [[s.runner.x, s.runner.y]]) blast(s, ctx, e, x, y, mobs); }
  s.cb.echo = keep;
}
// 키운 장판 스킬이 밟은 자리에 남는 것(RSH-03)
export function castTrail(s, ctx, id) { const M = castMods(s, ctx, id); s.cb.areas.push({ kind: 'trap', id, x: s.runner.x, y: s.runner.y, r: M.rad, t: sec(ctx, skillDur(s, ctx, id)), dps: skillDamage(s, ctx, id), attr: armAttr(s), stage: M.stage }); }
const skillDur = (s, ctx, id) => ctx.skills[id]['지속 초'] * famMod(s, ctx, '지속');
function autoFire(s, ctx, mobs) {
  const R = s.runner, C = ctx.C;
  if (R.st.off > 0 || R.st.stun > 0) return;
  const live = mobs.filter((m) => !m.weak && !m.sealed);
  if (!live.length) return;
  const near = (rng0) => {
    let best = null, bd = 1e18;
    for (const m of live) { const d = len(m.x - R.x, m.y - R.y) - m.r; if (d < bd && d <= rng0 && !blocked(s, ctx, R.x, R.y, m.x, m.y)) { bd = d; best = m; } }
    return best;
  };
  for (const id of ['기본 공격', ...worn(s)]) {
    R.cds[id] = (R.cds[id] || 0) - 1;
    if (R.cds[id] > 0) continue;
    const sk = ctx.skills[id], shape = shapeOf(ctx, id), M = castMods(s, ctx, id), dmg = M.hit = skillDamage(s, ctx, id) * M.dmg, attr = armAttr(s);
    let fired = false;
    if (shape === '덮어쓰기') {
      if (live.some((m) => len(m.x - R.x, m.y - R.y) < C['rft.aggro_m'] * 0.5)) { overwrite(s, ctx); fired = true; }
    } else if (shape === '한 명') {          // 가장 가까운 적 한 명(FLD-02)
      const t = near(skillRange(s, ctx, id));
      if (t) { const tx = t.x, ty = t.y, d = len(tx - R.x, ty - R.y) || 1, fin = strike(s, ctx, t, M, dmg, attr, live, (tx - R.x) / d, (ty - R.y) / d); note(s, 'skill', { id, x: R.x, y: R.y, tx, ty, stage: M.stage, fin }); fired = true; }
    } else if (shape === '관통') {           // 가장 가까운 적 쪽으로 곧게 뚫고 나감
      const L = skillRange(s, ctx, id) * M.reach, t = near(L), w = sk['반경 m'] * jobSkillMod(s, ctx, id).wide * M.reach;
      if (t) {
        const dx = t.x - R.x, dy = t.y - R.y, d = len(dx, dy) || 1;
        for (const [ux, uy] of raysOf(dx / d, dy / d, M.rays)) {
        const on = live.map((m) => [m, (m.x - R.x) * ux + (m.y - R.y) * uy]).filter(([m, p]) => p > 0 && p < L && Math.abs((m.x - R.x) * uy - (m.y - R.y) * ux) < w + m.r), dl = dmg * linkMult(ctx, id, on.length);
        for (const [m, p] of on) hitFx(s, ctx, id, m, dl * farMult(ctx, id, p / L), attr);
        M.ends.push(endsOf(R, ux, uy, on, L)); note(s, 'skill', { id, x: R.x, y: R.y, tx: R.x + ux * L, ty: R.y + uy * L, r: w, shape, ult: M.ult, stage: M.stage }); fired = true;
        }
      }
    } else if (shape === '장판') {           // 지금 자리에 장판을 남김
      const r0 = M.rad;
      if (live.some((m) => len(m.x - R.x, m.y - R.y) < r0 * 2.5)) {
        s.cb.areas.push({ kind: 'trap', id, x: R.x, y: R.y, r: r0, t: sec(ctx, skillDur(s, ctx, id)), dps: dmg, attr, follow: ctx.skills[id]['부가'] === '따라붙음', stage: M.stage, echo: echoes(ctx, M.stage) });
        note(s, 'skill', { id, x: R.x, y: R.y, r: r0, shape, ult: M.ult, stage: M.stage }); fired = true;
      }
    } else {                                 // 둘레·밀침: 러너 둘레 원
      const r0 = M.rad, hit = live.filter((m) => len(m.x - R.x, m.y - R.y) < r0 + m.r);
      if (hit.length) {
        for (const m of hit) {
          hitFx(s, ctx, id, m, dmg, attr);
          if (shape === '밀침' && !m.boss) { const dx = m.x - R.x, dy = m.y - R.y, d = len(dx, dy) || 1; moveBody(s, ctx, m, dx / d * r0 * 0.6, dy / d * r0 * 0.6, m.r); }
        }
        note(s, 'skill', { id, x: R.x, y: R.y, r: r0, shape, ult: M.ult, stage: M.stage }); fired = true;
      }
    }
    if (fired) {
      castDone(s, ctx, id, M);
      s.fired[id] = (s.fired[id] || 0) + 1;
      if (id !== '기본 공격' && s.skills[id]) addXp(s, ctx, id, C['skl.xp_use']);   // 반복(SKL-03)
    } else R.cds[id] = 0;
  }
}
// 기본 공격은 누르지 않아도 가장 가까운 적에게 나간다(CBT-01, 사용자 2026-12-23 "기본적으로 자동으로 나가게. 스킬 같은 거는 따로 입력을 하더라도"). 왼쪽 단추를 누르는 동안은 겨눈 쪽으로
function autoBasic(s, ctx, mobs) {
  const R = s.runner, id = '기본 공격', L = skillRange(s, ctx, id);
  if (R.cds[id] > 0 || R.roll > 0 || R.st.off > 0 || R.st.stun > 0) return;
  let t = null, bd = 1e18; for (const m of mobs) { if (m.weak || m.sealed) continue; const d = len(m.x - R.x, m.y - R.y) - m.r; if (d < bd && d <= L && !blocked(s, ctx, R.x, R.y, m.x, m.y)) { bd = d; t = m; } }
  if (!t) return;
  const M = castMods(s, ctx, id), dmg = skillDamage(s, ctx, id) * M.dmg, attr = armAttr(s), d = len(t.x - R.x, t.y - R.y) || 1;
  if (!R.moving) { R.fx = (t.x - R.x) / d; R.fy = (t.y - R.y) / d; }
  const tx = t.x, ty = t.y, fin = strike(s, ctx, t, M, dmg, attr, mobs.filter((m) => !m.weak && !m.sealed), (tx - R.x) / d, (ty - R.y) / d);
  note(s, 'skill', { id, x: R.x, y: R.y, tx, ty, shape: '한 명', auto: true, stage: M.stage, fin });
  castDone(s, ctx, id, M); s.fired[id] = (s.fired[id] || 0) + 1;
}
// 스킬이 스스로 겨누는 쪽: 가까운 몹마다 그쪽으로 쐈을 때 걸리는 수를 세어 가장 많은 쪽(같으면 가까운 쪽)
function thickest(s, ctx, id, mobs) {
  if (shapeOf(ctx, id) !== '관통') return null;
  const R = s.runner, z = stageSize(s, ctx, id), L = skillRange(s, ctx, id) * z, w = ctx.skills[id]['반경 m'] * z, on = mobs.filter((m) => !m.weak && !m.sealed && len(m.x - R.x, m.y - R.y) < L + m.r && !blocked(s, ctx, R.x, R.y, m.x, m.y)); let best = null, bs = -1;
  for (const t of on) { const d = len(t.x - R.x, t.y - R.y) || 1, x = (t.x - R.x) / d, y = (t.y - R.y) / d; let n = -d / L; for (const m of on) if ((m.x - R.x) * x + (m.y - R.y) * y > 0 && Math.abs((m.x - R.x) * y - (m.y - R.y) * x) < w + m.r) n += m.elite ? 3 : 1; if (n > bs) { bs = n; best = [x, y]; } }
  return best;
}
// 직접 시전: 누르고 있는 스킬을 조준 자리 쪽으로. 재사용·마나가 되면 누르는 동안 거듭 나간다(PoE 식)
function manualFire(s, ctx, mobs, inp) {
  const R = s.runner, C = ctx.C;
  for (const id of ['기본 공격', ...worn(s)]) if (R.cds[id] > 0) R.cds[id]--;
  R.cast = null;
  const show = isRush(s) && s.run.show; if (show) { s.run.show = null; let t = null, bd = 1e18; for (const m of mobs) { const q = len(m.x - R.x, m.y - R.y); if (!m.weak && q < bd) { bd = q; t = m; } } inp = { ...inp, cast: show, auto: true, stick: false, ax: t ? t.x : R.x + R.fx, ay: t ? t.y : R.y + R.fy }; }   // 방금 고른 스킬 보여 주기
  const id = inp.cast;
  if (!id || R.roll > 0 || R.st.off > 0 || R.st.stun > 0) return;
  if (id !== '기본 공격' && !s.equipped.includes(id)) return;
  if (R.cds[id] > 0) return;
  const sk = ctx.skills[id], cost = sk['마나'] || 0;
  if (R.mp < cost) { if (!R.noMana || s.t - R.noMana > sec(ctx, 1)) { R.noMana = s.t; note(s, 'noMana', { id }); } return; }
  let ux = inp.ax - R.x, uy = inp.ay - R.y; if (inp.auto && !inp.stick && id !== '기본 공격') [ux, uy] = thickest(s, ctx, id, mobs) || [ux, uy];   // 스킬은 누르기만 하면 몰린 쪽으로
  const ul = len(ux, uy);
  if (ul < 1e-6) { ux = R.fx; uy = R.fy; } else { ux /= ul; uy /= ul; }
  R.fx = ux; R.fy = uy; R.cast = id;
  const live = mobs.filter((m) => !m.weak && !m.sealed);
  const shape = shapeOf(ctx, id), M = castMods(s, ctx, id), dmg = M.hit = skillDamage(s, ctx, id) * M.dmg, attr = armAttr(s);
  const reach = (vx, vy, L) => { for (let d = 0.5; d <= L; d += 0.5) if (solidAt(s, ctx, R.x + vx * d, R.y + vy * d)) return d - 0.5; return L; };   // 벽까지
  let hits = 0;
  if (shape === '덮어쓰기') { overwrite(s, ctx); hits = 1; }
  else if (shape === '한 명' || shape === '관통') for (const [vx, vy] of raysOf(ux, uy, M.rays)) {   // 조준 쪽 줄기. 한 명은 처음 닿은 하나, 관통은 뚫고 나감(키우면 여러 갈래)
    const L = reach(vx, vy, skillRange(s, ctx, id) * (shape === '관통' ? M.reach : 1)), w = shape === '관통' ? sk['반경 m'] * jobSkillMod(s, ctx, id).wide * M.reach : C['cbt.shot_r'];
    const on = live.map((m) => [m, (m.x - R.x) * vx + (m.y - R.y) * vy]).filter(([m, p]) => p > -m.r && p < L + m.r && Math.abs((m.x - R.x) * vy - (m.y - R.y) * vx) < w + m.r).sort((a, b) => a[1] - b[1]);
    const targets = shape === '한 명' ? on.slice(0, 1) : on;
    const dl = dmg * linkMult(ctx, id, targets.length);
    let fin = false; if (shape === '관통') M.ends.push(endsOf(R, vx, vy, targets, L));
    for (const [m, p] of targets) { if (shape === '한 명') fin = strike(s, ctx, m, M, dl, attr, live, vx, vy); else hitFx(s, ctx, id, m, dl * farMult(ctx, id, p / L), attr); hits++; }
    const end = shape === '한 명' && targets.length ? targets[0][1] : L;
    note(s, 'skill', { id, x: R.x, y: R.y, tx: R.x + vx * end, ty: R.y + vy * end, r: shape === '관통' ? w : 0, shape, ult: M.ult, stage: M.stage, fin });
  } else if (shape === '장판') {              // 지금 자리에 장판
    s.cb.areas.push({ kind: 'trap', id, x: R.x, y: R.y, r: M.rad, t: sec(ctx, skillDur(s, ctx, id)), dps: dmg, attr, follow: ctx.skills[id]['부가'] === '따라붙음', stage: M.stage, echo: echoes(ctx, M.stage) });
    note(s, 'skill', { id, x: R.x, y: R.y, r: M.rad, shape, ult: M.ult, stage: M.stage }); hits = 1;
  } else {                                   // 둘레·밀침: 러너 둘레 원
    const r0 = M.rad;
    for (const m of live) {
      if (len(m.x - R.x, m.y - R.y) >= r0 + m.r) continue;
      hitFx(s, ctx, id, m, dmg, attr); hits++;
      if (shape === '밀침' && !m.boss) { const dx = m.x - R.x, dy = m.y - R.y, d = len(dx, dy) || 1; moveBody(s, ctx, m, dx / d * r0 * 0.6, dy / d * r0 * 0.6, m.r); }
    }
    note(s, 'skill', { id, x: R.x, y: R.y, r: r0, shape, ult: M.ult, stage: M.stage });
  }
  R.mp -= cost;
  castDone(s, ctx, id, M);
  if (hits) { s.fired[id] = (s.fired[id] || 0) + 1; if (id !== '기본 공격' && s.skills[id]) addXp(s, ctx, id, C['skl.xp_use']); }   // 헛손질은 숙련에 안 셈
}
// 몹이 맞음 — 속성 상호작용(CBT-08 1~6)과 성질 알아내기(KNW-07)
// 직업 스킬의 부가 효과(SKL-14): 젖음·감전·멈춤·감염·성질 드러냄. 스킬 표 「부가」 열. 속성 칩과 별개로 맞은 몹에 걸린다
function extraFx(s, ctx, id, m, dmg, attr) {
  const e = ctx.skills[id]?.['부가'], C = ctx.C; if (!e || e === '-' || m.weak || m.sealed) return;
  if (e === '젖음') m.st.wet = sec(ctx, C['cbt.wet_s']);
  else if (e === '단비') { m.st.wet = sec(ctx, C['cbt.wet_s']); const R = s.runner; R.hp = Math.min(maxHp(s, ctx), R.hp + maxHp(s, ctx) * C['skl.job_rain']); }   // 단비(레인메이커): 맞은 몹마다 러너 체력이 조금 참
  else if (e === '감전') jolt(s, ctx, m);
  else if (e === '멈춤') halt(s, ctx, m, 'stun', C['cbt.stun_s']);
  else if (e === '감염' || e === '곪음') { m.st.inf = sec(ctx, C['cbt.infect_s']); m.st.infDps = Math.max(m.st.infDps, dmg * C['cbt.infect_frac']); }
  else if (e === '씨앗') { m.seed = { t: sec(ctx, C['skl.job_seed']['뒤']), dmg: dmg * C['skl.job_seed']['피해'], attr }; }   // 씨앗(클라우드 시더): 잠시 뒤 한 번 더 터짐
  else if (e === '표시') { m.mark = sec(ctx, C['skl.job_mark']['시간']); if (!s.traitSeen.includes(m.kind)) { s.traitSeen.push(m.kind); note(s, 'reveal', { kind: m.kind, trait: m.trait }); } }   // 표시: 성질을 알아내고 잠시 약점이 드러남
  else if (e === '드러냄') { if (!s.traitSeen.includes(m.kind)) { s.traitSeen.push(m.kind); note(s, 'reveal', { kind: m.kind, trait: m.trait }); } }
}
// 이번 판 요약(CBT-11): 무엇으로 얼마나 깎았고 무엇에 맞았는지. 화면에 보일 뿐 규칙에는 쓰지 않는다. 남은 체력보다 큰 피해는 남은 만큼만 센다
function tally(s, side, id, v) { if (!s.run || !(v > 0)) return; const t = (s.run[side] ||= {}); t[id] = (t[id] || 0) + v; }
export function hitFx(s, ctx, id, m, dmg, attr) {
  s.cb.by = id; extraFx(s, ctx, id, m, dmg, attr); hitMob(s, ctx, m, dmg, attr); s.cb.by = null;
  if (isRush(s) && !m.elite && !m.weak && !m.sealed && m.mode !== 'caught') { const dx = m.x - s.runner.x, dy = m.y - s.runner.y, d = len(dx, dy) || 1, q = ctx.C['rsh.push']; moveBody(s, ctx, m, dx / d * q, dy / d * q, m.r); }   // 맞으면 조금 밀린다(RSH-07)
}
// ───────── 상성(CBT-12) ─────────
// 존재 이유: 약점이 있어도 피해가 같으면 어떤 칩을 꽂든 상관이 없었다(사용자 2026-12-23 "상성이나 이런 것들이 전혀 지금 고려가 안 돼 있는 것 같아").
//   성질마다 잘 듣는 속성 하나와 덜 듣는 속성 하나. 칩이 없으면 어느 쪽도 아니다
export const attrFit = (attr, trait) => (!attr ? 0 : D.TRAIT_ATTR[trait] === attr ? 1 : D.TRAIT_RESIST[trait] === attr ? -1 : 0);
const attrMult = (ctx, attr, trait) => { const f = attrFit(attr, trait); return f > 0 ? ctx.C['cbt.weak_mult'] : f < 0 ? ctx.C['cbt.resist_mult'] : 1; };
const openMult = (ctx, m) => (m.mode === 'tired' || m.mode === 'caught' ? ctx.C['cbt.open_mult'] : 1);   // 큰 동작 뒤 지쳐 멈춘 몹은 빈틈이라 더 아프다(RSH-07)
// 한 번에 깎을 수 있는 몫(CBT-13). 왜: 큰 스킬 하나에 멀쩡하던 몹이 사라져 상성도 빈틈도 볼 일이 없었다(사용자 2026-12-23 "스킬이 한 번에 너무 데미지가 팍 들어가").
//   작은 무리는 한 번에 쓸려도 된다. 나머지는 잘 듣는 속성이면 더, 빈틈이거나 가둬 두면 다 들어간다
export const hitMax = (ctx, m, eff, open) => { const H = ctx.C['cbt.hit_max']; return open || m.type === '무리' && !m.elite && !m.boss ? Infinity : m.elite || m.boss ? H['엘리트'] : eff > 0 ? H['잘 듣는 속성'] : H['졸개']; };
// 멈춤·꺼짐: 풀린 뒤 cbt.calm_s 초 동안은 다시 걸리지 않는다. 왜: 빠른 공격으로 계속 걸어 몹이 한 번도 움직이지 못했다
function halt(s, ctx, m, k, t) { if (m.boss && k === 'stun' || m.free > s.t) return false; m.st[k] = sec(ctx, t); m.free = s.t + m.st[k] + sec(ctx, ctx.C['cbt.calm_s']); return true; }
// 감전: 풀린 뒤 cbt.shock_calm 초 동안은 다시 걸리지 않고, 전기가 덜 듣는 몸은 아예 걸리지 않는다.
// 왜: 기본 공격(0.45초)이 감전(0.4초)과 거의 같은 빠르기라 맞는 몹이 내내 얼어 있었다. 전기 칩 하나가 모든 몹에게 가장 좋았고, 덜 듣는 몹에게도 손해가 없었다
function jolt(s, ctx, m) { if (m.jolt > s.t || attrFit('전기', m.trait) < 0) return; m.st.shock = sec(ctx, ctx.C['cbt.shock_s']); m.jolt = s.t + m.st.shock + sec(ctx, ctx.C['cbt.shock_calm']); }
// 몹 체력을 깎는 곳은 모두 여기로: 보스전에서는 변신할 체력 아래로 한 번에 내려가지 않고(BOS-07), 깎은 만큼 과부하가 찬다(EDG-02)
function lose(s, ctx, m, v) {
  if (m.mode === 'shift') return; if (!m.boss || !isBoss(s)) { m.hp -= v; return; }
  const was = m.hp; m.hp = Math.max(bossFloor(ctx, m), m.hp - v); gain(s, ctx, (was - m.hp) / m.max * ctx.C['edg.gain_boss']);
}
function hitMob(s, ctx, m, dmg, attr, depth = 0) {
  if (m.weak || m.sealed || m.mode === 'shift') return;   // 변신하는 동안은 다치지 않는다(BOS-07)
  const C = ctx.C, eff = attrFit(attr, m.trait), open = m.mode === 'tired' || m.mode === 'caught', raw = dmg * C['cbt.chain_dmg'];   // raw: 옮겨 가는 피해. 옮겨 간 몹의 상성은 그 몹이 따로 셈한다
  dmg *= attrMult(ctx, attr, m.trait) * openMult(ctx, m);
  if (m.mark > 0) dmg *= 1 + C['skl.job_mark']['피해'];   // 표시(스캐너 계열): 약점이 드러난 몹은 무엇에 맞든 더 아프다
  dmg = Math.min(dmg, m.max * hitMax(ctx, m, eff, open));
  if (m.g) { const g = s.run.groups.find((x) => x.id === m.g); if (g && !g.chasing && !g.returning && !g.cleared) wake(s, g); }   // 멀리서 맞혀도 알아챈다(RFT-05)
  let react = null;
  const reveal = () => { if (!s.traitSeen.includes(m.kind)) { s.traitSeen.push(m.kind); note(s, 'reveal', { kind: m.kind, trait: m.trait }); } };
  if (attr === '물') {
    if (m.st.heat > 0) { react = '김'; steam(s, ctx, m); }                                         // 5 물 + 과열
    else {
      if (m.trait === '드러난 회로') { if (halt(s, ctx, m, 'stun', C['cbt.stun_s'] * boost(s, ctx, '물'))) react = D.REACT_NAME[m.trait]; reveal(); }  // 3 합선
      m.st.wet = sec(ctx, C['cbt.wet_s']);
    }
  } else if (attr === '전기') {
    jolt(s, ctx, m);
    if (depth === 0) {
      if (m.st.wet > 0) {                                                                         // 1 전기 + 젖음 → 번짐
        const r = C['cbt.spread_r'] * boost(s, ctx, '전기');
        for (const o of mobsOf(s)) if (o !== m && o.st.wet > 0 && len(o.x - m.x, o.y - m.y) < r) hitMob(s, ctx, o, raw, '전기', 1);
        react = react || '감전!';
      }
      if (m.trait === '쇠 몸') {                                                                   // 2 전기 + 쇠 → 이어짐
        let cur = m; const done = new Set([m.id]); const n = Math.round(C['cbt.chain_n'] * boost(s, ctx, '전기'));
        for (let k = 0; k < n; k++) {
          let nx = null, nd = C['cbt.chain_r'];
          for (const o of mobsOf(s)) if (!done.has(o.id) && !o.weak && o.trait === '쇠 몸') { const dd = len(o.x - cur.x, o.y - cur.y); if (dd < nd) { nd = dd; nx = o; } }
          if (!nx) break;
          done.add(nx.id); hitMob(s, ctx, nx, raw, '전기', 1); note(s, 'chain', { x0: cur.x, y0: cur.y, x1: nx.x, y1: nx.y }); cur = nx;
        }
        react = D.REACT_NAME[m.trait]; reveal();
      }
    }
  } else if (attr === '열') {
    if (m.st.wet > 0) { react = '김'; steam(s, ctx, m); }                                          // 5 열 + 젖음
    else {
      const fast = m.trait === '냉각 약함' ? C['cbt.heat_fast'] : 1;
      if (fast > 1) { reveal(); react = D.REACT_NAME[m.trait]; }
      m.st.heat += C['cbt.heat_per_hit'] * fast * boost(s, ctx, '열');
      if (m.st.heat >= C['cbt.heat_max']) { if (halt(s, ctx, m, 'off', C['cbt.off_s'])) { m.st.heat = 0; react = '꺼짐!'; } else m.st.heat = C['cbt.heat_max']; }   // 4 과열 → 꺼짐
    }
  } else if (attr === '바이러스') {
    m.st.inf = sec(ctx, C['cbt.infect_s']); m.st.infDps = Math.max(m.st.infDps, dmg * C['cbt.infect_frac']);
    if (depth === 0 && (m.trait === '연결됨' || m.type === '무리')) {                               // 6 바이러스 + 연결됨·무리 → 퍼짐
      const r = C['cbt.link_r'] * nerveBoost(s, ctx, '바이러스');
      const got = new Set([m.id]), pass = (from) => mobsOf(s).filter((o) => {   // 한 몹에서 닿는 몹들로 옮는다
        if (got.has(o.id) || o.weak || !(o.trait === '연결됨' || o.type === '무리') || len(o.x - from.x, o.y - from.y) >= r || o.st.off > 0) return false;
        got.add(o.id); o.st.inf = sec(ctx, C['cbt.infect_s']); o.st.infDps = Math.max(o.st.infDps, dmg * C['cbt.infect_frac']); note(s, 'chain', { x0: from.x, y0: from.y, x1: o.x, y1: o.y, attr }); return true;
      }), near = pass(m); if (synergyOn(s, '바이러스')) near.forEach(pass);   // 시너지(SKL-12): 옮은 몹에서 한 번 더 이어서
      if (m.trait === '연결됨') { react = D.REACT_NAME[m.trait]; reveal(); }
    }
  }
  tally(s, 'gave', s.cb.by || '씨앗', Math.min(dmg, m.hp)); lose(s, ctx, m, dmg); grow(s, ctx, '때리기', dmg);
  note(s, 'hit', { x: m.x, y: m.y, v: Math.round(dmg), attr, react: react || (open ? '빈틈!' : null), eff, open, id: m.id, trait: m.trait });
  if (m.mode === 'caught' && depth === 0) penShare(s, ctx, m, dmg);   // 한 몸(SKL-17)
  if (m.hp <= 0) weaken(s, ctx, m);
}
// 상성·속성 없이 그만큼만 깎는다(가두기에서 이어지는 스킬, SKL-17). quiet = 숫자를 띄우지 않는다
export function drain(s, ctx, m, v, by, quiet = false) {
  if (m.weak || m.sealed || !(v > 0)) return;
  tally(s, 'gave', by, Math.min(v, m.hp)); lose(s, ctx, m, v); if (!quiet) note(s, 'hit', { x: m.x, y: m.y, v: Math.round(v), attr: null, react: null, eff: 0, open: false, id: m.id, by });
  if (m.hp <= 0) weaken(s, ctx, m);
}
function steam(s, ctx, m) {                 // 김: 젖음·과열이 서로 풀리고 시야를 가린다(CBT-08 5)
  m.st.wet = 0; m.st.heat = 0;
  s.cb.areas.push({ kind: 'steam', x: m.x, y: m.y, r: ctx.C['cbt.steam_r'], t: sec(ctx, ctx.C['cbt.steam_s']) });
}
function weaken(s, ctx, m) {                // 약화 → 봉인(CBT-03). 졸개는 바로, 엘리트·보스는 가까이서 cbt.seal_s
  m.weak = true; m.hp = 0;
  if (!m.elite && !m.boss) sealMob(s, ctx, m);
  else note(s, 'weak', { id: m.id, x: m.x, y: m.y });
}
function sealTick(s, ctx, mobs) {
  const C = ctx.C, R = s.runner;
  for (const m of mobs) {
    if (!m.weak || m.sealed) continue;
    if (len(m.x - R.x, m.y - R.y) < C['cbt.seal_r'] + m.r) { m.seal += 1; if (m.seal >= sec(ctx, C['cbt.seal_s'])) sealMob(s, ctx, m); }
  }
  s.cb.mobs = s.cb.mobs.filter((m) => !m.sealed);
  for (const g of s.run.groups) {
    if (g.cleared || !g.mobs.every((m) => m.sealed)) continue;
    g.cleared = true; g.chasing = false;                    // 균열 무리 정리(RFT-09): 재화가 바닥에 떨어진다. 눌러 주워야 받는다
    clearGroup(s, ctx, g.tier);
    const credit = g.elite ? 0 : C['rft.reward_credit'] * tw(ctx, g.tier) * C['rft.group_scale'];
    if (credit) s.ground.push({ id: 'g' + (++s.groundSeq), kind: 'credit', v: credit, x: R.x + 0.921 * C['fld.drop_ring'], y: R.y + 0.389 * C['fld.drop_ring'], where: 'rift' });
    const [dx, dy] = credit ? [s.ground.at(-1).x, s.ground.at(-1).y] : [R.x, R.y];
    if (credit && solidAt(s, ctx, dx, dy)) Object.assign(s.ground.at(-1), { x: R.x, y: R.y });   // 벽 속에 떨어지지 않게
    note(s, 'groupClear', { g: g.id, elite: g.elite, credit, left: run0(s), x: R.x, y: R.y });
  }
}
const run0 = (s) => s.run.groups.filter((g) => !g.cleared && !g.elite).length;   // 남은 졸개 무리 수
// 줍기는 자동이 아니다 — 이름표를 눌러야(또는 F·A) 받는다. 원하는 것만 줍고 불필요한 것은 두게(사용자 2026-12-19 "그냥 근처 가면 자동으로 먹는데 이러면 안 된다")
// 받는 곳은 step 의 'pick' 한 곳. 균열을 나갈 때 남은 장비를 챙기는 것(leaveRun)만 예외로 자동이다.
// 바닥 장비가 지금 낀 것보다 얼마나 나은지(+ 나음, - 못함, null 비교 없음): 이름표에 ▲▼ 로 보여 필요한 것만 줍게
export function gearDelta(s, ctx, it) {
  const C = ctx.C, cur = s.gear?.[it.slot];
  if (!cur || it.kind === 'chip') return null;
  const power = (q) => C['ger.base_power'][{ arm: '팔', skin: '피부·골격', nerve: '신경' }[q.slot]] * C['ger.grades'][q.grade || 0] * (1 + C['ger.upgrade_step'] * q.up);
  return (power(it) - power(cur)) * (it.slot === 'skin' ? C['ger.armor_hp'] : it.slot === 'nerve' ? C['ger.nerve_mana'] : 1);
}
function takeDrop(s, d) {
  if (d.kind === 'credit') s.credit += d.v;
  else if (d.kind === 'mat') s.materials[d.attr] = (s.materials[d.attr] || 0) + d.v;
  else giveItem(s, d.item);
  note(s, 'pickup', { id: d.id, kind: d.kind, attr: d.attr, v: d.v, item: d.item, x: d.x, y: d.y });
}
// 지금까지 봉인한 마릿수(화면의 「봉인한 몹」). 연구 점수는 폭주에서 반으로 세므로 마릿수로 쓰지 않는다. 세지 않던 예전 저장은 연구 점수에서 이어 센다
export const sealTotal = (s) => s.seals ?? Math.floor(Object.values(s.research || {}).reduce((a, b) => a + b, 0));
export function sealMob(s, ctx, m) {
  const C = ctx.C;
  m.sealed = true; m.weak = true;
  note(s, 'seal', { id: m.id, x: m.x, y: m.y, kind: m.kind, elite: m.elite, boss: m.boss, trait: m.trait });
  const rush = isRush(s), one = rush && !m.elite ? C['rsh.count'] : 1;   // 폭주에서는 한 판에 수백을 봉인하므로 한 마리를 적게 센다(RSH-06)
  grow(s, ctx, '봉인', one);
  if (jobGrade(s, '아카이버') >= 1) s.jobData = Math.min(C['skl.job_data']['최대'], (s.jobData || 0) + 1);   // 데이터 스킬: 봉인할 때마다 조각이 쌓임(SKL-14)
  s.seals = sealTotal(s) + 1;
  if (inRoom(s)) gain(s, ctx, ctx.C[m.elite ? 'edg.gain_elite' : 'edg.gain_seal']);
  if (rush) { s.run.seals++; s.runner.mp = Math.min(maxMp(s, ctx), s.runner.mp + C['rsh.mana_seal']); }   // 폭주 안에서는 봉인할 때마다 마나가 조금 차서 계속 쓸 수 있다(RSH-03)
  const R = s.runner, add = C['cbt.flask_refill'][m.boss ? '보스' : m.elite ? '엘리트' : '졸개'] * one * (1 + growBonus(s, ctx, '봉인'));   // 봉인 보상(SKL-15)
  if (R.flasks) R.flasks = R.flasks.map((f) => Math.min(C['cbt.flask_max'], f + add));
  // 몹이 장비를 바닥에 떨군다(졸개·엘리트, 보스는 상자) — 걸어가 주워야 가방에 들어간다(사용자 2026-12-17 "몹이 장비를 바닥에 떨어뜨리게")
  const chance = m.boss ? 0 : C['rft.mob_drop'][m.elite ? '엘리트' : '졸개'] * (rush && !m.elite ? C['rsh.drop'] : 1);
  if (chance > 0 && rng(s.seed, 'mobdrop', m.id, s.t) < chance) {
    const item = rollItem(s, ctx, m.tier, 'mob' + m.id + '@' + s.t);
    (s.ground || (s.ground = [])).push({ id: 'g' + (s.groundSeq = (s.groundSeq || 0) + 1), kind: 'item', item, x: m.x, y: m.y, where: s.mode });
    note(s, 'itemDrop', { x: m.x, y: m.y, grade: item.grade });
  }
  if (m.tier <= s.openTier - C['skl.weak_gap']) return;   // 너무 약한 몹은 세지 않는다(SKL-02, KNW-06)
  addAct(s, ctx, '처치:' + s.gear.arm.family, one);
  const attr = armAttr(s); if (attr) addAct(s, ctx, '속성 처치:' + attr, one);
  // 몹 연구 단계(KNW-06)
  const was = s.research[m.kind] || 0, n = (s.research[m.kind] = Math.round((was + one) * 1000) / 1000), st = C['knw.research'], hit = (k) => was < st[k] && n >= st[k];
  if (hit(0)) { if (m.trait && !s.traitSeen.includes(m.kind)) { s.traitSeen.push(m.kind); note(s, 'reveal', { kind: m.kind, trait: m.trait }); } note(s, 'research', { kind: m.kind, stage: 1 }); }
  if (hit(1)) note(s, 'research', { kind: m.kind, stage: 2, habit: D.HABIT[m.elite ? '엘리트' : m.type] || '' });
  if (hit(2)) { if (m.trait) addKnowledge(s, ctx, D.TRAIT_ATTR[m.trait]); note(s, 'research', { kind: m.kind, stage: 3 }); }
}

// ───────── 러너가 맞음(CBT-08 러너 쪽, GER-13 막기, CBT-06 보조) ─────────
// 마지막으로 맞은 것(쓰러졌을 때 무엇에 당했는지 보여 주려고, 성질은 숨김 — 몹 유형만)
export const srcOf = (m) => (m.boss ? '보스' : (m.elite ? '엘리트 ' : '') + m.type);
export function hurtRunner(s, ctx, dmg, attr, src, from) {   // from: 때린 것의 자리 {x, y} — 화면이 맞은 쪽을 알려 준다
  const C = ctx.C, R = s.runner, guard = skinAttr(s);
  if (R.roll > 0 || R.iframe > 0) { grow(s, ctx, '피하기', isRush(s) ? C['rsh.count'] : 1); return; }   // 구르는 중(과 피하기 보상 시간)에는 맞지 않는다 — 피한 공격으로 센다
  if (inRoom(s) && src !== '위험한 바닥') { if (R.safe > 0) return; R.safe = sec(ctx, C['rsh.safe_s']); }   // 한 대 맞으면 잠깐은 더 맞지 않는다 — 한 대 한 대가 따로 보이고, 빠져나올 틈이 생긴다(RSH-10)
  if (R.guard > 0) dmg *= ctx.C['skl.job_guard']['받는 피해'];   // 직업 스킬 막(SKL-14)
  if (attr && guard === attr) dmg *= C['ger.chip_block'] / chipPow(ctx, chipOf(s, 'skin'));   // 피부·골격에 같은 속성 칩을 꽂았으면 덜 아프다(GER-13)
  if (s.settings.assist) dmg *= 1 - Math.min(C['cbt.assist_max'], C['cbt.assist_start'] + C['cbt.assist_step'] * s.deathsAssist);
  if (attr === '전기' && guard !== '전기') { R.st.shock = sec(ctx, C['cbt.shock_s']); if (R.st.wet > 0) dmg *= 1; }   // 절연이면 감전 없음
  if (attr === '물' && guard !== '물') { if (R.st.heat > 0) { R.st.heat = 0; s.cb.areas.push({ kind: 'steam', x: R.x, y: R.y, r: C['cbt.steam_r'], t: sec(ctx, C['cbt.steam_s']) }); } else R.st.wet = sec(ctx, C['cbt.wet_s']); }
  if (attr === '열') {
    if (R.st.wet > 0) { R.st.wet = 0; s.cb.areas.push({ kind: 'steam', x: R.x, y: R.y, r: C['cbt.steam_r'], t: sec(ctx, C['cbt.steam_s']) }); }
    else { R.st.heat += C['cbt.heat_per_hit'] * (isRush(s) ? C['rsh.heat'] : 1) * (guard === '열' ? C['ger.chip_guard'] / chipPow(ctx, chipOf(s, 'skin')) : 1); if (R.st.heat >= C['cbt.heat_max']) { R.st.heat = 0; R.st.off = sec(ctx, C['cbt.off_s']); } }
  }
  if (attr === '바이러스' && guard !== '바이러스') { R.st.inf = sec(ctx, C['cbt.infect_s']); R.st.infDps = Math.max(R.st.infDps, dmg * C['cbt.infect_frac'] * (isRush(s) ? C['rsh.infect'] : 1)); }
  tally(s, 'took', src || '알 수 없음', dmg); R.hp -= dmg; grow(s, ctx, '버티기', dmg); s.lastHit = { src: src || '알 수 없음', attr: attr || null, v: Math.round(dmg) };
  // 버틴 피해: 판 하나에 skl.tank_cap(최대 체력 × n) 까지(SKL-02)
  const cap = C['skl.tank_cap'].mul * maxHp(s, ctx), add = Math.max(0, Math.min(dmg, cap - R.tank));
  R.hurtAt = s.t; R.tank += add; if (add > 0) addAct(s, ctx, '버틴 피해', add);
  note(s, 'hurt', from ? { v: dmg, attr, src, act: from.act, x: from.x, y: from.y } : { v: dmg, attr, src });   // act = 어떤 공격에 맞았는지(RSH-11)
}
function statusTick(s, ctx, b, isRunner) {
  const st = b.st;
  for (const k of ['wet', 'shock', 'stun', 'off']) if (st[k] > 0) st[k]--;
  if (!isRunner && b.mark > 0) b.mark--;
  if (!isRunner && b.seed && !b.weak && !b.sealed && --b.seed.t <= 0) { const q = b.seed; b.seed = null; note(s, 'seed', { x: b.x, y: b.y }); hitMob(s, ctx, b, q.dmg, q.attr, 1); }
  if (st.heat > 0) st.heat = Math.max(0, st.heat - ctx.C['cbt.heat_decay'] * ctx.dt);
  if (st.inf > 0) {
    st.inf--;
    const d = st.infDps * ctx.dt;
    if (isRunner) { const q = isRush(s) ? Math.min(d, Math.max(0, b.hp - 1)) : d; tally(s, 'took', '감염', q); if (b.hp > 0 && b.hp - q <= 0) s.lastHit = { src: '감염', attr: '바이러스', v: Math.round(d) }; b.hp -= q; if (isRush(s) && st.inf % sec(ctx, 1) === 0) note(s, 'infect', { v: st.infDps }); }   // 폭주에서는 감염만으로 쓰러지지 않고, 1초마다 얼마나 닳는지 보인다. 이미 쓰러뜨린 한 방이 있으면 그 까닭을 덮지 않는다(전에는 같은 순간의 감염이 덮어 쓰러진 까닭이 틀리게 나왔다)
    else if (!b.weak) { tally(s, 'gave', '감염', Math.min(d, b.hp)); lose(s, ctx, b, d); if (b.hp <= 0) weaken(s, ctx, b); }
    if (st.inf === 0) st.infDps = 0;
  }
}

// ───────── 탄·예고·장판 ─────────
function shotsTick(s, ctx, mobs) {
  const R = s.runner, C = ctx.C, dt = ctx.dt, keep = [];
  for (const b of s.cb.shots) {
    if (b.homing) { const dx = R.x - b.x, dy = R.y - b.y, d = len(dx, dy) || 1; b.vx = dx / d * b.homing; b.vy = dy / d * b.homing; }
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    if (!b.homing && solidAt(s, ctx, nx, ny)) continue;       // 벽·기둥이 막는다(FLD-06)
    b.x = nx; b.y = ny;
    if (len(R.x - b.x, R.y - b.y) < b.r + C['cbt.runner_r']) { hurtRunner(s, ctx, b.dmg, b.attr, '날아온 탄', { x: R.x - b.vx, y: R.y - b.vy }); continue; }
    if (--b.t > 0) keep.push(b);
  }
  s.cb.shots = keep;
}
export function inTele(t, x, y, pad) {
  if (t.kind === 'circle') return len(x - t.x, y - t.y) < t.r + pad;
  const px = x - t.x, py = y - t.y;
  if (t.kind === 'ring') { const d = len(px, py); return d < t.r + pad && d > t.r0 - pad; }                 // 고리: 바짝 붙으면 안전하다(RSH-11)
  if (t.kind === 'cone') { const d = len(px, py); return d < t.r + pad && px * t.dx + py * t.dy > d * t.cos - pad * 0.8; }   // 부채꼴: 뒤나 옆은 안전하다
  const along = px * t.dx + py * t.dy, side = Math.abs(px * t.dy - py * t.dx);
  return along > -pad && along < t.l + pad && side < t.w / 2 + pad;
}
function teleTick(s, ctx, mobs) {
  const R = s.runner, C = ctx.C, keep = [];
  for (const t of s.cb.tele) {
    const own = t.follow || inRoom(s) ? mobs.find((x) => x.id === t.src) : null; if (t.follow && own && own.mode === 'windup') { t.x = own.x; t.y = own.y; }
    if (inRoom(s) && t.src && (!own || own.weak || own.sealed)) continue;   // 먼저 치면 예고도 사라진다(RSH-10)
    const inside = inTele(t, R.x, R.y, C['cbt.runner_r']);
    if (inside) t.wasIn = true;
    if (--t.t > 0) { keep.push(t); continue; }
    // 터지는 순간: 안에 있으면 맞고, 들어갔다 빠져나왔으면 「피한 예고」(SKL-02, 같은 공격은 한 번)
    if (inside && t.dmg > 0) hurtRunner(s, ctx, t.dmg, t.attr, t.by || (own ? srcOf(own) + '의 내려치기' : '범위 공격'), { x: t.both ? own?.x ?? t.x : t.x, y: t.both ? own?.y ?? t.y : t.y, act: t.act });
    else if (t.wasIn && !inside && !t.more) { addAct(s, ctx, '피한 예고', 1); grow(s, ctx, '피하기', 1); note(s, 'dodge', { x: R.x, y: R.y }); }
    if (t.kind === 'line' && t.dmg === 0) {   // 돌진 줄: 맞았는지는 돌진하는 몸이 판정. 피함만 여기서 센다
      const m = mobs.find((x) => x.id === t.src); if (m) m._lineIn = inside;
    }
    note(s, 'boom', { who: own ? (own.boss ? '보스' : own.elite ? '엘리트' : own.type) : null, act: t.act || own?.act, tier: own?.tier, attr: t.attr, sx: own?.x, sy: own?.y, kind: t.kind, x: t.x, y: t.y, r: t.r, r0: t.r0, dx: t.dx, dy: t.dy, l: t.l, w: t.w, cos: t.cos, hit: t.dmg > 0 });
  }
  s.cb.tele = keep;
}
function areasTick(s, ctx, mobs) {
  const keep = [];
  for (const a of s.cb.areas) {
    if (a.follow) { a.x = s.runner.x; a.y = s.runner.y; }   // 따라붙음(하드와이어 계열): 깔린 회로가 러너를 따라다님
    if (a.kind === 'trap') for (const m of mobs) if (!m.weak && len(m.x - a.x, m.y - a.y) < a.r + m.r) { const rot = a.id && m.st.inf > 0 && ctx.skills[a.id]['부가'] === '곪음' ? 1 + ctx.C['skl.job_fester'] : 1, q = a.dps * rot * attrMult(ctx, a.attr, m.trait) * openMult(ctx, m) * ctx.dt;   // 곪음(덤프 러너): 이미 감염된 몹은 더 아프다
      if (a.id) extraFx(s, ctx, a.id, m, a.dps); tally(s, 'gave', a.id || '장판', Math.min(q, m.hp)); lose(s, ctx, m, q); grow(s, ctx, '때리기', q); if (m.hp <= 0) weaken(s, ctx, m); }
    if (--a.t > 0) keep.push(a);
    else if (a.echo) { const e = { id: a.id, sh: '장판', k: 1, r: a.r * ctx.C['skl.echo_grow'], dmg: echoDmg(ctx, '장판', a.dps), stage: a.stage }; blast(s, ctx, e, a.x, a.y, mobs); if (a.echo > 1) (s.cb.echo ||= []).push({ ...e, k: 2, r: e.r * ctx.C['skl.echo_grow'], t: sec(ctx, ctx.C['skl.echo_s']), at: [[a.x, a.y]] }); }   // 사라질 때 터진다(SKL-16)
  }
  s.cb.areas = keep; echoTick(s, ctx, mobs);
}

// ───────── 죽음(RFT-08) ─────────
function onDeath(s, ctx) {
  const R = s.runner;
  if (s.settings.assist) s.deathsAssist += 1;          // 죽을 때마다 보조가 조금 더(CBT-06)
  s.deaths = (s.deaths || 0) + 1;   // 지금까지 쓰러진 수(메뉴의 기록 카드)
  note(s, 'dead', { mode: s.mode, by: s.lastHit || null });
  const p = inRoom(s) && s.places.find((q) => q.id === s.run.place); if (p) p.fails += 1;   // 같은 문에서 여러 번 쓰러지면 한 줄 도움말(RSH-05)
  s.run.dead = true; s.run.deaths += 1; R.hp = 0;   // 가진 것은 그대로, 그 판 보상만 없음. 싸움은 균열에만 있어 도시에서는 쓰러지지 않는다
}

// ───────── 행동 수치 → 스킬(SKL-02), 숙련(SKL-03, 04) ─────────
function addAct(s, ctx, key, n) {
  s.acts[key] = (s.acts[key] || 0) + n;
  checkEmerge(s, ctx);
}
// 행동 수치를 스킬마다 「생기는 조건」 막대 값으로(skl.act_unit 을 곱한 값, 기준 skl.emerge_base)
export function emergeProgress(s, ctx) {
  const C = ctx.C, out = {};
  for (const sk of ctx.C.tables.skills) {
    const id = sk['임시 스킬'], from = sk['생기는 행동'], f = D.ACT_OF_SKILL[from];
    if (!f) continue;
    out[id] = { from, value: f(s.acts) * C['skl.act_unit'][D.ACT_UNIT_KEY[from]], need: C['skl.emerge_base'] * (Object.keys(s.skills).length ? 1 : C['skl.emerge_first']), have: !!s.skills[id] };
  }
  return out;
}
function checkEmerge(s, ctx) {
  for (const [id, p] of Object.entries(emergeProgress(s, ctx))) {
    if (p.have || p.value < p.need) continue;
    s.skills[id] = { level: 0, xp: 0, xpBy: {}, embodied: false, branch: null };      // 기준값을 넘으면 반드시(확률 없음)
    equipFree(s, ctx, id);                  // 빈 칸이 있으면 바로 장착
    note(s, 'newSkill', { id });
  }
}
export const xpNeed = (ctx, lv) => ctx.C['skl.xp_base'] * ctx.C['skl.xp_growth'] ** lv;   // SKL-04
function addXp(s, ctx, id, xp) {
  const sk = s.skills[id], C = ctx.C; if (!sk || sk.level >= C['skl.max_level']) return;
  sk.xp += xp;
  const attr = armAttr(s) || '없음'; sk.xpBy ||= {}; sk.xpBy[attr] = (sk.xpBy[attr] || 0) + xp;      // 속성별로도 적는다(SKL-03). 이 칸이 빈 저장이면 채운다 — 하나 비었다고 하던 판을 깨진 것으로 보지 않게
  while (sk.level < C['skl.max_level'] && sk.xp >= xpNeed(ctx, sk.level)) { sk.xp -= xpNeed(ctx, sk.level); sk.level += 1; note(s, 'level', { id, level: sk.level }); if (C['skl.hint_levels'].includes(sk.level)) { const want = wantAttr(s, ctx, id); if (want && !s.fx.some((f) => f.k === 'hint' && f.attr === want)) note(s, 'hint', { id, attr: want }); } }   // 여럿이 함께 올라도 같은 속성은 한 번만 알린다
}

// 화면 없는 실행기용(DGE-06): 틱마다 policy(state) 가 스틱 값을 정한다. 받은 state 는 그대로 두고 끝난 state 를 돌려준다
export function runPolicy(state, policy, maxTicks, ctx, until) {
  const s = clone(state); s.fx = [];
  for (let i = 0; i < maxTicks; i++) {
    const st = policy(s, ctx);          // policy 는 바로 앞 틱의 fx 를 볼 수 있다
    s.fx = [];
    tick(s, st, ctx);
    if (until && until(s)) break;
  }
  return s;
}
