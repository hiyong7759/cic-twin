// 행동 — 카드 내기·철거·차입·상환. 미리보기와 확정은 같은 평가 함수를 쓴다(숨긴 수치가 없게).
// 규칙: ENG-04 · PRJ-01~06 · PRJ-09 · DCK-04~06·09 · FIN-03·04 · RUN-06.
import { ctxOf } from "./ctx.js";
import { mainSector, builtOf, repeatMult } from "./cards.js";
import { cardGain, felt } from "./fill.js";
import { cardScore, policyMult } from "./score.js";
import { available, borrowLimit, income12Sum } from "./money.js";
import { modsOf } from "./mods.js";
import { landmarkSpec, recruitSpec, tagsOf } from "./spec.js";
import { chance, taxYearly, release } from "./recruit.js";
import { respondOptions } from "./events.js";
import { aggPickable } from "./agg.js";
import { mainGate } from "./main.js";
import { residentsOf } from "./pop.js";
import { locationWhy } from "./score.js";
import { evalMini, applyMini } from "./mini.js";
import { resettle } from "./settle.js";
import { mainOf, checkPlan, SECTOR_ORDER } from "./init.js";
import { upgradeCard } from "./cards.js";
import { rng } from "./rng.js";

const clampN = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function parcelState(state, ctx, pid) {
  const o = state.occ[pid];
  if (o) return o.st;
  return ctx.parcelMap.get(pid).bld.some((b) => !state.removedExisting.includes(b)) ? "existing" : "empty";
}

const ROADSIDE = 8; // 「길가」로 치는 거리(m): 자리 끝에서 차도 끝까지. 보도 폭 어림(근거 없음)
/** 이 필지에서 이 카드가 설 수 있는 빈자리(DCK-11): 정류장은 길가, 하천은 물가, 공원 땅에는 공원만. 지도에서 잰 자리(pads, BLK-11)가 없는 합성 자료는 null */
export function seatsOf(parcel, card) {
  if (!parcel.pads) return null;
  if (parcel.land === "공" && !card.park) return [];
  const list = parcel.pads[card.site === "water" ? "W" : card.tier] ?? [];
  return card.site === "road" ? list.filter((q) => (q[4] ?? 0) <= ROADSIDE) : list;
}
/** 그 자리가 몇 개인가(PRJ-02). 자리 자료가 없으면 면적으로 */
export const roomFor = (coef, parcel, card) => seatsOf(parcel, card)?.length ?? Math.floor(parcel.area / coef.get("parcelMin")[card.tier]);
/** 단지가 앉을 자리(PRJ-03): 재개발은 헌 동네를 헌 땅(redo), 나머지는 빈 땅(pad). 공원 땅에는 공원·체육 단지만. 없으면 null, 자료가 없으면 undefined */
export const padOf = (block, card) => { if (!block.pad && !block.redo) return block.parcels.some((p) => p.pads) ? null : undefined; return (card.id === "redevLM" ? block.redo : block.park && !card.park ? null : block.pad) ?? null; };

// DCK-04 배분 배율 = planA − planB × Σ w_s × 배분점_s (기여 비율로 가중, PLN-03)
export function planMult(state, coef, w) {
  let sum = 0;
  for (const [s, v] of Object.entries(w)) if (state.plan[s] !== undefined) sum += v * state.plan[s];
  return coef.get("cost.planA") - coef.get("cost.planB") * sum;
}

// 제도 카드의 기여 부문(비용 배율을 위해 효과 부문을 균등하게 본다)
function policySectors(card) {
  const e = card.effect;
  if (!e) return [];
  if (e.sectors) return e.sectors;
  return e.sector ? [e.sector] : [];
}
const evalW = (card) => (card.kind === "policy" ? Object.fromEntries(policySectors(card).map((s) => [s, 1 / policySectors(card).length])) : card.w);

// 이번 달 소식 배율(EVT-04): 자재비 × 업체 제안(지정 부문 한 건)
function newsMult(state, card) {
  const m = state.events.mods;
  let x = m.material ?? 1;
  const main = mainSector(card);
  if (m.offer && !m.offerUsed && main === m.offer.sector) x *= m.offer.mult;
  return x;
}

// 여건(경기)·집적이 비용에 거는 배율(DCK-04). 음식형은 먹자골목 할인도 받는다
function envCost(state, ctx, card, form) {
  const M = modsOf(state, ctx.coef);
  let x = M.cost;
  const tags = card.kind === "policy" || card.kind === "event" ? [mainSector(card)] : tagsOf(ctx, { cardId: card.id, form });
  for (const t of new Set(tags)) x *= M.tagCost[t] ?? 1;
  return x;
}
// 놓으면 주력산업 집중이 어디까지 가나(PRJ-06)
function gateAfter(state, coef, gain) {
  if (!state.features.main || state.main.declared) return null;
  const g = mainGate(state, coef);
  return { sector: g.sector, from: g.fill, to: g.fill + (gain[g.sector] ?? 0), need: g.need };
}

/** 이 카드를 지금 한 번 쓰는 값(DCK-04). 손에 든 카드에 적는 값과 값 카드·확정이 같은 식을 쓴다 — 카드에는 127, 놓으면 190 이면 카드에 적힌 값을 믿을 수 없다. 자리마다 다른 진입도로만 빠진다 */
export function unitCost(state, ctx, card, { count = 1, form = card.forms?.[0].id } = {}) {
  const coef = ctx.coef, w = evalW(card), main = Object.keys(w).length ? mainSector({ w }) : null;
  return card.cost * (main ? planMult(state, coef, w) : 1) * repeatMult(state, coef, card.id, count) * coef.get("cost.lvCost")[builtOf(state, card.id).lv - 1] * (main ? coef.get(`cost.cardMult.${main}`) : 1) * newsMult(state, card) * envCost(state, ctx, card, form);
}
const reasons = (r) => ({ ok: false, reasons: r });

// 공통 검사(PRJ-06): 판 진행 중 · 덱에 있는 카드 · 확정 가능(FIN-04) · 심의 중이면 착공 불가(PLN-07)
function common(state, ctx, card, newBuild) {
  const r = [];
  if (state.phase !== "run") r.push("판이 진행 중이 아니다");
  if (!card) return ["없는 카드"];
  if (!state.deck.includes(card.id)) r.push("덱에 없는 카드");
  if (newBuild && state.month < state.reviewUntil) r.push("재정비 심의 중이라 착공할 수 없다");
  return r;
}

function finish(state, ctx, out, total, immediate) {
  const coef = ctx.coef;
  const reserve = total * coef.get("money.reserveRatio");
  const av = available(state, coef);
  out.reserve = reserve;
  out.availableAfter = av - reserve;
  out.budgetBar = av > 0 ? reserve / av : Number.MAX_SAFE_INTEGER;
  if (reserve > av) out.reasons.push("쓸 수 있는 돈이 모자란다");
  if (immediate && total > state.cash) out.reasons.push("금고가 모자란다");
  out.ok = out.reasons.length === 0;
  return out;
}

// 🟨 짓는다(PRJ-02)
function evalBuild(state, ctx, a) {
  const coef = ctx.coef;
  const card = ctx.cardMap.get(a.cardId);
  const out = { ok: false, reasons: common(state, ctx, card, true), warnings: [] };
  if (!card) return out;
  if (card.kind !== "build") out.reasons.push("짓는 카드가 아니다");
  const count = a.count ?? 1;
  const most = card.max ?? 1;                                // 여러 채가 말이 되는 카드(집·상가·공장)만 한 번에 여럿(DCK-11)
  if (!Number.isInteger(count) || count < 1 || count > most) out.reasons.push(most > 1 ? `한 번에 ${most}${card.unit}까지` : "한 번에 하나씩 짓는다");
  const block = ctx.blockMap.get(a.blockId);
  const parcel = ctx.parcelMap.get(a.parcelId);
  if (!block || !parcel || ctx.parcelBlock.get(a.parcelId) !== a.blockId) out.reasons.push("없는 블록·필지");
  else {
    if (block.kind === "none") out.reasons.push("선택할 수 없는 블록(BLK-02)");
    if (parcelState(state, ctx, a.parcelId) !== "empty") out.reasons.push("비어 있는 필지가 아니다");
    if (roomFor(coef, parcel, card) < count) out.reasons.push("필지가 좁다");
  }
  if (out.reasons.length) return out;
  const lv = builtOf(state, card.id).lv;
  const road = !parcel.road && card.site !== "water";        // 물가 정비는 드나들 길을 따로 내지 않는다
  const costBase = unitCost(state, ctx, card, { count, form: a.form });
  const total = costBase + (road ? coef.get("cost.road").cost : 0);
  const months = clampN(Math.round(card.months * planMult(state, coef, card.w) * coef.get("cost.monthsMult")) + (road ? coef.get("cost.road").months : 0), 1, coef.get("cost.maxMonths"));
  const sc = cardScore(state, ctx, card, lv, count, a.blockId);
  const gain = cardGain(coef, card, lv, count);
  const dens = coef.get("pop.jobsPerArea");
  let jobs = 0;
  for (const [s, w] of Object.entries(card.w)) if (w > 0) jobs += (card.m2 * count * w * dens[s]) / 1000;
  const sup = supplyOf(coef, card, count, lv, state.pop0);
  const nominal = nominalRate(coef);
  const over = {};
  for (const s of Object.keys(state.over)) over[s] = [state.over[s], state.over[s] + (sup[s] ?? 0) / 3 / nominal[s]];
  Object.assign(out, { cost: total, months, lv, count, score: sc.total, scoreParts: sc.parts, scoreBySector: sc.bySector, why: locationWhy(state, ctx, card, a.blockId), fillDelta: gain, jobs, homes: homesFor(state, coef, card, lv, count), oversupply: over, mainGate: gateAfter(state, coef, gain), entry: road });
  if (road) out.warnings.push(`진입도로도 낸다 (비용 +${Math.round(coef.get("cost.road").cost)} · ${coef.get("cost.road").months}개월 더)`);
  for (const [s, [, after]] of Object.entries(over)) if (after > 2) out.warnings.push(`공급과잉 ${s} ${after.toFixed(1)}`);
  return finish(state, ctx, out, total, false);
}

// 완공으로 늘어나는 공급량 — 주거는 호, 상권은 점포, 산업은 연면적(POP-08)
export function supplyOf(coef, card, count, lv, pop0) {
  const u = coef.get("display.m2PerUnit"), perHo = u.housing / coef.get("pop.m2PerResident");
  return {
    housing: ((card.m2 * count * (card.w.housing ?? 0)) / u.housing) + residentsOf(coef, pop0, card, lv, count) / perHo,
    shop: (card.m2 * count * (card.w.shop ?? 0)) / coef.get("shop.m2PerStore"),
    industry: card.m2 * count * (card.w.industry ?? 0),
  };
}
const nominalRate = (coef) => ({
  housing: coef.get("absorb.housingPeople") / (coef.get("display.m2PerUnit").housing / coef.get("pop.m2PerResident")),
  shop: coef.get("absorb.shopStores"),
  industry: coef.get("absorb.industryM2"),
});

// 🟦 단지(PRJ-03) — 블록 하나를 통째로. 재개발단지만 기존 건물이 있는 블록에 놓는다
function evalLandmark(state, ctx, a) {
  const coef = ctx.coef;
  const card = ctx.cardMap.get(a.cardId);
  const out = { ok: false, reasons: common(state, ctx, card, true), warnings: [] };
  if (!card) return out;
  if (card.kind !== "landmark") out.reasons.push("단지 카드가 아니다");
  if (!state.features.landmark) out.reasons.push("이 과제에서는 단지를 못 짓는다");
  const block = ctx.blockMap.get(a.blockId);
  const scale = a.scale ?? "large";
  if (!coef.get("cost.landmark").use[scale]) out.reasons.push("규모는 중형·대형·특대");
  if (a.ratio != null && !(a.ratio >= 0.2 && a.ratio <= 0.8)) out.reasons.push("비율은 0.2~0.8");
  let olds = [];
  if (!block) out.reasons.push("없는 블록");
  else {
    if (block.kind !== "landmark") out.reasons.push("단지를 앉히기엔 좁은 블록이다");
    olds = block.existing.filter((e) => !state.removedExisting.includes(e.bid));
    const seat = padOf(block, card), redev = card.id === "redevLM";
    if (block.kind === "landmark" && seat === null) out.reasons.push(redev ? "다시 지을 헌 동네가 아니다" : block.pad ? "공원 땅이다" : "단지를 앉힐 빈 땅이 없다");
    if (block.parcels.some((p) => state.occ[p.id])) out.reasons.push("이미 쓰는 자리가 있는 블록이다");
    if (seat === undefined && olds.length && !redev) out.reasons.push("기존 건물이 있는 블록이다");
    if (seat !== null && !olds.length && redev) out.reasons.push("다시 지을 건물이 없는 블록이다");
  }
  if (out.reasons.length) return out;
  if (card.id !== "redevLM") olds = [];                      // 빈 땅에 앉히는 단지는 곁의 건물을 그대로 둔다
  const sp = landmarkSpec(coef, card, block, scale, a.ratio ?? null);
  const c2 = { ...card, w: sp.w, cost: sp.cost, m2: sp.m2 };
  const lv = builtOf(state, card.id).lv, main = mainSector(c2), M = modsOf(state, coef), D = coef.get("cost.demolish");
  let total = sp.cost * planMult(state, coef, sp.w) * repeatMult(state, coef, card.id, 1) * coef.get("cost.lvCost")[lv - 1] * coef.get(`cost.cardMult.${main}`) * newsMult(state, c2) * envCost(state, ctx, c2) * M.lmCost;
  let clear = 0, clearCost = 0;
  for (const e of olds) {
    const t = e.m2 <= D.small.maxM2 ? D.small : e.m2 <= D.mid.maxM2 ? D.mid : D.large;
    clear = Math.max(clear, t.months);
    clearCost += e.m2 * coef.get(`cost.buildUnit.${e.sector}`) * t.rate;
  }
  total += clearCost;
  const months = clampN(sp.months + M.lmMonths + clear, 1, coef.get("cost.maxMonths"));
  const sc = cardScore(state, ctx, c2, lv, 1, a.blockId, sp.base);
  const gain = cardGain(coef, c2, lv, 1);
  if (olds.length) out.warnings.push(`기존 건물 ${olds.length}동 철거 포함`);
  Object.assign(out, { cost: total, months, lv, count: 1, score: sc.total, scoreParts: sc.parts, scoreBySector: sc.bySector, why: locationWhy(state, ctx, c2, a.blockId), fillDelta: gain, jobs: jobsOf(coef, c2, 1), oversupply: overAfter(state, coef, c2, 1, lv), homes: homesFor(state, coef, c2, lv, 1), mainGate: gateAfter(state, coef, gain), spec: { w: sp.w, cost: sp.cost, m2: sp.m2 }, ha: sp.ha, scaleName: scale, clearing: olds.length });
  return finish(state, ctx, out, total, false);
}
// 이 집이 다 차면 몇 명이 사나(POP-11) — 값 카드에 일자리와 나란히 보인다
const homesFor = (state, coef, card, lv, count) => (card.m2 * count * Math.max(0, card.w.housing ?? 0)) / coef.get("pop.m2PerResident") + residentsOf(coef, state.pop0, card, lv, count);
function jobsOf(coef, card, count) {
  const dens = coef.get("pop.jobsPerArea");
  let j = 0;
  for (const [s, w] of Object.entries(card.w)) if (w > 0) j += (card.m2 * count * w * dens[s]) / 1000;
  return j;
}
function overAfter(state, coef, card, count, lv) {
  const sup = supplyOf(coef, card, count, lv, state.pop0), nominal = nominalRate(coef), over = {};
  for (const s of Object.keys(state.over)) over[s] = [state.over[s], state.over[s] + (sup[s] ?? 0) / 3 / nominal[s]];
  return over;
}

// 유치 협상(REC-02·03). 결과는 그 달 끝에 나온다
const findCand = (state, id) => state.recruits.find((c) => c.id === id);
function evalNegotiate(state, ctx, a) {
  const c = findCand(state, a.id), o = a.offer ?? {};
  const out = { ok: false, reasons: common(state, ctx, c ? ctx.cardMap.get(c.cardId) : null, false), warnings: [], cost: 0, months: 0 };
  if (!c || c.st !== "open") return { ...out, reasons: ["협상할 수 있는 후보가 아니다"] };
  if (!Number.isInteger(o.tax) || o.tax < 0 || o.tax > 5) return { ...out, reasons: ["감면은 0~5년"] };
  const r = chance(state, ctx, c, o), yearly = taxYearly(ctx.coef, ctx.cardMap.get(c.cardId).m2);
  Object.assign(out, { p: r.p, parts: r.parts, yearly, total: yearly * o.tax });
  out.ok = out.reasons.length === 0;
  return out;
}
// 성사된 기업의 자리(REC-05)
function evalPlace(state, ctx, a) {
  const coef = ctx.coef, c = findCand(state, a.id), card = c && ctx.cardMap.get(c.cardId);
  if (!c || c.st !== "won") return reasons(["자리를 기다리는 기업이 아니다"]);
  const out = { ok: false, reasons: common(state, ctx, card, true), warnings: [] };
  const block = ctx.blockMap.get(a.blockId), parcel = ctx.parcelMap.get(a.parcelId);
  if (!block || !parcel || ctx.parcelBlock.get(a.parcelId) !== a.blockId) out.reasons.push("없는 블록·필지");
  else {
    if (block.kind === "none") out.reasons.push("선택할 수 없는 블록(BLK-02)");
    if (parcelState(state, ctx, a.parcelId) !== "empty") out.reasons.push("비어 있는 필지가 아니다");
    if (roomFor(coef, parcel, card) < 1) out.reasons.push("필지가 좁다");
  }
  if (out.reasons.length) return out;
  const sp = recruitSpec(coef, card), c2 = { ...card, ...sp }, lv = builtOf(state, card.id).lv;
  const road = c.offer.road || !parcel.road ? coef.get("cost.road") : null;
  const total = (c.offer.land ? (parcel.area / 10000) * coef.get("recruit.landPerHa") : 0) + (road ? road.cost : 0);
  const months = clampN(Math.round(card.months * coef.get("cost.monthsMult")) + (road ? road.months : 0), 1, coef.get("cost.maxMonths"));
  const sc = cardScore(state, ctx, c2, lv, 1, a.blockId), gain = cardGain(coef, c2, lv, 1);
  Object.assign(out, { cost: total, months, lv, count: 1, score: sc.total, scoreParts: sc.parts, scoreBySector: sc.bySector, why: locationWhy(state, ctx, c2, a.blockId), fillDelta: gain, jobs: jobsOf(coef, c2, 1), oversupply: overAfter(state, coef, c2, 1, lv), homes: homesFor(state, coef, c2, lv, 1), mainGate: gateAfter(state, coef, gain), spec: { w: sp.w, cost: sp.cost, m2: sp.m2 } });
  return finish(state, ctx, out, total, false);
}
// 계약 만료(REC-06)
function evalRenew(state, ctx, a) {
  const k = state.contracts.find((x) => x.id === a.id);
  if (state.phase !== "run" || !k || k.st !== "due") return reasons(["만료된 계약이 아니다"]);
  if (a.type === "release") return { ok: true, reasons: [], warnings: [], cost: 0, months: 0 };
  if (!Number.isInteger(a.years) || a.years < 1 || a.years > 5) return reasons(["감면은 1~5년"]);
  const r = chance(state, ctx, findCand(state, k.id), { tax: a.years, land: true, road: true });
  return { ok: true, reasons: [], warnings: [], cost: 0, months: 0, p: r.p, parts: r.parts, yearly: taxYearly(ctx.coef, state.buildings[k.building].m2) };
}
// 돌발 대응(EVT-07)
function evalRespond(state, ctx, a) {
  const o = respondOptions(state, ctx.coef);
  if (state.phase !== "run" || !o) return reasons(["대응할 돌발이 없다"]);
  const c = o[a.choice];
  if (!c || !["A", "B", "C"].includes(a.choice)) return reasons(["대응은 A·B·C"]);
  if (a.choice === "B" && !c.sectors.includes(a.sector)) return reasons(["바꿀 부문을 골라야 한다"]);
  const out = { ok: true, reasons: [], warnings: [], cost: c.cost, months: c.months ?? 0, fund: a.choice === "C" ? 0 : o.fund };
  if (c.cost > state.cash + out.fund) { out.ok = false; out.reasons.push("금고가 모자란다"); }
  return out;
}
// 재정비(PLN-07). 연말이거나 돌발 뒤 창 안일 때만
export function evalReplan(state, ctx, plan) {
  const coef = ctx.coef, R = coef.get("replan");
  if (!state.features.replan) return reasons(["이 과제에는 재정비가 없다"]);
  const free = state.events.lastShock != null && state.month - state.events.lastShock <= R.freeWindow;
  if (state.phase !== "yearEnd" && !(state.phase === "run" && free)) return reasons(["재정비는 연말이나 돌발 직후에만"]);
  const bad = checkPlan(state, ctx, plan);
  const cost = free ? 0 : income12Sum(state, coef) * R.feeRate;
  const out = { ok: !bad, reasons: bad ? [bad] : [], warnings: [], cost, months: R.reviewMonths, free };
  if (cost > state.cash) { out.ok = false; out.reasons.push("금고가 모자란다"); }
  return out;
}
export function applyReplan(state, ctx, plan, p) {
  state.cash -= p.cost;
  state.replanCount += 1;
  state.plan = { ...plan };
  state.planHistory.push({ from: state.month + 1, plan: { ...plan } });
  state.mainSector = mainOf(plan, SECTOR_ORDER);
  state.reviewUntil = state.month + p.months;
}
// 집적의 한 단계 당김(AGG-05) · 선포의 전설 카드(MAI-03 ⑤)
function evalPick(state, ctx, a) {
  if (a.type === "aggPick") {
    if (!state.aggPicks.includes(a.tag)) return reasons(["고를 집적 보상이 없다"]);
    return aggPickable(state, ctx, a.tag).includes(a.cardId) ? { ok: true, reasons: [], warnings: [], cost: 0, months: 0 } : reasons(["그 태그 카드가 아니다"]);
  }
  if (!state.main.offer) return reasons(["받을 전설 카드가 없다"]);
  return a.replace === null || state.deck.includes(a.replace) ? { ok: true, reasons: [], warnings: [], cost: 0, months: 0 } : reasons(["바꿀 카드가 덱에 없다"]);
}

// 제도(PRJ-04): 맵 선택 없음, 즉시 발효. 같은 제도는 판에 한 번.
function evalPolicy(state, ctx, a) {
  const coef = ctx.coef;
  const card = ctx.cardMap.get(a.cardId);
  const out = { ok: false, reasons: common(state, ctx, card, false), warnings: [] };
  if (!card) return out;
  if (card.kind !== "policy") out.reasons.push("제도 카드가 아니다");
  if (state.policies[card.id]) out.reasons.push("이미 시행 중이다");
  if (out.reasons.length) return out;
  const cost = unitCost(state, ctx, card);
  Object.assign(out, { cost, months: 0, count: 1, monthly: cost * coef.get("policy.monthlyRate"), effect: card.effect, score: 0, fillDelta: {}, jobs: 0, oversupply: {}, mainGate: null });
  return finish(state, ctx, out, cost, true);
}

// 행사(PRJ-05): 한 번 쓰고 사라진다. 점수는 쓴 달에 그 해 완공 점수에 바로 더한다.
function evalEvent(state, ctx, a) {
  const coef = ctx.coef;
  const card = ctx.cardMap.get(a.cardId);
  const out = { ok: false, reasons: common(state, ctx, card, false), warnings: [] };
  if (!card) return out;
  if (card.kind !== "event") out.reasons.push("행사 카드가 아니다");
  const sc = coef.get("event.scale");
  const scale = a.scale ?? 0;
  if (!Number.isInteger(scale) || scale < 0 || scale >= sc.length) out.reasons.push("규모는 소·중·대");
  if (out.reasons.length) return out;
  const cost = unitCost(state, ctx, card) * sc[scale];
  const score = card.cost * coef.get("score.tierRatio").S * sc[scale];
  Object.assign(out, { cost, months: 0, count: 1, score, scale, fillDelta: {}, jobs: 0, oversupply: {}, mainGate: null });
  return finish(state, ctx, out, cost, true);
}

// 철거(PRJ-09): 덱 밖 기본 행동. 규모별 기간·비용, 철거 중엔 그 자리를 못 쓴다.
function evalDemolish(state, ctx, a) {
  const coef = ctx.coef;
  const out = { ok: false, reasons: [], warnings: [] };
  if (state.phase !== "run") out.reasons.push("판이 진행 중이 아니다");
  let m2, unit, age, parcelId, target, sector;
  if (a.bid) {
    const e = ctx.existMap.get(a.bid);
    if (!e || state.removedExisting.includes(a.bid)) return reasons(["없거나 이미 철거된 건물"]);
    m2 = e.m2; sector = e.sector; age = e.age; parcelId = e.parcel; target = { kind: "existing", bid: a.bid };
    unit = m2 * coef.get(`cost.buildUnit.${sector}`);
  } else {
    const b = state.buildings[a.buildingId];
    if (!b) return reasons(["없는 건물"]);
    m2 = b.m2; parcelId = b.parcelId; target = { kind: "mine", bid: a.buildingId }; age = (state.month - b.builtMonth) / 12;
    unit = b.value ?? b.cost;
  }
  if (parcelState(state, ctx, parcelId) === "demolishing") return reasons(["이미 철거 중"]);
  if (a.bid && state.occ[parcelId]) return reasons(["단지 안에 든 건물이다"]);
  const d = coef.get("cost.demolish");
  const tier = m2 <= d.small.maxM2 ? d.small : m2 <= d.mid.maxM2 ? d.mid : d.large;
  const cost = unit * tier.rate;
  const life = coef.get("cost.lifeYears");
  const loss = unit * Math.max(0, 1 - age / life); // 잔존가치 손실(PRJ-09). 나이는 해 단위
  Object.assign(out, { cost, months: tier.months, target, parcelId, m2, lossValue: loss, score: 0, fillDelta: {}, jobs: 0, oversupply: {}, mainGate: null, count: 1 });
  return finish(state, ctx, out, cost, false);
}

function evalBorrow(state, ctx, a, repay) {
  const out = { ok: false, reasons: [], warnings: [], cost: 0, months: 0 };
  const amt = a.amount;
  if (!(amt > 0)) out.reasons.push("금액은 0 보다 커야 한다");
  if (!repay && amt > borrowLimit(state, ctx.coef)) out.reasons.push("차입 한도를 넘는다");
  if (repay && amt > state.debt) out.reasons.push("갚을 부채보다 크다");
  if (repay && amt > state.cash) out.reasons.push("금고가 모자란다");
  out.ok = out.reasons.length === 0;
  return out;
}

export function evalAction(state, a) {
  const ctx = ctxOf(state);
  switch (a.type) {
    case "build": return evalBuild(state, ctx, a);
    case "policy": return evalPolicy(state, ctx, a);
    case "event": return evalEvent(state, ctx, a);
    case "demolish": return evalDemolish(state, ctx, a);
    case "landmark": return evalLandmark(state, ctx, a);
    case "negotiate": return evalNegotiate(state, ctx, a);
    case "place": return evalPlace(state, ctx, a);
    case "renew": case "release": return evalRenew(state, ctx, a);
    case "respond": return evalRespond(state, ctx, a);
    case "replan": return evalReplan(state, ctx, a.plan);
    case "aggPick": case "mainCard": return evalPick(state, ctx, a);
    case "mini": return evalMini(state, ctx, a);
    case "borrow": return evalBorrow(state, ctx, a, false);
    case "repay": return evalBorrow(state, ctx, a, true);
    default: return reasons([`모르는 행동 ${a.type}`]);
  }
}

// 미리보기 — 상태를 안 바꾼다(PRJ-06)
export const preview = (state, action) => evalAction(state, action);

// 확정 한 건을 복제본 state 에 적용한다(평가가 ok 일 때만 부른다)
function apply(state, ctx, a, p) {
  const coef = ctx.coef;
  const id = `j${state.nextId++}`;
  state.pledge ??= [];
  if (a.type === "borrow") { state.debt += a.amount; state.cash += a.amount; return { id: null }; }
  if (a.type === "repay") { state.debt -= a.amount; state.cash -= a.amount; return { id: null }; }
  if (a.type === "build") {
    const card = ctx.cardMap.get(a.cardId);
    state.projects.push({ id, cardId: card.id, kind: "build", blockId: a.blockId, parcelId: a.parcelId, form: a.form ?? null, count: p.count, lv: p.lv, baseCost: card.cost * p.count, total: p.cost, paid: 0, months: p.months, elapsed: 0, stall: 0, done: false, score: p.score, w: card.w, m2: card.m2 * p.count, startMonth: state.month });
    state.occ[a.parcelId] = { st: "building", ref: id };
    state.pledge.push({ seg: state.planHistory.length - 1, c: card.cost * p.count, w: card.w });
    if (state.events.mods.offer && mainSector(card) === state.events.mods.offer.sector) state.events.mods.offerUsed = true;
    return { id };
  }
  if (a.type === "landmark") {
    const card = ctx.cardMap.get(a.cardId), bl = ctx.blockMap.get(a.blockId), parcelIds = bl.parcels.map((x) => x.id);
    state.projects.push({ id, cardId: card.id, kind: "landmark", blockId: a.blockId, parcelId: parcelIds[0], parcelIds, form: null, count: 1, lv: p.lv, baseCost: p.spec.cost, spec: p.spec, scale: p.scaleName, total: p.cost, paid: 0, months: p.months, elapsed: 0, stall: 0, done: false, score: p.score, w: p.spec.w, m2: p.spec.m2, startMonth: state.month });
    for (const x of parcelIds) state.occ[x] = { st: "building", ref: id };
    state.pledge.push({ seg: state.planHistory.length - 1, c: p.spec.cost, w: p.spec.w });
    if (state.events.mods.offer && mainSector({ w: p.spec.w }) === state.events.mods.offer.sector) state.events.mods.offerUsed = true;
    return { id };
  }
  if (a.type === "negotiate") { Object.assign(findCand(state, a.id), { st: "talk", offer: { ...a.offer }, p: p.p }); return { id: null }; }
  if (a.type === "place") {
    const c = findCand(state, a.id), card = ctx.cardMap.get(c.cardId);
    c.st = "placed";
    state.projects.push({ id, cardId: card.id, kind: "recruit", cand: c.id, blockId: a.blockId, parcelId: a.parcelId, form: null, count: 1, lv: p.lv, baseCost: p.spec.cost, spec: p.spec, total: p.cost, paid: 0, months: p.months, elapsed: 0, stall: 0, done: false, score: p.score, w: p.spec.w, m2: p.spec.m2, startMonth: state.month });
    state.occ[a.parcelId] = { st: "building", ref: id };
    state.pledge.push({ seg: state.planHistory.length - 1, c: taxYearly(coef, p.spec.m2) * c.offer.tax, w: p.spec.w });
    return { id };
  }
  if (a.type === "renew") {
    const k = state.contracts.find((x) => x.id === a.id), ok = rng(state.seed, "roll", k.id, "renew", k.renewals) < p.p;
    k.renewals += 1;
    if (ok) { Object.assign(k, { st: "live", until: state.month + 12 * a.years, yearly: p.yearly }); return { id: null, outcome: { ok: true } }; }
    return { id: null, outcome: { ok: false, left: release(state, ctx, k, null) } };
  }
  if (a.type === "release") return { id: null, outcome: { left: release(state, ctx, state.contracts.find((x) => x.id === a.id), null) } };
  if (a.type === "respond") {
    const s = state.events.pendingShock;
    state.cash += p.fund - p.cost;
    if (a.choice !== "C") (state.recoveries ??= []).push({ choice: a.choice, targetKind: s.targetKind, id: s.id, m2: s.m2, blockId: s.blockId, sector: a.sector ?? null, at: state.month + p.months, done: false });
    state.events.pendingShock = null;
    return { id: null };
  }
  if (a.type === "replan") { applyReplan(state, ctx, a.plan, p); return { id: null }; }
  if (a.type === "aggPick") { upgradeCard(state, a.cardId); state.aggPicks.splice(state.aggPicks.indexOf(a.tag), 1); return { id: null }; }
  if (a.type === "mainCard") {
    const id2 = state.main.offer, top = coef.get("cost.lvAt");
    const has = state.deck.includes(id2); // 이미 덱에 있으면 바꾸지 않고 Lv3 으로만 올린다
    if (has || a.replace !== null) {
      if (!has) state.deck = state.deck.map((x) => (x === a.replace ? id2 : x));
      state.built[id2] = { total: top[top.length - 1], sinceLv: 0, lv: top.length + 1 };
    }
    state.main.offer = null;
    return { id: null };
  }
  if (a.type === "mini") { applyMini(state, ctx, a, p, resettle); return { id: null }; }
  if (a.type === "policy") {
    const card = ctx.cardMap.get(a.cardId);
    state.cash -= p.cost;
    state.policies[card.id] = { since: state.month, monthly: p.monthly, effect: card.effect };
    state.pledge.push({ seg: state.planHistory.length - 1, c: card.cost, w: evalW(card) });
    return { id: null };
  }
  if (a.type === "event") {
    const card = ctx.cardMap.get(a.cardId);
    state.cash -= p.cost;
    state.year.completedScore += p.score;
    if (state.events.mods.offer && mainSector(card) === state.events.mods.offer.sector) state.events.mods.offerUsed = true; // 업체 제안은 「한 건」 — 행사로 써도 쓴 것이다(EVT-04)
    state.pledge.push({ seg: state.planHistory.length - 1, c: card.cost * coef.get("event.scale")[p.scale], w: card.w });
    return { id: null };
  }
  if (a.type === "demolish") {
    state.projects.push({ id, cardId: null, kind: "demolish", target: p.target, parcelId: p.parcelId, total: p.cost, paid: 0, months: p.months, elapsed: 0, stall: 0, done: false, startMonth: state.month, m2: p.m2 });
    state.occ[p.parcelId] = { st: "demolishing", ref: id };
    state.log.push({ month: state.month, kind: "lossValue", v: p.lossValue });
    return { id };
  }
  throw new Error("모르는 행동");
}

// 확정(PRJ-06): 하나씩 같은 평가를 거쳐 되는 것만 확정한다. 돌려주는 것 = 새 상태와 건마다 결과.
export function commit(state, actions) {
  const ctx = ctxOf(state);
  const next = structuredClone(state);
  const results = [];
  for (const a of actions) {
    const p = evalAction(next, a);
    if (!p.ok) { results.push({ ok: false, reasons: p.reasons, preview: p }); continue; }
    const r = apply(next, ctx, a, p);
    results.push({ ok: true, id: r.id, preview: p, outcome: r.outcome ?? null });
  }
  return { state: next, results };
}
