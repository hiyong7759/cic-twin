// 불변식 검사 — 한 달이 끝날 때마다 상태가 말이 되는지 본다. 어긋나면 에러(조용히 틀린 채 굴러가지 않게).
// 규칙: ENG-08.
import { ctxOf } from "./ctx.js";

const bad = (msg) => {
  throw new Error(`ENG-08: ${msg}`);
};
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const ORDER = ["plan", "deck", "run", "yearEnd", "ended"];

export function validate(state) {
  const ctx = ctxOf(state);
  for (const k of ["cash", "debt", "month"]) if (!isNum(state[k])) bad(`${k} 가 수가 아니다`);
  if (!isNum(state.pop.night) || !isNum(state.pop.day) || state.pop.night < 0) bad("인구가 수가 아니거나 음수");
  if (!ORDER.includes(state.phase)) bad(`모르는 단계 ${state.phase}`);
  if (state.phase !== "plan" && !state.plan) bad("계획 없이 단계가 넘어갔다");
  if (state.plan) {
    const sum = Object.values(state.plan).reduce((a, b) => a + b, 0);
    if (sum !== 100) bad(`배분 합 ${sum} != 100`);
  }
  if (state.phase !== "plan" && state.phase !== "deck" && ctx.task.deck !== "fixed" && state.deck.length !== 20) bad("덱이 20종이 아니다");
  for (const s of state.sectorsOn) {
    const e = state.sector[s];
    if (!e || !isNum(e.fill) || e.fill < 0) bad(`판정 충족률 ${s} 가 음수이거나 수가 아니다`);
  }
  for (const s of Object.keys(state.sector)) if (!isNum(state.sector[s].m2) || state.sector[s].m2 < 0) bad(`연면적 ${s}`);
  for (const p of state.projects) {
    if (!isNum(p.paid) || p.paid > p.total + 1e-6) bad(`사업 ${p.id} 낸 돈이 총액을 넘었다`);
    if (!ctx.cardMap.has(p.cardId) && p.kind !== "demolish") bad(`사업 ${p.id} 없는 카드`);
  }
  if (state.month > state.length) bad("달이 길이를 넘었다");
  return true;
}
