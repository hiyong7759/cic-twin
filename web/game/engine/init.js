// 새 판 — 고정 자료와 판 번호로 첫 상태를 만들고, 계획 → 덱 순서(RUN-14)를 강제한다.
// 규칙: ENG-03 · ENG-05 · RUN-03(과제) · RUN-04(축소판) · RUN-14 · PLN-02·05 · DCK-01·08.
import { registerCtx, ctxOf } from "./ctx.js";
import { smallDeck } from "./cards.js";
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
    policies: {}, contracts: [], negotiations: [],
    conditions: { era: { econ: 0, fund: 0, industry: 0, popTrend: 0 }, outside: null, wind: 0 },
    events: { table: [], pendingShock: null, notices: [], mods: {}, rate: null, log: [] },
    fail: { f: 0, debt: 0, pop: 0, floor: 0 },
    year: null, yearScores: [], history: [], log: [],
    ended: null,
  };
  state.events.table = buildTable(seed, coef, state.sectorsOn, state.length); // EVT-01
  state.year = newYear(state);
  return state;
}

// 연간 집계(SCR-04). 연초 판정은 여기서 적어 둔다.
export function newYear(state) {
  return {
    n: Math.floor(state.month / 12) + 1, completedScore: 0, penalty: 0,
    startFill: Object.fromEntries(state.sectorsOn.map((s) => [s, state.sector[s].fill])),
    overMonths: 0, checks: {},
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
export function setPlan(state, plan) {
  if (state.phase !== "plan") throw new Error("RUN-14: 계획은 판 시작 전에만 정한다");
  const ctx = ctxOf(state);
  const lo = ctx.coef.get("plan.min");
  const hi = state.small ? ctx.coef.get("plan.maxSmall") : ctx.coef.get("plan.max");
  const keys = Object.keys(plan);
  if (keys.length !== state.sectorsOn.length || !state.sectorsOn.every((s) => keys.includes(s))) throw new Error("PLN-02: 켜진 부문만, 전부 배분해야 한다");
  let sum = 0;
  for (const s of keys) {
    const v = plan[s];
    if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`PLN-02: ${s} 는 ${lo}~${hi} 점`);
    sum += v;
  }
  if (sum !== 100) throw new Error(`PLN-02: 배분 합이 100 이어야 한다(지금 ${sum})`);
  const next = structuredClone(state);
  next.plan = { ...plan };
  next.planHistory = [{ from: 1, plan: { ...plan } }];
  next.mainSector = mainOf(plan, SECTOR_ORDER);
  next.phase = "deck";
  return next;
}

// DCK-01 덱 확정: 20종류(축소판은 켜진 부문 건물 카드 전부, 고르기 없음, RUN-04)
export function setDeck(state, ids) {
  if (state.phase !== "deck") throw new Error("RUN-14: 계획을 확정해야 덱을 정한다");
  const ctx = ctxOf(state);
  const next = structuredClone(state);
  if (state.small) {
    next.deck = smallDeck(ctx, state.sectorsOn, state.unlocked);
  } else {
    const uniq = [...new Set(ids ?? [])];
    if (uniq.length !== 20) throw new Error("DCK-01: 덱은 20종류");
    for (const id of uniq) {
      if (!ctx.cardMap.has(id)) throw new Error(`DCK-01: 없는 카드 ${id}`);
      if (!state.unlocked.includes(id)) throw new Error(`DCK-08: 해금되지 않은 카드 ${id}`);
    }
    next.deck = uniq;
  }
  next.phase = "run";
  return next;
}
