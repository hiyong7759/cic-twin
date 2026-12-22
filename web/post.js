// 빛 번짐과 마지막 색 처리. 왜: 밤에 창문·간판·전조등 빛이 카메라 렌즈처럼 은은하게 번져야 불빛으로 보인다. 화면을 한 번 큰 밝기 범위로 그려 두고,
// 밝은 부분만 점점 작은 그림으로 줄였다 키워 겹친다(작은 그림이라 싸다). 휴대폰(LITE)에서는 부르지 않고, 느린 컴퓨터에서는 번짐만 끈다(main.js perf). 쓰는 곳: main.js.
import * as THREE from "three";

const VS = "varying vec2 u; void main(){ u = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }";
export function createPost(renderer) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const N = 5, mips = Array.from({ length: N }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  const mk = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const T = { value: null }, px = { value: new THREE.Vector2() }, thr = { value: 1 };
  // 첫 단계: 문턱보다 밝은 부분만, 한 점이 튀지 않게 상한을 둔다
  const first = mk(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float thr;
    vec3 g( vec2 o ){ vec3 c = min( texture2D( t, u + o * px ).rgb, vec3( 12.0 ) ); float l = max( c.r, max( c.g, c.b ) ); return c * smoothstep( thr, thr * 2.2, l ); }
    void main(){ gl_FragColor = vec4( ( g( vec2( -1., -1. ) ) + g( vec2( 1., -1. ) ) + g( vec2( -1., 1. ) ) + g( vec2( 1., 1. ) ) ) * .25, 1. ); }`, { t: T, px, thr });
  const down = mk(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D( t, u ).rgb * 4.;
    c += texture2D( t, u + px * vec2( -1.5, -1.5 ) ).rgb + texture2D( t, u + px * vec2( 1.5, -1.5 ) ).rgb + texture2D( t, u + px * vec2( -1.5, 1.5 ) ).rgb + texture2D( t, u + px * vec2( 1.5, 1.5 ) ).rgb; gl_FragColor = vec4( c / 8., 1. ); }`, { t: T, px });
  const up = mk(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3( 0. );
    c += texture2D( t, u + px * vec2( -1., 0. ) ).rgb * 2. + texture2D( t, u + px * vec2( 1., 0. ) ).rgb * 2. + texture2D( t, u + px * vec2( 0., -1. ) ).rgb * 2. + texture2D( t, u + px * vec2( 0., 1. ) ).rgb * 2.;
    c += texture2D( t, u + px * vec2( -1., -1. ) ).rgb + texture2D( t, u + px * vec2( 1., -1. ) ).rgb + texture2D( t, u + px * vec2( -1., 1. ) ).rgb + texture2D( t, u + px * vec2( 1., 1. ) ).rgb; gl_FragColor = vec4( c / 12. * .85, 1. ); }`,
    { t: T, px }, { blending: THREE.AdditiveBlending, transparent: true });
  const last = mk(`varying vec2 u; uniform sampler2D t, b; uniform float k;
    #define TONE_MAPPING
    #include <tonemapping_pars_fragment>
    void main(){ vec3 c = texture2D( t, u ).rgb + texture2D( b, u ).rgb * k; c = CustomToneMapping( c );
      vec2 d = u - .5; c *= 1. - .32 * dot( d, d );                       // 가장자리를 아주 조금 어둡게(렌즈)
      c = mix( c * 12.92, 1.055 * pow( c, vec3( .41666 ) ) - .055, step( .0031308, c ) );
      c += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) / 255.;   // 밤하늘 띠 무늬 없애기
      gl_FragColor = vec4( c, 1. ); }`, { t: { value: rt.texture }, b: { value: mips[0].texture }, k: { value: .1 } });
  delete last.uniforms.toneMappingExposure; last.uniforms.toneMappingExposure = { value: 1 };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), first); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
  const pass = (m, src, w, h, dst, clear = true) => { quad.material = m; T.value = src; px.value.set(1 / w, 1 / h); renderer.setRenderTarget(dst); renderer.autoClear = clear; renderer.render(qs, qc); };
  function resize() {
    renderer.getDrawingBufferSize(size); rt.setSize(size.x, size.y);
    mips.forEach((m, i) => m.setSize(Math.max(2, size.x >> (i + 1)), Math.max(2, size.y >> (i + 1))));
  }
  resize();
  let bloom = true;
  /** 장면을 그리고 번짐·색을 입혀 화면에 낸다. night 0~1: 밤일수록 많이 번진다 */
  function render(scene, camera, night) {
    renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.render(scene, camera);
    if (bloom) {
      thr.value = 1.6 - .9 * night;
      pass(first, rt.texture, size.x, size.y, mips[0]);
      for (let i = 1; i < N; i++) pass(down, mips[i - 1].texture, mips[i - 1].width, mips[i - 1].height, mips[i]);
      for (let i = N - 1; i > 0; i--) pass(up, mips[i].texture, mips[i].width, mips[i].height, mips[i - 1], false);
    }
    last.uniforms.k.value = bloom ? .05 + .17 * night : 0; last.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    pass(last, null, 1, 1, null); renderer.autoClear = true;
  }
  return { render, resize, get bloom() { return bloom; }, setBloom(v) { bloom = v; } };
}
