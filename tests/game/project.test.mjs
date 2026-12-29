import { modsOf } from "../../web/game/engine/mods.js";
import test from "node:test";
import assert from "node:assert/strict";
import { ready, readyStd, data, coef, findParcel, build, runMonths, task } from "./helpers.mjs";
import { preview, commit, advance, withdraw, rng, validate, stateHash } from "../../web/game/engine/index.js";
import { reserved, available, monthlyUpkeep } from "../../web/game/engine/money.js";
import { parcelState } from "../../web/game/engine/actions.js";
import { ctxOf } from "../../web/game/engine/ctx.js";
import { cardScore, monthPenalty, stockScore } from "../../web/game/engine/score.js";
import { bucket, felt } from "../../web/game/engine/fill.js";

const card = (id) => data.cards.find((c) => c.id === id);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test("PRJ-06 미리보기와 확정 결과가 같다 — 무작위 행동 1,000건(되는지 · 비용 · 기간 · 점수 · 충족률 증감)", () => {
  let s = ready({ seed: 11 });
  const ctx = ctxOf(s);
  const ids = s.deck;
  const blocks = ctx.blocks;
  let okN = 0, badN = 0;
  for (let i = 0; i < 1000; i++) {
    const u = (k) => rng(11, "bot", i, k);
    const kind = u("t");
    let a;
    if (kind < 0.7) {
      const b = blocks[Math.floor(u("b") * blocks.length)];
      const p = b.parcels[Math.floor(u("p") * b.parcels.length)];
      a = { type: "build", cardId: ids[Math.floor(u("c") * ids.length)], blockId: b.id, parcelId: p.id, count: 1 + Math.floor(u("n") * 3) };
    } else if (kind < 0.8) {
      a = { type: "borrow", amount: Math.floor(u("a") * 3000) - 200 };
    } else if (kind < 0.85) {
      a = { type: "repay", amount: Math.floor(u("a") * 500) };
    } else {
      const b = blocks[Math.floor(u("b") * blocks.length)];
      a = b.existing.length ? { type: "demolish", bid: b.existing[0].bid } : { type: "demolish", bid: "없음" };
    }
    const p = preview(s, a);
    const h = stateHash(s);
    const r = commit(s, [a]);
    assert.equal(stateHash(s), h, "preview/commit 이 입력 상태를 고쳤다");
    assert.equal(r.results[0].ok, p.ok, JSON.stringify(a));
    if (p.ok) {
      okN++;
      const pr = r.state.projects[r.state.projects.length - 1];
      if (a.type === "build") {
        assert.equal(pr.total, p.cost); assert.equal(pr.months, p.months); assert.equal(pr.score, p.score);
      }
      if (a.type === "demolish") { assert.equal(pr.total, p.cost); assert.equal(pr.months, p.months); }
      s = r.state;
    } else badN++;
    if (i % 25 === 24) { s = advance(s, 1).state; if (s.phase !== "run") break; }
  }
  assert.ok(okN > 30 && badN > 30, `ok ${okN} bad ${badN}`);
});

test("PRJ-06 완공했을 때 충족률 증감·점수 적립이 미리보기와 같다", () => {
  for (const id of ["rowhouse", "store", "busStop", "nshop", "parking"]) {
    let s = ready();
    const where = findParcel(s, { minArea: 5000, road: true });
    const p = preview(s, { type: "build", cardId: id, blockId: where.blockId, parcelId: where.parcelId });
    assert.ok(p.ok, id);
    const f0 = structuredClone(Object.fromEntries(Object.entries(s.sector).map(([k, v]) => [k, v.fill])));
    s = build(s, id, where).state;
    while (!s.projects[0].done) s = advance(s, 1).state;
    for (const [k, v] of Object.entries(p.fillDelta)) near(s.sector[k].fill - f0[k], v, 1e-9);
    near(s.year.completedScore, p.score, 1e-9);
    assert.equal(Object.keys(s.buildings).length, 1);
  }
});

test("PRJ-02 짓는다: 비어 있는 필지·면적·블록 종류·동수를 검사한다", () => {
  const s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const mk = (x) => commit(s, [{ type: "build", cardId: "apt", ...x }]).results[0];
  assert.equal(mk({ blockId: w.blockId, parcelId: w.parcelId }).ok, true); // 아파트는 L: 4000㎡ 이상
  assert.equal(mk({ blockId: w.blockId, parcelId: w.parcelId, count: 4 }).ok, false);
  const small = findParcel(s, { minArea: 0, road: true });
  const tiny = ctxOf(s).blocks.flatMap((b) => b.parcels.map((p) => ({ b, p }))).find(({ b, p }) => b.kind !== "none" && p.area < 4000 && parcelState(s, ctxOf(s), p.id) === "empty");
  assert.equal(mk({ blockId: tiny.b.id, parcelId: tiny.p.id }).ok, false); // 좁다
  const none = ctxOf(s).blocks.find((b) => b.kind === "none");
  assert.equal(mk({ blockId: none.id, parcelId: none.parcels[0].id }).ok, false);
  const exist = ctxOf(s).blocks.find((b) => b.parcels.some((p) => p.bld.length));
  const ep = exist.parcels.find((p) => p.bld.length);
  assert.equal(mk({ blockId: exist.id, parcelId: ep.id }).ok, false); // 기존 건물이 있는 필지
  assert.equal(mk({ blockId: w.blockId, parcelId: "p없음" }).ok, false);
  const r = commit(s, [{ type: "build", cardId: "campusLM", blockId: w.blockId, parcelId: w.parcelId }]).results[0];
  assert.equal(r.ok, false); // 덱에 없는 카드
});

test("PRJ-02 동수만큼 비용·점수·기여·연면적이 곱해진다", () => {
  const s = ready();
  const w = findParcel(s, { minArea: 9000, road: true });
  const p1 = preview(s, { type: "build", cardId: "house", blockId: w.blockId, parcelId: w.parcelId, count: 1 });
  const p3 = preview(s, { type: "build", cardId: "house", blockId: w.blockId, parcelId: w.parcelId, count: 3 });
  near(p3.score, p1.score * 3, 1e-9);
  near(p3.fillDelta.housing, p1.fillDelta.housing * 3, 1e-12);
  assert.ok(p3.cost > p1.cost * 3); // 반복 배율이 동마다 늘어난다(DCK-06)
});

test("PRJ-06 확정하면 진행 중 사업이 생기고 돈은 그 달부터 나간다", () => {
  const s0 = ready();
  const w = findParcel(s0, { minArea: 5000, road: true });
  const r = build(s0, "store", w);
  assert.equal(r.state.cash, s0.cash); // 확정 즉시 나가지 않고 월 지출로 나간다(FIN-05)
  assert.equal(r.state.projects.length, 1);
  assert.equal(r.state.pledge.length, 1);
});

test("FIN-05 실제 지출은 매달 총액 ÷ 기간이다", () => {
  const s0 = ready();
  const w = findParcel(s0, { minArea: 5000, road: true });
  const r = build(s0, "rowhouse", w);
  const pr = r.state.projects[0];
  const s1 = advance(r.state, 1).state;
  near(s1.money.spend, pr.total / pr.months);
  near(s1.projects[0].paid, pr.total / pr.months);
});

test("FIN-04 예약된 돈 = 남은 총액의 절반, 쓸 수 있는 돈 = 금고 − 예약, 확정 가능은 총액×0.5 ≤ 쓸 수 있는 돈", () => {
  let s = ready();
  const w1 = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "rowhouse", w1).state;
  const total = s.projects[0].total;
  near(reserved(s, coef), total * 0.5);
  near(available(s, coef), s.cash - total * 0.5);
  const w2 = findParcel(s, { minArea: 5000, road: true, skip: new Set([w1.parcelId]) });
  s.cash = total * 0.5 + 10; // 쓸 수 있는 돈 10 — 새 사업 예약을 못 낸다
  const p = preview(s, { type: "build", cardId: "rowhouse", blockId: w2.blockId, parcelId: w2.parcelId });
  assert.equal(p.ok, false);
  assert.ok(p.budgetBar > 1, "예산선이 1 을 넘으면 ok:false");
  s.cash = 5000;
  const q = preview(s, { type: "build", cardId: "rowhouse", blockId: w2.blockId, parcelId: w2.parcelId });
  assert.ok(q.ok && q.budgetBar < 1);
  near(q.availableAfter, available(s, coef) - q.cost * 0.5);
});

test("DCK-04 비용 = 기준 비용 × 배분 배율 × 반복 × Lv × cardMult × 소식 (+진입도로)", () => {
  const s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const p = preview(s, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  const planMult = 1.3 - 0.02 * 30; // 상권 30점(PLAN3)
  near(p.cost, 70 * planMult);
  const s2 = structuredClone(s);
  s2.events.mods.material = 0.85;
  near(preview(s2, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }).cost, 70 * planMult * 0.85);
  s2.events.mods = { offer: { sector: "shop", mult: 0.8 } };
  near(preview(s2, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }).cost, 70 * planMult * 0.8);
  const s3 = structuredClone(s);
  assert.ok(Math.abs(preview(s3, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }).cost - p.cost) < 1e-12);
});

test("DCK-05 기간 = round(기준 기간 × 배분 배율 × monthsMult), 1~24개월", () => {
  const s = ready({ plan: { housing: 2, shop: 49, traffic: 49 } }); // 주거 2점 → 배율 1.26
  const w = findParcel(s, { minArea: 5000, road: true });
  const p = preview(s, { type: "build", cardId: "apt", blockId: w.blockId, parcelId: w.parcelId });
  assert.equal(p.months, 24); // round(20 × 1.26) = 25 → 24 로 자른다
  const s2 = ready({ plan: { housing: 49, shop: 49, traffic: 2 } });
  const q = preview(s2, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  assert.ok(q.months >= 1);
  assert.equal(preview(s2, { type: "build", cardId: "apt", blockId: w.blockId, parcelId: w.parcelId }).months, Math.round(20 * (1.3 - 0.02 * 49)));
});

test("DCK-09 진입도로가 없으면 비용 +cost.road.cost · 기간 +cost.road.months", () => {
  const s = ready();
  const yes = findParcel(s, { minArea: 5000, road: true });
  const no = findParcel(s, { minArea: 5000, road: false });
  const a = preview(s, { type: "build", cardId: "store", blockId: yes.blockId, parcelId: yes.parcelId });
  const b = preview(s, { type: "build", cardId: "store", blockId: no.blockId, parcelId: no.parcelId });
  near(b.cost - a.cost, coef.get("cost.road").cost);
  assert.equal(b.months - a.months, coef.get("cost.road").months);
  assert.ok(b.warnings.some((x) => x.includes("진입도로")));
});

test("DCK-06 같은 카드를 거듭 지으면 비싸진다 — n번째 배율 1 + cost.repeatStep × (n−1), 업그레이드하면 처음으로", () => {
  let s = ready();
  const used = new Set();
  const costs = [];
  for (let i = 0; i < 3; i++) {
    const w = findParcel(s, { minArea: 5000, road: true, skip: used });
    used.add(w.parcelId);
    s.events.mods = {}; // 이번 달 소식 배율은 빼고 본다
    costs.push(preview(s, { type: "build", cardId: "house", blockId: w.blockId, parcelId: w.parcelId }).cost);
    s = build(s, "house", w).state;
    while (s.projects.some((p) => !p.done)) s = advance(s, 1).state;
    s.cash = 5000; s.debt = 0;
  }
  near(costs[1] / costs[0], 1 + coef.get("cost.repeatStep"));
  near(costs[2] / costs[0], 1 + 2 * coef.get("cost.repeatStep"));
  // 3번째 완공으로 Lv2: 반복 횟수가 처음으로 돌아가고 Lv 배율 ×1.5
  assert.equal(s.built.house.lv, 2);
  assert.equal(s.built.house.sinceLv, 0);
  const w = findParcel(s, { minArea: 5000, road: true, skip: used });
  s.events.mods = {};
  near(preview(s, { type: "build", cardId: "house", blockId: w.blockId, parcelId: w.parcelId }).cost / costs[0], coef.get("cost.lvCost")[1]);
  // 동수 여럿: 한 번에 두 동이면 n 이 하나씩 늘어난 것으로 센다
  const p2 = preview(s, { type: "build", cardId: "house", blockId: w.blockId, parcelId: w.parcelId, count: 2 });
  near(p2.cost / costs[0], coef.get("cost.lvCost")[1] * (2 + coef.get("cost.repeatStep")));
});

test("DCK-07 많이 지으면 Lv 이 오르고, 충족률·점수 기본값은 Lv 만큼 늘어난다(Lv3 = 셋 몫)", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const base = preview(s, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  s.built.store = { total: 5, sinceLv: 0, lv: 3 };
  const lv3 = preview(s, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  near(lv3.fillDelta.shop / base.fillDelta.shop, 3, 1e-9);
  near(lv3.scoreParts.base / base.scoreParts.base, 3, 1e-9);
  near(lv3.cost / base.cost, 2.0, 1e-9);
  // 이미 지은 건물은 그대로: 완공된 건물은 자기 Lv 를 들고 있다
  s.built.store = { total: 2, sinceLv: 2, lv: 1 };
  const t = build(s, "store", w).state;
  while (t.projects.some((p) => !p.done)) Object.assign(t, advance(t, 1).state);
  assert.equal(t.built.store.total, 3);
  assert.equal(t.built.store.lv, 2);
  assert.equal(Object.values(t.buildings)[0].lv, 1);
});

test("DCK-07 한 단계 당김은 지은 횟수를 다음 문턱으로 올리고 Lv+1, 반복은 처음으로", async () => {
  const { upgradeCard } = await import("../../web/game/engine/cards.js");
  const s = ready();
  s.built.store = { total: 1, sinceLv: 1, lv: 1 };
  upgradeCard(s, "store");
  assert.deepEqual(s.built.store, { total: 3, sinceLv: 0, lv: 2 });
  upgradeCard(s, "store");
  assert.deepEqual(s.built.store, { total: 5, sinceLv: 0, lv: 3 });
  assert.equal(upgradeCard(s, "store"), false);
});

test("DCK-05 기간은 총액으로 적고 월 사업비로 나간다(비용 총액 = 매달 합)", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "rowhouse", w).state;
  const pr = s.projects[0];
  while (!s.projects[0].done) s = advance(s, 1).state;
  near(s.projects[0].paid, pr.total, 1e-6);
});

test("DCK-04 제도 카드도 비용 공식을 쓴다(효과 부문의 배분 배율)", () => {
  const s = readyStd(["shopLaw"]);
  const p = preview(s, { type: "policy", cardId: "shopLaw" });
  near(p.cost, 100 * (1.3 - 0.02 * 11));
});

test("PRJ-04 제도는 즉시 발효하고 판 끝까지 간다, 같은 제도는 한 번, 월 운영비가 든다", () => {
  let s = readyStd(["shopLaw", "fiscal", "store"]);
  const c0 = s.cash;
  const p = preview(s, { type: "policy", cardId: "shopLaw" });
  const r = commit(s, [{ type: "policy", cardId: "shopLaw" }]);
  assert.ok(r.results[0].ok);
  s = r.state;
  near(s.cash, c0 - p.cost);
  assert.equal(commit(s, [{ type: "policy", cardId: "shopLaw" }]).results[0].ok, false);
  near(monthlyUpkeep(s, coef), p.cost * 0.02);
  // 확정하는 카드에 곱해진다(상권 점수 ×1.3). 이미 확정한 것에는 소급하지 않는다
  const w = findParcel(s, { minArea: 5000, road: true });
  const afterLaw = preview(s, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  const noLaw = preview(readyStd(["shopLaw", "fiscal", "store"]), { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  near(afterLaw.score / noLaw.score, 1.3, 1e-9);
  // 유지비 ×0.9 제도
  const f = commit(s, [{ type: "policy", cardId: "fiscal" }]).state;
  assert.equal(modsOf(f, coef).upkeep, 0.9);
});

test("PRJ-05 행사는 규모 ×1·×2·×4 로 비용·점수가 커지고 쓴 달 점수에 바로 더한다", () => {
  const s = readyStd(["nightMarket"]);
  const [a, b, c] = [0, 1, 2].map((k) => preview(s, { type: "event", cardId: "nightMarket", scale: k }));
  near(b.cost / a.cost, 2); near(c.cost / a.cost, 4); near(c.score / a.score, 4);
  const r = commit(s, [{ type: "event", cardId: "nightMarket", scale: 1 }]);
  near(r.state.year.completedScore, b.score);
  near(r.state.cash, s.cash - b.cost);
  assert.equal(r.state.projects.length, 0);
  assert.equal(commit(s, [{ type: "event", cardId: "nightMarket", scale: 3 }]).results[0].ok, false);
});

test("PRJ-07 완공: 진행 == 기간이면 충족률·연면적이 오르고 건물이 생기며 멈춤 사유로 알린다", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const f0 = s.sector.shop.fill, m0 = s.sector.shop.m2;
  s = build(s, "store", w).state;
  const r = advance(s, "complete");
  assert.ok(r.stops.some((x) => x.kind === "complete"));
  assert.ok(r.state.sector.shop.fill > f0);
  near(r.state.sector.shop.m2 - m0, 100);
  assert.equal(Object.keys(r.state.buildings).length, 1);
  assert.equal(r.state.occ[w.parcelId].st, "site");
  assert.equal(r.state.built.store.total, 1);
});

test("PRJ-07 완공 공급량이 공급과잉 계산(POP-08)으로 간다", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "store", w).state;
  s = advance(s, "complete").state;
  assert.ok(s.supply.some((m) => m.shop > 0));
});

test("FIN-06 금고가 모자라면 월 지출 큰 사업부터 중단 +1, 위약금 = 총액 × 2%", () => {
  let s = ready();
  const used = new Set();
  const ids = [];
  for (const c of ["rowhouse", "store", "parking"]) {
    const w = findParcel(s, { minArea: 5000, road: true, skip: used });
    used.add(w.parcelId);
    s = build(s, c, w).state;
  }
  const mo = s.projects.map((p) => p.total / p.months);
  s.cash = mo.reduce((a, b) => a + b, 0) - 1; // 합보다 1 모자람 → 가장 큰 하나만 중단
  const big = s.projects.reduce((a, b) => (b.total / b.months > a.total / a.months ? b : a));
  const cash0 = s.cash;
  const r = advance(s, 1);
  const st = r.state.projects.find((p) => p.id === big.id);
  assert.equal(st.stall, 1);
  assert.equal(st.paid, 0);
  assert.equal(r.state.projects.filter((p) => p.stall === 1).length, 1);
  assert.ok(r.stops.some((x) => x.kind === "stall"));
  // 위약금이 나가고 나머지는 지불
  const others = mo.reduce((a, b) => a + b, 0) - big.total / big.months;
  const penalty = big.total * 0.02;
  near(r.state.cash, cash0 - others - penalty + r.state.money.net, 1e-6);
});

test("FIN-06 2개월 연속 중단이면 해지 — 낸 돈은 날아가고 공사 중단 현장, 매달 감점", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "rowhouse", w).state;
  s.cash = 0;
  s.pop.night = s.pop.night; // 수입은 돌아오지만 이번 달 사업비보다 작게
  s.cash = -1000;
  let r = advance(s, 1);
  assert.equal(r.state.projects[0].stall, 1);
  r.state.cash = -1000;
  r = advance(r.state, 1);
  assert.ok(r.state.projects[0].cancelled);
  assert.equal(r.state.occ[w.parcelId].st, "stalled");
  assert.equal(r.state.abandoned.length, 1);
  near(monthPenalty(r.state, coef), 30);
  assert.ok(r.stops.some((x) => x.kind === "cancel"));
});

test("FIN-06 다시 낼 수 있게 되면 중단 0 으로 돌아가 이어서 짓는다", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "rowhouse", w).state;
  s.cash = -1000;
  s = advance(s, 1).state;
  assert.equal(s.projects[0].stall, 1);
  s.cash = 9999;
  s = advance(s, 1).state;
  assert.equal(s.projects[0].stall, 0);
  assert.equal(s.projects[0].elapsed, 1);
});

test("FIN-03 차입은 한도(최근 12개월 수입 × 0.6)까지, 상환은 금고에서, 이자는 월 부채 × 4% ÷ 12", () => {
  let s = ready();
  const lim = s.income12.length ? 0 : 0;
  const bad = commit(s, [{ type: "borrow", amount: 1e9 }]).results[0];
  assert.equal(bad.ok, false);
  const r = commit(s, [{ type: "borrow", amount: 1000 }]);
  assert.ok(r.results[0].ok);
  assert.equal(r.state.debt, 1000);
  assert.equal(r.state.cash, s.cash + 1000);
  const n = advance(r.state, 1).state;
  near(n.money.interest, (1000 * 0.04) / 12);
  const rp = commit(r.state, [{ type: "repay", amount: 400 }]);
  assert.equal(rp.state.debt, 600);
  assert.equal(commit(r.state, [{ type: "repay", amount: 5000 }]).results[0].ok, false);
});

test("FIN-02 지은 것은 매달 원가 × 0.4% 유지비를 먹는다", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "store", w).state;
  s = advance(s, "complete").state;
  const b = Object.values(s.buildings)[0];
  near(monthlyUpkeep(s, coef), b.cost * 0.004);
});

test("SCR-01 카드 점수 = 기본값 × 배분 배율 × 충족률 보정 × 제도 × 입지 × 도시단계(w 마다 합)", () => {
  const s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const p = preview(s, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId });
  const base = 70 * 0.2 * 1;
  const expect = base * Math.pow(30 / 10, 0.6) * bucket(coef, felt(s, "shop")) * 1 * 1 * 1;
  near(p.score, expect, 1e-9);
  // 확정할 때 고정: 이후 충족률이 바뀌어도 사업의 점수는 그대로
  const r = build(s, "store", w).state;
  const fixed = r.projects[0].score;
  r.sector.shop.fill = 9;
  assert.equal(r.projects[0].score, fixed);
});

test("SCR-01 음수 기여(w<0)는 점수에서 빼지 않는다(충족률에서만 뺀다)", () => {
  const s = readyStd(["industryLM"]);
  const ic = { id: "x", tier: "LM", cost: 100, w: { industry: 1.1, green: -0.1 } };
  const sc = cardScore(s, ctxOf(s), { ...ic }, 1, 1, ctxOf(s).blocks[0].id);
  assert.ok(sc.bySector.industry > 0 && sc.bySector.green === undefined);
});

test("SCR-01 충족률 보정: 과잉이면 점수가 깎이고 부족하면 늘어난다(체감 기준)", () => {
  const s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const hi = structuredClone(s); hi.sector.shop.fill = 1.7;
  const lo = structuredClone(s); lo.sector.shop.fill = 0.3;
  const a = { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId };
  assert.ok(preview(hi, a).score < preview(s, a).score && preview(lo, a).score > preview(s, a).score);
});

test("SCR-02 입지: 같은 블록·이웃 블록 완공 건물과의 궁합 — 상권 옆 상권은 ×0.6", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const w2 = ctxOf(s).blocks.find((b) => b.id === w.blockId).parcels.find((p) => p.id !== w.parcelId && p.area >= 1200 && parcelState(s, ctxOf(s), p.id) === "empty");
  const a2 = { type: "build", cardId: "store", blockId: w.blockId, parcelId: w2 ? w2.id : w.parcelId };
  const before = preview(s, a2);
  assert.equal(before.scoreParts.synergy, 1);
  s = build(s, "store", w).state;
  s = advance(s, "complete").state;
  if (w2) near(preview(s, a2).scoreParts.synergy, 0.6);
  // 범위로 자른다: 같은 건물 여럿이면 0.5 아래로 안 간다
  s.buildings.g90 = { ...Object.values(s.buildings)[0] };
  s.buildings.g91 = { ...Object.values(s.buildings)[0] };
  s.buildings.g92 = { ...Object.values(s.buildings)[0] };
  if (w2) near(preview(s, a2).scoreParts.synergy, 0.5);
});

test("SCR-02 입지: 그 블록의 동네 성격(남은 기존 건물 연면적이 가장 큰 부문)도 이웃 하나로 센다", () => {
  const s = ready(), ctx = ctxOf(s), w = findParcel(s, { minArea: 1500, road: true }), b = ctx.blockMap.get(w.blockId), was = b.existing;
  const a = { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId };
  const top = (list) => { b.existing = list; delete b.town; return preview(s, a); };
  try {
    near(top([{ bid: "x1", sector: "shop", m2: 900 }, { bid: "x2", sector: "housing", m2: 100 }]).scoreParts.synergy, 0.6);
    assert.equal(preview(s, a).why.at(-1).town, true);
    assert.equal(top([{ bid: "x1", sector: "shop", m2: 100 }, { bid: "x2", sector: "housing", m2: 900 }]).scoreParts.synergy, 1);
    const gone = structuredClone(s); gone.removedExisting = ["x2"]; near(preview(gone, a).scoreParts.synergy, 0.6);
  } finally { b.existing = was; delete b.town; }
});

test("SCR-02 도시단계: 적정 인구가 없으면 1, 있으면 현재 ÷ 적정(최저 0.3)", async () => {
  const { stageMult } = await import("../../web/game/engine/score.js");
  const s = ready();
  const ctx = ctxOf(s);
  assert.equal(stageMult(s, ctx, { scalePop: 0 }), 1);
  assert.equal(stageMult(s, ctx, { scalePop: s.pop.night * 2 }), 0.5);
  assert.equal(stageMult(s, ctx, { scalePop: s.pop.night * 10 }), 0.3);
  assert.equal(stageMult(s, ctx, { scalePop: s.pop.night / 2 }), 1);
});

test("SCR-03 재고 점수는 지금 서 있는 내 건물 점수의 합이고 철거하면 뺀다", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "store", w).state;
  s = advance(s, "complete").state;
  near(stockScore(s), s.year.completedScore);
  const bid = Object.keys(s.buildings)[0];
  s = commit(s, [{ type: "demolish", buildingId: bid }]).state;
  while (s.projects.some((p) => !p.done)) s = advance(s, 1).state;
  assert.equal(stockScore(s), 0);
});

test("PRJ-09 철거: 기존 건물을 빼면 그 건물 몫의 충족률·연면적이 빠지고 필지가 비며 철거 횟수가 오른다", () => {
  let s = ready();
  const ctx = ctxOf(s);
  const b = ctx.blocks.find((x) => x.existing.some((e) => e.sector === "shop"));
  const e = b.existing.find((x) => x.sector === "shop");
  const f0 = s.sector.shop.fill, m0 = s.sector.shop.m2;
  const p = preview(s, { type: "demolish", bid: e.bid });
  assert.ok(p.ok);
  near(p.cost, e.m2 * coef.get("cost.buildUnit.shop") * (e.m2 <= 500 ? 0.10 : e.m2 <= 5000 ? 0.15 : 0.20));
  s = commit(s, [{ type: "demolish", bid: e.bid }]).state;
  assert.equal(parcelState(s, ctx, e.parcel), "demolishing");
  assert.equal(commit(s, [{ type: "build", cardId: "store", blockId: b.id, parcelId: e.parcel }]).results[0].ok, false); // 철거 중엔 못 쓴다
  assert.equal(commit(s, [{ type: "demolish", bid: e.bid }]).results[0].ok, false);
  while (s.projects.some((x) => !x.done)) s = advance(s, 1).state;
  assert.ok(s.sector.shop.fill < f0 && s.sector.shop.m2 < m0);
  near(f0 - s.sector.shop.fill, (data.start.sector.shop.fill * e.m2) / data.start.sector.shop.m2, 1e-9);
  assert.equal(s.demolitions, 1);
  assert.ok(s.removedExisting.includes(e.bid));
  assert.equal(s.log.filter((l) => l.kind === "lossValue").length, 1);
});

test("PRJ-09 규모별 기간·비용률: 소형 1개월 10% · 중형 3개월 15% · 대형 6개월 20%", () => {
  const s = ready();
  const es = ctxOf(s).blocks.flatMap((b) => b.existing);
  const pick = (f) => es.find(f);
  const sm = pick((e) => e.m2 <= 500), mid = pick((e) => e.m2 > 500 && e.m2 <= 5000), lg = pick((e) => e.m2 > 5000);
  assert.equal(preview(s, { type: "demolish", bid: sm.bid }).months, 1);
  assert.equal(preview(s, { type: "demolish", bid: mid.bid }).months, 3);
  assert.equal(preview(s, { type: "demolish", bid: lg.bid }).months, 6);
});

test("PRJ-09 새 건물일수록 아깝다: 잔존가치 = 신축비 × max(0, 1 − 나이 ÷ 40)", () => {
  const s = ready();
  const es = ctxOf(s).blocks.flatMap((b) => b.existing);
  const e = es.find((x) => x.age > 30 && x.sector === "housing");
  const young = es.find((x) => x.age < 5 && x.sector === "housing" && x.m2 > 1000);
  const pe = preview(s, { type: "demolish", bid: e.bid }), py = preview(s, { type: "demolish", bid: young.bid });
  near(pe.lossValue, e.m2 * coef.get("cost.buildUnit.housing") * (1 - e.age / 40));
  assert.ok(py.lossValue / (young.m2 * coef.get("cost.buildUnit.housing")) > pe.lossValue / (e.m2 * coef.get("cost.buildUnit.housing")));
});

test("PRJ-10 철수: 충족률·연면적을 빼고 빈 건물로 남긴다 — 유지비 ×2, 상권 차 있는 점포 감소, 빈 건물 감점", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "nshop", w).state;
  s = advance(s, "complete").state;
  s.cash = 9999;
  const bid = Object.keys(s.buildings)[0];
  const f1 = s.sector.shop.fill, m1 = s.sector.shop.m2, filled1 = s.sector.shop.filled, up1 = monthlyUpkeep(s, coef);
  assert.equal(withdraw(s, bid), true);
  assert.ok(s.sector.shop.fill < f1 && s.sector.shop.m2 < m1);
  assert.ok(s.sector.shop.filled < filled1);
  assert.equal(s.buildings[bid].vacant, true);
  near(monthlyUpkeep(s, coef), up1 * 2);
  near(monthPenalty(s, coef), s.buildings[bid].m2 * 0.002);
  assert.equal(withdraw(s, bid), false);
  // 이미 뺀 건물을 철거해도 공급량을 두 번 빼지 않는다
  const f2 = s.sector.shop.fill;
  s = commit(s, [{ type: "demolish", buildingId: bid }]).state;
  while (s.projects.some((p) => !p.done)) s = advance(s, 1).state;
  near(s.sector.shop.fill, f2, 1e-9);
});

test("ENG-04 확정은 되는 것만 하나씩 확정하고 안 되는 건 이유와 함께 거부한다", () => {
  const s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  const r = commit(s, [{ type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }, { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId }, { type: "공허" }]);
  assert.deepEqual(r.results.map((x) => x.ok), [true, false, false]);
  assert.ok(r.results[1].reasons.length > 0);
});

test("ENG-01 확정한 상태는 불변식을 통과하고 같은 입력은 같은 해시", () => {
  const w = findParcel(ready(), { minArea: 5000, road: true });
  const a = build(ready(), "store", w).state, b = build(ready(), "store", w).state;
  assert.equal(stateHash(a), stateHash(b));
  validate(a);
});
