// 카드 — 덱에 무엇이 들어가고, 지은 횟수에 따라 Lv 이 어떻게 오르며, 비용 배율이 얼마인지.
// 규칙: DCK-01 · DCK-04~07 · RUN-04(축소판 덱).
import { ctxOf } from "./ctx.js";

export const mainSector = (card) => Object.entries(card.w).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

// RUN-04 축소판 덱 = 켜진 부문 안에서만 기여하는, 해금된 건물 카드(kind build) 전부.
export function smallDeck(ctx, sectorsOn, unlocked) {
  return ctx.cards
    .filter((c) => c.kind === "build" && unlocked.includes(c.id) && Object.keys(c.w).every((s) => sectorsOn.includes(s)))
    .map((c) => c.id);
}

// 이 과제에서 쓸 수 있는 카드인가 — 꺼진 부문에 기여하거나 꺼진 기능의 카드는 덱에 못 넣는다(RUN-15)
export function cardUsable(task, card) {
  const ss = card.kind === "policy" ? card.effect?.sectors ?? (card.effect?.sector ? [card.effect.sector] : []) : Object.keys(card.w).filter((s) => card.w[s] > 0);
  if (!ss.every((s) => task.sectorsOn.includes(s))) return false;
  if (card.kind === "landmark") return !!task.features.landmark;
  if (card.kind === "recruit" || card.effect?.type === "recruitProb") return !!task.features.recruit;
  return true;
}

// DCK-07 지은 횟수 → Lv (lvAt = [3,5] → 3번째에 Lv2, 5번째에 Lv3)
export function lvFor(coef, total) {
  const at = coef.get("cost.lvAt");
  return 1 + at.filter((n) => total >= n).length;
}

export function builtOf(state, cardId) {
  return state.built[cardId] ?? { total: 0, sinceLv: 0, lv: 1 };
}

// DCK-06 같은 카드를 k 동 지을 때의 반복 배율 합(동마다 n 이 하나씩 늘어난 것으로 센다).
export function repeatMult(state, coef, cardId, count) {
  const step = coef.get("cost.repeatStep");
  const n0 = builtOf(state, cardId).sinceLv; // 마지막 업그레이드 뒤 지은 횟수
  let sum = 0;
  for (let i = 0; i < count; i++) sum += 1 + step * (n0 + i);
  return sum;
}

// DCK-07 한 단계 당김: 지은 횟수를 다음 문턱으로 올리고 Lv+1, 반복 횟수는 처음으로.
export function upgradeCard(state, cardId) {
  const ctx = ctxOf(state);
  const at = ctx.coef.get("cost.lvAt");
  const b = builtOf(state, cardId);
  if (b.lv > at.length) return false;
  state.built[cardId] = { total: at[b.lv - 1], sinceLv: 0, lv: b.lv + 1 };
  return true;
}

// 완공 때 지은 횟수 +count (DCK-07). Lv 이 오르면 반복 횟수는 처음으로.
export function recordBuilt(state, coef, cardId, count) {
  const b = builtOf(state, cardId);
  const total = b.total + count;
  const lv = lvFor(coef, total);
  state.built[cardId] = { total, sinceLv: lv > b.lv ? 0 : b.sinceLv + count, lv };
}
