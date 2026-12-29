// 마지막 화면 처리: 밝은 곳에서 번지는 빛(네온·스킬), 색 맞추기. 도시·싸움터·건물 안 모두 이 그림을 거쳐 화면에 나온다.
// 존재 이유: 네온시티는 빛이 번져야 네온으로 보인다(사용자 2026-12-23 "네온 스타일 적용해줘"). 스킬 효과도 같은 번짐을 타서 써 본 맛이 난다.
//   색 맞춤 값은 도시 그림을 만든 쪽(scripts/dungeon_art/preview 의 GradeShader)과 같다. 게임에서는 적과 바닥 예고를 읽어야 하므로 가장자리 어둠과 잡티만 줄였다.
// 방법: 장면을 밝기 제한 없는 그림 한 장에 그리고(가장자리 4번 겹쳐 찍기), 반씩 줄여 가며 흐린 다음 도로 키워 더한다. 줄인 그림에서 계산하므로 화면이 커도 드는 시간이 적다.
import * as THREE from 'three';

const LEVELS = 5, KNEE = 0.62, STRENGTH = 0.55;        // 번짐 단계 수, 번지기 시작하는 밝기, 세기
const VERT = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DOWN = `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float knee;
vec3 s(vec2 o) { vec3 c = min(texture2D(t, u + o * px).rgb, vec3(12.0)); if (knee > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(knee, knee + 0.9, l); c /= 1.0 + 0.12 * l; } return c; }
void main() { vec3 a = s(vec2(0.0)) * 4.0 + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)); gl_FragColor = vec4(a / 8.0, 1.0); }`;
const UP = `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float k;
void main() { vec3 a = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) a += texture2D(t, u + vec2(float(x), float(y)) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(a / 16.0 * k, 1.0); }`;
const LAST = `varying vec2 u; uniform sampler2D t, b; uniform float k, sat, hurt, time, gam; uniform vec3 sh, hi, lift;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 a = texture2D(t, u).rgb + texture2D(b, u).rgb * k; gl_FragColor = vec4(a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  a = gl_FragColor.rgb; float L = dot(a, vec3(0.333)); a *= mix(sh, hi, clamp(L * 1.5, 0.0, 1.0)); L = dot(a, vec3(0.333)); a = clamp(L + (a - L) * sat, 0.0, 1.0);
  float p = 0.38, c = 1.24; a = mix(p * pow(a / p, vec3(c)), 1.0 - (1.0 - p) * pow((1.0 - a) / (1.0 - p), vec3(c)), step(p, a));
  vec2 d = u - 0.5; float rr = dot(d, d); a += lift * (1.0 - clamp(L * 3.0, 0.0, 1.0)); a *= 1.0 - 0.42 * rr; a += (h(u * 913.0 + time) - 0.5) * 0.012;
  a = mix(a, a * vec3(1.0, 0.35, 0.4) + vec3(0.25, 0.0, 0.03) * rr, hurt * smoothstep(0.06, 0.42, rr)); gl_FragColor = vec4(pow(max(a, 0.0), vec3(gam)), 1.0); }`;

export class Post {
  constructor(renderer, theme) {
    this.r = renderer; const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
    this.b = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(2, 2, o));
    const mat = (fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
    this.down = mat(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, knee: { value: 0 } });
    this.up = mat(UP, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.last = mat(LAST, { t: { value: this.rt.texture }, b: { value: this.b[0].texture }, k: { value: STRENGTH }, sat: { value: theme.sat }, hurt: { value: 0 }, gam: { value: 1 }, time: { value: 0 }, sh: { value: new THREE.Vector3(...theme.sh) }, hi: { value: new THREE.Vector3(...theme.hi) }, lift: { value: new THREE.Vector3(...theme.lift).multiplyScalar(0.6) } }, { toneMapped: true });
    this.q = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)), this.last); this.q.frustumCulled = false; this.cam = new THREE.Camera();
  }
  bright(v) { this.last.uniforms.gam.value = 1 / v; }                      // 설정의 밝기: 1 보다 크면 어두운 곳부터 밝아진다
  glow(v) { this.last.uniforms.k.value = STRENGTH * v; }
  resize(w, h) { this.rt.setSize(w, h); let x = w, y = h; for (const b of this.b) b.setSize(x = Math.max(2, x >> 1), y = Math.max(2, y >> 1)); }
  pass(m, to, clear = true) { const r = this.r, was = r.autoClear; r.autoClear = clear; this.q.material = m; r.setRenderTarget(to); r.render(this.q, this.cam); r.autoClear = was; }
  render(scene, cam, dt = 0) {
    const r = this.r, D = this.down.uniforms, U = this.up.uniforms; r.setRenderTarget(this.rt); r.render(scene, cam); this.info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    let from = this.rt; for (const [i, b] of this.b.entries()) { D.t.value = from.texture; D.px.value.set(1 / from.width, 1 / from.height); D.knee.value = i ? 0 : KNEE; this.pass(this.down, b); from = b; }
    for (let i = LEVELS - 1; i > 0; i--) { const a = this.b[i]; U.t.value = a.texture; U.px.value.set(1 / a.width, 1 / a.height); U.k.value = 0.85; this.pass(this.up, this.b[i - 1], false); }
    this.last.uniforms.time.value = (this.last.uniforms.time.value + dt * 7) % 10; this.pass(this.last, null);
  }
}
