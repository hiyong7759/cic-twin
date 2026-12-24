// 주력산업 — 한 부문을 과잉 너머까지 밀고 나머지를 떠받치면 도시의 엔진이 바뀐다.
// 규칙: MAI-01(세 관문) · MAI-03(선포 효과) · FIN-08(경상 수지).
import { onOrder } from "./mods.js";

// MAI-03 ⑤ 부문별 전용 전설 카드
export const MAIN_CARD = { housing: "redevLM", edu: "campusLM", care: "hospBranch", green: "cityParkLM", traffic: "stationLM", shop: "bigShopLM", industry: "bigCorp", tech: "nationalLab", culture: "sportsLM" };

// 지금 관문이 어디까지 열렸나 — 보고서·값 카드도 이것을 읽는다
export function mainGate(state, coef) {
  const on = onOrder(state);
  const top = on.reduce((a, b) => (state.sector[b].fill > state.sector[a].fill ? b : a));
  const need = coef.get(`main.fill.${top}`), floor = coef.get("judge.floor");
  const low = on.filter((s) => s !== top && state.sector[s].fill < floor);
  const net = state.money.income - state.money.upkeep - state.money.interest;
  return { sector: top, fill: state.sector[top].fill, need, focus: state.sector[top].fill >= need, low, net, base: low.length === 0 && net >= 0, sustain: coef.get("main.sustain") };
}

// 한 달 순서 10
export function mainStep(state, ctx, stops) {
  if (!state.features.main || state.main.declared) return;
  const coef = ctx.coef;
  const g = mainGate(state, coef);
  state.main.hold = g.focus && g.base ? (state.main.sector === g.sector ? state.main.hold + 1 : 1) : 0;
  state.main.sector = g.sector;
  if (state.main.hold < g.sustain) return;
  state.main.declared = true;
  state.main.month = state.month;
  state.main.ext = coef.get("main.extDemand"); // 체감 분모(SEC-04)
  state.main.offer = MAIN_CARD[g.sector];
  stops.push({ kind: "main", sector: g.sector, card: state.main.offer });
}
