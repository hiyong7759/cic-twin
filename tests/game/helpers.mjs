// 시험 공통 — 생성된 계수·카드와 합성 자료(BLK-09)를 읽어 판을 연다.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { makeCoef } from "../../web/game/engine/coef.js";
import { newGame, setPlan, setDeck } from "../../web/game/engine/index.js";

const D = join(dirname(fileURLToPath(import.meta.url)), "../../web/game/data");
const J = (p) => JSON.parse(readFileSync(join(D, p), "utf8"));
export const data = {
  coefJson: J("coef.json"), design: J("coef.design.json"), cards: J("cards.json").cards,
  tasks: J("tasks.json").tasks, start: J("fixture/start.json"), blocks: J("fixture/blocks.json").blocks,
};
export const coef = makeCoef(data.coefJson, data.design);
export const task = (id) => structuredClone(data.tasks.find((t) => t.id === id));

export function open({ seed = 1, taskId = "t1", coefOverride, mode = "task" } = {}) {
  return newGame({ seed, mode, task: task(taskId), coef: coefOverride ?? coef, cards: data.cards, start: data.start, blocks: data.blocks });
}
// 계획·덱까지 확정한 축소판(t1)
export const PLAN3 = { housing: 40, shop: 30, traffic: 30 };
export function ready(opts = {}) {
  return setDeck(setPlan(open(opts), opts.plan ?? PLAN3), null);
}
