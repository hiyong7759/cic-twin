// 보고서 — 모든 모듈의 지금 값을 한 자료로 모아 화면에 넘긴다. 새 규칙은 여기서 만들지 않는다.
// 규칙: RPT-02(자료) · RPT-04(요약) · RPT-05(경고) · RPT-06(권고) · SCR-07(예상 배수) · FIN-08.
import { ctxOf } from "./ctx.js";
import { felt, bucket } from "./fill.js";
import { available, reserved, monthlyIncome, monthlyUpkeep, monthlyInterest, debtRatio } from "./money.js";
import { occRatio, homesOf } from "./pop.js";
import { yearMults, yearChecks, termMults, yearBase } from "./settle.js";
import { pledgeRate } from "./judge.js";
import { clusters, aggNeed, aggFill } from "./agg.js";
import { mainGate } from "./main.js";
import { modsOf, onOrder } from "./mods.js";

const prod = (o) => Object.values(o).reduce((a, b) => a * b, 1);

export function report(state) {
  const ctx = ctxOf(state), coef = ctx.coef, H = state.history, on = onOrder(state);
  const floor = coef.get("judge.floor");
  const supply = on.map((s) => {
    const f = felt(state, s), vac = ["housing", "shop", "industry"].includes(s) ? 1 - occRatio(state, coef, s) : null;
    return { s, judge: state.sector[s].fill, felt: f, band: bucket(coef, f), vacancy: vac, over: state.over[s] ?? null, trend: H.slice(-6).map((h) => h.fills[s]), low: state.sector[s].fill < floor };
  });
  const live = state.projects.filter((p) => !p.done);
  const spend = live.reduce((a, p) => a + p.total / p.months, 0);
  const income = monthlyIncome(state, coef), upkeep = monthlyUpkeep(state, coef), interest = monthlyInterest(state, coef);
  const money = { cash: state.cash, income, upkeep, interest, spend, ordinary: income - upkeep - interest, net: income - upkeep - interest - spend, reserved: reserved(state, coef), available: available(state, coef), debt: state.debt, debtRatio: debtRatio(state, coef) };
  const cl = state.features.agg ? clusters(state, ctx) : {};
  const agg = Object.entries(cl).filter(([t]) => t === "food" || state.sectorsOn.includes(t)).map(([t, c]) => ({ tag: t, size: c.size, need: aggNeed(state, coef, t), fill: aggFill(state, coef, t), done: !!state.aggs[t], blocks: c.blocks }));
  const main = state.features.main ? { ...mainGate(state, coef), hold: state.main.hold, declared: state.main.declared } : null;
  const year = yearMults(state, coef), term = termMults(state, coef);
  const w = coef.get("score.yearWeight")[state.year.n - 1];
  const soFar = state.yearScores.reduce((a, y) => a + y.score, 0);
  const now = Math.max(0, yearBase(state, coef)) * prod(year) * w;
  const invest = {};
  let tot = 0;
  for (const p of state.pledge ?? []) if (p.seg === state.planHistory.length - 1) { tot += p.c; for (const [s, x] of Object.entries(p.w)) invest[s] = (invest[s] ?? 0) + p.c * x; }
  const share = on.map((s) => ({ s, plan: state.plan?.[s] ?? 0, spent: tot ? (100 * (invest[s] ?? 0)) / tot : 0 }));

  // 경고(RPT-05) — 무거운 것부터
  const warnings = [];
  const W = (k, v = {}) => warnings.push({ k, ...v });
  if (state.fail.debt) W("crisis", { n: state.fail.debt, of: coef.get("crisis.months") });
  if (state.fail.pop) W("extinct", { n: state.fail.pop, of: coef.get("crisis.months") });
  if (state.fail.f) W("fgrade", { n: state.fail.f, of: coef.get("judge.fMonths") });
  if (state.fail.floor) W("floor", { n: state.fail.floor });
  if (spend > state.cash) W("stall", { need: spend });
  for (const k of state.contracts) if (k.st === "live" && k.until - state.month <= 8) W("expire", { id: k.id, left: k.until - state.month });
  for (const x of supply) if ((state.over[x.s] ?? 0) > 2) W("over", { s: x.s, v: state.over[x.s] });
  // 살 집이 없어 돌아가는 사람(POP-11). 짓는 중인 집이 있으면 이미 손쓴 것이라 말하지 않는다
  if ((state.pop.turned ?? 0) >= coef.get("pop.turnedWarn") && !live.some((p) => (ctx.cardMap.get(p.cardId)?.w?.housing ?? 0) > 0)) W("noHome", { n: state.pop.turned });
  if (H.length >= 4 && [1, 2, 3].every((i) => H[H.length - i].cash < H[H.length - i - 1].cash)) W("cashDown", { net: money.net });
  if (H.length >= 4 && [1, 2, 3].every((i) => H[H.length - i].Q < H[H.length - i - 1].Q - 1e-6)) W("livability");
  // 권고(RPT-06)
  const advice = [];
  const low = supply.filter((x) => x.low).sort((a, b) => a.judge - b.judge);
  for (const x of low) advice.push({ k: "low", s: x.s, v: x.judge, to: floor });
  for (const nt of state.events.notices) advice.push({ k: "notice", id: nt.id, s: nt.cond.s, left: nt.deadline - state.month });
  for (const a of agg) if (!a.done && a.need - a.size === 1) advice.push({ k: "aggNear", tag: a.tag, blocks: a.blocks });
  if (main && !main.declared && main.fill >= main.need * 0.85) advice.push({ k: "mainNear", s: main.sector, low: main.low });
  if (tot > 0) for (const x of share.filter((y) => y.plan - y.spent > 8).sort((a, b) => b.plan - b.spent - (a.plan - a.spent)).slice(0, 2)) advice.push({ k: "behind", ...x });
  for (const x of supply) if (!x.low && x.judge < floor + 0.05) advice.push({ k: "edge", s: x.s, v: x.judge });
  return {
    head: { month: state.month, length: state.length, left: state.length - state.month }, supply, money, share, agg, main,
    pop: { ...state.pop, homes: homesOf(state, coef), delta: H.length > 1 ? H[H.length - 1].night - H[H.length - 2].night : state.pop.night - state.pop0.night },
    projects: live.map((p) => ({ id: p.id, cardId: p.cardId, kind: p.kind, blockId: p.blockId, done: p.elapsed, months: p.months, total: p.total, monthly: p.total / p.months, stall: p.stall > 0 })),
    expected: { year, checks: yearChecks(state, coef), term, yearMult: prod(year), termMult: prod(term), pledge: state.plan ? pledgeRate(state) : null, soFar, now, ifEndNow: (soFar + now) * prod(term) },
    mods: modsOf(state, coef), warnings, advice,
  };
}
