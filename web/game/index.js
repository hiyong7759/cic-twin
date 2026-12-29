// 화면과 엔진을 잇는 곳 — 고정 자료를 받고, 판을 만들고, 한 걸음마다 저장·이어하기를 한다.
// 화면(ui/*)은 여기와 엔진 입구만 부른다(엔진은 화면을 모른다, SCN 「구현」).
// 규칙: RUN-12(IndexedDB cic-sim · run 하나 · 행동 목록 재생으로 이어하기) · RUN-13(기록) · RUN-03(과제).
import * as E from "./engine/index.js";

// 휴대폰 회선은 잠깐씩 끊긴다 → 세 번까지 다시 받는다. 그래도 안 되면 오류를 넘겨 boot.js 가 알린다
export async function getJson(u, tries = 3) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return await r.json(); }
    catch (e) { if (i >= tries) throw e; await new Promise((f) => setTimeout(f, 500 * i)); }
  }
}
const J = getJson;

// 판의 고정 자료. 블록·시작 상태는 지도 조각에서 만든 것(web/data/game, BLK-04)
export async function loadData() {
  const [coefJson, design, cards, tasks, blocks, start] = await Promise.all([
    J("./game/data/coef.json"), J("./game/data/coef.design.json"), J("./game/data/cards.json"), J("./game/data/tasks.json"),
    J("./data/game/blocks.json"), J("./data/game/start.json")]);
  const coef = E.makeCoef(coefJson, design);
  return { coef, cards: cards.cards, cardMap: new Map(cards.cards.map((c) => [c.id, c])), tasks: tasks.tasks, blocks: blocks.blocks, start };
}

// ---------- 판 하나 = 판 번호 + 행동 목록. 상태는 언제든 행동을 다시 재생해 만들 수 있다(RUN-12) ----------
// unlocked = 그때까지 연 카드. 판에 같이 적어 둬야 나중에 더 열려도 이어하기가 같은 판이 된다
export function createRun(data, { seed, taskId = "t1", mode = null, unlocked = [] }) {
  const task = structuredClone(data.tasks.find((t) => t.id === taskId));
  const run = { v: 2, seed, mode: mode ?? task.mode ?? "task", taskId, unlocked: [...unlocked], actions: [], state: null };
  run.state = E.newGame({ seed, mode: run.mode, task, coef: data.coef, cards: data.cards, start: data.start, blocks: data.blocks, profile: { unlocked } });
  return run;
}
// 한 걸음: {t:"plan",plan} · {t:"deck",ids} · {t:"commit",actions} · {t:"advance",how} · {t:"yearEnd",choices} · {t:"renew",seed}
export function step(run, a) {
  let out = null;
  const s = run.state;
  if (a.t === "plan") run.state = E.setPlan(s, a.plan);
  else if (a.t === "deck") run.state = E.setDeck(s, a.ids);
  else if (a.t === "commit") { out = E.commit(s, a.actions); run.state = out.state; }
  else if (a.t === "advance") { out = E.advance(s, a.how); run.state = out.state; }
  else if (a.t === "yearEnd") run.state = E.yearEnd(s, a.choices);
  else if (a.t === "renew") run.state = E.renew(s, a.seed); // RUN-10 연임
  else throw new Error("모르는 걸음 " + a.t);
  run.actions.push(a);
  return out;
}
export function replay(data, saved) {
  const run = createRun(data, saved);
  if (saved.base) run.state = run.base = adopt(run, saved.base);             // 규칙이 바뀐 뒤 이어받은 판은 이어받은 때부터 다시 밟는다
  for (const a of saved.actions) step(run, a);
  return run;
}
/** 지도의 필지가 새로 나뉘었으면(BLK-11) 지은 것·짓는 것을 가까운 빈자리로 옮겨 앉힌다 — 도로나 건물 위에 서 있던 옛 판도 제자리를 찾게. 자리가 모자라면 동수를 줄인다(값은 그대로) */
function reseat(s, ctx) {
  s.occ = {}; const order = new Map();
  const near = (id) => { if (!order.has(id)) { const c = ctx.blockMap.get(id).centroid; order.set(id, [...ctx.blocks].filter((b) => b.kind !== "none").sort((a, b) => Math.hypot(a.centroid[0] - c[0], a.centroid[1] - c[1]) - Math.hypot(b.centroid[0] - c[0], b.centroid[1] - c[1]))); } return order.get(id); };
  const seat = (x, ref, st) => {
    const card = ctx.cardMap.get(x.cardId);
    if (card.tier === "LM") { if (E.padOf(ctx.blockMap.get(x.blockId), card) === null) x.blockId = near(x.blockId).find((b) => b.kind === "landmark" && E.padOf(b, card) && !b.parcels.some((p) => s.occ[p.id]))?.id ?? x.blockId; const ids = ctx.blockMap.get(x.blockId).parcels.map((p) => p.id); x.parcelId = ids[0]; if (x.parcelIds) x.parcelIds = ids; for (const id of ids) s.occ[id] = { st, ref }; return; }
    for (const min of [x.count ?? 1, 1]) for (const b of near(x.blockId)) for (const p of b.parcels)
      if (E.parcelState(s, ctx, p.id) === "empty" && E.roomFor(ctx.coef, p, card) >= min) { x.blockId = b.id; x.parcelId = p.id; s.occ[p.id] = { st, ref }; return; }
    throw new Error("옮겨 앉힐 자리가 없는 판");
  };
  const lm = (x) => (ctx.cardMap.get(x.cardId)?.tier === "LM" ? 0 : 1), live = s.projects.filter((p) => !p.done && p.kind !== "demolish").map((p) => [p, p.id, "building"]);
  for (const [x, ref, st] of [...Object.entries(s.buildings).map(([id, b]) => [b, id, "site"]), ...live].sort((a, b) => lm(a[0]) - lm(b[0]))) seat(x, ref, st);   // 단지는 블록을 통째로 쓰니 먼저
  for (const p of s.projects) if (!p.done && p.kind === "demolish") { p.parcelId = p.target.kind === "existing" ? ctx.existMap.get(p.target.bid).parcel : s.buildings[p.target.bid].parcelId; s.occ[p.parcelId] = { st: "demolishing", ref: p.id }; }
}
const adopt = (run, old) => ({ ...structuredClone(run.state), ...structuredClone(old), ctx: run.state.ctx });
/** 이어하기(RUN-12). 규칙·값이 바뀌었으면(고정 자료 번호가 다르면) 저장한 상태를 지금 규칙으로 이어받는다 — 업데이트했다고 하던 판을 잃지 않게.
 *  이어받을 수도 없으면(없어진 카드·블록 등) 오류를 던진다 */
export function restore(data, saved) {
  if (!saved.state) return { run: replay(data, saved), moved: false };
  const run = createRun(data, saved);
  if (saved.state.ctx === run.state.ctx) return { run: Object.assign(run, { state: structuredClone(saved.state), base: saved.base, actions: [...saved.actions] }), moved: false }; // 규칙이 그대로면 저장한 상태를 바로 쓴다 — 처음부터 다시 밟으면 마흔 달 넘은 판은 휴대폰에서 2초쯤 멈춘다
  const s = adopt(run, saved.state), ctx = E.ctxOf(s);
  const lost = [...(s.deck ?? []), ...Object.values(s.buildings).map((b) => b.cardId), ...s.projects.map((p) => p.cardId)].find((id) => id && !ctx.cardMap.has(id)) ?? Object.values(s.buildings).map((b) => b.blockId).find((id) => id && !ctx.blockMap.has(id));
  if (lost) throw new Error("지금은 없는 카드나 블록이 든 판: " + lost);
  if (Object.values(s.buildings).concat(s.projects.filter((p) => !p.done)).some((x) => x.parcelId && (!ctx.parcelMap.has(x.parcelId) || (ctx.cardMap.has(x.cardId) && (ctx.cardMap.get(x.cardId).tier === "LM" ? E.padOf(ctx.blockMap.get(x.blockId), ctx.cardMap.get(x.cardId)) === null : E.roomFor(ctx.coef, ctx.parcelMap.get(x.parcelId), ctx.cardMap.get(x.cardId)) < 1))))) reseat(s, ctx);
  if (s.phase === "run") { E.report(s); E.advance(s, 1); }                    // 한 달을 돌려 보아 지금 규칙으로 굴러가는지 본다(결과는 버린다)
  run.state = run.base = s; return { run, moved: true };
}

// ---------- IndexedDB cic-sim (run · profile) ----------
const DB = "cic-sim";
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("kv"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction("kv", mode), st = tx.objectStore("kv"), q = fn(st);
    tx.oncomplete = () => res(q?.result); tx.onerror = () => rej(tx.error);
  });
}
export const saveRun = (run) => kv("readwrite", (s) => s.put({ v: run.v, seed: run.seed, mode: run.mode, taskId: run.taskId, unlocked: run.unlocked, base: run.base, actions: run.actions, state: run.state }, "run")).catch(() => {});
export const loadRun = () => kv("readonly", (s) => s.get("run")).catch(() => null);
export const clearRun = () => kv("readwrite", (s) => s.delete("run")).catch(() => {});
// 프로필: 연 카드 · 판 번호별 최고 점수 · 기록 · 사다리(과제 → 메달) · 도감 · 퍼즐로 연 단계
const EMPTY = { unlocked: [], best: {}, records: [], ladder: {}, codex: [], puzzle: 1, skip: false };
export const loadProfile = async () => ({ ...structuredClone(EMPTY), ...((await kv("readonly", (s) => s.get("profile")).catch(() => null)) ?? {}) });
export const saveProfile = (p) => kv("readwrite", (s) => s.put(p, "profile")).catch(() => {});

export const LADDER = ["t1", "t2", "t3", "std", "free"];
/** 열린 칸인가(RUN-15): 앞 칸에서 🥉 이상, 또는 사다리 건너뛰기(정규 과제까지) */
export const rungOpen = (p, id) => { const i = LADDER.indexOf(id); return i === 0 || !!p.ladder[LADDER[i - 1]] || (p.skip && i <= LADDER.indexOf("std")); };

/** 도감(RUN-16): 처음 만난 것을 적고, codexStep 개 찰 때마다 해금 안 된 희귀 카드를 카드 목록 차례로 하나 연다. 돌려주는 것 = 새로 열린 카드 */
export function meet(data, p, keys) {
  const step = data.coef.get("unlock.codexStep"), had = new Set(p.codex), before = Math.floor(p.codex.length / step);
  for (const k of keys) if (!had.has(k)) { had.add(k); p.codex.push(k); }
  const open = [], start = new Set([...data.coef.get("unlock.start"), ...p.unlocked]);
  for (let i = before; i < Math.floor(p.codex.length / step); i++) {
    const c = data.cards.find((x) => x.rarity === "rare" && !start.has(x.id));
    if (c) { start.add(c.id); p.unlocked.push(c.id); open.push(c.id); }
  }
  return open;
}

// 판이 끝나면 기록을 쌓는다(RUN-13). 같은 판 번호로 다시 해도 따로 쌓인다
const RANK = { bronze: 1, silver: 2, gold: 3 };
export async function record(run) {
  const p = await loadProfile(), e = run.state.ended, key = `${run.taskId}:${run.state.seed}`;
  p.records.push({ date: new Date().toISOString().slice(0, 10), seed: run.state.seed, mode: run.mode, taskId: run.taskId, score: Math.round(e.score), grade: e.grade, line: e.line, medals: e.medals });
  const top = p.best[run.taskId], isBest = top === undefined || e.score > top; // 과제마다 최고 기록 하나 + 판 번호별 기록
  if (isBest) p.best[run.taskId] = Math.round(e.score);
  if (p.best[key] === undefined || e.score > p.best[key]) p.best[key] = Math.round(e.score);
  const m = ["gold", "silver", "bronze"].find((k) => e.medals?.[k] === true) ?? null, was = p.ladder[run.taskId];
  const opened = m && !was ? LADDER[LADDER.indexOf(run.taskId) + 1] ?? null : null;
  if (m && (!was || RANK[m] > RANK[was])) p.ladder[run.taskId] = m;
  const cards = [];
  for (const id of e.unlock) if (!p.unlocked.includes(id)) { p.unlocked.push(id); cards.push(id); }
  await saveProfile(p);
  return { isBest, prev: top, medal: m, opened, cards, profile: p };
}

export { E };

// 진행을 한 달씩 나눠 돌려 달마다 화면에 보이게 한다(SCN-05 「지나가는 달은 애니메이션」).
// 결과는 E.advance(how) 한 번과 같아야 한다(멈추는 규칙 RUN-07 을 그대로 따름) — tests/game/bridge.test.mjs
export function advanceMonths(run, how) {
  const months = [];
  let s = run.state;
  const limit = typeof how === "number" ? how : 12;
  for (let i = 0; i < limit && s.phase === "run"; i++) {
    const r = E.advance(s, 1);
    months.push(r);
    s = r.state;
    if (s.phase !== "run") break;
    if (how === "complete" && r.stops.some((x) => x.kind === "complete")) break;
    if (r.stops.some((x) => E.HARD.includes(x.kind))) break;
    if (typeof how !== "number" && r.stops.some((x) => !x.soft)) break;
  }
  run.state = s;
  run.actions.push({ t: "advance", how });
  return months;
}
