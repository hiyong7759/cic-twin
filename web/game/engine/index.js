// 엔진 입구 — 화면·실행기·시험은 여기서만 부른다(ENG-03).
export { newGame, setPlan, setDeck, renew, evenPlan, checkPlan, SECTOR_ORDER } from "./init.js";
export { makeCoef, withLevers } from "./coef.js";
export { rng } from "./rng.js";
export { stateHash } from "./hash.js";
export { validate } from "./validate.js";
export { advance, HARD } from "./advance.js";
export { yearEnd } from "./settle.js";
export { preview, commit } from "./actions.js";
export { withdraw } from "./removal.js";
// 화면이 보여 주는 값(쓸 수 있는 돈·차입 한도·필지 상태·과제 숫자) — 화면도 이 입구로만 읽는다
export { available, borrowLimit, monthlyIncome, monthlyUpkeep } from "./money.js";
export { parcelState, roomFor, seatsOf, padOf, planMult, unitCost } from "./actions.js";
export { taskNum } from "./judge.js";
export { ctxOf } from "./ctx.js";
export { termMults } from "./settle.js";
export { report } from "./report.js";
export { modsOf } from "./mods.js";
export { windOf, respondOptions, noticeAmount, noticeMet } from "./events.js";
export { clusters, aggNeed, aggPickable } from "./agg.js";
export { mainGate, MAIN_CARD } from "./main.js";
export { board, pinball, dice, puzzle, puzzleScore, around, miniOn } from "./mini.js";
export { cardUsable, smallDeck, mainSector, builtOf } from "./cards.js";
export { landmarkSpec, recruitSpec, buildingSector, specCard, tagsOf } from "./spec.js";
export { chance, freeLabor, taxYearly } from "./recruit.js";
export { felt, bandMult, bucket } from "./fill.js";
export { evalReplan } from "./actions.js";
