// 몹의 몸짓과 공격 그림(보기 전용) — 몹마다 덤비기 전 자세, 달리는 자취, 때린 자국이 다르다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 어떤 몹이든 같은 동작으로 웅크렸다가 노랗게 깜빡이고 같은 붉은 고리로 때려 서로 구별되지 않았다
//   (사용자 2026-12-31 "몹 NPC들도 패턴이 거의 똑같고 전반적으로 좀 다양성도 확보하고 캐릭터마다 특성이 있으니까. 그리고 조금 더 디테일을 더해").
//   그래서 생김새에 맞춘다 — 무리(네온 글자 떼)는 네모 조각을 흘리며 물고, 추격(연등)은 불꼬리를 끌고 뛰어 내리꽂히고, 원거리(전광 연꽃)는 꽃잎과 빛을 모으고,
//   돌진(폭주차)은 물러섰다가 미등 줄과 바퀴 자국을 남기고, 엘리트(투영 거인)는 크게 젖혔다가 바닥을 가른다.
// 지키는 것: 맞는 자리와 때는 바닥 예고가 말한다(RSH-10). 몸짓은 자리에서 2 m 넘게 벗어나지 않고, 맞기 전에 바닥에 예고처럼 보이는 그림을 깔지 않는다. 적의 색은 설정(rim.js SIDE)을 따르고 노랑은 쓰지 않는다.
// 바뀌는 정보: 없음. 몸(o)에 지금 자세만 적어 둔다
import * as THREE from 'three';
import { SIDE } from './rim.js';
import { GOO, CRACK, TREAD, CIRCUIT, FLY, LINE, FLARE } from './vfx.js';

const TAU = Math.PI * 2, rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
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
  // 한 장면의 시작: 자취는 0.05초에 한 번만 놓는다(장면 수가 많은 컴퓨터에서 불티가 넘치지 않게)
  begin(dt) { this.t += dt; this.on = this.t >= 0.05; if (this.on) this.t %= 0.05; this.left = 70; }
  bit(...a) { if (this.left-- > 0) this.v.bit(...a); }
  // 몸 곁의 자취와 힘 모으기. x·y = 지금 보이는 자리
  trail(o, m, x, y) {
    if (!this.on || m.weak) { if (m.weak) o.last = null; return; } const v = this.v, hot = SIDE.hot, go = m.mode === 'dash', T = m.boss ? '보스' : m.elite ? '엘리트' : m.type, L = o.last, h = (o.ps?.u || 0) + (o.root.position.y > 1.2 && m.boss ? o.root.position.y : 0), k = Math.min(1, o.pt / o.pT);
    if (go && L) {
      const dx = x - L[0], dy = y - L[1], d = Math.hypot(dx, dy); if (d > 0.05 && d < 4) { const ux = dx / d, uy = dy / d;
        if (T === '돌진') {   // 미등 두 줄이 길게 끌리고 바퀴 자국이 남는다. 튕겨 달리기는 옆으로 미끄러지며 고무 탄내처럼 불티를 뿌린다
          for (const s of [-1, 1]) if (this.left-- > 0) v.beam([L[0] - uy * 0.42 * s, L[1] + ux * 0.42 * s, 0.55], [x - uy * 0.42 * s, y + ux * 0.42 * s, 0.55], 0.08, 0.42, hot, { k: 1.5 }); v.mark(TREAD, (x + L[0]) / 2, (y + L[1]) / 2, 0.62, d * 0.62, 1.1, FIRE, { rot: Math.atan2(ux, -uy) + Math.PI, k: 0.9 });
          if (m.act === '튕겨 달리기') for (const s of [-1, 1]) this.bit(FLY, [x - uy * 0.5 * s, y + ux * 0.5 * s, 0.1], [-uy * s * 5 - ux * 4, ux * s * 5 - uy * 4, rnd(1, 3)], 0.35, 0.05, FIRE, { long: 1.5 });
        } else if (T === '추격') { if (this.left-- > 0) v.beam([L[0], L[1], (L[2] || 0) + 0.7], [x, y, h + 0.7], 0.2, 0.34, FIRE, { k: 1.1 }); for (let i = 0; i < 3; i++) this.bit(FLY, [x + rnd(-0.3, 0.3), y + rnd(-0.3, 0.3), h + rnd(0.3, 1)], [-ux * 2, -uy * 2, rnd(0.5, 2)], rnd(0.35, 0.7), rnd(0.05, 0.1), i ? FIRE : hot, { long: 0.5, g: -2 }); }   // 불꼬리와 떠오르는 불씨
        else if (T === '무리') { for (let i = 0; i < 2; i++) this.bit(FLY, [x + rnd(-0.4, 0.4), y + rnd(-0.4, 0.4), rnd(0.2, 1)], [-ux * 3, -uy * 3, rnd(0, 2)], rnd(0.25, 0.5), rnd(0.07, 0.12), i ? hot : PINK, { long: 0, g: 5 }); }   // 떨어지는 글자 조각
        else if (T === '보스') { v.mark(TREAD, (x + L[0]) / 2, (y + L[1]) / 2, m.r * 0.8, d * 0.62, 1.3, hot, { rot: Math.atan2(ux, -uy) + Math.PI, k: 1.2 }); v.spray(x, y, 0.3, 5, 6, FIRE, { dir: Math.atan2(-uy, -ux), wide: 0.9, up: 4, life: 0.5, size: 0.08, r: m.r * 0.6 }); }
      }
      if (o.nx && !m.next) { v.spray(L[0], L[1], 0.8, 16, 9, FIRE, { up: 5, life: 0.5, size: 0.06 }); v.sk.rocks(L[0], L[1], 6, { c: 0x7d7480 }); }                                                                                       // 벽에 부딪쳐 튕기는 순간
    } else if (m.mode === 'windup' || m.mode === 'aim') {
      const a = rnd(TAU), q = 1.2 + rnd(1);
      if (T === '원거리') { const n = m.act === '따라 떨구기' ? 1 : 1 + Math.round(k * 2); for (let i = 0; i < n; i++) { const b = a + i * 2.1, z = h + 1.1; this.bit(LINE, [x + Math.cos(b) * q, y + Math.sin(b) * q, z + rnd(-0.6, 0.8)], [-Math.cos(b) * q / 0.25, -Math.sin(b) * q / 0.25, 0], 0.25, 0.04, i % 2 ? PINK : hot, { long: 1.5 }); } if (m.act !== '따라 떨구기') this.bit(FLARE, [x + m.dx * 0.5, y + m.dy * 0.5, h + 1.1], [0, 0, 0], 0.09, 0.3 + k * 0.9, PINK, { k: 0.8 }); }   // 빛을 빨아들여 꽃심에 모은다
      else if (T === '돌진') { for (let i = 0; i < 2; i++) this.bit(FLY, [x - m.dx * 0.9, y - m.dy * 0.9, 0.35], [-m.dx * rnd(3, 6) + rnd(-1, 1), -m.dy * rnd(3, 6) + rnd(-1, 1), rnd(0.3, 1.8)], rnd(0.25, 0.5), 0.05 + 0.05 * k, i ? FIRE : 0xa08a90, { long: i ? 1.3 : 0.4, g: i ? 6 : -1 }); }                                                                     // 헛바퀴와 배기 불꽃
      else if (T === '추격') this.bit(FLY, [x + rnd(-0.35, 0.35), y + rnd(-0.35, 0.35), 0.4 + rnd(0.6)], [0, 0, rnd(1.5, 3)], rnd(0.3, 0.6), 0.04 + 0.05 * k, FIRE, { long: 0.6, g: -2 });
      else if (T === '엘리트') { for (let i = 0; i < 2; i++) this.bit(LINE, [x + Math.cos(a + i * 3) * 2.4, y + Math.sin(a + i * 3) * 2.4, 0.2], [-Math.cos(a + i * 3) * 6, -Math.sin(a + i * 3) * 6, 5 + k * 3], 0.38, 0.05, i ? hot : HOTW, { long: 1.4 }); }                                                                  // 바닥의 빛을 끌어올린다
      else if (Math.random() < 0.4) this.bit(FLY, [x + rnd(-0.5, 0.5), y + rnd(-0.5, 0.5), 0.2], [0, 0, rnd(2, 4)], 0.3, 0.08, hot, { long: 0, g: 3 });
    } else if (Math.random() < 0.035) {   // 성질마다 새어 나오는 것: 쇠 몸은 쇳불티, 드러난 회로는 잔번개, 냉각 약함은 김
      if (m.trait === '쇠 몸') v.spray(x, y, 1, 3, 3, 0xffb890, { up: 2, life: 0.3, size: 0.03 }); else if (m.trait === '드러난 회로') v.zap([x - 0.4, y, 0.5], [x + 0.4, y + rnd(-0.4, 0.4), 1.3], PINK, { w: 0.035, life: 0.14, jag: 0.2, fork: 0 }); else if (m.trait === '냉각 약함') for (let i = 0; i < 3; i++) this.bit(FLY, [x, y, 1.2], [rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(1, 2)], 0.7, 0.1, 0x8a8f9c, { long: 0.3, g: -1 });
    }
    o.nx = !!m.next; o.last = [x, y, h];
  }
  // 떨어지는 것: 예고 원이 다 차기 직전에 하늘에서 내려온다. 원거리의 꽃봉오리, 용광로의 쇳물, 용의 번개
  falls(tele, mobs, ctx) {
    const hot = SIDE.hot; for (const e of tele) { if (e.kind !== 'circle' || e.t > 7 || this.drops.has(e.id) || !/^(따라 떨구기|쇳물 비|번개 바닥)$/.test(e.act || mobs.find((m) => m.id === e.src)?.act || '')) continue; this.drops.add(e.id); if (this.drops.size > 200) this.drops = new Set([...this.drops].slice(-60));
      const T = Math.max(1, e.t) * ctx.dt, act = e.act || mobs.find((m) => m.id === e.src)?.act; if (act === '번개 바닥') continue; const c = act === '쇳물 비' ? FIRE : PINK, z = 7;
      if (act === '쇳물 비') this.v.solid.put(this.v.t, 'orb', [e.x, e.y, z], { v: [0, 0, -z / T], s: [0.32, 0.5, 0.32], mode: 2, life: T, c, glow: 0.8 }); else for (let i = 0; i < 4; i++) this.v.solid.put(this.v.t, 'petal', [e.x, e.y, z], { v: [0, 0, -z / T], yaw: i * 1.57, spin: 7, s: [0.8, 0.9, 0.8], mode: 2, life: T, c: i % 2 ? hot : c, glow: 0.15 }); for (let i = 0; i < 4; i++) this.v.bit(FLY, [e.x, e.y, z * (1 - i / 5)], [rnd(-1, 1), rnd(-1, 1), 0], 0.35, 0.06, c, { wait: T * i / 5, long: 0.6, g: 3 }); }
  }
  // 쏘는 순간(원거리): 몸이 뒤로 밀리고 꽃잎이 튄다
  fire(f, o) { const v = this.v, a = Math.atan2(f.dy, f.dx); if (o) o.kb = 1; v.bit(FLARE, [f.x + f.dx * 0.6, f.y + f.dy * 0.6, 1.1], [0, 0, 0], 0.1, 0.8, PINK, { k: 0.7 }); v.spray(f.x + f.dx * 0.5, f.y + f.dy * 0.5, 1.1, f.act === '세 갈래' ? 10 : 5, 8, PINK, { dir: a, wide: f.act === '세 갈래' ? 0.7 : 0.25, up: 1.5, life: 0.28, size: 0.06 }); if (f.act === '세 갈래') for (let i = -1; i <= 1; i++) { const b = a + i * 0.5; v.solid.put(v.t, 'petal', [f.x, f.y, 1], { v: [Math.cos(b) * 5, Math.sin(b) * 5, 1.5], g: 7, yaw: Math.atan2(Math.cos(b), -Math.sin(b)), pitch: 1.2, s: 0.7, life: 0.4, c: PINK }); } }
  // 날아가는 탄 뒤의 자취
  shots(L) { if (!this.on) return; const n = Math.min(L.length, 40), st = Math.max(1, Math.ceil(L.length / 40)); for (let i = 0; i < n; i++) { const b = L[(i * st) % L.length], V = Math.hypot(b.vx, b.vy) || 1; this.bit(FLY, [b.x, b.y, 1 + rnd(-0.1, 0.1)], [-b.vx * 0.15 + rnd(-0.6, 0.6), -b.vy * 0.15 + rnd(-0.6, 0.6), rnd(-0.3, 0.6)], b.act === '세 갈래' ? 0.45 : 0.28, 0.06, b.act ? PINK : SIDE.hot, { long: b.act === '세 갈래' ? 0 : 1.2, g: 0.5 }); if (!b.act && Math.random() < 0.08) this.v.zap([b.x - b.vx / V * 0.7, b.y - b.vy / V * 0.7, 1], [b.x, b.y, 1.1], HOTW, { w: 0.03, life: 0.12, jag: 0.25, fork: 0 }); } }
  pillars(x, y, r, n, h, c) { for (let i = 0; i < n; i++) { const a = i * TAU / n; this.v.solid.put(this.v.t, 'bar', [x + Math.cos(a) * r, y + Math.sin(a) * r, 0], { yaw: Math.atan2(Math.cos(a), -Math.sin(a)), s: [0.45, h * rnd(0.65, 1.1), 0.45], mode: 1, life: 0.5, wait: rnd(0.07), c, glow: 0.2 }); } }
  // 예고가 끝난 순간. 돌려주는 값: 그렸나(모르는 공격이면 vfx.js 의 slam 이 맡는다)
  // 존재 이유(사용자 2026-12-31 "지금 대부분이 바닥만 이렇게 밝게 하는 스타일인데 그런 모양 말고 입체적으로 보여야 되고", "강약 조절이 확실해야 돼"):
  //   때린 자국은 덩어리로 솟고, 바닥 그림은 금 간 자리에만 옅게 쓴다. 크기 순서는 졸개 < 엘리트 < 보스이고, 문 등급(q 0~1)이 높을수록 조각이 많고 크다
  boom(f) {
    const v = this.v, K = v.sk, q = this.q ?? 0.5, hot = SIDE.hot, x = f.x, y = f.y, r = f.r || 2, A = f.act, n = (a, b) => Math.round(a + (b - a) * q), m = (a, b) => a + (b - a) * q, put = (name, p, o) => v.solid.put(v.t, name, p, o), face = (ux, uy) => Math.atan2(ux, -uy);
    const crack = (R, c, k = 0.16, life = 0.8) => v.mark(CRACK, x, y, R, R, life, c, { k }), rubble = (a, b, o = {}) => K.rocks(x, y, n(a, b), { r: r * 0.4, c: 0x7d7480, ...o });
    if (f.kind === 'line' && !f.hit) {   // 달려 나가는 순간의 발밑
      if (f.who === '돌진' || f.who === '보스') { K.rocks(x - f.dx, y - f.dy, f.who === '보스' ? 9 : n(2, 5), { z: 0.7, c: 0x7d7480 }); v.spray(x, y, 0.2, n(3, 9), 8, FIRE, { dir: Math.atan2(-f.dy, -f.dx), wide: 0.6, up: 2.5, life: 0.4, size: 0.06 }); }
      else v.spray(x, y, 0.2, n(1, 4), 4, f.who === '추격' ? FIRE : hot, { r: 0.4, up: 2, life: 0.25, size: 0.05 }); return true; }
    if (f.who === '무리') {   // 네모난 이빨이 위아래로 맞물린다
      const dx = x - f.sx, dy = y - f.sy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) put('spike', [x - uy * i * 0.3, y + ux * i * 0.3, 0.75 + s * 0.75], { v: [0, 0, -s * 2.6], yaw: face(ux, uy), pitch: s > 0 ? Math.PI : 0, s: [0.26, m(0.5, 0.75), 0.26], life: 0.24, from: 0.8, c: i ? hot : HOTW, glow: 0.12 }); return true; }
    switch (A) {
      case '덮치기': K.spikes(x, y, r * 0.55, n(5, 9), m(0.7, 1.3), { c: FIRE, glow: m(0.1, 0.4), lean: 0.75 }); rubble(3, 9); crack(r * 1.1, FIRE); v.spray(x, y, 0.3, n(3, 12), 6, FIRE, { up: 5, life: 0.5, size: 0.06 }); return true;   // 내리꽂힌 자리에서 바닥판이 바깥으로 들린다
      case '할퀴기': for (let i = -1; i <= 1; i++) put('blade', [x, y, 0.85 + i * 0.38], { yaw: face(f.dx, f.dy) + 0.9, spin: -9, roll: 0.3 + i * 0.12, s: [r * 0.92, m(0.8, 1.6), r * 0.92], life: 0.24, wait: (i + 1) * 0.025, c: i ? hot : HOTW, glow: m(0.08, 0.35) }); v.spray(x + f.dx * r * 0.5, y + f.dy * r * 0.5, 0.7, n(2, 9), 8, FIRE, { dir: Math.atan2(f.dy, f.dx) + 1.2, wide: 0.6, up: 2, life: 0.3, size: 0.05 }); return true;   // 발톱 세 줄
      case '따라 떨구기': for (let i = 0; i < 6; i++) { const a = i * TAU / 6; put('petal', [x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, 0.05], { yaw: face(Math.cos(a), Math.sin(a)), pitch: 0.15, tumble: 2.6, s: [r * 0.95, r * 0.8, r * 0.95], from: 0.5, life: 0.55, c: i % 2 ? PINK : hot, glow: m(0.08, 0.35) }); } for (let i = 0, k = n(2, 8); i < k; i++) { const a = rnd(TAU); put('petal', [x, y, 0.5], { v: [Math.cos(a) * 3, Math.sin(a) * 3, rnd(3, 6)], g: 9, s: 0.4, spin: 6, tumble: 7, life: 0.7, c: PINK }); } return true;   // 떨어진 봉오리가 꽃잎으로 벌어진다
      case '발 구르기': K.spikes(x, y, ((f.r0 || 1) + r) / 2, n(9, 18), m(0.5, 1.1), { c: hot, glow: m(0.04, 0.25), lean: 0.6, w: 0.5 }); K.rocks(x, y, n(6, 18), { r: r * 0.7, c: 0x7d7480, up: 0.9 }); crack(r, hot, 0.12); return true;                       // 떨어진 차체가 둘레의 바닥판을 들어 올린다
      case '내려치기': K.spikes(x, y, r * 0.35, 5, m(1.5, 2.3), { c: hot, glow: 0.25, lean: 0.35, life: 0.6 }); K.spikes(x, y, r * 0.75, n(8, 14), m(0.9, 1.5), { c: hot, glow: 0.15, lean: 0.6, wait: 0.06, life: 0.6 }); rubble(8, 20, { sp: 1.4, up: 1.3, z: 1.3 }); crack(r * 1.05, hot, 0.22, 1.1); return true;
      case '안팎 치기': if (f.r0) this.pillars(x, y, (f.r0 + r) / 2, n(10, 16), m(1.5, 2.5), hot); else { for (let i = 0; i < 3; i++) put('blade', [x, y, 0.5 + i * 0.5], { yaw: i * 2.1, spin: 13, s: [r * 0.95, 1.6, r * 0.95], life: 0.4, from: 0.5, c: i ? hot : HOTW, glow: 0.2 }); rubble(3, 9); } return true;   // 안은 회오리 칼날, 밖은 솟는 기둥
      case '십자 치기': this.lane(f, hot, 9, m(1.2, 2)); return true;
      // ── 보스 ──
      case '내려찍기': for (const [k, c, h, w] of [[0.3, 6, 3, 0], [0.62, 11, 2.1, 0.06], [0.95, 17, 1.3, 0.12]]) K.spikes(x, y, r * k, c, h, { c: k < 0.5 ? FIRE : hot, glow: 0.3, lean: 0.3 + k * 0.4, wait: w, life: 0.75 }); K.rocks(x, y, 30, { r: r * 0.6, sp: 1.7, up: 1.6, z: 1.7, c: 0x7d7480 }); crack(r * 1.2, hot, 0.35, 1.4); v.bit(FLARE, [x, y, 1], [0, 0, 0], 0.2, 2.6, FIRE); return true;
      case '휩쓸기': if (f.r0) { this.pillars(x, y, (f.r0 + r) / 2, 20, 2.6, FIRE); } else { for (let i = 0; i < 4; i++) put('blade', [x, y, 0.5 + i * 0.45], { yaw: i * 1.57, spin: 12, roll: 0.08 * (i - 1.5), s: [r, 2.6, r], life: 0.5, from: 0.55, c: i % 2 ? FIRE : hot, glow: 0.3 }); v.spray(x, y, 0.8, 18, r * 2.6, FIRE, { up: 3, life: 0.45, size: 0.08 }); K.rocks(x, y, 12, { r, c: 0x7d7480 }); } return true;
      case '번개 바닥': v.zap([x, y, 9], [x, y, 0.1], hot, { w: 0.18, life: 0.28, jag: 0.8, fork: 2, k: 1.4 }); K.spikes(x, y, r * 0.5, 7, 1, { c: HOTW, glow: 0.4, lean: 0.8, w: 0.2, life: 0.35 }); K.rocks(x, y, 5, { r: r * 0.4, c: 0x7d7480 }); v.mark(CIRCUIT, x, y, r * 1.1, r * 1.1, 0.5, hot, { k: 0.7 }); return true;
      case '쇳물 비': for (let i = 0; i < 9; i++) { const a = rnd(TAU), w = rnd(2, 5); put('orb', [x, y, 0.3], { v: [Math.cos(a) * w, Math.sin(a) * w, rnd(4, 8)], g: 18, s: rnd(0.1, 0.24), life: rnd(0.5, 0.75), c: FIRE, glow: 0.8 }); } put('orb', [x, y, 0], { s: [r * 0.7, 0.28, r * 0.7], from: 0.3, life: 0.6, c: FIRE, glow: 0.12 }); v.mark(GOO, x, y, r * 1.1, r * 1.1, 0.65, FIRE, { from: 0.3, k: 0.8 }); return true;
      case '불줄기': this.lane(f, FIRE, 12, 1.7, true); return true;
      case '전기탄': v.mark(CIRCUIT, x, y, r * 1.1, r * 1.1, 0.45, hot, { k: 0.7 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + rnd(0.5); v.zap([x, y, 1.6], [x + Math.cos(a) * r, y + Math.sin(a) * r, 0.2], PINK, { w: 0.07, life: 0.22, jag: 0.35 }); } return true;
    }
    return false;
  }
  // 줄 모양 공격: 줄을 따라 네모 기둥(불줄기는 불꽃 송곳)이 차례로 솟고 돌이 튄다
  lane(f, c, n, h, more) { const v = this.v, yaw = Math.atan2(f.dx, -f.dy); for (let i = 0; i < n; i++) { const q = f.l * (i + 0.5) / n, x = f.x + f.dx * q, y = f.y + f.dy * q, W = more ? i * 0.012 : Math.abs(i - (n - 1) / 2) * 0.018;
    if (more) { v.sk.spikes(x, y, f.w * 0.22, 3, h, { c: i % 2 ? c : SIDE.hot, glow: 0.3, lean: 0.25, w: 0.42, wait: W, life: 0.42 }); v.spray(x, y, 0.4, 2, 2, c, { up: 5, life: 0.4, size: 0.06, wait: W }); } else { v.solid.put(v.t, 'bar', [x, y, 0], { yaw: yaw + rnd(-0.2, 0.2), roll: rnd(-0.2, 0.2), s: [f.w * 0.3, h * rnd(0.6, 1.25), f.l / n * 0.45], mode: 1, life: 0.45, wait: W, c, glow: 0.06 }); v.sk.rocks(x, y, 1, { r: f.w * 0.4, wait: W, z: 0.8, c: 0x7d7480 }); } } }
}
