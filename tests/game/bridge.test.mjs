// 화면 쪽 다리(web/game/index.js) 검사 — 한 달씩 나눠 진행해도 엔진의 한 번 진행과 같아야 한다(RUN-07 · RUN-12 재생).
import test from "node:test";
import assert from "node:assert/strict";
import { loadData, makeBotSet } from "../../scripts/game/runner.mjs";
import { createRun, step, advanceMonths, replay, restore } from "../../web/game/index.js";
import { makeCoef } from "../../web/game/engine/coef.js";
import * as E from "../../web/game/engine/index.js";
const { stateHash, commit } = E;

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

// 합성 자료의 필지에 빈자리(BLK-11)를 달아 지도 자료처럼 만든다
const padded = (n) => { const d = structuredClone(data.blocks); for (const b of d) for (const p of b.parcels) p.pads = { S: Array.from({ length: n(p) }, (_, i) => [b.centroid[0] + i * 30, b.centroid[1], 10, 0]) }; return { ...data, blocks: d }; };
const begin = (d) => { const r = createRun(d, { seed: 5 }); step(r, { t: "plan", plan: bot.plan(r.state) }); step(r, { t: "deck", ids: null }); r.state.cash = 1e6; return r; };
test("PRJ-02 · BLK-11 빈자리가 있는 만큼만 짓는다", () => {
  const d = padded(() => 2), r = begin(d), b = d.blocks.find((x) => x.kind !== "none" && x.parcels.some((p) => !p.bld.length)), p = b.parcels.find((x) => !x.bld.length), id = r.state.deck.find((k) => { const c = data.cardMap.get(k); return c.kind === "build" && c.tier === "S"; });
  const see = (count) => E.preview(r.state, { type: "build", cardId: id, blockId: b.id, parcelId: p.id, count });
  assert.ok(see(2).ok, see(2).reasons?.join()); assert.ok(see(3).reasons.includes("필지가 좁다"));
  p.pads = {}; assert.ok(see(1).reasons.includes("필지가 좁다"));
});
test("DCK-11 여러 채는 집·상가·공장만, 정류장은 길가 · 하천은 물가 · 공원 땅엔 공원만", () => {
  const seat = (gap) => [0, 0, 20, 0, gap], P = (land, pads) => ({ id: "x", area: 9e4, land, pads }), n = (id, p) => E.roomFor(data.coef, p, data.cardMap.get(id));
  const inland = P("?", { S: [seat(30)], M: [seat(30)], L: [seat(30)] }), street = P("?", { S: [seat(30), seat(3)] }), river = P("?", { W: [seat(9)], S: [seat(3)] }), park = P("공", { S: [seat(3)], M: [seat(3)], L: [seat(3)] });
  assert.deepEqual(["busStop", "streetTree", "house"].map((c) => [n(c, inland), n(c, street)]), [[0, 1], [0, 1], [1, 2]]);
  assert.deepEqual([n("stream", inland), n("stream", river)], [0, 1]);
  assert.deepEqual(["pocketPark", "park", "sportsCtr", "streetTree", "house", "factory", "hospital", "busStop"].map((c) => n(c, park)), [1, 1, 1, 1, 0, 0, 0, 0]);
  const r = begin(data), b = data.blocks.find((x) => x.kind !== "none" && x.parcels.some((p) => !p.bld.length && p.area > 9000)), p = b.parcels.find((x) => !x.bld.length && x.area > 9000), many = [];
  for (const c of data.cards.filter((x) => x.kind === "build")) { const v = E.preview(r.state, { type: "build", cardId: c.id, blockId: b.id, parcelId: p.id, count: 2 }); if (!v.reasons.some((x) => /하나씩/.test(x))) many.push(c.id); }
  assert.deepEqual(many.sort(), ["apt", "factory", "house", "nshop", "rental", "rowhouse", "warehouse", "youth"]);
  for (const c of data.cards) if (c.kind === "recruit") assert.ok(!/유치|이전|정비/.test(c.built ?? c.name), c.id);        // 지은 건물을 「○○ 유치」라 부르지 않는다
  const lm = (o) => ({ parcels: [{ pads: {} }], ...o }), at = (id, o) => E.padOf(lm(o), data.cardMap.get(id));
  assert.deepEqual([at("campusLM", { pad: 1 }), at("campusLM", { pad: 1, park: true }), at("cityParkLM", { pad: 1, park: true }), at("campusLM", { redo: 2 }), at("redevLM", { redo: 2 }), at("redevLM", { pad: 1 })], [1, null, 1, null, 2, null]);
});
test("RUN-12 · BLK-11 필지가 새로 나뉘면 하던 판의 건물을 빈자리로 옮겨 앉힌다", () => {
  const r = begin(data), S = r.state.deck.filter((k) => { const c = data.cardMap.get(k); return c.kind === "build" && c.tier === "S"; });
  for (const b of data.blocks.filter((x) => x.kind !== "none")) for (const p of b.parcels) if (r.state.projects.length < 6 && !p.bld.length) { const a = { type: "build", cardId: S[0], blockId: b.id, parcelId: p.id, count: 3 }; if (E.preview(r.state, a).ok) step(r, { t: "commit", actions: [a] }); }
  assert.ok(r.state.projects.length >= 3); step(r, { t: "advance", how: 2 });
  const next = padded((p) => (Number(p.id.replace(/\D/g, "")) % 2)); for (const b of next.blocks) b.parcels.forEach((p, i) => { p.id = p.id + "n"; }); for (const b of next.blocks) for (const e of b.existing) e.parcel += "n";
  const { run, moved } = restore(next, JSON.parse(JSON.stringify(r))), ctx = E.ctxOf(run.state), all = [...Object.values(run.state.buildings), ...run.state.projects.filter((p) => !p.done)];
  assert.equal(moved, true); assert.equal(run.state.cash, r.state.cash); assert.ok(all.length);
  assert.equal(new Set(all.map((x) => x.parcelId)).size, all.length);                         // 한 필지에 하나씩
  for (const x of all) assert.ok(E.roomFor(ctx.coef, ctx.parcelMap.get(x.parcelId), ctx.cardMap.get(x.cardId)) >= 1);
  step(run, { t: "advance", how: 1 });
});
