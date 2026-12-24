// 건물을 빼는 법 — 철거(내 돈·시간)와 철수(돌발·계약 만료로 비워진 채 남음).
// 규칙: PRJ-09(철거) · PRJ-10(철수 공통: 철수한 건물은 공급량에서 뺀다) · SEC-02(기존 건물 몫).
import { cardGain, existingShare } from "./fill.js";
import { ctxOf as ctxOfState } from "./ctx.js";
import { specCard } from "./spec.js";

// 공급에서 빼기: 충족률 · 연면적. 건물 한 동 분.
function subtractSupply(state, ctx, b) {
  if (b.conv) { addConverted(state, ctx, b, -1); return; }
  const card = specCard(ctx, b);
  const g = cardGain(ctx.coef, card, b.lv, b.count);
  for (const [s, v] of Object.entries(g)) state.sector[s].fill = Math.max(0, state.sector[s].fill - v);
  for (const [s, w] of Object.entries(card.w)) if (w > 0) state.sector[s].m2 = Math.max(0, state.sector[s].m2 - b.m2 * w);
}

// 전환된 건물(EVT-07 B)의 몫 — 바뀐 부문에 줄어든 연면적만큼. sign = +1 넣기 · −1 빼기
export function addConverted(state, ctx, b, sign) {
  const s = b.conv, coef = ctx.coef;
  state.sector[s].m2 = Math.max(0, state.sector[s].m2 + sign * b.convM2);
  state.sector[s].fill = Math.max(0, state.sector[s].fill + sign * b.convM2 * coef.get(`cost.buildUnit.${s}`) * coef.get(`fill.gainPerCost.${s}`));
}

// 비워진 건물에 다시 들어온다(EVT-07 A)
export function restoreSupply(state, ctx, b) {
  const card = specCard(ctx, b);
  for (const [s, v] of Object.entries(cardGain(ctx.coef, card, b.lv, b.count))) state.sector[s].fill += v;
  for (const [s, w] of Object.entries(card.w)) if (w > 0) state.sector[s].m2 += b.m2 * w;
  b.vacant = false;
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
    if (!state.vacantExisting?.includes(t.bid)) { // 이미 철수로 뺀 건물은 다시 안 뺀다(PRJ-10)
      state.sector[e.sector].fill -= existingShare(ctx, e);
      state.sector[e.sector].m2 -= e.m2;
    } else state.vacantExisting = state.vacantExisting.filter((x) => x !== t.bid);
    state.removedExisting.push(t.bid);
  } else {
    const b = state.buildings[t.bid];
    if (!b.vacant) subtractSupply(state, ctx, b); // 철수로 이미 뺀 건물은 다시 안 뺀다(PRJ-10)
    delete state.buildings[t.bid];
  }
  for (const [pid, o] of Object.entries(state.occ)) if (o.ref === t.bid || pid === p.parcelId) delete state.occ[pid]; // 단지는 여러 필지
  for (const k of state.contracts ?? []) if (k.building === t.bid) k.st = "over";
  state.demolitions += 1;
  clampFilled(state, ctx);
}

// PRJ-10 철수 — 충족률·연면적·일자리(연면적)를 빼고 빈 건물로 남긴다. 상권이 그 블록과 이웃 블록에서 줄어든다.
export const withdraw = (state, buildingId) => withdrawBuilding(state, ctxOfState(state), buildingId);
export function withdrawBuilding(state, ctx, buildingId) {
  const b = state.buildings[buildingId];
  if (!b || b.vacant) return false;
  subtractSupply(state, ctx, b);
  b.vacant = true;
  hitShops(state, ctx, b.blockId);
  return true;
}

// 기존 건물에서 기업이 떠난다(EVT-06) — 몫을 빼고 빈 건물로 표시한다
export function withdrawExisting(state, ctx, bid) {
  const e = ctx.existMap.get(bid);
  state.sector[e.sector].fill = Math.max(0, state.sector[e.sector].fill - existingShare(ctx, e));
  state.sector[e.sector].m2 -= e.m2;
  state.vacantExisting.push(bid);
  hitShops(state, ctx, e.blockId);
}
export function restoreExisting(state, ctx, bid) {
  const e = ctx.existMap.get(bid);
  state.sector[e.sector].fill += existingShare(ctx, e);
  state.sector[e.sector].m2 += e.m2;
  state.vacantExisting = state.vacantExisting.filter((x) => x !== bid);
}

function hitShops(state, ctx, blockId) {
  const b = { blockId };
  const blocks = new Set([b.blockId, ...(ctx.blockMap.get(b.blockId)?.nbr ?? [])]);
  let shopM2 = 0;
  for (const id of blocks) {
    for (const e of ctx.blockMap.get(id).existing) if (e.sector === "shop" && !state.removedExisting.includes(e.bid)) shopM2 += e.m2;
    for (const mine of Object.values(state.buildings)) if (mine.blockId === id && !mine.vacant && !mine.conv && specCard(ctx, mine).w.shop > 0) shopM2 += mine.m2 * specCard(ctx, mine).w.shop;
  }
  state.sector.shop.filled -= (shopM2 / ctx.coef.get("shop.m2PerStore")) * ctx.coef.get("shock.vacantShopHit");
  clampFilled(state, ctx);
}

