// 결산 — 연말에 해가 변하고, 끝에 판이 변한다. (1-2 에서는 연말·끝의 틀만, 점수 계산은 1-4 에서 채운다)
// 규칙: SCR-08(연말) · SCR-09(끝) · RUN-09.
import { newYear } from "./init.js";

// 12의 배수 달이면 연말 대기(yearEnd), 마지막 달이면 끝(ended). 돌려주는 것 = 멈춤 사유 한 건.
export function closeYear(state, stops) {
  if (state.month >= state.length) {
    state.phase = "ended";
    state.ended = { reason: "term", month: state.month, line: "" };
    return { kind: "end" };
  }
  state.phase = "yearEnd";
  return { kind: "yearEnd" };
}

// 결산에서 고른 것을 반영하고 다음 해로 넘긴다.
export function yearEnd(state, choices = {}) {
  if (state.phase !== "yearEnd") throw new Error("SCR-08: 연말이 아니다");
  const next = structuredClone(state);
  next.year = newYear(next);
  next.phase = "run";
  return next;
}
