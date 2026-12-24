// 새 판 — 고정 자료와 판 번호로 첫 상태를 만들고, 계획 → 덱 순서(RUN-14)를 강제한다.
// 규칙: ENG-03 · ENG-05 · RUN-03(과제) · RUN-04(축소판) · RUN-14 · PLN-02·05 · DCK-01·08.
import { registerCtx, ctxOf } from "./ctx.js";
import { smallDeck, cardUsable } from "./cards.js";
import { buildTable } from "./events.js";

const ALL_NINE = 9;

export function newGame({ seed, mode = "task", task, coef, cards, start, blocks, profile = {} }) {
  if (!task) throw new Error("RUN-03: 과제(task)가 필요하다");
  const id = registerCtx({ coef, cards, start, blocks, task });
  const m2PerStore = coef.get("shop.m2PerStore");
  const sector = {};
  for (const [s, v] of Object.entries(start.sector)) {
    const e = { fill: v.fill, m2: v.m2 };
    if (s === "shop") e.filled = (v.m2 / m2PerStore) * (1 - v.vacancy);
    if (s === "industry") e.filled = v.m2 * (1 - v.vacancy);
    sector[s] = e;
  }
  const unlocked = [...new Set([...coef.get("unlock.start"), ...(profile.unlocked ?? [])])];
  const state = {
    v: 1, ctx: id, seed, mode, taskId: task.id, term: 1, month: 0, length: task.length,
    phase: "plan",
    sectorsOn: [...task.sectorsOn], features: { ...task.features }, small: task.sectorsOn.length < ALL_NINE,
    plan: null, planHistory: [], replanCount: 0, reviewUntil: 0, mainSector: null,
    deck: [], unlocked, built: {},
    pop0: { ...start.pop0 }, pop: { ...start.pop0 },
    sector,
    occ: {}, buildings: {}, removedExisting: [], projects: [], nextId: 1, demolitions: 0, abandoned: [],
    cash: coef.get("money.startCash"), debt: 0, income12: [], money: { income: 0, upkeep: 0, spend: 0, interest: 0, net: 0 },
    supply: [], over: { housing: 0, shop: 0, industry: 0 },
    policies: {}, contracts: [],
    conditions: { era: { econ: 0, fund: 0, industry: 0, popTrend: 0 }, outside: null },
    aggs: {}, aggPicks: [], main: { sector: null, hold: 0, declared: false, offer: null }, recruits: [], recoveries: [], vacantExisting: [], chances: [], pinball: null,
    events: { table: [], pendingShock: null, notices: [], mods: {}, rate: null, log: [] },
    fail: { f: 0, debt: 0, pop: 0, floor: 0 },
    year: null, yearScores: [], history: [], log: [],
    ended: null,
  };
  state.events.table = buildTable(seed, coef, state.sectorsOn, state.length, { features: state.features, cards, blocks }); // EVT-01
  if (state.events.table[0].era) state.conditions = structuredClone(state.events.table[0].era); // 1년차 여건은 부임할 때 공개
  state.year = newYear(state);
  return state;
}

// 연간 집계(SCR-04). 연초 판정은 여기서 적어 둔다.
export function newYear(state) {
  return {
    n: Math.floor(state.month / 12) + 1, completedScore: 0, penalty: 0,
    startFill: Object.fromEntries(state.sectorsOn.map((s) => [s, state.sector[s].fill])),
    overMonths: 0, checks: {}, mini: [],
  };
}

// 주력 부문 = 배분점 1위, 같으면 부문 차례(PLN-05)
export function mainOf(plan, order) {
  let best = null;
  for (const s of order) if (plan[s] !== undefined && (best === null || plan[s] > plan[best])) best = s;
  return best;
}

export const SECTOR_ORDER = ["housing", "edu", "care", "green", "traffic", "shop", "industry", "tech", "culture"];

// PLN-02 계획: 켜진 부문만, 합 100, 부문당 min~max(축소판은 maxSmall)
export function checkPlan(state, ctx, plan) {
  const lo = ctx.coef.get("plan.min");
  const hi = state.small ? ctx.coef.get("plan.maxSmall") : ctx.coef.get("plan.max");
  const keys = Object.keys(plan);
  if (keys.length !== state.sectorsOn.length || !state.sectorsOn.every((s) => keys.includes(s))) return "PLN-02: 켜진 부문만, 전부 배분해야 한다";
  let sum = 0;
  for (const s of keys) {
    const v = plan[s];
    if (!Number.isInteger(v) || v < lo || v > hi) return `PLN-02: ${s} 는 ${lo}~${hi} 점`;
    sum += v;
  }
  return sum !== 100 ? `PLN-02: 배분 합이 100 이어야 한다(지금 ${sum})` : null;
}

// 계획을 정해 주는 과제(RUN-15 t1)와 봇이 쓰는 고른 배분
export function evenPlan(on) {
  const each = Math.floor(100 / on.length);
  return Object.fromEntries(on.map((s, i) => [s, each + (i < 100 - each * on.length ? 1 : 0)]));
}

export function setPlan(state, plan) {
  if (state.phase !== "plan") throw new Error("RUN-14: 계획은 판 시작 전에만 정한다");
  const bad = checkPlan(state, ctxOf(state), plan);
  if (bad) throw new Error(bad);
  const next = structuredClone(state);
  next.plan = { ...plan };
  next.planHistory = [{ from: 1, plan: { ...plan } }];
  next.mainSector = mainOf(plan, SECTOR_ORDER);
  next.phase = state.deck.length ? "run" : "deck"; // 연임은 덱이 이어진다(RUN-10)
  return next;
}

// DCK-01 덱 확정: 20종류(축소판은 켜진 부문 건물 카드 전부, 고르기 없음, RUN-04)
export function setDeck(state, ids) {
  if (state.phase !== "deck") throw new Error("RUN-14: 계획을 확정해야 덱을 정한다");
  const ctx = ctxOf(state);
  const next = structuredClone(state);
  if (ctx.task.deck === "fixed") {
    next.deck = smallDeck(ctx, state.sectorsOn, state.unlocked);
  } else {
    const uniq = [...new Set(ids ?? [])];
    if (uniq.length !== 20) throw new Error("DCK-01: 덱은 20종류");
    for (const id of uniq) {
      if (!ctx.cardMap.has(id)) throw new Error(`DCK-01: 없는 카드 ${id}`);
      if (!cardUsable(ctx.task, ctx.cardMap.get(id))) throw new Error(`RUN-15: 이 과제에서 못 쓰는 카드 ${id}`);
      if (!state.unlocked.includes(id)) throw new Error(`DCK-08: 해금되지 않은 카드 ${id}`);
    }
    next.deck = uniq;
  }
  next.phase = "run";
  return next;
}

// RUN-10 연임 — 도시·금고·부채·진행 중 사업·덱은 이어지고, 계획·여건·선포·집적·연차 기록은 처음으로
export function renew(state, seed) {
  if (state.phase !== "ended" || state.mode !== "free") throw new Error("RUN-10: 임기를 마친 자유 판만 연임한다");
  if (state.ended.reason !== "term") throw new Error("RUN-10: 진 판은 연임할 수 없다");
  const ctx = ctxOf(state);
  const s = newGame({ seed, mode: state.mode, task: ctx.task, coef: ctx.coef, cards: ctx.cards, start: ctx.start, blocks: ctx.blocks, profile: { unlocked: state.unlocked } });
  const k = structuredClone(state), ratio = state.pop0.night / state.pop.night, off = state.month;
  Object.assign(s, {
    term: state.term + 1, deck: k.deck, built: k.built, sector: k.sector, occ: k.occ, buildings: k.buildings, removedExisting: k.removedExisting, vacantExisting: k.vacantExisting, vacantM2: k.vacantM2,
    projects: k.projects.filter((p) => !p.done).map((p) => ({ ...p, startMonth: p.startMonth - off })), nextId: k.nextId, abandoned: k.abandoned,
    cash: k.cash, debt: k.debt, income12: k.income12, pop0: { night: k.pop.night, day: k.pop.day }, pop: k.pop, policies: k.policies,
    contracts: k.contracts.filter((c) => c.st === "live").map((c) => ({ ...c, since: c.since - off, until: c.until - off })),
    recruits: k.recruits.filter((c) => c.st === "placed"),
    recoveries: k.recoveries.filter((r) => !r.done).map((r) => ({ ...r, at: r.at - off })),
  });
  for (const b of Object.values(s.buildings)) b.builtMonth -= off;
  for (const e of Object.values(s.sector)) e.fill *= ratio; // 분모가 바뀌어도 체감이 이어지게
  s.year = newYear(s);
  return s;
}
