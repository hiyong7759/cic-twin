// 싸움 효과(VFX) — 스킬을 쓰고, 맞히고, 봉인하고, 보상을 여는 순간을 작은 알갱이로 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 스킬을 쓰고 맞힌 것이 눈에 보여야 쓰는 맛이 난다(사용자 2026-12-23 "스킬 같은 이펙트 효과가 없으니까 쓰는 맛도 안 나고").
//   러너의 공격은 runfx.js, 몹의 공격은 foefx.js, 그 밖의 순간(봉인·회피·보상)은 여기. 그리는 수단은 grains.js 하나다 — 큰 빛·면·바닥 그림을 다시 들이지 않는다(사용자 2026-12-31 "너무 커 … 아직도 너무 과해").
// 색의 뜻: 빨강(적)·노랑(위험 예고)은 러너의 스킬에 쓰지 않는다. 화면은 흔들지 않는다(사용자 2026-12-22 "왜 이렇게 흔들려").
// 바뀌는 정보: 없음(보기 전용)
import * as THREE from 'three';
import { Grains } from './grains.js';
import { RunFx, SHOT_V, TAU, rnd } from './runfx.js';
export { SHOT_V };

export const COLOR = { '기본 공격': 0x3fe6ff, 휩쓸기: 0x2ab8ff, 파동: 0x9a62ff, 잔상: 0xff4ac4, 반격막: 0x3fffc0, 덮어쓰기: 0xffffff };
const FAMS = ['날', '충격', '사출', '장치'];
const BY_EXTRA = { 단비: 0x4a90ff, 감염: 0x5aff4a, 따라붙음: 0xff6ae0, 이음: 0xa468ff, '먼 곳': 0x9fdcff, 표시: 0x3fe6ff, 막: 0x3fffc0, 씨앗: 0x9cff4a, 곪음: 0x4aff9a };
const ATTR = { 전기: 0x4fd0ff, 물: 0x5a90ff, 열: 0xff9a4f, 바이러스: 0x6aff5a };

export class Vfx {
  constructor(scene, flat) { this.flat = flat; this.t = 10; this.struck = []; this.power = 0; this.uni = { uTime: { value: 10 }, uDim: { value: 1 }, uRun: { value: new THREE.Vector3() } }; this.grains = new Grains(scene, this.uni); this.grains.t = this.t; this.fx = new RunFx(this); this.begin(); }
  colorOf(id, ctx) { return COLOR[id] ?? BY_EXTRA[ctx?.skills[id]?.['부가']] ?? 0x3fe6ff; }
  // 한 틱의 사건을 그리기 앞서: 지금 낀 팔의 계열, 손으로 쓴 스킬인지. struck = 이번에 맞은 자리(사슬·고리를 거는 데 쓴다)
  begin(fam, cast, ctx) { this.struck.length = 0; this.fam = FAMS.includes(fam) ? fam : '날'; this.castId = cast?.id ?? '기본 공격'; this.castStage = cast?.stage || 1; this.castC = cast?.id && ctx ? this.colorOf(cast.id, ctx) : null; }
  // S = 지금 힘(0~1): 영구 성장 this.power 와 이번 판의 힘 단계(SKL-16)
  str(stage = 1) { return Math.min(1, 0.6 * this.power + 0.4 * (stage - 1) / 4); }
  skill(f, ctx) { if (f.id === '기본 공격') return this.fx.hand(f, this.fam, this.str(f.stage)); this.fx.cast(f, this.colorOf(f.id, ctx), this.str(f.stage || 3)); }
  echo(f, ctx) { this.fx.echo(f, this.colorOf(f.id, ctx), this.str(f.stage || 3)); }
  fin(f) { this.fx.finish(f, this.str(f.stage)); }
  // 맞는 순간: 때린 쪽으로 튀는 불티 몇 개와 그 공격의 자국. w = 탄·칼날이 닿기까지. 한꺼번에 여럿이 맞으면 앞의 일곱에만 자국을 남긴다
  hit(f, dir, w = 0.02) {
    const c = ATTR[f.attr] ?? 0x9fe6ff, S = this.str(this.castStage), big = f.react || f.open || f.eff > 0; this.struck.push([f.x, f.y]); if ((this.hits = this.hitAt === this.t ? this.hits + 1 : 1) > 14) return; this.hitAt = this.t;
    this.fx.spark(f.x - dir[0] * 0.25, f.y - dir[1] * 0.25, 1, (this.hits > 5 ? 3 : 6) + (big ? 14 : 0) + 12 * S, 8, c, { dir: Math.atan2(dir[1], dir[0]), wide: 0.5, up: 2.5, life: 0.26, wait: w }); if (this.hits <= 7 && !f.by) this.fx.mark(f, this.castId === '기본 공격' ? this.fam : this.castId, dir, w, this.castId === '기본 공격' ? c : this.castC ?? c, S);
  }
  burst(f) { const S = this.str(this.castStage); this.fx.wave(f.x, f.y, 0.15, f.r, 20 + 90 * S, COLOR['기본 공격'], { wait: this.lastShot === this.t ? this.late : 0, life: 0.26, hop: 2 }); }   // 키운 기본 공격이 터진다(RSH-03)
  // 봉인: 몸이 가루가 되어 때린 쪽으로 흩어지고, 푸른 알갱이가 러너에게 모인다(마나가 차는 것). 졸개는 짧게, 엘리트와 보스만 크게
  seal(f, dir = [0, 0], w = 0) {
    if ((this.seals = this.sealAt === this.t ? this.seals + 1 : 1) > 16) return; this.sealAt = this.t; const s = f.boss ? 2.6 : f.elite ? 1.8 : 1, n = f.boss ? 900 : f.elite ? 320 : this.seals > 6 ? 18 : 34;
    this.grains.many(n, { c: 0xd84a78, life: 0.6, drag: 2.5, g: 5 }, (q, i) => { const a = i * 2.4, z = rnd(), R = 0.45 * s * Math.sqrt(1 - (2 * z - 1) ** 2); q.x = f.x + Math.cos(a) * R; q.y = f.y + Math.sin(a) * R; q.h = 0.15 + z * 1.4 * s; q.vx = dir[0] * rnd(3, 8) + Math.cos(a) * 1.6 * s; q.vy = dir[1] * rnd(3, 8) + Math.sin(a) * 1.6 * s; q.vh = rnd(0.5, 3) * s; q.wait = w; q.life = rnd(0.35, 0.75) * (s > 1 ? 1.4 : 1); if (i % 5 === 0) q.c = 0xffb0d0; });
    if (s > 1) this.fx.wave(f.x, f.y, 0.4, 2 * s, 90 * s, 0xff7ab8, { wait: w, rows: 3, hop: 3, life: 0.5 }); this.grains.many(5 * s, { c: 0x6fd6ff, mode: 1 }, (q) => { q.x = f.x; q.y = f.y; q.h = 0.8; q.vx = rnd(-5, 5); q.vy = rnd(-5, 5); q.vh = rnd(2, 5); q.wait = w + rnd(0.1); q.life = rnd(0.45, 0.75); });
  }
  // 러너가 맞음(RSH-10): 때린 쪽에서 붉은 알갱이가 밀려온다
  ouch(x, y, f) { this.fx.spark(x, y, 1.1, 46, 8, 0xff4a58, { dir: f.x === undefined ? 0 : Math.atan2(y - f.y, x - f.x), wide: f.x === undefined ? Math.PI : 0.8, up: 3, life: 0.4 }); this.fx.wave(x, y, 0.3, 1.5, 48, 0xff4a58, { rows: 2 }); }
  // 예고가 끝나 때린 자리(foefx.js 가 모르는 공격)
  slam(f) { const c = 0xff5a48, a = Math.atan2(f.dy || 0, f.dx || 0); if (f.kind === 'line') return f.hit ? this.fx.line([f.x, f.y, 0.1], [f.x + f.dx * f.l, f.y + f.dy * f.l, 0.1], 0.06, { c, life: 0.35, g: 8 }, { v: [0, 0, 2.5], jit: f.w * 0.2 }) : this.fx.spark(f.x, f.y, 0.2, 8, 3, c); if (f.kind === 'cone') return this.fx.spark(f.x, f.y, 0.5, 70, f.r * 4, c, { dir: a, wide: Math.acos(f.cos), up: 2, life: 0.3, drag: 3 }); this.fx.wave(f.x, f.y, f.r0 || 0.3, f.r || 2, 40 * (f.r || 2), c, { rows: 3 }); }
  // 기본 공격이 한 단계 달아오른 순간, 스킬을 키운 순간
  warm(x, y, st) { this.fx.coil(x, y, 0.8, 1.2 + st * 0.25, 50 + st * 20, COLOR['기본 공격'], { life: 0.5 }); }
  grow(x, y, c) { this.fx.coil(x, y, 1, 3, 360, c, { arms: 4, life: 0.8 }); this.fx.wave(x, y, 0.4, 3, 130, c, { rows: 2, life: 0.5 }); }
  // 가두기(SKL-17): 줄이 이어진 순간 줄을 따라 솟고, 안이 터진다
  pen(f, pull) { const P = f.pts, m = Math.max(1, Math.floor(P.length / 60)); this.grains.many(P.length / m * 4, { c: 0x5fe6ff, g: 6, life: 0.5 }, (q, i) => { const p = P[Math.min(P.length - 1, (i >> 2) * m)]; q.x = p[0]; q.y = p[1]; q.h = 0.05 + (i & 3) * 0.12; q.vh = 2 + (i & 3) * 0.5; }); if (pull) this.fx.inward(f.x, f.y, 0.7, 3.4, 160, 0.35, 0xb08cff); }
  penBurst(f) { const n = Math.min(8, f.n), r = 2 + n * 0.4; this.fx.wave(f.x, f.y, 0.3, r, 120 + n * 50, 0xff6ae0, { rows: 4, hop: 3.4, life: 0.5 }); this.fx.spark(f.x, f.y, 0.7, 40 + n * 30, r * 2.4, 0xffb0f0, { up: 5, life: 0.5 }); if (f.all) this.fx.coil(f.x, f.y, 0.9, 5, 420, 0xffffff, { arms: 5 }); }
  penChain(f) { this.fx.wave(f.x, f.y, 0.2, f.r, 70, 0xff6ae0, { wait: 0.12 + rnd(0.12), rows: 2 }); }
  arc(f, c) { this.fx.zap([f.x0, f.y0, 1.1], [f.x1, f.y1, 1.1], c, { life: 0.18 }); }                       // 몹에서 몹으로 이어진 전기
  guard(R) { this.fx.coil(0, 0, 0.75, 1.7, 34, 0x7fe0ff, { arms: 4, turn: 0.5, spin: 2, life: 0.4, stick: true, k: 0.7 }); }   // 막(실드 계열)이 켜진 동안(SKL-14)
  pack(f) { this.fx.spark(f.x, f.y, 0.4, 30, 4, 0xff8a4a, { up: 4, life: 0.5 }); }                             // 문에서 한 떼가 들어온다
  weak(f) { this.fx.ball(f.x, f.y, 0.9, 0.3, 36, { c: 0xffffff, life: 0.3, drag: 5 }, [0, 0, 0], 4); }
  clear(f) { this.fx.wave(f.x, f.y, 0.3, 2.3, 80, 0xffe08a, { rows: 2 }); }
  drop(f, c) { this.fx.coil(f.x, f.y, 0.45, 1.1, 60, c, { arms: 2, life: 0.6 }); }                              // 장비가 떨어지는 순간 등급 색
  // 간발의 회피(EDG-01): 흰 물결이 반격 거리까지 퍼지고 가는 칼줄이 돈다
  counter(f) { this.fx.wave(f.x, f.y, 0.5, f.r, 260, 0xbff4ff, { rows: 3, hop: 1.5, life: 0.45 }); for (let i = 0; i < 3; i++) this.fx.slash(f.x, f.y, 0.7 + i * 0.35, f.r * (0.55 + i * 0.12), i * TAU / 3, { rows: 4, per: 44, arc: 1.4, spin: i % 2 ? 9 : -9, life: 0.36, c: 0x9fefff }); }
  // 과부하(EDG-02): 물결 셋이 방을 쓸고 기둥이 감겨 오른다. 구를 때가 되면 발밑에서 몇 알이 오른다
  overload(f) { const c = 0xff6ae0; for (let i = 0; i < 3; i++) this.fx.wave(f.x, f.y, 0.5, f.r * (0.6 + i * 0.2), 260 + i * 120, i % 2 ? 0xffc4f4 : c, { rows: 4, hop: 3, wait: i * 0.1, life: 0.55 }); this.fx.coil(f.x, f.y, 1, 5, 800, c, { arms: 6, life: 0.9 }); }
  aura(x, y) { this.fx.coil(0, 0, 0.6, 1.3, 26, 0xff8ae6, { arms: 2, life: 0.4, stick: true, k: 0.8 }); }
  // 보스 변신(BOS-07): 알갱이가 보스에게 빨려 들었다가 끝나는 순간 터져 나간다
  gather2(f) { for (let i = 0; i < 6; i++) this.fx.inward(f.x, f.y, 1.8, 6, 180, 0.5, i % 3 ? 0xff8a4a : 0xffe0d0, { wait: i * 0.38, up: 1.8 }); }
  quake(f) { const c = 0xff7a4a; for (let i = 0; i < 3; i++) this.fx.wave(f.x, f.y, 0.8, 5 + i * 2.5, 320 + i * 140, i ? c : 0xffe0d0, { rows: 5, hop: 4, wait: i * 0.1, life: 0.7 }); this.fx.ball(f.x, f.y, 1.8, 0.8, 500, { c, life: 0.7, drag: 3, g: 4 }, [0, 0, 1], 11); }
  // 보상 상자: 내려앉기 → 빨아들이기 → 터지며 솟았다가 러너에게 모인다. c = 가장 좋은 보상의 색
  land(x, y) { this.fx.wave(x, y, 0.5, 3.4, 220, 0xffc46a, { rows: 3, hop: 2 }); }
  found(x, y) { this.fx.spark(x, y, 0.5, 70, 2.4, 0xffd07a, { up: 6, life: 0.8 }); }
  gather(x, y, c) { this.fx.inward(x, y, 0.6, 2.8, 14, 0.3, c, { up: 1.2 }); }
  jackpot(x, y, c) { this.fx.coil(x, y, 0.9, 6, 900, c, { arms: 6, turn: 3, life: 1.3 }); this.fx.wave(x, y, 0.4, 4.5, 320, c, { rows: 4, life: 0.7, hop: 3 }); this.fx.spark(x, y, 0.8, 420, 4, 0xffd07a, { up: 12, life: 1.4, drag: 0.8 }); this.grains.many(120, { mode: 1 }, (q, i) => { q.x = x; q.y = y; q.h = 1; q.vx = rnd(-5, 5); q.vy = rnd(-5, 5); q.vh = rnd(4, 9); q.c = i % 2 ? c : 0xffd07a; q.wait = 0.25 + rnd(0.4); q.life = rnd(0.9, 1.5); }); }
  // 남아 있는 장판: 0.05초마다 한 번씩 무늬를 되풀이한다
  areas(list, ctx) {
    if (this.t - (this.licked || 0) <= 0.05) return; this.licked = this.t; this.beat = (this.beat || 0) + 1; const n = Math.min(40, list.length);
    for (let i = 0; i < n; i++) { const e = list[i]; if (e.kind === 'steam') this.grains.many(4, { c: 0xc8d4e8, life: 0.9, wob: 0.12, k: 0.6 }, (q) => { const a = rnd(TAU), r = e.r * Math.sqrt(rnd()); q.x = e.x + Math.cos(a) * r; q.y = e.y + Math.sin(a) * r; q.h = 0.1; q.vh = rnd(0.6, 1.5); }); else if (n < 6 || (i + this.beat) % 3 === 0) this.fx.zone(e, this.colorOf(e.id, ctx), this.str(e.stage || 1), n < 6 ? this.beat : Math.floor(this.beat / 3)); }
  }
  update(dt, x, y, h) { this.t += dt; this.grains.rep = 3; this.uni.uTime.value = this.t; this.uni.uRun.value.set(x, h + 1.1, -y); this.grains.floor = h; this.grains.update(this.t); }
}
