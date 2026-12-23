import { test } from "node:test";
import assert from "node:assert/strict";
import { createPace } from "../../web/game/ui/pace.js";

const run = (p, n, f) => { let c = 0; for (let i = 0; i < n; i++) if (p.feed(typeof f === "function" ? f(p, i) : f)) c++; return c; };

test("느리면 한 단계씩 내리고, 낮음에서도 느리면 움직이는 동안의 해상도를 더 줄인다", () => {
  const p = createPace({ level: 2, best: 2 }); run(p, 30, 50); assert.equal(p.level, 1); run(p, 30, 45); assert.equal(p.level, 0); assert.equal(p.scale, 1);
  run(p, 30, 42); assert.equal(p.scale, 0.8); run(p, 30, 38); assert.equal(p.scale, 0.65); assert.equal(run(p, 300, 38), 0);
});
test("한 장에 0.4초가 넘는 기기도 내려간다", () => { const p = createPace({ level: 1 }); run(p, 60, 900); assert.equal(p.level, 0); assert.ok(p.scale < 1); });
test("자료를 받느라 몇 장 늦은 것으로는 내리지 않는다", () => { const p = createPace({ level: 1 }); assert.equal(run(p, 600, (_, i) => (i % 15 === 0 ? 350 : 16.7)), 0); assert.equal(p.level, 1); });
test("계속 빠르면 한 번 올려 보고, 느려지면 되돌린 뒤 다시 올리지 않는다", () => {
  const p = createPace({ level: 0, best: 2 }), dev = (q) => (q.level > 1 ? 45 : 16.7); run(p, 3000, dev); assert.equal(p.level, 1); assert.equal(p.state.stop, true); assert.equal(run(p, 3000, dev), 0);
});
test("올라갈 수 있는 끝을 넘지 않는다", () => { const p = createPace({ level: 0, step: 2, best: 1 }); run(p, 5000, 10); assert.equal(p.level, 1); });
test("절전으로 초당 30장에 묶인 기기는 화질을 그대로 둔다", () => { const p = createPace({ level: 1 }); run(p, 900, 33.3); assert.equal(p.level, 1); assert.equal(p.scale, 1); });
test("묶인 줄 알았는데 정말 느려지면 내린다", () => { const p = createPace({ level: 1 }); run(p, 120, 33.3); run(p, 30, 70); assert.equal(p.level, 0); });
