// 집적 — 이어진 블록에 같은 성격이 쌓이면 터진다. 돈과 지속 효과를 주고, 그 해 연차 배수의 조건이 된다.
// 규칙: AGG-01(즉시 선언·한 번만) · AGG-02(이웃 블록 덩어리) · AGG-03·04(효과) · AGG-05(한 단계 당김) · MAI-03 ④(연쇄).
import { tagsOf } from "./spec.js";
import { mainSector } from "./cards.js";

const TAGS = ["edu", "food", "industry", "tech", "green", "traffic", "care", "culture"];

export function aggNeed(state, coef, tag) {
  const at = coef.get("agg.at")[tag];
  const main = state.main?.declared ? state.main.sector : null;
  const rel = main && (main === tag || (main === "shop" && tag === "food"));
  return rel ? Math.ceil(at * coef.get("main.aggThresholdMult")) : at;
}

// 태그마다 가장 큰 덩어리 { size, blocks }. 화면의 집적 레이어·보고서도 이것을 쓴다
export function clusters(state, ctx) {
  const per = {}; // 태그 → 블록 → 동수
  for (const b of Object.values(state.buildings)) {
    if (b.vacant) continue;
    for (const t of tagsOf(ctx, b)) ((per[t] ??= {})[b.blockId] ??= 0, per[t][b.blockId] += b.count);
  }
  const out = {};
  for (const t of TAGS) {
    const cnt = per[t];
    if (!cnt) continue;
    const left = new Set(Object.keys(cnt).sort());
    let best = null;
    for (const s of Object.keys(cnt).sort()) {
      if (!left.has(s)) continue;
      left.delete(s);
      const q = [s], blocks = [];
      let size = 0;
      while (q.length) {
        const id = q.pop();
        blocks.push(id);
        size += cnt[id];
        for (const n of ctx.blockMap.get(id)?.nbr ?? []) if (left.has(n)) { left.delete(n); q.push(n); }
      }
      if (!best || size > best.size) best = { size, blocks: blocks.sort() };
    }
    out[t] = best;
  }
  return out;
}

// 동수 말고 더 채워야 하는 것(AGG-03 녹지: 충족률). 없으면 null. 화면이 「다 모았는데 왜 안 터지나」를 말해 주는 자료
export const aggFill = (state, coef, tag) => (tag === "green" ? { now: state.sector.green.fill, need: coef.get("agg.greenFill") } : null);

// 한 달 순서 9
export function aggStep(state, ctx, stops) {
  if (!state.features.agg) return;
  const coef = ctx.coef;
  const cl = clusters(state, ctx);
  for (const t of TAGS) {
    if (state.aggs[t] || !cl[t] || cl[t].size < aggNeed(state, coef, t)) continue;
    if (t !== "food" && !state.sectorsOn.includes(t)) continue;
    const f = aggFill(state, coef, t); if (f && f.now < f.need) continue;
    state.aggs[t] = { month: state.month, size: cl[t].size, blocks: cl[t].blocks };
    state.cash += coef.get("agg.cash");
    state.year.aggDeclared = true;
    const g = coef.get("agg.fx")[t].green;
    if (g) state.sector.green.fill = Math.max(0, state.sector.green.fill + g); // 공업 집적의 녹지 손해는 선언할 때 한 번
    if (aggPickable(state, ctx, t).length) state.aggPicks.push(t);
    stops.push({ kind: "agg", tag: t, size: cl[t].size, blocks: cl[t].blocks, cash: coef.get("agg.cash") });
  }
}

// AGG-05 당길 수 있는 카드 — 덱에서 그 태그 카드 중 아직 Lv3 이 아닌 것
export function aggPickable(state, ctx, tag) {
  const max = ctx.coef.get("cost.lvAt").length + 1;
  return state.deck.filter((id) => {
    const c = ctx.cardMap.get(id);
    if (c.kind === "policy" || c.kind === "event" || (state.built[id]?.lv ?? 1) >= max) return false;
    return tag === "food" ? id === "nshop" || id === "market" : mainSector(c) === tag;
  });
}
