// 건물을 빼는 법 — 철거(내 돈·시간)와 철수(돌발·계약 만료로 비워진 채 남음).
// 규칙: PRJ-09(철거) · PRJ-10(철수 공통: 철수한 건물은 공급량에서 뺀다) · SEC-02(기존 건물 몫).
import { cardGain, existingShare } from "./fill.js";
import { ctxOf as ctxOfState } from "./ctx.js";

// 공급에서 빼기: 충족률 · 연면적. 건물 한 동 분.
function subtractSupply(state, ctx, b) {
  const card = ctx.cardMap.get(b.cardId);
  const g = cardGain(ctx.coef, card, b.lv, b.count);
  for (const [s, v] of Object.entries(g)) state.sector[s].fill -= v;
  for (const [s, w] of Object.entries(card.w)) if (w > 0) state.sector[s].m2 -= b.m2 * w;
}

// 상권·산업 차 있는 양이 연면적을 넘지 않게
export function clampFilled(state, ctx) {
  const shop = state.sector.shop, ind = state.sector.industry;
  shop.filled = Math.max(0, Math.min(shop.filled, shop.m2 / ctx.coef.get("shop.m2PerStore")));
  ind.filled = Math.max(0, Math.min(ind.filled, ind.m2));
}

// 철거가 끝났을 때 — 건물이 맵에서 사라지고 그 몫을 뺀다
export function applyDemolish(state, ctx, p) {
  const t = p.target;
  if (t.kind === "existing") {
    const e = ctx.existMap.get(t.bid);
    state.sector[e.sector].fill -= existingShare(ctx, e);
    state.sector[e.sector].m2 -= e.m2;
    state.removedExisting.push(t.bid);
  } else {
    const b = state.buildings[t.bid];
    if (!b.vacant) subtractSupply(state, ctx, b); // 철수로 이미 뺀 건물은 다시 안 뺀다(PRJ-10)
    delete state.buildings[t.bid];
  }
  delete state.occ[p.parcelId];
  state.demolitions += 1;
  clampFilled(state, ctx);
}

// PRJ-10 철수 — 충족률·연면적·일자리(연면적)를 빼고 빈 건물로 남긴다. 상권이 그 블록과 이웃 블록에서 줄어든다.
export function withdraw(state, buildingId) {
  const ctx = ctxOfState(state);
  const b = state.buildings[buildingId];
  if (!b || b.vacant) return false;
  subtractSupply(state, ctx, b);
  b.vacant = true;
  const blocks = new Set([b.blockId, ...(ctx.blockMap.get(b.blockId)?.nbr ?? [])]);
  let shopM2 = 0;
  for (const id of blocks) {
    for (const e of ctx.blockMap.get(id).existing) if (e.sector === "shop" && !state.removedExisting.includes(e.bid)) shopM2 += e.m2;
    for (const mine of Object.values(state.buildings)) if (mine.blockId === id && ctx.cardMap.get(mine.cardId).w.shop > 0 && !mine.vacant) shopM2 += mine.m2 * ctx.cardMap.get(mine.cardId).w.shop;
  }
  state.sector.shop.filled -= (shopM2 / ctx.coef.get("shop.m2PerStore")) * ctx.coef.get("shock.vacantShopHit");
  clampFilled(state, ctx);
  return true;
}

