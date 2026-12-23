// 판정 — 지는 법과 목표. 재정위기·소멸위험·축소판 실패, 공약이행률, 과제 목표.
// 규칙: FAL-02·03·06·08 · PLN-06(공약이행률) · RUN-03(목표 3단, 숫자 칸 "coef:키") · FAL-07(실패 한 줄).
import { debtRatio } from "./money.js";
import { SECTOR_ORDER } from "./init.js";

// 한 달 순서 11 — 패배 판정. 지면 pendingEnd 에 사유를 적는다(끝내는 건 advance).
export function judgeStep(state, ctx, stops) {
  const coef = ctx.coef;
  const f = state.fail;
  if (state.month <= coef.get("assist.graceMonths")) return; // FAL-08 처음 몇 달은 세지 않는다
  // FAL-02 재정위기: 채무비율 > crisis.debtRatio 가 crisis.months 연속
  f.debt = debtRatio(state, coef) > coef.get("crisis.debtRatio") ? f.debt + 1 : 0;
  // FAL-03 소멸위험: 야간 인구 < 기준 × popRatio 가 crisis.months 연속
  f.pop = state.pop.night < state.pop0.night * coef.get("crisis.popRatio") ? f.pop + 1 : 0;
  // FAL-06 축소판 실패: 켜진 부문 중 count 개 이상이 하한선 아래인 달이 months 달 연속
  for (const r of ctx.task.fail ?? []) {
    if (r.t !== "belowFloor") continue;
    const below = state.sectorsOn.filter((s) => state.sector[s].fill < coef.get("judge.floor")).length;
    f.floor = below >= taskNum(coef, r.count) ? f.floor + 1 : 0;
    if (f.floor >= taskNum(coef, r.months)) state.pendingEnd ??= "taskFail";
  }
  // FAL-01 F등급: 주력 부문을 뺀 켜진 부문 중 fCut 아래가 둘 이상인 달이 fMonths 연속
  if (state.features.fgrade && state.month >= coef.get("judge.fFrom")) {
    const low = state.sectorsOn.filter((s) => s !== state.mainSector && state.sector[s].fill < coef.get("judge.fCut")).length;
    f.f = low >= 2 ? f.f + 1 : 0;
    if (f.f >= coef.get("judge.fMonths")) state.pendingEnd ??= "fgrade";
  }
  if (f.debt >= coef.get("crisis.months")) state.pendingEnd ??= "crisis";
  if (f.pop >= coef.get("crisis.months")) state.pendingEnd ??= "extinct";
}

// PLN-06 공약이행률 = 100 × (1 − ½ Σ|실제 비중 − 배분점 ÷ 100|), 재정비 구간마다 따로 내 기간 가중 평균
export function pledgeRate(state) {
  const segs = state.planHistory;
  let num = 0, den = 0;
  for (let i = 0; i < segs.length; i++) {
    const from = segs[i].from, to = i + 1 < segs.length ? segs[i + 1].from - 1 : Math.max(state.month, from);
    const len = to - from + 1;
    const rows = (state.pledge ?? []).filter((p) => p.seg === i);
    const tot = rows.reduce((a, p) => a + p.c, 0);
    const act = {};
    for (const p of rows) for (const [s, w] of Object.entries(p.w)) act[s] = (act[s] ?? 0) + (p.c * w) / tot;
    let d = 0;
    for (const s of Object.keys(segs[i].plan)) d += Math.abs((act[s] ?? 0) - segs[i].plan[s] / 100);
    num += len * 100 * (1 - 0.5 * d);
    den += len;
  }
  return den ? num / den : 0;
}

// RUN-03 과제 숫자 칸: 숫자 그대로 또는 "coef:키"
export function taskNum(coef, x) {
  return typeof x === "string" && x.startsWith("coef:") ? coef.get(x.slice(5)) : x;
}

const OPS = { ">=": (a, b) => a >= b, ">": (a, b) => a > b, "<=": (a, b) => a <= b, "<": (a, b) => a < b };

// RUN-03 목표 한 줄. score 의 v 가 아직 숫자가 아니면(실행기가 정하기 전) 판정하지 않는다(null).
function condMet(state, c0, finalScore, grade, ctx) {
  const c = { ...c0, v: taskNum(ctx.coef, c0.v) };
  const cmp = OPS[c.op ?? ">="];
  switch (c.t) {
    case "fill": return cmp(state.sector[c.s].fill, c.v);
    case "pop": return cmp(state.pop.night / state.pop0.night, c.v);
    case "score": return typeof c.v === "number" ? cmp(finalScore, c.v) : null;
    case "noStall": return (state.stalls ?? 0) === 0;
    case "all": return state.sectorsOn.every((s) => cmp(state.sector[s].fill, c.v));
    case "agg": return cmp(Object.keys(state.aggs).length, c.v);
    case "declared": return state.main.declared && (!c.s || c.s === state.main.sector);
    case "grade": return grade === null ? null : ["SA", "A", "B", "C", "D", "F"].indexOf(grade) <= ["SA", "A", "B", "C", "D", "F"].indexOf(c.v);
    default: return false;
  }
}

// 🥉 기본 / 🥈 + 조건 하나 / 🥇 + 점수. null = 아직 판정할 수 없음
export function evalGoals(state, ctx, finalScore, grade) {
  const g = ctx.task.goals;
  const all = (list) => {
    let unknown = false;
    for (const c of list) {
      const r = condMet(state, c, finalScore, grade, ctx);
      if (r === null) unknown = true;
      else if (!r) return false;
    }
    return unknown ? null : true;
  };
  const and = (a, b) => (a === false || b === false ? false : a === null || b === null ? null : true);
  const bronze = all(g.bronze ?? []);
  const silver = and(bronze, all(g.silver ?? []));
  const gold = and(silver, all(g.gold ?? []));
  return { bronze, silver, gold };
}

// FAL-07 실패 한 줄 — 마지막 3개월 기록에서 가장 크게 나빠진 지표
export function failLine(state, ctx, reason, grade) {
  const h = state.history;
  const now = h[h.length - 1], was = h[Math.max(0, h.length - 4)];
  let cause = "임기 종료";
  if (reason !== "term" && reason !== "taskDone" && now && was) {
    const cancelled = state.projects.filter((p) => p.cancelled && p.cancelMonth >= (was.m ?? 0));
    if (cancelled.length) {
      const c = ctx.cardMap.get(cancelled[cancelled.length - 1].cardId);
      cause = `${c?.name ?? "철거"} 사업 해지로 공사 중단`;
    } else {
      const cands = [
        ["금고 감소", was.cash > 0 ? (now.cash - was.cash) / was.cash : now.cash - was.cash],
        ["인구 감소", (now.night - was.night) / was.night],
        ["부채 증가", -(now.debtRatio - was.debtRatio)],
        ...SECTOR_ORDER.filter((s) => s in (now.fills ?? {})).map((s) => [`${s} 충족률 하락`, (now.fills[s] - was.fills[s]) / was.fills[s]]),
      ];
      cands.sort((a, b) => a[1] - b[1]);
      cause = cands[0][0];
    }
  }
  return `${state.month}개월차 · ${cause} · ${grade ?? "—"}`;
}
