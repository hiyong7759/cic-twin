// 재정 — 돈이 무엇을 몇 개 동시에 벌일 수 있는지를 제약한다. 수입·유지비·이자·예약·차질.
// 규칙: FIN-01~05 · FIN-07(채무비율) · FIN-08(경상 수지).
import { occRatio } from "./pop.js";
import { modsOf } from "./mods.js";
import { taxCutMonthly } from "./recruit.js";

const PRIVATE = ["housing", "shop", "industry", "tech", "culture"];

// FIN-01 월 수입 = (인구 + 민간 연면적) × 경기·집적 보정 − 감면 월액
export function monthlyIncome(state, coef) {
  let sum = state.pop.night * coef.get("money.perPop");
  const M = modsOf(state, coef);
  for (const s of PRIVATE) sum += state.sector[s].m2 * occRatio(state, coef, s) * coef.get("money.perM2") * (s === "culture" ? M.cultureIncome : 1);
  return sum * M.income - taxCutMonthly(state);
}

// FIN-02 월 유지비 = 이 판에서 지은 것의 원가 × upkeepRate (빈 건물이면 ×vacantUpkeepMult) × 제도 보정 + 제도 월 운영비
export function monthlyUpkeep(state, coef) {
  let sum = 0;
  for (const b of Object.values(state.buildings)) sum += b.cost * coef.get("money.upkeepRate") * (b.vacant ? coef.get("money.vacantUpkeepMult") : 1);
  sum *= modsOf(state, coef).upkeep;
  for (const p of Object.values(state.policies)) sum += p.monthly;
  return sum;
}

// FIN-03 월 이자(금리 소식은 EVT-04 의 일정 기간 가산)
export function monthlyInterest(state, coef) {
  const add = state.events.rate && state.month <= state.events.rate.until ? state.events.rate.delta : 0;
  return (state.debt * (coef.get("money.interestYear") + add)) / 12;
}

// FIN-07 채무비율 = 부채 ÷ 최근 12개월 수입 합(12개월이 안 찼으면 평균 × 12)
export function income12Sum(state, coef) {
  const a = state.income12;
  if (a.length === 0) return monthlyIncome(state, coef) * 12;
  return (a.reduce((x, y) => x + y, 0) / a.length) * 12;
}
export function debtRatio(state, coef) {
  const inc = income12Sum(state, coef);
  return inc > 0 ? state.debt / inc : state.debt > 0 ? Number.MAX_SAFE_INTEGER : 0;
}

// FIN-04 예약된 돈 = Σ 진행 중 사업(남은 총액) × reserveRatio, 쓸 수 있는 돈 = 금고 − 예약된 돈
export function reserved(state, coef) {
  let r = 0;
  for (const p of state.projects) if (!p.done) r += (p.total - p.paid) * coef.get("money.reserveRatio");
  return r;
}
export const available = (state, coef) => state.cash - reserved(state, coef);

// FIN-03 차입·상환 — 확정 없이 즉시. 한도 = 최근 12개월 수입 합 × debtLimit
export function borrowLimit(state, coef) {
  return income12Sum(state, coef) * coef.get("money.debtLimit") - state.debt;
}
