// 점수 — 카드 하나가 낼 점수를 확정할 때 한 번 계산해 고정한다(미리보기 = 결과).
// 규칙: SCR-01(카드 점수) · SCR-02(입지·도시단계) · SCR-03(재고·감점) · PLN-04(점수 배율).
import { ctxOf } from "./ctx.js";
import { bucket, felt } from "./fill.js";
import { mainSector } from "./cards.js";

// SCR-02 궁합 m(두 부문 순서 무관). 표에 없으면 1.
function pairMult(coef, a, b) {
  const t = coef.get("score.synergy").find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  return t ? t.m : 1;
}

// SCR-02 입지 = Π 같은 블록·이웃 블록 완공 건물과의 궁합, 범위로 자름
export function locationMult(state, ctx, card, blockId) {
  const [lo, hi] = ctx.coef.get("score.synergyRange");
  const blocks = new Set([blockId, ...(ctx.blockMap.get(blockId)?.nbr ?? [])]);
  const me = mainSector(card);
  let m = 1;
  for (const b of Object.values(state.buildings)) {
    if (!blocks.has(b.blockId)) continue;
    m *= pairMult(ctx.coef, me, mainSector(ctx.cardMap.get(b.cardId)));
  }
  return Math.max(lo, Math.min(hi, m));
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

// SCR-01 카드 점수. 음수 기여(w<0)는 점수에서 빼지 않는다.
export function cardScore(state, ctx, card, lv, count, blockId) {
  const coef = ctx.coef;
  const base = card.cost * count * coef.get(`score.tierRatio`)[card.tier] * lv;
  const loc = locationMult(state, ctx, card, blockId);
  const stage = stageMult(state, ctx, card);
  const eraM = 1; // 여건 보정은 EVT-03(2차). 지금은 보통
  const bySector = {};
  let total = 0, wsum = 0;
  const parts = { base, plan: 0, band: 0, synergy: loc, stage, policy: 0 };
  for (const [s, w] of Object.entries(card.w)) {
    if (w <= 0 || state.plan[s] === undefined) continue;
    const pb = planBoost(state, coef, s), bk = bucket(coef, felt(state, s)), pol = policyMult(state, s);
    bySector[s] = w * base * pb * bk * pol * eraM * loc * stage;
    total += bySector[s];
    wsum += w;
    parts.plan += w * pb; parts.band += w * bk; parts.policy += w * pol;
  }
  if (wsum > 0) for (const k of ["plan", "band", "policy"]) parts[k] /= wsum;
  return { total, parts, bySector };
}

// SCR-03 도시 재고 점수 = 지금 서 있는 내가 지은 건물들의 점수 합
export const stockScore = (state) => Object.values(state.buildings).reduce((a, b) => a + b.score, 0);

// SCR-03 매달 감점(공사 중단 현장 · 빈 건물 연면적). 그 해 집계에 쌓는다.
export function monthPenalty(state, coef) {
  let p = state.abandoned.length * coef.get("score.abandonPenalty");
  for (const b of Object.values(state.buildings)) if (b.vacant) p += b.m2 * coef.get("score.vacantPenalty");
  return p;
}
