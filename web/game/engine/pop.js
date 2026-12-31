// 인구·공실 — 지은 것의 결과로 사람이 오고 가게가 찬다. 사람을 한 명씩 돌리지 않고 도시 단위로 계산한다.
// 규칙: POP-02(일자리) · POP-03(정주여건) · POP-04(유입·이탈) · POP-05(주간) · POP-07(공실) · POP-08(공급과잉) · POP-10(따라잡기).
import { felt, cardGain } from "./fill.js";
import { modsOf } from "./mods.js";
import { ctxOf } from "./ctx.js";
import { specCard } from "./spec.js";

const PRIVATE_FULL = ["housing", "shop", "industry"]; // 차 있는 비율이 따로 있는 부문(POP-07)

// 새로 지은 집 한 건에 살 수 있는 사람(POP-11). 충족률이 오른 만큼 살 자리도 늘어야 「집을 채웠는데 아무도 안 온다」가 없다
export function residentsOf(coef, pop0, card, lv, count) {
  if (!(card.w.housing > 0)) return 0;
  return cardGain(coef, card, lv, count).housing * pop0.night * coef.get("pop.homeShare");
}
// 도시가 재울 수 있는 사람 = 기존 집(연면적) + 이 판에서 지은 집
export function homesOf(state, coef) {
  let cap = state.sector.housing.m2 / coef.get("pop.m2PerResident");
  const ctx = ctxOf(state);
  for (const b of Object.values(state.buildings)) if (!b.vacant && !b.conv) cap += residentsOf(coef, state.pop0, specCard(ctx, b), b.lv, b.count);
  return cap;
}

// 차 있는 비율(POP-07). 나머지 부문은 늘 1.
export function occRatio(state, coef, s) {
  const e = state.sector[s];
  if (s === "housing") {
    const cap = homesOf(state, coef);
    return cap > 0 ? Math.min(1, state.pop.night / cap) : 1;
  }
  if (s === "shop") {
    const stores = e.m2 / coef.get("shop.m2PerStore");
    return stores > 0 ? Math.min(1, e.filled / stores) : 1;
  }
  if (s === "industry") return e.m2 > 0 ? Math.min(1, e.filled / e.m2) : 1;
  return 1;
}

// POP-02 일자리 = Σ 부문 연면적 × 밀도 ÷ 1000 × (주거·상권·산업이면 차 있는 비율)
export function jobsTotal(state, coef) {
  const dens = coef.get("pop.jobsPerArea");
  let sum = 0;
  for (const s of Object.keys(state.sector)) {
    sum += ((state.sector[s].m2 * dens[s]) / 1000) * (PRIVATE_FULL.includes(s) ? occRatio(state, coef, s) : 1);
  }
  return sum;
}

// POP-03 정주여건 Q = 평균(min(체감,1)) + 집적 보정(AGG-03). 선포한 부문도 원래 체감으로 본다
export function livability(state, bonus = 0) {
  const ss = ["housing", "edu", "care"];
  return ss.reduce((a, s) => a + Math.min(felt(state, s, true), 1), 0) / ss.length + bonus;
}

// 시대 보정(POP-04 · EVT-03 인구 축)
function eraMult(state, coef) {
  const e = coef.get("pop.era");
  const t = state.conditions.era.popTrend;
  return t > 0 ? e.boom : t < 0 ? e.cliff : e.normal;
}

// 한 달 인구를 굴린다(POP-04 → POP-07 → POP-05). state 를 직접 고친다(호출하는 쪽이 복제본을 넘긴다).
export function popStep(state, coef) {
  const M = modsOf(state, coef);
  const cap = homesOf(state, coef);
  const jobs = jobsTotal(state, coef);
  const working = Math.min(state.pop.night * coef.get("pop.laborRate"), jobs);
  const slack = jobs - working; // 일자리 여유
  const Q = Math.max(0, livability(state, M.q));
  const labor = state.events.mods.labor && slack > 0 ? coef.get("news.labor") : 1;
  const wish =
    (slack * coef.get("pop.inflowRate") * Q + state.pop0.night * coef.get("pop.settleRate") * M.settle * Q) *
    eraMult(state, coef) * M.inflow * labor * (state.pop.inflowMult ?? 1) *
    (state.pop.night < state.pop0.night ? coef.get("assist.catchUp") : 1); // POP-10 따라잡기
  const come = Math.min(coef.get("absorb.housingPeople") * M.absorb.housing, wish);
  const inflow = Math.max(0, Math.min(cap - state.pop.night, come));
  state.pop.turned = Math.max(0, come - inflow); // 살 집이 없어 못 온 사람(POP-11). 인구가 왜 안 느는지 화면이 말해 준다
  const outflow = state.pop.night * coef.get("pop.outflowRate") * (Q < coef.get("judge.floor") ? coef.get("pop.outflowLowQ") : 1) * M.outflow;
  const lim = state.pop.night * M.clamp;
  const delta = Math.max(-lim, Math.min(lim, inflow - outflow));
  state.pop.night += delta;

  // POP-07 가게가 차고 공실이 생긴다
  const shop = state.sector.shop;
  const stores = shop.m2 / coef.get("shop.m2PerStore");
  const need = (state.pop.night + state.pop.day * coef.get("shop.dayWeight")) / coef.get("shop.backPerStore") * M.shopNeed;
  const absorbShop = coef.get("absorb.shopStores") * M.absorb.shop;
  const dShop = need > shop.filled ? Math.min(absorbShop, need - shop.filled, stores - shop.filled) : -Math.min(absorbShop, shop.filled - need);
  shop.filled = Math.max(0, Math.min(stores, shop.filled + dShop));
  const ind = state.sector.industry;
  const dInd = Math.min(coef.get("absorb.industryM2") * M.absorb.industry, Math.max(0, ind.m2 - ind.filled));
  ind.filled += dInd;

  // POP-05 주간 = 야간 × dayBase + 일하는 거주민 + 못 채운 일자리 × commuteRate + 방문(이 판에서 늘어난 문화관광 연면적 ÷ 한 사람 몫)
  const jobs2 = jobsTotal(state, coef);
  const work2 = Math.min(state.pop.night * coef.get("pop.laborRate"), jobs2);
  state.pop.visit = (state.sector.culture.m2 / coef.get("display.m2PerUnit").culture) * M.visit;
  state.pop.day = (state.pop.night * coef.get("pop.dayBase") + work2 + (jobs2 - work2) * coef.get("pop.commuteRate")) * M.day + state.pop.visit;
  state.pop.jobs = jobs2;
  state.pop.Q = Q;
  // 소진속도(실제 한 달에 찬 양): 주거는 호, 상권은 점포, 산업은 연면적(POP-08)
  const perHo = coef.get("display.m2PerUnit").housing / coef.get("pop.m2PerResident");
  state.pop.rate = { housing: Math.max(0, delta) / perHo, shop: Math.max(0, dShop), industry: dInd };
}

// POP-08 공급과잉 = 최근 3개월 평균 「완공으로 늘어난 양」 ÷ 소진속도. 소진이 0 인데 공급이 있으면 무한대 대신 가장 큰 정수.
export function overStep(state) {
  const last = state.supply.slice(-3);
  const n = last.length || 1;
  for (const s of Object.keys(state.over)) {
    const avg = last.reduce((a, m) => a + (m[s] ?? 0), 0) / n;
    const rate = state.pop.rate?.[s] ?? 0;
    state.over[s] = avg <= 0 ? 0 : rate <= 0 ? Number.MAX_SAFE_INTEGER : avg / rate;
  }
}
