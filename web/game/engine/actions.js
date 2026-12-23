// 행동 — 카드 내기·철거·차입·상환. 미리보기와 확정은 같은 평가 함수를 쓴다(숨긴 수치가 없게).
// 규칙: ENG-04 · PRJ-01~06 · PRJ-09 · DCK-04~06·09 · FIN-03·04 · RUN-06.
import { ctxOf } from "./ctx.js";
import { mainSector, builtOf, repeatMult } from "./cards.js";
import { cardGain, felt } from "./fill.js";
import { cardScore, policyMult } from "./score.js";
import { available, reserved, borrowLimit } from "./money.js";

const clampN = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function parcelState(state, ctx, pid) {
  const o = state.occ[pid];
  if (o) return o.st;
  return ctx.parcelMap.get(pid).bld.some((b) => !state.removedExisting.includes(b)) ? "existing" : "empty";
}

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
  if (!Number.isInteger(count) || count < 1 || count > 3) out.reasons.push("동수는 1~3");
  const block = ctx.blockMap.get(a.blockId);
  const parcel = ctx.parcelMap.get(a.parcelId);
  if (!block || !parcel || ctx.parcelBlock.get(a.parcelId) !== a.blockId) out.reasons.push("없는 블록·필지");
  else {
    if (block.kind === "none") out.reasons.push("선택할 수 없는 블록(BLK-02)");
    if (parcelState(state, ctx, a.parcelId) !== "empty") out.reasons.push("비어 있는 필지가 아니다");
    if (parcel.area < coef.get("parcelMin")[card.tier] * count) out.reasons.push("필지가 좁다");
  }
  if (out.reasons.length) return out;
  const lv = builtOf(state, card.id).lv;
  const main = mainSector(card);
  const road = !parcel.road;
  const costBase = card.cost * planMult(state, coef, card.w) * repeatMult(state, coef, card.id, count) * coef.get("cost.lvCost")[lv - 1] * coef.get(`cost.cardMult.${main}`) * newsMult(state, card);
  const total = costBase + (road ? coef.get("cost.road").cost : 0);
  const months = clampN(Math.round(card.months * planMult(state, coef, card.w) * coef.get("cost.monthsMult")) + (road ? coef.get("cost.road").months : 0), 1, coef.get("cost.maxMonths"));
  const sc = cardScore(state, ctx, card, lv, count, a.blockId);
  const gain = cardGain(coef, card, lv, count);
  const dens = coef.get("pop.jobsPerArea");
  let jobs = 0;
  for (const [s, w] of Object.entries(card.w)) if (w > 0) jobs += (card.m2 * count * w * dens[s]) / 1000;
  const sup = supplyOf(coef, card, count);
  const nominal = nominalRate(coef);
  const over = {};
  for (const s of Object.keys(state.over)) over[s] = [state.over[s], state.over[s] + (sup[s] ?? 0) / 3 / nominal[s]];
  Object.assign(out, { cost: total, months, lv, count, score: sc.total, scoreParts: sc.parts, scoreBySector: sc.bySector, fillDelta: gain, jobs, oversupply: over, mainGate: null, entry: road });
  if (road) out.warnings.push(`진입도로 없음 (+${coef.get("cost.road").cost} · +${coef.get("cost.road").months}개월)`);
  for (const [s, [, after]] of Object.entries(over)) if (after > 2) out.warnings.push(`공급과잉 ${s} ${after.toFixed(1)}`);
  return finish(state, ctx, out, total, false);
}

// 완공으로 늘어나는 공급량 — 주거는 호, 상권은 점포, 산업은 연면적(POP-08)
export function supplyOf(coef, card, count) {
  const u = coef.get("display.m2PerUnit");
  return {
    housing: ((card.m2 * count * (card.w.housing ?? 0)) / u.housing),
    shop: (card.m2 * count * (card.w.shop ?? 0)) / coef.get("shop.m2PerStore"),
    industry: card.m2 * count * (card.w.industry ?? 0),
  };
}
const nominalRate = (coef) => ({
  housing: coef.get("absorb.housingPeople") / (coef.get("display.m2PerUnit").housing / coef.get("pop.m2PerResident")),
  shop: coef.get("absorb.shopStores"),
  industry: coef.get("absorb.industryM2"),
});

// 제도(PRJ-04): 맵 선택 없음, 즉시 발효. 같은 제도는 판에 한 번.
function evalPolicy(state, ctx, a) {
  const coef = ctx.coef;
  const card = ctx.cardMap.get(a.cardId);
  const out = { ok: false, reasons: common(state, ctx, card, false), warnings: [] };
  if (!card) return out;
  if (card.kind !== "policy") out.reasons.push("제도 카드가 아니다");
  if (state.policies[card.id]) out.reasons.push("같은 제도는 판에 한 번");
  if (out.reasons.length) return out;
  const w = evalW(card);
  const main = Object.keys(w)[0];
  const cost = card.cost * (Object.keys(w).length ? planMult(state, coef, w) : 1) * repeatMult(state, coef, card.id, 1) * (main ? coef.get(`cost.cardMult.${main}`) : 1) * newsMult(state, card);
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
  const w = card.w;
  const main = mainSector(card);
  const cost = card.cost * planMult(state, coef, w) * repeatMult(state, coef, card.id, 1) * coef.get(`cost.cardMult.${main}`) * newsMult(state, card) * sc[scale];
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
    unit = b.cost;
  }
  if (parcelState(state, ctx, parcelId) === "demolishing") return reasons(["이미 철거 중"]);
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
  if (a.type === "policy") {
    const card = ctx.cardMap.get(a.cardId);
    state.cash -= p.cost;
    state.policies[card.id] = { since: state.month, monthly: p.monthly, effect: card.effect };
    if (card.effect.type === "upkeepMult") state.policyUpkeepMult = (state.policyUpkeepMult ?? 1) * card.effect.v;
    state.pledge.push({ seg: state.planHistory.length - 1, c: card.cost, w: evalW(card) });
    return { id: null };
  }
  if (a.type === "event") {
    const card = ctx.cardMap.get(a.cardId);
    state.cash -= p.cost;
    state.year.completedScore += p.score;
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
    results.push({ ok: true, id: r.id, preview: p });
  }
  return { state: next, results };
}
