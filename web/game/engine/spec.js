// 카드의 실제 규격 — 단지·유치처럼 값이 나중에 정해지는 카드도 건물 카드와 같은 모양으로 만들어, 뒤 계산이 카드 종류를 몰라도 되게 한다.
// 규칙: PRJ-03(단지 = 블록 면적) · REC-05(유치 = 연면적) · AGG-02(태그).
import { mainSector } from "./cards.js";

// 단지: 규모(중형·대형·특대) → 비용·기간·연면적·기본값. ratio = 두 부문 카드의 앞 부문 몫(0.2~0.8)
export function landmarkSpec(coef, card, block, scale, ratio = null) {
  const L = coef.get("cost.landmark");
  const ha = block.area_ha * L.use[scale], dens = L.density[scale];
  let w = card.w;
  const ks = Object.keys(w);
  if (ratio !== null && ks.length === 2 && ks.every((k) => w[k] > 0)) w = { [ks[0]]: ratio, [ks[1]]: 1 - ratio };
  return { w, cost: ha * L.perHa * dens, months: Math.max(1, Math.round(ha * L.monthsPerHa)), m2: Math.round(ha * card.m2PerHa * dens), base: ha * L.scorePerHa * dens, ha };
}

// 유치: 그 연면적을 새로 짓는 값만큼으로 본다(기여·점수의 잣대). 시가 내는 돈은 따로다(REC-04)
export function recruitSpec(coef, card) {
  return { w: card.w, m2: card.m2, months: card.months, cost: card.m2 * coef.get(`cost.buildUnit.${mainSector(card)}`) };
}

// 사업·건물이 들고 있는 규격을 카드에 덮어쓴다
export const specCard = (ctx, x) => {
  const c = ctx.cardMap.get(x.cardId);
  return x.spec ? { ...c, ...x.spec } : c;
};

// 건물의 주 부문. 전환된 건물(EVT-07 B)은 바뀐 부문
export const buildingSector = (ctx, b) => b.conv ?? mainSector(specCard(ctx, b));

// AGG-02 태그 = 주 부문 + 음식(근린상가 음식형 · 전통시장)
export function tagsOf(ctx, b) {
  const t = [buildingSector(ctx, b)];
  if (!b.conv && (b.cardId === "market" || (b.cardId === "nshop" && b.form === "f"))) t.push("food");
  return t;
}
