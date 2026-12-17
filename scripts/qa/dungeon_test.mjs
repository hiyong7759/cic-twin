// 던전 규칙부 검사 — 같은 seed·같은 입력이면 같은 결과(DGE-01), 받은 state 를 바꾸지 않음, 규칙부에 시계·난수·삼각함수 없음(DGE-09).
// 존재 이유: 규칙부를 고칠 때 리플레이가 깨지거나 화면 쪽 값이 규칙에 새어 드는 것을 바로 잡는다.
import fs from 'node:fs';
import { makeCtx, newGame, step, advance } from '../../web/dungeon/engine/game.js';

const root = new URL('../../', import.meta.url);
const ctx = makeCtx(JSON.parse(fs.readFileSync(new URL('web/dungeon/data/coef.json', root))), JSON.parse(fs.readFileSync(new URL('web/dungeon/data/city.json', root))));
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } else console.log('✓', m); };

for (const f of fs.readdirSync(new URL('web/dungeon/engine/', root)).filter((f) => f.endsWith('.js'))) {
  const src = fs.readFileSync(new URL('web/dungeon/engine/' + f, root), 'utf8').replace(/\/\/.*$/gm, '');
  ok(!/Math\.(random|sin|cos|tan|atan)|Date\.now|performance\.now/.test(src), `engine/${f}: Math.random·Math.sin/cos·Date.now 없음`);
}
// 정해진 입력 목록(필드에서 걷기 → 균열 들어가 원 그리기)
function play(seed) {
  let s = step(newGame(seed, ctx), { t: 'pickArm', family: '사출' }, ctx);
  const sticks = Array.from({ length: 600 }, (_, i) => ({ x: (i % 200) < 100 ? 1 : -0.5, y: (i % 150) < 75 ? 0.3 : -1 }));
  s = advance(s, sticks, ctx);
  const r = s.rifts[0]; s = structuredClone(s); s.runner.x = r.x; s.runner.y = r.y;
  s = step(s, { t: 'enter', rift: r.id, tier: 1 }, ctx);
  s = advance(s, Array.from({ length: 1500 }, (_, i) => ({ x: Math.round(Math.cos(i / 40) * 100) / 100, y: Math.round(Math.sin(i / 40) * 100) / 100 })), ctx);
  return s;
}
const a = play('qa-1'), b = play('qa-1'), c = play('qa-2');
ok(JSON.stringify(a) === JSON.stringify(b), '같은 seed·같은 입력 → 같은 state');
ok(JSON.stringify(a) !== JSON.stringify(c), '다른 seed → 다른 state');
const before = JSON.stringify(a); advance(a, [{ x: 1, y: 0 }], ctx); step(a, { t: 'leave' }, ctx);
ok(JSON.stringify(a) === before, 'advance·step 은 받은 state 를 바꾸지 않음');
ok(a.mode === 'rift' && a.run.wave >= 1, `균열 판이 진행됨(무리 ${a.run.wave}, 남은 몹 ${a.cb.mobs.length})`);
// 줍기: 무리를 정리하면 보상이 바닥에 떨어지고, 걸어가 밟아야 크롬·재료가 더해진다
{
  let s = step(newGame('qa-pick', ctx), { t: 'pickArm', family: '사출' }, ctx);
  s = structuredClone(s);
  const g = s.fieldMobs.find((x) => !x.cleared && x.mobs.length);
  for (const m of g.mobs) { m.sealed = true; m.weak = true; }
  const c0 = s.credit;
  s = advance(s, [{ x: 0, y: 0 }], ctx);
  ok(s.ground.length === 2 && s.credit === c0, `무리 정리 → 바닥 보상 ${s.ground.length}개, 줍기 전 크롬 그대로`);
  for (const d of structuredClone(s.ground)) {
    s = structuredClone(s); s.runner.x = d.x; s.runner.y = d.y;
    s = advance(s, [{ x: 0, y: 0 }], ctx);
  }
  ok(s.ground.length === 0 && s.credit > c0 && s.fx.some((f) => f.k === 'pickup') || s.ground.length === 0 && s.credit > c0, `밟으면 받음(크롬 ${c0} → ${Math.round(s.credit)})`);
}
// 균열 안에서는 필드 바닥 보상을 줍지 않는다(좌표가 다름) — 나온 뒤에 그대로 남아 있다
{
  let s = step(newGame('qa-pick2', ctx), { t: 'pickArm', family: '사출' }, ctx);
  s = structuredClone(s);
  const r = s.rifts[0]; s.runner.x = r.x; s.runner.y = r.y;
  s = step(s, { t: 'enter', rift: r.id, tier: 1 }, ctx);
  s.ground = [{ id: 'g9', kind: 'credit', v: 5, x: s.runner.x, y: s.runner.y }];   // 러너 바로 밑
  s = advance(s, Array.from({ length: 30 }, () => ({ x: 0, y: 0 })), ctx);
  ok(s.mode === 'rift' && s.ground.length === 1 && s.credit === 0, '균열 안에서는 필드 바닥 보상을 줍지 않음');
}
// 몹이 장비를 떨군다: 엘리트를 여럿 봉인하면 바닥에 장비가 생기고, 주워야 가방에 들어간다. 균열에서 나오면 남은 것을 챙기고, 쓰러진 판은 못 챙긴다
{
  let s = step(newGame('qa-drop', ctx), { t: 'pickArm', family: '사출' }, ctx);
  s = structuredClone(s);
  const g = s.fieldMobs.find((x) => !x.cleared && x.mobs.length);
  for (const m of g.mobs) { m.elite = true; m.hp = 0; m.weak = true; m.x = g.home[0]; m.y = g.home[1]; }   // 약해진 엘리트를 무리 자리에
  const bag0 = s.gear.bag.length + s.chips.length;
  // 봉인은 곁에 서야 되므로 러너를 몹 자리로 옮겨 봉인 시간만큼 돌린다
  s.runner.x = g.home[0]; s.runner.y = g.home[1];   // 먼 무리는 계산을 쉬므로 무리 자리로
  s = advance(s, Array.from({ length: Math.ceil(ctx.C['cbt.seal_s'] / ctx.dt) + 5 }, () => ({ x: 0, y: 0 })), ctx);
  const items = s.ground.filter((d) => d.kind === 'item');
  const bagNow = s.gear.bag.length + s.chips.length;
  ok(g.mobs.length > 0 && items.length + (bagNow - bag0) > 0, `엘리트 ${g.mobs.length}마리 봉인 → 장비 ${items.length + bagNow - bag0}개 떨굼(엘리트 확률 ${ctx.C['fld.mob_drop']['엘리트']})`);
  // 떨어진 장비는 주울 때만 가방에 든다: 러너에서 먼 바닥 장비는 그대로, 밟으면 가방 +1
  s = structuredClone(s);
  const far = { kind: 'part', id: 'pX', slot: 'skin', family: null, grade: 1, up: 0, chips: [] };
  s.ground = [{ id: 'gF', kind: 'item', item: far, x: s.runner.x + 10, y: s.runner.y }];
  const b1 = s.gear.bag.length;
  s = advance(s, [{ x: 0, y: 0 }], ctx);
  ok(s.gear.bag.length === b1 && s.ground.length === 1, '멀리 떨어진 장비는 가방에 들지 않음');
  s = structuredClone(s); s.runner.x += 10;
  s = advance(s, [{ x: 0, y: 0 }], ctx);
  ok(s.gear.bag.length === b1 + 1 && s.ground.length === 0 && s.gear.bag.some((p) => p.id === 'pX'), '밟으면 장비가 가방에 들어감');
  // 균열: 바닥 장비를 둔 채 나가기 → 챙김 / 쓰러진 채 나가기 → 못 챙김
  const r = s.rifts[0]; s = structuredClone(s); s.runner.x = r.x; s.runner.y = r.y; s.ground = [];
  s = step(s, { t: 'enter', rift: r.id, tier: 1 }, ctx);
  const it = { kind: 'chip', id: 'cX', attr: '전기', grade: 0, up: 0 };
  s.ground = [{ id: 'gR', kind: 'item', item: it, x: s.runner.x + 30, y: s.runner.y, where: 'rift' }];
  const c0 = s.chips.length;
  s.run.phase = 'done';   // 나가기는 판이 끝났거나 쓰러졌을 때만
  const left = step(s, { t: 'leave' }, ctx);
  ok(left.mode === 'field' && left.chips.length === c0 + 1 && left.ground.length === 0, '균열에서 나가면 줍지 않은 장비를 챙겨 나옴');
  const dead = structuredClone(s); dead.run.phase = 'wave'; dead.run.dead = true;
  const left2 = step(dead, { t: 'leave' }, ctx);
  ok(left2.chips.length === c0 && left2.ground.length === 0, '쓰러진 판은 바닥 장비를 못 챙김');
}
if (fail) process.exit(1);
