// 사업 — 확정한 공사가 매달 돈을 먹고, 모자라면 차질이 나고, 다 되면 도시에 더해진다.
// 규칙: FIN-05(월 지출 = 총액 ÷ 기간) · FIN-06(차질) · PRJ-07(진행·완공) · PRJ-09(철거 완공).
import { cardGain, addM2 } from "./fill.js";
import { recordBuilt } from "./cards.js";
import { supplyOf } from "./actions.js";
import { applyDemolish, clampFilled } from "./removal.js";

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
  if (p.kind === "build") {
    state.occ[p.parcelId] = { st: "stalled", ref: p.id };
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

function complete(state, ctx, p, stops) {
  const coef = ctx.coef;
  p.done = true;
  if (p.kind === "demolish") {
    applyDemolish(state, ctx, p);
    stops.push({ kind: "complete", id: p.id, what: "demolish" });
    return;
  }
  const card = ctx.cardMap.get(p.cardId);
  const g = cardGain(coef, card, p.lv, p.count);
  for (const [s, v] of Object.entries(g)) state.sector[s].fill += v;
  addM2(state, card, card.m2, p.count);
  const sup = supplyOf(coef, card, p.count);
  const cur = state.supply[state.supply.length - 1];
  for (const k of Object.keys(sup)) cur[k] += sup[k];
  const bid = `g${p.id.slice(1)}`;
  state.buildings[bid] = { cardId: card.id, lv: p.lv, blockId: p.blockId, parcelId: p.parcelId, count: p.count, m2: p.m2, score: p.score, cost: p.total, builtMonth: state.month, vacant: false };
  state.occ[p.parcelId] = { st: "site", ref: bid };
  state.year.completedScore += p.score;
  recordBuilt(state, coef, card.id, p.count);
  clampFilled(state, ctx);
  stops.push({ kind: "complete", id: p.id, what: "build", building: bid });
}
