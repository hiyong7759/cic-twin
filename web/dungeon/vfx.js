// 싸움 효과(VFX) — 스킬을 쓰고, 맞히고, 봉인하는 순간의 빛을 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 스킬이 옅은 원 하나로만 보여 쓰는 맛이 없었다(사용자 2026-12-23 "스킬 같은 이펙트 효과가 없으니까 쓰는 맛도 안 나고").
//   그래서 스킬 모양마다 다른 그림을 준다 — 둘레: 칼바람이 한 바퀴, 관통: 초승달 물결이 줄을 그으며 나감, 장판: 도는 무늬, 밀침: 빛 벽이 밀려 나감.
// 색의 뜻: 빨강(적)·노랑(위험 예고)은 러너의 스킬에 쓰지 않는다. 화면은 흔들지 않는다(사용자 2026-12-22 "왜 이렇게 흔들려").
// 방법: 바닥 그림·빛 벽·불티를 한 벌씩만 두고, 켜는 순간 자리·색·시작 시각만 적어 넣는다. 움직임은 그래픽 장치가 시각으로 계산하므로 수가 늘어도 셈이 늘지 않는다.
// 바뀌는 정보: 없음(보기 전용). 무작위는 불티가 튀는 쪽에만 쓴다.
import * as THREE from 'three';

export const COLOR = { '기본 공격': 0x3fe6ff, 휩쓸기: 0x08b8ff, 파동: 0x8c4dff, 잔상: 0xff1fb4, 반격막: 0x1fffb0, 덮어쓰기: 0xffffff };
const FIN_COLOR = { 날: 0x3fe6ff, 충격: 0x6aa8ff, 사출: 0xb08cff, 장치: 0x5fffe0 };   // 빨강·주황·노랑은 적과 예고의 색이라 쓰지 않는다
const BY_EXTRA = { 단비: 0x1f7bff, 감염: 0x38ff2a, 따라붙음: 0xff4ad8, 이음: 0x9a4bff, '먼 곳': 0x8fd4ff, 표시: 0x12e0ff, 막: 0x1fffb0, 씨앗: 0x8cff1f, 곪음: 0x12ff80 };
const ATTR = { 전기: 0x2fc8ff, 물: 0x2a6cff, 열: 0xff7a1f, 바이러스: 0x44ff30 };
const WAVE = 0, SLASH = 1, THIN = 2, SIGIL = 3, GLOW = 4, STRIPE = 5, RAIN = 6, PUSH = 7, BURN = 8;                // 바닥 그림
export const SHOT_V = 80;   // 기본 공격 탄이 나는 빠르기(m/초). 맞는 그림·숫자·소리가 모두 이만큼 늦게 온다
const FLY = 0, HOME = 1, LINE = 2, FLARE = 3;                                       // 불티: 튀기, 러너에게 모이기, 곧게 날기, 번쩍
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

const DECAL_V = `attribute vec4 iP, iS, iC; attribute vec2 iT; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vK, vKind, vL;
void main() { float k = (uTime - iT.x) / iT.y; vK = k; vC = iC; vKind = iS.w; vP = position.xz; vL = iS.y; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 q = position.xz * iS.xy * mix(iS.z, 1.0, 1.0 - pow(1.0 - k, 3.0)); float c = cos(iP.w), s = sin(iP.w); gl_Position = projectionMatrix * viewMatrix * vec4(iP.x + q.x * c + q.y * s, iP.y, iP.z - q.x * s + q.y * c, 1.0); }`;
const DECAL_F = `uniform float uDim; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vK, vKind, vL;
float h(float n) { return fract(sin(n * 91.7) * 43758.5); } float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() { float r = length(vP), a = atan(vP.y, vP.x), k = vK, o = 0.0, hot = 0.0; int kind = int(vKind + 0.5); if (kind != 5 && r > 1.0) discard; float out1 = 1.0 - k;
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
  vec4 a = viewMatrix * vec4(at(t, k), 1.0); float s = iX.z; if (iY.x > 2.5) { s *= 0.35 + 0.9 * (1.0 - pow(1.0 - k, 3.0)); a.xy += position.xy * 2.0 * s; gl_Position = projectionMatrix * a; return; }
  float t0 = max(0.0, t - 0.035); vec4 b = viewMatrix * vec4(at(t0, t0 / iX.y), 1.0); vec2 d = a.xy - b.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0); s *= iY.x > 1.5 ? 1.0 : 1.0 - 0.75 * k; vec2 m = (a.xy + b.xy) * 0.5; m += d * position.y * (l * iX.w + s * 2.0) + vec2(-d.y, d.x) * position.x * s * 2.0; gl_Position = projectionMatrix * vec4(m, a.z, 1.0); }`;
const DUST_F = `uniform float uDim; varying vec2 vP; varying vec3 vC; varying float vK, vKind;
void main() { float o; if (vKind > 2.5) { float r = length(vP), a = atan(vP.y, vP.x); o = (exp(-r * r * 16.0) * 1.6 + pow(max(0.0, 1.0 - r), 2.0) * (0.25 + pow(abs(cos(a * 2.0 + 0.6)), 26.0) * 2.2)) * pow(1.0 - vK, 1.5); }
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
    this.flat = flat; this.t = 10; this.c = new THREE.Color(); this.uni = { uTime: { value: 10 }, uDim: { value: 1 }, uRun: { value: new THREE.Vector3() } };
    const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), da = { iP: 4, iS: 4, iC: 4, iT: 2 };
    this.decal = new Batch(scene, plane, 120, da, DECAL_V, DECAL_F, this.uni, 4); this.zone = new Batch(scene, plane, 40, da, DECAL_V, DECAL_F, this.uni, 4); this.zone.g.instanceCount = 0;
    this.wall = new Batch(scene, new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), 28, { iP: 4, iS: 4, iC: 4, iT: 4 }, WALL_V, WALL_F, this.uni, 5);
    this.dust = new Batch(scene, new THREE.PlaneGeometry(1, 1), 900, { iP: 3, iV: 3, iC: 3, iX: 4, iY: 2 }, DUST_V, DUST_F, this.uni, 6);
  }
  rgb(hex, k = 1) { const c = this.c.setHex(hex); return [c.r * k, c.g * k, c.b * k]; }
  // 바닥 그림. sx·sy = 반폭·반길이, from = 처음 크기 비율, rot = 도는 각
  mark(kind, x, y, sx, sy, life, hex, { k = 1, from = 1, rot = 0, wait = 0, seed = Math.random(), up = 0.07 } = {}) { this.decal.put({ iP: [x, (this.flat?.(x, y, Math.min(sx, 2)) || 0) + up, -y, rot], iS: [sx, sy, from, kind], iC: [...this.rgb(hex, k), seed], iT: [this.t + wait, life] }); }
  // 빛 벽. arc = 반각(π 넘으면 한 바퀴), go = 가는 거리
  fence(x, y, r, h, life, hex, { k = 1, from = 0.2, arc = 4, rot = 0, go = [0, 0], wait = 0 } = {}) { this.wall.put({ iP: [x, (this.flat?.(x, y, 1) || 0) + 0.05, -y, rot], iS: [r, h, from, arc], iC: [...this.rgb(hex, k), Math.random()], iT: [this.t + wait, life, go[0], -go[1]] }); }
  bit(kind, p, v, life, size, hex, { k = 1, wait = 0, long = 1, g = 9 } = {}) { this.dust.put({ iP: [p[0], p[2], -p[1]], iV: [v[0], v[2], -v[1]], iC: this.rgb(hex, k), iX: [this.t + wait, life, size, long], iY: [kind, g] }); }
  // 사방(또는 한쪽)으로 튀는 불티
  spray(x, y, h, n, sp, hex, { dir = null, wide = Math.PI, up = 3, life = 0.45, size = 0.05, wait = 0, r = 0, g = 9 } = {}) {
    for (let i = 0; i < n; i++) { const a = (dir ?? 0) + rnd(-wide, wide), s = sp * rnd(0.35, 1), c = Math.cos(a), q = Math.sin(a); this.bit(FLY, [x + c * r, y + q * r, h], [c * s, q * s, up * rnd(0.2, 1)], life * rnd(0.6, 1.2), size * rnd(0.6, 1.3), hex, { wait, long: 1.2, g }); }
  }
  colorOf(id, ctx) { return COLOR[id] ?? BY_EXTRA[ctx?.skills[id]?.['부가']] ?? 0x19e6ff; }

  // ───────── 사건마다 ─────────
  // 힘 단계(SKL-16) f.stage 1~5 하나로 그림이 자란다: 가는 줄 하나 → 두꺼운 색 덩어리 → 흰 심 → 솟는 빛 벽 → 바닥에 남는 자국.
  // 존재 이유: 키워도 같은 그림이 넓어지기만 해 강해진 줄 몰랐다(사용자 2026-12-24 "이펙트랑 뭔가 또 훨씬 더 강해졌다는 게 느껴져야 될 것 같은데 … 너무 다르게 표현할 필요는 없는데"). 그래서 모양은 그대로 두고 겹을 더한다
  // 모양마다 하는 일이 하나로 읽히게: 둘레 = 칼날이 돌며 벤다, 관통 = 창끝이 뚫고 간다, 장판 = 바닥에서 불꽃이 솟는다, 밀침 = 벽이 바깥으로 밀려 나간다
  skill(f, ctx) {
    const c = this.colorOf(f.id, ctx), extra = ctx?.skills[f.id]?.['부가'], x = f.x, y = f.y, st = f.stage || 3, P = (st - 1) / 4, big = (0.75 + 0.5 * P) * (f.ult ? 1.5 : 1), sparks = (n) => Math.round(n * (0.35 + 1.1 * P));
    if (f.id === '기본 공격') return this.shot(f, c);
    if (f.ult) { this.mark(WAVE, x, y, (f.r || 4) * 1.4, (f.r || 4) * 1.4, 0.7, 0xffffff, { from: 0.1, k: 0.8 }); this.fence(x, y, 1.2, 6, 0.5, c, { from: 0.7, k: 1.2 }); this.spray(x, y, 0.5, 26, 9, c, { up: 9, life: 0.8, size: 0.07 }); }   // 궁극: 빛 기둥 + 하얀 고리
    this.mark(GLOW, x, y, 1.6 + st * 0.3, 1.6 + st * 0.3, 0.3, c, { k: 0.5 + 0.4 * P });
    if (f.shape === '관통') this.lance(f, c, extra, st, P, big, sparks);
    else if (f.shape === '장판') {
      this.mark(GLOW, x, y, f.r * 1.2, f.r * 1.2, 0.3, c, { k: 0.35 * big }); this.fence(x, y, f.r * 0.9, 0.5 + st * 0.35, 0.45 + 0.1 * st, c, { from: 0.85, k: big }); this.spray(x, y, 0.1, sparks(24), 1.5, c, { r: f.r * 0.9, up: 4 + st, life: 0.7 });
      for (let i = 0; i < 1 + st * 2; i++) { const a = rnd(6.28), q = f.r * rnd(0.35, 0.85); this.fence(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.1 + 0.015 * st, 1.2 + 0.5 * st, rnd(0.3, 0.55), c, { from: 0.8, k: 1.1 * big, wait: rnd(0.15) }); }   // 바닥에서 불기둥이 솟는다
    } else if (f.shape === '밀침') this.push(x, y, f.r, c, st, P, big, sparks);
    else if (f.shape === '둘레') {
      if (extra === '단비') { this.mark(RAIN, x, y, f.r, f.r, 0.9, c, { k: big }); for (let i = 0; i < sparks(34); i++) { const a = rnd(6.28), q = Math.sqrt(rnd()) * f.r; this.bit(LINE, [x + Math.cos(a) * q, y + Math.sin(a) * q, 6], [0, 0, -24], 0.25, 0.025 + 0.005 * st, c, { wait: rnd(0.55), long: 1.6 }); } if (st >= 3) this.mark(WAVE, x, y, f.r, f.r, 0.6, c, { from: 0.2, wait: 0.3, k: big }); }
      else if (extra === '감염' || extra === '씨앗') { this.mark(RAIN, x, y, f.r, f.r, 0.8, c, { k: big }); this.mark(WAVE, x, y, f.r, f.r, 0.5, c, { from: 0.1, k: big }); this.spray(x, y, 0.2, sparks(34), 1.2, c, { r: f.r * 0.6, up: 4, g: -2, life: 0.9, size: 0.08 }); if (st >= 3) this.fence(x, y, f.r * 0.9, 0.8 + st * 0.25, 0.5, c, { from: 0.15, k: big }); }
      else this.sweep(x, y, f.r, c, st, P, big, sparks);
    } else { this.mark(WAVE, x, y, 5, 5, 0.6, c, { from: 0.1 }); this.fence(x, y, 1, 7, 0.6, c, { from: 0.8 }); this.spray(x, y, 0.5, 30, 6, c, { up: 8, life: 0.8 }); }
    if (st >= 4 && f.shape !== '관통') this.mark(GLOW, x, y, f.r * 0.95, f.r * 0.95, 0.5 + 0.35 * P, c, { k: 0.45 });   // 바닥에 남는 열기
  }
  // 휩쓸기: 1단계는 가는 칼날 하나, 2단계부터 둘, 3단계부터 흰 날, 4단계부터 칼끝에 빛 벽이 선다
  sweep(x, y, r, c, st, P, big, sparks) {
    const seed = Math.random(); this.mark(st > 1 ? SLASH : THIN, x, y, r * 1.06, r * 1.06, 0.36 + 0.06 * P, c, { from: 0.72, k: 1.25 * big, up: 0.75, seed });
    if (st >= 3) this.mark(SLASH, x, y, r * 0.8, r * 0.8, 0.36, 0xffffff, { from: 0.6, k: 0.2 + 0.25 * P, up: 0.9, wait: 0.05, seed });
    if (st >= 4) this.fence(x, y, r * 0.98, 0.7 + 0.35 * (st - 3), 0.42, c, { from: 0.55, k: 0.9 * big });
    for (let i = 0; i < sparks(26); i++) { const a = rnd(6.28), q = r * rnd(0.6, 1), v = 7 + 1.2 * st; this.bit(FLY, [x + Math.cos(a) * q, y + Math.sin(a) * q, rnd(0.4, 1.2)], [-Math.sin(a) * v + Math.cos(a) * 3, Math.cos(a) * v + Math.sin(a) * 3, rnd(0, 1 + st * 0.6)], rnd(0.25, 0.5), rnd(0.03, 0.045 + 0.008 * st), c, { wait: rnd(0.12), long: 1.5 }); }
  }
  // 밀침: 벽 조각 여섯이 바깥으로 달려 나간다 — 「벤다」가 아니라 「민다」로 읽히게. 단계가 오르면 벽이 높아지고 뒤따르는 벽이 는다
  push(x, y, r, c, st, P, big, sparks) {
    const h = 0.8 + st * 0.35, go = r * 0.7, seed = 0.1; this.mark(PUSH, x, y, r * 1.08, r * 1.08, 0.55, c, { k: 1.5 * big, seed }); if (st >= 4) this.mark(PUSH, x, y, r * 1.2, r * 1.2, 0.6, c, { k: big, seed, wait: 0.12 });
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.5, dx = Math.sin(a), dy = -Math.cos(a), at = [x + dx * r * 0.3, y + dy * r * 0.3], g = [dx * go, dy * go]; this.fence(at[0], at[1], r * 0.36, h, 0.4, c, { arc: 0.75, rot: a, go: g, from: 0.6, k: 1.5 * big }); if (st >= 3) this.fence(at[0], at[1], r * 0.3, h * 0.7, 0.4, 0xffffff, { arc: 0.6, rot: a, go: [g[0] * 0.92, g[1] * 0.92], from: 0.6, k: 0.3 + 0.3 * P, wait: 0.04 }); }
    this.spray(x, y, 0.4, sparks(30), r * 3.4, c, { up: 1.5 + st * 0.5, life: 0.5, size: 0.04 + 0.008 * st });
  }
  // 관통: 창끝이 뚫고 간다. 1단계는 좁은 줄, 단계가 오르면 창끝이 높아지고 뒤에 흰 창끝이 겹치며 지나간 줄이 바닥에 오래 탄다
  lance(f, c, extra, st, P, big, sparks) {
    const x = f.x, y = f.y, dx = f.tx - x, dy = f.ty - y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, w = Math.max(0.5, f.r || 1), a = Math.atan2(ux, -uy), thin = extra === '먼 곳', life = thin ? 0.32 : 0.42;
    this.mark(STRIPE, x + dx / 2, y + dy / 2, w, L / 2, life * 1.35, c, { rot: a + Math.PI, k: 1.7 * big });
    this.fence(x + ux, y + uy, w * 1.15, (thin ? 0.7 : 1.0) + 0.28 * st, life, c, { arc: 1.25, rot: a, go: [ux * (L - 1), uy * (L - 1)], from: 0.55, k: 1.9 * big }); if (st >= 2 && !thin || st >= 4) this.fence(x + ux, y + uy, w * 0.8, 0.7 + 0.18 * st, life, 0xffffff, { arc: 1.0, rot: a, go: [ux * (L - 1.6), uy * (L - 1.6)], from: 0.5, k: 0.3 + 0.35 * P, wait: 0.05 });
    if (st >= 4) { this.mark(STRIPE, x + dx / 2, y + dy / 2, w * 0.45, L / 2, life * 2.6, c, { rot: a + Math.PI, k: 0.9, wait: 0.12 }); this.fence(x + ux, y + uy, w * 1.5, 0.9 + 0.2 * st, life, c, { arc: 1.3, rot: a, go: [ux * (L - 2.2), uy * (L - 2.2)], from: 0.4, k: big, wait: 0.1 }); }
    for (let i = 0; i < sparks(22); i++) { const q = rnd(), s = rnd() < 0.5 ? 1 : -1; this.bit(FLY, [x + dx * q - uy * w * 0.8 * s, y + dy * q + ux * w * 0.8 * s, 0.3], [ux * 5 - uy * s * 3, uy * 5 + ux * s * 3, rnd(1, 3 + 0.4 * st)], rnd(0.3, 0.6), rnd(0.03, 0.05 + 0.008 * st), c, { wait: q * life * 0.8, long: 1.4 }); }
    this.mark(WAVE, f.tx, f.ty, w * 1.5, w * 1.5, 0.35, c, { from: 0.2, wait: life * 0.85, k: big }); if (extra === '이음' || extra === '표시') this.mark(SIGIL, f.tx, f.ty, w * 1.2, w * 1.2, 0.7, c, { wait: life * 0.7 });
  }
  // 이어치기(SKL-16): 저절로 한 번 더. 처음 것과 같은 모양이되 조금 넓고 옅다. 관통·장판은 그 자리에서 터진다
  echo(f, ctx) {
    const c = this.colorOf(f.id, ctx), st = f.stage || 3, P = (st - 1) / 4, big = 0.75 + 0.25 * P, sparks = (n) => Math.round(n * (0.4 + 0.5 * P)), extra = ctx?.skills[f.id]?.['부가'];
    if (f.shape === '밀침') return this.push(f.x, f.y, f.r, c, 2, 0.25, big, sparks);
    if (f.shape === '둘레' && !extra?.match(/단비|감염|씨앗/)) return this.sweep(f.x, f.y, f.r, c, 2, 0.25, big, sparks);
    this.bit(FLARE, [f.x, f.y, 0.8], [0, 0, 0], 0.22, f.r * 0.8, c); this.mark(WAVE, f.x, f.y, f.r * 1.1, f.r * 1.1, 0.42, c, { from: 0.12, k: 1.2 * big }); this.fence(f.x, f.y, f.r * 0.85, 1 + 0.3 * st, 0.36, c, { from: 0.15, k: 1.3 * big }); this.mark(GLOW, f.x, f.y, f.r * 1.2, f.r * 1.2, 0.35, c, { k: 0.8 });
    if (st >= 4) this.fence(f.x, f.y, 0.7, 3 + st * 0.5, 0.4, 0xffffff, { from: 0.8, k: 0.5 }); this.spray(f.x, f.y, 0.4, sparks(34), f.r * 3.2, c, { up: 4 + st, life: 0.55, size: 0.06 });
  }
  // 기본 공격: 손끝이 번쩍하고 빛 탄이 꼬리를 끌며 날아간다. 단계가 오르면 탄이 굵어지고, 4단계부터 양옆에 가는 탄이 따라붙는다
  shot(f, c) {
    const st = f.stage || 1, dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, d = Math.max(0.03, L / SHOT_V), p = [f.x + ux * 0.6, f.y + uy * 0.6, 1.15], v = [ux * L / d, uy * L / d, 0], w = (0.1 + 0.03 * st) * (f.fin ? 1.6 : 1);
    this.bit(LINE, p, v, d, w, c, { k: 1.6, long: 0.8 + 0.1 * st }); this.bit(LINE, p, v, d, w * 0.42, 0xffffff, { k: 1.8, long: 0.75 }); if (st >= 4) for (const s of [-1, 1]) this.bit(LINE, [p[0] - uy * 0.35 * s, p[1] + ux * 0.35 * s, 1.1], v, d, w * 0.45, c, { k: 1.2, long: 0.7 });
    this.bit(FLARE, p, [0, 0, 0], 0.1, (0.55 + 0.1 * st) * (f.fin ? 1.8 : 1), c, { k: 1.1 }); this.mark(GLOW, f.x + ux * 0.8, f.y + uy * 0.8, 1.8, 1.8, 0.16, c, { k: f.fin ? 1 : 0.5 });
    this.spray(p[0], p[1], 1.15, 2 + st * (f.fin ? 3 : 1), 7, c, { dir: Math.atan2(uy, ux), wide: 0.5, up: 1, life: 0.2, size: 0.03 }); this.lastShot = this.t; this.late = d;
  }
  // 마무리 한 방(SKL-16): 팔 계열마다 다르다. 날 = 칼바람이 뚫고 간다, 충격 = 맞은 자리를 내려찍는다, 사출 = 부채로 갈라진다, 장치 = 번개가 건너뛴다(줄은 view.js 가 긋는다)
  fin(f) {
    const c = FIN_COLOR[f.fam] || COLOR['기본 공격'], st = f.stage, P = (st - 1) / 4, dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, w = L / SHOT_V;
    if (f.fam === '날') {
      const [ex, ey] = f.to[0], D = Math.hypot(ex - f.x, ey - f.y) || 1, a = Math.atan2(ux, -uy), r = f.r * 1.15, go = [ux * (D - 1), uy * (D - 1)];
      this.fence(f.x + ux, f.y + uy, r, 0.7 + 0.2 * st, 0.3, c, { arc: 1.35, rot: a, go, from: 0.75, k: 1.6 + P }); this.fence(f.x + ux, f.y + uy, r * 0.8, 0.5 + 0.12 * st, 0.3, 0xffffff, { arc: 1.1, rot: a, go, from: 0.7, k: 0.35 + 0.3 * P }); this.mark(STRIPE, f.x + ux * D / 2, f.y + uy * D / 2, f.r * 0.8, D / 2, 0.36, c, { rot: a + Math.PI, k: 0.9 + 0.7 * P });
      if (st >= 4) this.fence(f.x + ux, f.y + uy, r * 1.3, 0.8 + 0.2 * st, 0.32, c, { arc: 1.35, rot: a, go: [go[0] * 0.85, go[1] * 0.85], from: 0.6, k: 1.2, wait: 0.07 });
    } else if (f.fam === '충격') {
      const W = { wait: w }; this.bit(FLARE, [f.tx, f.ty, 0.9], [0, 0, 0], 0.12, 1 + 0.18 * st, 0xffffff, { ...W, k: 0.7 }); this.mark(WAVE, f.tx, f.ty, f.r * 1.1, f.r * 1.1, 0.42, c, { from: 0.12, k: 1.3 + P, ...W }); this.fence(f.tx, f.ty, f.r * 0.85, 0.6 + 0.25 * st, 0.32, c, { from: 0.15, k: 1.2 + P, ...W });
      for (let i = 0; i < 2 + st; i++) { const a = i * 6.283 / (2 + st) + rnd(0.4), q = f.r * 0.55; this.mark(STRIPE, f.tx + Math.sin(a) * q, f.ty - Math.cos(a) * q, 0.16 + 0.04 * st, q, 0.5, c, { rot: a + Math.PI, k: 1.4, ...W }); }   // 바닥이 갈라진 금
      this.spray(f.tx, f.ty, 0.2, 8 + st * 5, f.r * 2.6, c, { up: 5 + st, life: 0.55, size: 0.05 + 0.01 * st, g: 16, ...W });
    } else if (f.fam === '장치') { for (const [x, y] of f.to) { this.bit(FLARE, [x, y, 1], [0, 0, 0], 0.2, 0.9 + 0.2 * st, c, { wait: w }); this.mark(WAVE, x, y, 1.1 + 0.15 * st, 1.1 + 0.15 * st, 0.3, c, { from: 0.2, wait: w, k: 0.9 + P }); this.spray(x, y, 1, 3 + st, 6, c, { up: 3, life: 0.3, size: 0.04, wait: w }); } }
    else for (const [x, y] of f.to) { const ax = x - f.x, ay = y - f.y, D = Math.hypot(ax, ay) || 1, d = Math.max(0.05, D / SHOT_V * 1.6), v = [ax / d, ay / d, 0], p = [f.x + ax / D * 0.6, f.y + ay / D * 0.6, 1.15]; this.bit(LINE, p, v, d, 0.12 + 0.02 * st, c, { k: 1.6 }); this.bit(LINE, p, v, d, 0.05 + 0.01 * st, 0xffffff, { k: 1.6, long: 0.7 }); this.bit(FLARE, [x, y, 1], [0, 0, 0], 0.16, 0.7 + 0.12 * st, c, { wait: d }); this.mark(STRIPE, f.x + ax / 2, f.y + ay / 2, 0.2 + 0.05 * st, D / 2, 0.34, c, { rot: Math.atan2(ax, -ay) + Math.PI, k: 1.1 + 0.8 * P }); }
  }
  // 기본 공격이 한 단계 달아오른 순간: 러너 발밑에서 고리 하나가 짧게 퍼진다(카드로 키운 순간보다 작게)
  warm(x, y, st) { const c = COLOR['기본 공격']; this.fence(x, y, 0.9, 2 + st * 0.6, 0.55, c, { from: 0.8, k: 1.1 }); this.mark(WAVE, x, y, 2.2 + st * 0.5, 2.2 + st * 0.5, 0.5, c, { from: 0.1 }); this.spray(x, y, 0.2, 10 + st * 4, 1.5, c, { r: 0.8, up: 6 + st, g: 4, life: 0.7, size: 0.05 }); }
  // 맞는 순간: 흰 심 → 색 불티가 때린 쪽으로 뿌려진다(본뜬 것: 하데스 — 맞은 그림이 때린 방향을 따른다). w = 탄·칼날이 닿기까지
  hit(f, dir, w = 0.02) {
    const c = ATTR[f.attr] ?? 0x8fe6ff, a = Math.atan2(dir[1], dir[0]); if ((this.hits = this.hitAt === this.t ? this.hits + 1 : 1) > 14) return; this.hitAt = this.t;
    const many = this.hits > 4, big = f.react || f.open || f.eff > 0, x = f.x - dir[0] * 0.25, y = f.y - dir[1] * 0.25;   // 한꺼번에 많이 맞으면 번쩍임을 줄인다(겹치면 하얗게 타서 몹이 안 보인다)
    if (!many || big) { this.bit(FLARE, [x, y, 1], [0, 0, 0], 0.09, big ? 1.5 : 1.0, 0xffffff, { wait: w, k: 0.9 }); this.bit(FLARE, [x, y, 1], [0, 0, 0], 0.2, big ? 2.1 : 1.35, c, { wait: w }); }
    this.spray(x, y, 1, big ? 18 : many ? 5 : 11, big ? 15 : 12, c, { dir: a, wide: 0.55, up: 3, life: 0.32, size: 0.06, wait: w }); if (!many) this.spray(x, y, 1, 4, 16, 0xffffff, { dir: a, wide: 0.3, up: 1.5, life: 0.18, size: 0.04, wait: w });
    if (big) this.mark(WAVE, f.x, f.y, 2, 2, 0.32, c, { from: 0.2, wait: w });
  }
  // 봉인: 날아가던 몸이 조각나 터지고(때린 쪽으로), 푸른 빛이 러너에게 모인다(마나가 차는 것을 보여 준다)
  seal(f, dir = [0, 0], w = 0) {
    const s = f.boss ? 3 : f.elite ? 2.2 : 1; if ((this.seals = this.sealAt === this.t ? this.seals + 1 : 1) > 16) return; this.sealAt = this.t;
    const q = 1 / Math.sqrt(this.seals), P = 0xff1fb4, W = { wait: w }, a = Math.atan2(dir[1], dir[0]), on = dir[0] || dir[1];
    this.bit(FLARE, [f.x, f.y, 0.9 * s], [0, 0, 0], 0.12, 1.6 * s, 0xffffff, { k: q, ...W }); this.bit(FLARE, [f.x, f.y, 0.9 * s], [0, 0, 0], 0.3, 2.1 * s, 0xff3cc4, { k: q, ...W }); this.mark(WAVE, f.x, f.y, 2.1 * s, 2.1 * s, 0.36, P, { from: 0.15, k: q, ...W }); this.mark(GLOW, f.x, f.y, 2.6 * s, 2.6 * s, 0.45, P, { k: 0.7 * q, ...W });
    this.spray(f.x, f.y, 0.8, 10 * s, 11, 0xff5a4a, { dir: on ? a : 0, wide: on ? 0.7 : Math.PI, up: 6, life: 0.55, size: 0.11, ...W }); this.spray(f.x, f.y, 0.7, 9 * s, 5 * s, P, { up: 8, life: 0.65, size: 0.08, ...W });
    if (s > 1) { this.fence(f.x, f.y, 1.6 * s, 4 * s, 0.7, P, { from: 0.3, ...W }); this.mark(WAVE, f.x, f.y, 3 * s, 3 * s, 0.7, 0xffffff, { from: 0.1, k: 0.7, ...W }); }
    for (let i = 0; i < 3 * s; i++) this.bit(HOME, [f.x, f.y, 0.8], [rnd(-6, 6), rnd(-6, 6), rnd(2, 6)], rnd(0.45, 0.75), 0.07, 0x5fd0ff, { wait: w + rnd(0.1), long: 1.2 });
  }
  burst(f) { const w = this.lastShot === this.t ? this.late : 0; this.mark(WAVE, f.x, f.y, f.r * 1.1, f.r * 1.1, 0.34, COLOR['기본 공격'], { from: 0.15, wait: w, k: 1.1 }); this.fence(f.x, f.y, f.r * 0.8, 1, 0.28, COLOR['기본 공격'], { from: 0.2, wait: w, k: 0.8 }); this.spray(f.x, f.y, 0.5, 10, f.r * 4, COLOR['기본 공격'], { up: 3, life: 0.35, wait: w }); }
  // 러너가 맞음(RSH-10): 붉은 충격과 조각. 때린 쪽에서 밀려오듯 튄다
  ouch(x, y, f) { const c = 0xff2a3c, a = f.x === undefined ? 0 : Math.atan2(y - f.y, x - f.x); this.bit(FLARE, [x, y, 1.1], [0, 0, 0], 0.12, 2, 0xffffff); this.bit(FLARE, [x, y, 1.1], [0, 0, 0], 0.26, 2.8, c); this.mark(WAVE, x, y, 2.4, 2.4, 0.35, c, { from: 0.2, k: 1.2 }); this.spray(x, y, 1.1, 22, 9, c, { dir: a, wide: 0.9, up: 4, life: 0.45, size: 0.07 }); }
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
  counter(f) { const c = 0x9fefff; this.bit(FLARE, [f.x, f.y, 1], [0, 0, 0], 0.22, 3.4, 0xffffff); this.mark(WAVE, f.x, f.y, f.r * 1.1, f.r * 1.1, 0.5, 0xffffff, { from: 0.1, k: 1.3 }); this.mark(SLASH, f.x, f.y, f.r, f.r, 0.55, c, { from: 0.6, k: 1.6, up: 0.8 }); this.fence(f.x, f.y, f.r * 0.95, 1.8, 0.5, c, { from: 0.15, k: 1.2 }); this.spray(f.x, f.y, 0.7, 46, f.r * 3, c, { up: 5, life: 0.6, size: 0.07 }); }
  // 과부하(EDG-02): 기둥이 서고 물결 셋이 방을 쓸고 지나간다. 켜져 있는 동안 발밑 무늬가 되풀이된다
  overload(f) { const c = 0xff4ad8; this.bit(FLARE, [f.x, f.y, 1.2], [0, 0, 0], 0.4, 6, c); this.fence(f.x, f.y, 0.9, 14, 1, c, { from: 0.9, k: 1.5 }); this.fence(f.x, f.y, 0.45, 16, 0.8, 0xffffff, { from: 0.9, k: 0.8 }); for (let i = 0; i < 3; i++) { const r = f.r * (0.7 + i * 0.2); this.mark(WAVE, f.x, f.y, r, r, 0.6, i ? c : 0xffffff, { from: 0.05, wait: i * 0.09, k: 1.3 }); this.fence(f.x, f.y, r, 2.6 - i * 0.5, 0.55, c, { from: 0.08, wait: i * 0.09 }); } this.spray(f.x, f.y, 0.8, 90, f.r * 3, c, { up: 9, life: 0.9, size: 0.09 }); this.spray(f.x, f.y, 0.8, 30, f.r * 2, 0xffffff, { up: 12, life: 0.7, size: 0.06 }); }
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
  // 남아 있는 장판: 매 장면 자리만 다시 적는다
  areas(list, ctx) {
    const n = Math.min(40, list.length), hot = this.t - (this.licked || 0) > 0.05; if (hot) this.licked = this.t; this.zone.g.instanceCount = n;
    for (let i = 0; i < n; i++) {
      const e = list[i], st = e.stage || 3, steam = e.kind === 'steam', c = steam ? 0xdfe8ff : e.attr ? ATTR[e.attr] : this.colorOf(e.id, ctx); this.zone.put({ iP: [e.x, (this.flat?.(e.x, e.y, 1) || 0) + 0.06, -e.y, 0], iS: [e.r, e.r, 1, steam ? GLOW : BURN], iC: [...this.rgb(c, steam ? 0.9 : 0.7 + 0.14 * st), e.follow ? 0.3 : Math.abs((e.x * 0.37 + e.y * 0.61) % 1)], iT: [this.t - 0.4, 1] }, i);
      if (hot && !steam && (n < 8 || (i + Math.round(this.t * 20)) % 4 === 0)) for (let q = 0; q < Math.ceil(st / 2); q++) { const a = rnd(6.28), r = e.r * rnd(0.7, 0.98); this.bit(FLY, [e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 0.1], [0, 0, rnd(2, 3 + st)], rnd(0.3, 0.55), rnd(0.035, 0.05 + 0.008 * st), c, { long: 1.6, g: 1 }); }   // 가장자리에서 불꽃이 솟아 「밟으면 아픈 바닥」으로 읽힌다
    }
  }
  update(dt, x, y, h) { this.t += dt; this.uni.uTime.value = this.t; this.uni.uRun.value.set(x, h + 1.1, -y); }
}
