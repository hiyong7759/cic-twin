// 정규 과제에서 열리는 것들 — 여건·돌발·집적·주력산업·유치·단지·재정비·F등급·연임·보고서.
import test from "node:test";
import assert from "node:assert/strict";
import { open, readyStd, coef, data, findParcel, STD_PLAN, build, runMonths } from "./helpers.mjs";
import { advance, commit, preview, yearEnd, renew, report, stateHash, setPlan, setDeck, modsOf, windOf, respondOptions, aggNeed, mainGate, cardUsable, landmarkSpec, evenPlan } from "../../web/game/engine/index.js";
import { ctxOf } from "../../web/game/engine/ctx.js";
import { aggStep, clusters } from "../../web/game/engine/agg.js";
import { mainStep } from "../../web/game/engine/main.js";
import { judgeStep } from "../../web/game/engine/judge.js";
import { eventStep, buildTable } from "../../web/game/engine/events.js";
import { recruitStep, chance, freeLabor } from "../../web/game/engine/recruit.js";
import { felt, bandMult } from "../../web/game/engine/fill.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
const ok = (r) => { assert.ok(r.results.every((x) => x.ok), JSON.stringify(r.results.map((x) => x.reasons ?? null))); return r.state; };
const bld = (cardId, blockId, over = {}) => ({ cardId, lv: 1, blockId, parcelId: "x" + Math.random(), count: 1, m2: 1000, score: 100, cost: 500, builtMonth: 0, vacant: false, kind: "build", form: null, ...over });
const landBlock = (s) => ctxOf(s).blocks.find((b) => b.kind === "landmark" && !b.existing.length);

// ---------- 여건 EVT-03 ----------
test("EVT-03 여건은 해마다 바뀌고 같은 판 번호면 같다, 축소판에는 없다", () => {
  const a = open({ taskId: "std", full: true, seed: 3 }), b = open({ taskId: "std", full: true, seed: 3 });
  assert.deepEqual(a.events.table.map((r) => r.era), b.events.table.map((r) => r.era));
  assert.equal(a.events.table.filter((r) => r.era).length, 4);
  assert.deepEqual(a.conditions, a.events.table[0].era);
  assert.ok(open().events.table.every((r) => !r.era && !r.shock && !r.chance));
});
test("EVT-03 바람과 난이도: 역풍이 많을수록 어렵다", () => {
  const w = windOf({ era: { econ: -1, fund: -1, industry: 0, popTrend: -1 }, outside: "park" });
  assert.deepEqual(w, { era: -1, outside: -1, hard: 5 });
  assert.deepEqual(windOf({ era: { econ: 1, fund: 0, industry: 1, popTrend: 0 }, outside: "none" }), { era: 1, outside: 0, hard: 1 });
});
test("EVT-03 경기는 수입·비용에, 산업 호황은 그 부문 점수에, 외부는 유입에 곱해진다", () => {
  const s = readyStd(["factory", "store"]);
  const w = findParcel(s, { minArea: 5000, road: true });
  const act = { type: "build", cardId: "factory", blockId: w.blockId, parcelId: w.parcelId };
  const p0 = preview(s, act);
  s.conditions = { era: { econ: -1, fund: 0, industry: 1, sector: "industry", popTrend: 0 }, outside: "exodus" };
  const p1 = preview(s, act), m = modsOf(s, coef);
  near(p1.cost / p0.cost, coef.get("era").cost[2]);
  near(p1.score / p0.score, coef.get("era").score);
  near(m.income, coef.get("era").income[2]);
  near(m.inflow, coef.get("outside").exodus.inflow);
});
test("EVT-03 연말에 내년 여건을 미리 보여 주고 다음 해부터 적용한다", () => {
  let s = readyStd([], { full: true, seed: 2 });
  while (s.phase === "run") s = advance(s, 3).state;
  assert.equal(s.phase, "yearEnd");
  assert.deepEqual(s.settle.next, s.events.table[12].era);
  assert.deepEqual(yearEnd(s, {}).conditions, s.events.table[12].era);
});

// ---------- 돌발 EVT-06·07 ----------
const shock = (s, kind) => { s.events.table[s.month] = { month: s.month + 1, news: [], notice: null, shock: { kind }, era: null, recruits: [] }; return advance(s, 1); };
test("EVT-06 돌발 표는 해마다 0~2회, 처음 두 달에는 없다", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const t = open({ taskId: "std", full: true, seed }).events.table;
    for (let y = 0; y < 4; y++) assert.ok(t.slice(y * 12, y * 12 + 12).filter((r) => r.shock).length <= 2);
    assert.ok(!t[0].shock && !t[1].shock);
  }
});
test("EVT-06 인근 개발은 판정이 가장 높은 경제 부문을 12개월, 국비 삭감은 공고 금액을 깎는다", () => {
  let r = shock(readyStd(), "rival");
  const sec = r.stops.find((x) => x.kind === "shock").sector;
  const econ = ["shop", "industry", "tech", "culture"];
  assert.equal(sec, econ.reduce((a, b) => (r.state.sector[b].fill > r.state.sector[a].fill ? b : a)));
  near(modsOf(r.state, coef).score[sec], coef.get("shock.rival").scoreMult);
  const s = readyStd();
  s.events.notices.push({ id: "n0", post: 0, deadline: 9, amount: 600, cond: { t: "fill", s: "green", v: 1 } });
  r = shock(s, "fundCut");
  assert.equal(r.state.events.notices.find((n) => n.id === "n0").amount, 300);
  near(modsOf(r.state, coef).fund, coef.get("shock.fundCut").subsidyMult);
});
test("EVT-06·PRJ-10 기업 철수: 대상은 난수 없이 정해지고 그 몫이 빠진다. EVT-07 A 는 6개월 뒤 되돌린다", () => {
  const s0 = readyStd();
  s0.cash = 9999;
  const before = s0.sector.industry.fill;
  const r = shock(s0, "leave");
  const t = r.state.events.pendingShock;
  assert.equal(t.targetKind, "existing");
  assert.ok(r.state.sector.industry.fill < before);
  assert.deepEqual(r.state.vacantExisting, [t.id]);
  const o = respondOptions(r.state, coef);
  const s1 = ok(commit(r.state, [{ type: "respond", choice: "A" }]));
  near(s1.cash, r.state.cash + (o.crisis ? o.fund : 0) - o.A.cost);
  assert.equal(commit(s1, [{ type: "respond", choice: "A" }]).results[0].ok, false);
  const s2 = runMonths(s1, coef.get("shock.respond").A.months);
  assert.deepEqual(s2.vacantExisting, []);
  near(s2.sector.industry.fill, before);
});
test("EVT-07 B 는 고른 부문의 절반 크기로 바뀌고, 답이 없으면 방치(C)다", () => {
  const s0 = readyStd(); s0.cash = 9999;
  const r = shock(s0, "leave");
  assert.equal(commit(r.state, [{ type: "respond", choice: "B", sector: "green" }]).results[0].ok, false);
  const t = r.state.events.pendingShock, tech = r.state.sector.tech.m2;
  let s1 = ok(commit(r.state, [{ type: "respond", choice: "B", sector: "tech" }]));
  for (let i = 0; i < 12; i++) { s1 = advance(s1, 1).state; if (s1.phase === "yearEnd") s1 = yearEnd(s1, {}); }
  if (s1.month < t.month + 12) s1 = advance(s1, 1).state;
  near(s1.sector.tech.m2 - tech, t.m2 * coef.get("shock.respond").B.share);
  const idle = advance(r.state, 1).state;
  assert.equal(idle.events.pendingShock, null);
  assert.deepEqual(idle.vacantExisting, [t.id]);
});

// ---------- 집적 AGG ----------
const cluster = (s, cardId, n, spread = false) => {
  const ctx = ctxOf(s), b0 = ctx.blocks.find((b) => b.nbr.length > 2);
  const far = ctx.blocks.filter((b) => b.id !== b0.id && !b0.nbr.includes(b.id));
  for (let i = 0; i < n; i++) s.buildings["t" + cardId + i] = bld(cardId, spread ? (i ? isolated(ctx, b0, far)[i - 1] : b0.id) : i % 2 ? b0.nbr[0] : b0.id);
};
const isolated = (ctx, b0, far) => { const out = [], used = new Set([b0.id, ...b0.nbr]); for (const b of far) if (!used.has(b.id)) { out.push(b.id); used.add(b.id); for (const n of b.nbr) used.add(n); } return out; };
test("AGG-01·02·04 이웃 블록에 쌓여 임계를 넘으면 선언하고 돈·수입·비용이 바뀐다, 한 번뿐이다", () => {
  const s = readyStd(["school"]), ctx = ctxOf(s), need = aggNeed(s, coef, "edu");
  cluster(s, "school", need - 1);
  aggStep(s, ctx, []);
  assert.deepEqual(s.aggs, {});
  s.buildings.last = bld("school", Object.values(s.buildings)[0].blockId);
  const cash = s.cash, stops = [], m0 = modsOf(s, coef);
  aggStep(s, ctx, stops);
  assert.equal(stops[0].tag, "edu");
  assert.equal(s.cash, cash + coef.get("agg.cash"));
  near(modsOf(s, coef).income, m0.income * coef.get("agg.incomeMult"));
  near(modsOf(s, coef).tagCost.edu, coef.get("agg.costMult"));
  near(modsOf(s, coef).inflow, coef.get("agg.fx").edu.inflow);
  aggStep(s, ctx, stops);
  assert.equal(stops.length, 1);
});
test("AGG-02 흩어 지으면 세지 않고, 빈 건물도 세지 않는다", () => {
  const s = readyStd(["school"]), ctx = ctxOf(s);
  cluster(s, "school", Math.min(5, isolated(ctx, ctx.blocks.find((b) => b.nbr.length > 2), ctx.blocks).length), true);
  assert.equal(clusters(s, ctx).edu.size, 1);
  const t = readyStd(["school"]);
  cluster(t, "school", 6);
  for (const b of Object.values(t.buildings)) b.vacant = true;
  assert.equal(clusters(t, ctxOf(t)).edu, undefined);
});
test("AGG-03 음식 태그는 근린상가 음식형과 전통시장, 전원도시는 녹지 판정까지 본다", () => {
  const s = readyStd(["nshop", "market"]), ctx = ctxOf(s);
  cluster(s, "nshop", 3);
  assert.equal(clusters(s, ctx).food, undefined);
  for (const b of Object.values(s.buildings)) b.form = "f";
  cluster(s, "market", 2);
  assert.equal(clusters(s, ctx).food.size, 5);
  aggStep(s, ctx, []);
  assert.ok(s.aggs.food);
  const g = readyStd(["park"]);
  cluster(g, "park", 6);
  aggStep(g, ctxOf(g), []);
  assert.equal(g.aggs.green, undefined);
  g.sector.green.fill = coef.get("agg.greenFill");
  aggStep(g, ctxOf(g), []);
  assert.ok(g.aggs.green);
});
test("AGG-05 집적이 생기면 그 태그 카드 하나를 한 단계 당긴다", () => {
  const s = readyStd(["school", "store"]);
  cluster(s, "school", 5);
  aggStep(s, ctxOf(s), []);
  assert.equal(commit(s, [{ type: "aggPick", tag: "edu", cardId: "store" }]).results[0].ok, false);
  const r = ok(commit(s, [{ type: "aggPick", tag: "edu", cardId: "school" }]));
  assert.equal(r.built.school.lv, 2);
  assert.deepEqual(r.aggPicks, []);
});
test("AGG-06 여건과 집적이 같은 부문에서 곱해진다", () => {
  const s = readyStd();
  s.aggs.tech = { month: 1 };
  s.conditions = { era: { econ: 0, fund: 0, industry: 1, sector: "tech", popTrend: 0 }, outside: null };
  near(modsOf(s, coef).score.tech, coef.get("era").score * coef.get("agg.fx").tech.score);
});

// ---------- 주력산업 MAI ----------
const pushMain = (s, sec = "tech") => { for (const k of s.sectorsOn) s.sector[k].fill = 0.8; s.sector[sec].fill = 1.6; s.money = { income: 100, upkeep: 0, interest: 0, spend: 0, net: 100 }; };
test("MAI-01 집중·기반을 같은 부문으로 6개월 이어야 선포한다, 깨지면 0부터", () => {
  const s = readyStd(), ctx = ctxOf(s), need = coef.get("main.sustain");
  pushMain(s);
  for (let i = 0; i < need - 1; i++) mainStep(s, ctx, []);
  assert.equal(s.main.hold, need - 1);
  s.sector.care.fill = 0.5;
  mainStep(s, ctx, []);
  assert.equal(s.main.hold, 0);
  assert.deepEqual(mainGate(s, coef).low, ["care"]);
  s.sector.care.fill = 0.8;
  const stops = [];
  for (let i = 0; i < need; i++) mainStep(s, ctx, stops);
  assert.ok(s.main.declared);
  assert.equal(stops[0].sector, "tech");
});
test("MAI-01 경상 수지가 적자면 기반이 아니다", () => {
  const s = readyStd();
  pushMain(s);
  s.money.upkeep = 200;
  assert.equal(mainGate(s, coef).base, false);
});
test("MAI-03 선포하면 과잉 보정이 풀리고 체감 분모·점수·유입·임기 배수가 바뀌고 전설 카드를 준다", () => {
  const s = readyStd(["incubator"]), ctx = ctxOf(s);
  pushMain(s);
  s.sector.tech.fill = 2.5;
  assert.equal(bandMult(s, coef, "tech"), 0.2);
  for (let i = 0; i < 6; i++) mainStep(s, ctx, []);
  assert.ok(bandMult(s, coef, "tech") >= 1);
  near(felt(s, "tech"), felt(s, "tech", true) / coef.get("main.extDemand"));
  near(modsOf(s, coef).score.tech, coef.get("main.scoreBonus"));
  near(modsOf(s, coef).inflow, coef.get("main.inflowBoost"));
  assert.equal(s.main.offer, "nationalLab");
  const r = ok(commit(s, [{ type: "mainCard", replace: s.deck[5] }]));
  assert.ok(r.deck.includes("nationalLab"));
  assert.equal(r.deck.length, 20);
  assert.equal(r.built.nationalLab.lv, 3);
});

// ---------- 유치 REC ----------
function withCand(id = "midCorp", demand = {}) {
  const s = readyStd([id, "taxCut"]);
  s.recruits = [{ id: "rX", cardId: id, no: 7, jobs: 750, tax: 3, land: true, road: true, labor: 450, month: 0, st: "open", ...demand }];
  return s;
}
test("REC-01 후보는 판 번호로 정해지고 덱에 있는 카드만 보인다", () => {
  const s = readyStd(["franchise"], { full: true });
  const all = s.events.table.flatMap((r) => r.recruits);
  assert.ok(all.length >= 7);
  const r = runMonths(s, 6);
  assert.ok(r.recruits.length > 0 && r.recruits.every((c) => r.deck.includes(c.cardId)));
});
test("REC-02·03 조건을 맞출수록 성사 가능성이 오르고 0.05~0.95 로 잘린다", () => {
  const s = withCand(), ctx = ctxOf(s), c = s.recruits[0];
  const lo = chance(s, ctx, c, { tax: 0, land: false, road: false }).p, hi = chance(s, ctx, c, { tax: 5, land: true, road: true }).p;
  assert.ok(lo < hi && lo >= 0.05 && hi <= 0.95);
  const more = structuredClone(s);
  more.sector.housing.m2 += 60000;
  assert.ok(freeLabor(more, coef) > freeLabor(s, coef));
  assert.ok(chance(more, ctx, c, { tax: 3, land: true, road: true }).p > chance(s, ctx, c, { tax: 3, land: true, road: true }).p);
  const law = ok(commit(s, [{ type: "policy", cardId: "taxCut" }]));
  near(chance(law, ctx, c, { tax: 3, land: true, road: false }).parts.env, 0.15);
});
test("REC-03·05·06 협상 → 그 달 끝 결과 → 자리 → 입주 → 만료", () => {
  let s = withCand();
  s.cash = 9999;
  s = ok(commit(s, [{ type: "negotiate", id: "rX", offer: { tax: 1, land: true, road: true } }]));
  s.recruits[0].p = 1; // 굴림과 무관하게 성사시켜 뒤를 본다
  const r = advance(s, 1);
  assert.deepEqual(r.stops.find((x) => x.kind === "recruit"), { kind: "recruit", id: "rX", ok: true, p: 1, month: 1 });
  s = r.state;
  const w = findParcel(s, { minArea: 5000, road: true });
  const act = { type: "place", id: "rX", blockId: w.blockId, parcelId: w.parcelId }, p = preview(s, act);
  assert.ok(p.ok && p.cost > 0 && p.score > 0);
  s = ok(commit(s, [act]));
  const pj = s.projects.at(-1);
  pj.elapsed = pj.months - 1; pj.paid = pj.total - pj.total / pj.months;
  s = advance(s, 1).state;
  const k = s.contracts[0];
  assert.equal(k.st, "live");
  near(k.yearly, 30000 * coef.get("recruit.taxPerM2Year"));
  k.until = s.month + 1;
  const e = advance(s, 1);
  assert.ok(e.stops.some((x) => x.kind === "expire"));
  assert.equal(commit(e.state, [{ type: "renew", id: "rX", years: 9 }]).results[0].ok, false);
  const re = commit(e.state, [{ type: "renew", id: "rX", years: 5 }]);
  assert.equal(typeof re.results[0].outcome.ok, "boolean");
  const rel = commit(e.state, [{ type: "release", id: "rX" }]);
  assert.equal(rel.state.contracts[0].st, "over");
  assert.equal(rel.state.buildings[k.building].vacant, rel.results[0].outcome.left);
});

// ---------- 단지 PRJ-03 ----------
test("PRJ-03 단지는 빈 단지 블록 하나를 통째로 쓰고 규모가 비용·기간·점수를 함께 움직인다", () => {
  const s = readyStd(["industryLM"]);
  s.cash = 99999;
  const b = landBlock(s);
  assert.ok(b, "합성 자료에 단지 블록이 있어야 한다");
  const at = (scale) => preview(s, { type: "landmark", cardId: "industryLM", blockId: b.id, scale });
  const m = at("mid"), l = at("large"), x = at("xl");
  assert.ok(m.ok && l.ok && x.ok, JSON.stringify([m.reasons, l.reasons, x.reasons]));
  assert.ok(m.cost < l.cost && l.cost < x.cost && m.score < l.score && l.score < x.score);
  near(landmarkSpec(coef, ctxOf(s).cardMap.get("industryLM"), b, "large").cost, b.area_ha * 300);
  const r = ok(commit(s, [{ type: "landmark", cardId: "industryLM", blockId: b.id, scale: "large" }]));
  assert.ok(b.parcels.every((p) => r.occ[p.id].st === "building"));
  const pj = r.projects.at(-1);
  pj.elapsed = pj.months - 1;
  const d = advance(r, 1).state;
  const bid = Object.keys(d.buildings)[0];
  assert.equal(d.buildings[bid].kind, "landmark");
  assert.ok(b.parcels.every((p) => d.occ[p.id].st === "site" && d.occ[p.id].ref === bid));
  const old = ctxOf(s).blocks.find((q) => q.kind === "landmark" && q.existing.length);
  if (old) assert.equal(preview(s, { type: "landmark", cardId: "industryLM", blockId: old.id, scale: "mid" }).ok, false);
});
test("PRJ-03 재개발단지는 기존 건물을 걷어내고 무철거 배수를 깬다, 규제 강화는 비용·기간을 늘린다", () => {
  const s = readyStd(["redevLM"]);
  s.cash = 99999;
  const b = ctxOf(s).blocks.find((q) => q.kind === "landmark" && q.existing.length);
  if (b) {
    const r = ok(commit(s, [{ type: "landmark", cardId: "redevLM", blockId: b.id, scale: "mid", ratio: 0.5 }]));
    const pj = r.projects.at(-1);
    pj.elapsed = pj.months - 1;
    const d = advance(r, 1).state;
    assert.equal(d.demolitions, 1);
    assert.ok(b.existing.every((e) => d.removedExisting.includes(e.bid)));
  }
  const t = readyStd(["industryLM"]); t.cash = 99999;
  const e = landBlock(t), a = { type: "landmark", cardId: "industryLM", blockId: e.id, scale: "mid" }, p0 = preview(t, a);
  t.conditions.outside = "rule";
  near(preview(t, a).cost / p0.cost, coef.get("outside").rule.lmCost);
});

// ---------- 재정비 PLN-07 · F등급 FAL-01 ----------
const NEWPLAN = { housing: 10, edu: 10, care: 10, green: 10, traffic: 10, shop: 10, industry: 10, tech: 20, culture: 10 };
test("PLN-07 재정비는 연말에 용역비를 내고, 심의 동안 착공이 막히고, 돌발 직후엔 용역비가 없다", () => {
  let s = readyStd(["store"]);
  assert.equal(commit(s, [{ type: "replan", plan: NEWPLAN }]).results[0].ok, false);
  while (s.phase === "run") s = advance(s, 3).state;
  s.cash = 5000;
  const reward = s.settle.reward.cash, n = yearEnd(s, { replan: NEWPLAN });
  assert.ok(n.cash < 5000 + reward);
  assert.equal(n.replanCount, 1);
  assert.equal(n.mainSector, "tech");
  assert.equal(n.planHistory.length, 2);
  const w = findParcel(n, { minArea: 5000, road: true }), act = { type: "build", cardId: "store", blockId: w.blockId, parcelId: w.parcelId };
  assert.ok(preview(n, act).reasons.some((x) => x.includes("심의")));
  assert.ok(!preview(runMonths(n, 3), act).reasons.some((x) => x.includes("심의")));
  const q = readyStd(); q.events.lastShock = 0;
  assert.equal(preview(q, { type: "replan", plan: NEWPLAN }).cost, 0);
});
test("FAL-01 13개월차부터 주력 밖 두 부문이 0.4 아래로 3개월이면 F, 주력 부문은 세지 않는다", () => {
  const s = readyStd(), ctx = ctxOf(s);
  const rest = s.sectorsOn.filter((x) => x !== s.mainSector);
  s.sector[rest[0]].fill = 0.3; s.sector[s.mainSector].fill = 0.1;
  s.month = 13;
  for (let i = 0; i < 4; i++) judgeStep(s, ctx, []);
  assert.equal(s.fail.f, 0);
  s.sector[rest[1]].fill = 0.3;
  s.month = 12;
  judgeStep(s, ctx, []);
  assert.equal(s.fail.f, 0);
  s.month = 13;
  for (let i = 0; i < 3; i++) judgeStep(s, ctx, []);
  assert.equal(s.pendingEnd, "fgrade");
});

// ---------- 사다리 · 덱 · 연임 · 보고서 ----------
test("RUN-15 앞 칸에서 연 것은 뒤 칸에서도 켜져 있고, 못 쓰는 카드는 덱에 못 넣는다", () => {
  const seq = ["t1", "t2", "t3", "std"].map((id) => data.tasks.find((t) => t.id === id));
  for (let i = 1; i < seq.length; i++) {
    for (const s of seq[i - 1].sectorsOn) assert.ok(seq[i].sectorsOn.includes(s));
    for (const [k, v] of Object.entries(seq[i - 1].features)) {
      if (Array.isArray(v)) for (const x of v) assert.ok(seq[i].features[k].includes(x));
      else if (v) assert.equal(seq[i].features[k], true, k);
    }
  }
  const t3 = seq[2], usable = data.cards.filter((c) => cardUsable(t3, c)).map((c) => c.id);
  assert.ok(!usable.includes("culture") && !usable.includes("bigCorp") && !usable.includes("industryLM"));
  const s = open({ taskId: "t3" }), pick = usable.filter((id) => s.unlocked.includes(id));
  assert.ok(pick.length >= 24, `t3 에서 고를 카드 ${pick.length}`);
  const p = setPlan(s, evenPlan(s.sectorsOn));
  assert.throws(() => setDeck(p, ["culture", ...pick.slice(0, 19)]), /RUN-15/);
  assert.equal(setDeck(p, pick.slice(0, 20)).phase, "run");
});
test("RUN-10 연임: 도시·금고·덱은 이어지고 계획·여건·선포는 처음으로, 체감 충족률이 이어진다", () => {
  let s = open({ taskId: "free", mode: "free", full: true, seed: 4 });
  s = setDeck(setPlan(s, STD_PLAN), s.unlocked.slice(0, 20));
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "house", w).state;
  while (s.phase !== "ended") s = s.phase === "yearEnd" ? yearEnd(s, {}) : advance(s, 3).state;
  assert.equal(s.ended.reason, "term");
  const n = renew(s, 99);
  assert.equal(n.term, 2);
  assert.equal(n.month, 0);
  assert.equal(n.cash, s.cash);
  assert.deepEqual(n.deck, s.deck);
  near(felt(n, "edu"), felt(s, "edu", true));
  const p = setPlan(n, STD_PLAN);
  assert.equal(p.phase, "run");
  assert.equal(advance(p, 1).state.month, 1);
});
test("RUN-08 전부 켠 정규 과제도 같은 판 번호·같은 행동이면 같은 상태다", () => {
  const go = () => { let s = readyStd([], { full: true, seed: 11 }); while (s.phase !== "ended") s = s.phase === "yearEnd" ? yearEnd(s, {}) : advance(s, "event").state; return stateHash(s); };
  assert.equal(go(), go());
});
test("RPT-02·05·06 보고서: 하한선 아래 부문을 권하고 돈이 모자랄 달을 미리 경고한다", () => {
  const s = readyStd(["apt"], {});
  const r = report(s);
  assert.equal(r.supply.length, 9);
  assert.equal(r.advice[0].k, "low");
  assert.equal(r.head.left, 48);
  assert.ok(r.supply.filter((x) => x.vacancy === null).length === 6); // RPT-03 수급은 셋에만
  const w = findParcel(s, { minArea: 5000, road: true });
  const b = build(s, "apt", w).state;
  b.cash = 1;
  assert.ok(report(b).warnings.some((x) => x.k === "stall"));
});
test("RPT-02 보고서는 상태를 고치지 않는다", () => {
  const s = readyStd([], { full: true }), h = stateHash(s);
  report(s);
  assert.equal(stateHash(s), h);
});
