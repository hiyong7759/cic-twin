// 러너의 공격 그림(보기 전용) — 스킬마다 하는 동작을 입체로 보여 준다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유 셋(모두 사용자 2026-12-31):
//   1) 개성 "그냥 무조건 동그랗고 크고 이런 광량이 크고 이런 게 아니라 다양한 그 스킬의 형태에 따라서 달라야지 … 색깔하고 패턴만 조금 다르지 너무 개성이 없잖아" → 색을 빼고 봐도 무슨 스킬인지 알 수 있게 모양·움직임·맞은 자국을 스킬마다 따로 둔다
//   2) 성장 "처음에 엄청 약하다가 나중에 겁나 세져야지 화려한 건데 실제로 지금은 너무 과해" → 힘 S(0~1) 하나로 조각의 수·크기·빛이 함께 자란다. 처음에는 조각 한둘뿐이고 스스로 빛나지 않는다
//   3) 입체 "지금 대부분이 바닥만 이렇게 밝게 하는 스타일인데 그런 모양 말고 입체적으로 보여야 되고" → 바닥 그림은 자국과 장판의 테두리에만 쓴다. 나머지는 solid.js 의 덩어리다
// 힘 S = 영구 성장(팔·스킬 숙련·체력, view.js 의 power)과 이번 판의 힘 단계(SKL-16)를 섞은 값. 숫자는 근거 없음(찍어 보고 맞춤)
// 바뀌는 정보: 없음
import { SHOT_V, THIN, CRACK, FLY, FLARE } from './vfx.js';

const TAU = Math.PI * 2, rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a)), sin = Math.sin, cos = Math.cos;
const face = (ux, uy) => Math.atan2(ux, -uy);                                   // 이 쪽을 앞(+Z)으로
const FAM = { 날: 0x3fe6ff, 충격: 0x6aa8ff, 사출: 0xb08cff, 장치: 0x5fffe0 };
const STONE = 0x8d93a8, WHITE = 0xe8f2ff;

export class SkillFx {
  constructor(v) { this.v = v; this.turn = 0; }
  sol(name, p, o) { this.v.solid.put(this.v.t, name, p, o); }
  // 이번 그림에 쓰는 값 한 벌. n·m = 힘에 따라 자라는 개수와 크기
  kit(f, c, S) { const dx = (f.tx ?? f.x) - f.x, dy = (f.ty ?? f.y) - f.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L; return { f, c, S, x: f.x, y: f.y, L, ux, uy, r: f.r || 1, yaw: face(ux, uy), g: 0.05 + 0.95 * S * S, n: (a, b) => Math.round(a + (b - a) * S), m: (a, b) => a + (b - a) * S, at: (a, b = 0, h = 1.1) => [f.x + ux * a - uy * b, f.y + uy * a + ux * b, h] }; }
  dust(q, x, y, h, a, b, sp, o = {}) { const n = q.n(a, b); if (n > 0) this.v.spray(x, y, h, n, sp, q.c, { size: q.m(0.03, 0.055), life: 0.4, ...o }); }   // 불티는 힘이 붙은 뒤에만 는다
  rocks(x, y, n, o = {}) { for (let i = 0; i < n; i++) { const a = rnd(TAU), sp = rnd(1.5, 4) * (o.sp ?? 1), z = rnd(0.12, 0.3) * (o.z ?? 1); this.sol('rock', [x + cos(a) * (o.r ?? 0.2), y + sin(a) * (o.r ?? 0.2), 0.1], { v: [cos(a) * sp, sin(a) * sp, rnd(3, 6) * (o.up ?? 1)], g: 17, s: z, tumble: rnd(-12, 12), spin: rnd(-9, 9), life: rnd(0.5, 0.8), wait: o.wait || 0, c: o.c ?? STONE, glow: o.glow ?? 0 }); } }
  // 둥글게 솟는 송곳. lean = 바깥으로 눕는 각
  spikes(x, y, r, n, h, o = {}) { for (let i = 0; i < n; i++) { const a = (o.off ?? 0) + i * TAU / n + rnd(-0.12, 0.12), H = h * rnd(0.7, 1.15); this.sol('spike', [x + cos(a) * r, y + sin(a) * r, 0], { yaw: face(cos(a), sin(a)), pitch: o.lean ?? 0.35, s: [H * (o.w ?? 0.32), H, H * (o.w ?? 0.32)], mode: 1, life: o.life ?? 0.5, wait: (o.wait || 0) + rnd(0.04), c: o.c ?? WHITE, glow: o.glow ?? 0.2 }); } }

  cast(f, c, S) {
    if (f.ult) S = Math.min(1, S + 0.3); const q = this.kit(f, c, S), fn = SKILL[f.id]; if (fn) this[fn](q); else this.other(q);
    if (f.ult) { this.rocks(q.x, q.y, q.n(6, 18), { r: 1.4, sp: 1.6, up: 1.7, z: 1.3 }); this.spikes(q.x, q.y, 1.5, 10, q.m(1.2, 2.4), { c, glow: q.g, life: 0.7 }); }   // 궁극: 발밑이 함께 뒤집힌다
  }
  // ───────── 둘레 ─────────
  whirl(q) {   // 휩쓸기: 칼날이 서서 한 바퀴 돈다
    const n = q.n(1, 3), T = 0.4; for (let i = 0; i < n; i++) this.sol('blade', [q.x, q.y, 0.75 + i * 0.4], { s: [q.r, q.m(1.2, 3), q.r], yaw: this.turn + i * TAU / n, spin: -TAU / T * 1.05, roll: i % 2 ? -0.16 : 0.13, life: T, from: 0.75, c: i === 2 ? WHITE : q.c, glow: q.g * 0.8 }); this.turn += 1.7;
    for (let i = 0; i < q.n(0, 26); i++) { const a = rnd(TAU), r = q.r * rnd(0.7, 1); this.v.bit(FLY, [q.x + cos(a) * r, q.y + sin(a) * r, rnd(0.5, 1.4)], [sin(a) * 9, -cos(a) * 9, rnd(0, 2)], 0.3, 0.04, q.c, { wait: rnd(0.2), long: 1.6 }); }
    if (q.S > 0.7) this.v.mark(THIN, q.x, q.y, q.r, q.r, 0.4, q.c, { k: 0.5 });
  }
  rain(q) {   // 디지털 비: 가는 기둥이 하늘에서 꽂히고 꽂힌 자리에서 물관이 튄다
    for (let i = 0, n = q.n(14, 84); i < n; i++) { const a = rnd(TAU), r = Math.sqrt(rnd()) * q.r, X = q.x + cos(a) * r, Y = q.y + sin(a) * r, w = rnd(0.55), z = 6.5, T = 0.2; this.sol('shard', [X, Y, z], { v: [0, 0, -z / T], pitch: Math.PI / 2, s: [q.m(0.1, 0.26), q.m(0.1, 0.26), q.m(0.5, 1.5)], mode: 2, life: T, wait: w, c: q.c, glow: 0.2 + q.g * 0.9 }); if (i % 2 || q.S > 0.5) this.spikes(X, Y, 0.16, 4, q.m(0.28, 0.6), { lean: 0.6, w: 0.22, wait: w + T, life: 0.24, c: 0x9fd0ff, glow: q.g * 0.4 }); }
  }
  pillars(q, D = q.r) {   // 데이터: 바닥에서 네모 기둥이 파도처럼 올라온다.
    const st = q.m(1.5, 1.15), N = Math.floor(D / st); for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const X = i * st, Y = j * st, d = Math.hypot(X, Y); if (d > D || !i && !j || (i + j) % 2) continue; const w = q.m(0.3, 0.42), H = (rnd() < 0.25 ? 1 : rnd(0.25, 0.6)) * q.m(0.9, 2.3); this.sol('bar', [q.x + X, q.y + Y, 0], { s: [w, H, w], mode: 1, life: 0.5, wait: d / D * 0.24, c: q.c, glow: q.g * 0.6 * rnd() }); }
    for (let i = 0, n = q.n(4, 18); i < n; i++) { const a = rnd(TAU), v = rnd(2, 5); this.sol('cube', [q.x, q.y, 0.6], { v: [cos(a) * v, sin(a) * v, rnd(4, 7)], g: 13, s: rnd(0.12, 0.24), tumble: rnd(-9, 9), spin: rnd(-9, 9), life: rnd(0.5, 0.8), c: q.c, glow: q.g * 0.5 }); }
  }
  seeds(q) {   // 씨앗비: 씨를 던지면 포물선으로 떨어져 싹이 튼다
    for (let i = 0, n = q.n(4, 18); i < n; i++) { const a = i * 2.4 + rnd(0.4), r = q.r * Math.sqrt((i + 0.6) / n) * 0.95, X = q.x + cos(a) * r, Y = q.y + sin(a) * r, T = 0.26 + r * 0.025, g = 26, z = 1.4; this.sol('orb', [q.x, q.y, z], { v: [(X - q.x) / T, (Y - q.y) / T, (g * T * T / 2 - z) / T], g, s: 0.1, mode: 2, life: T, c: q.c, glow: 0.2 }); this.sprout(X, Y, q, T); }
  }
  sprout(X, Y, q, wait) { const h = q.m(0.8, 1.5); this.sol('sprout', [X, Y, 0], { s: [h, h, h], yaw: rnd(TAU), mode: 1, life: 0.75, wait, c: q.c, glow: q.g * 0.5 }); if (q.S > 0.4) this.rocks(X, Y, 2, { wait, z: 0.5, sp: 0.5, up: 0.6 }); }
  seedPop(q) { this.spikes(q.x, q.y, 0.35, 7, 1, { c: q.c, lean: 0.8, w: 0.24, life: 0.35, glow: q.g * 0.4 }); for (let i = 0; i < 6; i++) { const a = rnd(TAU); this.sol('petal', [q.x, q.y, 0.3], { v: [cos(a) * 3, sin(a) * 3, rnd(3, 5)], g: 9, s: 0.4, spin: 6, tumble: 7, life: 0.6, c: q.c }); } }
  // ───────── 관통 ─────────
  sonic(q) {   // 파동: 서 있는 고리가 앞으로 날아가며 벌어진다. 소리가 통처럼 뻗는다
    const n = q.n(2, 7), T = 0.36; for (let i = 0; i < n; i++) this.sol('hoop', q.at(0.5, 0, 1.05), { v: [q.ux * (q.L - 0.5) / T, q.uy * (q.L - 0.5) / T, 0], yaw: q.yaw, s: [q.r * (1 - i * 0.05), q.r * (1 - i * 0.05), q.m(0.8, 2.2)], from: 0.3, mode: 4, life: T, wait: i * 0.05, c: i % 3 === 2 ? WHITE : q.c, glow: q.g * 0.7 });
    for (let i = 0; i < q.n(0, 14); i++) { const d = rnd(q.L), s = rnd() < 0.5 ? 1 : -1; this.v.bit(FLY, q.at(d, s * q.r * 0.9, 0.2), [-q.uy * s * 3, q.ux * s * 3, rnd(1, 3)], 0.35, 0.04, q.c, { wait: d / q.L * T }); }
  }
  links(q) {   // 네트워크: 마디가 차례로 서고 곧은 줄이 이어진다. 맞은 적도 마디가 된다
    const N = q.n(3, 7), R = q.m(0.025, 0.06), P = [q.at(0.4, 0, 1.2)], z = q.m(0.13, 0.24); for (let i = 1; i <= N; i++) P.push(q.at(q.L * i / N, (i % 2 ? 1 : -1) * q.r * 0.6, i % 2 ? 1.9 : 0.8));
    const node = (p, w, s = 1) => this.sol('cube', p, { s: z * s, yaw: 0.8, pitch: 0.6, spin: 5, tumble: 4, life: 0.6, wait: w, c: WHITE, glow: q.g * 0.6 }), w = (i) => i * 0.2 / N;
    P.forEach((p, i) => { if (i) { node(p, w(i)); this.tube(P[i - 1], p, R, 0.5, q.c, q.g, w(i) - 0.02); } if (i > 1 && q.S > 0.25) this.tube(P[i - 2], p, R * 0.6, 0.42, q.c, q.g * 0.5, w(i) + 0.05); });
    const on = this.v.struck.map(([x, y]) => [x, y, 1.1]); on.forEach((p, i) => { node(p, 0.12, 1.6); this.tube(i ? on[i - 1] : P[Math.min(N, 1 + (i % N))], p, R * 1.2, 0.5, q.c, q.g, 0.12 + i * 0.03); });
  }
  tube(a, b, r, life, c, g = 0.2, wait = 0, o = {}) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dy); this.sol('tube', a, { yaw: face(dx, dy), pitch: -Math.atan2(dz, h), s: [r, r, Math.hypot(h, dz)], life, wait, c, glow: g, ...o }); }
  chain(q) {   // 중계 사슬: 쇠사슬이 고리 하나씩 풀려 나가 끝의 갈고리가 박힌다
    const z = q.m(0.75, 1.35), st = 0.46 * z, n = Math.min(44, Math.floor(q.L / st)), T = 0.2; for (let i = 0; i < n; i++) { const d = (i + 1) * st, h = 1.05 + sin(d / q.L * Math.PI) * 0.5; this.sol('link', q.at(d, sin(d * 1.3) * 0.12, h), { yaw: q.yaw, roll: i % 2 ? Math.PI / 2 : 0, s: z, life: 0.62 - d / q.L * T * 0.6, wait: d / q.L * T, c: i % 2 ? q.c : 0xb9a8e8, glow: q.g * 0.4 }); }
    const e = q.at(q.L, 0, 0.9); for (const a of [-0.7, 0, 0.7]) this.sol('shard', e, { yaw: q.yaw + a, s: q.m(0.5, 1), life: 0.42, wait: T, c: WHITE, glow: q.g * 0.4 }); this.rocks(e[0], e[1], q.n(2, 9), { wait: T });
    const on = this.v.struck; for (let i = 1; i < on.length; i++) { const [a, b] = [on[i - 1], on[i]], D = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(12, Math.floor(D / st)); for (let j = 1; j < k; j++) this.sol('link', [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k, 1], { yaw: face(b[0] - a[0], b[1] - a[1]), roll: j % 2 ? Math.PI / 2 : 0, s: z, life: 0.45, wait: 0.12 + j * 0.01, c: q.c, glow: q.g * 0.4 }); }
  }
  beam(q) {   // 신호: 바늘처럼 가는 빛 한 줄. 힘이 붙으면 굵어지고 고리가 둘러지고 두 줄이 감는다
    const a = q.at(0.6), b = q.at(q.L), R = q.m(0.035, 0.26); this.tube(a, b, R, 0.32, q.c, 0.5 + q.g, 0); if (q.S > 0.3) this.tube(a, b, R * 0.45, 0.24, 0xffffff, 1, 0, { s: [R * 1.15, R * 0.4, q.L] });
    for (let i = 0, n = q.n(0, 7); i < n; i++) this.sol('hoop', q.at(q.L * (i + 0.6) / n), { yaw: q.yaw, s: [R * 3.4, R * 3.4, 1], from: 0.4, mode: 4, life: 0.4, wait: i * 0.02, c: q.c, glow: q.g * 0.6 });
    if (q.S > 0.6) for (let i = 0; i < 22; i++) { const d = q.L * i / 22, w = i * 1.1; for (const s of [0, Math.PI]) this.sol('shard', q.at(d, sin(w + s) * 0.55, 1.1 + cos(w + s) * 0.55), { yaw: q.yaw, s: [0.2, 0.2, 0.34], life: 0.4, wait: i * 0.007, c: WHITE, glow: 0.4 }); }
    this.sol('hoop', a, { yaw: q.yaw, s: q.m(0.25, 0.7), from: 1.8, life: 0.25, c: q.c, glow: q.g });
  }
  hunt(q) {   // 추적 신호: 표적에 틀이 걸리고, 옆으로 흩어져 나간 미사일이 한 점으로 모인다
    const n = q.n(1, 7), on = this.v.struck.length ? this.v.struck : [q.at(q.L)], T = 0.28; on.slice(0, 6).forEach(([x, y]) => this.sol('cage', [x, y, 1], { s: q.m(0.6, 0.85), from: 1.7, life: 0.7, spin: 2.5, c: q.c, glow: 0.1 + q.g * 0.3 }));
    for (let i = 0; i < n; i++) { const [tx, ty] = on[i % on.length], b = (i - (n - 1) / 2) * 0.75, p = q.at(0.3, b, 1.2 + (i % 2) * 0.5), w = i * 0.035, D = [tx - p[0], ty - p[1]], g = 22, vz = (g * T * T / 2 + 1 - p[2]) / T, z = q.m(0.9, 1.5); this.sol('missile', p, { v: [D[0] / T, D[1] / T, vz], g, yaw: face(D[0], D[1]), pitch: -Math.atan2(vz, Math.hypot(...D) / T), tumble: g / (Math.hypot(...D) / T), s: z, mode: 2, life: T, wait: w, c: WHITE, glow: 0.15 });
      for (let j = 0; j < 7; j++) { const k = j / 7, t = k * T; this.sol('orb', [p[0] + D[0] * k, p[1] + D[1] * k, p[2] + vz * t - g * t * t / 2], { s: 0.09 * z * (1.4 - k * 0.5), from: 0.5, mode: 4, life: 0.4, wait: w + t, c: 0x9aa7bd, glow: 0 }); }                                                  // 연기 꼬리
      this.spikes(tx, ty, 0.25, q.n(4, 9), q.m(0.7, 1.4), { wait: w + T, lean: 0.8, w: 0.22, life: 0.3, c: q.c, glow: q.g }); this.rocks(tx, ty, q.n(1, 4), { wait: w + T }); }
  }
  scan(q) {   // 스캔: 격자판이 서서 훑고 지나간 자리마다 네모 틀이 채워진다
    const T = 0.42; for (let i = 0; i < q.n(1, 3); i++) this.sol('grid', q.at(0.6, 0, 1), { v: [q.ux * (q.L - 0.8) / T, q.uy * (q.L - 0.8) / T, 0], yaw: q.yaw, s: [q.r * 0.95, q.m(0.85, 1.25), 1], from: 0.35, mode: 2, life: T, wait: i * 0.07, c: i ? WHITE : q.c, glow: 0.15 + q.g * 0.7 });
    for (const s of [-1, 1]) this.tube(q.at(0.3, 0, 1.3), q.at(q.L, q.r * s, 0.1), 0.018, 0.4, q.c, 0.3);
    this.v.struck.forEach(([x, y]) => { const w = Math.max(0, (x - q.x) * q.ux + (y - q.y) * q.uy) / q.L * T; this.sol('cage', [x, y, 0.95], { s: [0.8, 0.95, 0.8], from: 1.7, life: 0.9, wait: w, c: q.c, glow: 0.2 + q.g * 0.5 }); });
  }
  // ───────── 밀침 ─────────
  push(q) {   // 반격막: 두꺼운 방패가 사방으로 밀고 나간다
    const n = q.n(4, 9), T = 0.4, go = q.r * 0.75; for (let i = 0; i < n; i++) { const a = i * TAU / n + 0.4, ux = cos(a), uy = sin(a); this.sol('shield', [q.x + ux * 0.9, q.y + uy * 0.9, 0.85], { v: [ux * go / T, uy * go / T, 0], yaw: face(ux, uy), pitch: -0.12, s: q.m(0.8, 1.5), from: 0.6, life: T, c: q.c, glow: q.g * 0.6 }); }
    if (q.S > 0.45) this.spikes(q.x, q.y, q.r * 0.8, q.n(6, 16), q.m(0.6, 1.3), { c: q.c, wait: 0.25, lean: 0.7, glow: q.g * 0.5 }); this.rocks(q.x, q.y, q.n(0, 10), { r: 1.2, sp: 1.8 });
  }
  windows(q) {   // 인터페이스: 네모난 창이 둘러 떠서 밖으로 밀어낸다
    const n = q.n(3, 9), T = 0.62; for (let j = 0; j < (q.S > 0.65 ? 2 : 1); j++) for (let i = 0; i < n; i++) { const a = (i + j * 0.5) * TAU / n + 0.5, ux = cos(a), uy = sin(a), go = q.r * 0.5; this.sol('window', [q.x + ux * 1.1, q.y + uy * 1.1, 1.05 + j * 1.15], { v: [ux * go / T, uy * go / T, 0.3], yaw: face(ux, uy), pitch: -0.2, s: q.m(0.75, 1.15), from: 0.5, life: T, wait: j * 0.08 + i * 0.012, c: i % 3 ? q.c : WHITE, glow: 0.12 + q.g * 0.5 }); }
  }
  eye(q) {   // 감시막: 머리 위에 눈이 떠서 살을 돌리며 훑는다
    const h = q.m(2.6, 3.4), z = q.m(0.32, 0.62), T = 0.75; this.sol('orb', [q.x, q.y, h], { s: [z * 1.5, z, z], life: T, c: WHITE, glow: 0.1 }); this.sol('orb', [q.x, q.y - z * 0.72, h - 0.05], { s: [z * 0.55, z * 0.55, z * 0.4], life: T, c: q.c, glow: 0.3 + q.g }); this.sol('orb', [q.x, q.y - z * 1.06, h - 0.07], { s: [z * 0.24, z * 0.24, z * 0.12], life: T, c: 0x101820, glow: 0 });
    for (const s of [0, 1]) this.sol('hoop', [q.x, q.y, h], { s: z * (2 + s * 0.5), pitch: 1.1 + s * 0.5, spin: s ? -4 : 4, life: T, c: q.c, glow: q.g * 0.5 });
    const n = q.n(4, 10), g = q.r * 0.85, len = Math.hypot(g, h), R = q.m(0.025, 0.07); for (let i = 0; i < n; i++) this.sol('tube', [q.x, q.y, h], { yaw: i * TAU / n, spin: 2.2, pitch: Math.atan2(h, g), s: [R, R, len], life: T * 0.85, wait: 0.05, c: q.c, glow: 0.2 + q.g * 0.6 });
  }
  twister(q) {   // 태풍막: 깔때기 회오리가 서고 부스러기가 감겨 오른다
    const H = q.m(2.4, 5), n = q.n(5, 12), T = 0.75; for (let i = 0; i < n; i++) { const k = i / (n - 1), r = 0.45 + k * k * q.r * q.m(0.28, 0.42); this.sol('hoop', [q.x + sin(i * 1.7) * 0.18, q.y + cos(i * 1.7) * 0.18, 0.2 + k * H], { pitch: Math.PI / 2 + sin(i * 2.1) * 0.16, twist: 9, roll: i, s: [r, r, q.m(1, 2.4)], from: 0.5, life: T, wait: k * 0.12, c: i % 3 ? q.c : WHITE, glow: q.g * 0.3 }); }
    for (let i = 0; i < q.n(3, 9); i++) this.sol('blade', [q.x, q.y, 0.3 + rnd(H * 0.8)], { s: [rnd(0.25, 0.5) * q.r * q.m(0.6, 1), 1.2, rnd(0.25, 0.5) * q.r * q.m(0.6, 1)], yaw: rnd(TAU), spin: -rnd(11, 16), life: T, wait: rnd(0.12), from: 0.5, c: q.c, glow: q.g * 0.4 });
    for (let i = 0, m = q.n(8, 46); i < m; i++) { const r = rnd(0.25, 0.95) * q.r; this.sol(i % 3 ? 'rock' : 'shard', [q.x, q.y, rnd(0.1, 1)], { mode: 3, v: [r, -rnd(8, 13), rnd(1, H * 0.9)], yaw: rnd(TAU), tumble: 6, s: rnd(0.12, 0.3), from: 0.3, life: rnd(0.5, 0.85), wait: rnd(0.15), c: i % 3 ? STONE : q.c, glow: i % 3 ? 0 : q.g * 0.4 }); }
  }
  other(q) { this.spikes(q.x, q.y, 1.4, q.n(5, 12), q.m(0.8, 2), { c: q.c, glow: q.g * 0.5 }); }
  wipe(q) {   // 덮어쓰기: 바닥 판이 한쪽에서 다른 쪽으로 차례로 들려 뒤집힌다
    const D = q.m(4.5, 7), st = 1.75, N = Math.floor(D / st), T = 0.5; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { if ((i + j) % 2 || !i && !j) continue; const X = i * st, Y = j * st, H = q.m(0.8, 1.8) * rnd(0.8, 1.2), g = 8 * H / T / T; this.sol('cube', [q.x + X, q.y + Y, 0.08], { v: [0, 0, g * T / 2], g, yaw: Math.PI / 2, tumble: Math.PI / T, s: [1.5, 0.13, 1.5], mode: 2, life: T, wait: (X + D) / D * 0.24, c: (i - j) % 4 ? 0x9fb4e8 : q.c, glow: 0.03 + q.g * 0.3 * rnd() }); }
  }

  // ───────── 장판: 깔려 있는 동안 되풀이된다 ─────────
  zone(e, c, S, st) {
    const q = this.kit({ ...e, r: e.r }, c, S), on = (n) => st % n === 0, X = (r, a) => [q.x + cos(a) * r, q.y + sin(a) * r];
    if (e.id === '잔상') { if (on(q.n(9, 4))) this.ghost(q, ...X(q.r * rnd(0.25, 0.8), rnd(TAU))); }
    else if (e.id === '회로') { if (on(6)) this.traces(q); }
    else if (e.id === '전력망') this.pylons(q, st);
    else if (e.id === '쏟아짐') { if (on(q.n(6, 2))) { const [x, y] = X(q.r * Math.sqrt(rnd()) * 0.85, rnd(TAU)); this.sol('orb', [x, y, 0.1], { v: [0, 0, rnd(0.6, 1.5)], s: rnd(0.12, 0.3) * q.m(0.8, 1.3), from: 0.2, mode: 4, life: 0.6, c, glow: q.g * 0.4 }); } }
    else if (on(8)) this.other(q);
  }
  ghost(q, x, y) {   // 잔상: 러너를 닮은 그림자가 나타나 한 번 벤다
    const a = rnd(TAU), yaw = a, z = q.m(0.95, 1.12); this.sol('figure', [x, y, 0], { yaw, s: z, from: 0.96, life: 0.5, c: q.c, glow: 0.05 + q.g * 0.35 }); this.sol('blade', [x, y, 0.95], { yaw: yaw + 1.1, spin: -9, roll: rnd(-0.4, 0.4), s: [q.m(1.1, 1.7), 1.5, q.m(1.1, 1.7)], life: 0.22, wait: 0.13, c: WHITE, glow: q.g * 0.5 });
  }
  ghosts(q) { for (let i = 0, n = q.n(2, 6); i < n; i++) { const a = i * TAU / n + 0.6, r = q.r * 0.6; this.ghost(q, q.x + cos(a) * r, q.y + sin(a) * r); } }
  traces(q) {   // 회로: 바닥에서 도드라진 배선이 직각으로 꺾이며 뻗고 끝에 칩이 붙는다. 러너를 따라간다
    const n = q.n(4, 10), w = q.m(0.06, 0.11); for (let i = 0; i < n; i++) { let d = i % 4, x = 0, y = 0, left = q.r * rnd(0.8, 1), t = 0; const D = [[1, 0], [0, 1], [-1, 0], [0, -1]]; x = D[d][0] * 0.5 + D[(d + 1) % 4][0] * (Math.floor(i / 4) - 0.5) * 0.45; y = D[d][1] * 0.5 + D[(d + 1) % 4][1] * (Math.floor(i / 4) - 0.5) * 0.45;
      for (let j = 0; j < 4 && left > 0.2; j++) { const l = Math.min(left, rnd(0.6, 1.5)), [ux, uy] = D[d]; if (Math.hypot(x + ux * l, y + uy * l) > q.r) break; this.sol('cube', [x + ux * l / 2, y + uy * l / 2, 0.12], { stick: true, yaw: face(ux, uy), s: [w, 0.14, l + w], life: 0.42, wait: t, c: q.c, glow: 0.1 + q.g * 0.5 }); x += ux * l; y += uy * l; left -= l; t += 0.03; d = (d + (rnd() < 0.5 ? 1 : 3)) % 4; if (D[d][0] * x + D[d][1] * y < 0) d = (d + 2) % 4; }
      this.sol('cube', [x, y, 0.2], { stick: true, s: [0.32, q.m(0.2, 0.5), 0.32], life: 0.42, wait: t, c: WHITE, glow: 0.1 + q.g * 0.4 }); if (q.S > 0.4 && i % 2) this.v.zap([q.x + x, q.y + y, 0.4], [q.x + x * 0.3, q.y + y * 0.3, 1.2], q.c, { w: 0.04, life: 0.14, fork: 0, wait: t }); }
  }
  pylons(q, st) {   // 전력망: 송전탑이 둘러서고 꼭대기끼리 전선이 튄다. 러너를 따라간다
    const n = q.n(3, 8), R = q.r * 0.86, z = q.m(0.85, 1.3), P = (i) => [cos(i * TAU / n + 0.5) * R, sin(i * TAU / n + 0.5) * R]; if (st % 4 === 0) for (let i = 0; i < n; i++) this.sol('pylon', [...P(i), 0], { stick: true, yaw: Math.PI / 2 - (i * TAU / n + 0.5), s: z, mode: 2, life: 0.21, c: 0xc8a0d8, glow: 0.05 + q.g * 0.15 });
    if (st % 2 === 0) for (let i = 0; i < n; i++) { if (rnd() > q.m(0.55, 1)) continue; const a = P(i), b = P(i + 1); this.v.zap([q.x + a[0], q.y + a[1], 1.95 * z], [q.x + b[0], q.y + b[1], 1.95 * z], q.c, { w: q.m(0.035, 0.07), life: 0.12, jag: 0.22, fork: 0, k: q.m(0.8, 1.4) }); }
  }
  puddles(q) {   // 쏟아짐: 끈적한 덩어리가 튀어 나가 여러 무더기로 눌러앉는다
    for (let i = 0, n = q.n(4, 18); i < n; i++) { const a = i * 2.4, r = q.r * Math.sqrt((i + 0.3) / n) * 0.9, X = q.x + cos(a) * r, Y = q.y + sin(a) * r, T = 0.22 + rnd(0.1), z = rnd(0.45, 0.85) * q.m(0.9, 1.6); this.sol('orb', [q.x, q.y, 1.4], { v: [(X - q.x) / T, (Y - q.y) / T, (10 * T * T - 1.4) / T], g: 20, s: z * 0.4, mode: 2, life: T, c: q.c, glow: 0.05 }); this.sol('orb', [X, Y, 0], { s: [z, 0.26, z * 0.85], yaw: rnd(TAU), from: 0.4, life: 3.9, wait: T, c: q.c, glow: 0.04 + q.g * 0.15 }); }
  }

  // ───────── 기본 공격: 팔 계열마다. 가장 자주 나가므로 가장 소박하다 ─────────
  hand(f, fam, S) {
    const c = FAM[fam], q = this.kit(f, c, S), T = Math.max(0.05, q.L / SHOT_V), odd = this.turn++ % 2 ? 1 : -1, o = q.at(0.7, 0, 1.1), v = [q.ux * (q.L - 0.6) / T, q.uy * (q.L - 0.6) / T, 0]; this.v.lastShot = this.v.t; this.v.late = T;
    if (fam === '날') { const r = q.m(1, 1.9); this.sol('blade', [f.x, f.y, 1.05], { yaw: q.yaw + odd * 0.9, spin: -odd * 9, roll: odd * 0.35, s: [r, q.m(0.8, 1.8), r], life: 0.2, from: 0.85, c, glow: q.g * 0.6 }); if (S > 0.3) this.sol('blade', o, { v: [v[0] * 0.55, v[1] * 0.55, 0], yaw: q.yaw, s: q.m(0.35, 0.9), mode: 2, life: T * 1.8, c, glow: q.g * 0.6 }); }
    else if (fam === '충격') { const z = q.m(0.2, 0.34); this.sol('rock', o, { v, s: z * 2, tumble: 20, mode: 2, life: T, c, glow: 0.2 + q.g * 0.4 }); if (S > 0.25) this.sol('hoop', o, { v: [q.ux * 5, q.uy * 5, 0], yaw: q.yaw, s: q.m(0.3, 0.75), from: 0.4, mode: 4, life: 0.22, c, glow: q.g * 0.4 }); }
    else if (fam === '사출') { const n = q.n(1, 3); for (let i = 0; i < n; i++) { const b = (i - (n - 1) / 2) * 0.3; this.sol('shard', q.at(0.7, b, 1.1), { v, yaw: q.yaw, s: [q.m(0.18, 0.24), q.m(0.18, 0.24), q.m(0.55, 0.85)], mode: 2, life: T, wait: i * 0.025, c, glow: 0.3 + q.g * 0.5 }); if (S > 0.2) this.sol('cube', q.at(0.5, 0.15 * odd, 1.1), { v: [-q.uy * odd * 2.5, q.ux * odd * 2.5, 3], g: 14, s: [0.05, 0.05, 0.13], tumble: 14, life: 0.45, wait: i * 0.025, c: 0xd8cfe8 }); } }
    else { this.v.zap(o, [f.tx, f.ty, 1], c, { w: q.m(0.035, 0.085), life: 0.16, jag: q.m(0.18, 0.4), fork: S * 2, k: q.m(0.8, 1.4) }); if (S > 0.35) this.sol('cube', q.at(0.4, 0.5 * odd, 1.7), { s: q.m(0.16, 0.3), spin: 8, tumble: 6, life: 0.3, c, glow: q.g * 0.4 }); }
    if (S > 0.3) this.v.bit(FLARE, o, [0, 0, 0], 0.08, q.m(0.3, 0.7), c, { k: q.m(0.3, 0.8) });
  }
  // 마무리 한 방(SKL-16)
  finish(f, S) {
    const c = FAM[f.fam] ?? FAM.사출, q = this.kit(f, c, S), w = q.L / SHOT_V;
    if (f.fam === '날') { const [ex, ey] = f.to[0], D = Math.hypot(ex - f.x, ey - f.y) || 1, T = 0.28; for (let i = 0; i < q.n(1, 3); i++) this.sol('blade', q.at(0.3, 0, 0.8 + i * 0.35), { v: [q.ux * D / T, q.uy * D / T, 0], yaw: q.yaw, roll: (i - 1) * 0.25, s: [f.r * 1.3, q.m(1.2, 2.6), f.r * 1.3], from: 0.7, mode: 2, life: T, wait: i * 0.045, c: i ? WHITE : c, glow: q.g * 0.7 }); }
    else if (f.fam === '충격') { this.spikes(f.tx, f.ty, f.r * 0.6, q.n(6, 12), q.m(0.8, 1.9), { c, wait: w, glow: q.g * 0.5 }); this.rocks(f.tx, f.ty, q.n(4, 14), { wait: w, sp: 1.3 }); if (S > 0.4) this.v.mark(CRACK, f.tx, f.ty, f.r, f.r, 0.8, c, { wait: w, k: 0.22 }); }
    else if (f.fam === '장치') for (const [x, y] of f.to) { this.sol('cage', [x, y, 1], { s: q.m(0.6, 1), from: 1.5, spin: 6, life: q.m(0.3, 0.45), wait: w, c, glow: q.g * 0.5 }); for (let i = 0; i < q.n(1, 5); i++) this.v.zap([x + rnd(-1, 1), y + rnd(-1, 1), q.m(1.9, 6)], [x, y, 0.1], c, { w: q.m(0.05, 0.11), life: 0.18, fork: 0, wait: w + i * 0.03 }); }
    else for (const [x, y] of f.to) { const ax = x - f.x, ay = y - f.y, D = Math.hypot(ax, ay) || 1, T = Math.max(0.08, D / SHOT_V * 1.8); this.sol('shard', [f.x + ax / D * 0.6, f.y + ay / D * 0.6, 1.1], { v: [ax / T, ay / T, 0], yaw: face(ax, ay), s: [q.m(0.22, 0.55), q.m(0.22, 0.55), q.m(0.6, 1.5)], mode: 2, life: T, c, glow: 0.2 + q.g }); }
  }
  // 이어치기(SKL-16): 같은 동작을 한 번 더, 힘을 덜어서. 관통·장판은 그 자리에서 그 스킬의 맞은 자국이 크게 터진다
  echo(f, c, S) {
    if (f.shape === '둘레' || f.shape === '밀침') return this.cast({ ...f, ult: false }, c, S * 0.6);
    const q = this.kit({ x: f.x, y: f.y, r: f.r }, c, S * 0.8); this.spikes(f.x, f.y, f.r * 0.55, q.n(6, 12), q.m(0.7, 1.6), { c, glow: q.g * 0.4, lean: 0.6 }); for (let i = 0; i < 3; i++) { const a = rnd(TAU); this.mark({ x: f.x + cos(a) * f.r * 0.4, y: f.y + sin(a) * f.r * 0.4 }, f.id, [cos(a), sin(a)], 0, c, S); }
  }
  // ───────── 맞은 자국: 무엇에 맞았는지 몸 위에 남는다 ─────────
  mark(f, id, d, w, c, S) {
    const { x, y } = f, W = { wait: w }, [ux, uy] = d, q = this.kit(f, c, S), yaw = face(ux, uy), g = q.g * 0.5, k = SKILL[id] || id;
    const cut = (roll, s = 1) => this.sol('blade', [x - ux * 0.75, y - uy * 0.75, 1], { yaw, roll, s: [q.m(0.9, 1.4) * s, 1, q.m(0.9, 1.4) * s], from: 0.6, life: 0.16, c, glow: g, ...W });
    if (k === 'whirl' || k === '날') cut((this.turn % 2 ? 1 : -1) * 0.8);
    else if (k === 'ghosts') { cut(0.9); cut(-0.9); }
    else if (k === 'push') { this.sol('shield', [x - ux * 0.5, y - uy * 0.5, 0.9], { v: [ux * 3, uy * 3, 0], yaw, s: 0.55, life: 0.22, c, glow: g, ...W }); }
    else if (k === '충격' || k === 'chain') this.rocks(x, y, q.n(2, 6), { ...W, c: k === 'chain' ? c : STONE });
    else if (k === '사출' || k === 'beam') for (let i = 0, n = q.n(2, 5); i < n; i++) { const a = Math.atan2(uy, ux) + rnd(-0.4, 0.4); this.sol('shard', [x, y, 1.05], { v: [cos(a) * rnd(6, 11), sin(a) * rnd(6, 11), rnd(-1, 3)], g: 9, yaw: face(cos(a), sin(a)), s: [0.12, 0.12, 0.3], life: 0.24, c, glow: g, ...W }); }                       // 등 뒤로 뚫고 나가는 파편
    else if (k === '장치' || k === 'traces' || k === 'grid') for (let i = 0; i < q.n(1, 3); i++) this.v.zap([x + rnd(-0.6, 0.6), y + rnd(-0.6, 0.6), 1.7], [x + rnd(-0.6, 0.6), y + rnd(-0.6, 0.6), 0.2], c, { w: 0.04, life: 0.16, jag: 0.22, fork: 0, wait: w + i * 0.04, k: q.m(0.7, 1.2) });
    else if (k === 'sonic') this.sol('hoop', [x, y, 1], { yaw, s: q.m(0.7, 1.2), from: 1.5, life: 0.2, c, glow: g, ...W });
    else if (k === 'rain') this.spikes(x, y, 0.25, 5, q.m(0.35, 0.7), { c: 0x9fd0ff, lean: 0.8, w: 0.2, life: 0.25, ...W });
    else if (k === 'pillars' || k === 'wipe') for (let i = 0, n = q.n(2, 6); i < n; i++) { const a = rnd(TAU); this.sol('cube', [x, y, 1], { v: [cos(a) * 3, sin(a) * 3, rnd(2, 5)], g: 14, s: rnd(0.12, 0.22), tumble: 8, life: 0.5, c, glow: g, ...W }); }
    else if (k === 'seeds') this.sprout(x, y, q, w);
    else if (k === 'puddles') this.sol('orb', [x, y, 0.05], { s: [0.6, 0.2, 0.5], from: 0.3, life: 0.5, c, glow: 0.05, ...W });
    else if (k === 'windows') this.sol('window', [x - ux * 0.4, y - uy * 0.4, 1.1], { yaw, s: 0.5, from: 1.4, life: 0.25, c, glow: g, ...W });
    else if (k === 'twister') this.sol('hoop', [x, y, 0.7], { pitch: Math.PI / 2 + 0.2, twist: 12, s: 0.75, from: 0.4, life: 0.3, c, glow: g, ...W });
    else if (k === 'eye') this.tube([x, y, 2.8], [x, y, 0.1], q.m(0.03, 0.07), 0.22, c, g, w);
  }
}
// 스킬 → 그리는 동작. 새 스킬을 더하면 여기에 하나를 더한다(없으면 송곳만 솟는다)
const SKILL = { 휩쓸기: 'whirl', 파동: 'sonic', 잔상: 'ghosts', 반격막: 'push', 덮어쓰기: 'wipe', '디지털 비': 'rain', 데이터: 'pillars', 회로: 'traces', 네트워크: 'links', 신호: 'beam', 스캔: 'scan', 인터페이스: 'windows', 씨앗비: 'seeds', 쏟아짐: 'puddles', 전력망: 'grid', '중계 사슬': 'chain', '추적 신호': 'hunt', 감시막: 'eye', 태풍막: 'twister', 씨앗: 'seedPop' };
SkillFx.prototype.grid = function grid(q) { this.pylons(q, 0); this.rocks(q.x, q.y, q.n(2, 8), { r: q.r * 0.8, z: 0.7 }); };
