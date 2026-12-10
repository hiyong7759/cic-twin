// 한 달 — 모듈을 정해진 순서로 부르는 유일한 곳. 순서는 바꾸지 않는다.
// 규칙: RUN-09 (flows.md 「매달」 13단계) · RUN-02 · ENG-08.
import { ctxOf } from "./ctx.js";
import { popStep, overStep } from "./pop.js";
import { monthlyIncome, monthlyUpkeep, monthlyInterest, debtRatio } from "./money.js";
import { validate } from "./validate.js";
import { spendStep, progressStep } from "./project.js";
import { monthPenalty } from "./score.js";
import { eventStep } from "./events.js";
import { judgeStep } from "./judge.js";

// state 를 직접 고친다(advance 가 복제본을 넘긴다). 돌려주는 것 = 이번 달 멈춤 사유.
export function tickMonth(state) {
  const ctx = ctxOf(state);
  const coef = ctx.coef;
  const stops = [];
  state.month += 1; // 1 달 +1 (RUN-02)
  state.supply.push({ housing: 0, shop: 0, industry: 0 });
  state.events.mods = {};

  // 2 이번 달 사건(1-4 에서 채운다) · 3 사업 지출 · 4 사업 진행·완공 · 5 협상(2차)
  eventStep(state, ctx, stops);
  spendStep(state, ctx, stops);
  progressStep(state, ctx, stops);

  // 6 인구 → 공실·소진, 7 충족률 다시 셈(판정 값은 완공·철거 때만 바뀌고 체감은 쓸 때 계산)
  popStep(state, coef);
  overStep(state);

  // 8 수입 − 유지비 − 이자 → 금고
  const income = monthlyIncome(state, coef);
  const upkeep = monthlyUpkeep(state, coef);
  const interest = monthlyInterest(state, coef);
  state.cash += income - upkeep - interest;
  state.income12.push(income);
  if (state.income12.length > 12) state.income12.shift();
  Object.assign(state.money, { income, upkeep, interest, net: income - upkeep - interest });

  // 9 집적 · 10 주력산업 — 이 판에서는 꺼져 있다
  // 11 패배 판정 · 12 집계 — 뒤 단계에서 채운다
  judgeStep(state, ctx, stops); // 11 패배 판정
  // 12 연간 집계 · 기록 한 줄
  state.year.penalty += monthPenalty(state, coef); // SCR-03 매달 감점
  if (["housing", "shop", "industry"].some((s) => state.over[s] > coef.get("yearMult").supplyCtrlMax)) state.year.overMonths += 1; // SCR-04 공급 조절
  state.debtRatio = debtRatio(state, coef);
  state.history.push({ m: state.month, cash: state.cash, night: state.pop.night, debtRatio: state.debtRatio, fills: Object.fromEntries(state.sectorsOn.map((s) => [s, state.sector[s].fill])) });
  validate(state); // 12 불변식 검사
  return stops;
}
