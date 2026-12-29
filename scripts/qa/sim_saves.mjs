// /sim 검사용 저장판 — 봇이 정규 과제를 굴리며 「다음 달에 그 일이 벌어지는」 판을 골라 저장 형식 그대로 파일로 남긴다.
// 왜: 연말 결산·집적·돌발·미니게임은 몇십 달을 굴려야 나온다. 화면 검사마다 처음부터 굴리면 느려서 그 앞에서 이어하기로 들어간다(RUN-12).
// 쓰기: node scripts/qa/sim_saves.mjs 폴더 [이름,이름…]   이름 = y1 · last · agg · shock_leave · has_dice · has_puzzle · recruit_open · free_last(자유 판 마지막 달 — 연임 확인) · contract_due(다음 달에 유치 계약이 끝난다)
import { writeFileSync, mkdirSync } from "node:fs";
import { loadData, makeBotSet } from "../game/runner.mjs";
import * as G from "../../web/game/index.js";

const out = process.argv[2], want = (process.argv[3] ?? "y1,last,agg,shock_leave,has_dice,has_puzzle,recruit_open,free_last,contract_due").split(","), got = new Set();
const data = loadData({ real: true }), bots = makeBotSet(data), E = G.E;
mkdirSync(out, { recursive: true });
/** 앞에서 n 걸음까지만 다시 밟은 판을 저장 */
function keep(k, run, n) {
  if (!want.includes(k) || got.has(k)) return;
  const r = G.createRun(data, { seed: run.seed, taskId: run.taskId, unlocked: run.unlocked });
  for (const a of run.actions.slice(0, n)) G.step(r, a);
  if (k === "agg" && r.state.pinball) return;                 // 결산 놀이가 떠 있는 달이면 그것부터 가려 화면을 못 본다
  got.add(k); writeFileSync(`${out}/${k}.json`, JSON.stringify(r));
}
// 자유 판의 마지막 달(연임 확인). 위 판들과 따로 굴린다 — 섞으면 다른 저장판이 다른 씨앗으로 바뀐다
if (want.includes("free_last")) {
  const run = G.createRun(data, { seed: 1, taskId: "free", unlocked: data.cards.map((c) => c.id) }), bot = bots.normal("tech");
  G.step(run, { t: "plan", plan: bot.plan(run.state) }); G.step(run, { t: "deck", ids: bot.deck(run.state) });
  while (run.state.month < 47 && run.state.phase !== "ended") {
    if (run.state.phase === "yearEnd") { G.step(run, { t: "yearEnd", choices: bot.yearEnd?.(run.state) ?? {} }); continue; }
    for (let i = 0; i < 8; i++) { const a = bot.next(run.state, i); if (!a || !E.commit(run.state, [a]).results[0].ok) break; G.step(run, { t: "commit", actions: [a] }); }
    G.step(run, { t: "advance", how: 1 });
  }
  if (run.state.phase === "run") keep("free_last", run, run.actions.length);
}
// 유치 계약이 끝나기 한 달 앞(REC-06). 봇은 유치를 하지 않으므로 여기서만 후보에게 1년 감면을 내걸고, 온다는 곳을 아무 빈 땅에 앉힌다
if (want.includes("contract_due")) for (let seed = 1; seed <= 20 && !got.has("contract_due"); seed++) {
  const run = G.createRun(data, { seed, taskId: "std", unlocked: data.cards.map((c) => c.id) }), bot = bots.normal("tech"), act = (a) => E.commit(run.state, [a]).results[0].ok && (G.step(run, { t: "commit", actions: [a] }), true);
  G.step(run, { t: "plan", plan: bot.plan(run.state) }); G.step(run, { t: "deck", ids: bot.deck(run.state) });
  for (let g = 0; run.state.phase !== "ended" && g < 200 && !got.has("contract_due"); g++) {
    if (run.state.phase === "yearEnd") { G.step(run, { t: "yearEnd", choices: bot.yearEnd?.(run.state) ?? {} }); continue; }
    for (const c of run.state.recruits.map((x) => ({ ...x }))) {
      if (c.st === "open") act({ type: "negotiate", id: c.id, offer: { tax: 1, land: true, road: true } });
      if (c.st === "won") data.blocks.some((b) => b.parcels.some((q) => act({ type: "place", id: c.id, blockId: b.id, parcelId: q.id })));
    }
    for (let i = 0; i < 8; i++) { const a = bot.next(run.state, i); if (!a || !act(a)) break; }
    const n = run.actions.length; for (const s of G.step(run, { t: "advance", how: 1 }).stops) if (s.kind === "expire") keep("contract_due", run, n);
  }
}
for (let seed = 1; seed <= 20 && got.size < want.length; seed++) {
  const run = G.createRun(data, { seed, taskId: "std", unlocked: data.cards.map((c) => c.id) }), bot = bots.normal(["shop", "tech", "culture", "industry"][seed % 4]);
  G.step(run, { t: "plan", plan: bot.plan(run.state) }); G.step(run, { t: "deck", ids: bot.deck(run.state) });
  for (let g = 0; run.state.phase !== "ended" && g < 400; g++) {
    if (run.state.phase === "yearEnd") { G.step(run, { t: "yearEnd", choices: bot.yearEnd?.(run.state) ?? {} }); continue; }
    const p = bot.picks?.(run.state, E.ctxOf(run.state)) ?? []; if (p.length) G.step(run, { t: "commit", actions: p });
    for (let i = 0; i < 8; i++) { const a = bot.next(run.state, i); if (!a || !E.commit(run.state, [a]).results[0].ok) break; G.step(run, { t: "commit", actions: [a] }); }
    const n = run.actions.length, m = run.state.month;
    for (const c of run.state.chances) keep("has_" + c.kind, run, n);
    if (run.state.recruits.some((c) => c.st === "open")) keep("recruit_open", run, n);
    if (m === 11) keep("y1", run, n); if (m === 47) keep("last", run, n);
    for (const s of G.step(run, { t: "advance", how: 1 }).stops) keep(s.kind + (s.shock ? "_" + s.shock : ""), run, n);
  }
}
const miss = want.filter((k) => !got.has(k)); if (miss.length) { console.error("못 만든 저장판:", miss.join(", ")); process.exit(1); }
