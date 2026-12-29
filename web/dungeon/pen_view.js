// 가두기 그림(SKL-17) — 달린 자리에 남는 빛줄, 이을 수 있을 때의 점선, 닫힌 울타리와 그 안의 빛. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 어디를 두르고 있고, 어디까지 가면 이어지고, 몇이 갇히는지가 한눈에 보여야 노려서 가둘 수 있다.
// 색의 뜻: 빨강(적)·노랑(위험 예고)과 헷갈리지 않게 하늘색 하나만 쓴다. 이을 수 있으면 하얗게 밝아진다.
// 바뀌는 정보: 없음(보기 전용).
import * as THREE from 'three';
import { penTry, penLife, penHas } from './engine/pen.js';

const CYAN = 0x2fe0ff, N = 260, PENS = 3, Y = 0.09;
const V_ = `attribute vec2 aU; attribute float aK; varying vec2 vU; varying float vK; void main() { vU = aU; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// 줄: 가운데가 하얗게 타고 가장자리로 색이 번진다. uDash = 점선(이을 자리까지)
const LINE_F = `uniform vec3 uC; uniform float uTime, uDash; varying vec2 vU; varying float vK; void main() { float x = abs(vU.x), flow = 0.75 + 0.25 * sin(vU.y * 2.4 - uTime * 9.0), core = smoothstep(0.32, 0.05, x), glow = pow(max(0.0, 1.0 - x), 2.2), o = vK; if (uDash > 0.5) o *= step(0.42, fract(vU.y * 0.9 - uTime * 2.2)); gl_FragColor = vec4((uC * glow * 0.8 * flow + mix(uC, vec3(1.0), 0.6) * core * 0.8) * o, 1.0); }`;
// 울타리 벽: 아래가 밝고 위로 사라지는 빛살. vU.y = 높이 0~1
const WALL_F = `uniform vec3 uC; uniform float uTime; varying vec2 vU; varying float vK; void main() { float h = clamp(vU.y, 0.0, 0.999), bar = 0.55 + 0.45 * sin(vU.x * 9.0), up = 0.6 + 0.4 * sin(h * 16.0 - uTime * 12.0); gl_FragColor = vec4((uC * pow(1.0 - h, 1.7) * (0.45 + 0.55 * bar * up) + uC * smoothstep(0.12, 0.0, h) * 0.7) * vK, 1.0); }`;
const FILL_F = `uniform vec3 uC; uniform float uTime; varying vec2 vU; varying float vK; void main() { float g = smoothstep(0.93, 1.0, max(abs(sin(vU.x * 3.14159)), abs(sin(vU.y * 3.14159)))); gl_FragColor = vec4(uC * (0.10 + 0.34 * g) * vK, 1.0); }`;

export class PenView {
  constructor(scene) {
    this.uTime = { value: 0 }; const mat = (f, dash = 0) => new THREE.ShaderMaterial({ name: 'pen', uniforms: { uC: { value: new THREE.Color(CYAN) }, uTime: this.uTime, uDash: { value: dash } }, vertexShader: V_, fragmentShader: f, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const make = (n, f, dash, order) => { const g = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['aU', 2], ['aK', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setIndex(new THREE.BufferAttribute(new Uint16Array(n * 3), 1)); const m = new THREE.Mesh(g, mat(f, dash)); m.frustumCulled = false; m.visible = false; m.renderOrder = order; scene.add(m); return m; };
    this.line = make(N * 2, LINE_F, 0, 4); this.hint = make(4, LINE_F, 1, 4);
    this.pens = Array.from({ length: PENS }, () => ({ line: make(N * 2, LINE_F, 0, 4), wall: make(N * 2, WALL_F, 0, 5), fill: make(N, FILL_F, 0, 3), key: null }));
    this.fill = make(N, FILL_F, 0, 3); this.tick = -1; this.can = null;
  }
  // 띠 하나: P = [x, y, 밝기]. up 이면 높이 up 의 벽으로 세운다
  strip(m, P, w, { closed = false, up = 0 } = {}) {
    const g = m.geometry, p = g.attributes.position.array, u = g.attributes.aU.array, k = g.attributes.aK.array, ix = g.index.array, L = closed ? [...P, P[0]] : P, n = Math.min(L.length, N); let far = 0;
    for (let i = 0; i < n; i++) {
      const [x, y, b = 1] = L[i], A = L[Math.max(0, i - 1)], B = L[Math.min(n - 1, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; if (i) far += Math.hypot(x - L[i - 1][0], y - L[i - 1][1]);
      for (const s of [0, 1]) { const j = i * 2 + s, q = up ? 0 : (s * 2 - 1) * w; p.set([x - dy / l * q, up ? s * up + 0.05 : Y, -(y + dx / l * q)], j * 3); u.set(up ? [far, s] : [s * 2 - 1, far], j * 2); k[j] = b; }
      if (i) ix.set([i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1], (i - 1) * 6);
    }
    this.done(m, Math.max(0, n - 1) * 6);
  }
  area(m, P, b) {
    const g = m.geometry, L = P.slice(0, N), v = L.map(([x, y]) => new THREE.Vector2(x, y)), T = THREE.ShapeUtils.triangulateShape(v, []);
    L.forEach(([x, y], i) => { g.attributes.position.array.set([x, 0.07, -y], i * 3); g.attributes.aU.array.set([x, y], i * 2); g.attributes.aK.array[i] = b; }); T.forEach((t, i) => g.index.array.set(t, i * 3)); this.done(m, T.length * 3);
  }
  done(m, n) { const g = m.geometry; for (const k of ['position', 'aU', 'aK']) g.attributes[k].needsUpdate = true; g.index.needsUpdate = true; g.setDrawRange(0, n); m.visible = n > 0; }
  // x, y = 그려지는 러너 자리(틱 사이를 이은 값)
  update(s, ctx, x, y, dt) {
    this.uTime.value += dt; const run = s?.run, on = run?.pens && run.phase !== 'loot' && !run.dead;
    if (!on) { for (const m of [this.line, this.hint, this.fill, ...this.pens.flatMap((q) => [q.line, q.wall, q.fill])]) m.visible = false; this.can = null; return; }
    const L = run.line, life = penLife(s, ctx) / ctx.dt;
    if (this.tick !== s.t) { this.tick = s.t; this.can = run.rest > 0 ? null : penTry(s, ctx, 6); }
    const can = this.can;
    if (L.length > 1) { const hot = can ? 1.5 : 0.85; this.strip(this.line, [...L.map(([a, b, t]) => [a, b, Math.min(1, (life - (run.time - t)) / (life * 0.35)) * hot]), [x, y, hot]].map((q) => (q[2] < 0 ? [q[0], q[1], 0] : q)), can ? 0.42 : 0.3); } else this.line.visible = false;
    if (can) { const [ax, ay] = can.pts[0], d = Math.hypot(ax - x, ay - y); if (d > 0.3) this.strip(this.hint, [[x, y, 1.6], [ax, ay, 1.6]], 0.3); else this.hint.visible = false; this.area(this.fill, [...can.pts.slice(0, -1), [x, y]], 0.55); } else this.hint.visible = this.fill.visible = false;
    this.pens.forEach((q, i) => {
      const p = run.pens[i]; if (!p) { q.line.visible = q.wall.visible = q.fill.visible = false; q.key = null; return; }
      const held = p.t < p.hold, left = Math.min(1, (p.end - p.t) / 8), pull = penHas(s, '모으기') ? Math.min(1, p.t * ctx.dt / 0.45) * 0.12 : 0, P = p.pts.map(([a, b]) => [a + (p.x - a) * pull, b + (p.y - b) * pull, left]);
      this.strip(q.line, P, 0.34, { closed: true }); this.strip(q.wall, P, 0, { closed: true, up: held ? 1.7 : 0.9 }); if (held) this.area(q.fill, P, Math.max(0.35, 1.7 - p.t * 0.12)); else q.fill.visible = false;
    });
  }
}
