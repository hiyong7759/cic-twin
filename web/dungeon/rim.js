// 피아식별 윤곽선 — 캐릭터 바깥 테두리만 화면에서 늘 같은 굵기로 두른다. 동네 사람 = 주황, 적 = 빨강. 러너는 두르지 않는다(사용자 2026-12-22 「기존 대로 하자」).
// 존재 이유: 도시·러너·동네 사람이 모두 분홍·하늘색이라 묻혔다. 색마다 뜻을 하나씩만 주기로 했다(사용자 2026-12-22 「피아식별 해결 방법」).
//   노랑은 위험 예고에만 쓰므로 여기에 넣지 않는다. 지나가는 행인은 윤곽선이 없다.
// 방식: 몸을 화면 위에서 몇 픽셀 부풀린 모양을 몸보다 먼저 그린다(깊이는 남기지 않음). 몸이 그 위를 덮어 바깥 선만 남는다.
// 바뀌는 정보: color(색) · fade(흩어짐) · opacity(비침)
import * as THREE from 'three';

export const SIDE = { npc: 0xff7414, foe: 0xff1f35, hot: 0xff2a1c, map: '#ff3a5a' };   // foe 적의 윤곽, hot 탄·겨눔 줄·위험한 바닥, map 지도의 점
// 적·위험 표시 색 고르기: 빨강은 분홍·보라 바닥과 밝기가 비슷해 색을 덜 느끼는 눈에는 잘 안 갈린다(밝기 차이 1.1~1.8배, 노랑·하양·하늘은 3~7배)
export const FOES = { red: [0xff1f35, 0xff2a1c, '#ff3a5a'], yellow: [0xffd000, 0xffc400, '#ffe600'], white: [0xffffff, 0xffffff, '#ffffff'], sky: [0x3fd8ff, 0x3fd8ff, '#5ff0ff'] };
export function setFoe(k) { [SIDE.foe, SIDE.hot, SIDE.map] = FOES[k] || FOES.red; }
const cache = new WeakMap();

/** root 안의 모든 몸에 테두리를 두른다. px = 가장 굵을 때(화면 픽셀) */
export function addRim(root, { color = SIDE.foe, px = 2.5, size = 0.03, shared = {}, glitch = false } = {}) {
  const u = { uCol: { value: new THREE.Color(color) }, uPx: { value: px }, uSize: { value: size }, uRes: { value: new THREE.Vector2(1, 1) }, uK: { value: 1 }, uTime: { value: 0 }, uGlitch: { value: 0 }, uSeed: { value: 0 }, uFade: { value: 0 }, uOpacity: { value: 1 }, ...shared };
  const mat = new THREE.ShaderMaterial({ name: 'rim', uniforms: u, side: THREE.DoubleSide, depthWrite: false, vertexShader: VERT.replace('//GLITCH', glitch ? GLITCH : ''), fragmentShader: FRAG });
  const groups = new Map();
  root.traverse((o) => { if (o.isSkinnedMesh && o.name !== 'rim' && o.material?.name !== 'outline') { const k = /^slot_/.test(o.name) ? o : o.parent; (groups.get(k) || groups.set(k, []).get(k)).push(o); } });
  for (const list of groups.values()) {
    const a = list[0], rim = new THREE.SkinnedMesh(rimGeometry(list), mat);
    rim.name = 'rim'; rim.frustumCulled = false; rim.renderOrder = 1; rim.bindMode = a.bindMode; rim.bind(a.skeleton, a.bindMatrix);
    rim.onBeforeRender = (r) => { r.getDrawingBufferSize(u.uRes.value); u.uK.value = r.getPixelRatio(); };
    a.add(rim);
  }
  // 몸은 테두리보다 뒤에 그려야 안쪽 선이 덮인다
  root.traverse((o) => { if (o.isMesh && o.name !== 'rim') o.renderOrder = Math.max(o.renderOrder, 2); });
  return { material: mat, color(hex) { u.uCol.value.set(hex); } };
}

// 여러 조각을 한 덩어리로 합치고, 같은 자리 점을 묶어 '바깥 방향'을 구한다. 얇은 판은 가장자리에서 옆으로 뻗게 한다
function rimGeometry(list) {
  const key = list[0].geometry; if (cache.has(key)) return cache.get(key);
  const P = [], SI = [], SW = [], F = [], at = new Map();
  // 자리가 같아도 붙은 뼈가 다르면 따로 둔다. 하나로 묶으면 맞아서 부품이 떨어질 때(wound.js) 윤곽선만 길게 늘어난다
  for (const { geometry: g } of list) {
    const p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, id = new Int32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const k = `${si.getX(i)},${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`; let j = at.get(k);
      if (j === undefined) { j = P.length / 3; at.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); SI.push(si.getX(i), si.getY(i), si.getZ(i), si.getW(i)); SW.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)); }
      id[i] = j;
    }
    const n = g.index ? g.index.count : p.count, ix = (i) => id[g.index ? g.index.getX(i) : i];
    for (let i = 0; i < n; i += 3) { const a = ix(i), b = ix(i + 1), c = ix(i + 2); if (a !== b && b !== c && a !== c) F.push(a, b, c); }
  }
  const N = new Float32Array(P.length), O = new Float32Array(P.length), edges = new Map(), n = P.length / 3;
  const v = (i, t) => t.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), add = (T, i, w) => { T[i * 3] += w.x; T[i * 3 + 1] += w.y; T[i * 3 + 2] += w.z; };
  for (let f = 0; f < F.length; f += 3) {
    v(F[f], A); v(F[f + 1], B); v(F[f + 2], C); X.subVectors(B, A).cross(Y.subVectors(C, A)); for (let k = 0; k < 3; k++) add(N, F[f + k], X);
    for (let k = 0; k < 3; k++) { const a = F[f + k], b = F[f + (k + 1) % 3], e = Math.min(a, b) * n + Math.max(a, b); edges.set(e, edges.has(e) ? -1 : f * 3 + k); }
  }
  for (const e of edges.values()) {
    if (e < 0) continue; const f = Math.floor(e / 9) * 3, k = e - f * 3, a = F[f + k], b = F[f + (k + 1) % 3];
    v(F[f], A); v(F[f + 1], B); v(F[f + 2], C); X.subVectors(B, A).cross(Y.subVectors(C, A)).normalize(); v(a, A); v(b, B); Y.subVectors(B, A).normalize().cross(X); add(O, a, Y); add(O, b, Y);
  }
  for (let i = 0; i < n; i++) { X.fromArray(N, i * 3).normalize(); Y.fromArray(O, i * 3); if (Y.lengthSq() > 1e-6) X.multiplyScalar(0.3).add(Y.normalize()).normalize(); X.toArray(N, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(F);
  cache.set(key, g); return g;
}

const GLITCH = `{ float tk = floor(uTime * 9.0 + uSeed), band = floor(transformed.y * 7.0 + h1(tk) * 3.0);
  float on = step(1.0 - 0.22 * uGlitch, h1(band + tk * 1.7)); float amp = (h1(band * 3.1 + tk) - 0.5) * (0.35 * uGlitch + uFade * 2.0); transformed.x += amp * max(on, step(0.01, uFade)); }`;   // holo.js 와 같은 식(몸과 함께 밀린다)
const VERT = `#include <common>
#include <skinning_pars_vertex>
uniform vec2 uRes; uniform float uPx, uSize, uK, uTime, uGlitch, uSeed, uFade; varying vec3 vO;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  vec3 transformed = position, objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vO = transformed;
  //GLITCH
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  vec2 n = (normalMatrix * objectNormal).xy; float l = length(n); n = l > 1e-5 ? n / l : vec2(0.0);
  float w = clamp(uSize * projectionMatrix[1][1] * uRes.y * 0.5 / gl_Position.w, uPx * uK * 0.55, uPx * uK);   // 가까우면 uPx, 멀어도 그 절반보다 가늘어지지 않는다
  gl_Position.xy += n * w * 2.0 / uRes * gl_Position.w;
}`;
const FRAG = `uniform vec3 uCol; uniform float uFade, uOpacity; varying vec3 vO;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  if (uFade > 0.0 && h2(floor(vO.xy * 22.0) + floor(vO.z * 22.0)) < uFade) discard;
  if (uOpacity < 0.99 && fract((gl_FragCoord.x + gl_FragCoord.y) * 0.25) > uOpacity) discard;   // 비칠 때는 점선으로
  gl_FragColor = vec4(uCol, 1.0);
  #include <colorspace_fragment>
}`;
