// 화면과 엔진을 잇는 곳 — 고정 자료를 받고, 판을 만들고, 한 걸음마다 저장·이어하기를 한다.
// 화면(ui/*)은 여기와 엔진 입구만 부른다(엔진은 화면을 모른다, SCN 「구현」).
// 규칙: RUN-12(IndexedDB cic-sim · run 하나 · 행동 목록 재생으로 이어하기) · RUN-13(기록) · RUN-03(과제).
import * as E from "./engine/index.js";

const J = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); });

// 판의 고정 자료. 블록·시작 상태는 지도 조각에서 만든 것(web/data/game, BLK-04)
export async function loadData() {
  const [coefJson, design, cards, tasks, blocks, start] = await Promise.all([
    J("./game/data/coef.json"), J("./game/data/coef.design.json"), J("./game/data/cards.json"), J("./game/data/tasks.json"),
    J("./data/game/blocks.json"), J("./data/game/start.json")]);
  const coef = E.makeCoef(coefJson, design);
  return { coef, cards: cards.cards, cardMap: new Map(cards.cards.map((c) => [c.id, c])), tasks: tasks.tasks, blocks: blocks.blocks, start };
}

// ---------- 판 하나 = 판 번호 + 행동 목록. 상태는 언제든 행동을 다시 재생해 만들 수 있다(RUN-12) ----------
export function createRun(data, { seed, taskId = "t1", mode = "task" }) {
  const task = structuredClone(data.tasks.find((t) => t.id === taskId));
  const run = { v: 1, seed, mode, taskId, actions: [], state: null };
  run.state = E.newGame({ seed, mode, task, coef: data.coef, cards: data.cards, start: data.start, blocks: data.blocks });
  return run;
}
// 한 걸음: {t:"plan",plan} · {t:"deck",ids} · {t:"commit",actions} · {t:"advance",how} · {t:"yearEnd",choices}
export function step(run, a) {
  let out = null;
  const s = run.state;
  if (a.t === "plan") run.state = E.setPlan(s, a.plan);
  else if (a.t === "deck") run.state = E.setDeck(s, a.ids);
  else if (a.t === "commit") { out = E.commit(s, a.actions); run.state = out.state; }
  else if (a.t === "advance") { out = E.advance(s, a.how); run.state = out.state; }
  else if (a.t === "yearEnd") run.state = E.yearEnd(s, a.choices);
  else throw new Error("모르는 걸음 " + a.t);
  run.actions.push(a);
  return out;
}
export function replay(data, saved) {
  const run = createRun(data, saved);
  for (const a of saved.actions) step(run, a);
  return run;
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
export const saveRun = (run) => kv("readwrite", (s) => s.put({ v: run.v, seed: run.seed, mode: run.mode, taskId: run.taskId, actions: run.actions, state: run.state }, "run")).catch(() => {});
export const loadRun = () => kv("readonly", (s) => s.get("run")).catch(() => null);
export const clearRun = () => kv("readwrite", (s) => s.delete("run")).catch(() => {});
export const loadProfile = async () => (await kv("readonly", (s) => s.get("profile")).catch(() => null)) ?? { unlocked: [], best: {}, records: [] };
export const saveProfile = (p) => kv("readwrite", (s) => s.put(p, "profile")).catch(() => {});
// 판이 끝나면 기록을 쌓는다(RUN-13). 같은 판 번호로 다시 해도 따로 쌓인다
export async function record(run) {
  const p = await loadProfile(), e = run.state.ended, key = `${run.seed}:${run.mode}`;
  p.records.push({ date: new Date().toISOString().slice(0, 10), seed: run.seed, mode: run.mode, taskId: run.taskId, score: Math.round(e.score), grade: e.grade, line: e.line, medals: e.medals });
  const best = p.best[key];
  const isBest = best === undefined || e.score > best;
  if (isBest) p.best[key] = Math.round(e.score);
  for (const id of e.unlock) if (!p.unlocked.includes(id)) p.unlocked.push(id);
  await saveProfile(p);
  return { isBest, prev: best };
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
    if (typeof how !== "number" && r.stops.length) break;
  }
  run.state = s;
  run.actions.push({ t: "advance", how });
  return months;
}
