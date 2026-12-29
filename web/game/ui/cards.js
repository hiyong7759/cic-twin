// 카드 한 장 — 덱·손패·보상·도감이 같은 카드를 쓴다. 그림은 지도에 서는 모형과 같다(SCN-12).
// 규칙: SCN-03(손패) · SCN-10(덱 빌딩) · DCK-04(카드에 적는 비용 = 지금 드는 값) · RUN-16(처음 보는 카드만 반짝인다).
import { art } from "./models.js";
import { h, ic, fmt, SEC, COL, TIER, KIND, mainOf } from "./base.js";
import { E } from "../index.js";

const inner = (k) => ic(k).replace(/<\/?svg[^>]*>/g, "");
export const cardArt = (card) => { const s = mainOf(card); return art(card.id, COL[s], inner(s === "common" ? "scroll" : s)); };
/** 카드에 적는 비용 = 지금 한 번 쓰면 드는 값. 값 카드·확정과 같은 식이라(DCK-04) 놓아도 달라지지 않는다(길 없는 땅의 진입도로만 더 든다). 단지는 블록 넓이, 유치는 협상으로 정해져 물음표다 */
export const shownCost = (card, st) => (card.cost == null ? null : st?.plan ? E.unitCost(st, E.ctxOf(st), card) : card.cost);
/** 카드에 적는 기간 = 실제로 걸리는 달(진입도로·철거는 자리마다 달라 빼고) */
export const shownMonths = (card, st, coef) => (!card.months ? 0 : Math.max(1, Math.round(card.months * coef.get("cost.monthsMult") * (st?.plan && card.kind === "build" ? E.planMult(st, coef, card.w) : 1))));
export const cardName = (card, lv = 1) => card.lv?.[lv - 1] ?? card.name;
/** 지은 뒤 부르는 이름(DCK-11) — 「유치」「이전」은 하는 일의 이름이라 건물 이름이 못 된다 */
export const builtName = (card, lv = 1) => (card.built ? card.built + (lv > 1 ? ` Lv${lv}` : "") : cardName(card, lv));

const clsOf = (card, { cls = "", fresh = false, poor = false }) => `card r-${card.rarity} k-${card.kind} ${cls} ${fresh ? "fresh" : ""} ${poor ? "poor" : ""}`;
/** 손패의 카드를 고쳐 쓴다: 값·단계가 그대로면 모양(집음·모자람·빛남)만 바꾼다. 새로 만들면 느리고(스무 장), 떠오르는 움직임도 처음으로 돌아간다 */
export function reuseCard(old, card, o) {
  const key = [o.st?.built?.[card.id]?.lv ?? 1, shownCost(card, o.st), shownMonths(card, o.st, o.coef)].join(), e = old?.dataset.key === key ? old : cardEl(card, o), c = clsOf(card, o);
  if (old && old !== e) old.replaceWith(e);
  if (e.className !== c) e.className = c; e.dataset.key = key; return e;
}
export function cardEl(card, { cls = "", st = null, coef, fresh = false, poor = false } = {}) {
  const s = mainOf(card), lv = st?.built?.[card.id]?.lv ?? 1, cost = shownCost(card, st);
  return h(`<div class="${clsOf(card, { cls, fresh, poor })}" data-id="${card.id}" style="--c:${COL[s]}">
    <span class="cost">${ic("coin")}<b class="num">${cost == null ? "?" : fmt(cost)}</b></span>${lv > 1 ? `<span class="lvt">Lv${lv}</span>` : ""}
    <div class="art">${cardArt(card)}</div><div class="nm">${cardName(card, lv)}</div>
    <div class="meta">${Object.entries(card.w ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k]) => `<i style="color:${COL[k]}">${ic(k)}</i>`).join("") || `<i style="color:${COL[s]}">${ic(s === "common" ? "scroll" : s)}</i>`}<span>${card.kind === "build" ? TIER[card.tier] : KIND[card.kind]}</span><span>${card.kind === "landmark" ? "넓이만큼" : card.months ? shownMonths(card, st, coef) + "개월" : "즉시"}</span></div></div>`);
}
/** 카드가 하는 일 한 줄 */
export function cardDesc(card) {
  const e = card.effect;
  if (e) return { scoreMult: () => `${e.sectors.map((s) => SEC[s]).join("·")} 점수 ×${e.v}`, recruitProb: () => `유치 성사 +${Math.round(e.v * 100)}%p`, absorbMult: () => `${SEC[e.sector]} 채워지는 속도 ×${e.v}`, settleMult: () => `이사 오는 사람 ×${e.v}`, upkeepMult: () => `유지비 ×${e.v}` }[e.type]?.() ?? "";
  const w = Object.entries(card.w).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
  const to = w.map(([s, v]) => (w.length > 1 ? `${SEC[s]} ${v < 0 ? "−" : ""}${Math.round(Math.abs(v) * 100)}%` : SEC[s])).join(" · ");
  return { build: `${card.site === "road" ? "길가에 선다. " : card.site === "water" ? "물가에 만든다. " : ""}${to} 충족률을 올린다`, landmark: `${card.id === "redevLM" ? "헌 동네를 헐고 새로 짓는다" : "넓은 땅 하나를 통째로"}. ${to}`, recruit: `협상해서 데려온다. ${to}`, event: `한 번 쓰면 바로 점수. ${to}` }[card.kind];
}
/** 추천 덱: 부문마다 싼 것·큰 것을 먼저 담고, 남는 자리는 계획 배분이 큰 부문부터 */
export function suggestDeck(data, st, usable) {
  const by = {}; for (const c of usable) (by[mainOf(c)] ??= []).push(c);
  const out = [], put = (c) => { if (c && out.length < 20 && !out.includes(c.id)) out.push(c.id); };
  const on = [...st.sectorsOn].sort((a, b) => st.plan[b] - st.plan[a]);
  for (const s of on) { const l = (by[s] ?? []).filter((c) => c.kind === "build").sort((a, b) => a.cost - b.cost); put(l[0]); put(l.find((c) => c.tier === "M" && c.w[s] === 1) ?? l[1]); }
  const rest = usable.filter((c) => !out.includes(c.id)).map((c) => [(st.plan[mainOf(c)] ?? 8) + (c.kind === "policy" ? 5 : c.tier === "M" ? 4 : c.kind === "recruit" ? 3 : c.tier === "L" ? 2 : 0), c]).sort((a, b) => b[0] - a[0]);
  for (const [, c] of rest) put(c);
  return out;
}
