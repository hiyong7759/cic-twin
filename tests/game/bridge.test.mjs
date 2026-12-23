// 화면 쪽 다리(web/game/index.js) 검사 — 한 달씩 나눠 진행해도 엔진의 한 번 진행과 같아야 한다(RUN-07 · RUN-12 재생).
import test from "node:test";
import assert from "node:assert/strict";
import { loadData, makeBotSet } from "../../scripts/game/runner.mjs";
import { createRun, step, advanceMonths, replay, restore } from "../../web/game/index.js";
import { makeCoef } from "../../web/game/engine/coef.js";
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

test("RUN-12 규칙 값이 바뀌어도 하던 판을 잃지 않고 이어받는다. 이어받은 뒤 저장·재생도 같다", () => {
  const a = createRun(data, { seed: 5 }); step(a, { t: "plan", plan: bot.plan(a.state) }); step(a, { t: "deck", ids: null });
  for (let k = 0; k < 3; k++) { const act = bot.next(a.state, 0); if (act) step(a, { t: "commit", actions: [act] }); step(a, { t: "advance", how: 1 }); }
  const saved = JSON.parse(JSON.stringify(a)); assert.equal(restore(data, saved).moved, false);
  const json = structuredClone(data.coefJson); json.coef["mini.pinball.pegChip"].value += 1; json.coef["money.stallPenalty"].value *= 1.5;
  const next = { ...data, coef: makeCoef(json, data.design) }, r = restore(next, saved);
  assert.equal(r.moved, true); assert.equal(r.run.state.month, 3); assert.equal(r.run.state.cash, a.state.cash); assert.equal(Object.keys(r.run.state.occ).length, Object.keys(a.state.occ).length);
  step(r.run, { t: "advance", how: 1 }); const again = restore(next, JSON.parse(JSON.stringify(r.run)));
  assert.equal(again.moved, false); assert.equal(stateHash(again.run.state), stateHash(r.run.state));
  const gone = structuredClone(saved); gone.state.deck = [...gone.state.deck, "없는카드"]; assert.throws(() => restore(next, gone));
});
