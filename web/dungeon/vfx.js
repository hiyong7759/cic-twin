// 싸움 효과(VFX) — 스킬을 쓰고, 맞히고, 봉인하는 순간의 빛을 그린다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 스킬이 옅은 원 하나로만 보여 쓰는 맛이 없었다(사용자 2026-12-23 "스킬 같은 이펙트 효과가 없으니까 쓰는 맛도 안 나고").
//   그래서 스킬 모양마다 다른 그림을 준다 — 둘레: 칼바람이 한 바퀴, 관통: 초승달 물결이 줄을 그으며 나감, 장판: 도는 무늬, 밀침: 빛 벽이 밀려 나감.
// 색의 뜻: 빨강(적)·노랑(위험 예고)은 러너의 스킬에 쓰지 않는다. 화면은 흔들지 않는다(사용자 2026-12-22 "왜 이렇게 흔들려").
// 방법: 바닥 그림·빛 벽·불티를 한 벌씩만 두고, 켜는 순간 자리·색·시작 시각만 적어 넣는다. 움직임은 그래픽 장치가 시각으로 계산하므로 수가 늘어도 셈이 늘지 않는다.
// 바뀌는 정보: 없음(보기 전용). 무작위는 불티가 튀는 쪽에만 쓴다.
import * as THREE from 'three';

export const COLOR = { '기본 공격': 0x3fe6ff, 휩쓸기: 0x08b8ff, 파동: 0x8c4dff, 잔상: 0xff1fb4, 반격막: 0x1fffb0, 덮어쓰기: 0xffffff };
const BY_EXTRA = { 단비: 0x1f7bff, 감염: 0x38ff2a, 따라붙음: 0xff4ad8, 이음: 0x9a4bff, '먼 곳': 0x8fd4ff, 표시: 0x12e0ff, 막: 0x1fffb0, 씨앗: 0x8cff1f, 곪음: 0x12ff80 };
const ATTR = { 전기: 0x2fc8ff, 물: 0x2a6cff, 열: 0xff7a1f, 바이러스: 0x44ff30 };
const WAVE = 0, SLASH = 1, SIGIL = 3, GLOW = 4, STRIPE = 5, RAIN = 6;                // 바닥 그림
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
  else if (kind == 1) { float head = (1.0 - pow(1.0 - k, 2.2)) * 6.9 + vC.a * 6.28;
    for (int i = 0; i < 2; i++) { float back = mod(head + float(i) * 3.1416 - a, 6.28318) / 6.28318, t = pow(max(0.0, 1.0 - back * 1.6), 1.8), body = smoothstep(0.22, 0.80, r) * smoothstep(1.0, 0.93, r), n = h(floor(r * 38.0)); o += body * t * (0.45 + 0.75 * n); hot += smoothstep(0.62, 0.90, r) * smoothstep(0.98, 0.91, r) * pow(max(0.0, 1.0 - back * 2.6), 2.4); }
    float f = 1.0 - smoothstep(0.55, 1.0, k); o *= f; hot *= f * 1.4; o += pow(max(0.0, 1.0 - r), 2.0) * 0.25 * out1; }
  else if (kind == 3) { float t = uTime, sw = a + r * 3.2 - t * 1.5, n = vn(vec2(cos(sw), sin(sw)) * 2.6 + r * 2.0 + t * 0.35), n2 = vn(vP * 6.5 - t * 0.8), arm = pow(0.5 + 0.5 * sin(sw * 3.0), 3.0);   // 장판: 소용돌이치는 전류. 전에는 세모와 눈금이 그려진 납작한 표지판 같았다
    float rim = smoothstep(0.80, 0.965, r) * smoothstep(1.0, 0.975, r); o = rim * (0.45 + 0.9 * n) + arm * smoothstep(0.15, 0.75, r) * n * 0.75 + 0.22 * n2 * n2 + 0.06; hot = smoothstep(0.945, 0.965, r) * smoothstep(0.99, 0.97, r) * (0.25 + 0.75 * n) + pow(arm * n, 4.0) * 0.6; float f = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.75, 1.0, k)); float open = mix(0.3, 1.0, smoothstep(0.2, 0.9, r)); o *= f * 0.62 * open; hot *= f * 0.55 * open; }   // 가운데는 비운다: 러너가 제 장판 안에 서면 빛에 묻혔다

  else if (kind == 4) { o = pow(max(0.0, 1.0 - r), 1.8) * out1 * out1; }
  else if (kind == 5) { float u = 0.5 - vP.y * 0.5, x = abs(vP.x), head = k * 1.5, d = head - u, t = step(0.0, d) * exp(-d * 3.4), n = vn(vec2(vP.x * 5.0, u * vL * 0.9 - uTime * 9.0)), fl = vn(vec2(vP.x * 11.0, u * vL * 0.35 - uTime * 5.0));   // 뚫고 나간 자국: 가운데가 하얗게 타고 가장자리는 찢긴 불길
    float body = smoothstep(1.0, 0.35, x + 0.5 * n); o = t * (body * (0.55 + 0.9 * fl)); hot = t * smoothstep(0.34, 0.0, x + 0.18 * n) * 0.9 + step(0.0, d) * exp(-d * 24.0) * (1.0 - x * x); float f = 1.0 - smoothstep(0.55, 1.0, k); o *= f; hot *= f * f; }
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
  skill(f, ctx) {
    const c = this.colorOf(f.id, ctx), extra = ctx?.skills[f.id]?.['부가'], x = f.x, y = f.y, big = f.ult ? 1.5 : 1;
    if (f.id === '기본 공격') return this.shot(f, c);
    if (f.ult) { this.mark(WAVE, x, y, (f.r || 4) * 1.4, (f.r || 4) * 1.4, 0.7, 0xffffff, { from: 0.1, k: 0.8 }); this.fence(x, y, 1.2, 6, 0.5, c, { from: 0.7, k: 1.2 }); this.spray(x, y, 0.5, 26, 9, c, { up: 9, life: 0.8, size: 0.07 }); }   // 궁극: 빛 기둥 + 하얀 고리
    this.mark(GLOW, x, y, 2.4, 2.4, 0.3, c, { k: 0.8 });
    if (f.shape === '관통') {
      const dx = f.tx - x, dy = f.ty - y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, w = Math.max(0.7, f.r || 1), a = Math.atan2(ux, -uy), thin = extra === '먼 곳', life = thin ? 0.32 : 0.42;
      this.mark(STRIPE, x + dx / 2, y + dy / 2, w, L / 2, life * 1.35, c, { rot: a + Math.PI, k: 1.7 * big });
      this.fence(x + ux, y + uy, w * 1.15, thin ? 1.1 : 1.9, life, c, { arc: 1.25, rot: a, go: [ux * (L - 1), uy * (L - 1)], from: 0.55, k: 1.9 * big }); if (!thin) this.fence(x + ux, y + uy, w * 0.8, 1.2, life, 0xffffff, { arc: 1.0, rot: a, go: [ux * (L - 1.6), uy * (L - 1.6)], from: 0.5, k: 0.5, wait: 0.05 });
      for (let i = 0; i < 22; i++) { const q = rnd(), s = rnd() < 0.5 ? 1 : -1; this.bit(FLY, [x + dx * q - uy * w * 0.8 * s, y + dy * q + ux * w * 0.8 * s, 0.3], [ux * 5 - uy * s * 3, uy * 5 + ux * s * 3, rnd(1, 4)], rnd(0.3, 0.6), rnd(0.03, 0.07), c, { wait: q * life * 0.8, long: 1.4 }); }
      this.mark(WAVE, f.tx, f.ty, w * 1.5, w * 1.5, 0.35, c, { from: 0.2, wait: life * 0.85 }); if (extra === '이음' || extra === '표시') this.mark(SIGIL, f.tx, f.ty, w * 1.2, w * 1.2, 0.7, c, { wait: life * 0.7 });
    } else if (f.shape === '장판') {
      this.mark(WAVE, x, y, f.r * 1.25, f.r * 1.25, 0.45, c, { from: 0.1 }); this.fence(x, y, f.r * 0.96, 1.5, 0.5, c, { from: 0.85 }); this.spray(x, y, 0.1, 24, 1.5, c, { r: f.r * 0.9, up: 6, life: 0.7 });
    } else if (f.shape === '밀침') {
      this.fence(x, y, f.r, 2.2, 0.45, c, { from: 0.12, k: 1.2 * big }); this.fence(x, y, f.r * 0.8, 1.3, 0.45, 0xffffff, { from: 0.1, k: 0.45, wait: 0.06 });
      this.mark(WAVE, x, y, f.r * 1.08, f.r * 1.08, 0.5, c, { from: 0.12, k: 1.2 }); this.mark(WAVE, x, y, f.r * 0.8, f.r * 0.8, 0.5, c, { from: 0.1, wait: 0.09, k: 0.7 }); this.spray(x, y, 0.4, 30, f.r * 3.4, c, { up: 2.5, life: 0.5 });
    } else if (f.shape === '둘레') {
      if (extra === '단비') { this.mark(RAIN, x, y, f.r, f.r, 0.9, c); for (let i = 0; i < 34; i++) { const a = rnd(6.28), q = Math.sqrt(rnd()) * f.r; this.bit(LINE, [x + Math.cos(a) * q, y + Math.sin(a) * q, 6], [0, 0, -24], 0.25, 0.035, c, { wait: rnd(0.55), long: 1.6 }); } }
      else if (extra === '감염' || extra === '씨앗') { this.mark(RAIN, x, y, f.r, f.r, 0.8, c); this.mark(WAVE, x, y, f.r, f.r, 0.5, c, { from: 0.1 }); this.spray(x, y, 0.2, 34, 1.2, c, { r: f.r * 0.6, up: 4, g: -2, life: 0.9, size: 0.08 }); }
      else {   // 휩쓸기: 두 칼날이 한 바퀴 돌고, 끝에 고리가 퍼진다
        this.mark(SLASH, x, y, f.r * 1.06, f.r * 1.06, 0.42, c, { from: 0.72, k: 1.25 * big, up: 0.75 }); this.mark(SLASH, x, y, f.r * 0.8, f.r * 0.8, 0.36, 0xffffff, { from: 0.6, k: 0.35, up: 0.9, wait: 0.05 }); this.mark(WAVE, x, y, f.r * 1.1, f.r * 1.1, 0.4, c, { from: 0.3, wait: 0.1, k: 0.8 });
        for (let i = 0; i < 26; i++) { const a = rnd(6.28), q = f.r * rnd(0.6, 1); this.bit(FLY, [x + Math.cos(a) * q, y + Math.sin(a) * q, rnd(0.4, 1.2)], [-Math.sin(a) * 9 + Math.cos(a) * 3, Math.cos(a) * 9 + Math.sin(a) * 3, rnd(0, 2)], rnd(0.25, 0.5), rnd(0.03, 0.06), c, { wait: rnd(0.12), long: 1.5 }); }
      }
    } else { this.mark(WAVE, x, y, 5, 5, 0.6, c, { from: 0.1 }); this.fence(x, y, 1, 7, 0.6, c, { from: 0.8 }); this.spray(x, y, 0.5, 30, 6, c, { up: 8, life: 0.8 }); }
  }
  shot(f, c) {   // 기본 공격: 손끝이 번쩍하고 빛 탄이 꼬리를 끌며 날아간다
    const dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, d = Math.max(0.03, L / SHOT_V), p = [f.x + ux * 0.6, f.y + uy * 0.6, 1.15], v = [ux * L / d, uy * L / d, 0];
    this.bit(LINE, p, v, d, 0.19, c, { k: 1.6, long: 1.0 }); this.bit(LINE, p, v, d, 0.08, 0xffffff, { k: 1.8, long: 0.75 }); this.bit(FLARE, p, [0, 0, 0], 0.1, 0.8, c, { k: 1.1 }); this.mark(GLOW, f.x + ux * 0.8, f.y + uy * 0.8, 1.8, 1.8, 0.16, c, { k: 0.5 });
    this.spray(p[0], p[1], 1.15, 4, 7, c, { dir: Math.atan2(uy, ux), wide: 0.5, up: 1, life: 0.2, size: 0.03 }); this.lastShot = this.t; this.late = d;
  }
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
  pack(f) { this.mark(GLOW, f.x, f.y, 4, 4, 0.7, 0xff7a2a, { k: 0.9 }); this.spray(f.x, f.y, 0.4, 14, 5, 0xff7a2a, { up: 5, life: 0.6 }); }   // 문에서 한 떼가 들어온다
  weak(f) { this.bit(FLARE, [f.x, f.y, 0.9], [0, 0, 0], 0.22, 1.5, 0xffffff); this.spray(f.x, f.y, 0.8, 8, 6, 0xffffff, { up: 4, life: 0.4 }); }
  // 스킬을 키운 순간: 러너를 감싸고 솟는 빛
  grow(x, y, c) { this.fence(x, y, 1.1, 7, 0.8, c, { from: 0.75, k: 1.2 }); this.fence(x, y, 5, 1.6, 0.6, c, { from: 0.1 }); this.mark(SIGIL, x, y, 3.2, 3.2, 1.2, c); this.mark(WAVE, x, y, 6.5, 6.5, 0.7, c, { from: 0.08 }); this.spray(x, y, 0.2, 40, 2, c, { r: 1.2, up: 9, g: 3, life: 1, size: 0.07 }); }
  // 보상 상자: 내려앉기 → 빛을 빨아들이기 → 터지며 빛 기둥과 조각이 솟았다가 러너에게 모인다. c = 가장 좋은 보상의 색
  land(x, y) { const c = 0xffb43a; this.mark(WAVE, x, y, 5, 5, 0.6, c, { from: 0.15, k: 1.2 }); this.mark(GLOW, x, y, 3.5, 3.5, 0.5, c); this.fence(x, y, 2.6, 1.1, 0.4, c, { from: 0.4 }); this.spray(x, y, 0.15, 36, 9, c, { up: 3, life: 0.6, size: 0.07, r: 0.8 }); }
  found(x, y) { const c = 0xffc04a; this.bit(FLARE, [x, y, 0.6], [0, 0, 0], 0.35, 2.2, c); this.mark(WAVE, x, y, 2.6, 2.6, 0.5, c, { from: 0.1 }); this.fence(x, y, 0.35, 1.3, 0.6, c, { from: 0.9 }); this.spray(x, y, 0.5, 26, 3, c, { up: 7, life: 0.8, size: 0.06, g: 12 }); }   // 건물 안 상자가 열린다
  gather(x, y, c) { for (let i = 0; i < 4; i++) { const a = rnd(6.28), r = rnd(2.5, 4.5), z = rnd(0.2, 3), T = rnd(0.25, 0.4); this.bit(LINE, [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [-Math.cos(a) * r / T, -Math.sin(a) * r / T, (0.6 - z) / T], T, 0.04, c, { long: 1.6 }); } }
  jackpot(x, y, c) {
    this.bit(FLARE, [x, y, 1], [0, 0, 0], 0.5, 5, c); this.fence(x, y, 0.75, 16, 1.7, c, { from: 0.9, k: 1.5 }); this.fence(x, y, 0.4, 18, 1.3, 0xffffff, { from: 0.9, k: 0.5 });
    for (let i = 0; i < 3; i++) this.mark(WAVE, x, y, 5 + i * 2.5, 5 + i * 2.5, 0.8, c, { from: 0.05, wait: i * 0.13, k: 0.75 }); this.mark(SIGIL, x, y, 3.4, 3.4, 2.2, c); this.fence(x, y, 6, 1.8, 0.6, c, { from: 0.1 });
    this.spray(x, y, 0.8, 90, 6, c, { up: 15, life: 1.5, size: 0.09, g: 13 }); this.spray(x, y, 0.8, 50, 4.5, 0xffc04a, { up: 12, life: 1.6, size: 0.08, g: 12 }); this.spray(x, y, 0.8, 24, 9, 0xffffff, { up: 9, life: 0.7, size: 0.05 });
    for (let i = 0; i < 26; i++) this.bit(HOME, [x, y, 1], [rnd(-5, 5), rnd(-5, 5), rnd(5, 11)], rnd(0.9, 1.5), 0.1, i % 2 ? c : 0xffc04a, { wait: 0.25 + rnd(0.4), long: 1.3 });
  }
  // 남아 있는 장판: 매 장면 자리만 다시 적는다
  areas(list, ctx) { const n = Math.min(40, list.length); this.zone.g.instanceCount = n; for (let i = 0; i < n; i++) { const e = list[i], c = e.kind === 'steam' ? 0xdfe8ff : e.attr ? ATTR[e.attr] : this.colorOf(e.id, ctx); this.zone.put({ iP: [e.x, (this.flat?.(e.x, e.y, 1) || 0) + 0.06, -e.y, 0], iS: [e.r, e.r, 1, e.kind === 'steam' ? GLOW : SIGIL], iC: [...this.rgb(c, 0.9), 0], iT: [this.t - 0.4, 1] }, i); } }
  update(dt, x, y, h) { this.t += dt; this.uni.uTime.value = this.t; this.uni.uRun.value.set(x, h + 1.1, -y); }
}
