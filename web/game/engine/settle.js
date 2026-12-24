// 결산 — 연말에 해가 변하고(연점수·보상), 끝에 판이 변한다(임기 배수·등급·목표·해금).
// 규칙: SCR-03(그 해 기본점수) · SCR-04(연차 배수) · SCR-05(연차 가중) · SCR-06(임기 배수) · SCR-08(연말) · SCR-09(끝) · SCR-10(등급).
import { ctxOf } from "./ctx.js";
import { newYear } from "./init.js";
import { stockScore } from "./score.js";
import { upgradeCard, cardUsable } from "./cards.js";
import { rng } from "./rng.js";
import { pledgeRate, evalGoals, failLine } from "./judge.js";
import { openPinball, miniShare } from "./mini.js";
import { evalReplan, applyReplan } from "./actions.js";

const FULL_TERM = 48; // 등급은 온 임기의 잣대라 짧은 과제의 기록에는 메달을 적는다(RUN-02 · RUN-03)
const GRADES = ["SA", "A", "B", "C", "D"];
const overMax = (state, coef) => Object.values(state.over).some((v) => v > coef.get("yearMult").supplyCtrlMax);

// SCR-04 연차 배수 — 그 해 안에서 판정, 연말에 확정. 조건마다 지금 상태를 준다(SCR-07: 한 해 동안 미리 보인다).
// st: ok = 지금 성립 · wait = 아직 할 수 있다 · lost = 올해는 놓쳤다 · none = 올해는 해당 없음. low = 하한선까지 채워야 할 부문
export function yearChecks(state, coef) {
  const ym = coef.get("yearMult"), out = [];
  // 집적효과: 그 해에 집적을 하나라도 선언
  if (state.features.agg) out.push({ k: "agg", m: ym.agg, st: state.year.aggDeclared ? "ok" : "wait" });
  // 공급 조절: 그 해 12개월 동안 주거·상권·산업 어느 것도 공급과잉 > 상한인 달이 없음
  out.push({ k: "supplyCtrl", m: ym.supplyCtrl, st: state.year.overMonths === 0 ? "ok" : "lost" });
  // 부족한 걸 채움: 연초에 하한선 아래였던 부문이 있었고, 연말에 그 부문이 전부 하한선 이상
  const floor = coef.get("judge.floor");
  const was = Object.entries(state.year.startFill).filter(([, f]) => f < floor).map(([s]) => s), low = was.filter((s) => state.sector[s].fill < floor);
  out.push({ k: "fillGap", m: ym.fillGap, st: !was.length ? "none" : low.length ? "wait" : "ok", low });
  return out;
}
// 성립하는 것만 {이름: 값} 으로
export const yearMults = (state, coef) => Object.fromEntries(yearChecks(state, coef).filter((c) => c.st === "ok").map((c) => [c.k, c.m]));

// SCR-03 그 해 기본점수 = 완공 점수 합 + 도시 재고 점수 × 재고 몫 − 감점
export function yearBase(state, coef) {
  return state.year.completedScore + stockScore(state) * coef.get("score.stockRate") - state.year.penalty;
}

// SCR-06 임기 배수. 성립한 것만 {이름: 값}
export function termMults(state, coef) {
  const out = {};
  const rate = pledgeRate(state);
  const pl = coef.get("termMult.pledge");
  const hit = pl.find((r) => rate >= r.min);
  if (hit) {
    // 재정비 2회째부터 상한이 회당 깎인다(PLN-07)
    const cap = state.replanCount >= 2 ? pl[0].m - coef.get("termMult.pledgeCut") * (state.replanCount - 1) : Infinity;
    out.pledge = Math.min(hit.m, cap);
  }
  if (state.demolitions === 0) out.noDemolish = coef.get("termMult.noDemolish");
  const bal = coef.get("termMult.balance").filter((r) => state.sectorsOn.every((s) => state.sector[s].fill >= r.min));
  if (bal.length) out.balance = Math.max(...bal.map((r) => r.m)); // 가장 높은 칸 하나
  const nr = coef.get("termMult.noReplan");
  if (state.replanCount === 0 && rate >= nr.minPledge) out.noReplan = nr.m;
  if (state.main?.declared) out.main = coef.get("main.termMult." + state.main.sector);
  return out;
}

// SCR-10 등급 — 문턱은 실행기가 정해 coef 의 grades 에 적는다. 아직 없으면 null.
export function gradeOf(coef, score, reason) {
  if (reason === "fgrade") return "F"; // FAL-01
  const g = coef.has("grades") ? coef.entries.grades.value : null;
  if (!g || GRADES.some((k) => typeof g[k] !== "number")) return null;
  let grade = GRADES.find((k) => score >= g[k]) ?? "D";
  if ((reason === "crisis" || reason === "extinct") && GRADES.indexOf(grade) < GRADES.indexOf("D")) grade = "D"; // 최고 D
  return grade;
}

// 그 해를 닫는다: 연차 배수 확정 → 연점수. 진행 중인 해라면 그 시점까지의 조건으로(FAL-04).
function settleYear(state, ctx, pin = false) {
  const coef = ctx.coef;
  const mults = yearMults(state, coef);
  const base = yearBase(state, coef);
  const w = coef.get("score.yearWeight")[state.year.n - 1];
  const mult = Object.values(mults).reduce((a, b) => a * b, 1);
  const checks = Object.keys(mults).length;
  if (pin) openPinball(state, ctx, "year", checks); // MGM-02 큰 판
  const raw = base * mult * w, mini = [...state.year.mini], share = miniShare(coef, mini, raw);
  state.yearScores.push({ n: state.year.n, base, mults, weight: w, raw, mini, miniShare: share, score: raw + share });
  return { base, mults, weight: w, raw, miniShare: share, score: raw + share, checks };
}

// 연말·끝의 핀볼을 플레이어가 떨어뜨린 뒤 — 닫은 해의 점수를 다시 낸다(MGM-03)
export function resettle(state, ctx) {
  const y = state.yearScores[state.yearScores.length - 1];
  y.miniShare = miniShare(ctx.coef, y.mini, y.raw);
  y.score = y.raw + y.miniShare;
  if (state.settle) Object.assign(state.settle, { miniShare: y.miniShare, score: y.score });
  if (state.phase === "ended") finish(state, ctx, endReason(state), true);
}
const endReason = (state) => (state.mode === "task" ? null : "term");

// 12의 배수 달이면 연말 대기(yearEnd), 마지막 달이면 끝. 돌려주는 것 = 멈춤 사유 한 건.
export function closeYear(state, ctx) {
  const st = settleYear(state, ctx, true);
  if (state.month >= state.length) {
    finish(state, ctx, endReason(state), st);
    return { kind: "end" };
  }
  // SCR-08 보상: 금고 + 600 × 성립 개수 · 카드 업그레이드 = 성립 개수 · 새 카드 1종(해금 안 된 희귀 3종 중)
  const offer = ctx.cards
    .filter((c) => c.rarity === "rare" && !state.unlocked.includes(c.id) && cardUsable(ctx.task, c))
    .map((c) => [rng(state.seed, "table", "reward", state.year.n, c.id), c.id])
    .sort((a, b) => a[0] - b[0])
    .slice(0, 3)
    .map((x) => x[1]);
  state.settle = { ...st, reward: { cash: coef_(ctx, "reward.cashPerCheck") * st.checks, upgrades: st.checks, newCardOffer: offer }, next: state.events.table[state.month]?.era ?? null }; // 내년 여건을 미리 보여 준다(EVT-03)
  state.phase = "yearEnd";
  return { kind: "yearEnd" };
}
const coef_ = (ctx, k) => ctx.coef.get(k);

// SCR-09 끝: 연점수 합 × 임기 배수 → 점수 → 등급 → 목표 → 해금 → 한 줄
export function finish(state, ctx, reasonIn, settled = null) {
  const coef = ctx.coef;
  if (!settled && state.year.n * 12 > state.month - 0 && state.month % 12 !== 0) settleYear(state, ctx); // 패배: 진행 중인 해도 그 시점까지로 센다
  const sum = state.yearScores.reduce((a, y) => a + y.score, 0);
  const tm = termMults(state, coef);
  const termMult = Object.values(tm).reduce((a, b) => a * b, 1);
  const score = sum * termMult;
  let reason = reasonIn;
  const lossy = ["crisis", "extinct", "taskFail", "fgrade"].includes(reason);
  const grade = gradeOf(coef, score, reason);
  const goals = evalGoals(state, ctx, score, grade);
  if (reason === null) reason = goals.bronze === false ? "taskFail" : goals.bronze === true ? "taskDone" : "term";
  const medals = lossy || reason === "taskFail" ? { bronze: false, silver: false, gold: false } : goals;
  state.phase = "ended";
  state.ended = {
    reason, month: state.month, score, sum, termMult, termMults: tm, grade, medals,
    unlock: medals.gold === true ? [...(ctx.task.unlock?.gold ?? [])] : [],
    line: reason === "term" || reason === "taskDone" ? `${state.month}개월차 · 임기 종료 · ${state.length < FULL_TERM ? (medals.gold ? "🥇" : medals.silver ? "🥈" : "🥉") : grade ?? "—"}` : failLine(state, ctx, reason, grade),
  };
}

// 결산에서 고른 것을 반영하고 다음 해로 넘긴다(SCR-08).
// choices = { upgrade:[카드 id…], newCard:{ id, replace } | null, replan: 계획 | null }
export function yearEnd(state, choices = {}) {
  if (state.phase !== "yearEnd") throw new Error("SCR-08: 연말이 아니다");
  const ctx = ctxOf(state);
  const next = structuredClone(state);
  const r = next.settle.reward;
  next.cash += r.cash;
  if (choices.replan) {
    const p = evalReplan(next, ctx, choices.replan);
    if (!p.ok) throw new Error("PLN-07: " + p.reasons.join(", "));
    applyReplan(next, ctx, choices.replan, p);
  }
  const ups = choices.upgrade ?? [];
  if (ups.length > r.upgrades) throw new Error("SCR-08: 업그레이드는 성립한 연차 배수 개수까지");
  for (const id of ups) {
    if (!next.deck.includes(id)) throw new Error(`SCR-08: 덱에 없는 카드 ${id}`);
    upgradeCard(next, id);
  }
  if (choices.newCard) {
    const { id, replace } = choices.newCard;
    if (!r.newCardOffer.includes(id)) throw new Error("SCR-08: 보상 후보에 없는 카드");
    if (!next.deck.includes(replace)) throw new Error("SCR-08: 바꿀 카드가 덱에 없다");
    next.unlocked.push(id); // 그 판 한정(프로필에는 안 쌓는다)
    next.deck = next.deck.map((x) => (x === replace ? id : x));
  }
  if (next.settle.next) next.conditions = structuredClone(next.settle.next);
  next.settle = null;
  next.pinball = null;
  next.year = newYear(next);
  next.phase = "run";
  return next;
}
