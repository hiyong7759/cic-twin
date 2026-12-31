// 규칙부 — 간발의 회피와 과부하(EDG). 화면을 모른다(DGE-01).
// 존재 이유: 싸움에서 손이 하는 일이 걷기뿐이고, 잘 피해도 얻는 것이 없었다(사용자 2026-12-29 "그냥 전투 자체가 일반 90초 리미테드도 마찬가지고 그냥 재미가 없어").
//   맞기 직전에 구르면 세상이 느려지며 반격이 터지고, 그렇게 모은 힘을 원하는 때에 한꺼번에 쏟는다. 피하는 것이 곧 가장 센 공격이 된다.
// 바뀌는 정보: s.run 의 slow(느려진 남은 틱)·beat(느려진 동안 몇 번째 틱인지)·rage(과부하 0~100)·over(과부하 남은 틱)·edges(이번 판에 간발로 피한 수), s.runner.rest(구른 뒤 다시 구르기까지)
// 숫자는 ctx.C 의 edg.*, 규칙은 docs/games/dungeon/modules/edg.md. 90초 폭주와 보스전 두 방에서만 켜진다.
import { len } from './core.js';
import { note, sec, inTele, hitFx, skillDamage, armAttr, mobsOf } from './game.js';
import { inRoom } from './boss.js';
import { stagger } from './bossmoves.js';
import { leaping } from './moves.js';

const live = (s) => inRoom(s) && s.run.phase === 'fight' && !s.run.dead;
// 지금 구르면 간발인가: 곧 터질 예고 안에 서 있거나, 달려드는 몸·날아오는 탄이 곧 닿는다
export function danger(s, ctx) {
  if (!live(s)) return false; const C = ctx.C, R = s.runner, W = C['edg.window_s'], pad = C['cbt.runner_r'];
  if (s.cb.tele.some((t) => t.t <= sec(ctx, W) && inTele(t, R.x, R.y, pad))) return true;
  const hits = (x, y, vx, vy, r) => { const v = len(vx, vy); if (v < 0.1) return len(x - R.x, y - R.y) < r + pad + 1; const p = ((R.x - x) * vx + (R.y - y) * vy) / v; return p > -r && p < v * W + r + pad && Math.abs((R.x - x) * vy - (R.y - y) * vx) / v < r + pad; };
  if (s.cb.mobs.some((m) => m.mode === 'dash' && !leaping(m) && !m.weak && !m.sealed && hits(m.x, m.y, m.dx * C['cbt.dash_speed'], m.dy * C['cbt.dash_speed'], m.r))) return true;
  return s.cb.shots.some((b) => hits(b.x, b.y, b.vx, b.vy, b.r));
}
// 구르기를 시작한 순간에 부른다. 간발이면 느려짐·반격·과부하
export function tryEdge(s, ctx) {
  const run = s.run, C = ctx.C, R = s.runner; if (!live(s) || run.slow > 0 || !danger(s, ctx)) return false;
  run.slow = sec(ctx, C['edg.slow_s']); run.beat = 0; run.edges = (run.edges || 0) + 1; R.rest = 0; const n = strikeAll(s, ctx, C['edg.counter_r'], C['edg.counter'], '반격', C['edg.stun_s']);
  gain(s, ctx, C['edg.gain_edge']); note(s, 'edge', { x: R.x, y: R.y, r: C['edg.counter_r'], n, nth: run.edges }); return true;
}
// 러너 둘레를 한꺼번에 때리고 비틀거리게 한다. 비틀거리는 몹은 빈틈이라 더 아프고(cbt.open_mult), 하던 공격도 끊긴다. 보스는 여러 번 쌓여야 비틀거린다
function strikeAll(s, ctx, r, k, by, stun) {
  const R = s.runner, dmg = skillDamage(s, ctx, '기본 공격') * k, attr = armAttr(s), cutOff = new Set(); let n = 0;
  for (const m of mobsOf(s).slice()) {
    if (m.weak || m.sealed || m.mode === 'shift' || len(m.x - R.x, m.y - R.y) >= r + m.r) continue; n++;
    if (m.boss) stagger(s, ctx, m); else if (m.mode !== 'caught') { m.mode = 'tired'; m.timer = sec(ctx, stun); m.next = null; m.cd = m.cdMax; cutOff.add(m.id); }
    hitFx(s, ctx, by, m, dmg, attr);
  }
  s.cb.tele = s.cb.tele.filter((t) => !cutOff.has(t.src)); return n;
}
// 느려진 동안 세상은 edg.slow_rate 틱에 한 번만 움직인다. 러너는 제 속도다. 돌려주는 값 = 이번 틱에 세상도 움직이는지
export function worldTurn(s, ctx, dx, dy) {
  const run = s.run; if (!(run.slow > 0)) return true;
  run.slow--; const go = run.beat++ % ctx.C['edg.slow_rate'] === 0;
  if (!go && run.at) { run.at = [run.at[0] + dx, run.at[1] + dy]; run.trail += len(dx, dy); }   // 멈춘 틱에 걸은 만큼은 러너의 빠르기로 잘못 재지 않는다
  return go;
}
// ───────── 과부하(EDG-02) ─────────
export function gain(s, ctx, v) {
  const run = s.run; if (!live(s) || run.over > 0) return; const was = run.rage || 0; run.rage = Math.min(100, was + v); if (was < 100 && run.rage >= 100) note(s, 'rageFull');
}
export const over = (s) => s.run?.over > 0;
export function overload(s, ctx) {
  const run = s.run, C = ctx.C, R = s.runner; if (!live(s) || (run.rage || 0) < 100 || run.over > 0) return false;
  run.rage = 0; run.over = sec(ctx, C['edg.over_s']); R.iframe = Math.max(R.iframe || 0, sec(ctx, 0.5)); R.cds = {}; s.cb.shots = s.cb.shots.filter((b) => len(b.x - R.x, b.y - R.y) > C['edg.over_r']);
  const n = strikeAll(s, ctx, C['edg.over_r'], C['edg.over_hit'], '과부하', C['edg.stun_s']); note(s, 'overload', { x: R.x, y: R.y, r: C['edg.over_r'], n }); return true;
}
export function edgeTick(s) { const run = s.run, R = s.runner; if (R.rest > 0) R.rest--; if (run.over > 0 && --run.over === 0) note(s, 'overEnd'); }
export const edgeReset = (s) => { Object.assign(s.run, { slow: 0, beat: 0, rage: 0, over: 0, edges: 0 }); s.runner.rest = 0; };
