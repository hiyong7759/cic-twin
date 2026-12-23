// 화면 쪽 다리(web/game/index.js) 검사 — 한 달씩 나눠 진행해도 엔진의 한 번 진행과 같아야 한다(RUN-07 · RUN-12 재생).
import test from "node:test";
import assert from "node:assert/strict";
import { loadData, makeBotSet } from "../../scripts/game/runner.mjs";
import { createRun, step, advanceMonths, replay } from "../../web/game/index.js";
import { stateHash, commit } from "../../web/game/engine/index.js";

const data = loadData();
const bot = makeBotSet(data).normal("housing");

for (const how of [1, 3, "complete", "event"]) {
  test(`RUN-07 한 달씩 나눈 진행(${how}) == 한 번 진행, 재생도 같다`, () => {
    const a = createRun(data, { seed: 5 }), b = createRun(data, { seed: 5 });
    for (const r of [a, b]) { step(r, { t: "plan", plan: bot.plan(r.state) }); step(r, { t: "deck", ids: null }); }
    for (let k = 0; k < 6 && a.state.phase === "run"; k++) {
      const act = bot.next(a.state, 0);
      if (act && commit(a.state, [act]).results[0].ok) { step(a, { t: "commit", actions: [act] }); step(b, { t: "commit", actions: [act] }); }
      advanceMonths(a, how); step(b, { t: "advance", how });
      assert.equal(stateHash(a.state), stateHash(b.state));
    }
    assert.equal(stateHash(replay(data, a).state), stateHash(a.state));
  });
}
