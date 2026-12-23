// 진행 — 시간을 얼마나 넘길지. 확정과 별개이고, 사건이 나면 그 달 끝에서 멈춘다.
// 규칙: RUN-07 · RUN-09(12의 배수 달은 연말, 마지막 달은 끝) · ENG-03.
import { ctxOf } from "./ctx.js";
import { tickMonth } from "./tick.js";
import { closeYear, finish } from "./settle.js";

// 사람이 골라야 하는 일 — 3개월 진행 중에도 그 달 끝에서 멈춘다(RUN-07)
export const HARD = ["shock", "expire", "recruit", "agg", "main", "chance", "mini"];
const MAX_STRETCH = 12; // RUN-07 「최대 12개월」은 문서 값이라 상수가 아니라 이 이름으로 읽는다

// how = 1 | 3 | "complete" | "event"
export function advance(state, how) {
  if (state.phase !== "run") throw new Error("RUN-07: 판이 진행 중이 아니다");
  const next = structuredClone(state);
  const stops = [];
  const limit = typeof how === "number" ? how : MAX_STRETCH;
  for (let i = 0; i < limit && next.phase === "run"; i++) {
    const s = tickMonth(next);
    if (next.pendingEnd) {
      finish(next, ctxOf(next), next.pendingEnd); // FAL-04 지면 그 자리에서 끝난다
      s.push({ kind: "end" });
    } else if (next.month % 12 === 0 || next.month >= next.length) {
      s.push(closeYear(next, ctxOf(next)));
    }
    stops.push(...s.map((x) => ({ ...x, month: next.month })));
    if (next.phase !== "run") break;
    if (how === "complete" && s.some((x) => x.kind === "complete")) break;
    if (s.some((x) => HARD.includes(x.kind))) break; // 고를 것이 생기면 언제나 멈춘다
    if (typeof how !== "number" && s.some((x) => !x.soft)) break; // "event" 와 "complete" 는 어떤 사건이든 멈춘다
  }
  return { state: next, stops };
}
