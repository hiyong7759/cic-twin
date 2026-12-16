// 화면 없는 실행기(DGE-06) — 균열 한 판을 정해진 이동 방식으로 여러 seed 돌려 판 길이·죽는 비율을 잰다.
// 존재 이유: 계수(coef.json)를 바꿨을 때 사람이 매번 해 보지 않고 숫자로 판 길이(rft.target_min 안팎인지)와 어려움을 본다.
// 사용: node scripts/dungeon/headless.mjs [판 수=20] [등급 목록=1,2,3]
//   같은 seed·같은 입력이면 같은 결과인지(DGE-01)도 처음에 한 번 확인한다.
import fs from 'node:fs';
import { makeCtx, newGame, step, runPolicy } from '../../web/dungeon/engine/game.js';
import { len } from '../../web/dungeon/engine/core.js';

const root = new URL('../../', import.meta.url);
const coef = JSON.parse(fs.readFileSync(new URL('web/dungeon/data/coef.json', root)));
const city = JSON.parse(fs.readFileSync(new URL('web/dungeon/data/city.json', root)));
const ctx = makeCtx(coef, city);
const RETRY = 3;   // 보스 앞에서 다시는 세 번까지 해 본다
const N = +(process.argv[2] || 20), TIERS = (process.argv[3] || '1,2,3').split(',').map(Number);

// 이동 방식(DGE-06): 가만히, 원 그리기, 몹에서 멀어지기 + 다가가기(가장 가까운 몹에게 붙되 바닥 예고는 피함 — 사람이 하는 것에 가까움)
const POLICIES = {
  // 치고 빠지기: 가까이 붙은 몹이 있으면 멀어지고, 없으면 가장 가까운 몹(약화된 엘리트·보스 포함)에게 다가간다. 바닥 예고는 피한다
  다가가기: (s) => {
    const R = s.runner; let best = null, bd = 1e9, fx = 0, fy = 0, crowd = 0;
    for (const m of s.cb.mobs) {
      const d = len(m.x - R.x, m.y - R.y) || 1;
      if (d < bd) { bd = d; best = m; }
      if (!m.weak && d < 4 + m.r) { fx += (R.x - m.x) / (d * d); fy += (R.y - m.y) / (d * d); crowd++; }
    }
    let ax = 0, ay = 0;
    if (crowd >= 2 && !(best && best.weak)) { ax = fx; ay = fy; }
    else if (best && (best.weak || bd > 5.5 + best.r)) { ax = (best.x - R.x) / bd; ay = (best.y - R.y) / bd; }
    else if (best && bd < 4 + best.r) { ax = -(best.x - R.x) / bd; ay = -(best.y - R.y) / bd; }   // 큰 몹과는 기본 공격 사거리 안쪽 가장자리에서
    for (const t of s.cb.tele) { const d = len(R.x - t.x, R.y - t.y) || 1; if (d < (t.r || t.w) + 3 || t.kind === 'line') { ax += (R.x - t.x) / d * 2; ay += (R.y - t.y) / d * 2; } }
    const d0 = len(R.x, R.y) || 1, A = coef['rft.arena_r'];
    if (d0 > A * 0.8) { ax += -R.x / d0 * 0.5 - R.y / d0 * 0.4; ay += -R.y / d0 * 0.5 + R.x / d0 * 0.4; }
    const l = len(ax, ay); return l > 1e-6 ? { x: ax / l, y: ay / l } : { x: 0, y: 0 };
  },
  가만히: () => ({ x: 0, y: 0 }),
  '원 그리기': (s) => { const R = s.runner, d = len(R.x, R.y) || 1; return { x: -R.y / d + (-R.x / d) * (d > 16 ? 0.5 : -0.3), y: R.x / d + (-R.y / d) * (d > 16 ? 0.5 : -0.3) }; },
  '멀어지기': (s) => {
    const R = s.runner; let ax = 0, ay = 0;
    for (const m of s.cb.mobs) { if (m.weak) { const d = len(m.x - R.x, m.y - R.y) || 1; if (m.elite || m.boss) { ax += (m.x - R.x) / d * 3; ay += (m.y - R.y) / d * 3; } continue; } const d = len(R.x - m.x, R.y - m.y) || 1; ax += (R.x - m.x) / (d * d); ay += (R.y - m.y) / (d * d); }
    for (const t of s.cb.tele) { const d = len(R.x - t.x, R.y - t.y) || 1; ax += (R.x - t.x) / d * 0.5; ay += (R.y - t.y) / d * 0.5; }
    const d0 = len(R.x, R.y) || 1, A = coef['rft.arena_r'];
    if (d0 > A * 0.7) { ax += -R.x / d0 * 0.3 + -R.y / d0 * 0.2; ay += -R.y / d0 * 0.3 + R.x / d0 * 0.2; }  // 벽에 몰리면 안쪽·옆으로
    const l = len(ax, ay); return l > 1e-6 ? { x: ax / l, y: ay / l } : { x: 0, y: 0 };
  },
};

function start(seed, family) {
  let s = newGame(seed, ctx);
  s = step(s, { t: 'pickArm', family }, ctx);
  return s;
}
function oneRun(seed, tier, policy) {
  let s = start(seed, '날');
  s.openTier = Math.max(s.openTier, tier);
  const r = s.rifts[0]; s.runner.x = r.x; s.runner.y = r.y;
  r.tiers = [Math.min(r.tiers[0], tier), Math.max(r.tiers[1], tier)];   // 재기 위해 등급 범위를 넓힌다(실제 판은 구역 등급 범위)
  s = step(s, { t: 'enter', rift: r.id, tier }, ctx);
  const maxT = Math.round(20 * 60 / ctx.dt);                            // 20분에서 끊는다
  const stop = (x) => x.run.dead || x.run.phase === 'done';
  s = runPolicy(s, POLICIES[policy], maxT, ctx, stop);
  const first = { dead: s.run.dead, atBoss: s.run.atBoss };
  let retries = 0;
  while (s.run.dead && s.run.atBoss && retries < RETRY && s.t - s.run.startT < maxT) {   // 「보스 앞에서 다시」(RFT-08)
    s = step(s, { t: 'retryBoss' }, ctx); retries++;
    s = runPolicy(s, POLICIES[policy], maxT - (s.t - s.run.startT), ctx, stop);
  }
  const run = s.run;
  return { dead: first.dead, atBoss: first.atBoss, doneAfterRetry: run.phase === 'done', retries, done: run.phase === 'done' && retries === 0, min: (s.t - run.startT) * ctx.dt / 60, wave: run.wave, skills: Object.keys(s.skills) };
}

// 같은 입력 → 같은 결과(DGE-01)
const a = oneRun('det-1', 1, '원 그리기'), b = oneRun('det-1', 1, '원 그리기');
console.log('같은 seed 두 번:', JSON.stringify(a) === JSON.stringify(b) ? '같음' : '다름 ✗', JSON.stringify(a));

const t0 = Date.now();
console.log(`\n등급 | 이동 방식 | 판 수 | 한 번에 끝냄 | 죽음 | 그중 보스에서 | 보스 앞 다시로 끝냄(3번까지) | 판 길이(분, 끝낸 판 평균·최소~최대) | 20분 넘김`);
for (const tier of TIERS) for (const p of Object.keys(POLICIES)) {
  const rs = []; for (let i = 0; i < N; i++) rs.push(oneRun('h' + i, tier, p));
  const done = rs.filter((r) => r.done), dead = rs.filter((r) => r.dead), boss = rs.filter((r) => r.dead && r.atBoss), retried = rs.filter((r) => r.doneAfterRetry && r.retries > 0);
  const mins = rs.filter((r) => r.doneAfterRetry).map((r) => r.min);
  const avg = mins.length ? (mins.reduce((x, y) => x + y, 0) / mins.length).toFixed(1) : '-';
  const rng = mins.length ? `${Math.min(...mins).toFixed(1)}~${Math.max(...mins).toFixed(1)}` : '-';
  console.log(`${tier} | ${p} | ${N} | ${done.length} | ${dead.length} (${Math.round(dead.length / N * 100)}%) | ${boss.length} | ${retried.length} | ${avg} (${rng}) | ${rs.filter((r) => !r.doneAfterRetry && !r.dead).length}`);
}
console.log(`\n걸린 시간 ${((Date.now() - t0) / 1000).toFixed(1)} 초 · 시작 장비(팔 날 등급 1·강화 0, 스킬 없음, 칩 없음)`);
