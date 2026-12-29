// 보정 모음 — 여건·돌발·집적·주력산업·제도가 거는 배율을 한 곳에서 합친다. 인구·재정·점수·비용은 여기만 읽는다(같은 배율을 두 번 걸지 않게).
// 규칙: EVT-03(시대·외부) · EVT-06(인근 개발·국비 삭감) · AGG-03·04 · MAI-03 · PRJ-04(제도).
import { SECTOR_ORDER } from "./init.js";

const at = (t, v) => t[v > 0 ? 0 : v < 0 ? 2 : 1]; // [순풍, 평범, 역풍]

export function modsOf(state, coef) {
  const m = {
    income: 1, cultureIncome: 1, cost: 1, fund: 1, inflow: 1, outflow: 1, q: 0, day: 1, visit: 1, shopNeed: 1, recruit: 0,
    lmCost: 1, lmMonths: 0, clamp: coef.get("pop.clamp"), upkeep: 1,
    absorb: { housing: 1, shop: 1, industry: 1 }, score: {}, tagCost: {},
  };
  const mulScore = (s, v) => { m.score[s] = (m.score[s] ?? 1) * v; };
  // 시대
  const e = state.conditions.era;
  const E = coef.get("era");
  m.income *= at(E.income, e.econ);
  m.cost *= at(E.cost, e.econ);
  m.fund *= at(E.fund, e.fund);
  if (e.industry > 0 && e.sector) {
    mulScore(e.sector, E.score);
    if (e.sector in m.absorb) m.absorb[e.sector] *= E.absorb;
  }
  // 외부
  const o = state.conditions.outside ? coef.get("outside")[state.conditions.outside] : null;
  if (o) {
    m.recruit += o.recruit ?? 0;
    m.absorb.industry *= o.absorbInd ?? 1;
    m.shopNeed *= o.shopNeed ?? 1;
    m.lmCost *= o.lmCost ?? 1;
    m.lmMonths += o.lmMonths ?? 0;
    m.inflow *= o.inflow ?? 1;
    if (o.traffic) mulScore("traffic", o.traffic);
  }
  // 돌발의 뒤끝
  const cut = state.events.fundCut;
  if (cut && state.month <= cut.until) m.fund *= coef.get("shock.fundCut").subsidyMult;
  const rv = state.events.rival;
  if (rv && state.month <= rv.until) {
    const r = coef.get("shock.rival");
    mulScore(rv.sector, r.scoreMult);
    if (rv.sector in m.absorb) m.absorb[rv.sector] *= r.absorbMult;
  }
  // 집적
  const tags = Object.keys(state.aggs ?? {});
  if (tags.length) {
    const fx = coef.get("agg.fx");
    m.income *= Math.pow(coef.get("agg.incomeMult"), tags.length);
    for (const t of tags) {
      const f = fx[t];
      m.tagCost[t] = coef.get("agg.costMult");
      m.income *= f.income ?? 1;
      m.inflow *= f.inflow ?? 1;
      m.outflow *= f.outflow ?? 1;
      m.q += f.q ?? 0;
      m.day *= f.day ?? 1;
      m.visit *= f.visit ?? 1;
      m.cultureIncome *= f.culture ?? 1;
      m.recruit += f.recruit ?? 0;
      m.absorb.shop *= f.absorbShop ?? 1;
      if (f.score) mulScore(t, f.score);
    }
  }
  // 주력산업
  if (state.main?.declared) {
    const s = state.main.sector;
    mulScore(s, coef.get("main.scoreBonus"));
    m.inflow *= coef.get("main.inflowBoost");
    m.clamp = coef.get("main.popClamp");
    if (s in m.absorb) m.absorb[s] *= coef.get("main.extDemand");
  }
  // 제도
  for (const p of Object.values(state.policies)) {
    const f = p.effect;
    if (f.type === "settleMult") m.settle = (m.settle ?? 1) * f.v;
    else if (f.type === "absorbMult") m.absorb[f.sector] *= f.v;
    else if (f.type === "recruitProb") m.recruit += f.v;
    else if (f.type === "upkeepMult") m.upkeep *= f.v;
  }
  m.settle ??= 1;
  return m;
}

// 켜진 부문을 부문 차례로
export const onOrder = (state) => SECTOR_ORDER.filter((s) => state.sectorsOn.includes(s));
