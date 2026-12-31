// 입체 조각(보기 전용) — 이펙트에 쓰는 칼날·송곳·네모·고리·사람 모양 같은 덩어리를 찍어 낸다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 이펙트가 거의 다 바닥을 밝히는 그림이라 납작하고, 모양이 같으니 색을 빼면 무슨 스킬인지 알 수 없었다
//   (사용자 2026-12-31 "지금 대부분이 바닥만 이렇게 밝게 하는 스타일인데 그런 모양 말고 입체적으로 보여야 되고", "그냥 무조건 동그랗고 크고 … 광량이 크고 이런 게 아니라 다양한 그 스킬의 형태에 따라서 달라야지").
//   그래서 빛이 아니라 면과 그늘이 있는 덩어리로 그린다. 앞뒤가 가려지고, 한쪽이 어둡고, 굴러가고 떨어진다.
// 방법: 모양마다 한 벌씩 두고, 켜는 순간 자리·빠르기·도는 각·시작 시각만 적어 넣는다. 움직임은 그래픽 장치가 시각으로 계산한다(vfx.js 와 같다). 켜진 것이 없는 모양은 그리지 않는다.
// 바뀌는 정보: 없음
import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
// 도형 여럿을 하나로 합친다. 면마다 밝기가 갈리게 꼭짓점을 나누어 둔다. parts = [도형, 자리, 도는 각, 크기]
function join(...parts) {
  const L = []; for (const [g0, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), new THREE.Vector3(...s)); const a = g.attributes.position.clone().applyMatrix4(M); L.push(a.array); }
  const out = new Float32Array(L.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of L) { out.set(a, i); i += a.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cone = (n = 4) => new THREE.ConeGeometry(0.5, 1, n).translate(0, 0.5, 0), ball = (d = 1) => new THREE.IcosahedronGeometry(1, d), rod = (r0, r1, n = 6) => new THREE.CylinderGeometry(r0, r1, 1, n);
// 초승달 칼날: 바깥 반지름 1, 양 끝이 뾰족하고 가운데가 두껍다. 앞(+Z)을 가운데로 놓는다
function blade(half = 1.05, w = 0.34, h = 0.1, n = 14) {
  const P = [], pt = (i) => { const k = i / n * 2 - 1, a = k * half, t = Math.pow(1 - k * k, 0.7), at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]; return [at(1, 0), at(1 - w * t * 0.45, h * t), at(1 - w * t, 0), at(1 - w * t * 0.45, -h * t)]; };
  for (let i = 0; i < n; i++) { const a = pt(i), b = pt(i + 1); for (let j = 0; j < 4; j++) { const c = (j + 1) % 4; P.push(...a[j], ...b[j], ...b[c], ...a[j], ...b[c], ...a[c]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.computeVertexNormals(); return g;
}
const bars = (W, H, xs, ys, t = 0.05) => join(...xs.map((x) => [box(t, H, t), [x, 0, 0]]), ...ys.map((y) => [box(W, t, t), [0, y, 0]]));
const corner = () => { const L = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) L.push([box(0.42, 0.07, 0.07), [x * 0.79, y, z]], [box(0.07, 0.42, 0.07), [x, y * 0.79, z]], [box(0.07, 0.07, 0.42), [x, y, z * 0.79]]); return join(...L); };
// 이름: [도형, 한꺼번에 둘 수 있는 수]. 앞은 +Z, 솟는 것은 바닥이 y=0
const KIND = {
  orb: [() => join([ball(2)]), 90], blade: [() => blade(), 40], spike: [() => join([cone(4)]), 220], cube: [() => join([box(1, 1, 1)]), 240], bar: [() => join([box(1, 1, 1), [0, 0.5, 0]]), 120],
  shard: [() => join([new THREE.OctahedronGeometry(0.5), [0, 0, 0], [0, 0, 0], [0.5, 0.5, 2]]), 220], rock: [() => { const g = new THREE.DodecahedronGeometry(0.5); return join([g, [0, 0, 0], [0.3, 0.2, 0], [1, 0.75, 1.2]]); }, 160],
  hoop: [() => join([new THREE.TorusGeometry(1, 0.055, 6, 36)]), 70], link: [() => join([new THREE.TorusGeometry(0.3, 0.085, 6, 14), [0, 0, 0], [Math.PI / 2, 0, 0], [0.75, 1, 1.35]]), 90], tube: [() => join([new THREE.CylinderGeometry(1, 1, 1, 10, 1), [0, 0, 0.5], [Math.PI / 2, 0, 0]]), 90],
  shield: [() => { const L = []; for (let i = -2; i <= 2; i++) L.push([box(0.4, 1.5 - Math.abs(i) * 0.28, 0.14), [Math.sin(i * 0.34) * 1.05, 0, Math.cos(i * 0.34) * 1.05 - 1], [0, i * 0.34, 0]]); return join(...L); }, 30],
  window: [() => join([bars(1.6, 1.1, [-0.8, 0.8], [-0.55, 0.55], 0.07)], [box(1.6, 0.16, 0.05), [0, 0.45, 0]], [box(0.9, 0.06, 0.03), [-0.2, 0.18, 0]], [box(1.15, 0.06, 0.03), [-0.08, 0, 0]], [box(0.6, 0.06, 0.03), [-0.35, -0.18, 0]], [box(0.28, 0.14, 0.04), [0.5, -0.36, 0]]), 24],
  grid: [() => bars(2, 1.8, [-1, -0.6, -0.2, 0.2, 0.6, 1], [-0.9, -0.45, 0, 0.45, 0.9], 0.045), 10], cage: [corner, 40],
  figure: [() => join([ball(1), [0, 1.62, 0.02], [0, 0, 0], [0.14, 0.17, 0.15]], [box(0.36, 0.55, 0.2), [0, 1.18, 0]], [box(0.28, 0.2, 0.18), [0, 0.84, 0]], [box(0.13, 0.5, 0.14), [0.17, 0.58, 0.14], [-0.45, 0, 0]], [box(0.11, 0.45, 0.12), [0.17, 0.2, 0.16], [0.35, 0, 0]], [box(0.13, 0.5, 0.14), [-0.15, 0.58, -0.12], [0.4, 0, 0]], [box(0.11, 0.45, 0.12), [-0.15, 0.2, -0.3], [0.6, 0, 0]], [box(0.1, 0.55, 0.1), [0.26, 1.3, 0.24], [1.3, 0.3, 0]], [box(0.1, 0.5, 0.1), [-0.28, 1.15, -0.12], [-0.6, 0, -0.3]], [box(0.03, 0.09, 0.95), [0.32, 1.38, 0.9], [-0.2, 0.2, 0]]), 24],
  pylon: [() => join([rod(0.07, 0.2, 6), [0, 0.9, 0], [0, 0, 0], [1, 1.8, 1]], [box(0.55, 0.07, 0.07), [0, 1.45, 0]], [box(0.4, 0.07, 0.07), [0, 1.2, 0]], [ball(1), [0, 1.95, 0], [0, 0, 0], [0.16, 0.16, 0.16]], [box(0.5, 0.12, 0.5), [0, 0.06, 0]]), 40],
  sprout: [() => join([rod(0.035, 0.05, 5), [0, 0.45, 0], [0, 0, 0], [1, 0.9, 1]], [ball(0), [0.24, 0.72, 0], [0, 0, 0.6], [0.28, 0.06, 0.13]], [ball(0), [-0.24, 0.58, 0], [0, 0, -0.6], [0.28, 0.06, 0.13]], [cone(5), [0, 0.86, 0], [0, 0, 0], [0.26, 0.4, 0.26]]), 60],
  missile: [() => join([rod(0.13, 0.13, 7), [0, 0, 0], [Math.PI / 2, 0, 0], [1, 0.7, 1]], [cone(7), [0, 0, 0.35], [Math.PI / 2, 0, 0], [0.27, 0.35, 0.27]], [box(0.5, 0.03, 0.2), [0, 0, -0.28]], [box(0.03, 0.5, 0.2), [0, 0, -0.28]]), 24],
  petal: [() => join([ball(1), [0, 0.5, 0.12], [0.25, 0, 0], [0.24, 0.52, 0.07]]), 100],
};
const VS = `attribute vec4 iA, iB, iR, iS, iC, iE; uniform float uTime; uniform vec3 uRun; varying vec3 vN, vC, vV; varying float vK, vG; attribute float aE; varying vec3 vO; varying float vE;
mat3 rot(vec3 a) { float y = a.x, x = a.y, z = a.z, cy = cos(y), sy = sin(y), cx = cos(x), sx = sin(x), cz = cos(z), sz = sin(z); return mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx) * mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0); }
void main() { float t = uTime - iA.w, k = t / iB.w; vK = k; vC = iC.rgb; vG = iE.w; vO = position; vE = aE; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float md = iS.w; bool stick = md > 7.5; if (stick) md -= 8.0; vec3 s = iS.xyz, p = iA.xyz; float e = 1.0 - pow(1.0 - k, 3.0);
  if (md < 0.5) s *= mix(iE.x, 1.0, e) * smoothstep(0.0, 0.10, k + 0.03) * (1.0 - smoothstep(0.7, 1.0, k));            // 톡 튀어나와 작아지며 사라진다
  else if (md < 1.5) { s.y *= smoothstep(0.0, 0.2, k) * (1.0 - smoothstep(0.62, 1.0, k)) + 0.001; }                     // 바닥에서 솟았다 가라앉는다
  else if (md < 2.5) s *= mix(iE.x, 1.0, min(1.0, k * 3.0));                                                              // 날아가는 것: 크기를 지킨다
  else if (md < 3.5) { float a = iR.x + iB.y * t; p += vec3(cos(a) * iB.x, iB.z * t, -sin(a) * iB.x) * vec3(mix(iE.x, 1.0, e), 1.0, mix(iE.x, 1.0, e)); s *= smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.7, 1.0, k)); }   // 가운데를 두고 돈다
  else s *= mix(iE.x, 1.0, e);                                                                                           // 벌어지며 부스러진다
  if (md < 2.5 || md > 3.5) p += iB.xyz * t - vec3(0.0, 0.5 * iC.w * t * t, 0.0); if (iC.w > 0.0) p.y = max(p.y, 0.06); if (stick) p.xz += uRun.xz;
  mat3 R = rot(iR.xyz + vec3(iR.w, iE.y, iE.z) * t); vN = normalize(R * (normal / max(s, vec3(0.001)))); vec4 w = vec4(p + R * (position * s), 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; vK = md > 3.5 ? k : 0.0; }`;
const FS = `uniform float uDim; varying vec3 vN, vC, vV, vO; varying float vK, vG, vE;
float h(vec3 p) { return fract(sin(dot(floor(p * 9.0), vec3(12.99, 78.23, 37.72))) * 43758.5); }
void main() { if (h(vO) < smoothstep(0.35, 1.0, vK)) discard; vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n; float d = max(0.0, dot(n, normalize(vec3(-0.45, 0.8, 0.4)))), r = pow(1.0 - max(0.0, dot(n, v)), 2.5), sp = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.45, 0.8, 0.4)))), 18.0);
  vec3 b = vC * vC * 0.55 + vC * 0.25; float e = vE > 0.0 ? smoothstep(0.80, 0.97, vE) : 0.0, body = vE > 0.0 ? 0.5 : 1.0;                                                                         // 바탕은 진하게, 날(vE)은 등이 어둡고 끝만 밝게
  gl_FragColor = vec4(mix(1.0, uDim, 0.4) * (b * (0.16 + 0.85 * d) * body + vC * e * (0.35 + vG * 0.9) + vC * r * (0.25 + vG) + vec3(sp * 0.35) + mix(vC, vec3(1.0), 0.35) * vG * 0.42 * body), 1.0); }`;   // 그늘진 면, 밝은 면, 가장자리 빛. vG = 스스로 내는 빛(강할수록 크다)

export class Solids {
  constructor(scene, uni) {
    const mat = new THREE.ShaderMaterial({ name: 'solid', uniforms: uni, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide }); this.k = {}; this.c = new THREE.Color();
    for (const [name, [make, n]] of Object.entries(KIND)) {
      const src = make(), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); { const q = src.attributes.position, L = new Float32Array(q.count); if (name === 'blade') for (let j = 0; j < q.count; j++) L[j] = Math.hypot(q.getX(j), q.getZ(j)); g.setAttribute('aE', new THREE.BufferAttribute(L, 1)); } g.instanceCount = n; const a = {};
      for (const q of ['iA', 'iB', 'iR', 'iS', 'iC', 'iE']) { a[q] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a[q].setUsage(THREE.DynamicDrawUsage); g.setAttribute(q, a[q]); } for (let i = 0; i < n; i++) { a.iA.setW(i, -99); a.iB.setW(i, 1); }
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = name === 'orb'; scene.add(mesh); this.k[name] = { a, n, i: 0, mesh, till: 0 };                       // 하나는 늘 켜 두어 그림 처리 프로그램을 들어오기 전에 만든다
    }
  }
  // t = 지금 시각. p = [동, 북, 높이], v = 빠르기(같은 차례), s = 크기(옆, 높이, 앞뒤), yaw·pitch·roll 과 도는 빠르기 spin·tumble·twist, g = 떨어지는 힘, glow = 스스로 내는 빛
  put(t, name, p, { v = [0, 0, 0], s = 1, yaw = 0, pitch = 0, roll = 0, spin = 0, tumble = 0, twist = 0, life = 0.4, wait = 0, g = 0, from = 1, mode = 0, glow = 0.2, c = 0xffffff, stick = false } = {}) {
    const b = this.k[name], i = b.i; b.i = (i + 1) % b.n; b.till = Math.max(b.till, t + wait + life); const q = typeof s === 'number' ? [s, s, s] : s, o = this.c.setHex(c), orbit = mode === 3;
    const W = { iA: [p[0], p[2], -p[1], t + wait], iB: orbit ? [v[0], v[1], v[2], life] : [v[0], v[2], -v[1], life], iR: [yaw, pitch, roll, spin], iS: [q[0], q[1], q[2], mode + (stick ? 8 : 0)], iC: [o.r, o.g, o.b, g], iE: [from, tumble, twist, glow] };
    for (const k in W) { const at = b.a[k]; at.array.set(W[k], i * 4); at.addUpdateRange(i * 4, 4); at.needsUpdate = true; }
  }
  get meshes() { return Object.values(this.k).map((b) => b.mesh); }   // 밝기를 잴 때 한꺼번에 끈다(dungeon_fx_shot.py)
  update(t) { for (const n in this.k) if (n !== 'orb') this.k[n].mesh.visible = this.k[n].till > t; }
}
