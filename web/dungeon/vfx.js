// 싸움 효과(VFX) — 스킬을 쓰고, 맞히고, 봉인하는 순간의 빛을 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 스킬이 옅은 원 하나로만 보여 쓰는 맛이 없었다(사용자 2026-12-23 "스킬 같은 이펙트 효과가 없으니까 쓰는 맛도 안 나고").
//   러너의 공격은 skillfx.js(입체), 몹의 공격은 foefx.js 가 정하고, 여기에는 바닥 그림·빛 벽·불티와 그 밖의 순간(봉인·회피·보상)이 있다.
// 색의 뜻: 빨강(적)·노랑(위험 예고)은 러너의 스킬에 쓰지 않는다. 화면은 흔들지 않는다(사용자 2026-12-22 "왜 이렇게 흔들려").
// 방법: 바닥 그림·빛 벽·불티를 한 벌씩만 두고, 켜는 순간 자리·색·시작 시각만 적어 넣는다. 움직임은 그래픽 장치가 시각으로 계산하므로 수가 늘어도 셈이 늘지 않는다.
// 바뀌는 정보: 없음(보기 전용). 무작위는 불티가 튀는 쪽에만 쓴다.
import * as THREE from 'three';
import { Solids } from './solid.js';
import { SkillFx } from './skillfx.js';

export const COLOR = { '기본 공격': 0x3fe6ff, 휩쓸기: 0x08b8ff, 파동: 0x8c4dff, 잔상: 0xff1fb4, 반격막: 0x1fffb0, 덮어쓰기: 0xffffff };
const FAMS = ['날', '충격', '사출', '장치'];
const BY_EXTRA = { 단비: 0x1f7bff, 감염: 0x38ff2a, 따라붙음: 0xff4ad8, 이음: 0x9a4bff, '먼 곳': 0x8fd4ff, 표시: 0x12e0ff, 막: 0x1fffb0, 씨앗: 0x8cff1f, 곪음: 0x12ff80 };
const ATTR = { 전기: 0x2fc8ff, 물: 0x2a6cff, 열: 0xff7a1f, 바이러스: 0x44ff30 };
export const WAVE = 0, SLASH = 1, THIN = 2, SIGIL = 3, GLOW = 4, STRIPE = 5, RAIN = 6, PUSH = 7, BURN = 8;                // 바닥 그림
// 스킬·팔 계열·몹마다 하나씩 쓰는 바닥 그림. 존재 이유: 모양이 같은 스킬은 색만 다르고, 몹의 공격은 모두 같은 붉은 고리라 무엇이 나갔는지 구별되지 않았다(사용자 2026-12-31 "이펙트가 너무 단순하고 볼품 없는 것 같아 … 몹 NPC들도 패턴이 거의 똑같고 … 다양성도 확보하고 캐릭터마다 특성이 있으니까")
//   HEX 벌집 방패, SCAN 훑는 격자, CIRCUIT 회로 기판, SPIRAL 회오리, BITS 네모 조각, GOO 거품 이는 웅덩이, BLADE 앞으로 휘두른 칼날, CRACK 갈라진 금, LOCK 조준 꺾쇠, TREAD 바퀴 자국, CLAW 발톱 세 줄, PETAL 연꽃, JAW 맞물리는 이빨, EDGE 장판의 가는 테두리
export const HEX = 9, SCAN = 10, CIRCUIT = 11, SPIRAL = 12, BITS = 13, GOO = 14, BLADE = 15, CRACK = 16, LOCK = 17, TREAD = 18, CLAW = 19, PETAL = 20, JAW = 21, EDGE = 22;
export const SHOT_V = 80;   // 기본 공격 탄이 나는 빠르기(m/초). 맞는 그림·숫자·소리가 모두 이만큼 늦게 온다
export const FLY = 0, HOME = 1, LINE = 2, FLARE = 3, BEAM = 4;                     // 불티: 튀기, 러너에게 모이기, 곧게 날기, 번쩍, 두 점을 잇는 빛줄(번개·광선)
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

const DECAL_V = `attribute vec4 iP, iS, iC; attribute vec2 iT; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vK, vKind, vL;
void main() { float k = (uTime - iT.x) / iT.y; vK = k; vC = iC; vKind = iS.w; vP = position.xz; vL = iS.y; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 q = position.xz * iS.xy * mix(iS.z, 1.0, 1.0 - pow(1.0 - k, 3.0)); float c = cos(iP.w), s = sin(iP.w); gl_Position = projectionMatrix * viewMatrix * vec4(iP.x + q.x * c + q.y * s, iP.y, iP.z - q.x * s + q.y * c, 1.0); }`;
const DECAL_F = `uniform float uDim; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vK, vKind, vL;
float h(float n) { return fract(sin(n * 91.7) * 43758.5); } float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() { float r = length(vP), a = atan(vP.y, vP.x), k = vK, o = 0.0, hot = 0.0; int kind = int(vKind + 0.5); if (kind != 5 && kind != 10 && kind != 15 && kind != 18 && kind != 19 && kind != 21 && r > 1.0) discard; float out1 = 1.0 - k;
  if (kind == 0) { float w = mix(0.34, 0.07, k), e = max(0.0, 1.0 - abs(r - (1.0 - w)) / w), n = h(floor(a * 14.0) + vC.a * 60.0); o = (e * e * (0.55 + 0.9 * n) + pow(r, 5.0) * 0.3 * out1) * pow(out1, 1.3); hot = pow(e, 5.0) * out1 * 1.2; }
  else if (kind == 1 || kind == 2) { float head = (1.0 - pow(1.0 - k, 2.2)) * 6.9 + vC.a * 6.28;
    for (int i = 0; i < 2; i++) { if (kind == 2 && i == 1) break; float back = mod(head + float(i) * 3.1416 - a, 6.28318) / 6.28318, t = pow(max(0.0, 1.0 - back * 1.6), 1.8), body = smoothstep(kind == 2 ? 0.62 : 0.22, kind == 2 ? 0.92 : 0.80, r) * smoothstep(1.0, 0.93, r), n = h(floor(r * 38.0)); o += body * t * (0.45 + 0.75 * n); hot += smoothstep(0.62, 0.90, r) * smoothstep(0.98, 0.91, r) * pow(max(0.0, 1.0 - back * 2.6), 2.4); }
    float f = 1.0 - smoothstep(0.55, 1.0, k); o *= f; hot *= f * 1.4; o += pow(max(0.0, 1.0 - r), 2.0) * 0.25 * out1; }
  else if (kind == 3) { float t = uTime, sw = a + r * 3.2 - t * 1.5, n = vn(vec2(cos(sw), sin(sw)) * 2.6 + r * 2.0 + t * 0.35), n2 = vn(vP * 6.5 - t * 0.8), arm = pow(0.5 + 0.5 * sin(sw * 3.0), 3.0);   // 장판: 소용돌이치는 전류. 전에는 세모와 눈금이 그려진 납작한 표지판 같았다
    float rim = smoothstep(0.80, 0.965, r) * smoothstep(1.0, 0.975, r); o = rim * (0.45 + 0.9 * n) + arm * smoothstep(0.15, 0.75, r) * n * 0.75 + 0.22 * n2 * n2 + 0.06; hot = smoothstep(0.945, 0.965, r) * smoothstep(0.99, 0.97, r) * (0.25 + 0.75 * n) + pow(arm * n, 4.0) * 0.6; float f = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.75, 1.0, k)); float open = mix(0.3, 1.0, smoothstep(0.2, 0.9, r)); o *= f * 0.62 * open; hot *= f * 0.55 * open; }   // 가운데는 비운다: 러너가 제 장판 안에 서면 빛에 묻혔다

  else if (kind == 4) { o = pow(max(0.0, 1.0 - r), 1.8) * out1 * out1; }
  else if (kind == 5) { float u = 0.5 - vP.y * 0.5, x = abs(vP.x), head = k * 1.5, d = head - u - 0.9 * vP.x * vP.x / vL, t = step(0.0, d) * exp(-d * 3.4), n = vn(vec2(vP.x * 5.0, u * vL * 0.9 - uTime * 9.0)), fl = vn(vec2(vP.x * 11.0, u * vL * 0.35 - uTime * 5.0));   // 뚫고 나간 자국: 가운데가 하얗게 타고 가장자리는 찢긴 불길
    float body = smoothstep(1.0, 0.35, x + 0.5 * n); o = t * (body * (0.55 + 0.9 * fl)); hot = t * smoothstep(0.34, 0.0, x + 0.18 * n) * 0.9 + step(0.0, d) * exp(-d * 24.0) * (1.0 - x * x); float f = 1.0 - smoothstep(0.55, 1.0, k); o *= f; hot *= f * f; }
  else if (kind == 7) { float s = 6.28318 / 8.0, da = abs(mod(a + vC.a * 6.28, s) - s * 0.5), px = r * cos(da), py = r * sin(da);   // 밀침: 바깥으로 달려 나가는 화살촉 여덟
    for (int i = 0; i < 3; i++) { float tip = (1.0 - pow(1.0 - k, 2.4)) * 1.0 - float(i) * 0.2, d = tip - py * 1.05 - px, w = 0.10 - 0.02 * float(i), e = smoothstep(0.0, 0.025, d) * smoothstep(w, w * 0.5, d) * smoothstep(0.17, 0.14, py), g = smoothstep(0.08, 0.25, r); o += e * g * (1.1 - 0.3 * float(i)); hot += e * g * smoothstep(w * 0.6, 0.0, d) * (0.9 - 0.3 * float(i)); }
    float f = 1.0 - smoothstep(0.55, 1.0, k); o = o * f + pow(max(0.0, 1.0 - abs(r - 0.97) * 22.0), 2.0) * f * 0.35; hot *= f; }
  else if (kind == 8) { vec2 g = vP * 5.0 + vC.a * 20.0, id = floor(g), fr = fract(g); float d1 = 9.0, d2 = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 b = vec2(float(i), float(j)), q = b + vec2(h2(id + b), h2(id + b + 7.3)) - fr; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }   // 장판: 갈라져 타는 바닥. 금 사이로 빛이 새고 가장자리가 들쭉날쭉하다
    float gap = sqrt(d2) - sqrt(d1), n = vn(vP * 3.5 - uTime * 0.7), n2 = vn(vP * 9.0 + uTime * 1.3), edge = 0.86 + 0.13 * vn(vec2(cos(a), sin(a)) * 4.0 + vC.a * 9.0 + uTime * 0.25), in1 = smoothstep(edge, edge - 0.05, r), open = mix(0.25, 1.0, smoothstep(0.15, 0.6, r));
    float crack = smoothstep(0.13, 0.0, gap), rim = smoothstep(edge - 0.16, edge - 0.02, r) * in1; o = in1 * open * (0.16 + 0.75 * crack * (0.5 + n) + 0.18 * n2) + rim * (0.35 + 0.5 * n2); hot = in1 * open * smoothstep(0.045, 0.0, gap) * n * 1.1 + rim * n2 * n2 * 0.5; float f = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.75, 1.0, k)); o *= f * 0.8; hot *= f * 0.8; }
  else if (kind == 9) { vec2 s = vec2(1.0, 1.732), p = vP * 5.5, q1 = mod(p, s) - s * 0.5, q2 = mod(p - s * 0.5, s) - s * 0.5, q = dot(q1, q1) < dot(q2, q2) ? q1 : q2, id = p - q; vec2 b = abs(q); float d = 0.5 - max(b.x, dot(b, vec2(0.5, 0.866))), rr = length(id) / 5.5, on = smoothstep(rr - 0.05, rr + 0.12, k * 1.9), pop = exp(-max(0.0, k * 1.9 - rr) * 3.2), n = h2(id);   // 벌집: 가운데부터 한 칸씩 켜지며 번진다
    float ln = smoothstep(0.10, 0.02, d); o = on * (ln * (0.35 + 0.9 * pop) + (0.10 + 0.5 * n * n) * pop + 0.05); hot = on * ln * pop * 0.8; float f = (1.0 - smoothstep(0.6, 1.0, k)) * smoothstep(1.0, 0.9, r); o *= f; hot *= f; }
  else if (kind == 10) { float u = 0.5 - vP.y * 0.5, x = abs(vP.x), head = k * 1.45, d = head - u, w = 0.55 + 0.45 * u; if (x > w) discard; vec2 g = vec2(vP.x * 4.0, u * vL * 1.6); vec2 e = abs(fract(g) - 0.5); float gl = smoothstep(0.42, 0.49, max(e.x, e.y)), t = step(0.0, d) * exp(-d * 3.0), sp = step(0.72, h2(floor(g) + floor(uTime * 14.0)));   // 훑기: 부채처럼 벌어지는 격자를 밝은 줄이 밀고 지나간다
    o = t * (gl * 0.8 + sp * 0.4 + 0.12) + smoothstep(0.03, 0.0, abs(x - w + 0.03)) * t; hot = smoothstep(0.035, 0.0, abs(d - 0.02)) * 1.6; float f = 1.0 - smoothstep(0.75, 1.0, k); o *= f; hot *= f; }
  else if (kind == 11) { vec2 g = vP * 6.5 + 13.0, id = floor(g), f = fract(g) - 0.5; float t = uTime, w = 0.055, l = 0.0; bool R = h2(id) > 0.42, U = h2(id + 0.37) > 0.42, L = h2(id - vec2(1.0, 0.0)) > 0.42, D = h2(id - vec2(0.0, 1.0) + 0.37) > 0.42;   // 회로: 직각으로 꺾인 선을 따라 전기가 바깥으로 달린다
    if (R && f.x > 0.0 || L && f.x < 0.0) l = max(l, smoothstep(w + 0.03, w - 0.02, abs(f.y))); if (U && f.y > 0.0 || D && f.y < 0.0) l = max(l, smoothstep(w + 0.03, w - 0.02, abs(f.x))); float nd = length(f), dot1 = smoothstep(0.17, 0.12, nd) * step(0.55, h2(id + 5.1));
    float run = pow(fract(t * 0.9 - r * 1.6 + h2(id + 2.2) * 0.35), 5.0), rim = smoothstep(0.90, 0.93, r) * smoothstep(1.0, 0.97, r), seg = step(0.25, fract(a * 3.8197 + t * 0.5)); o = l * (0.30 + 1.1 * run) + dot1 * (0.4 + run) + rim * seg * 0.9 + 0.05; hot = (l + dot1) * run * run * 0.9 + rim * seg * 0.25; float f1 = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.75, 1.0, k)), open = mix(0.35, 1.0, smoothstep(0.12, 0.45, r)); o *= f1 * open; hot *= f1 * open; }
  else if (kind == 12) { float t = uTime, s = a * 3.0 + log(max(r, 0.03)) * 5.5 - t * 13.0, n = vn(vec2(s * 0.8, r * 9.0 - t * 2.0)), arm = pow(0.5 + 0.5 * sin(s), 5.0), front = smoothstep(k * 1.8, k * 1.8 - 0.25, r); o = arm * (0.35 + 0.9 * n) * smoothstep(0.08, 0.4, r) * front; hot = pow(arm, 3.0) * n * front * 0.8 * smoothstep(0.3, 0.8, r); float f = (1.0 - smoothstep(0.55, 1.0, k)) * smoothstep(1.0, 0.86, r); o *= f; hot *= f; }   // 회오리: 세 가닥 바람이 감긴다
  else if (kind == 13) { vec2 g = vP * 9.0, id = floor(g) + 0.5, f = abs(fract(g) - 0.5); float rr = length(id) / 9.0, n = h2(id + floor(vC.a * 50.0)), d = k * 1.35 - rr, on = step(0.0, d + n * 0.12) * exp(-max(0.0, d) * 6.0) * step(0.35, n), q = smoothstep(0.42, 0.34, max(f.x, f.y)), e = q - smoothstep(0.34, 0.26, max(f.x, f.y)) * 0.65; o = on * e * (0.6 + 0.9 * n); hot = on * q * smoothstep(0.08, 0.0, abs(d)) * 0.9; float ff = 1.0 - smoothstep(0.6, 1.0, k); o *= ff; hot *= ff; }   // 네모 조각이 물결치며 바깥으로 켜진다
  else if (kind == 14) { float t = uTime, edge = 0.80 + 0.17 * vn(vec2(cos(a), sin(a)) * 2.6 + vC.a * 9.0 + t * 0.3), in1 = smoothstep(edge, edge - 0.03, r), rim = smoothstep(edge - 0.12, edge - 0.02, r) * in1; vec2 g = vP * 5.0 + vec2(vC.a * 7.0, t * 0.12), id = floor(g), f = fract(g) - 0.5; float n = h2(id), q = fract(t * (0.35 + 0.4 * n) + n), b = smoothstep(0.05, 0.0, abs(length(f - (vec2(h2(id + 3.0), h2(id + 6.0)) - 0.5) * 0.4) - q * 0.28)) * (1.0 - q) * step(0.4, n), sw = vn(vP * 3.0 + vec2(t * 0.3, -t * 0.2));   // 웅덩이: 흐물거리는 가장자리와 부풀다 터지는 거품
    o = in1 * (0.22 + 0.35 * sw * sw) + rim * 0.75 + b * in1 * 1.1; hot = b * in1 * 0.45 + rim * sw * 0.35; float f1 = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.75, 1.0, k)); o *= f1; hot *= f1; }
  else if (kind == 15) { vec2 q = vec2(vP.x * (vC.a > 0.5 ? 1.0 : -1.0), vP.y - 0.55); float ra = length(q * vec2(1.06, 0.72)), an = atan(q.x, -q.y), sw = (an + 1.45) / 2.9, head = k * 2.4, tail = head - sw, in1 = step(0.0, tail) * exp(-tail * 2.2) * smoothstep(0.0, 0.10, sw) * smoothstep(1.0, 0.86, sw), body = smoothstep(0.42, 0.90, ra) * smoothstep(1.0, 0.95, ra), n = h(floor(ra * 34.0)); o = in1 * body * (0.5 + 0.8 * n); hot = in1 * smoothstep(0.82, 0.93, ra) * smoothstep(0.99, 0.95, ra) * 1.5; float f = 1.0 - smoothstep(0.6, 1.0, k); o *= f; hot *= f; }   // 칼날: 앞쪽 반 바퀴를 한쪽에서 다른 쪽으로 긋는다
  else if (kind == 16) { float N = 9.0, s0 = a / 6.28318 * N + vC.a * 9.0, i0 = mod(floor(s0), N) * 7.3 + floor(vC.a * 40.0), q0 = r * 6.0, n0 = mix(h(i0 + floor(q0)), h(i0 + floor(q0) + 1.0), fract(q0)) - 0.5, s = s0 + n0 * 0.62 * smoothstep(0.05, 0.3, r), id = mod(floor(s), N), L = 0.5 + 0.5 * h(id + floor(vC.a * 30.0)), d = abs(fract(s) - 0.5) * 6.28318 / N * r, w = 0.045 * max(0.0, 1.0 - r / L) + 0.004, in1 = step(r, L) * smoothstep(k * 9.0, k * 9.0 - 0.3, r); float ln = smoothstep(w + 0.02, w * 0.4, d) * in1, gl = smoothstep(0.16, 0.0, d) * in1 * (1.0 - r); o = ln * 1.1 + gl * 0.35; hot = ln * smoothstep(0.35, 0.0, k) * 1.2 * min(1.0, dot(vC.rgb, vec3(0.6))); float f = 1.0 - smoothstep(0.35, 1.0, k); o *= f; }   // 금: 가운데서 삐뚤빼뚤 갈라지고 천천히 식는다
  else if (kind == 17) { vec2 b = abs(vP) / mix(0.95, 0.62, smoothstep(0.0, 0.3, k)); float m = max(b.x, b.y), br = smoothstep(0.90, 0.93, m) * smoothstep(1.03, 1.0, m) * step(0.55, min(b.x, b.y)), x = smoothstep(0.03, 0.01, min(abs(vP.x), abs(vP.y))) * step(0.12, r) * step(r, 0.34), bl = step(0.35, fract(k * 5.0)); o = (br * 1.2 + x * 0.7) * mix(bl, 1.0, step(0.3, k)); hot = br * 0.6; float f = 1.0 - smoothstep(0.75, 1.0, k); o *= f; hot *= f; }   // 꺾쇠가 조여들며 표시한다
  else if (kind == 18) { float u = 0.5 - vP.y * 0.5, x = abs(abs(vP.x) - 0.62), d = k * 5.0 - u, in1 = step(0.0, d), tr = smoothstep(0.20, 0.13, x), bar = step(0.42, fract(u * vL * 3.0 + x * 1.5)), n = vn(vec2(vP.x * 6.0, u * vL * 1.5)); o = in1 * tr * (0.25 + 0.65 * bar) * (0.4 + 0.9 * n); hot = in1 * tr * exp(-max(0.0, d) * 2.4) * 0.7; float f = 1.0 - smoothstep(0.3, 1.0, k); o *= f; hot *= f; }   // 바퀴 자국 두 줄
  else if (kind == 19) { float u = 0.5 - vP.y * 0.5, bend = (u - 0.5) * (u - 0.5) * 0.9, l = 0.0, ht = 0.0; for (int i = 0; i < 3; i++) { float x = vP.x - (float(i) - 1.0) * 0.52 + bend * 0.8 - 0.12, w = 0.15 * sin(3.1416 * clamp(u, 0.0, 1.0)), d = k * 3.4 - u - float(i) * 0.16, on = step(0.0, d) * exp(-max(0.0, d) * 1.1); l += smoothstep(w, w * 0.35, abs(x)) * on; ht += smoothstep(w * 0.4, 0.0, abs(x)) * on * exp(-max(0.0, d) * 2.0); } o = l; hot = ht; float f = 1.0 - smoothstep(0.45, 1.0, k); o *= f; hot *= f; }   // 발톱 세 줄이 차례로 그어진다
  else if (kind == 20) { float gr = 1.0 - pow(1.0 - min(1.0, k * 1.8), 3.0), p1 = abs(cos(a * 4.0 + vC.a)), p2 = abs(sin(a * 4.0 + vC.a)), r1 = gr * (0.42 + 0.55 * p1), r2 = gr * (0.25 + 0.38 * p2), e1 = smoothstep(0.09, 0.0, abs(r - r1)), e2 = smoothstep(0.07, 0.0, abs(r - r2)), in1 = smoothstep(r1, r1 - 0.05, r), vein = smoothstep(0.90, 1.0, p1); o = e1 + e2 * 0.8 + in1 * (0.14 + 0.35 * vein * r); hot = (e1 * 0.5 + e2 * 0.6) * (1.0 - k); float f = 1.0 - smoothstep(0.45, 1.0, k); o *= f; hot *= f; }   // 연꽃이 두 겹으로 벌어진다
  else if (kind == 21) { float shut = smoothstep(0.0, 0.28, k), gap = mix(0.75, 0.02, shut), y = abs(vP.y), tooth = abs(fract(vP.x * 3.0 + (vP.y > 0.0 ? 0.0 : 0.5)) - 0.5) * 0.9, arch = 0.25 * vP.x * vP.x, lo = gap + tooth * 0.55 - arch, hi = gap + 0.62 - arch * 1.6, in1 = smoothstep(lo, lo + 0.05, y) * smoothstep(hi, hi - 0.12, y) * step(abs(vP.x), 0.98); o = in1 * (0.55 + 0.5 * smoothstep(lo + 0.14, lo, y)); hot = in1 * smoothstep(lo + 0.10, lo, y) * (0.4 + shut); float f = 1.0 - smoothstep(0.45, 1.0, k); o *= f; hot *= f; }   // 위아래 이빨이 맞물린다
  else if (kind == 22) { float w = 0.09 / max(1.0, vL), seg = step(0.35, fract(a * 4.7746 + uTime * 0.35)); o = smoothstep(1.0 - w * 2.0, 1.0 - w, r) * smoothstep(1.0, 0.995, r) * seg; }
  else { vec2 g = vP * 4.5, id = floor(g), f = fract(g) - 0.5; float n = h2(id + floor(vC.a * 90.0)), q = fract(k * 2.2 + n) , e = smoothstep(0.09, 0.0, abs(length(f) - q * 0.46)); o = (e * (1.0 - q) + 0.05) * smoothstep(1.0, 0.86, r) * (1.0 - smoothstep(0.7, 1.0, k)); hot = e * (1.0 - q) * 0.25; o += smoothstep(0.03, 0.0, abs(r - 0.97)) * out1; }
  vec3 c = vC.rgb * o * 1.15 + mix(vC.rgb, vec3(1.0), 0.72) * hot * 1.7;   // 바탕은 진한 스킬 색, 심만 하얗게 탄다(본뜬 것: 하데스 2 — 색 덩어리 안의 흰 심이 세기를 말한다). 바닥을 어둡게 해서 이제 하얗게 묻히지 않는다
  gl_FragColor = vec4(uDim * (c), 1.0); }`;
const WALL_V = `attribute vec4 iP, iS, iC; attribute vec4 iT; uniform float uTime; varying vec2 vU; varying vec4 vC; varying float vK, vArc;
void main() { float k = (uTime - iT.x) / iT.y; vK = k; vC = iC; vU = uv; vArc = iS.w; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float g = mix(iS.z, 1.0, 1.0 - pow(1.0 - k, 2.4)), a = (uv.x - 0.5) * 6.28318 + iP.w, y = position.y * iS.y * (1.0 - 0.5 * k); vec2 q = vec2(sin(a), cos(a)) * iS.x * g * (1.0 + 0.16 * position.y); if (iS.w < 3.0) q -= vec2(sin(iP.w), cos(iP.w)) * iS.x * g;   // 초승달은 앞머리가 기준 자리에 오게
  gl_Position = projectionMatrix * viewMatrix * vec4(iP.x + q.x + iT.z * k, iP.y + y, iP.z + q.y + iT.w * k, 1.0); }`;
const WALL_F = `uniform float uDim; uniform float uTime; varying vec2 vU; varying vec4 vC; varying float vK, vArc; float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
void main() { float d = abs(vU.x - 0.5) * 6.28318; if (d > vArc) discard; float side = vArc > 3.0 ? 1.0 : pow(max(0.0, 1.0 - d / vArc), 0.8), v = clamp(vU.y, 0.0, 0.999), n = h(floor(vU.x * 150.0) + vC.a * 40.0), st = smoothstep(v, v + 0.05, 0.25 + 0.75 * n), out1 = vArc > 3.0 ? pow(1.0 - vK, 1.5) : 1.0 - smoothstep(0.65, 1.0, vK);
  float o = (pow(1.0 - v, 1.6) * (0.35 + 0.65 * st) + 0.8 * smoothstep(0.10, 0.0, v)) * side * out1; gl_FragColor = vec4(uDim * (vC.rgb * o * 0.95 + mix(vC.rgb, vec3(1.0), 0.7) * smoothstep(0.16, 0.0, v) * side * out1 * 1.5), 1.0); }`;
const DUST_V = `attribute vec3 iP, iV, iC; attribute vec4 iX; attribute vec2 iY; uniform float uTime; uniform vec3 uRun; varying vec2 vP; varying vec3 vC; varying float vK, vKind;
vec3 at(float t, float k) { if (iY.x > 0.5 && iY.x < 1.5) { float e = k * k * (3.0 - 2.0 * k); return mix(iP + iV * t * (1.0 - k), uRun, e * e); } if (iY.x > 1.5) return iP + iV * t; vec3 q = iP + iV * (1.0 - exp(-3.2 * t)) / 3.2; q.y = max(0.06, q.y - 0.5 * iY.y * t * t); return q; }
void main() { float t = uTime - iX.x, k = t / iX.y; vK = k; vC = iC; vKind = iY.x; vP = position.xy * 2.0; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (iY.x > 3.5) { vec4 p0 = viewMatrix * vec4(iP, 1.0), p1 = viewMatrix * vec4(iP + iV, 1.0); vec2 e = p1.xy - p0.xy; float n = length(e); e = n > 1e-4 ? e / n : vec2(0.0, 1.0); vec4 m = mix(p0, p1, position.y + 0.5); m.xy += vec2(-e.y, e.x) * position.x * 2.0 * iX.z * (1.0 - 0.5 * k) + e * position.y * iX.z; gl_Position = projectionMatrix * m; return; }   // 빛줄: 두 점을 잇는 굵은 선
  vec4 a = viewMatrix * vec4(at(t, k), 1.0); float s = iX.z; if (iY.x > 2.5) { s *= 0.35 + 0.9 * (1.0 - pow(1.0 - k, 3.0)); a.xy += position.xy * 2.0 * s; gl_Position = projectionMatrix * a; return; }
  float t0 = max(0.0, t - 0.035); vec4 b = viewMatrix * vec4(at(t0, t0 / iX.y), 1.0); vec2 d = a.xy - b.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0); s *= iY.x > 1.5 ? 1.0 : 1.0 - 0.75 * k; vec2 m = (a.xy + b.xy) * 0.5; m += d * position.y * (l * iX.w + s * 2.0) + vec2(-d.y, d.x) * position.x * s * 2.0; gl_Position = projectionMatrix * vec4(m, a.z, 1.0); }`;
const DUST_F = `uniform float uDim; varying vec2 vP; varying vec3 vC; varying float vK, vKind;
void main() { float o; if (vKind > 3.5) { float x = 1.0 - abs(vP.x); o = (pow(max(0.0, x), 2.2) * 0.7 + smoothstep(0.55, 0.9, x) * 1.6) * (1.0 - vK) * (1.0 - 0.45 * step(0.5, fract(vK * 4.0))); } else if (vKind > 2.5) { float r = length(vP), a = atan(vP.y, vP.x); o = (exp(-r * r * 16.0) * 1.6 + pow(max(0.0, 1.0 - r), 2.0) * (0.25 + pow(abs(cos(a * 2.0 + 0.6)), 26.0) * 2.2)) * pow(1.0 - vK, 1.5); }
  else { float x = 1.0 - abs(vP.x), y = 1.0 - abs(vP.y); o = pow(max(0.0, x), 1.6) * smoothstep(0.0, 0.5, y) * (vKind > 1.5 ? 1.0 : 1.0 - vK * vK); } gl_FragColor = vec4(uDim * (vC * o * 1.35 + min(1.0, pow(o, 4.0)) * 0.35), 1.0); }`;

// 한 벌: 같은 모양을 여러 자리에. 넣을 때마다 가장 오래된 자리를 덮어쓴다
class Batch {
  constructor(scene, geo, n, attrs, vs, fs, uni, order) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'uv']) g.setAttribute(k, geo.attributes[k]); g.instanceCount = n; this.n = n; this.i = 0; this.a = {};
    for (const [k, w] of Object.entries(attrs)) { const at = this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); } for (const k of ['iT', 'iX']) if (this.a[k]) for (let i = 0; i < n; i++) { this.a[k].setX(i, -99); this.a[k].setY(i, 1); }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'vfx', uniforms: uni, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  put(v, i = this.i) { this.i = (i + 1) % this.n; for (const k in v) { const at = this.a[k], w = at.itemSize; at.array.set(v[k], i * w); at.addUpdateRange(i * w, w); at.needsUpdate = true; } }
}

export class Vfx {
  constructor(scene, flat) {
    this.flat = flat; this.t = 10; this.c = new THREE.Color(); this.struck = []; this.fam = '날'; this.power = 0; this.begin(); this.uni = { uTime: { value: 10 }, uDim: { value: 1 }, uRun: { value: new THREE.Vector3() } };
    this.solid = new Solids(scene, this.uni); this.sk = new SkillFx(this);
    const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), da = { iP: 4, iS: 4, iC: 4, iT: 2 };
    this.decal = new Batch(scene, plane, 180, da, DECAL_V, DECAL_F, this.uni, 4); this.zone = new Batch(scene, plane, 40, da, DECAL_V, DECAL_F, this.uni, 4); this.zone.g.instanceCount = 0;
    this.wall = new Batch(scene, new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), 72, { iP: 4, iS: 4, iC: 4, iT: 4 }, WALL_V, WALL_F, this.uni, 5);
    this.dust = new Batch(scene, new THREE.PlaneGeometry(1, 1), 1800, { iP: 3, iV: 3, iC: 3, iX: 4, iY: 2 }, DUST_V, DUST_F, this.uni, 6);
  }
  rgb(hex, k = 1) { const c = this.c.setHex(hex); return [c.r * k, c.g * k, c.b * k]; }
  // 바닥 그림. sx·sy = 반폭·반길이, from = 처음 크기 비율, rot = 도는 각
  mark(kind, x, y, sx, sy, life, hex, { k = 1, from = 1, rot = 0, wait = 0, seed = Math.random(), up = 0.07 } = {}) { this.decal.put({ iP: [x, (this.flat?.(x, y, Math.min(sx, 2)) || 0) + up, -y, rot], iS: [sx, sy, from, kind], iC: [...this.rgb(hex, k), seed], iT: [this.t + wait, life] }); }
  // 빛 벽. arc = 반각(π 넘으면 한 바퀴), go = 가는 거리
  fence(x, y, r, h, life, hex, { k = 1, from = 0.2, arc = 4, rot = 0, go = [0, 0], wait = 0, up = 0.05 } = {}) { this.wall.put({ iP: [x, (this.flat?.(x, y, 1) || 0) + up, -y, rot], iS: [r, h, from, arc], iC: [...this.rgb(hex, k), Math.random()], iT: [this.t + wait, life, go[0], -go[1]] }); }
  bit(kind, p, v, life, size, hex, { k = 1, wait = 0, long = 1, g = 9 } = {}) { this.dust.put({ iP: [p[0], p[2], -p[1]], iV: [v[0], v[2], -v[1]], iC: this.rgb(hex, k), iX: [this.t + wait, life, size, long], iY: [kind, g] }); }
  // 사방(또는 한쪽)으로 튀는 불티
  spray(x, y, h, n, sp, hex, { dir = null, wide = Math.PI, up = 3, life = 0.45, size = 0.05, wait = 0, r = 0, g = 9 } = {}) {
    for (let i = 0; i < n; i++) { const a = (dir ?? 0) + rnd(-wide, wide), s = sp * rnd(0.35, 1), c = Math.cos(a), q = Math.sin(a); this.bit(FLY, [x + c * r, y + q * r, h], [c * s, q * s, up * rnd(0.2, 1)], life * rnd(0.6, 1.2), size * rnd(0.6, 1.3), hex, { wait, long: 1.2, g }); }
  }
  // 두 점을 잇는 빛줄 하나, 그리고 그것을 잘게 꺾어 이은 번개(fork = 곁가지 수)
  beam(p, q, w, life, hex, { k = 1, wait = 0 } = {}) { this.bit(BEAM, p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], life, w, hex, { k, wait }); }
  zap(p, q, hex, { w = 0.07, life = 0.16, jag = 0.35, fork = 1, wait = 0, k = 1 } = {}) {
    const D = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(3, Math.min(9, Math.round(D * 1.4))), at = (i) => { const u = i / n, j = i && i < n ? jag : 0; return [0, 1, 2].map((c) => p[c] + (q[c] - p[c]) * u + rnd(-j, j) * (c === 2 ? 0.6 : 1)); }; let a = at(0);
    for (let i = 1; i <= n; i++) { const b = at(i); this.beam(a, b, w, life, hex, { wait, k }); if (fork && i < n && rnd() < fork / n * 1.5) { const s = [b[0] + rnd(-1, 1), b[1] + rnd(-1, 1), Math.max(0.1, b[2] + rnd(-0.8, 0.5))]; this.beam(b, s, w * 0.55, life * 0.8, hex, { wait, k }); } a = b; }
  }
  colorOf(id, ctx) { return COLOR[id] ?? BY_EXTRA[ctx?.skills[id]?.['부가']] ?? 0x19e6ff; }

  // ───────── 사건마다 ─────────
  // 한 틱의 사건을 그리기 앞서: 지금 낀 팔의 계열, 손으로 쓴 스킬인지. struck = 이번에 맞은 자리(사슬·꺾쇠를 거는 데 쓴다)
  begin(fam, cast, ctx) { this.struck.length = 0; this.fam = fam || '날'; this.castId = cast?.id ?? '기본 공격'; this.castStage = cast?.stage || 1; this.castC = cast?.id && ctx ? this.colorOf(cast.id, ctx) : null; }
  // 러너의 공격은 skillfx.js 가 입체로 그린다. S = 지금 힘(0~1): 영구 성장 this.power 와 이번 판의 힘 단계(SKL-16)
  str(stage = 1) { return Math.min(1, 0.6 * this.power + 0.4 * (stage - 1) / 4); }
  skill(f, ctx) { if (f.id === '기본 공격') return this.sk.hand(f, FAMS.includes(this.fam) ? this.fam : '날', this.str(f.stage)); this.sk.cast(f, this.colorOf(f.id, ctx), this.str(f.stage || 3)); }
  echo(f, ctx) { this.sk.echo(f, this.colorOf(f.id, ctx), this.str(f.stage || 3)); }
  fin(f) { this.sk.finish(f, this.str(f.stage)); }
  // 기본 공격이 한 단계 달아오른 순간: 러너 발밑에서 고리 하나가 짧게 퍼진다(카드로 키운 순간보다 작게)
  warm(x, y, st) { const c = COLOR['기본 공격']; this.fence(x, y, 0.9, 2 + st * 0.6, 0.55, c, { from: 0.8, k: 1.1 }); this.mark(WAVE, x, y, 2.2 + st * 0.5, 2.2 + st * 0.5, 0.5, c, { from: 0.1 }); this.spray(x, y, 0.2, 10 + st * 4, 1.5, c, { r: 0.8, up: 6 + st, g: 4, life: 0.7, size: 0.05 }); }
  // 맞는 순간: 작은 번쩍임과 불티 몇 개, 그리고 그 공격의 자국(skillfx.js mark). 약할 때는 자국만 보인다. w = 탄·칼날이 닿기까지
  hit(f, dir, w = 0.02) {
    const c = ATTR[f.attr] ?? 0x8fe6ff, a = Math.atan2(dir[1], dir[0]); this.struck.push([f.x, f.y]); if ((this.hits = this.hitAt === this.t ? this.hits + 1 : 1) > 14) return; this.hitAt = this.t;
    const many = this.hits > 5, big = f.react || f.open || f.eff > 0, S = this.str(this.castStage), x = f.x - dir[0] * 0.25, y = f.y - dir[1] * 0.25;
    if (!many || big) this.bit(FLARE, [x, y, 1], [0, 0, 0], big ? 0.16 : 0.09, (big ? 0.9 : 0.4) + 0.5 * S, big ? c : 0xffffff, { wait: w, k: (big ? 0.7 : 0.35) + 0.3 * S }); this.spray(x, y, 1, Math.round((many ? 1 : 2) + (big ? 5 : 0) + 6 * S), 9 + 4 * S, c, { dir: a, wide: 0.55, up: 3, life: 0.28, size: 0.035 + 0.02 * S, wait: w });
    if (this.hits <= 7 && !f.by) this.sk.mark(f, this.castId === '기본 공격' ? this.fam : this.castId, dir, w, this.castId === '기본 공격' ? c : this.castC ?? c, S);
  }
  // 봉인: 날아가던 몸이 조각나 터지고(때린 쪽으로), 푸른 빛이 러너에게 모인다(마나가 차는 것을 보여 준다)
  seal(f, dir = [0, 0], w = 0) {
    const s = f.boss ? 3 : f.elite ? 2.2 : 1; if ((this.seals = this.sealAt === this.t ? this.seals + 1 : 1) > 16) return; this.sealAt = this.t;
    // 몸이 조각나 굴러떨어진다. 졸개는 조각 몇 개로 끝나고, 엘리트와 보스만 크게 터진다 — 자주 있는 일이 가장 화려하면 큰 일이 묻힌다
    const W = { wait: w }, a = Math.atan2(dir[1], dir[0]), on = dir[0] || dir[1], P = 0xff1fb4, n = f.boss ? 34 : f.elite ? 18 : Math.max(2, 6 - Math.floor(this.seals / 3));
    for (let i = 0; i < n; i++) { const b = on ? a + rnd(-0.8, 0.8) : rnd(6.28), v = rnd(2.5, 7) * (s > 1 ? 1.3 : 1); this.solid.put(this.t, i % 3 ? 'cube' : 'shard', [f.x, f.y, rnd(0.5, 1.2) * s], { v: [Math.cos(b) * v, Math.sin(b) * v, rnd(2, 6) * Math.sqrt(s)], g: 16, s: rnd(0.13, 0.3) * (s > 1 ? 1.6 : 1), tumble: rnd(-12, 12), spin: rnd(-9, 9), life: rnd(0.5, 0.9), c: i % 4 ? 0xc23048 : P, glow: s > 1 ? 0.35 : 0.08, ...W }); }
    this.bit(FLARE, [f.x, f.y, 0.9 * s], [0, 0, 0], 0.14, 0.8 * s, P, { k: s > 1 ? 1 : 0.45, ...W });
    if (s > 1) { this.sk.spikes(f.x, f.y, 0.9 * s, f.boss ? 16 : 9, 1.1 * s, { c: P, glow: 0.4, lean: 0.55, life: 0.7, ...W }); this.mark(WAVE, f.x, f.y, 2 * s, 2 * s, 0.5, P, { from: 0.15, k: 0.6, ...W }); }
    for (let i = 0; i < 2 * s; i++) this.bit(HOME, [f.x, f.y, 0.8], [rnd(-6, 6), rnd(-6, 6), rnd(2, 6)], rnd(0.45, 0.75), 0.055, 0x5fd0ff, { wait: w + rnd(0.1), long: 1.2 });
  }
  burst(f) { const w = this.lastShot === this.t ? this.late : 0, S = this.str(this.castStage); this.sk.spikes(f.x, f.y, f.r * 0.5, 6, 0.6 + 0.6 * S, { c: COLOR['기본 공격'], lean: 0.8, w: 0.22, life: 0.3, wait: w, glow: 0.4 * S }); this.spray(f.x, f.y, 0.5, Math.round(3 + 6 * S), f.r * 4, COLOR['기본 공격'], { up: 3, life: 0.3, wait: w }); }
  // 러너가 맞음(RSH-10): 붉은 충격과 조각. 때린 쪽에서 밀려오듯 튄다
  ouch(x, y, f) { const c = 0xff2a3c, a = f.x === undefined ? 0 : Math.atan2(y - f.y, x - f.x); this.bit(FLARE, [x, y, 1.1], [0, 0, 0], 0.12, 2, 0xffffff); this.bit(FLARE, [x, y, 1.1], [0, 0, 0], 0.26, 2.8, c); this.mark(WAVE, x, y, 1.7, 1.7, 0.3, c, { from: 0.2, k: 0.8 }); this.spray(x, y, 1.1, 22, 9, c, { dir: a, wide: 0.9, up: 4, life: 0.45, size: 0.07 }); }
  // 예고가 끝나 때린 자리: 붉은 물결 한 번. 노란 고리로 남기지 않는다 — 새 예고로 보인다(RSH-10)
  slam(f) { const c = 0xff3a2a;
    if (f.kind === 'line' && !f.hit) return this.spray(f.x, f.y, 0.2, 5, 4, c, { r: 0.4, up: 2, life: 0.25, size: 0.05 });   // 달려들기의 시작: 발밑만 튄다
    if (f.kind === 'line') { for (let i = 0; i < 7; i++) this.spray(f.x + f.dx * f.l * (i + 0.5) / 7, f.y + f.dy * f.l * (i + 0.5) / 7, 0.2, 7, 4, c, { r: f.w * 0.4, up: 5, life: 0.4, size: 0.06 }); this.mark(STRIPE, f.x + f.dx * f.l / 2, f.y + f.dy * f.l / 2, f.w / 2, f.l / 2, 0.3, c, { rot: Math.atan2(-f.dx, f.dy), k: 0.9 }); return; }
    if (f.kind === 'cone') { const a = Math.atan2(f.dy, f.dx), w = Math.acos(f.cos); for (let i = 0; i < 3; i++) this.spray(f.x + f.dx * f.r * (0.35 + i * 0.25), f.y + f.dy * f.r * (0.35 + i * 0.25), 0.5, 9, 9, c, { dir: a, wide: w, up: 2, life: 0.3, size: 0.06, wait: i * 0.03 }); return; }
    const r = f.r || 2; this.mark(WAVE, f.x, f.y, r, r, f.r0 ? 0.34 : 0.22, c, { from: f.r0 ? f.r0 / r : 0.5, k: 0.9 }); this.spray(f.x, f.y, 0.2, r > 2 ? 26 : 9, r * 3, c, { r: r * 0.7, up: 3, life: 0.35, size: 0.06 }); }
  // 가두기(SKL-17): 줄이 이어진 순간 — 줄을 따라 불티가 솟는다. pull 이면 둘레에서 가운데로 빛이 빨려 든다
  pen(f, pull) {
    const c = 0x2fe0ff, P = f.pts, step = Math.max(1, Math.floor(P.length / 26)); this.mark(GLOW, f.x, f.y, 5, 5, 0.4, c, { k: 0.9 });
    for (let i = 0; i < P.length; i += step) { const [x, y] = P[i], dx = f.x - x, dy = f.y - y; this.bit(FLY, [x, y, 0.2], [0, 0, rnd(3, 7)], rnd(0.3, 0.6), 0.07, c); if (pull) for (const h of [0.4, 1.1]) this.bit(LINE, [x, y, h], [dx / 0.4, dy / 0.4, 0], 0.4, 0.06, 0xb08cff, { wait: rnd(0.12), long: 1.5 }); }
    if (pull) this.mark(SIGIL, f.x, f.y, 3, 3, 0.7, 0xb08cff, { k: 1.2 });
  }
  // 울타리 안이 한꺼번에 터진다: 많이 가둘수록 넓고 높고 불티가 많다. 통째 봉인이면 하얀 기둥이 선다
  penBurst(f) {
    const c = 0xff4ad8, n = Math.min(8, f.n), r = 2.2 + n * 0.5, W = [f.x, f.y]; this.bit(FLARE, [...W, 1], [0, 0, 0], 0.12, 1.4 + n * 0.25, 0xffffff, { k: 0.7 }); this.bit(FLARE, [...W, 1], [0, 0, 0], 0.34, 2.2 + n * 0.35, c, { k: 0.8 });
    this.mark(WAVE, ...W, r, r, 0.5, c, { from: 0.08, k: 1.1 }); if (n > 2) this.mark(WAVE, ...W, r * 1.4, r * 1.4, 0.65, 0x2fe0ff, { from: 0.08, wait: 0.08 }); this.mark(BURN, ...W, r * 0.75, r * 0.75, 1.1 + n * 0.1, c, { k: 0.55 });
    this.fence(...W, r * 0.8, 1.2 + n * 0.35, 0.45, c, { from: 0.1, k: 1 }); if (f.all) this.fence(...W, 0.9, 7 + n, 0.6, 0xffffff, { from: 0.7, k: 0.6 });
    this.spray(...W, 0.6, 18 + n * 9, r * 3, c, { up: 6 + n, life: 0.7, size: 0.09 }); this.spray(...W, 0.6, 6 + n * 3, r * 4, 0xffffff, { up: 4, life: 0.35, size: 0.05 });
  }
  penChain(f) { const c = 0xff4ad8, W = { wait: 0.12 + rnd(0.12) }; this.bit(FLARE, [f.x, f.y, 0.9], [0, 0, 0], 0.2, 1.8, c, W); this.mark(WAVE, f.x, f.y, f.r, f.r, 0.36, c, { from: 0.12, ...W }); this.spray(f.x, f.y, 0.5, 9, f.r * 3.4, c, { up: 4, life: 0.4, ...W }); }
  pack(f) { this.mark(GLOW, f.x, f.y, 4, 4, 0.7, 0xff7a2a, { k: 0.9 }); this.spray(f.x, f.y, 0.4, 14, 5, 0xff7a2a, { up: 5, life: 0.6 }); }   // 문에서 한 떼가 들어온다
  weak(f) { this.bit(FLARE, [f.x, f.y, 0.9], [0, 0, 0], 0.22, 1.5, 0xffffff); this.spray(f.x, f.y, 0.8, 8, 6, 0xffffff, { up: 4, life: 0.4 }); }
  // 스킬을 키운 순간: 러너를 감싸고 솟는 빛
  grow(x, y, c) { this.fence(x, y, 1.1, 7, 0.8, c, { from: 0.75, k: 1.2 }); this.fence(x, y, 5, 1.6, 0.6, c, { from: 0.1 }); this.mark(SIGIL, x, y, 3.2, 3.2, 1.2, c); this.mark(WAVE, x, y, 6.5, 6.5, 0.7, c, { from: 0.08 }); this.spray(x, y, 0.2, 40, 2, c, { r: 1.2, up: 9, g: 3, life: 1, size: 0.07 }); }
  // 보상 상자: 내려앉기 → 빛을 빨아들이기 → 터지며 빛 기둥과 조각이 솟았다가 러너에게 모인다. c = 가장 좋은 보상의 색
  land(x, y) { const c = 0xffb43a; this.mark(WAVE, x, y, 5, 5, 0.6, c, { from: 0.15, k: 1.2 }); this.mark(GLOW, x, y, 3.5, 3.5, 0.5, c); this.fence(x, y, 2.6, 1.1, 0.4, c, { from: 0.4 }); this.spray(x, y, 0.15, 36, 9, c, { up: 3, life: 0.6, size: 0.07, r: 0.8 }); }
  found(x, y) { const c = 0xffc04a; this.bit(FLARE, [x, y, 0.6], [0, 0, 0], 0.35, 2.2, c); this.mark(WAVE, x, y, 2.6, 2.6, 0.5, c, { from: 0.1 }); this.fence(x, y, 0.35, 1.3, 0.6, c, { from: 0.9 }); this.spray(x, y, 0.5, 26, 3, c, { up: 7, life: 0.8, size: 0.06, g: 12 }); }   // 건물 안 상자가 열린다
  gather(x, y, c) { for (let i = 0; i < 4; i++) { const a = rnd(6.28), r = rnd(2.5, 4.5), z = rnd(0.2, 3), T = rnd(0.25, 0.4); this.bit(LINE, [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [-Math.cos(a) * r / T, -Math.sin(a) * r / T, (0.6 - z) / T], T, 0.04, c, { long: 1.6 }); } }
  // 간발의 회피(EDG-01): 하얀 물결이 반격 거리까지 퍼지고 칼바람이 한 바퀴
  counter(f) { const c = 0x9fefff; this.bit(FLARE, [f.x, f.y, 1], [0, 0, 0], 0.16, 1.8, 0xffffff, { k: 0.8 }); this.mark(WAVE, f.x, f.y, f.r * 1.05, f.r * 1.05, 0.45, c, { from: 0.1, k: 0.5 }); for (let i = 0; i < 4; i++) this.solid.put(this.t, 'blade', [f.x, f.y, 0.6 + i * 0.35], { s: [f.r, 2, f.r], yaw: i * 1.57, spin: i % 2 ? 11 : -11, roll: (i - 1.5) * 0.12, from: 0.4, life: 0.5, c: i % 2 ? 0xffffff : c, glow: 0.45 }); this.spray(f.x, f.y, 0.7, 22, f.r * 3, c, { up: 5, life: 0.5, size: 0.05 }); }
  // 과부하(EDG-02): 기둥이 서고 물결 셋이 방을 쓸고 지나간다. 켜져 있는 동안 발밑 무늬가 되풀이된다
  overload(f) { const c = 0xff4ad8; this.bit(FLARE, [f.x, f.y, 1.2], [0, 0, 0], 0.3, 3.5, c); this.sk.spikes(f.x, f.y, f.r * 0.3, 10, 2.2, { c, glow: 0.7, life: 0.8 }); this.sk.spikes(f.x, f.y, f.r * 0.65, 18, 1.8, { c, glow: 0.5, life: 0.8, wait: 0.12 }); this.sk.rocks(f.x, f.y, 26, { r: 2, sp: 2, up: 1.8, z: 1.4 }); this.fence(f.x, f.y, 0.9, 14, 1, c, { from: 0.9, k: 1.5 }); this.fence(f.x, f.y, 0.45, 16, 0.8, 0xffffff, { from: 0.9, k: 0.8 }); for (let i = 0; i < 3; i++) { const r = f.r * (0.7 + i * 0.2); this.mark(WAVE, f.x, f.y, r, r, 0.6, c, { from: 0.05, wait: i * 0.09, k: 0.55 }); this.fence(f.x, f.y, r, 2.6 - i * 0.5, 0.55, c, { from: 0.08, wait: i * 0.09 }); } this.spray(f.x, f.y, 0.8, 90, f.r * 3, c, { up: 9, life: 0.9, size: 0.09 }); this.spray(f.x, f.y, 0.8, 30, f.r * 2, 0xffffff, { up: 12, life: 0.7, size: 0.06 }); }
  aura(x, y) { this.mark(SIGIL, x, y, 2.4, 2.4, 0.6, 0xff4ad8, { k: 0.8 }); this.spray(x, y, 0.2, 5, 1.5, 0xff8ae6, { up: 6, life: 0.5, size: 0.06 }); }
  // 보스 변신(BOS-07): 빛이 보스에게 빨려 들었다가 끝나는 순간 터져 나간다
  gather2(f) { const c = 0xff7a2a; this.mark(WAVE, f.x, f.y, 9, 9, 0.7, 0xffffff, { from: 0.1, k: 1.3 }); this.mark(SIGIL, f.x, f.y, 6, 6, 3, c, { k: 1.3 }); for (let j = 0; j < 7; j++) this.fence(f.x, f.y, 5.5 - j * 0.6, 3 + j, 0.7, c, { from: 1, wait: j * 0.33 }); for (let i = 0; i < 90; i++) { const a = rnd(6.28), q = rnd(6, 11), T = 0.5; this.bit(LINE, [f.x + Math.cos(a) * q, f.y + Math.sin(a) * q, rnd(0.3, 5)], [-Math.cos(a) * q / T, -Math.sin(a) * q / T, 0], T, 0.09, i % 3 ? c : 0xffffff, { wait: rnd(2.2), long: 1.6 }); } }
  quake(f) { const c = 0xff5a2a; this.bit(FLARE, [f.x, f.y, 2.5], [0, 0, 0], 0.5, 9, 0xffffff); for (let i = 0; i < 3; i++) this.mark(WAVE, f.x, f.y, 7 + i * 3, 7 + i * 3, 0.8, i ? c : 0xffffff, { from: 0.08, wait: i * 0.1, k: 1.3 }); this.fence(f.x, f.y, 7.5, 4, 0.7, c, { from: 0.1 }); this.spray(f.x, f.y, 1.5, 100, 14, c, { up: 12, life: 1.1, size: 0.1 }); }
  jackpot(x, y, c) {
    this.bit(FLARE, [x, y, 1], [0, 0, 0], 0.5, 5, c); this.fence(x, y, 0.75, 16, 1.7, c, { from: 0.9, k: 1.5 }); this.fence(x, y, 0.4, 18, 1.3, 0xffffff, { from: 0.9, k: 0.5 });
    for (let i = 0; i < 3; i++) this.mark(WAVE, x, y, 5 + i * 2.5, 5 + i * 2.5, 0.8, c, { from: 0.05, wait: i * 0.13, k: 0.75 }); this.mark(SIGIL, x, y, 3.4, 3.4, 2.2, c); this.fence(x, y, 6, 1.8, 0.6, c, { from: 0.1 });
    this.spray(x, y, 0.8, 90, 6, c, { up: 15, life: 1.5, size: 0.09, g: 13 }); this.spray(x, y, 0.8, 50, 4.5, 0xffc04a, { up: 12, life: 1.6, size: 0.08, g: 12 }); this.spray(x, y, 0.8, 24, 9, 0xffffff, { up: 9, life: 0.7, size: 0.05 });
    for (let i = 0; i < 26; i++) this.bit(HOME, [x, y, 1], [rnd(-5, 5), rnd(-5, 5), rnd(5, 11)], rnd(0.9, 1.5), 0.1, i % 2 ? c : 0xffc04a, { wait: 0.25 + rnd(0.4), long: 1.3 });
  }
  // 남아 있는 장판: 바닥에는 어디까지인지만 가는 테두리로 두고, 안에서 벌어지는 일은 skillfx.js zone 이 입체로 되풀이한다
  areas(list, ctx) {
    const n = Math.min(40, list.length), hot = this.t - (this.licked || 0) > 0.05; if (hot) { this.licked = this.t; this.beat = (this.beat || 0) + 1; } this.zone.g.instanceCount = n;
    for (let i = 0; i < n; i++) {
      const e = list[i], S = this.str(e.stage || 1), steam = e.kind === 'steam', c = steam ? 0xdfe8ff : this.colorOf(e.id, ctx); this.zone.put({ iP: [e.x, (this.flat?.(e.x, e.y, 1) || 0) + 0.06, -e.y, 0], iS: [e.r, e.r, 1, steam ? GLOW : EDGE], iC: [...this.rgb(c, steam ? 0.6 : 0.22 + 0.25 * S), 0.3], iT: [this.t - 0.4, 1] }, i);
      if (hot && !steam && (n < 6 || (i + this.beat) % 3 === 0)) this.sk.zone(e, c, S, n < 6 ? this.beat : Math.floor(this.beat / 3));
    }
  }
  update(dt, x, y, h) { this.t += dt; this.solid.update(this.t); this.uni.uTime.value = this.t; this.uni.uRun.value.set(x, h + 1.1, -y); }
}
