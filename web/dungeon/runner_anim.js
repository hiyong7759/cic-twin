// 러너 동작 재생기 — 사람처럼 무게를 싣고 움직이게 한다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 동작 파일을 번갈아 틀기만 하면 발이 미끄러지고, 멈출 때 뚝 서고, 뛰는 쪽과 쏘는 쪽이 따로 논다
//   (사용자 2026-12-22 "캐릭터 애니메이션이 너무 부자연스럽거든"). 그래서 러너가 실제로 움직인 거리와 방향을 매 프레임 재서 자세를 맞춘다.
// 하는 일(순서대로)
//   1. 걸음: 서 있기·걷기·달리기·전력 질주를 속도에 맞춰 섞고, 보폭만큼만 발을 굴린다(발이 미끄러지지 않음)
//   2. 싸움 동작: 달리는 중이면 윗몸만, 서 있으면 다리까지 쓴다. 쏘는 쪽으로 윗몸을 돌리고, 등 뒤를 쏘면 뒷걸음질한다
//   3. 이어짐: 동작이 바뀌는 순간의 자세와 빠르기를 이어받아 부드럽게 넘긴다(관성 이음). 몸 위치·온몸 관절·발은 빠르기가 한 장면 만에 바뀌지 않게 가속하며 따라간다(Chase)
//   4. 무게: 출발·정지·방향 전환 때 몸이 쏠리고, 멈추면 무릎이 눌린다. 달리다 뒤로 돌면 한 발을 짚고 낮췄다가 민다.
//      맞으면 네 가지(왼어깨·배·오른어깨·머리)로 번갈아 다르게 휘청인다
//   5. 발: 디딘 발은 땅에 붙어 있고, 서서 몸을 돌리면 발을 떼어 옮겨 딛는다. 구르고 일어날 때는 몸이 빠른 동안 발을 들고 있다가 딛는다
//   6. 팔: 옷과 몸의 두께만큼 팔을 벌려 몸을 뚫지 않게 한다
//   7. 머리카락·재킷(hair_*, jkt_* 뼈가 있으면)은 몸을 따라 늦게 흔들린다
// 화면(view.js)은 예전처럼 locomote(이름)·fire(이름)·update(dt)·reset() 만 부른다. 바라보는 방향은 러너의 회전에서 읽는다
//   (더 정확히 하려면 update 전에 ra.face = 게임이 정한 방향(라디안) 을 넣는다). 동작 이름과 사건의 짝은 scripts/dungeon_art/README.md 「러너 동작」.
export const UPPER_ONLY = ['shot', 'shot_l', 'wave', 'trap', 'guard', 'hurt', 'drink'];   // 달리는 중에는 윗몸만 쓰는 동작
export const FULL_BODY = ['sweep', 'roll', 'down'];                                        // 늘 온몸을 쓰는 동작
const GAITS = ['walk', 'jog', 'run'], AIMED = new Set(['shot', 'shot_l', 'wave', 'trap', 'guard']), HOLD = new Set(['down']), LOOPS = new Set(['idle', 'ready', ...GAITS]);
const NOMINAL = { idle: 0, walk: 1.33, run: 6 };                                           // 제자리 미리 보기에서 쓰는 속도(m/s)
const PI = Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const wrap = (a) => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; }, ease = (dt, tau) => 1 - Math.exp(-dt / tau);

// ── 사원수·벡터(배열 [x,y,z,w]) ──
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qi = (a) => [-a[0], -a[1], -a[2], a[3]], qn = (a) => { const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1; return [a[0] / l, a[1] / l, a[2] / l, a[3] / l]; };
const qr = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const qmix = (a, b, t) => { if (t <= 0) return a; const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, u = 1 - t; return qn([a[0] * u + b[0] * s, a[1] * u + b[1] * s, a[2] * u + b[2] * s, a[3] * u + b[3] * s]); };
const qvec = (v) => { const l = Math.hypot(v[0], v[1], v[2]); if (l < 1e-7) return [0, 0, 0, 1]; const s = Math.sin(l / 2) / l; return [v[0] * s, v[1] * s, v[2] * s, Math.cos(l / 2)]; };       // 회전 벡터 → 회전
const qlog = (q) => { const g = q[3] < 0 ? -1 : 1, s = Math.hypot(q[0], q[1], q[2]); if (s < 1e-7) return [0, 0, 0]; const k = g * 2 * Math.atan2(s, Math.abs(q[3])) / s; return [q[0] * k, q[1] * k, q[2] * k]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const qto = (a, b) => { const k = 1 / ((len(a) * len(b)) || 1); return qn([(a[1] * b[2] - a[2] * b[1]) * k, (a[2] * b[0] - a[0] * b[2]) * k, (a[0] * b[1] - a[1] * b[0]) * k, 1 + dot(a, b) * k]); };   // a 를 b 로 보내는 회전

/** 스프링 하나(값·빠르기). 무게가 있는 것처럼 목표를 따라간다 */
class Spring { constructor(hz, damp) { this.k = (2 * PI * hz) ** 2; this.c = 2 * damp * 2 * PI * hz; this.x = 0; this.v = 0; } step(to, dt) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.k * (to - this.x) - this.c * this.v) * h; this.x += this.v * h; } return this.x; } }

// 몸의 두께(기본 자세에서 잰 값, m): [뼈, 가운데 x·z, 옆 반지름, 앞뒤 반지름, 아래 높이, 위 높이]. 팔이 옷과 몸을 뚫지 않게 밀어낼 때 쓴다. 허벅지는 따로(엉덩이 쪽 → 무릎 쪽)
const BODY_SIZE = {
  trunk: [['pelvis', 0, 0.012, 0.166, 0.112, 0.9, 1.045], ['spine_01', 0, 0.015, 0.142, 0.102, 1.03, 1.15], ['spine_02', 0, 0.012, 0.105, 0.088, 1.14, 1.27], ['spine_03', 0, 0.002, 0.112, 0.102, 1.25, 1.42]],
  thigh: [0.092, 0.062],
  // 팔에서 살펴보는 점: [마디(0 위팔, 1 아래팔, 2 손), 마디 위의 자리, 굵기]
  arm: [[0, 0.6, 0.038], [0, 1, 0.044], [1, 0.4, 0.04], [1, 0.75, 0.036], [1, 1, 0.032], [2, 0.09, 0.032], [2, 0.15, 0.024]],
  sole_z: [0.092, -0.138],      // 밑창 앞코·뒤꿈치의 앞뒤 자리
}, GAP = 0.004;      // 몸집이 다른 러너(남자)는 모델이 자기 치수를 nv_body 로 들고 있고, 없으면 여자 러너인 이 값을 쓴다

// 맞았을 때 튕기는 모습 넷을 돌아가며 쓴다: [윗몸이 도는 세기(x 앞뒤, y 좌우 틀기, z 옆), 머리, 밀리는 거리(x 옆, z 앞뒤), 주저앉는 세기]. 받은 기록은 0.4초짜리 하나뿐이고 밋밋해서 몸의 탄력으로 만든다
const HITS = [[[-10, 16, -5], [-7, -9, 3], [0.9, -2.6], 1], [[15, 3, 1], [-11, 0, 0], [0, -3.2], 2.2], [[-10, -16, 5], [-7, 9, -3], [-0.9, -2.6], 1], [[-9, 5, 8], [-14, 13, 8], [0.5, -2], 0.6]];

/** 부드럽게 따라가기: 목표의 빠르기가 갑자기 바뀌어도 이쪽은 가속하며 따라간다. 목표가 고르게 움직이면 뒤처지지 않는다. a 가 클수록 바짝 붙는다 */
class Chase {
  constructor(a, rot = false) { this.a = a; this.rot = rot; this.x = null; }
  set(u) { this.x = u; this.u = u; this.y = [0, 0, 0]; this.v = [0, 0, 0]; this.c = [0, 0, 0]; }
  // y = 목표에서 벗어난 만큼, v = 빠르기, c = 가속. 식의 답을 한 번에 구하므로 장면을 잘게 나누지 않아도 되고, 화면 주사율이 달라도 똑같이 움직인다
  step(u, dt) {
    if (!this.x) { this.set(u); return u; } const { a, rot, y, v, c } = this, w = rot ? qlog(qm(u, qi(this.u))) : sub(u, this.u), e = Math.exp(-a * dt);
    for (let k = 0; k < 3; k++) { const r = w[k] / dt, A = y[k], B = v[k] - r + a * A, C = (c[k] + 2 * a * (v[k] - r) + a * a * A) / 2, f = A + (B + C * dt) * dt, g = B + 2 * C * dt; y[k] = f * e; v[k] = (g - a * f) * e + r; c[k] = (2 * C - 2 * a * g + a * a * f) * e; }
    this.u = u; return (this.x = rot ? qn(qm(qvec(y), u)) : [u[0] + y[0], u[1] + y[1], u[2] + y[2]]);
  }
}
const BODY = 22, JOINT = 42, FOOT = 66, ELBOW = 22;                                                    // 따라가는 빠르기: 몸 위치 · 관절 · 발

export class RunnerAnim {
  /** mixer: 러너 AnimationMixer(뼈를 찾는 데만 쓴다), clips: {이름(소문자): AnimationClip}, inPlace: 제자리에서 보여 주는 미리 보기인지 */
  constructor(mixer, clips, { inPlace = false } = {}) {
    this.mixer = mixer; this.clips = clips; this.root = mixer.getRoot(); this.inPlace = inPlace; this.t = 0;
    this.root.updateWorldMatrix(true, true);
    this.size = { ...BODY_SIZE }; this.root.traverse((o) => { if (o.userData.nv_body) Object.assign(this.size, JSON.parse(o.userData.nv_body)); });
    const B = this.B = [], ix = this.ix = {}; let top = null;
    this.root.traverse((o) => { if (!o.isBone && o.name !== 'pelvis') return; if (o.name === 'pelvis') top = o.parent; if (o.name === 'pelvis' || ix[o.parent.name] !== undefined) { ix[o.name] = B.length; B.push(o); } });
    this.par = B.map((b) => (b.name === 'pelvis' ? -1 : ix[b.parent.name])); this.off = B.map((b) => b.position.toArray()); this.rest = B.map((b) => b.quaternion.toArray());
    // 골반 위의 노드(뼈대 틀)가 가진 변환. 러너 뿌리를 기준으로 잰다
    const m = this.root.matrixWorld.clone().invert().multiply(top.matrixWorld), T = m.elements, s = Math.hypot(T[0], T[1], T[2]); this.r0 = qn(matq(T, s)); this.p0 = [T[12], T[13], T[14]]; this.s0 = s;
    this.C = {}; for (const [n, c] of Object.entries(clips)) this.C[n] = this._compile(c, LOOPS.has(n));
    this.side = ['l', 'r'].map((x) => ({ h: ix['thigh_' + x], k: ix['calf_' + x], a: ix['foot_' + x], b: ix['ball_' + x], on: false, x: 0, z: 0, yaw: 0, off: [0, 0, 0], oyaw: 0, step: null }));
    const F = this._fk(this.rest, this.off[0].slice()); this.floor = this.side.map((f) => [F.P[f.a][1], F.P[f.b][1]]); this.L = this.side.map((f) => [len(sub(F.P[f.k], F.P[f.h])), len(sub(F.P[f.a], F.P[f.k]))]);
    this.gait = GAITS.filter((n) => this.C[n]).map((n) => ({ n, v: this._speed(this.C[n]), dur: this.C[n].dur }));
    this.grp = B.map((b) => { const n = b.name; return /^(thigh|calf|foot|ball)_/.test(n) ? 'leg' : n === 'pelvis' ? 'pelvis' : /^(spine|neck|Head)/.test(n) ? 'torso' : /^(hair|jkt)_/.test(n) ? 'dyn' : n.endsWith('_l') ? 'armL' : 'armR'; });
    this.legs = [0, ...this.side.flatMap((f) => [f.h, f.k, f.a, f.b])].filter((i) => i !== undefined); this.free = this.par.map((j, i) => i > 0 && !this.legs.includes(i) && !/^(upper|lower)arm_/.test(B[i].name));      // free = 발 붙이기·팔 벌리기가 건드리지 않는 뼈
    this.dyn = B.map((b, i) => i).filter((i) => this.grp[i] === 'dyn').map((i) => ({ i, tip: null, v: [0, 0, 0], hair: B[i].name.startsWith('hair') }));
    this.vis = new Chase(BODY); this.hip = new Chase(JOINT); this.jq = B.map(() => new Chase(JOINT, true)); this.sag = new Spring(4, 1); for (const f of this.side) { f.cp = new Chase(FOOT); f.cr = new Chase(FOOT, true); }
    this.leanX = new Spring(3.2, 0.62); this.leanZ = new Spring(3.2, 0.62); this.dip = new Spring(3.6, 0.55); this.fl = [0, 1, 2].map(() => new Spring(2, 0.55)); this.fh = [0, 1, 2].map(() => new Spring(2.4, 0.48)); this.fp = [0, 1].map(() => new Spring(1.6, 0.8)); this.hitN = 0; this.tw = new Spring(4.5, 0.95); this.yawS = new Spring(5.5, 1);
    this._init();
  }
  _init() {
    this.act = null; this.hit = null; this.want = 'idle'; this.ph = 0; this.gs = 0; this.bs = 0; this.kw = 1; this.haltT = null; this.haltW = 0; this.w0 = 0; this.idleT = 0; this.rdy = 0; this.fightT = -9; this.v = [0, 0, 0]; this.slow = [0, 0, 0]; this.prev = null; this.drift = [0, 0]; this.byaw = null; this.back = 0;
    this.io = null; this.last = null; this.last2 = null; this.half = 0.05; this.face = null; this.aim = null; this.lastShot = null; for (const f of this.side) { f.on = false; f.off = [0, 0, 0]; f.fd = null; f.oyaw = 0; f.step = null; }
  }
  get full() { return this.act && FULL_BODY.includes(this.act.n) ? this.act : null; }
  get shot() { return this.act && !this.full ? this.act : null; }

  // ── 동작 자료 ──
  _compile(clip, loop) {                                                                    // 기록 장면 사이가 꺾이지 않게 값을 다듬어 둔다. 반복 동작은 끝과 처음의 이음새까지
    const tr = this.B.map(() => null); let pos = null;
    const soft = (t, w) => {
      const V = Float32Array.from(t.values), T = t.times, n = T.length; if (w === 4) for (let i = 1; i < n; i++) { let d = 0; for (let k = 0; k < 4; k++) d += V[i * 4 + k] * V[i * 4 - 4 + k]; if (d < 0) for (let k = 0; k < 4; k++) V[i * 4 + k] *= -1; }
      if (n < 5) return { T, V, n, loop: false }; const step = T[n - 1] / (n - 1), pass = Math.round((0.024 / step) ** 2 * 2);            // 다듬는 폭 약 0.024초
      if (loop) { let d = 0; for (let k = 0; k < w; k++) d += V[k] * V[(n - 1) * w + k]; const g = w === 4 && d < 0 ? -1 : 1; for (let P = 0; P < pass; P++) { const U = V.slice(); for (let i = 0; i < n - 1; i++) for (let k = 0; k < w; k++) { const a = i ? U[(i - 1) * w + k] : U[(n - 2) * w + k] * g, b = U[(i + 1) * w + k]; V[i * w + k] = 0.5 * U[i * w + k] + 0.25 * (a + b); } for (let k = 0; k < w; k++) V[(n - 1) * w + k] = V[k] * g; } return { T, V, n, loop: true, g }; }
      for (let P = 0; P < pass; P++) { const U = V.slice(); for (let i = 1; i < n - 1; i++) for (let k = 0; k < w; k++) V[i * w + k] = 0.5 * U[i * w + k] + 0.25 * (U[(i - 1) * w + k] + U[(i + 1) * w + k]); }
      return { T, V, n, loop: false };
    };
    for (const t of clip.tracks) { const k = t.name.lastIndexOf('.'), b = this.ix[t.name.slice(0, k)], p = t.name.slice(k + 1); if (b === undefined) continue; if (p === 'quaternion') tr[b] = soft(t, 4); else if (p === 'position' && b === 0) pos = soft(t, 3); }
    return { dur: clip.duration, tr, pos };
  }
  _at(t, time, w) {                                                                         // 네 장면을 지나는 곡선 위의 값
    const { T, V, n } = t, e = n - 1, out = w === 4 ? [0, 0, 0, 0] : [0, 0, 0]; if (n === 1 || (time <= T[0] && !t.loop)) { for (let k = 0; k < w; k++) out[k] = V[k]; return out; } if (time >= T[e] && !t.loop) { for (let k = 0; k < w; k++) out[k] = V[e * w + k]; return out; }
    let i = clamp(Math.floor((time / T[e]) * e), 0, e - 1); while (i > 0 && T[i] > time) i--; while (i < e - 1 && T[i + 1] < time) i++;
    const f = clamp((time - T[i]) / (T[i + 1] - T[i]), 0, 1), f2 = f * f, f3 = f2 * f, W = [-0.5 * f + f2 - 0.5 * f3, 1 - 2.5 * f2 + 1.5 * f3, 0.5 * f + 2 * f2 - 1.5 * f3, -0.5 * f2 + 0.5 * f3];
    for (let m = 0; m < 4; m++) { let j = i - 1 + m, g = 1; if (j < 0) { j = t.loop ? n - 2 : 0; g = t.g || 1; } else if (j > e) { j = t.loop ? 1 : e; g = t.g || 1; } const x = W[m] * g; for (let k = 0; k < w; k++) out[k] += V[j * w + k] * x; }
    return w === 4 ? qn(out) : out;
  }
  _sample(c, time, loop) {
    if (loop) time = ((time % c.dur) + c.dur) % c.dur;
    return { q: this.B.map((b, i) => (c.tr[i] ? this._at(c.tr[i], time, 4) : this.rest[i])), p: c.pos ? this._at(c.pos, time, 3) : this.off[0].slice() };
  }
  _blend(a, b, w) { return w <= 0 ? a : w >= 1 ? b : { q: a.q.map((x, i) => qmix(x, b.q[i], w)), p: mix3(a.p, b.p, w) }; }
  _fk(q, p, W = null, only = null) {                                                       // 뼈의 러너 기준 회전 M·위치 P. W = 온몸에 더할 회전(발밑이 중심), only = 이 뼈들만(부모가 먼저 오게)
    const M = [], P = [];
    for (let e = 0, N = only ? only.length : q.length; e < N; e++) {
      const i = only ? only[e] : e, j = this.par[i], Mj = j < 0 ? this.r0 : M[j]; let m = qm(Mj, q[i]), o = j < 0 ? add(this.p0, mul(qr(this.r0, p), this.s0)) : add(P[j], mul(qr(Mj, this.off[i]), this.s0));
      if (j < 0 && W) { m = qm(W, m); o = qr(W, o); } M[i] = m; P[i] = o;
    }
    return { M, P };
  }
  _speed(c) {                                                                               // 디딘 발이 뒤로 가는 빠르기 = 그 걸음에 맞는 이동 속도
    const v = [], N = 48; let pr = null; const lo = [9, 9], fr = [];
    for (let i = 0; i <= N; i++) { const s = this._sample(c, (c.dur * i) / N - (i === N ? 1e-4 : 0)), F = this._fk(s.q, s.p); fr.push(this.side.map((f) => F.P[f.b])); }
    fr.forEach((f) => f.forEach((p, k) => { lo[k] = Math.min(lo[k], p[1]); }));
    fr.forEach((f) => { if (pr) f.forEach((p, k) => { if (p[1] < lo[k] + 0.012 && pr[k][1] < lo[k] + 0.012) v.push((pr[k][2] - p[2]) * N / c.dur); }); pr = f; });
    v.sort((a, b) => a - b); return Math.max(0.3, v[v.length >> 1] || 1);
  }

  // ── 바깥에서 부르는 것 ──
  /** 서 있기·걷기·달리기 중 하나. 게임에서는 참고만 하고(실제 움직인 속도를 쓴다), 제자리 미리 보기에서는 그 속도로 걷는다 */
  locomote(name) { this.want = name; }
  /** 한 번 재생하는 동작을 시작한다. 없는 이름은 false */
  fire(name, { speed = 1 } = {}) {
    if (!this.C[name]) return false;
    if (name === 'hurt') { if (!this.hit || this.hit.t > 0.24) { this.hit = { t: 0 }; const H = HITS[this.hitN++ % HITS.length], k = this.full ? 0 : this.gs > 1.5 ? 0.65 : 1; for (let i = 0; i < 3; i++) { this.fl[i].v = this.fl[i].v * 0.4 + H[0][i] * k; this.fh[i].v = this.fh[i].v * 0.4 + H[1][i] * k; } for (let i = 0; i < 2; i++) this.fp[i].v += H[2][i] * k; this.dip.v -= H[3] * k; } this.fightT = this.t; return true; }
    if (this.act && HOLD.has(this.act.n)) return true;
    if (name === 'shot' && this.C.shot_l && this.lastShot && this.t - this.lastShot.t < 1.3 && this.lastShot.n === 'shot') name = 'shot_l';     // 이어서 쏘면 두 팔을 번갈아 쓴다
    if (name.startsWith('shot')) this.lastShot = { n: name, t: this.t };
    if (name !== 'drink') this.fightT = this.t;
    if (AIMED.has(name)) this.aim = { t: this.t, yaw: null };
    this.act = { n: name, c: this.C[name], t: 0, rate: name === 'roll' ? speed * 0.86 : speed }; this._cut(name === 'roll' ? 0.05 : name === 'down' ? 0.07 : name === 'sweep' ? 0.06 : 0.058);
    if (name === 'roll') for (const f of this.side) { f.on = false; f.step = null; }
    return true;
  }
  /** 다시 서게 한다(쓰러짐에서 일어날 때) */
  reset() { this.act = null; this.hit = null; this._cut(0.12); }
  _cut(half) { this.cut = half; }

  // ── 매 프레임 ──
  update(dt) {
    if (!(dt > 0)) return; this.t += dt; const h = Math.min(dt, 0.05), R = this.root, pos = R.position, yaw = R.rotation.y; let teleport = false;
    // 바라보는 방향: 화면이 넣어 주면 그 값, 아니면 화면의 회전 따라가기(초당 12)를 거꾸로 풀어 게임이 정한 방향을 되찾는다
    let face = this.face; if (face == null) { const d = this.prev ? wrap(yaw - this.prev.yaw) : 0; face = this.prev && Math.abs(d) > 1e-4 ? this.prev.yaw + clamp(d / Math.min(1, dt * 12), -PI, PI) : yaw; }
    if (this.inPlace) { const n = NOMINAL[this.want] ?? 0; this.drift[0] += Math.sin(yaw) * n * dt; this.drift[1] += Math.cos(yaw) * n * dt; }
    else if (this.prev && Math.hypot(pos.x - this.prev.x, pos.z - this.prev.z) > 0.8 + 30 * dt) teleport = true;
    this.prev = { x: pos.x, z: pos.z, yaw }; if (teleport) { this.vis.x = this.raw0 = null; this.slow = [0, 0, 0]; for (const f of this.side) { f.on = false; f.step = null; f.off = [0, 0, 0]; f.fd = null; f.cp.x = f.cr.x = null; } }
    // 게임의 위치는 한 장면 만에 멈춰 있다가 초속 6 m 가 된다. 몸은 가속하며 따라가고, 멈출 때는 앞으로 조금 쏠렸다가 돌아온다(0.2~0.3 m, 고르게 달릴 때는 0)
    { const u = [pos.x + this.drift[0], 0, pos.z + this.drift[1]], V = this.vis; V.step(u, Math.min(dt, 0.2)); const rv = this.raw0 ? mul(sub(u, this.raw0), 1 / dt) : [0, 0, 0]; this.raw = len(rv); this.raw0 = u; if (this.raw > 0.5) this.way = mul(rv, 1 / this.raw);      // way: 게임이 정한 이동 방향. 몸이 쏠렸다 돌아오는 것을 뒤로 걷는 것으로 읽지 않는다
      const e = sub(V.x, u); this.at = add(u, mul(e, 0.6 / Math.hypot(0.6, len(e)))); this.v = V.v.slice(); } const sp = this.way ? Math.max(0, dot(this.v, this.way)) : 0, was = this.gs; this.slow = mix3(this.slow, this.v, ease(h, 0.17));
    this.gs += (sp - this.gs) * ease(h, sp > this.gs ? 0.06 : 0.11); const s = this.gs, moving = this.raw > 0.5, heading = moving ? Math.atan2(this.way[0], this.way[2]) : face;
    if (was > 2.5 && !moving && !this.stopped) { this.stopped = true; this.dip.v -= 1.0 * Math.min(1, was / 5); this.stopT = this.t; } if (sp > 1.5) this.stopped = false;
    // 달리다 뒤로 돌기: 앞발을 디디는 자세로 넘어가 몸을 낮추고 버틴 다음 돌아서 박차고 나간다
    if (moving && this.hd != null && Math.abs(wrap(heading - this.hd)) > 2 && was > 2.5 && !this.full && !this.pivot) { this.pivot = { t: 0, from: this.hd, side: this.ph > 0.25 && this.ph < 0.75 ? 0.5 : 0 }; this.ph = this.pivot.side; this._cut(0.1); this.dip.v -= 1.2; } if (this.pivot && ((this.pivot.t += h) > 0.42 || !moving)) this.pivot = null; if (moving) this.hd = heading; else if (this.raw < 0.1 && s < 1) this.hd = null;
    // 조준: 쏜 직후 잠깐 동안 게임이 정한 방향(쏘는 쪽)을 기억한다
    const A = this.aim; if (A) { if (this.t - A.t < 0.075 && (A.yaw === null || Math.abs(wrap(face - heading)) > Math.abs(wrap(A.yaw - heading)))) A.yaw = face; if (this.t - A.t > 0.85) this.aim = null; }
    const act = this.act, aiming = this.aim && this.aim.yaw !== null && (!act || !this.full), da = aiming ? wrap(this.aim.yaw - heading) : 0;
    if (!moving || !aiming) this.back = 0; else if (Math.abs(da) > 2.1) this.back = 1; else if (Math.abs(da) < 1.75) this.back = 0; if (this.back !== this.wasBack) { this.wasBack = this.back; this._cut(0.07); }        // 등 뒤를 쏘면 그쪽을 보고 뒷걸음질
    // 몸이 향하는 쪽
    const hold = this.pivot && this.pivot.t < 0.05 && !aiming, goal = hold ? this.pivot.from : this.back ? heading + PI : !moving && aiming ? this.aim.yaw : heading; if (this.byaw === null || teleport) { this.byaw = goal; this.yawS.x = this.yawS.v = 0; }
    { const d = wrap(goal - this.byaw), S = this.yawS; S.x = 0; S.k = (2 * PI * (this.full ? 9 : moving ? 4.2 : 3.2)) ** 2; S.c = 2 * Math.sqrt(S.k); const v0 = S.v, cap = this.full ? 40 : 17, jerk = (this.full ? 1200 : 330) * h; S.step(d, h); S.v = clamp(clamp(S.v, v0 - jerk, v0 + jerk), -cap, cap); this.byaw = wrap(this.byaw + S.v * h); }      // 사람이 몸을 트는 빠르기를 넘지 않게
    const turn = wrap(this.byaw - yaw);
    // 걸음의 위상: 움직인 거리를 보폭으로 나눈 만큼만 나아간다
    if (moving || this.inPlace) { this.bs = was < 0.6 && !this.inPlace ? Math.max(this.bs, this.raw) : this.bs + (s - this.bs) * ease(h, 0.09); this.haltT = null; } else if (this.haltT == null) { this.haltT = this.t; this.haltW = this.w0; }      // bs: 걸음 자세를 고르는 빠르기. 멈출 때는 달리던 자세를 그대로 두고 서 있는 자세로 곧장 넘어간다(걷기 자세를 훑고 지나가면 다리가 튄다)
    const g = this._gait(this.bs); this.ph = (this.ph + (this.back ? -1 : 1) * (s / g.stride) * h + 1) % 1; this.idleT += h;
    const fight = this.t - this.fightT < 3.5 ; this.rdy += ((fight ? 1 : 0) - this.rdy) * ease(h, fight ? 0.07 : 0.28);
    if (was < 0.3 && this.raw > 1 && !this.going) { this.ph = 0.12; this._cut(0.08); this.going = true; this.dip.v -= 0.45; } if (!moving) this.going = false; if (this.haltT != null) this.w0 = this.haltW * (1 - sm(0, 0.3, this.t - this.haltT)); else { const wt = sm(0.05, this.gait[0].v * 0.95, s); this.w0 += (wt - this.w0) * ease(h, 0.06); if (Math.abs(wt - this.w0) < 0.004) this.w0 = wt; }      // 서 있다가 박차고 나가는 첫 발
    // 동작이 끝났는지
    if (act) { act.t += h * act.rate * (act.n === 'roll' ? 1.3 - 0.62 * sm(0.42, 0.62, act.t / act.c.dur) : 1);      // 구르기: 뛰어드는 앞부분은 빠르게, 발을 딛고 일어나는 뒷부분은 천천히(고르게 빨리 돌리면 발이 바닥에 내리꽂힌다)
      const D = act.c.dur, tail = act.n === 'roll' ? (moving ? 0.12 : 0.02) : act.n === 'drink' ? 0.06 : moving ? 0.1 : 0.03; if (act.t >= D - tail) { if (HOLD.has(act.n)) act.t = Math.min(act.t, D); else { this.act = null; this._cut(act.n === 'roll' ? 0.06 : 0.085); if (act.n === 'roll') { this.dip.v -= 0.5; if (moving) this.ph = 0.1; } } } }
    // 자세 → 관성 이음
    let T = this._target(s, 0);
    if (this.cut && this.last) { const T1 = this._target(s, h), L = this.last, L2 = this.last2 || L; this.half = this.cut; this.io = T.q.map((q, i) => { const x = qlog(qm(L.q[i], qi(q))), w = sub(mul(qlog(qm(L.q[i], qi(L2.q[i]))), 1 / L2.dt || 0), mul(qlog(qm(q, qi(T1.q[i]))), 1 / h)), k = Math.min(1, 14 / (len(w) + 1e-6)); return this._fade(x, mul(w, k)); }); this.ip = this._fade(sub(L.p, T.p), [0, 0, 0]); this.ioT = 0; } this.cut = 0;
    if (this.io) { this.ioT += h; const z = 1.6 / this.half * this.ioT, t = this.ioT, e = Math.exp(-z), dec = (o) => [(o[0][0] + (o[1][0] + o[2][0] * t) * t) * e, (o[0][1] + (o[1][1] + o[2][1] * t) * t) * e, (o[0][2] + (o[1][2] + o[2][2] * t) * t) * e]; T = { q: T.q.map((q, i) => qn(qm(qvec(dec(this.io[i])), q))), p: add(T.p, dec(this.ip)) }; if (z > 13) this.io = null; }
    if (this.last) this.last.dt = h; this.last2 = this.last; this.last = { q: T.q, p: T.p, dt: h };
    this._finish(T, { h, s, sp, yaw, turn, da: this.back ? wrap(this.aim.yaw - heading - PI) : moving && aiming ? da : aiming ? wrap(this.aim.yaw - this.byaw) : 0, look: wrap(goal - this.byaw), pos });
  }
  /** 어긋난 만큼(x)과 어긋나는 빠르기(v)를 꺾임 없이 0 으로 줄이는 곡선의 계수 */
  _fade(x, v, half = this.half) { const y = 1.6 / half, b = add(v, mul(x, y)); return [x, b, sub(mul(b, y), mul(x, y * y / 2))]; }
  _gait(s) { const G = this.gait; if (s <= G[0].v) return { a: G[0], b: G[0], w: 0, stride: G[0].v * G[0].dur * (0.55 + 0.45 * (s / G[0].v)) }; for (let i = 0; i < G.length - 1; i++) if (s < G[i + 1].v) { let w = (s - G[i].v) / (G[i + 1].v - G[i].v); if (!i) w = sm(0.3, 0.95, w);      // 빨라져도 한동안은 걷다가 초속 2~3 m 에서 달리기로 넘어간다
      return { a: G[i], b: G[i + 1], w, stride: G[i].v * G[i].dur * (1 - w) + G[i + 1].v * G[i + 1].dur * w }; } const e = G[G.length - 1]; return { a: e, b: e, w: 0, stride: e.v * e.dur }; }
  _target(s, ago) {                                                                         // ago 초 전의 목표 자세(이음의 빠르기를 구할 때 쓴다)
    const g = this._gait(this.bs), ph = this.ph - (s / g.stride) * ago * (this.back ? -1 : 1), C = this.C, at = (x) => this._sample(C[x.n], ph * x.dur, true); let base;
    const w0 = this.w0; if (w0 < 1) { base = C.idle ? this._sample(C.idle, this.idleT - ago, true) : at(g.a); if (C.ready && this.rdy > 0.002) base = this._blend(base, this._sample(C.ready, this.idleT - ago, true), this.rdy); } if (w0 > 0) { const m = g.w > 0 ? this._blend(at(g.a), at(g.b), g.w) : at(g.a); base = w0 < 1 ? this._blend(base, m, w0) : m; }
    const a = this.act; if (a) {
      const c = this._sample(a.c, clamp(a.t - ago * a.rate, 0, a.c.dur)), full = FULL_BODY.includes(a.n), side = a.n === 'shot' ? 'armR' : a.n === 'shot_l' ? 'armL' : null, low = full ? 1 : side || a.n === 'drink' ? 0 : 1 - sm(0.5, 1.8, s);
      if (full) return c; const run = sm(1, 3, s), sp1 = this.ix.spine_01, pel = qmix(base.q[0], c.q[0], low), keep = 0.65;
      const q = base.q.map((b, i) => { const G = this.grp[i], w = G === 'leg' || G === 'pelvis' ? low : G === 'torso' ? (a.n === 'drink' ? 0.45 : 1) : side ? (G === side ? 1 : 0.55 * (1 - run)) : a.n === 'drink' ? (G === 'armL' ? 1 : 0) : 1; let x = c.q[i]; if (i === sp1 && low < 1) x = qm(qi(pel), qmix(qm(pel, x), qm(c.q[0], x), keep)); return w ? qmix(b, x, w) : b; });
      base = { q, p: mix3(base.p, c.p, low) };
    }
    return base;
  }
  _finish(T, o) {
    const { h, s, yaw, turn, pos } = o, ix = this.ix, q = T.q, p = T.p.slice(), inAir = this.full; let hurt = 0;
    if (this.hit) { const c = this.C.hurt, H = this.hit; H.t += h * 0.95; if (H.t >= c.dur) this.hit = null; else { const a = this._sample(c, H.t), e = this._endHurt ||= this._sample(c, c.dur); hurt = 1; for (let i = 1; i < q.length; i++) if (this.grp[i] === 'torso' || this.grp[i][0] === 'a') q[i] = qm(q[i], qmix([0, 0, 0, 1], qm(qi(e.q[i]), a.q[i]), 0.999 * sm(0, 0.08, H.t))); } }
    // 쏠림: 속도가 바뀌는 쪽으로 몸이 기운다(러너 기준 좌표로)
    const k = inAir ? 0 : 0.062, ax = (this.v[0] - this.slow[0]) * k, az = (this.v[2] - this.slow[2]) * k, l = Math.hypot(ax, az), f = l > 0.3 ? 0.3 / l : 1, cy = Math.cos(yaw), sy = Math.sin(yaw);
    if (this.kick) { this.leanZ.v += this.kick * Math.cos(turn); this.leanX.v += this.kick * Math.sin(turn); this.kick = 0; }
    const lx = this.leanX.step((ax * cy - az * sy) * f, h), lz = this.leanZ.step((ax * sy + az * cy) * f, h), W0 = qy(turn), W = qm(qvec([lz, 0, -lx]), W0); this.dip.step(0, h); const dip = inAir ? 0 : clamp(this.dip.x, -0.13, 0.04);
    // 조준하는 쪽으로 윗몸 돌리기 + 고개는 가려는 쪽을 먼저 본다
    const tw = this.tw.step(clamp(o.da, -1.9, 1.9) * (inAir ? 0 : 1), h), hd = clamp(o.look * 0.55, -0.7, 0.7) * (inAir ? 0 : 1), pre = []; const P = (n, a) => { if (ix[n] !== undefined && Math.abs(a) > 1e-4) pre[ix[n]] = pre[ix[n]] ? qm(qy(a), pre[ix[n]]) : qy(a); };
    P('pelvis', tw * 0.16); P('spine_01', tw * 0.2 + hd * 0.1); P('spine_02', tw * 0.26 + hd * 0.1); P('spine_03', tw * 0.26 + hd * 0.1); P('neck_01', hd * 0.3); P('Head', tw * 0.1 + hd * 0.4);
    // 맞은 충격: 허리에서 가슴으로 갈수록 크게, 머리는 따로 늦게, 두 팔은 바깥으로 튄다
    const fl = this.fl.map((S) => S.step(0, h)), fh = this.fh.map((S) => S.step(0, h)), fp = this.fp.map((S) => S.step(0, h)); if (len(fl) + len(fh) > 0.002) { const R = (n, v) => { const i = ix[n]; if (i === undefined) return; const c = qvec(qr(W0, v)); pre[i] = pre[i] ? qm(c, pre[i]) : c; }; R('spine_01', mul(fl, 0.25)); R('spine_02', mul(fl, 0.35)); R('spine_03', mul(fl, 0.4)); R('neck_01', mul(fh, 0.4)); R('Head', mul(fh, 0.6)); const o = Math.min(0.5, len(fl) * 0.7); R('upperarm_l', [-fl[0] * 0.4, 0, o]); R('upperarm_r', [-fl[0] * 0.4, 0, -o]); }
    if (!inAir) { p[0] += fp[0]; p[2] += fp[1]; }
    if (!inAir) { const i = ix.Head, c = qvec([-lz * 0.7, 0, lx * 0.7]); pre[i] = pre[i] ? qm(c, pre[i]) : c; }   // 몸이 기울어도 눈높이는 지킨다
    const F0 = this._fk(q, p, W0, this.legs), Y = qy(yaw), Yi = qi(Y), F = { M: [], P: [] }, raw = [];
    // 온몸의 관절을 꺾임 없이 잇는다(골반은 세상 기준, 나머지는 붙은 뼈 기준). 더할 회전(pre)이 있는 뼈만 그 위 뼈의 원래 방향을 구해 푼다
    const at = (i) => raw[i] || (raw[i] = i ? (() => { const m = qm(at(this.par[i]), q[i]); return pre[i] ? qm(pre[i], m) : m; })() : (() => { const m = qm(W, qm(this.r0, q[0])); return pre[0] ? qm(pre[0], m) : m; })());
    for (let i = 0; i < q.length; i++) {
      const j = this.par[i]; if (j < 0) { const o = qr(W, add(this.p0, mul(qr(this.r0, p), this.s0))); o[1] += dip; F.M[0] = qm(Yi, this.jq[0].step(qm(Y, at(0)), h)); F.P[0] = qr(Yi, this.hip.step(qr(Y, o), h)); continue; }
      const u = pre[i] ? qm(qi(at(j)), at(i)) : q[i]; F.M[i] = qm(F.M[j], this.grp[i] === 'dyn' ? u : this.jq[i].step(u, h)); F.P[i] = add(F.P[j], mul(qr(F.M[j], this.off[i]), this.s0));
    }
    this._feet(F, F0, o); this._arms(F, h);
    // 뼈에 적기
    for (let i = 0; i < q.length; i++) { const j = this.par[i]; if (this.grp[i] === 'dyn') continue; const m = this.free[i] ? this.jq[i].x : qn(qm(qi(j < 0 ? this.r0 : F.M[j]), F.M[i])); this.B[i].quaternion.set(m[0], m[1], m[2], m[3]); }
    const lag = qr(Yi, sub(this.at, [pos.x + this.drift[0], 0, pos.z + this.drift[1]])), pp = mul(qr(qi(this.r0), sub(add(F.P[0], lag), this.p0)), 1 / this.s0); this.B[0].position.set(pp[0], pp[1], pp[2]); if (this.dyn.length) this._sway(F, o);
  }
  /** 디딘 발을 땅에 붙인다. 달릴 때는 디딘 동안만, 서 있을 때는 몸이 멀어지면 발을 떼어 옮긴다 */
  _feet(F, F0, { h, s, yaw }) {
    const cx = this.at[0], cz = this.at[2], c = Math.cos(yaw), n = Math.sin(yaw), toW = (p) => [cx + p[0] * c + p[2] * n, p[1], cz - p[0] * n + p[2] * c], toM = (w) => { const x = w[0] - cx, z = w[2] - cz; return [x * c - z * n, w[1], x * n + z * c]; };
    const stand = !this.full && (s < 0.55 || (this.raw < 0.3 && s < 3.2)), spin = !!this.full, grip = !spin || this.full.n === 'sweep' || (this.full.n === 'roll' && this.full.t > this.full.c.dur * 0.8), Y = qy(yaw), Yi = qi(Y);
    const goal = this.side.map((f, i) => {
      const A = F0.P[f.a], O = sub(F0.P[f.b], A), B = toW(F0.P[f.b]), w = [B[0], A[1], B[2]], fq = qm(F0.M[f.a], qi(f.rq ||= this._fk(this.rest, this.off[0]).M[f.a])), by = yaw + 2 * Math.atan2(fq[1], fq[3]);      // 붙잡는 점은 앞발볼, 방향은 발이 실제로 향한 쪽(뒤꿈치를 들거나 돌아도 앞발이 밀리지 않는다)
      if (spin) { f.yaw = by; f.oyaw = 0; } const wv = f.pw ? mul([w[0] - f.pw[0], 0, w[2] - f.pw[2]], 1 / h) : [0, 0, 0], fs = f.pw ? Math.hypot(w[0] - f.pw[0], w[2] - f.pw[2]) / h : 9; f.pw = w; f.fs = fs; const low = grip && A[1] < this.floor[i][0] + 0.055 && F0.P[f.b][1] < this.floor[i][1] + 0.028; let out = w, dy = 0, fy = 0; const other = this.side[1 - i];
      if (f.step) { const S = f.step; S.t += h / S.d; if (!stand && S.t < 0.9) { f.step = null; f.on = false; f.off = sub([S.cx, 0, S.cz], [w[0], 0, w[2]]); f.fd = this._fade(f.off, [0, 0, 0], 0.06); f.ft = 0; f.oyaw = wrap(S.cyaw - by); } else { const e = sm(0.14, 0.8, S.t); S.cx = S.x + (w[0] - S.x) * e; S.cz = S.z + (w[2] - S.z) * e; S.cyaw = by + wrap(S.yaw - by) * (1 - e); out = [S.cx, w[1], S.cz]; dy = sm(0, 0.3, S.t) * (1 - sm(0.7, 1, S.t)) * S.up; fy = wrap(S.cyaw - by); if (S.t >= 1) { f.step = null; f.on = true; f.x = S.cx; f.z = S.cz; f.yaw = S.cyaw; } } }
      if (!f.step) {
        if (f.fd) { f.ft += h; const t = f.ft, z = 1.6 / 0.06 * t, C = f.fd, e = Math.exp(-z); f.off = [0, 1, 2].map((k) => (C[0][k] + (C[1][k] + C[2][k] * t) * t) * e); if (z > 12) { f.fd = null; f.off = [0, 0, 0]; f.fd = null; } } f.oyaw *= Math.exp(-0.6931 / 0.045 * h); const cur = [w[0] + f.off[0], w[1], w[2] + f.off[2]];
        if (f.on) {
          const err = Math.hypot(w[0] - f.x, w[2] - f.z), ey = Math.abs(wrap(by - f.yaw));
          if (!low || (!stand && (err > 0.2 || ey > 0.9))) { f.on = false; f.off = [f.x - w[0], 0, f.z - w[2]]; const l = Math.hypot(f.off[0], f.off[2]); if (l > 0.45) f.off = mul(f.off, 0.45 / l); f.fd = this._fade(f.off, mul(wv, -Math.min(1, 9 / (len(wv) || 1))), 0.06); f.ft = 0; f.oyaw = clamp(wrap(f.yaw - by), -0.8, 0.8); out = [w[0] + f.off[0], w[1], w[2] + f.off[2]]; fy = f.oyaw; }
          else if (stand && other.on && !other.step && (err > (s > 0.6 ? 0.3 : 0.07) || ey > 0.45) && err >= (other.on ? other.err || 0 : 0) * 0.98) { const big = clamp(err / 0.4 + ey / 1.6, 0, 1); f.step = { t: 0, d: clamp(0.2 + 0.22 * err, 0.22, 0.36), x: f.x, z: f.z, yaw: f.yaw, up: 0.05 + 0.06 * big, cx: f.x, cz: f.z, cyaw: f.yaw }; out = [f.x, w[1], f.z]; fy = wrap(f.yaw - by); }
          else { out = [f.x, w[1], f.z]; fy = wrap(f.yaw - by); }
          f.err = err; f.lift = 0;
        } else { out = cur; fy = f.oyaw; dy = f.lift = (f.lift || 0) + (Math.max((grip || low) && F0.P[f.b][1] < this.floor[i][1] + 0.09 ? sm(0.6, 3.6, fs) * 0.07 : 0, Math.min(0.06, 0.35 * Math.hypot(f.off[0], f.off[2]))) - (f.lift || 0)) * ease(h, 0.03); if (low && fs < (stand ? 2.2 : 5) && (stand || Math.hypot(f.off[0], f.off[2]) < 0.1)) { f.on = true; f.x = cur[0]; f.z = cur[2]; f.yaw = by + f.oyaw; f.err = 0; } }      // 자리를 옮기는 발은 끌지 않고 든다
      }
      const ty = qy(clamp(fy, -1.2, 1.2)), rot = qm(ty, F0.M[f.a]), ol = qr(qi(F0.M[f.a]), O), toe = qm(qi(F.M[f.a]), F.M[f.b]);
      // 붙고 떨어지는 순간에도 발의 빠르기가 끊기지 않게 잇는다
      f.cp.a = f.cr.a = f.on && !f.step && !(this.raw > 1 && s < 3) ? FOOT * 1.8 : FOOT * (this.raw > 1 && s < 3 ? 0.75 : 1); const bp = f.cp.step([out[0], F0.P[f.b][1] + dy, out[2]], h), R = qm(Yi, f.cr.step(qm(Y, rot), h)), t = sub(toM(bp), qr(R, ol)), u = -this._sole(i, t, R); t[1] += (u + Math.sqrt(u * u + 1.6e-5)) / 2; return { t, R, toe };
    });
    // 디딘 발에 다리가 닿지 않으면 다리를 억지로 펴지 않고 골반을 낮춘다
    let need = 0; this.side.forEach((f, i) => { if (!f.on) return; const H = F.P[f.h], t = goal[i].t, L = (this.L[i][0] + this.L[i][1]) * 0.982, r2 = (H[0] - t[0]) ** 2 + (H[2] - t[2]) ** 2; need = Math.max(need, H[1] - t[1] - Math.sqrt(Math.max(0, L * L - r2))); });
    const sag = clamp(this.sag.step(clamp(need, 0, 0.14), h), 0, 0.14); if (sag) for (const x of F.P) x[1] -= sag;
    this.kw += ((grip ? 1 : 0) - this.kw) * ease(h, grip ? 0.05 : 0.03); const kw = this.kw;      // 구를 때는 기록된 다리 자세를 쓰되, 발이 바닥 밑으로 들어가면 그만큼 들어 올린다
    const roll = this.full && this.full.n === 'roll';      // 구르고 일어날 때 몸이 아직 빠르면 발을 끌지 않고 들고 있다가 딛는다
    this.side.forEach((f, i) => { const g = goal[i], toe = g.toe, t = mix3(F.P[f.a], g.t, kw), R = qmix(F.M[f.a], g.R, kw); { const up = roll && !f.on && this.full.t > this.full.c.dur * 0.45 ? 0.1 * sm(2.5, 6, f.fs) * (1 - sm(0.02, 0.2, F.P[f.b][1])) : 0; f.hov = (f.hov || 0) + (up - (f.hov || 0)) * ease(h, up > (f.hov || 0) ? 0.03 : 0.045); if (f.hov > 0.001) t[1] += f.hov; } if (kw < 0.99) { const u = -this._sole(i, t, R) - 0.02 * (1 - kw), up = (u + Math.sqrt(u * u + 0.0025 * (1 - kw) + 1.6e-5)) / 2; if (kw < 0.01 && up < 0.0005 && f.hov <= 0.001) return; t[1] += up; } this._ik(F, f, this.L[i], t); F.M[f.a] = R; F.M[f.b] = qm(R, toe); });
  }
  /** 팔이 몸통·허벅지를 뚫지 않게 어깨와 팔꿈치를 조금 벌린다. 기록한 사람과 러너는 몸과 옷의 두께가 달라서 그대로 옮기면 파고든다 */
  _arms(F, h) {
    const ix = this.ix, R0 = this.bind ||= this._fk(this.rest, this.off[0].slice()), on = this.full && this.full.n !== 'sweep' ? 0 : 1; this.aw = (this.aw ?? 1) + (on - (this.aw ?? 1)) * ease(h, 0.05);
    this.limb ||= ['l', 'r'].map((x, k) => { const S = ix['upperarm_' + x], kids = this.par.map((p, i) => { let j = i, e = 0; while (j >= 0 && j !== S) { if (j === ix['lowerarm_' + x]) e = 1; j = this.par[j]; } return j === S ? 1 + e : 0; }); return { S, E: ix['lowerarm_' + x], H: ix['hand_' + x], k: k ? -1 : 1, kids, c: [new Chase(ELBOW), new Chase(ELBOW)] }; });
    const TH = this.size.thigh, T = this.size.trunk.map(([n, cx, cz, rx, rz, lo, hi]) => { const b = ix[n], fr = qm(F.M[b], qi(R0.M[b])); return { fr, inv: qi(fr), o: F.P[b], r: R0.P[b], cx, cz, rx, rz, lo, hi }; }), face = T[0];
    const depth = (p, rad, side) => {                                                       // 가장 깊이 들어간 곳에서 빠져나올 방향과 거리
      let best = 0, dir = null; const add1 = (d, v) => { if (d > best) { best = d; dir = v; } };
      const oval = (x, z, ex, ez, w, fr) => { const u = x / ex, v = z / ez, q = Math.hypot(u, v); if (q >= 1 || w <= 0) return; const k = 1 - sm(0.45, 0.95, v), gx = u / ex * (1 - k) + side * (k + 0.6 * (1 - q)) / ex, gz = v / ez * (1 - k * 0.85), g = Math.hypot(gx, gz) || 1, d = Math.min(0.14, (1 - q) * Math.max(q, 0.35) / (Math.hypot(u / ex, v / ez) || 1 / ex)); add1(d * w, qr(fr, [gx / g, 0, gz / g])); };
      for (const C of T) { const q = add(qr(C.inv, sub(p, C.o)), C.r), w = sm(C.lo - 0.03, C.lo + 0.01, q[1]) * (1 - sm(C.hi - 0.01, C.hi + 0.03, q[1])); oval(q[0] - C.cx, q[2] - C.cz, C.rx + rad, C.rz + rad, w, C.fr); }
      for (const f of this.side) { const a = F.P[f.h], b = F.P[f.k], ab = sub(b, a), t = dot(sub(p, a), ab) / dot(ab, ab); if (t < 0 || t > 1) continue; const d = sub(p, add(a, mul(ab, t))), l = qr(face.inv, d), R = TH[0] + (TH[1] - TH[0]) * t + rad; oval(l[0], l[2], R, R, sm(0, 0.12, t) * (1 - sm(0.9, 1, t)), face.fr); }
      return [best, dir];
    };
    for (const A of this.limb) {
      const S = F.P[A.S], chest = T[3]; let E = F.P[A.E], H = F.P[A.H], hq = F.M[A.H], c0 = [0, 0, 0], c1 = [0, 0, 0]; const tip = A.tip ||= (() => { const m = this.par.findIndex((p, i) => p === A.H && this.B[i].name.startsWith('middle')), v = m < 0 ? [0, 1, 0] : this.off[m]; return mul(v, 1 / (len(v) || 1)); })();
      for (let it = 0; it < 6; it++) {
        let bd = 0.0005, bv = null, bp = null, bj = 0; for (const [j, t, rad] of this.size.arm) { const p = j === 0 ? mix3(S, E, t) : j === 1 ? mix3(E, H, t) : add(H, mul(qr(hq, tip), t)), [d, v] = depth(p, rad + GAP, A.k); if (d > bd) { bd = d; bv = v; bp = p; bj = j; } } if (!bv) break;
        const turn = (o, D) => { const l = sub(bp, o), w = [l[1] * D[2] - l[2] * D[1], l[2] * D[0] - l[0] * D[2], l[0] * D[1] - l[1] * D[0]]; return mul(w, 1 / (dot(l, l) || 1)); }, D = mul(bv, bd), ws = turn(S, mul(D, bj ? 0.65 : 1)), q0 = qvec(ws);
        E = add(S, qr(q0, sub(E, S))); H = add(S, qr(q0, sub(H, S))); hq = qm(q0, hq); c0 = add(c0, ws); if (bj) { bp = add(S, qr(q0, sub(bp, S))); const we = turn(E, mul(D, 0.35)), q1 = qvec(we); H = add(E, qr(q1, sub(H, E))); hq = qm(q1, hq); c1 = add(c1, we); }
      }
      const cap = (v, m) => mul(v, 1 / Math.hypot(1, len(v) / m)), w0 = mul(qr(chest.fr, A.c[0].step(qr(chest.inv, cap(c0, 0.4)), h)), this.aw), w1 = mul(qr(chest.fr, A.c[1].step(qr(chest.inv, cap(c1, 0.35)), h)), this.aw), q0 = qvec(w0), q1 = qm(qvec(w1), q0), E0 = F.P[A.E], E1 = add(S, qr(q0, sub(E0, S)));
      A.kids.forEach((g, i) => { if (g === 1) { F.P[i] = add(S, qr(q0, sub(F.P[i], S))); F.M[i] = qm(q0, F.M[i]); } else if (g) { F.P[i] = add(E1, qr(q1, sub(F.P[i], E0))); F.M[i] = qm(q1, F.M[i]); } });
    }
  }
  _sole(i, a, rot) {                                                                        // 발목이 a 에 있고 발이 rot 만큼 돌았을 때 밑창(앞코·뒤꿈치)의 가장 낮은 높이
    const f = this.side[i], S = f.sole ||= (() => { const R = this._fk(this.rest, this.off[0]), A = R.P[f.a], q = qi(R.M[f.a]); return [this.size.sole_z[0], this.size.sole_z.at(-1)].map((z) => qr(q, sub([A[0], 0, z], A))); })();
    return Math.min(...S.map((v) => a[1] + qr(rot, v)[1]));
  }
  _ik(F, f, L, t) {                                                                         // 허벅지·종아리 두 마디로 발목을 t 에 놓는다. 무릎은 지금 굽은 쪽을 지킨다
    const H = F.P[f.h], K = F.P[f.k], A = F.P[f.a], [a, b] = L; let v = sub(t, H), d = len(v); const lo = 0.24 + 0.18 * this.kw * (this.full ? 0.2 : 1); d = lo + (d - lo + Math.sqrt((d - lo) ** 2 + 0.008)) / 2; const S = (a + b) * 0.975, E = (a + b) * 0.024; if (d > S) d = S + E * (1 - Math.exp((S - d) / E));      // 다 펴지기 직전에는 천천히 펴서 무릎이 튀지 않게
     const n = mul(v, 1 / (len(v) || 1)); const D = qto(sub(A, H), v); let pole = qr(D, add(sub(K, H), mul(qr(F.M[f.h], f.kf ||= this._knee(f)), 0.12))); pole = sub(pole, mul(n, dot(pole, n))); pole = mul(pole, 1 / (len(pole) || 1));
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), K2 = add(H, add(mul(n, a * c), mul(pole, a * Math.sqrt(1 - c * c)))), A2 = add(H, mul(n, d));
    const Th = qm(D, F.M[f.h]), Tk = qm(D, F.M[f.k]); F.M[f.h] = qm(qto(qr(D, sub(K, H)), sub(K2, H)), Th); F.M[f.k] = qm(qto(qr(D, sub(A, K)), sub(A2, K2)), Tk); F.P[f.k] = K2; F.P[f.a] = A2;
  }
  _knee(f) { const R = this._fk(this.rest, this.off[0]); return qr(qi(R.M[f.h]), [0, 0, 1]); }
  /** 머리카락·재킷 자락: 끝점을 세상 좌표에서 스프링으로 따라오게 한다 */
  _sway(F, { h, yaw }) {
    const cx = this.at[0], cz = this.at[2], c = Math.cos(yaw), n = Math.sin(yaw), toW = (p) => [cx + p[0] * c + p[2] * n, p[1], cz - p[0] * n + p[2] * c];
    for (const D of this.dyn) {
      const i = D.i, j = this.par[i], Mj = F.M[j], m0 = qm(Mj, this.rest[i]), o = add(F.P[j], qr(Mj, this.off[i])), tipR = this._tip(D), o2 = toW(o), goal = toW(add(o, qr(m0, tipR))); const L = len(tipR);
      if (!D.tip || Math.hypot(...sub(D.tip, goal)) > 0.6) { D.tip = goal; D.v = [0, 0, 0]; }
      const K = D.hair ? 210 : 260, Cc = D.hair ? 13 : 17, N = Math.max(1, Math.ceil(h / 0.006)), st = h / N, g0 = D.goal || goal; for (let s = 1; s <= N; s++) { const g = mix3(g0, goal, s / N), ac = add(mul(sub(g, D.tip), K), mul(D.v, -Cc)); D.v = add(D.v, mul(ac, st)); D.tip = add(D.tip, mul(D.v, st)); const r = sub(D.tip, o2), l = len(r); D.tip = add(o2, mul(r, L / l)); } D.goal = goal;
      const wd = sub(goal, o2); let td = sub(D.tip, o2); const cosm = dot(wd, td) / (L * L), lim = D.hair ? 0.8 : 0.88; if (cosm < lim) { const pr = sub(td, mul(wd, cosm)), pl = len(pr) || 1; td = add(mul(wd, lim), mul(pr, (L * Math.sqrt(1 - lim * lim)) / pl)); D.tip = add(o2, td); }
      { const oz = qr(Mj, D.out ||= this._outward(D)), ow = [oz[0] * c + oz[2] * n, oz[1], -oz[0] * n + oz[2] * c], u = dot(sub(td, wd), ow); if (u < 0) { td = sub(td, mul(ow, u * (D.hair ? 0.7 : 0.95))); td = mul(td, L / (len(td) || 1)); D.tip = add(o2, td); } }      // 몸 안쪽으로는 거의 밀리지 않는다
      const back = (d) => [d[0] * c - d[2] * n, d[1], d[0] * n + d[2] * c], M = qm(qto(back(wd), back(td)), m0), q = qn(qm(qi(Mj), M)); this.B[i].quaternion.set(q[0], q[1], q[2], q[3]); F.M[i] = M; F.P[i] = o;
    }
  }
  _outward(D) {                                                                              // 자락이 몸에서 멀어지는 쪽(붙은 뼈 기준)
    const n = this.B[D.i].name, v = n.endsWith('_b') ? [0, 0, -1] : [n.endsWith('_l') ? 0.7 : -0.7, 0, D.hair ? 0 : 0.7], l = len(v); return qr(qi(this._fk(this.rest, this.off[0]).M[this.par[D.i]]), mul(v, 1 / l));
  }
  _tip(D) { return D.r ||= [0, D.hair ? 0.14 : 0.16, 0]; }                                  // 뼈는 자기 +Y 쪽으로 뻗는다(블렌더 약속)
}
function matq(m, s) { const a = m[0] / s, b = m[4] / s, c = m[8] / s, d = m[1] / s, e = m[5] / s, f = m[9] / s, g = m[2] / s, h = m[6] / s, i = m[10] / s, w = Math.sqrt(Math.max(0, 1 + a + e + i)) / 2, x = Math.sqrt(Math.max(0, 1 + a - e - i)) / 2, y = Math.sqrt(Math.max(0, 1 - a + e - i)) / 2, z = Math.sqrt(Math.max(0, 1 - a - e + i)) / 2; return [h < f ? -x : x, c < g ? -y : y, d < b ? -z : z, w]; }
