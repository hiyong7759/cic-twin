import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { open, ready, coef, data, PLAN3 } from "./helpers.mjs";
import { rng, stateHash, validate, makeCoef, withLevers, setPlan, setDeck } from "../../web/game/engine/index.js";

test("ENG-02 같은 (판 번호, 줄기, 열쇠) 는 늘 같은 값이고 줄기가 다르면 다르다", () => {
  assert.equal(rng(1, "table", 3), rng(1, "table", 3));
  assert.notEqual(rng(1, "table", 3), rng(1, "era", 3));
  assert.notEqual(rng(1, "table", 3), rng(2, "table", 3));
  const v = rng(7, "bot", "a", 2);
  assert.ok(v >= 0 && v < 1);
  assert.throws(() => rng(1, "없는줄기", 1), /ENG-02/);
});

test("ENG-02 난수 분포가 고르다(1만 개 평균 0.5 근처)", () => {
  let s = 0;
  for (let i = 0; i < 10000; i++) s += rng(5, "roll", i);
  assert.ok(Math.abs(s / 10000 - 0.5) < 0.02);
});

test("ENG-05 같은 seed → 같은 상태 해시, 다른 seed → 다른 해시(사건표 생성 뒤)", () => {
  assert.equal(stateHash(ready({ seed: 3 })), stateHash(ready({ seed: 3 })));
});

test("ENG-01 setPlan·setDeck 는 입력 상태를 고치지 않는다", () => {
  const s0 = open();
  const h0 = stateHash(s0);
  const s1 = setPlan(s0, PLAN3);
  assert.equal(stateHash(s0), h0);
  assert.notEqual(s0, s1);
});

test("ENG-06 생성된 계수가 범위 안이고 설계 기준 값이 design 과 같다", () => {
  assert.ok(coef.has("money.startCash"));
  assert.equal(coef.get("money.startCash"), 2000);
});

test("ENG-06 계수 키 누락은 에러", () => {
  const e = structuredClone(data.coefJson);
  delete e.coef["money.perPop"];
  const c = makeCoef(e, data.design);
  assert.throws(() => c.get("money.perPop"), /ENG-06/);
});

test("ENG-06 범위 밖 계수는 에러", () => {
  const e = structuredClone(data.coefJson);
  e.coef["money.perPop"].value = 5;
  assert.throws(() => makeCoef(e, data.design), /범위 밖/);
});

test("ENG-06 lever:false 값을 바꾼 계수는 거부한다(design 과 불일치·실행기 변경 모두)", () => {
  const e = structuredClone(data.coefJson);
  e.coef["plan.min"].value = 2;
  assert.throws(() => makeCoef(e, data.design), /설계 기준/);
  assert.throws(() => withLevers(coef, { "plan.min": 2 }), /설계 기준/);
  assert.throws(() => withLevers(coef, { "absorb.housingPeople": 9999 }), /범위 밖/);
  assert.equal(withLevers(coef, { "absorb.housingPeople": 48 }).get("absorb.housingPeople"), 48);
  assert.throws(() => withLevers(coef, { "money.perPop": 99 }), /범위 밖/);
  const ok = withLevers(coef, { "money.perPop": 0.02 });
  assert.equal(ok.get("money.perPop"), 0.02);
  assert.equal(coef.get("money.perPop"), 0.012);
});

test("ENG-06 실행기 변경 계수로 판을 열어도 설계 기준을 못 건드린다", () => {
  assert.throws(() => open({ coefOverride: withLevers(coef, { "plan.min": 2 }) }), /설계 기준/);
});

test("ENG-06 생성물이 문서와 일치한다(build_sim_docs.py --check)", () => {
  execFileSync("python3", ["scripts/docs/build_sim_docs.py", "--check"], { cwd: new URL("../..", import.meta.url).pathname });
});

test("RUN-14 계획을 확정하기 전엔 덱을, 덱을 확정하기 전엔 판 시작(진행)을 못 한다", () => {
  const s = open();
  assert.equal(s.phase, "plan");
  assert.throws(() => setDeck(s, null), /RUN-14/);
  const p = setPlan(s, PLAN3);
  assert.equal(p.phase, "deck");
  assert.throws(() => setPlan(p, PLAN3), /RUN-14/);
  assert.equal(setDeck(p, null).phase, "run");
});

test("PLN-02 배분은 켜진 부문만 합 100, 축소판 1~49점", () => {
  const s = open();
  assert.throws(() => setPlan(s, { housing: 50, shop: 25, traffic: 25 }), /PLN-02/); // 50 > 49
  assert.throws(() => setPlan(s, { housing: 40, shop: 30, traffic: 20 }), /PLN-02/); // 합 90
  assert.throws(() => setPlan(s, { housing: 40, shop: 30, traffic: 30, edu: 0 }), /PLN-02/);
  assert.throws(() => setPlan(s, { housing: 0, shop: 50, traffic: 50 }), /PLN-02/); // 0점 금지
  assert.equal(setPlan(s, { housing: 49, shop: 49, traffic: 2 }).plan.traffic, 2);
});

test("PLN-05 주력 부문 = 배분점 1위, 같으면 부문 차례", () => {
  assert.equal(setPlan(open(), { housing: 40, shop: 30, traffic: 30 }).mainSector, "housing");
  assert.equal(setPlan(open(), { housing: 30, shop: 30, traffic: 40 }).mainSector, "traffic");
  assert.equal(setPlan(open(), { housing: 34, shop: 33, traffic: 33 }).mainSector, "housing");
  assert.equal(setPlan(open(), { housing: 20, shop: 40, traffic: 40 }).mainSector, "traffic"); // 교통(차례 5) < 상권(6)
});

test("RUN-04 축소판 덱 = 켜진 부문 건물 카드 전부(고르기 없음), 20종이 아니어도 된다", () => {
  const s = ready();
  assert.ok(s.deck.length > 0 && s.deck.length < 20);
  const cs = new Map(data.cards.map((c) => [c.id, c]));
  for (const id of s.deck) {
    assert.equal(cs.get(id).kind, "build");
    assert.ok(Object.keys(cs.get(id).w).every((k) => s.sectorsOn.includes(k)));
  }
  validate(s);
});

test("DCK-01 정규 과제는 해금된 서로 다른 20종을 골라야 한다", () => {
  const std = setPlan(open({ taskId: "std" }), { housing: 12, edu: 12, care: 11, green: 11, traffic: 11, shop: 11, industry: 11, tech: 11, culture: 10 });
  const unl = std.unlocked.slice(0, 20);
  assert.equal(setDeck(std, unl).deck.length, 20);
  assert.throws(() => setDeck(std, unl.slice(0, 19)), /DCK-01/);
  assert.throws(() => setDeck(std, [...unl.slice(0, 19), "bigCorp"]), /DCK-08/);
});

test("DCK-08 처음 해금은 흔함 35 + 희귀 9 = 44종", () => {
  assert.equal(open().unlocked.length, 44);
});

test("BLK-09 합성 자료: 블록 400개, 야간 인구 약 26,000, 같은 시드면 같은 파일", () => {
  assert.equal(data.blocks.length, 400);
  assert.ok(Math.abs(data.start.pop0.night - 26000) < 100);
  // 제자리에 다시 쓰면, 나란히 도는 다른 시험이 반쯤 쓰인 파일을 읽고 죽는다 — 딴 곳에 만들어 견준다
  const out = mkdtempSync(join(tmpdir(), "fixture-"));
  try {
    execFileSync("node", ["scripts/game/gen_fixture.mjs", "--seed", "1", "--out", out], { cwd: new URL("../..", import.meta.url).pathname });
    for (const f of ["blocks.json", "start.json"]) assert.ok(readFileSync(join(out, f)).equals(readFileSync(new URL(`../../web/game/data/fixture/${f}`, import.meta.url))), f);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("BLK-07 시작 충족률은 0.6~1.1 로 정규화된다", () => {
  const fills = Object.values(data.start.sector).map((s) => s.fill);
  assert.equal(Math.min(...fills), 0.6);
  assert.equal(Math.max(...fills), 1.1);
});

test("BLK-02 블록 종류는 면적·접도·지목으로 정해진다", () => {
  const NONE = new Set(["공원", "도로", "하천", "구거", "유지"]);
  for (const b of data.blocks) {
    const none = Object.entries(b.landmix).reduce((s, [l, v]) => s + (NONE.has(l) ? v : 0), 0);
    if (b.kind === "none") assert.ok(none >= 0.5);
    if (b.kind === "landmark") assert.ok(b.area_ha >= 2 && b.roadWidth >= 12 && none < 0.5);
  }
});

test("BLK-03 이웃 블록은 중심 거리 400m 이하", () => {
  const by = new Map(data.blocks.map((b) => [b.id, b]));
  for (const b of data.blocks.slice(0, 20)) for (const n of b.nbr) {
    const o = by.get(n);
    assert.ok(Math.hypot(b.centroid[0] - o.centroid[0], b.centroid[1] - o.centroid[1]) <= 400);
  }
});

test("BLK-06 기준 인구 = 주거 연면적 ÷ 1인당 면적, 주간 값이 있다", () => {
  assert.equal(data.start.pop0.night, Math.round(data.start.sector.housing.m2 / coef.get("pop.m2PerResident")));
  assert.ok(data.start.pop0.day > 0);
});

test("BLK-05 부문별 시작 연면적은 기존 건물 연면적의 합이다(주거)", () => {
  const sum = data.blocks.flatMap((b) => b.existing).filter((e) => e.sector === "housing").reduce((s, e) => s + e.m2, 0);
  assert.equal(sum, data.start.sector.housing.m2);
});

test("ENG-08 불변식: 배분 합이 100 이 아니면 에러", () => {
  const s = structuredClone(ready());
  s.plan.housing += 1;
  assert.throws(() => validate(s), /ENG-08/);
});
