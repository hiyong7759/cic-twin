// 미니게임(MGM) — 같은 입력이면 같은 점수, 상한, 퍼즐 답 하나.
import test from "node:test";
import assert from "node:assert/strict";
import { open, ready, readyStd, coef, runMonths, build, findParcel } from "./helpers.mjs";
import { advance, commit, preview, board, pinball, dice, puzzle, puzzleScore, yearEnd, around, setPlan, setDeck, evenPlan, stateHash } from "../../web/game/engine/index.js";
import { ctxOf } from "../../web/game/engine/ctx.js";
import { countSolutions } from "../../web/game/engine/mini.js";

const bld = (cardId, blockId, over = {}) => ({ cardId, lv: 1, blockId, parcelId: "x", count: 1, m2: 1000, score: 100, cost: 500, builtMonth: 0, vacant: false, kind: "build", form: null, ...over });
const t2 = () => { const s = open({ taskId: "t2", seed: 7 }); return setDeck(setPlan(s, evenPlan(s.sectorsOn)), null); };
const city = (s, n = 8) => { const bs = ctxOf(s).blocks, ids = ["house", "store", "busStop", "school", "nshop"]; for (let i = 0; i < n; i++) s.buildings["b" + i] = bld(ids[i % ids.length], bs[(i * 7) % bs.length].id); return s; };

test("MGM-04 같은 배치·같은 자리면 같은 점수, 자리를 바꾸면 길이 달라진다", () => {
  const s = city(t2()), ctx = ctxOf(s), pend = { kind: "pinball", size: "year", balls: 3, month: 12 };
  const a = pinball(s, ctx, pend, [0.2, 0.5, 0.8]), b = pinball(s, ctx, pend, [0.2, 0.5, 0.8]);
  assert.equal(a.score, b.score);
  assert.deepEqual(a.balls[0].path, b.balls[0].path);
  assert.notDeepEqual(pinball(s, ctx, pend, [0.3, 0.5, 0.8]).balls[0].path, a.balls[0].path);
});
test("MGM-05 판: 정주는 칩·경제는 배수·교통은 튕김, 이웃에 붙여 지으면 한 핀으로, 많이 지을수록 길다", () => {
  const s = t2(), ctx = ctxOf(s), b0 = ctx.blocks.find((b) => b.nbr.length > 1);
  s.buildings = { a: bld("house", b0.id), b: bld("house", b0.nbr[0]), c: bld("store", b0.id), d: bld("busStop", b0.id) };
  const bd = board(s, ctx);
  assert.deepEqual(bd.pins.map((p) => p.kind).sort(), ["chip", "kick", "mult"]);
  assert.equal(bd.pins.find((p) => p.kind === "chip").n, 2);
  assert.ok(board(city(t2(), 24), ctx).L > board(city(t2(), 4), ctx).L);
  const many = board(city(t2(), 24), ctx).pins, few = board(city(t2(), 4), ctx).pins; // 이웃의 이웃까지 다 붙어 판이 비지 않는다
  assert.ok(many.every((p) => p.n <= ctx.coef.get("mini.pinball.mergeMax")) && many.length > few.length);
});
test("MGM-05 공은 언제나 끝 칸에 닿고 벽을 넘지 않는다", () => {
  for (const n of [0, 3, 12, 30]) {
    const s = city(t2(), n), ctx = ctxOf(s);
    for (let m = 1; m <= 12; m++) for (const b of pinball(s, ctx, { balls: 2, month: m }, [0.05, 0.95]).balls) {
      const L = board(s, ctx).L;
      assert.ok(b.path[b.path.length - 1] >= L, `판 ${n}·${m} 에서 공이 멈췄다`);
      for (let i = 0; i < b.path.length; i += 2) assert.ok(b.path[i] >= 0 && b.path[i] <= 1);
      assert.ok(b.score >= 0 && b.slot >= 0 && b.slot < 5);
    }
  }
});
test("MGM-02·08 분기 끝에 작은 판이 열리고, 안 고르면 가운데로 떨어뜨린 점수 그대로다", () => {
  let s = city(t2());
  while (s.month < 3) s = advance(s, 1).state;
  assert.equal(s.pinball.balls, coef.get("mini.pinball.ballsQuarter"));
  const skip = s.year.mini.at(-1).score;
  assert.equal(preview(s, { type: "mini", kind: "pinball", drops: [0.5] }).score, skip);
  const r = commit(s, [{ type: "mini", kind: "pinball", drops: [0.12] }]);
  assert.equal(r.state.year.mini.length, s.year.mini.length);
  assert.equal(r.state.year.mini.at(-1).score, r.results[0].preview.score);
  assert.equal(commit(r.state, [{ type: "mini", kind: "pinball", drops: [0.1] }]).results[0].ok, false);
  assert.equal(advance(s, 1).state.pinball, null);
});
test("MGM-02 축소판은 분기 판 없이 연말 큰 판만, 공 = 기본 + 성립한 연차 배수", () => {
  let s = ready();
  s = runMonths(s, 11);
  assert.equal(s.pinball, null);
  s = advance(s, 1).state;
  assert.equal(s.phase, "ended");
  assert.equal(s.pinball.balls, coef.get("mini.pinball.ballsYear") + Object.keys(s.yearScores[0].mults).length);
});
test("MGM-03 미니게임 몫은 연점수의 mini.cap 까지, 끝에서 고르면 최종 점수가 다시 계산된다", () => {
  let s = ready();
  const w = findParcel(s, { minArea: 5000, road: true });
  s = build(s, "store", w).state;
  s = runMonths(s, 12);
  const y = s.yearScores[0];
  assert.ok(y.miniShare <= y.raw * coef.get("mini.cap") + 1e-9);
  assert.equal(y.score, y.raw + y.miniShare);
  const r = commit(s, [{ type: "mini", kind: "pinball", drops: [0.3, 0.6] }]).state;
  const z = r.yearScores[0];
  assert.equal(z.score, z.raw + z.miniShare);
  assert.ok(Math.abs(r.ended.score - z.score * r.ended.termMult) < 1e-6);
  assert.equal(r.phase, "ended");
});
test("MGM-06 기회는 판 번호로 정해진 달·블록에 뜨고 몇 달 뒤 사라진다", () => {
  let s = readyStd([], { full: true, seed: 5 });
  const rows = s.events.table.filter((r) => r.chance);
  assert.equal(rows.length, 4 * coef.get("mini.chancePerYear"));
  while (s.month < rows[0].month) s = s.phase === "yearEnd" ? yearEnd(s, {}) : advance(s, 1).state;
  assert.equal(s.chances[0].id, rows[0].chance.id);
  for (let i = 0; i < coef.get("mini.chanceMonths"); i++) s = s.phase === "yearEnd" ? yearEnd(s, {}) : advance(s, 1).state;
  assert.ok(!s.chances.some((c) => c.id === rows[0].chance.id));
});
test("MGM-07 주사위: 둘레 부문 수만큼 굴리고, 고른 것만 한 번 다시 굴린다", () => {
  const s = readyStd(), ctx = ctxOf(s), b = ctx.blocks[0], ch = { id: "c1", kind: "dice", blockId: b.id, until: 9 };
  assert.equal(dice(s, ctx, ch).n, 1);
  ["house", "store", "school", "factory"].forEach((id, i) => { s.buildings["q" + i] = bld(id, b.id); });
  assert.equal(around(s, ctx, b.id).sectors.length, 4);
  const d = dice(s, ctx, ch), r = dice(s, ctx, ch, [1]);
  assert.equal(d.n, 4);
  assert.deepEqual([r.final[0], r.final[2], r.final[3]], [d.first[0], d.first[2], d.first[3]]);
  assert.equal(d.score, d.final.reduce((a, x) => a + x, 0) * coef.get("mini.dice.chipPerPip") * d.mult);
  s.chances = [ch];
  const c = commit(s, [{ type: "mini", kind: "dice", id: "c1", reroll: [] }]);
  assert.ok(c.results[0].ok);
  assert.equal(c.state.chances.length, 0);
  assert.equal(c.state.year.mini.at(-1).score, d.score);
});
test("MGM-07 퍼즐: 세 단계 모두 답이 하나, 빠를수록 배수가 크다, 틀린 답은 안 받는다", () => {
  const s = readyStd(), ctx = ctxOf(s), ch = { id: "c2", kind: "puzzle", blockId: ctx.blocks[0].id, until: 9 };
  for (const level of [1, 2, 3]) for (const id of ["c2", "c5", "c9"]) {
    const p = puzzle(s, ctx, { ...ch, id }, level);
    assert.equal(countSolutions(p.grid, p.N, p.bh, p.bw, 3), 1);
    assert.ok(p.grid.every((v, i) => !v || v === p.sol[i]));
  }
  assert.deepEqual([puzzleScore(coef, 1, 10).mult, puzzleScore(coef, 1, 100).mult, puzzleScore(coef, 1, 999).mult], [3, 2, 1]);
  s.chances = [ch];
  const sol = puzzle(s, ctx, ch, 1).sol, bad = [...sol]; bad[0] = (bad[0] % 4) + 1;
  const act = (grid) => ({ type: "mini", kind: "puzzle", id: "c2", level: 1, sec: 30, grid });
  assert.equal(commit(s, [act(bad)]).results[0].ok, false);
  assert.ok(commit(s, [act(sol)]).results[0].ok);
});
test("ENG-01 핀볼을 계산해도 상태는 안 바뀐다", () => {
  const s = city(t2()), h = stateHash(s);
  pinball(s, ctxOf(s), { balls: 2, month: 3 }, [0.5]);
  assert.equal(stateHash(s), h);
});
