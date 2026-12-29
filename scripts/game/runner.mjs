// 실행기 바닥 — 판 하나를 봇으로 끝까지 돌린다. 화면 없이 엔진만 부른다(ENG-01).
// 규칙: BAL-10(돌리는 판) · BAL-11(봇은 사람과 같은 길) · BAL-09(초회 플레이 기준).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { makeCoef } from "../../web/game/engine/coef.js";
import { newGame, setPlan, setDeck, commit, advance, yearEnd } from "../../web/game/engine/index.js";
import { makeBots, hasMove } from "./bots.mjs";
import { ctxOf } from "../../web/game/engine/ctx.js";
import { rng } from "../../web/game/engine/rng.js";

const D = join(dirname(fileURLToPath(import.meta.url)), "../../web/game/data");
const J = (p) => JSON.parse(readFileSync(join(D, p), "utf8"));

// real = 지도에서 만든 자료(web/data/game, 저장소에 없음)로 재기. 기본은 합성 자료(BLK-09)
export function loadData({ real = false } = {}) {
  const coefJson = J("coef.json"), design = J("coef.design.json");
  const cards = J("cards.json").cards;
  const at = real ? "../../data/game/" : "fixture/";
  const blocks = J(at + "blocks.json").blocks;
  const coef = makeCoef(coefJson, design);
  return {
    coefJson, design, coef, cards, tasks: J("tasks.json").tasks, balance: J("balance.json").balance, start: J(at + "start.json"), blocks,
    cardMap: new Map(cards.map((c) => [c.id, c])), parcelMin: coef.get("parcelMin"),
  };
}

export function makeBotSet(data) {
  return makeBots(data);
}

// 판 하나. 돌려주는 것 = 최종 상태 + 재는 값(할 일 없는 달·쓴 카드 종류).
export function playGame(data, { seed, taskId = "t1", bot, coef = data.coef, tasks = data.tasks }) {
  const task = structuredClone(tasks.find((t) => t.id === taskId));
  let s = newGame({ seed, mode: "task", task, coef, cards: data.cards, start: data.start, blocks: data.blocks });
  s = setPlan(s, bot.plan(s));
  s = setDeck(s, bot.deck(s));
  const u = (...k) => rng(seed, "bot", ...k);
  const stat = { months: 0, idleMonths: 0, used: new Set(), actions: 0 };
  let guard = 0;
  while (s.phase !== "ended" && guard++ < 1000) {
    if (s.phase === "yearEnd") { s = yearEnd(s, bot.yearEnd?.(s) ?? {}); continue; }
    const picks = bot.picks?.(s, ctxOf(s)) ?? [];
    if (picks.length) s = commit(s, picks).state;
    stat.months++;
    if (!hasMove(s, data, u, [s.month, "m"])) stat.idleMonths++; // BAL-01: 쓸 수 있는 돈으로 놓을 수 있는 카드가 0개인 달
    for (let ix = 0; ix < data.balance["bot.maxPerMonth"]; ix++) {
      const a = bot.next(s, ix);
      if (!a) break;
      const r = commit(s, [a]);
      if (!r.results[0].ok) break;
      s = r.state;
      stat.actions++;
      stat.used.add(a.cardId);
    }
    s = advance(s, 1).state;
  }
  return { state: s, stat };
}
