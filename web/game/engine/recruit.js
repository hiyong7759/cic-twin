// 유치 — 기업·기관과 조건을 맞춰 데려오고, 계약이 끝나면 떠날 수 있다.
// 규칙: REC-01(후보) · REC-02·03(협상·성사 가능성) · REC-04(비용) · REC-05(입주) · REC-06(계약 만료) · GEN-06(굴림은 미리).
import { rng } from "./rng.js";
import { modsOf } from "./mods.js";
import { jobsTotal, livability } from "./pop.js";
import { withdrawBuilding } from "./removal.js";

const clampN = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// REC-01 그 해의 후보들. 카드 전부에 대해 펴 두고 덱에 있는 것만 보인다(덱을 골라도 표는 안 바뀐다)
export function buildCandidates(seed, coef, cards, year) {
  const out = [];
  const d = coef.get("recruit.demands"), one = coef.get("recruit.candidates")[0];
  const dens = coef.get("pop.jobsPerArea");
  for (const c of cards) {
    if (c.kind !== "recruit") continue;
    const n = rng(seed, "recruit", "n", year, c.id) < one ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const u = (what) => rng(seed, "recruit", what, year, c.id, k);
      let jobs = 0;
      for (const [s, w] of Object.entries(c.w)) if (w > 0) jobs += (c.m2 * w * dens[s]) / 1000;
      out.push({
        id: `r${year}-${c.id}-${k}`, cardId: c.id, no: 1 + Math.floor(u("no") * 99), jobs: Math.round(jobs),
        tax: d.taxYears[0] + Math.floor(u("tax") * (d.taxYears[1] - d.taxYears[0] + 1)),
        land: u("land") < d.landRequired, road: u("road") < d.roadNeeded, labor: Math.round(jobs * d.laborShare),
        month: (year - 1) * 12 + 1 + Math.floor(u("m") * 6),
      });
    }
  }
  return out;
}

// 가용 인력(REC-02) = 남는 일손 + 빈집에 들어올 수 있는 일손. 주거를 먼저 지어 두면 협상이 쉬워진다
export function freeLabor(state, coef) {
  const cap = state.sector.housing.m2 / coef.get("pop.m2PerResident"), rate = coef.get("pop.laborRate");
  return Math.round(Math.max(0, state.pop.night * rate - jobsTotal(state, coef)) + Math.max(0, cap - state.pop.night) * rate);
}

// REC-03 성사 가능성. 항목마다 돌려줘서 화면이 식을 그대로 보인다
export function chance(state, ctx, cand, offer) {
  const coef = ctx.coef;
  const card = ctx.cardMap.get(cand.cardId);
  const parts = { base: coef.get("recruit.base")[card.rarity] };
  parts.tax = (offer.tax / cand.tax) * 0.25 - 0.05 * Math.max(0, cand.tax - offer.tax);
  parts.land = offer.land ? 0.1 : cand.land ? -0.3 : 0;
  parts.road = offer.road ? 0.05 : cand.road ? -0.15 : 0;
  parts.labor = Math.min(0, (freeLabor(state, coef) - cand.labor) / cand.labor) * 0.3;
  parts.traffic = state.sector.traffic.fill >= 1 ? 0.05 : 0;
  parts.env = modsOf(state, coef).recruit; // 외부 · 교통 결절 · 기업 감면
  const p = clampN(Object.values(parts).reduce((a, b) => a + b, 0), 0.05, 0.95);
  return { p, parts };
}

// REC-04 감면 연액
export const taxYearly = (coef, m2) => m2 * coef.get("recruit.taxPerM2Year");

// 한 달 순서 5 — 새 후보 · 협상 결과 · 계약 만료
export function recruitStep(state, ctx, stops) {
  if (!state.features.recruit) return;
  const row = state.events.table[state.month - 1];
  for (const c of row?.recruits ?? []) if (state.deck.includes(c.cardId)) { state.recruits.push({ ...c, st: "open" }); stops.push({ kind: "candidate", id: c.id, soft: true }); }
  for (const c of state.recruits) {
    if (c.st === "open" && state.month > c.month + 11) c.st = "gone";
    if (c.st !== "talk") continue;
    c.st = rng(state.seed, "roll", c.id) < c.p ? "won" : "lost";
    stops.push({ kind: "recruit", id: c.id, ok: c.st === "won", p: c.p });
  }
  for (const k of state.contracts) {
    if (k.st === "due") settleContract(state, ctx, k, stops); // 답이 없으면 놓아준 것으로 본다
    else if (k.st === "live" && state.month >= k.until) {
      k.st = "due";
      stops.push({ kind: "expire", id: k.id, building: k.building });
    }
  }
}

// 놓아줌(REC-06): 정주여건이 나쁠수록 떠난다. 굴림은 미리 정해져 있다
function settleContract(state, ctx, k, stops) {
  const q = Math.min(1, livability(state));
  const leave = rng(state.seed, "roll", k.id, "leave", k.renewals) < ctx.coef.get("recruit.leaveBase") * (1 - q);
  k.st = "over";
  if (leave) withdrawBuilding(state, ctx, k.building);
  stops?.push({ kind: "contractOver", id: k.id, building: k.building, left: leave });
  return leave;
}
export const release = settleContract;

// 이번 달 감면으로 덜 걷히는 돈
export const taxCutMonthly = (state) => (state.contracts ?? []).reduce((a, k) => a + (k.st === "live" || k.st === "due" ? k.yearly / 12 : 0), 0);
