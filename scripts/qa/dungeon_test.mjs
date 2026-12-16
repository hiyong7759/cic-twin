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
if (fail) process.exit(1);
