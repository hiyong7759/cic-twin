// 네온 도시의 밤빛 — 실시간 화면(미리 보기·게임)이 같이 쓴다.
// 왜: 가로등·가게·광고판이 수천 개라 실시간으로 하나하나 비출 수 없다. 대신 build_city.py 가 바닥 빛을 위에서 본 그림(light.jpg)으로 구워 두고,
//     모든 재질이 자기 자리의 빛을 그 그림에서 읽는다. 가로등 아래 빛줄기는 반투명 원뿔, 젖은 길 반사는 거울 카메라 한 번 더 그리기로 낸다.
import * as THREE from 'three';

// 도시 색 두 벌(scripts/dungeon_art/city_theme.py 와 같은 뜻): 기본 = 청록 밤거리, neon = 네온시티(남보라 밤, 분홍·파랑). lights.json 의 theme 로 고른다
export const THEMES = {
  base: { env: [[0.10, 0.17, 0.17], [0.012, 0.03, 0.04], [0.05, 0.045, 0.04]], panels: [0xffb070, 0x70ffe0, 0xff5080, 0xfff0d0, 0x60a0ff], bar: 0xe6fff4, cone: [0.80, 1.0, 0.92], sh: [0.82, 1.04, 1.02], hi: [1.06, 1.0, 0.90], lift: [0.004, 0.012, 0.013], sat: 1.26,
    fog: 0x1b2c2f, sky: 0x030612, hemi: [0x9cc8c4, 0x2a2622], dir: 0xbfe6e0, wet: 2.2 },
  neon: { env: [[0.07, 0.08, 0.17], [0.008, 0.012, 0.040], [0.022, 0.024, 0.036]], panels: [0xff60d0, 0x60b0ff, 0xb080ff, 0xe8e0ff, 0x50a0ff], bar: 0xe4e8ff, cone: [0.84, 0.86, 1.0], sh: [0.94, 0.95, 1.10], hi: [1.03, 0.985, 1.02], lift: [-0.022, -0.022, -0.012], sat: 1.16,
    fog: 0x12162e, sky: 0x03040f, hemi: [0x8890c8, 0x1a1a24], dir: 0xc4c8ff, wet: 1.6 },
};
const rgb = (a) => `vec3(${a.map((v) => v.toFixed(3)).join(', ')})`;

const FLOOR = /^(far_)?(ground|walk|curb|mark_w|mark_y|decal|void)/;

export async function loadLook(base, renderer) {
  const [tex, info] = await Promise.all([new THREE.TextureLoader().loadAsync(base + 'light.jpg'), fetch(base + 'lights.json').then((r) => r.json())]);
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  return {
    lamps: info.lamps, theme: THEMES[info.theme] || THEMES.base,
    u: { uLm: { value: tex }, uLh: { value: info.half }, uLk: { value: 1 }, uRt: { value: null }, uRm: { value: new THREE.Matrix4() }, uRk: { value: 0 } },
  };
}

// 밤 도시를 비추는 둘레 그림(차체·유리·젖은 길이 새까맣지 않게): 아래는 거리 불빛, 위는 어두운 하늘, 사이사이 광고판 같은 밝은 판
export function nightEnv(renderer, th = THEMES.base) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 v; void main(){ float h = v.y; vec3 c = mix(' + rgb(th.env[0]) + ', ' + rgb(th.env[1]) + ', smoothstep(-0.05, 0.6, h)); c = mix(c, ' + rgb(th.env[2]) + ', smoothstep(0.0, -0.4, h)); gl_FragColor = vec4(c, 1.0); }' })));
  [[0.4, 4], [1.7, 3], [2.9, 2.5], [3.8, 4], [5.1, 3]].forEach(([a, k], i) => { const c = th.panels[i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 9 + i * 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(Math.cos(a) * 30, 7 + i * 1.5, Math.sin(a) * 30); m.lookAt(0, 4, 0); s.add(m); });
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(th.bar).multiplyScalar(9), side: THREE.DoubleSide })); m.position.set(-25 + i * 10, 17, i % 2 ? 9 : -9); m.lookAt(0, 0, 0); s.add(m); }
  return pm.fromScene(s, 0.02).texture;
}

// 재질 하나에 구운 빛(과 바닥이면 반사)을 더한다. 이미 있는 onBeforeCompile 은 지키고 뒤에 이어 붙인다.
export function patchLook(m, look, { reflect = false } = {}) {
  if (!m || m.isMeshBasicMaterial || m.userData.look) return;
  m.userData.look = true;
  if (FLOOR.test(m.name || '')) m.envMapIntensity = 0.3;                 // 둘레 그림이 바닥에 큰 얼룩으로 비치지 않게
  const prev = m.onBeforeCompile, wet = reflect && /^(ground|walk|mark_)/.test(m.name || ''), key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, look.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLw;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    q = instanceMatrix * q;
  #endif
    vLw = (modelMatrix * q).xyz; }`);
    const bare = !m.map && !(m.emissive && m.emissive.getHex() !== 0) || m.name === 'kit';     // 그림이 없는 단색 부품·물건: 때와 얼룩을 계산으로 얹는다
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
${bare ? `float lkH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float lkN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(lkH(i), lkH(i + vec3(1,0,0)), f.x), mix(lkH(i + vec3(0,1,0)), lkH(i + vec3(1,1,0)), f.x), f.y), mix(mix(lkH(i + vec3(0,0,1)), lkH(i + vec3(1,0,1)), f.x), mix(lkH(i + vec3(0,1,1)), lkH(i + vec3(1,1,1)), f.x), f.y), f.z); }` : ''}
varying vec3 vLw; uniform sampler2D uLm; uniform float uLh, uLk; ${wet ? 'uniform sampler2D uRt; uniform mat4 uRm; uniform float uRk;' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (bare ? `
  { float n = lkN(vLw * 1.7) * 0.5 + lkN(vLw * 4.3) * 0.3 + lkN(vLw * 11.0) * 0.2; diffuseColor.rgb *= mix(0.45, 1.08, smoothstep(0.30, 0.66, n)); roughnessFactor = clamp(roughnessFactor + mix(0.28, -0.02, smoothstep(0.38, 0.68, n)), 0.05, 1.0); }` : ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { vec2 q = vec2(vLw.x, -vLw.z) / (2.0 * uLh) + 0.5;
    if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
      vec3 b = pow(texture2D(uLm, q).rgb, vec3(2.2)) * 3.0; vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      float f = exp(-max(vLw.y - 1.5, 0.0) / 6.5) * (0.42 + 0.58 * max(dot(normalize(normal), up), 0.0));
      totalEmissiveRadiance += diffuseColor.rgb * b * f * uLk;
    } }`)
      .replace('#include <opaque_fragment>', (wet ? `
  if (uRk > 0.0) {
    vec4 rc = uRm * vec4(vLw, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), nn = normalize(normal), vv = normalize(vViewPosition);
    vec2 no = (nn - up).xy; no = sign(no) * max(abs(no) - 0.012, 0.0); vec2 ruv = rc.xy / rc.w + no * 0.14; float ro = clamp(roughnessFactor, 0.05, 1.0), rg = smoothstep(0.12, 0.7, ro), s = 0.004 + 0.06 * rg, lod = 1.2 + 4.0 * rg; vec3 acc = vec3(0.0);
    for (int i = -3; i <= 3; i++) acc += min(textureLod(uRt, ruv + vec2(0.0, float(i) * s * 0.55), lod).rgb, vec3(4.0));
    float fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(up, vv), 0.0, 1.0), 4.0), gl = pow(1.0 - ro, 1.4);
    outgoingLight += acc / 7.0 * fr * gl * uRk;
  }
` : '') + `
  if (any(isnan(outgoingLight)) || !(outgoingLight.r + outgoingLight.g + outgoingLight.b < 1.0e5)) outgoingLight = vec3(0.0);   // 아주 가는 면은 법선 계산이 깨질 수 있다. 한 점이라도 새면 빛 번짐이 화면 절반을 검게 만든다
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '|look' + (wet ? 'w' : '') + (!m.map ? 'b' : '') + (m.name === 'kit' ? 'k' : '');
  m.needsUpdate = true;
}

// 가로등 아래 빛줄기: 아래로 갈수록 옅어지는 원뿔. 겹쳐도 밝아지기만 한다(가산 혼합).
export function lampCones(look, { strength = 0.10, radius = 4.6 } = {}) {
  const H = 1, g = new THREE.CylinderGeometry(0.16, 1, H, 20, 1, true).translate(0, -H / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: strength }, c: { value: new THREE.Color(...look.theme.cone) } },
    vertexShader: `varying float h; varying vec3 n, v; void main(){ h = -position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix * instanceMatrix) * vec3(normal.x, 0.0, normal.z)); v = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying float h; varying vec3 n, v; uniform float k; uniform vec3 c; void main(){ vec3 d = normalize(vec3(v.x, v.y * 0.25, v.z)); float e = pow(abs(dot(normalize(n), d)), 2.2); float dist = length(v); float a = k * e * pow(1.0 - h, 1.7) * smoothstep(1.0, 6.0, dist) * exp(-dist / 220.0); gl_FragColor = vec4(c * a, 1.0); }`,
  });
  const im = new THREE.InstancedMesh(g, mat, look.lamps.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  look.lamps.forEach(([x, y, z], i) => { const h = Math.max(3, (z > 14 ? z - (z > 20 ? 0 : 0) : z)); im.setMatrixAt(i, M.compose(new THREE.Vector3(x, z, -y), q, new THREE.Vector3(radius * h / 9, h, radius * h / 9))); });
  im.frustumCulled = false; im.renderOrder = 3; im.name = 'lamp_cones';
  return im;
}

// 젖은 길 반사: 땅을 거울로 보고 카메라를 뒤집어 한 번 더 그린다. 바닥 재질이 그 그림을 거칠기만큼 흐리게 읽는다.
export class WetMirror {
  constructor(look, size = 768) {
    this.look = look; this.size = size; this.cam = new THREE.PerspectiveCamera(); this.floor = [];
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    look.u.uRt.value = this.rt.texture;
  }
  collect(root) { root.traverse((o) => { if (o.isMesh && (FLOOR.test(o.name) || FLOOR.test(o.material?.name || ''))) this.floor.push(o); }); }
  render(renderer, scene, camera, extra = []) {
    const c = this.cam, dir = camera.getWorldDirection(new THREE.Vector3()), p = camera.getWorldPosition(new THREE.Vector3());
    if (p.y < 0.2 || p.y > 90) { this.look.u.uRk.value = 0; return; }
    c.fov = camera.fov; c.aspect = camera.aspect; c.near = 0.3; c.far = 900; c.updateProjectionMatrix();
    c.position.set(p.x, -p.y, p.z); c.up.set(0, 1, 0); c.lookAt(p.x + dir.x, -p.y - dir.y, p.z + dir.z); c.updateMatrixWorld();
    this.look.u.uRm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const off = [...this.floor, ...extra], was = off.map((o) => o.visible), tone = renderer.toneMapping, tgt = renderer.getRenderTarget();
    off.forEach((o) => { o.visible = false; }); renderer.toneMapping = THREE.NoToneMapping; this.look.u.uRt.value = null;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(tgt); renderer.toneMapping = tone;
    off.forEach((o, i) => { o.visible = was[i]; }); this.look.u.uRt.value = this.rt.texture; this.look.u.uRk.value = this.look.theme.wet;
  }
}

// 색 보정(렌더의 nv_film.grade 와 같은 생각): 그림자는 청록, 밝은 곳은 따뜻하게, 대비, 가장자리 어둡게, 필름 알갱이.
export const GradeShader = {
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, day: { value: 0 }, sh: { value: new THREE.Vector3(...THEMES.base.sh) }, hi: { value: new THREE.Vector3(...THEMES.base.hi) }, lift: { value: new THREE.Vector3(...THEMES.base.lift) }, sat: { value: THEMES.base.sat } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float t, day, sat; uniform vec3 sh, hi, lift;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ vec2 d = u - 0.5; float rr = dot(d * vec2(1.0, 0.8), d * vec2(1.0, 0.8)); vec2 s = d * rr * 0.006;
  vec3 a = vec3(texture2D(tDiffuse, u + s).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u - s).b);
  float L = dot(a, vec3(0.333)); float k = clamp(L * 1.5, 0.0, 1.0);
  a *= mix(mix(sh, hi, k), mix(vec3(0.975, 1.0, 1.02), vec3(1.035, 1.005, 0.94), k), day);
  L = dot(a, vec3(0.333)); a = L + (a - L) * mix(sat, 1.12, day); float p = 0.38, c = mix(1.34, 1.14, day); a = clamp(a, 0.0, 1.0);
  a = mix(p * pow(a / p, vec3(c)), 1.0 - (1.0 - p) * pow((1.0 - a) / (1.0 - p), vec3(c)), step(p, a));
  a += (1.0 - day) * lift * (1.0 - clamp(L * 3.0, 0.0, 1.0)); a *= 1.0 - mix(0.85, 0.45, day) * rr; a += (h(u * 913.0 + t) - 0.5) * 0.028;
  gl_FragColor = vec4(a, 1.0); }`,
};
