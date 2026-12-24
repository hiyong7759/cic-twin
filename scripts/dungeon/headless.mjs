// 화면 없는 실행기(DGE-06) — (외곽 균열은 닫혀 있다, CTY-08. 엘리트·보스 규칙을 재려고 열어 놓고 돌린다) 균열 한 판을 정해진 이동 방식으로 여러 seed 돌려 판 길이·죽는 비율을 잰다.
// 존재 이유: 계수(coef.json)를 바꿨을 때 사람이 매번 해 보지 않고 숫자로 판 길이(rft.target_min 안팎인지)와 어려움을 본다.
// 사용: node scripts/dungeon/headless.mjs [판 수=20] [등급 목록=1,2,3]
//   같은 seed·같은 입력이면 같은 결과인지(DGE-01)도 처음에 한 번 확인한다.
import fs from 'node:fs';
import { makeCtx, newGame, step, runPolicy, planRift, landOf, mobsOf } from '../../web/dungeon/engine/game.js';
import { len, distMap, dcos, dsin, PI } from '../../web/dungeon/engine/core.js';

const root = new URL('../../', import.meta.url);
const coef = JSON.parse(fs.readFileSync(new URL('web/dungeon/data/coef.json', root)));
const city = JSON.parse(fs.readFileSync(new URL('web/dungeon/data/city.json', root)));
const ctx = makeCtx(coef, city);
ctx.C['rft.per_zone'] = 5;
const RETRY = 5;   // 쓰러지면 보스 앞(또는 입구)에서 다시 다섯 번까지 해 본다(RFT-08)
const N = +(process.argv[2] || 20), TIERS = (process.argv[3] || '1,2,3').split(',').map(Number);

// 이동 방식(DGE-06): 어느 방식이든 알아챈 몹이 없으면 다음 무리 → 엘리트 → 보스 자리로 길을 따라 걷는다(보스로 곧장은 무리를 지나친다).
// 싸울 때: 다가가기(치고 빠지기, 사람이 하는 것에 가까움), 멀어지기, 가만히
const goals = new Map();   // 자리마다 거리 지도를 한 번만 만든다
function walkTo(s, [x, y]) {
  const land = landOf(s, ctx), key = s.run.x + ',' + s.run.y + ':' + Math.floor(x) + ',' + Math.floor(y);
  if (!goals.has(key)) { if (goals.size > 200) goals.clear(); goals.set(key, distMap(land, x, y, 3)); }
  const R = s.runner, d = goals.get(key).dir(R.x, R.y);
  return d ? { x: d[0], y: d[1] } : { x: x - R.x, y: y - R.y };
}
function next(s, skip) {
  const p = planRift(ctx, s.run.x, s.run.y), left = s.run.groups.filter((g) => !g.cleared), g = left.find((q) => skip ? q.elite : !q.elite) || left.find((q) => q.elite);
  return walkTo(s, g ? (g.mobs.find((m) => !m.sealed) ? [g.mobs.find((m) => !m.sealed).x, g.mobs.find((m) => !m.sealed).y] : g.home) : p.boss);
}
const awake = (s) => mobsOf(s).filter((m) => m.mode !== 'idle' && m.mode !== 'return' && !m.sealed);
const unit = (ax, ay) => { const l = len(ax, ay); return l > 1e-6 ? { x: ax / l, y: ay / l } : { x: 0, y: 0 }; };
function fight(s, keep) {      // keep: 큰 몹·홀로 남은 몹과 두는 거리
  const R = s.runner, mobs = awake(s), land = landOf(s, ctx); let best = null, bd = 1e9, fx = 0, fy = 0, crowd = 0;
  for (const m of mobs) {
    const d = len(m.x - R.x, m.y - R.y) || 1;
    if (d < bd) { bd = d; best = m; }
    if (!m.weak && d < 4 + m.r) { fx += (R.x - m.x) / (d * d); fy += (R.y - m.y) / (d * d); crowd++; }
  }
  let ax = 0, ay = 0;
  if (!land.clear(R.x, R.y, best.x, best.y, 0.45)) return walkTo(s, [best.x, best.y]);
  if (crowd >= 2 && !best.weak) { ax = fx; ay = fy; }
  else if (best.weak || bd > keep + 1.5 + best.r) { ax = (best.x - R.x) / bd; ay = (best.y - R.y) / bd; }
  else if (bd < keep + best.r) { ax = -(best.x - R.x) / bd; ay = -(best.y - R.y) / bd; }
  for (const t of s.cb.tele) { const d = len(R.x - t.x, R.y - t.y) || 1; if (d < (t.r || t.w) + 3 || t.kind === 'line') { ax += (R.x - t.x) / d * 2; ay += (R.y - t.y) / d * 2; } }
  for (let i = 0; i < 8; i++) { const wx = dcos(i * PI / 4), wy = dsin(i * PI / 4); if (land.solid(R.x + wx * 1.5, R.y + wy * 1.5)) { ax -= wx * 0.5; ay -= wy * 0.5; } }   // 벽에 몰리지 않게
  return unit(ax, ay);
}
const POLICIES = {
  다가가기: (s) => (awake(s).length ? fight(s, 4) : next(s)),
  '보스로 곧장': (s) => (awake(s).some((m) => m.elite || m.boss) ? fight(s, 4) : next(s, true)),
  멀어지기: (s) => (awake(s).length ? fight(s, 7) : next(s)),
  가만히: (s) => (awake(s).length ? { x: 0, y: 0 } : next(s)),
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
  const maxT = Math.round(30 * 60 / ctx.dt);                            // 30분에서 끊는다
  const stop = (x) => x.run.dead || x.run.phase === 'done';
  s = runPolicy(s, POLICIES[policy], maxT, ctx, stop);
  const first = { dead: s.run.dead, atBoss: s.run.atBoss };
  let retries = 0;
  while (s.run.dead && retries < RETRY && s.t - s.run.startT < maxT) {   // 「보스 앞에서 다시」(RFT-08)
    s = step(s, { t: s.run.atBoss ? 'retryBoss' : 'restart' }, ctx); retries++;
    s = runPolicy(s, POLICIES[policy], maxT - (s.t - s.run.startT), ctx, stop);
  }
  const run = s.run;
  return { dead: first.dead, atBoss: first.atBoss, doneAfterRetry: run.phase === 'done', retries, done: run.phase === 'done' && retries === 0, min: (s.t - run.startT) * ctx.dt / 60, left: run.groups.filter((g) => !g.cleared).length, skills: Object.keys(s.skills) };
}

// 같은 입력 → 같은 결과(DGE-01)
const a = oneRun('det-1', 1, '다가가기'), b = oneRun('det-1', 1, '다가가기');
console.log('같은 seed 두 번:', JSON.stringify(a) === JSON.stringify(b) ? '같음' : '다름 ✗', JSON.stringify(a));

const t0 = Date.now();
console.log(`\n등급 | 이동 방식 | 판 수 | 한 번에 끝냄 | 죽음 | 그중 보스에서 | 다시 해서 끝냄(5번까지) | 판 길이(분, 끝낸 판 평균·최소~최대) | 30분 넘김 | 다시 한 횟수(평균)`);
for (const tier of TIERS) for (const p of Object.keys(POLICIES)) {
  const rs = []; for (let i = 0; i < N; i++) rs.push(oneRun('h' + i, tier, p));
  const done = rs.filter((r) => r.done), dead = rs.filter((r) => r.dead), boss = rs.filter((r) => r.dead && r.atBoss), retried = rs.filter((r) => r.doneAfterRetry && r.retries > 0);
  const mins = rs.filter((r) => r.doneAfterRetry).map((r) => r.min);
  const avg = mins.length ? (mins.reduce((x, y) => x + y, 0) / mins.length).toFixed(1) : '-';
  const rng = mins.length ? `${Math.min(...mins).toFixed(1)}~${Math.max(...mins).toFixed(1)}` : '-';
  console.log(`${tier} | ${p} | ${N} | ${done.length} | ${dead.length} (${Math.round(dead.length / N * 100)}%) | ${boss.length} | ${retried.length} | ${avg} (${rng}) | ${rs.filter((r) => !r.doneAfterRetry && !r.dead).length} | ${(rs.reduce((x, r) => x + r.retries, 0) / N).toFixed(1)}`);
}
console.log(`\n걸린 시간 ${((Date.now() - t0) / 1000).toFixed(1)} 초 · 시작 장비(팔 날 등급 1·강화 0, 스킬 없음, 칩 없음)`);
