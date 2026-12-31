// 몹의 몸짓과 공격 그림(보기 전용) — 몹마다 덤비기 전 자세, 달리는 자취, 때린 자국이 다르다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 어떤 몹이든 같은 동작으로 웅크렸다가 노랗게 깜빡이고 같은 붉은 고리로 때려 서로 구별되지 않았다
//   (사용자 2026-12-31 "몹 NPC들도 패턴이 거의 똑같고 전반적으로 좀 다양성도 확보하고 캐릭터마다 특성이 있으니까. 그리고 조금 더 디테일을 더해").
//   그래서 생김새에 맞춘다 — 무리(네온 글자 떼)는 네모 조각을 흘리며 물고, 추격(연등)은 불꼬리를 끌고 뛰어 내리꽂히고, 원거리(전광 연꽃)는 꽃잎과 빛을 모으고,
//   돌진(폭주차)은 물러섰다가 미등 줄과 바퀴 자국을 남기고, 엘리트(투영 거인)는 크게 젖혔다가 바닥을 가른다.
// 지키는 것: 맞는 자리와 때는 바닥 예고가 말한다(RSH-10). 몸짓은 자리에서 2 m 넘게 벗어나지 않고, 맞기 전에 바닥에 예고처럼 보이는 그림을 깔지 않는다. 적의 색은 설정(rim.js SIDE)을 따르고 노랑은 쓰지 않는다.
// 바뀌는 정보: 없음. 몸(o)에 지금 자세만 적어 둔다
import * as THREE from 'three';
import { SIDE } from './rim.js';
import { TAU, rnd } from './runfx.js';

const ease = (k) => k * k * (3 - 2 * k), C = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const FIRE = 0xff6a1f, PINK = 0xff4a8f, HOTW = 0xffd9cf;      // 연등의 불, 연꽃의 분홍, 달아오른 흰빛

// 자세 하나 = f 앞으로 m, l 옆으로 m, u 위로 m, p 앞으로 숙임, r 옆으로 기울임, y 돌아봄, s 키 비율. sp·sr·sy 는 빙글 도는 각(부드럽게 잇지 않고 그대로 쓴다)
// k = 그 동작이 얼마나 갔나(0~1), t = 시작한 뒤 초, n = 떼에서 몇 번째(떼가 똑같이 움직이지 않게)
const POSE = {
  '물기': (k) => (k < 0.72 ? { f: -0.4 * ease(k / 0.72), p: -0.4 * k, s: 1 - 0.28 * k } : { f: 0.75, p: 0.6, s: 1.1 }),
  '떼로 달리기': (k, t, n, go) => (go ? { u: Math.abs(Math.sin(t * 13 + n * 1.3)) * 0.75, p: 0.4 } : { u: Math.abs(Math.sin(t * 15 + n)) * 0.22, p: -0.22, f: -0.3 * k }),
  '조여들기': (k, t, n, go) => (go ? { sy: t * 17, p: 0.35, u: 0.25 } : { sy: ease(k) * TAU * 2, u: 0.55 * k, s: 1 - 0.15 * k }),
  '덮치기': (k, t, n, go) => (go ? { u: Math.sin(Math.PI * Math.min(1, k)) * 3.2, sp: ease(Math.min(1, k)) * TAU, s: 1.12 } : { f: -0.45 * k, p: -0.2 * k, s: 1 - 0.4 * ease(k) }),
  '되돌아 덮치기': (k, t, n, go, step) => (go ? { u: 0.35, sr: t * 19 * (step ? -1 : 1), p: 0.3 } : { r: (step ? -0.55 : 0.55) * ease(k), y: (step ? 0.5 : -0.5) * ease(k), s: 1 - 0.2 * k, f: -0.25 * k }),
  '할퀴기': (k) => (k < 0.84 ? { p: -0.75 * ease(k / 0.84), u: 0.3 * k, y: -0.4 * k } : { p: 0.65, f: 0.8, y: 0.5 }),
  '쏘기': (k, t) => ({ s: 1 + 0.1 * k, p: -0.12 * k, l: Math.sin(t * 46) * 0.03 * k }),
  '세 갈래': (k) => ({ sy: k * k * k * TAU * 2, u: 0.6 * ease(k), s: 1 + 0.08 * k }),
  '따라 떨구기': (k, t) => ({ u: 1.5 * Math.sin(Math.PI * Math.min(1, k * 1.05)), sy: ease(k) * TAU, l: Math.sin(t * 4) * 0.25 }),
  '달려들기': (k, t, n, go) => (go ? { p: 0.1, u: Math.abs(Math.sin(t * 22)) * 0.07 } : { f: -0.85 * ease(k), p: -0.16 * k, l: Math.sin(t * 58) * 0.07 * k, s: 1 - 0.1 * k }),
  '튕겨 달리기': (k, t, n, go, step, side) => (go ? { y: 0.5 * side, r: -0.28 * side } : { f: -0.6 * ease(k), y: Math.sin(t * 10) * 0.35 * k, r: Math.sin(t * 10 + 1) * 0.14 * k }),
  '발 구르기': (k) => (k < 0.8 ? { u: 1.3 * ease(k / 0.8), p: -0.55 * ease(k / 0.8) } : { u: 0, p: 0.12, s: 0.8 }),
  '내려치기': (k) => (k < 0.86 ? { p: -0.42 * ease(k / 0.86), s: 1 + 0.12 * k, f: -0.35 * k } : { p: 0.55, f: 0.6, s: 0.92 }),
  '안팎 치기': (k, t, n, go, step) => (step ? { u: 0.5 * Math.sin(Math.PI * k), s: k < 0.8 ? 1.15 : 0.82 } : { sy: ease(k) * TAU, s: 1 - 0.22 * ease(k) }),
  '십자 치기': (k, t, n, go, step) => { const q = step ? -1 : 1; return k < 0.84 ? { y: -0.95 * q * ease(k / 0.84), r: 0.16 * q * k, p: -0.2 * k } : { y: 0.7 * q, r: -0.2 * q, p: 0.35 }; },
};
// 보스: 몸이 커서 작게 움직인다
const BOSS = {
  '휩쓸기': (k) => ({ sy: ease(k) * TAU, s: 1 - 0.1 * Math.sin(Math.PI * k) }), '번개 바닥': (k, t) => ({ p: -0.28, l: Math.sin(t * 40) * 0.05 }), '쇳물 비': (k, t) => ({ p: -0.3 * Math.sin(Math.PI * k), s: 1 + 0.08 * Math.sin(t * 9) }),
  '전기탄': (k, t) => ({ s: 1 - 0.14 * k, l: Math.sin(t * 50) * 0.06 * k }), '불줄기': (k, t) => ({ y: Math.sin(t * 5) * 0.3, p: 0.12 }), '돌진': (k, t, n, go) => (go ? { p: 0.24 } : { p: -0.2 * k, f: -0.9 * ease(k) }), '내려찍기': (k) => ({ s: k < 0.3 ? 1 - 0.8 * k : 1 }) };
const KEYS = ['f', 'l', 'u', 'p', 'r', 'y', 's'], wrap = (a) => a - TAU * Math.round(a / TAU);

export class FoeFx {
  constructor(vfx) { this.v = vfx; this.t = 0; this.drops = new Set(); }
  // 새 몸을 꺼냈을 때 자세를 비운다
  static clear(o) { o.ps = { f: 0, l: 0, u: 0, p: 0, r: 0, y: 0, s: 1, sp: 0, sr: 0, sy: 0 }; o.pKey = null; o.pt = 0; o.pT = 1; o.off = [0, 0, 0]; o.last = null; o.kb = 0; }
  // 이번 장면의 자세를 구해 몸에 얹는다. react() 다음에 부른다. 돌려주는 값 없음(o.off 에 옮긴 만큼, o.off[2] = 더 돌린 각)
  pose(o, m, dt, ctx) {
    const S = o.ps, go = m.mode === 'dash', act = m.boss ? BOSS[m.act] : POSE[m.act], busy = !m.weak && (go || m.mode === 'windup' || m.mode === 'aim' || (m.boss && m.act && m.mode !== 'tired'));
    const key = busy ? `${m.mode}${m.act}${m.did}/${m.mode === 'aim' ? 0 : m.boss ? m.n : m.step}` : m.mode === 'tired' ? 'tired' : null;
    if (key !== o.pKey) { o.pKey = key; o.pt = 0; o.pT = Math.max(0.05, m.boss ? (m.wait || 1) * ctx.dt : go ? (m.act === '덮치기' ? ctx.C['rsh.hunter']['나는 초'] : m.timer / ctx.C['cbt.dash_speed']) : (m.timer || 1) * ctx.dt); }
    o.pt += dt; o.kb = Math.max(0, (o.kb || 0) - dt * 7);
    let q = null; if (busy && act) q = act(Math.min(1, o.pt / o.pT), o.pt, (m.nth || 0) % 7, go, m.boss ? 0 : m.step, m.did % 2 ? 1 : -1);
    else if (key === 'tired') { const d = Math.exp(-o.pt * 2.2); q = { r: Math.sin(o.pt * 9) * 0.2 * d, p: 0.2, s: o.pt < 0.12 ? 0.68 : 0.95 }; }        // 헛친 뒤: 휘청인다
    const a = Math.min(1, dt * 24); for (const k of ['p', 'r', 'y']) { const w = 's' + k, v = q?.[w] || 0; if (!v && S[w]) S[k] += wrap(S[w]); S[w] = v; }                 // 돌다 멈추면 남은 각은 풀리듯 돌아온다
    for (const k of KEYS) S[k] += ((q?.[k] ?? (k === 's' ? 1 : 0)) - S[k]) * a;
    const f = S.f - o.kb * 0.55, p = S.p + S.sp - o.kb * 0.4, r = S.r + S.sr, y = S.y + S.sy, R = o.root, h = (o.grow.height() || 1.4) * 0.5, big = m.elite || m.boss ? 1.5 : 1;
    if (Math.abs(f) + Math.abs(S.l) + Math.abs(S.u) + Math.abs(p) + Math.abs(r) + Math.abs(y) + Math.abs(S.s - 1) < 0.004) { o.off[0] = o.off[1] = o.off[2] = 0; return; }
    // 몸 가운데를 축으로 돈다: 발을 축으로 돌면 공중제비가 바닥을 뚫는다
    C.set(0, h, 0).applyEuler(E.set(p, 0, r)); const ang = R.rotation.y + y, c = Math.cos(ang), s = Math.sin(ang), full = Math.abs(S.sp) + Math.abs(S.sr) > 0 ? 1 : 0.35;
    const ox = (S.l - C.x * full) * c + (f * big - C.z * full) * s, oz = -(S.l - C.x * full) * s + (f * big - C.z * full) * c;
    R.position.x += ox; R.position.z += oz; R.position.y += Math.max(0, S.u * big + (h - C.y) * full); R.rotation.y += y; R.rotation.x += p; R.rotation.z += r; R.scale.y *= S.s; const w = 1 + (1 - S.s) * 0.5; R.scale.x *= w; R.scale.z *= w;
    o.off[0] = ox; o.off[1] = oz; o.off[2] = y;
  }
  // 한 장면의 시작: 자취는 0.05초에 한 번만 놓는다(장면 수가 많은 컴퓨터에서 알갱이가 넘치지 않게). left = 이번에 놓아도 되는 수 — 몹이 몰려도 화면이 덮이지 않게 한다
  begin(dt) { this.t += dt; this.on = this.t >= 0.05; if (this.on) this.t %= 0.05; this.left = 150; }
  dots(n, base, fn) { n = Math.min(n, this.left); if (n > 0) { this.left -= n; this.v.grains.many(n, base, fn); } }
  // 몸 곁의 자취와 힘 모으기. x·y = 지금 보이는 자리
  trail(o, m, x, y) {
    if (!this.on || m.weak) { if (m.weak) o.last = null; return; } const hot = SIDE.hot, go = m.mode === 'dash', T = m.boss ? '보스' : m.elite ? '엘리트' : m.type, L = o.last, h = (o.ps?.u || 0) + (o.root.position.y > 1.2 && m.boss ? o.root.position.y : 0), k = Math.min(1, o.pt / o.pT);
    if (go && L) {
      const dx = x - L[0], dy = y - L[1], d = Math.hypot(dx, dy); if (d > 0.05 && d < 4) { const ux = dx / d, uy = dy / d, h0 = L[2] || 0, on = (n, base, side, z) => this.dots(n, base, (q, i, u) => { const b = side(i); q.x = L[0] + dx * u - uy * b; q.y = L[1] + dy * u + ux * b; q.h = h0 + (h - h0) * u + z(i); });
        if (T === '돌진') on(10, { c: hot, life: 0.4 }, (i) => (i % 2 ? 0.42 : -0.42), () => 0.55);                                                          // 미등 두 줄이 점선으로 끌린다
        else if (T === '추격') on(12, { c: FIRE, life: 0.38, g: -2, wob: 0.05 }, () => rnd(-0.2, 0.2), () => rnd(0.4, 1));                                     // 불꼬리
        else if (T === '무리') on(4, { c: PINK, life: 0.35, g: 4 }, () => rnd(-0.3, 0.3), () => rnd(0.2, 0.9));                                                // 떨어지는 글자 가루
        else if (T === '보스') on(40, { c: FIRE, life: 0.6, g: -1.5, wob: 0.1 }, () => rnd(-1, 1) * m.r * 0.8, () => rnd(0.1, 1.5));
      }
      if (o.nx && !m.next) this.v.fx.spark(L[0], L[1], 0.8, 40, 7, FIRE, { up: 4 });                                                                            // 벽에 부딪쳐 튕기는 순간
    } else if (m.mode === 'windup' || m.mode === 'aim') {
      const inw = (n, r, z, c) => this.dots(n, { c, life: 0.25 }, (q) => { const b = rnd(TAU); q.x = x + Math.cos(b) * r; q.y = y + Math.sin(b) * r; q.h = z + rnd(-0.5, 0.5); q.vx = -Math.cos(b) * r / 0.25; q.vy = -Math.sin(b) * r / 0.25; });
      if (T === '원거리') inw(2 + k * 5, 1.1, h + 1.1, PINK);                                                                                                  // 꽃심에 빛을 모은다
      else if (T === '돌진') this.dots(4, { c: 0xc09890, life: 0.4, drag: 2 }, (q) => { q.x = x - m.dx * 0.9; q.y = y - m.dy * 0.9; q.h = 0.3; q.vx = -m.dx * rnd(3, 6) + rnd(-1, 1); q.vy = -m.dy * rnd(3, 6) + rnd(-1, 1); q.vh = rnd(1.5); });   // 헛바퀴 먼지
      else if (T === '추격') this.dots(3, { c: FIRE, life: 0.45, wob: 0.05 }, (q) => { q.x = x + rnd(-0.35, 0.35); q.y = y + rnd(-0.35, 0.35); q.h = 0.4 + rnd(0.6); q.vh = rnd(1.5, 3); });
      else if (T === '엘리트') this.dots(8, { cx: x, cy: y, ch: 0, c: hot, life: 0.4, spin: 3 }, (q) => { const b = rnd(TAU); q.x = x + Math.cos(b) * 1.8; q.y = y + Math.sin(b) * 1.8; q.h = 0.1; q.vx = -Math.cos(b) * 2.5; q.vy = -Math.sin(b) * 2.5; q.vh = 4 + k * 3; });   // 바닥에서 끌어올린다
      else if (Math.random() < 0.4) this.dots(2, { c: hot, life: 0.3 }, (q) => { q.x = x + rnd(-0.5, 0.5); q.y = y + rnd(-0.5, 0.5); q.h = 0.2; q.vh = rnd(2, 4); });
    } else if (Math.random() < 0.035) {   // 성질마다 새어 나오는 것: 쇠 몸은 쇳불티, 드러난 회로는 잔번개, 냉각 약함은 김
      if (m.trait === '쇠 몸') this.v.fx.spark(x, y, 1, 4, 3, 0xffb890, { up: 2, life: 0.3 }); else if (m.trait === '드러난 회로') this.v.fx.zap([x - 0.4, y, 0.5], [x + 0.4, y + rnd(-0.4, 0.4), 1.3], PINK, { jag: 0.15 }); else if (m.trait === '냉각 약함') this.dots(5, { c: 0x8a8f9c, life: 0.8, wob: 0.06 }, (q) => { q.x = x; q.y = y; q.h = 1.2; q.vx = rnd(-0.4, 0.4); q.vh = rnd(1, 2); });
    }
    o.nx = !!m.next; o.last = [x, y, h];
  }
  // 떨어지는 것: 예고 원이 다 차기 직전에 하늘에서 내려온다. 원거리의 꽃봉오리, 용광로의 쇳물
  falls(tele, mobs, ctx) {
    for (const e of tele) { if (e.kind !== 'circle' || e.t > 7 || this.drops.has(e.id)) continue; const act = e.act || mobs.find((m) => m.id === e.src)?.act; if (act !== '따라 떨구기' && act !== '쇳물 비') continue; this.drops.add(e.id); if (this.drops.size > 200) this.drops = new Set([...this.drops].slice(-60));
      const T = Math.max(1, e.t) * ctx.dt, z = 7, iron = act === '쇳물 비', n = 60; this.v.grains.many(n, { cx: e.x, cy: e.y, ch: 0, c: iron ? FIRE : PINK, life: T + 0.1, spin: iron ? 0 : 6 }, (q, i, u) => { const a = i * 2.4, w = iron ? 0.16 * (1 - u) : Math.sin(u * Math.PI) * 0.26; q.x = e.x + Math.cos(a) * w; q.y = e.y + Math.sin(a) * w; q.h = z + u * 0.6; q.vh = -z / T; q.wait = iron ? u * 0.08 : 0; }); }
  }
  // 쏘는 순간(원거리): 몸이 뒤로 밀리고 꽃가루가 튄다
  fire(f, o) { if (o) o.kb = 1; const wide = f.act === '세 갈래'; this.v.fx.spark(f.x + f.dx * 0.5, f.y + f.dy * 0.5, 1.1, wide ? 40 : 14, 7, PINK, { dir: Math.atan2(f.dy, f.dx), wide: wide ? 0.7 : 0.25, up: 1.5, life: 0.26 }); }
  // 날아가는 탄 뒤의 자취
  // 날아오는 탄: 탄 하나가 알갱이 수십 개로 된 작은 덩이다. 0.05초마다 다음 자리까지 함께 나는 알갱이를 새로 놓는다. 가운데는 밝게 뭉쳐 어디를 피해야 하는지 보이고, 큰 빛 공은 쓰지 않는다
  shots(L, t) {
    if (!this.on || !L.length) return; const G = this.v.grains, m = Math.max(6, Math.min(44, Math.floor(1300 / L.length)));
    for (let k = 0; k < Math.min(L.length, 300); k++) { const b = L[k], v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, r = b.r, put = (q, a, c, h) => { q.x = b.x + ux * a - uy * c; q.y = b.y + uy * a + ux * c; q.h = 1 + h; q.vx = b.vx; q.vy = b.vy; };
      G.many(m, { c: SIDE.hot, life: 0.15, rep: 3, jit: 0.03, ch: 1, k: 1.25 }, (q, i, u) => { const a = i * 2.4; if (i % 3 === 0) { q.c = 0xffe4dc; q.k = 1.7; }
        if (b.act === '쏘기') { const w = r * 0.5 * (1 - u); put(q, (u - 0.6) * r * 3.4, Math.cos(a) * w, Math.sin(a) * w); }                                               // 창끝: 앞이 뾰족하다
        else if (b.act === '세 갈래') { const e = t * 14 + b.vx + (i % 3) * 2.094, d = u * r * 1.5; put(q, Math.cos(e + u) * d, Math.sin(e + u) * d, 0); }                   // 세 날이 도는 표창
        else { const z = 1 - 2 * (i + 0.5) / m, w = Math.sqrt(1 - z * z), d = i % 3 ? r : r * 0.4; put(q, Math.cos(a + t * 6) * w * d, Math.sin(a + t * 6) * w * d, z * d); } });   // 속이 뭉친 공
      G.many(2, { c: b.act ? PINK : SIDE.hot, life: 0.3, wob: 0.03, rep: 2 }, (q) => { q.x = b.x - b.vx * rnd(0.05); q.y = b.y - b.vy * rnd(0.05); q.h = 1; q.vx = b.vx * 0.1; q.vy = b.vy * 0.1; }); }
  }
  // 예고가 끝난 순간. 돌려주는 값: 그렸나(모르는 공격이면 vfx.js 의 slam 이 맡는다)
  // 지키는 것: 크기 순서는 졸개 < 엘리트 < 보스이고, 문 등급(q 0~1)이 높을수록 알갱이가 많다. 알갱이 하나의 크기는 모두 같다(사용자 2026-12-31 "하나의 입자 크기를 줄이고 그거를 반복하는 패턴으로")
  boom(f) {
    const v = this.v, B = v.fx, G = v.grains, e = this.q ?? 0.5, hot = SIDE.hot, x = f.x, y = f.y, r = f.r || 2, n = (a, b) => Math.round(a + (b - a) * e), a = Math.atan2(f.dy || 0, f.dx || 0);
    if (f.kind === 'line' && !f.hit) { B.spark(x, y, 0.2, f.who === '보스' ? 60 : n(8, 22), 5, f.who === '돌진' ? 0xc09890 : FIRE, { dir: a + Math.PI, wide: 0.7, up: 2 }); return true; }   // 달려 나가는 순간의 발밑
    if (f.who === '무리') {   // 점으로 그린 이빨 두 줄이 맞물린다
      const dx = x - f.sx, dy = y - f.sy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, m = n(9, 15); G.many(m * 2, { c: hot, life: 0.22 }, (q, i) => { const s = i % 2 ? 1 : -1, u = Math.floor(i / 2) / (m - 1) * 2 - 1, tooth = Math.abs(((u * 1.5 + 9) % 1) - 0.5) * 0.45; q.x = x - uy * u * 0.5; q.y = y + ux * u * 0.5; q.h = 0.8 + s * (0.75 - tooth); q.vh = -s * 2.4; if (!(i % 6)) q.c = HOTW; }); return true; }
    switch (f.act) {
      case '덮치기': B.wave(x, y, 0.3, r * 1.05, n(60, 190), FIRE, { rows: 3, hop: 3.2 }); B.cracks(x, y, r * 0.9, n(4, 7), hot, { gap: 0.12 }); return true;                                 // 내리꽂힌 자리에서 불씨가 왕관처럼 튄다
      case '할퀴기': for (let i = -1; i <= 1; i++) B.slash(x, y, 0.85 + i * 0.36, r * 0.92, a + 0.55, { rows: n(2, 4), per: n(18, 34), arc: 1.3, spin: -8, life: 0.22, wait: (i + 1) * 0.03, c: hot, tilt: 0.12 }); return true;   // 발톱 세 줄
      case '따라 떨구기': G.many(n(80, 240), { cx: x, cy: y, ch: 0, c: PINK, life: 0.5, drag: 3, spin: 1 }, (q, i, u) => { const b = u * TAU, w = 0.45 + 0.55 * Math.abs(Math.cos(b * 3)), V = r * 3.4 * w * (i % 2 ? 1 : 0.6); q.x = x; q.y = y; q.h = 0.12; q.vx = Math.cos(b) * V; q.vy = Math.sin(b) * V; q.vh = i % 2 ? 0.6 : 2.6; if (!(i % 2)) q.c = hot; }); return true;   // 여섯 꽃잎으로 벌어진다
      case '발 구르기': B.wave(x, y, f.r0 || 1, r, n(110, 340), hot, { rows: 4, hop: 2.4, life: 0.4 }); return true;                                                                          // 둘레로 먼지 벽이 밀려 나간다
      case '내려치기': B.cracks(x, y, r, n(7, 11), hot, { gap: 0.1, up: 2.6 }); B.wave(x, y, 0.3, r * 0.8, n(130, 320), FIRE, { rows: 4, hop: 4.5, life: 0.5 }); return true;
      case '안팎 치기': if (f.r0) this.pillars(x, y, (f.r0 + r) / 2, n(10, 16), 2.2, hot, n(12, 24)); else for (let i = 0; i < 3; i++) B.slash(x, y, 0.4 + i * 0.45, r * 0.92, i * 2.1, { rows: n(3, 5), per: n(26, 46), arc: 1.7, spin: 12, life: 0.36, c: hot }); return true;   // 안은 회오리, 밖은 솟는 기둥
      case '십자 치기': this.lane(f, hot, n(90, 210), 2.6); return true;
      // ── 보스 ──
      case '내려찍기': B.cracks(x, y, r * 1.15, 13, hot, { gap: 0.09, up: 3 }); for (let i = 0; i < 3; i++) B.wave(x, y, 0.4, r * (0.5 + i * 0.28), 240, i ? hot : FIRE, { rows: 4, hop: 6 - i * 1.5, wait: i * 0.06, life: 0.6 }); return true;
      case '휩쓸기': if (f.r0) this.pillars(x, y, (f.r0 + r) / 2, 22, 2.8, FIRE, 28); else for (let i = 0; i < 4; i++) B.slash(x, y, 0.4 + i * 0.4, r * 0.97, i * 1.57, { rows: 6, per: 64, arc: 1.5, spin: 11, life: 0.45, c: i % 2 ? FIRE : hot }); return true;
      case '번개 바닥': B.zap([x + rnd(-1, 1), y, 8], [x, y, 0.1], hot, { n: 3, gap: 0.09, jag: 0.45, life: 0.2 }); B.wave(x, y, 0.2, r, 130, HOTW, { rows: 3, hop: 2.4 }); return true;
      case '쇳물 비': G.many(150, { c: FIRE, g: 16, life: 0.6 }, (q) => { const b = rnd(TAU), w = rnd(0.6, 1) * r * 1.6; q.x = x; q.y = y; q.h = 0.2; q.vx = Math.cos(b) * w; q.vy = Math.sin(b) * w; q.vh = rnd(3, 6.5); if (Math.random() < 0.2) q.c = HOTW; }); return true;   // 쇳물이 튄다
      case '불줄기': this.lane(f, FIRE, 260, 3.2, true); return true;
      case '전기탄': for (let i = 0; i < 6; i++) { const b = i * TAU / 6 + rnd(0.5); B.zap([x, y, 1.6], [x + Math.cos(b) * r, y + Math.sin(b) * r, 0.2], PINK, { jag: 0.25, life: 0.18 }); } return true;
    }
    return false;
  }
  // 둘레에 솟는 기둥: 기둥 하나가 줄지어 오르는 알갱이다
  pillars(x, y, r, n, up, c, m) { this.v.grains.many(n * m, { c, life: 0.5, g: 3 }, (q, i) => { const j = i % m, b = Math.floor(i / m) * TAU / n, z = (j % 3) * TAU / 3; q.x = x + Math.cos(b) * r + Math.cos(z) * 0.12; q.y = y + Math.sin(b) * r + Math.sin(z) * 0.12; q.h = 0.05 + Math.floor(j / 3) * 0.12; q.vh = up; q.wait = j * 0.006; }); }
  // 줄 모양 공격: 줄의 두 가와 가운데에서 알갱이 막이 차례로 솟는다. flame = 흔들리며 타오른다
  lane(f, c, n, up, flame) { this.v.grains.many(n, { c, life: flame ? 0.5 : 0.42, g: flame ? -2 : 6, wob: flame ? 0.12 : 0 }, (q, i, u) => { const l = u * f.l, b = flame ? rnd(-0.45, 0.45) * f.w : (i % 3 - 1) * f.w * 0.42; q.x = f.x + f.dx * l - f.dy * b; q.y = f.y + f.dy * l + f.dx * b; q.h = 0.06; q.vh = up * rnd(0.5, 1); q.wait = flame ? u * 0.12 : Math.abs(u - 0.5) * 0.16; if (i % 7 === 0) q.c = HOTW; }); }
}
