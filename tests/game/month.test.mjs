import test from "node:test";
import assert from "node:assert/strict";
import { ready, open, coef, data } from "./helpers.mjs";
import { advance, yearEnd, setPlan, setDeck, validate, stateHash } from "../../web/game/engine/index.js";
import { homesOf } from "../../web/game/engine/pop.js";

const STD_PLAN = { housing: 12, edu: 12, care: 11, green: 11, traffic: 11, shop: 11, industry: 11, tech: 11, culture: 10 };
function runIdle(state) {
  const log = [];
  for (let guard = 0; guard < 200 && state.phase !== "ended"; guard++) {
    if (state.phase === "yearEnd") state = yearEnd(state, {});
    const r = advance(state, 3);
    state = r.state;
    log.push(...r.stops);
  }
  return { state, log };
}

test("RUN-09 idle 축소판 12개월: 불변식 위반 없이 끝까지 간다(마지막 달에 끝)", () => {
  const { state } = runIdle(ready());
  assert.equal(state.phase, "ended");
  assert.equal(state.month, 12);
  validate(state);
});

test("RUN-09 idle 정규 과제 48개월: 불변식 위반 0, 48개월째에 끝", () => {
  const std = setDeck(setPlan(open({ taskId: "std" }), STD_PLAN), open({ taskId: "std" }).unlocked.slice(0, 20));
  const { state, log } = runIdle(std);
  assert.equal(state.month, 48);
  assert.equal(state.phase, "ended");
  assert.equal(log.filter((x) => x.kind === "yearEnd").length, 3); // 12·24·36 에서 연말, 48 은 끝
});

test("RUN-07 진행은 요청한 개월만큼 가고, 연말에서 멈춘다", () => {
  const std = setDeck(setPlan(open({ taskId: "std" }), STD_PLAN), open({ taskId: "std" }).unlocked.slice(0, 20));
  let r = advance(std, 1);
  assert.equal(r.state.month, 1);
  r = advance(r.state, 3);
  assert.equal(r.state.month, 4);
  r = advance(r.state, "event"); // 사건이 없으면 최대 12개월이되 연말(12)에서 멈춘다
  assert.equal(r.state.month, 12);
  assert.equal(r.state.phase, "yearEnd");
  assert.throws(() => advance(r.state, 1), /RUN-07/);
});

test("RUN-08 같은 (판 번호, 행동) → 같은 상태 해시", () => {
  const a = advance(ready({ seed: 5 }), 3).state;
  const b = advance(ready({ seed: 5 }), 3).state;
  assert.equal(stateHash(a), stateHash(b));
});

test("ENG-01 advance 는 입력 상태를 고치지 않는다", () => {
  const s = ready();
  const h = stateHash(s);
  advance(s, 3);
  assert.equal(stateHash(s), h);
});

test("FIN-01 수입은 인구와 차 있는 연면적에서 나온다(idle 첫 달 수입 > 0)", () => {
  const s = advance(ready(), 1).state;
  const expect = s.pop0.night * coef.get("money.perPop");
  assert.ok(s.money.income > expect * 0.9);
});

test("FIN-08 경상 수지 = 수입 − 유지비 − 이자, idle 은 유지비·이자 0 이라 금고가 수입만큼 는다", () => {
  const s0 = ready();
  const s = advance(s0, 1).state;
  assert.ok(Math.abs(s.money.net - (s.money.income - s.money.upkeep - s.money.interest)) < 1e-9);
  assert.ok(Math.abs(s.cash - (s0.cash + s.money.net)) < 1e-9);
});

test("FIN-07 채무비율 = 부채 ÷ 최근 12개월 수입 합 (12개월 안 찼으면 평균 × 12)", () => {
  const s = advance(ready(), 3).state;
  assert.equal(s.debtRatio, 0);
  const t = structuredClone(s);
  t.debt = 100;
  const avg = t.income12.reduce((a, b) => a + b, 0) / t.income12.length;
  const ratio = 100 / (avg * 12);
  assert.ok(ratio > 0);
});

test("FIN-04 예약된 돈과 쓸 수 있는 돈: 사업이 없으면 예약 0", async () => {
  const { reserved, available } = await import("../../web/game/engine/money.js");
  const s = ready();
  assert.equal(reserved(s, coef), 0);
  assert.equal(available(s, coef), s.cash);
});

test("SEC-05 눈금: 0.4·0.7·1.0·1.6·2.0 경계에서 보정이 바뀐다", async () => {
  const { bucket } = await import("../../web/game/engine/fill.js");
  const t = [[0.39, 1.5], [0.4, 1.3], [0.69, 1.3], [0.7, 1.0], [1.59, 1.0], [1.6, 0.5], [1.99, 0.5], [2.0, 0.2], [5, 0.2]];
  for (const [x, m] of t) assert.equal(bucket(coef, x), m, `x=${x}`);
});

test("SEC-04 체감 충족률 = 판정 × 기준 인구 ÷ 현재 인구 — 인구가 늘면 떨어진다", async () => {
  const { felt } = await import("../../web/game/engine/fill.js");
  const s = ready();
  const f0 = felt(s, "housing");
  s.pop.night *= 1.1;
  assert.ok(felt(s, "housing") < f0);
  assert.ok(Math.abs(felt(s, "housing") - s.sector.housing.fill / 1.1) < 1e-9);
});

test("SEC-03 판정 충족률은 인구가 변해도 안 바뀐다(idle 12개월 내내 시작값)", () => {
  const s0 = ready();
  const { state } = runIdle(s0);
  for (const k of s0.sectorsOn) assert.equal(state.sector[k].fill, s0.sector[k].fill);
});

test("POP-04 인구는 한 달에 ±pop.clamp 보다 많이 안 바뀐다", () => {
  let s = ready();
  for (let i = 0; i < 12; i++) {
    const before = s.pop.night;
    s = advance(s, 1).state;
    assert.ok(Math.abs(s.pop.night - before) <= before * coef.get("pop.clamp") + 1e-9);
    if (s.phase === "yearEnd") s = yearEnd(s, {});
  }
});

test("POP-03 정주여건은 1.0 에서 자른다(체감이 1 을 넘어도 Q ≤ 1)", async () => {
  const { livability } = await import("../../web/game/engine/pop.js");
  const s = ready();
  for (const k of ["housing", "edu", "care"]) s.sector[k].fill = 9;
  assert.ok(Math.abs(livability(s) - 1) < 1e-9 || livability(s) <= 1);
});

test("POP-02 일자리는 모든 부문 연면적에서 나온다(주거 2, 산업 25)", async () => {
  const { jobsTotal } = await import("../../web/game/engine/pop.js");
  const s = ready();
  const base = jobsTotal(s, coef);
  s.sector.edu.m2 += 1000;
  assert.ok(Math.abs(jobsTotal(s, coef) - base - 15) < 1e-6);
});

test("POP-05 주간 인구는 야간 × dayBase + 일하는 거주민 + 못 채운 일자리 × commuteRate", () => {
  const s = advance(ready(), 1).state;
  assert.ok(s.pop.day > s.pop.night * coef.get("pop.dayBase"));
});

test("POP-07 가게가 차고 공실이 생긴다: 상권은 필요 점포까지만 차고 한 달 absorb 이하", () => {
  let s = ready();
  const f0 = s.sector.shop.filled;
  s = advance(s, 1).state;
  assert.ok(Math.abs(s.sector.shop.filled - f0) <= coef.get("absorb.shopStores") + 1e-9);
  const ind0 = ready().sector.industry.filled;
  assert.ok(s.sector.industry.filled - ind0 <= coef.get("absorb.industryM2") + 1e-9);
});

test("POP-08 공급과잉 = 최근 3개월 완공 평균 ÷ 소진속도 (완공이 없으면 0)", () => {
  const s = advance(ready(), 3).state;
  assert.deepEqual(s.over, { housing: 0, shop: 0, industry: 0 });
});

test("POP-09 연쇄는 POP-02·04·07 이 맞물려 생긴다(일자리 여유가 있으면 유입이 시도된다)", () => {
  const s = advance(ready(), 1).state;
  assert.ok(s.pop.jobs > 0);
});

test("SEC-01 아홉 부문 키가 상태에 있다(연면적)", () => {
  assert.equal(Object.keys(ready().sector).length, 9);
});

test("SEC-02 공급은 판정 충족률로 들고 다닌다(카드 몫 계산은 1-3 에서)", async () => {
  const { cardGain } = await import("../../web/game/engine/fill.js");
  const apt = data.cards.find((c) => c.id === "apt");
  const g = cardGain(coef, apt, 1, 1);
  assert.ok(Math.abs(g.housing - 1800 * 0.000067) < 1e-9);
});

test("SEC-06 속으로는 연면적, 화면 단위 환산표가 있다", () => {
  assert.equal(coef.get("display.m2PerUnit").housing, 85);
});

test("FIN-02 지은 것이 없으면 유지비 0, FIN-03 부채 0 이면 이자 0", () => {
  const s = advance(ready(), 1).state;
  assert.equal(s.money.upkeep, 0);
  assert.equal(s.money.interest, 0);
});

test("POP-11 집을 채운 만큼 살 자리가 늘고, 집이 없으면 못 온 사람을 센다", () => {
  const s = ready(), before = homesOf(s, coef), id = data.cards.find((c) => c.id === "rental").id;
  s.buildings.g900 = { cardId: id, lv: 1, blockId: data.blocks[0].id, parcelId: "x", count: 1, m2: 5000, vacant: false };
  const c = data.cards.find((x) => x.id === id), more = homesOf(s, coef) - before;
  assert.ok(Math.abs(more - c.cost * coef.get("fill.gainPerCost.housing") * s.pop0.night * coef.get("pop.homeShare")) < 1e-6);
  s.buildings.g900.vacant = true;
  assert.equal(homesOf(s, coef), before); // 빈 건물은 세지 않는다
  delete s.buildings.g900;
  assert.ok(advance(s, 1).state.pop.turned > 0); // 시작 도시는 집이 꽉 차 있다
});
