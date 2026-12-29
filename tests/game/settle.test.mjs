import { readFileSync } from "node:fs";
import { taskNum } from "../../web/game/engine/judge.js";
import test from "node:test";
import assert from "node:assert/strict";
import { ready, readyStd, open, data, coef, findParcel, build, runMonths, task } from "./helpers.mjs";
import { makeCoef, advance, yearEnd, commit, stateHash, validate } from "../../web/game/engine/index.js";
import { yearMults, yearChecks, yearBase, termMults, gradeOf, finish } from "../../web/game/engine/settle.js";
import { pledgeRate, evalGoals } from "../../web/game/engine/judge.js";
import { buildTable, noticeMet } from "../../web/game/engine/events.js";
import { ctxOf } from "../../web/game/engine/ctx.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
function coefWithGrades(g) {
  const c = structuredClone(data.coefJson), d = structuredClone(data.design);
  c.coef.grades = { value: g, lever: false, min: g, max: g, why: "시험용" };
  c.coef["assist.graceMonths"].value = 0; // 패배 시점 시험은 FAL-08 유예를 끄고 본다
  d.fixed.grades = g;
  return makeCoef(c, d);
}
const GR = { SA: 1000, A: 500, B: 200, C: 100, D: 0 };
const NOGRACE = (() => { const c = structuredClone(data.coefJson); c.coef["assist.graceMonths"].value = 0; return makeCoef(c, data.design); })();
const to = (s, k) => { while (s.phase === "run" && s.month < k) s = advance(s, 1).state; return s; };

test("EVT-01 사건표는 판 시작에 통째로 펴지고 같은 판 번호면 같다, 행동이 바꾸지 못한다", () => {
  const a = ready({ seed: 4 }), b = ready({ seed: 4 }), c = ready({ seed: 5 });
  assert.equal(a.events.table.length, 12);
  assert.deepEqual(a.events.table, b.events.table);
  assert.notDeepEqual(a.events.table, c.events.table);
  const w = findParcel(a, { minArea: 5000, road: true });
  const t = build(a, "store", w).state;
  assert.deepEqual(advance(t, 3).state.events.table, a.events.table);
  for (const r of a.events.table) { assert.equal(r.shock, null); assert.deepEqual(r.recruits, []); }
});

test("EVT-04 소식: 자재비 ×0.85~1.15 · 업체 제안 ×0.8 (켜진 부문) · 인력 시장 · 금리 변동 3개월", () => {
  const t = buildTable(1, coef, ["housing", "shop", "traffic"], 48);
  const all = t.flatMap((r) => r.news);
  assert.ok(all.some((n) => n.kind === "material") && all.some((n) => n.kind === "offer") && all.some((n) => n.kind === "labor") && all.some((n) => n.kind === "rate"));
  for (const n of all) {
    if (n.kind === "material") assert.ok(n.mult >= 0.85 && n.mult <= 1.15);
    if (n.kind === "offer") { assert.equal(n.mult, 0.8); assert.ok(["housing", "shop", "traffic"].includes(n.sector)); }
    if (n.kind === "rate") { assert.equal(Math.abs(n.delta), 0.01); assert.equal(n.months, 3); }
  }
  assert.ok(t.every((r) => r.news.length === 1 || r.news.length === 2));
});

test("EVT-04 소식 효과: 자재비는 그 달 확정 비용, 인력 시장은 그 달 유입, 금리는 3개월 이자", () => {
  let s = ready();
  s.events.table[0].news = [{ kind: "material", mult: 0.9 }, { kind: "offer", sector: "shop", mult: 0.8 }];
  s.events.table[1].news = [{ kind: "rate", delta: 0.01, months: 3 }];
  s.events.table[2].news = [];
  s.events.table[3].news = [];
  s.events.table[4].news = [];
  s = advance(s, 1).state;
  assert.equal(s.events.mods.material, 0.9);
  assert.deepEqual(s.events.mods.offer, { sector: "shop", mult: 0.8 });
  s.debt = 1200;
  s = advance(s, 1).state;
  assert.deepEqual(s.events.rate, { delta: 0.01, until: 4 });
  near(s.money.interest, (1200 * 0.05) / 12);
  s = advance(s, 2).state; // 3·4 월
  near(s.money.interest, (1200 * 0.05) / 12);
  s = advance(s, 1).state; // 5 월: 끝
  near(s.money.interest, (1200 * 0.04) / 12);
});

test("EVT-04 업체 제안은 지정 부문 카드 한 건에만 적용된다", () => {
  let s = ready();
  s.events.mods = { offer: { sector: "shop", mult: 0.8 } };
  const w = findParcel(s, { minArea: 5000, road: true });
  const w2 = findParcel(s, { minArea: 5000, road: true, skip: new Set([w.parcelId]) });
  const p0 = commit(s, [{ type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }]);
  const first = p0.results[0].preview.cost;
  const second = commit(p0.state, [{ type: "build", cardId: "store", blockId: w2.blockId, parcelId: w2.parcelId }]).results[0].preview.cost;
  s.events.mods = {};
  const base = commit(s, [{ type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }]).results[0].preview.cost;
  near(first / base, 0.8);
  near(second / base, 1); // 두 번째는 제안 없이(반복 배율은 완공된 횟수로 센다)
  s.events.mods = { offer: { sector: "shop", mult: 0.8 } };
  const hs = commit(s, [{ type: "build", cardId: "busStop", blockId: w.blockId, parcelId: w.parcelId }]).results[0].preview.cost;
  s.events.mods = {};
  near(hs, commit(s, [{ type: "build", cardId: "busStop", blockId: w.blockId, parcelId: w.parcelId }]).results[0].preview.cost); // 교통 카드는 그대로
});

test("EVT-05 공고: 마감 달에 조건이 맞으면 금고 + 금액, 마감은 진행을 멈춘다", () => {
  let s = ready();
  s.events.table[0].news = [];
  s.events.table[0].notice = { id: "n1", post: 1, deadline: 3, amount: 500, cond: { t: "fill", s: "shop", v: 0.5 } };
  s.events.table[1].news = []; s.events.table[2].news = [];
  s = advance(s, 1).state;
  assert.equal(s.events.notices.length, 1);
  const r = advance(s, "event");
  assert.ok(r.stops.some((x) => x.kind === "noticeClose" && x.met));
  assert.equal(r.state.month, 3);
  assert.equal(r.state.events.notices.length, 0);
  assert.ok(r.state.cash > s.cash + 400);
  // 조건 불발이면 금액 없음: 같은 판에서 조건만 바꿔 금고 차이가 정확히 금액
  let u = ready();
  u.events.table[0].news = [];
  u.events.table[0].notice = { id: "n1", post: 1, deadline: 3, amount: 500, cond: { t: "fill", s: "shop", v: 9 } };
  u.events.table[1].news = []; u.events.table[2].news = [];
  u = advance(u, 1).state;
  const r2 = advance(u, "event");
  assert.ok(r2.stops.some((x) => x.kind === "noticeClose" && !x.met));
  near(r.state.cash - r2.state.cash, 500, 1e-9);
});

test("EVT-05 순위 조건은 켜진 부문 판정 충족률의 순위로 본다", () => {
  const s = ready();
  const top = s.sectorsOn.reduce((a, b) => (s.sector[b].fill > s.sector[a].fill ? b : a));
  const low = s.sectorsOn.reduce((a, b) => (s.sector[b].fill < s.sector[a].fill ? b : a));
  assert.equal(noticeMet(s, { t: "rank", s: top, v: 1 }), true);
  assert.equal(noticeMet(s, { t: "rank", s: low, v: 1 }), false);
  assert.equal(noticeMet(s, { t: "rank", s: low, v: 3 }), true);
});

test("PLN-06 공약이행률: 배분대로 돈을 쓰면 100, 한 부문에만 쓰면 낮다, 안 썼으면 50", () => {
  const s = ready();
  assert.equal(pledgeRate(s), 50);
  s.pledge = [{ seg: 0, c: 100, w: { housing: 0.4 } }, { seg: 0, c: 100, w: { shop: 0.3 } }, { seg: 0, c: 100, w: { traffic: 0.3 } }];
  // 실제 비중 = 주거 .4/3... 합이 1 이 아닐 수 있어 100 비율로 다시
  s.pledge = [{ seg: 0, c: 40, w: { housing: 1 } }, { seg: 0, c: 30, w: { shop: 1 } }, { seg: 0, c: 30, w: { traffic: 1 } }];
  near(pledgeRate(s), 100);
  s.pledge = [{ seg: 0, c: 100, w: { housing: 1 } }];
  near(pledgeRate(s), 100 * (1 - 0.5 * (0.6 + 0.3 + 0.3)));
});

test("PLN-06 재정비 구간은 구간 계획으로 따로 평가해 기간 가중 평균한다", () => {
  const s = ready();
  s.month = 12;
  s.planHistory = [{ from: 1, plan: { housing: 40, shop: 30, traffic: 30 } }, { from: 7, plan: { housing: 100, shop: 0, traffic: 0 } }];
  s.pledge = [{ seg: 0, c: 40, w: { housing: 1 } }, { seg: 0, c: 30, w: { shop: 1 } }, { seg: 0, c: 30, w: { traffic: 1 } }, { seg: 1, c: 10, w: { housing: 1 } }];
  near(pledgeRate(s), (6 * 100 + 6 * 100) / 12);
  s.pledge[3] = { seg: 1, c: 10, w: { shop: 1 } };
  near(pledgeRate(s), (6 * 100 + 6 * 0) / 12);
});

test("SCR-07 연차 조건의 지금 상태: 성립 · 아직 · 놓침 · 해당 없음", () => {
  const floor = coef.get("judge.floor"), at = (over, start, now, declared) => Object.fromEntries(yearChecks({ features: { agg: true }, sector: { edu: { fill: now } }, year: { overMonths: over, startFill: { edu: start }, aggDeclared: declared } }, coef).map((c) => [c.k, c.st]));
  assert.deepEqual(at(0, floor - 0.1, floor - 0.05, false), { agg: "wait", supplyCtrl: "ok", fillGap: "wait" });
  assert.deepEqual(at(1, floor - 0.1, floor, true), { agg: "ok", supplyCtrl: "lost", fillGap: "ok" });
  assert.equal(at(0, floor, floor - 0.1, false).fillGap, "none");
});

test("SCR-04 연차 배수: 공급 조절(과잉 달 없음) ×1.5 · 부족한 걸 채움(연초 미달 → 연말 충족) ×1.5 · 집적은 꺼짐", () => {
  const s = ready();
  assert.deepEqual(yearMults(s, coef), { supplyCtrl: 1.5 });
  s.year.overMonths = 1;
  assert.deepEqual(yearMults(s, coef), {});
  s.year.overMonths = 0;
  s.year.startFill.housing = 0.5;
  s.sector.housing.fill = 0.6;
  assert.deepEqual(yearMults(s, coef), { supplyCtrl: 1.5 }); // 연초 미달이었고 연말도 미달
  s.sector.housing.fill = 0.7;
  assert.deepEqual(yearMults(s, coef), { supplyCtrl: 1.5, fillGap: 1.5 });
  s.features.agg = true; s.year.aggDeclared = true;
  assert.equal(yearMults(s, coef).agg, 2.0);
});

test("SCR-03 그 해 기본점수 = 완공 점수 + 재고 × 10% − 감점", () => {
  const s = ready();
  s.year.completedScore = 100; s.year.penalty = 5;
  s.buildings.g1 = { score: 200 };
  near(yearBase(s, coef), 100 + 20 - 5);
});

test("SCR-05 연점수 = 그 해 기본점수 × 연차 배수 × 연차 가중(1·1.4·2.0·2.8)", () => {
  let s = ready({ taskId: "std" ? "t1" : "t1" });
  s.year.completedScore = 100;
  const r = advance(to(s, 11), 1);
  const y = r.state.yearScores[0];
  near(y.weight, 1);
  near(y.score, y.base * 1.5 * 1);
  assert.deepEqual(coef.get("score.yearWeight"), [1, 1.4, 2.0, 2.8]);
});

test("SCR-06 임기 배수: 공약이행률 구간 · 무철거 · 균형(가장 높은 칸 하나) · 계획 안 바꿈", () => {
  const s = ready();
  s.pledge = [{ seg: 0, c: 40, w: { housing: 1 } }, { seg: 0, c: 30, w: { shop: 1 } }, { seg: 0, c: 30, w: { traffic: 1 } }];
  s.month = 12;
  let m = termMults(s, coef);
  assert.equal(m.pledge, 2.8); assert.equal(m.noDemolish, 1.2); assert.equal(m.noReplan, 1.3);
  for (const k of s.sectorsOn) s.sector[k].fill = 1.2;
  assert.equal(termMults(s, coef).balance, 5.0);
  for (const k of s.sectorsOn) s.sector[k].fill = 0.95;
  assert.equal(termMults(s, coef).balance, 2.5);
  for (const k of s.sectorsOn) s.sector[k].fill = 0.65;
  assert.equal(termMults(s, coef).balance, undefined);
  s.demolitions = 1;
  assert.equal(termMults(s, coef).noDemolish, undefined);
  s.replanCount = 1;
  assert.equal(termMults(s, coef).noReplan, undefined);
  s.replanCount = 3; // 2회째부터 상한이 회당 −0.4: 3회면 2.8 − 0.8
  near(termMults(s, coef).pledge, 2.0);
  s.replanCount = 0;
  s.pledge = [{ seg: 0, c: 100, w: { housing: 1 } }]; // 이행률 40 → 구간 밖
  assert.equal(termMults(s, coef).pledge, undefined);
});

test("SCR-08 연말 결산: 성립 개수만큼 금고 +600 · 업그레이드 · 새 카드 한 종(후보 셋, 덱의 한 종과 교체)", () => {
  let s = readyStd(["store", "apt"]);
  s = to(s, 12);
  assert.equal(s.phase, "yearEnd");
  const st = s.settle;
  assert.equal(st.reward.cash, 600 * st.checks);
  assert.equal(st.reward.upgrades, st.checks);
  assert.ok(st.reward.newCardOffer.length <= 3);
  assert.ok(st.reward.newCardOffer.every((id) => data.cards.find((c) => c.id === id).rarity === "rare" && !s.unlocked.includes(id)));
  const again = to(readyStd(["store", "apt"]), 12);
  assert.deepEqual(again.settle.reward.newCardOffer, st.reward.newCardOffer); // 판 번호로 정해진다
  const c0 = s.cash;
  const deck0 = s.deck[0];
  const next = yearEnd(s, { upgrade: st.checks ? [s.deck[0]] : [], newCard: { id: st.reward.newCardOffer[0], replace: s.deck[1] } });
  near(next.cash, c0 + st.reward.cash);
  assert.equal(next.phase, "run");
  assert.equal(next.deck.length, 20);
  assert.ok(next.deck.includes(st.reward.newCardOffer[0]) && !next.deck.includes(s.deck[1]));
  assert.equal(next.year.n, 2);
  assert.equal(next.settle, null);
  if (st.checks) assert.equal(next.built[deck0].lv, 2);
  assert.throws(() => yearEnd(s, { upgrade: [deck0, deck0, deck0, deck0, deck0] }), /SCR-08/);
  assert.throws(() => yearEnd(s, { newCard: { id: "store", replace: s.deck[0] } }), /SCR-08/);
  assert.throws(() => yearEnd(next, {}), /SCR-08/);
});

test("SCR-08 다음 해 집계가 초기화되고 연초 판정 = 지금 판정", () => {
  let s = to(readyStd(), 12);
  s.sector.housing.fill = 0.5;
  const n = yearEnd(s, {});
  assert.equal(n.year.completedScore, 0);
  assert.equal(n.year.startFill.housing, 0.5);
  assert.equal(n.year.overMonths, 0);
});

// 과제 t1 의 목표 문턱(tasks.json)을 읽는다 — 숫자를 시험에 또 쓰지 않는다
const T1 = JSON.parse(readFileSync(new URL("../../web/game/data/tasks.json", import.meta.url))).tasks.find((x) => x.id === "t1");
const FILL_OK = taskNum(coef, T1.goals.bronze[0].v) + 0.05;
const POP_OK = taskNum(coef, T1.goals.silver[0].v);

test("SCR-09 최종 점수 = 연점수 합 × 임기 배수, 판이 끝나고 목표·등급이 나온다(축소판 임기 끝)", () => {
  let s = ready();
  s.sector.housing.fill = FILL_OK;
  s = to(s, 12);
  const e = s.ended;
  assert.equal(s.phase, "ended");
  near(e.score, e.sum * e.termMult);
  near(e.sum, s.yearScores.reduce((a, y) => a + y.score, 0));
  assert.equal(e.reason, "taskDone");
  assert.equal(e.medals.bronze, true);
  assert.equal(e.grade, gradeOf(coef, e.score, e.reason)); // 문턱은 실행기가 정한 값(BAL-15)
});

test("SCR-10 등급: 문턱 비교로 SA·A·B·C·D, 재정위기·소멸위험은 최고 D", () => {
  const c = coefWithGrades(GR);
  assert.equal(gradeOf(c, 1000, "term"), "SA");
  assert.equal(gradeOf(c, 999, "term"), "A");
  assert.equal(gradeOf(c, 500, "term"), "A");
  assert.equal(gradeOf(c, 200, "term"), "B");
  assert.equal(gradeOf(c, 100, "term"), "C");
  assert.equal(gradeOf(c, 0, "term"), "D");
  assert.equal(gradeOf(c, 5000, "crisis"), "D");
  assert.equal(gradeOf(c, 5000, "extinct"), "D");
  assert.equal(gradeOf(c, 5000, "fgrade"), "F"); // FAL-01
  assert.equal(gradeOf(coefWithGrades(null), 5000, "term"), null); // 문턱이 아직 없으면 등급도 없다
  let s = ready({ coefOverride: c });
  s = to(s, 12);
  assert.ok(["SA", "A", "B", "C", "D"].includes(s.ended.grade));
});

test("RUN-03 목표 3단: 🥉 기본 · 🥈 + 조건 · 🥇 + 점수(문턱이 숫자가 아니면 판정 보류)", () => {
  const s = ready();
  const ctx = ctxOf(s);
  s.sector.housing.fill = FILL_OK;
  s.pop.night = s.pop0.night * (POP_OK + 0.01);
  ctx.task.goals.gold[0].v = "balance";
  let g = evalGoals(s, ctx, 1e9, null);
  assert.deepEqual([g.bronze, g.silver, g.gold], [true, true, null]); // balance 가 아직 숫자가 아니다
  ctx.task.goals.gold[0].v = 500;
  g = evalGoals(s, ctx, 400, null);
  assert.deepEqual([g.bronze, g.silver, g.gold], [true, true, false]);
  assert.equal(evalGoals(s, ctx, 600, null).gold, true);
  s.pop.night = s.pop0.night;
  g = evalGoals(s, ctx, 600, null);
  assert.deepEqual([g.bronze, g.silver, g.gold], [true, false, false]);
  s.sector.housing.fill = FILL_OK - 0.1;
  assert.equal(evalGoals(s, ctx, 600, null).bronze, false);
  ctx.task.goals.gold[0].v = "balance";
});

test("RUN-03 🥇 이면 과제의 희귀 카드를 해금한다", () => {
  let s = ready();
  const ctx = ctxOf(s);
  ctx.task.goals.gold[0].v = 0;
  s.sector.housing.fill = FILL_OK;
  s.pop.night = s.pop0.night * (POP_OK + 0.2); s.pop.inflowMult = 1;
  s = to(s, 12);
  ctx.task.goals.gold[0].v = "balance";
  if (s.ended.medals.gold) assert.deepEqual(s.ended.unlock, ["eduZone"]);
  assert.ok(s.ended.medals.bronze);
});

test("RUN-04 축소판: 12개월 · 켜진 세 부문 · 끄는 목록 전부 꺼짐 · F등급 없음 · 연말 핀볼만(RUN-15)", () => {
  const s = ready();
  assert.equal(s.length, 12);
  assert.deepEqual(s.sectorsOn, ["housing", "shop", "traffic"]);
  const { mini, ...rest } = s.features;
  assert.ok(Object.values(rest).every((v) => v === false));
  for (const k of ["main", "agg", "recruit", "replan", "landmark", "fgrade"]) assert.equal(rest[k], false);
  assert.deepEqual(mini, ["pinballYear"]);
  assert.equal(s.small, true);
  assert.equal(s.fail.f, 0);
});

test("FAL-06 축소판 실패: 켜진 세 부문 중 둘 이상이 하한선 아래인 달이 3개월 연속이면 과제 실패", () => {
  let s = ready({ coefOverride: NOGRACE });
  s.sector.housing.fill = 0.5; s.sector.shop.fill = 0.5;
  const r = advance(s, 3);
  assert.equal(r.state.ended.reason, "taskFail");
  assert.equal(r.state.month, 3);
  assert.ok(r.stops.some((x) => x.kind === "end"));
  assert.deepEqual(r.state.ended.medals, { bronze: false, silver: false, gold: false });
});

test("FAL-06 하나만 미달이거나 끊기면 세지 않는다", () => {
  let s = ready();
  s.sector.housing.fill = 0.5;
  s = advance(s, 3).state;
  assert.equal(s.phase, "run");
  s.sector.shop.fill = 0.5;
  s = advance(s, 2).state;
  s.sector.shop.fill = 0.9; // 끊김
  s = advance(s, 1).state;
  assert.equal(s.fail.floor, 0);
  assert.equal(s.phase, "run");
});

test("FAL-02 재정위기: 채무비율 40% 초과가 6개월 연속이면 끝, 등급은 최고 D", () => {
  let s = ready({ coefOverride: coefWithGrades(GR) });
  s.debt = 99999;
  const r = advance(s, "event");
  s = r.state;
  while (s.phase === "run") s = advance(s, 3).state;
  assert.equal(s.ended.reason, "crisis");
  assert.equal(s.ended.month, 6);
  assert.equal(s.ended.grade, "D");
});

test("FAL-03 소멸위험: 야간 인구가 기준의 70% 미만으로 6개월 연속이면 끝", () => {
  let s = ready({ coefOverride: NOGRACE });
  s.pop.night = s.pop0.night * 0.5;
  while (s.phase === "run") s = advance(s, 3).state;
  assert.equal(s.ended.reason, "extinct");
  assert.equal(s.ended.month, 6);
});

test("FAL-04 지면 그 자리에서 끝나고, 진행 중이던 해도 그 시점까지로 연점수에 센다", () => {
  let s = ready({ coefOverride: NOGRACE });
  s.sector.housing.fill = 0.5; s.sector.shop.fill = 0.5;
  s.year.completedScore = 100;
  s = advance(s, 12).state;
  assert.equal(s.month, 3);
  assert.equal(s.yearScores.length, 1);
  assert.ok(s.yearScores[0].base >= 100 - s.year.penalty);
  near(s.ended.sum, s.yearScores[0].score);
});

test("FAL-05 축소판엔 F등급이 없고 재정위기·소멸위험·축소판 실패가 있다", () => {
  const s = ready();
  assert.equal(s.features.fgrade, false);
  assert.equal(ctxOf(s).task.fail[0].t, "belowFloor");
});

test("FAL-07 실패 한 줄: {달}개월차 · {원인} · {등급}, 해지가 원인이면 그 사업 이름", () => {
  let s = ready({ coefOverride: coefWithGrades(GR) });
  s.sector.housing.fill = 0.5; s.sector.shop.fill = 0.5;
  s = advance(s, 3).state;
  assert.match(s.ended.line, /^3개월차 · .+ · (SA|A|B|C|D)$/);
  let t = ready();
  const w = findParcel(t, { minArea: 5000, road: true });
  t = build(t, "rowhouse", w).state;
  t.cash = -1000;
  t = advance(t, 1).state; t.cash = -1000;
  t = advance(t, 1).state;
  t.sector.housing.fill = 0.5; t.sector.shop.fill = 0.5;
  while (t.phase === "run") t = advance(t, 1).state;
  assert.match(t.ended.line, /연립주택 사업 해지/);
});

test("ENG-08 끝까지 간 판도 불변식을 통과한다", () => {
  validate(to(ready(), 12));
});

test("FAL-08 처음 assist.graceMonths 달은 패배 연속 달 수를 세지 않는다", () => {
  const g = coef.get("assist.graceMonths");
  let s = ready();
  for (let m = 0; m < g; m++) {
    for (const x of s.sectorsOn) s.sector[x].fill = 0.1;
    s = advance(s, 1).state;
    assert.equal(s.fail.floor, 0);
  }
  for (const x of s.sectorsOn) s.sector[x].fill = 0.1;
  s = advance(s, 1).state;
  assert.ok(s.fail.floor >= 1);
});

test("POP-10 야간 인구가 기준보다 적으면 유입 희망량 × assist.catchUp", async () => {
  const { popStep } = await import("../../web/game/engine/pop.js");
  const { withLevers } = await import("../../web/game/engine/coef.js");
  const base = ready();
  const run = (k, below) => {
    const s = structuredClone(base);
    s.pop.night = s.pop0.night * (below ? 0.9 : 1.1);
    s.sector.housing.m2 *= 2; // 주거 수용이 막지 않게
    const c = withLevers(coef, { "assist.catchUp": k, "absorb.housingPeople": coef.entries["absorb.housingPeople"].max, "pop.settleRate": 0.0005, "pop.laborRate": 1, "pop.jobsPerArea": coef.entries["pop.jobsPerArea"].min }); // 일자리 여유 0 · 정착 유입만 — 희망량이 상한에 안 걸리게
    const before = s.pop.night;
    popStep(s, c);
    return s.pop.night - before;
  };
  assert.ok(run(2, true) > run(1, true));
  assert.equal(run(2, false), run(1, false));
});

test("RUN-03 과제 숫자 칸은 \"coef:키\" 로 계수를 가리킨다", () => {
  assert.equal(taskNum(coef, "coef:goal.t1.bronzeFill"), coef.get("goal.t1.bronzeFill"));
  assert.equal(taskNum(coef, 0.5), 0.5);
  assert.equal(taskNum(coef, "balance"), "balance");
  assert.throws(() => taskNum(coef, "coef:없는.키"));
});
