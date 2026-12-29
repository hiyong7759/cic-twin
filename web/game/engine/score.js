// 점수 — 카드 하나가 낼 점수를 확정할 때 한 번 계산해 고정한다(미리보기 = 결과).
// 규칙: SCR-01(카드 점수) · SCR-02(입지·도시단계) · SCR-03(재고·감점) · PLN-04(점수 배율).
import { ctxOf } from "./ctx.js";
import { bandMult } from "./fill.js";
import { mainSector } from "./cards.js";
import { modsOf } from "./mods.js";
import { buildingSector } from "./spec.js";

// SCR-02 궁합 m(두 부문 순서 무관). 표에 없으면 1.
function pairMult(coef, a, b) {
  const t = coef.get("score.synergy").find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  return t ? t.m : 1;
}

// 그 블록이 원래 어떤 동네인가 = 남아 있는 기존 건물 연면적이 가장 큰 부문. 없으면 null
export function townOf(state, ctx, blockId) {
  const b = ctx.blockMap.get(blockId); if (!b?.existing.length) return null;
  const gone = state.removedExisting.length ? new Set(state.removedExisting) : null, sum = {};
  if (!gone && b.town !== undefined) return b.town; // 헐린 것이 없을 때 값은 판 내내 같다
  for (const e of b.existing) if (!gone?.has(e.bid) && e.sector) sum[e.sector] = (sum[e.sector] ?? 0) + e.m2;
  let best = null; for (const s of Object.keys(sum).sort()) if (best === null || sum[s] > sum[best]) best = s;
  if (!gone) Object.defineProperty(b, "town", { value: best, configurable: true });
  return best;
}

// SCR-02 입지 = Π 같은 블록·이웃 블록 완공 건물과의 궁합, 범위로 자름
export function locationMult(state, ctx, card, blockId) {
  const [lo, hi] = ctx.coef.get("score.synergyRange");
  const blocks = new Set([blockId, ...(ctx.blockMap.get(blockId)?.nbr ?? [])]);
  const me = mainSector(card);
  let m = 1;
  for (const b of Object.values(state.buildings)) {
    if (!blocks.has(b.blockId)) continue;
    m *= pairMult(ctx.coef, me, buildingSector(ctx, b));
  }
  const town = townOf(state, ctx, blockId); // 기존 동네 성격도 이웃 하나로 센다 — 첫 건물부터 자리를 고르게
  if (town) m *= pairMult(ctx.coef, me, town);
  return Math.max(lo, Math.min(hi, m));
}

// 입지가 왜 그 값인지 — 둘레의 내 건물과 궁합. 화면이 「학교 옆 공원 ×1.4」를 보여 주고 선을 긋는 자료
export function locationWhy(state, ctx, card, blockId) {
  const blocks = new Set([blockId, ...(ctx.blockMap.get(blockId)?.nbr ?? [])]);
  const me = mainSector(card), out = [];
  for (const [id, b] of Object.entries(state.buildings)) {
    if (!blocks.has(b.blockId)) continue;
    const s = buildingSector(ctx, b), m = pairMult(ctx.coef, me, s);
    if (m !== 1) out.push({ id, sector: s, m });
  }
  const town = townOf(state, ctx, blockId), m = town ? pairMult(ctx.coef, me, town) : 1;
  if (m !== 1) out.push({ id: null, sector: town, m, town: true });
  return out;
}

// SCR-02 도시단계 = 적정 인구가 없으면 1, 아니면 max(floor, min(1, 현재 ÷ 적정))
export function stageMult(state, ctx, card) {
  if (!card.scalePop) return 1;
  return Math.max(ctx.coef.get("score.stageFloor"), Math.min(1, state.pop.night / card.scalePop));
}

// PLN-04 점수 배율 = (배분점 ÷ 10) ^ planExp
export const planBoost = (state, coef, s) => Math.pow(state.plan[s] / 10, coef.get("score.planExp"));

// PRJ-04 제도 배율(그 부문 점수에 곱한다). 겹치면 곱한다.
export function policyMult(state, s) {
  let m = 1;
  for (const p of Object.values(state.policies)) if (p.effect.type === "scoreMult" && p.effect.sectors.includes(s)) m *= p.effect.v;
  return m;
}

// SCR-01 카드 점수. base = 기본값(단지는 면적으로 정해져 따로 받는다). 음수 기여(w<0)는 점수에서 빼지 않는다.
export function cardScore(state, ctx, card, lv, count, blockId, base0 = null) {
  const coef = ctx.coef;
  const base = (base0 ?? card.cost * coef.get(`score.tierRatio`)[card.tier]) * count * lv;
  const loc = locationMult(state, ctx, card, blockId);
  const stage = stageMult(state, ctx, card);
  const envs = modsOf(state, coef).score; // 여건·돌발·집적·주력산업이 그 부문 점수에 거는 배율
  const bySector = {};
  let total = 0, wsum = 0;
  const parts = { base, plan: 0, band: 0, synergy: loc, stage, policy: 0, env: 0 };
  for (const [s, w] of Object.entries(card.w)) {
    if (w <= 0 || state.plan[s] === undefined) continue;
    const pb = planBoost(state, coef, s), bk = bandMult(state, coef, s), pol = policyMult(state, s), eraM = envs[s] ?? 1;
    bySector[s] = w * base * pb * bk * pol * eraM * loc * stage;
    total += bySector[s];
    wsum += w;
    parts.plan += w * pb; parts.band += w * bk; parts.policy += w * pol; parts.env += w * eraM;
  }
  if (wsum > 0) for (const k of ["plan", "band", "policy", "env"]) parts[k] /= wsum;
  return { total, parts, bySector };
}

// SCR-03 도시 재고 점수 = 지금 서 있는 내가 지은 건물들의 점수 합
export const stockScore = (state) => Object.values(state.buildings).reduce((a, b) => a + b.score, 0);

// SCR-03 매달 감점(공사 중단 현장 · 빈 건물 연면적). 그 해 집계에 쌓는다.
export function monthPenalty(state, coef) {
  let p = state.abandoned.length * coef.get("score.abandonPenalty");
  for (const b of Object.values(state.buildings)) if (b.vacant) p += b.m2 * coef.get("score.vacantPenalty");
  for (const id of state.vacantExisting ?? []) p += state.vacantM2[id] * coef.get("score.vacantPenalty"); // 기업이 떠난 기존 건물
  return p;
}
