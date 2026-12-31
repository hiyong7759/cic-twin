// 알갱이(보기 전용) — 이펙트는 모두 아주 작은 알갱이를 되풀이해 놓아 만든다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 빛 덩어리도, 큰 입체 조각도 화면을 덮어 과하고 거칠어 보였다
//   (사용자 2026-12-31 "너무 커. 아직도. 입자 크기를 줄여. 하나의 입자 크기를 줄이고 그거를 반복하는 패턴으로 조금 더 많이 … 처음부터 다시 만들어. 기존 거 다 버려", "그리고 아직도 너무 과해").
//   그래서 그리는 수단을 이것 하나만 둔다. 큰 면·빛 번짐·바닥 그림이 없으니 화면을 덮을 수 없다. 화려함은 크기나 밝기가 아니라 알갱이의 수와 무늬로 낸다.
// 방법: 알갱이마다 자리·빠르기·시작 시각만 한 번 적는다. 움직임은 그래픽 장치가 시각으로 셈하므로 수가 많아도 느려지지 않는다. 가장 오래된 자리를 덮어쓴다.
// 바뀌는 정보: 없음
import * as THREE from 'three';

export const GRAIN = 0.05;      // 알갱이 하나의 지름(m). 러너 키의 약 1/36
const MAX_PX = 3;             // 화면에서 이보다 커지지 않는다(높이 1080 기준 점 수). 가까이 와도 덩어리로 보이지 않게
const VS = `attribute vec4 aP, aV, aC, aO, aM; uniform float uTime, uPx, uMax; uniform vec3 uRun; varying vec4 vC;
float h1(float n) { return fract(sin(n * 91.345) * 47453.5); }
void main() { float t = uTime - aP.w, k = t / aV.w; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float seed = h1(float(gl_VertexID) * 0.0137), md = aM.w; bool stick = md > 3.5; if (stick) md -= 4.0;
  float f = aM.x > 0.0 ? (1.0 - exp(-aM.x * t)) / aM.x : t, a = aO.w * f, c = cos(a), s = sin(a); vec3 q = aP.xyz + aV.xyz * f; q.y -= 0.5 * aM.y * t * t;
  vec3 r3 = vec3(h1(seed * 13.0), h1(seed * 29.0), h1(seed * 47.0)) - 0.5;
  if (md > 1.5) { float e = 1.0 - smoothstep(0.0, 0.28, k), x = smoothstep(0.62, 1.0, k); q += r3 * aM.z * 2.0 * e + (r3 + vec3(0.0, 0.7, 0.0)) * aM.z * x; }   // 흩어져 있다가 모여 모양이 되고 다시 흩어진다
  else q += aM.z * vec3(sin(t * 9.0 + seed * 40.0), sin(t * 7.0 + seed * 71.0), cos(t * 8.0 + seed * 23.0)) * min(1.0, t * 5.0);
  q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); vec3 p = aO.xyz + q; if (stick) p.xz += uRun.xz; if (aM.y > 0.0) p.y = max(p.y, uRun.y - 1.07);
  if (md > 0.5 && md < 1.5) p = mix(p, uRun, k * k);                                                                                                         // 러너에게 모인다
  vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
  float on = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.5, 1.0, k)), px = aC.w * uPx / -v.z; gl_PointSize = clamp(px * (0.75 + 0.5 * seed), 1.5, uMax) * (0.55 + 0.45 * on);
  float L = length(q), side = L > 0.05 ? 0.72 + 0.28 * dot(q / L, normalize(vec3(-0.45, 0.8, 0.4))) : 1.0;                                                     // 모양의 밝은 쪽과 그늘진 쪽: 알갱이로 만든 것도 덩어리로 보이게
  vC = vec4(aC.rgb * side * (0.7 + 0.6 * h1(seed * 5.0)), on * min(1.0, px * 0.8)); }`;
const FS = `uniform float uDim; varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.55, d) * vC.a; if (a < 0.02) discard; gl_FragColor = vec4(vC.rgb * a * mix(1.0, uDim, 0.6), a * 0.8); }`;   // 빛을 더하지 않고 덮는다: 겹쳐도 하얗게 타지 않는다
const KEYS = { aP: 0, aV: 1, aC: 2, aO: 3, aM: 4 };

export class Grains {
  constructor(scene, uni, n = 90000) {
    this.n = n; this.i = 0; this.lo = 0; this.cnt = 0; this.till = 0; this.col = new THREE.Color(); this.q = {}; this.rep = 3; const g = this.g = new THREE.BufferGeometry(); this.a = {};
    for (const k in KEYS) { const at = this.a[k] = new THREE.BufferAttribute(new Float32Array(n * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); } for (let i = 0; i < n; i++) { this.a.aP.setW(i, -99); this.a.aV.setW(i, 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); Object.assign(uni, { uPx: { value: 800 }, uMax: { value: 3 } });
    const m = this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ name: 'grains', uniforms: uni, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
    m.onBeforeRender = (r, s, cam) => { const h = r.getRenderTarget()?.height || r.domElement.height; uni.uPx.value = cam.projectionMatrix.elements[5] * h * 0.5; uni.uMax.value = Math.max(1.6, MAX_PX * h / 1080); };
  }
  // 알갱이 n 개를 놓는다. base = 모두에 같은 값, fn(q, i, u) 이 하나하나의 자리(x 동, y 북, h 높이)와 빠르기(vx vy vh)를 정한다. u = 0~1
  //   c 색, k 밝기, s 크기 배, life 초, wait 늦게 켜기, g 떨어지는 힘, drag 멈추는 힘, wob 흔들림(mode 2 에서는 흩어지는 폭), rep 되풀이(같은 길을 조금씩 어긋나 뒤따르는 알갱이 수. 두께와 결을 만든다), spin 가운데(cx cy ch)를 도는 빠르기, mode 0 그냥 1 러너에게 2 모였다 흩어지기, stick 러너를 따라감
  many(n, base, fn) {
    n = Math.min(Math.round(n), 4000); const rep = Math.max(1, Math.round(base.rep ?? this.rep)), J = base.jit ?? 0.045; const q = this.q, A = this.a, P = A.aP.array, V = A.aV.array, K = A.aC.array, O = A.aO.array, M = A.aM.array, t0 = this.t;
    let last = null, r = 0, gg = 0, b = 0;
    for (let i = 0; i < n; i++) {
      q.x = base.cx ?? 0; q.y = base.cy ?? 0; q.h = base.ch ?? 0; q.vx = q.vy = q.vh = 0; q.wait = base.wait ?? 0; q.life = base.life ?? 0.4; q.s = base.s ?? 1; q.k = base.k ?? 1; q.c = base.c ?? 0xffffff; q.off = false; fn(q, i, n > 1 ? i / (n - 1) : 0); if (q.off) continue;
      if (q.c !== last) { last = q.c; const c = this.col.setHex(q.c); r = c.r; gg = c.g; b = c.b; } for (let e = 0; e < rep; e++) { const j = this.i * 4, w = e ? J * (0.6 + e * 0.35) : 0, dim = q.k * (1.15 - e * 0.13), late = q.wait + e * 0.007, cx = base.cx ?? q.x, cy = base.cy ?? q.y, ch = base.ch ?? 0, z = this.floor || 0; this.i = (this.i + 1) % this.n; this.cnt++;
      P[j] = q.x - cx + (Math.random() - 0.5) * w * 2; P[j + 1] = q.h - ch + (Math.random() - 0.5) * w * 2; P[j + 2] = -(q.y - cy) + (Math.random() - 0.5) * w * 2; P[j + 3] = t0 + late; V[j] = q.vx; V[j + 1] = q.vh; V[j + 2] = -q.vy; V[j + 3] = q.life; K[j] = r * dim; K[j + 1] = gg * dim; K[j + 2] = b * dim; K[j + 3] = GRAIN * q.s;
      O[j] = cx; O[j + 1] = ch + z; O[j + 2] = -cy; O[j + 3] = base.spin ?? 0; M[j] = base.drag ?? 0; M[j + 1] = base.g ?? 0; M[j + 2] = base.wob ?? 0; M[j + 3] = (base.mode ?? 0) + (base.stick ? 4 : 0); const end = t0 + late + q.life; if (end > this.till) this.till = end; }
    }
  }
  // 이번 장면에 새로 적은 만큼만 그래픽 장치로 보낸다. 켜진 것이 없으면 그리지 않는다
  update(t) {
    this.mesh.visible = this.till > t; if (this.cnt) { const n = Math.min(this.cnt, this.n), hi = this.lo + n; for (const k in this.a) { const at = this.a[k]; if (hi <= this.n) at.addUpdateRange(this.lo * 4, n * 4); else { at.addUpdateRange(this.lo * 4, (this.n - this.lo) * 4); at.addUpdateRange(0, (hi - this.n) * 4); } at.needsUpdate = true; } } this.lo = this.i; this.cnt = 0; this.t = t;
  }
}
