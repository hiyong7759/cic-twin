// 실행기·봇 검사(BAL-10/ENG-01). 규칙 번호를 이름에 쓴다.
import test from "node:test";
import assert from "node:assert/strict";
import { loadData, makeBotSet, playGame } from "../../scripts/game/runner.mjs";

const data = loadData();
const bots = makeBotSet(data);

test("ENG-01 같은 씨앗·같은 봇이면 같은 판", () => {
  const a = playGame(data, { bot: bots.normal("housing"), seed: 7 });
  const b = playGame(data, { bot: bots.normal("housing"), seed: 7 });
  assert.deepEqual(a, b);
});

test("BAL-10 축소판 한 판은 20ms 안팎(여유 10배)", () => {
  const t = Date.now();
  for (let i = 0; i < 10; i++) playGame(data, { bot: bots.normal("housing"), seed: i });
  assert.ok((Date.now() - t) / 10 < 200);
});

test("BAL-16 idle 봇은 축소판에서 동메달을 못 딴다", () => {
  for (let i = 0; i < 5; i++) assert.notEqual(playGame(data, { bot: bots.idle, seed: i }).grade, "bronze");
});
