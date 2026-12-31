// 사업 — 확정한 공사가 매달 돈을 먹고, 모자라면 차질이 나고, 다 되면 도시에 더해진다.
// 규칙: FIN-05(월 지출 = 총액 ÷ 기간) · FIN-06(차질) · PRJ-07(진행·완공) · PRJ-09(철거 완공).
import { cardGain, addM2 } from "./fill.js";
import { recordBuilt } from "./cards.js";
import { supplyOf } from "./actions.js";
import { specCard } from "./spec.js";
import { taxYearly } from "./recruit.js";
import { applyDemolish, clampFilled } from "./removal.js";
import { existingShare } from "./fill.js";

// 한 달 순서 3 — 사업 지출. 금고가 이번 달 사업비보다 적으면 큰 사업부터 중단(FIN-06).
export function spendStep(state, ctx, stops) {
  const coef = ctx.coef;
  const live = state.projects.filter((p) => !p.done);
  const monthly = (p) => p.total / p.months;
  let need = live.reduce((a, p) => a + monthly(p), 0);
  const stalled = new Set();
  if (need > state.cash) {
    const order = [...live].sort((a, b) => monthly(b) - monthly(a) || (a.id < b.id ? -1 : 1));
    for (const p of order) {
      if (need <= state.cash) break;
      stalled.add(p.id);
      need -= monthly(p);
    }
  }
  let spend = 0;
  for (const p of live) {
    if (stalled.has(p.id)) {
      p.stall += 1;
      state.cash -= p.total * coef.get("money.stallPenalty"); // 위약금. 모자라면 금고가 0 아래로
      state.stalls = (state.stalls ?? 0) + 1;
      stops.push({ kind: "stall", id: p.id });
      if (p.stall >= coef.get("money.cancelAfter")) cancelProject(state, ctx, p, stops);
    } else {
      p.stall = 0;
      p.paid += monthly(p);
      state.cash -= monthly(p);
      spend += monthly(p);
    }
  }
  state.money.spend = spend;
  state.stalledNow = [...stalled];
}

// 계약 해지 — 낸 돈은 날아가고 자리는 공사 중단 현장이 된다
function cancelProject(state, ctx, p, stops) {
  p.done = true;
  p.cancelled = true;
  p.cancelMonth = state.month;
  if (p.kind !== "demolish") {
    for (const x of p.parcelIds ?? [p.parcelId]) state.occ[x] = { st: "stalled", ref: p.id };
    state.abandoned.push({ blockId: p.blockId, parcelId: p.parcelId, cardId: p.cardId, paid: p.paid, month: state.month });
  } else {
    delete state.occ[p.parcelId]; // 철거는 취소되면 그대로 남는다
  }
  stops.push({ kind: "cancel", id: p.id });
}

// 한 달 순서 4 — 사업 진행·완공. 중단되지 않은 사업만 한 달 간다.
export function progressStep(state, ctx, stops) {
  const stalled = new Set(state.stalledNow ?? []);
  for (const p of state.projects) {
    if (p.done || stalled.has(p.id)) continue;
    p.elapsed += 1;
    if (p.elapsed >= p.months) complete(state, ctx, p, stops);
  }
}

// 재개발단지: 그 블록의 기존 건물을 함께 걷어낸다(PRJ-03 · 무철거 배수가 깨진다)
function clearBlock(state, ctx, p) {
  const olds = ctx.blockMap.get(p.blockId).existing.filter((e) => !state.removedExisting.includes(e.bid));
  for (const e of olds) {
    if (!state.vacantExisting.includes(e.bid)) {
      state.sector[e.sector].fill = Math.max(0, state.sector[e.sector].fill - existingShare(ctx, e));
      state.sector[e.sector].m2 -= e.m2;
    }
    state.removedExisting.push(e.bid);
  }
  state.vacantExisting = state.vacantExisting.filter((x) => !olds.some((e) => e.bid === x));
  if (olds.length) state.demolitions += 1;
}

function complete(state, ctx, p, stops) {
  const coef = ctx.coef;
  p.done = true;
  if (p.kind === "demolish") {
    applyDemolish(state, ctx, p);
    stops.push({ kind: "complete", id: p.id, what: "demolish" });
    return;
  }
  const card = specCard(ctx, p);
  if (p.cardId === "redevLM") clearBlock(state, ctx, p);
  const g = cardGain(coef, card, p.lv, p.count);
  for (const [s, v] of Object.entries(g)) state.sector[s].fill += v;
  addM2(state, card, card.m2, p.count);
  const sup = supplyOf(coef, card, p.count, p.lv, state.pop0);
  const cur = state.supply[state.supply.length - 1];
  for (const k of Object.keys(sup)) cur[k] += sup[k];
  const bid = `g${p.id.slice(1)}`;
  state.buildings[bid] = { cardId: card.id, lv: p.lv, blockId: p.blockId, parcelId: p.parcelId, count: p.count, m2: p.m2, score: p.score, cost: p.total, builtMonth: state.month, vacant: false, kind: p.kind, form: p.form ?? null, ...(p.spec ? { spec: p.spec, value: p.spec.cost, scale: p.scale } : {}) };
  for (const x of p.parcelIds ?? [p.parcelId]) state.occ[x] = { st: "site", ref: bid };
  if (p.kind === "recruit") {
    const c = state.recruits.find((x) => x.id === p.cand);
    state.contracts.push({ id: c.id, cardId: c.cardId, no: c.no, building: bid, since: state.month, until: state.month + 12 * Math.max(1, c.offer.tax), yearly: c.offer.tax > 0 ? taxYearly(coef, p.m2) : 0, st: "live", renewals: 0 });
  }
  state.year.completedScore += p.score;
  recordBuilt(state, coef, card.id, p.count);
  clampFilled(state, ctx);
  stops.push({ kind: "complete", id: p.id, what: "build", building: bid });
}
