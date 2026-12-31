// 온 도시가 같이 쓰는 빛. 왜: 하늘·유리 반사·안개·밤 거리 빛이 서로 다른 색을 쓰면 장난감처럼 보이므로, 하늘색 하나를 정해 유리·차·안개가 모두 그 색을 비치게 한다.
// 사진 같은 밝기 눌림(톤매핑)과 색 보정도 여기 한 곳에 둔다: 후처리를 켠 컴퓨터(post.js)와 끈 휴대폰이 같은 색으로 보인다.
// 다른 모듈보다 먼저 불러야 한다(three.js 셰이더 조각을 바꾸므로). 쓰는 곳: main.js, sky.js, facade.js, terrain.js, traffic.js.
import * as THREE from "three";

/** 화질 단계. 휴대폰·태블릿(손가락 입력)은 lite: 빛 번짐 끔, 벽 그림 절반 크기. 주소 뒤 ?gfx=high|lite 로 고정(확인용) */
const q = new URLSearchParams(location.search).get("gfx");
export const LITE = q ? q === "lite" : matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) <= 600;

// ---------- 톤매핑·색 보정: 필름처럼 밝은 곳을 부드럽게 누르고, 그늘은 살짝 푸르게·밝은 곳은 살짝 따뜻하게 ----------
// 휴대폰은 같은 모양을 흉내 낸 싼 식을 쓴다(거듭제곱·로그가 화면 모든 점에서 돌기 때문). 식의 숫자는 컴퓨터 식(AgX)과 가장 가까워지게 맞춘 값(무작위 색 4천 개, 평균 차이 1%)
export const TONE = `vec3 CustomToneMapping( vec3 color ) {
${LITE ? "color *= toneMappingExposure; color = mix( color, vec3( dot( color, vec3( 0.3, 0.5, 0.2 ) ) ), 0.136 ); vec3 s = sqrt( color * color * 2.22 / ( color * ( color * 2.22 + 1.225 ) + 0.0064 ) );" : "color = AgXToneMapping( color ); vec3 s = pow( max( color, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) );"}
  float l = dot( s, vec3( 0.2126, 0.7152, 0.0722 ) );
  s = l + ( s - l ) * 1.42;
  s = mix( s, s * s * ( 3.0 - 2.0 * s ), 0.74 );
  s *= mix( vec3( 0.965, 0.995, 1.035 ), vec3( 1.02, 1.0, 0.97 ), smoothstep( 0.15, 0.75, l ) );
  float gx = max( 0.0, s.g - max( s.r, s.b ) ); s += gx * vec3( 0.12, - 0.42, 0.06 );      // 잔디·나무 초록이 형광으로 튀지 않게
  s = clamp( s, 0.0, 1.0 ); return ${LITE ? "s * s * ( 0.59 + 0.41 * s )" : "pow( s, vec3( 2.2 ) )"};
}`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", TONE);
// 안개: 멀리서만 끼던 것에 가까운 거리의 옅은 공기층을 더한다(사진에서 먼 건물이 뿌옇게 푸르러지는 것)
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  fogFactor = max( fogFactor, 0.13 * ( 1.0 - exp( - vFogDepth / ( fogNear * 1.7 ) ) ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

/** 휴대폰은 안개가 색 처리 뒤에 섞이므로, 안개색을 하늘과 같은 색 처리(TONE 의 휴대폰 식)를 거친 값으로 미리 바꿔 둔다 */
export function toneFog(c, exposure) {
  if (!LITE) return c;
  const mix = (a, b, t) => a + (b - a) * t, st = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const m = (c.r * 0.3 + c.g * 0.5 + c.b * 0.2) * exposure;
  let s = [c.r, c.g, c.b].map((v) => { v = mix(v * exposure, m, 0.136); return Math.sqrt(v * v * 2.22 / (v * (v * 2.22 + 1.225) + 0.0064)); });
  const l = s[0] * 0.2126 + s[1] * 0.7152 + s[2] * 0.0722;
  s = s.map((v) => l + (v - l) * 1.42).map((v) => mix(v, v * v * (3 - 2 * v), 0.74)).map((v, i) => v * mix([0.965, 0.995, 1.035][i], [1.02, 1, 0.97][i], st(l, 0.15, 0.75)));
  const gx = Math.max(0, s[1] - Math.max(s[0], s[2])); s = s.map((v, i) => Math.min(1, Math.max(0, v + gx * [0.12, -0.42, 0.06][i])));
  return c.setRGB(...s.map((v) => v * v * (0.59 + 0.41 * v)));
}
/** 이어 붙는 얼룩 그림(R 큰 얼룩, G 고운 알갱이, B 중간 얼룩). 구름·벽 때·옥상·바닥이 같이 쓴다 */
function noiseTex(n = 256) {
  let s = 20261222; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const layer = (cell) => {
    const m = n / cell, g = Float32Array.from({ length: m * m }, rnd), o = new Float32Array(n * n), f = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const gx = x / cell, gy = y / cell, x0 = gx | 0, y0 = gy | 0, u = f(gx - x0), v = f(gy - y0), x1 = (x0 + 1) % m, y1 = (y0 + 1) % m;
      o[y * n + x] = (g[y0 * m + x0] * (1 - u) + g[y0 * m + x1] * u) * (1 - v) + (g[y1 * m + x0] * (1 - u) + g[y1 * m + x1] * u) * v;
    }
    return o;
  };
  const L = [64, 32, 16, 8, 4, 2].map(layer), d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) d.set([255 * (L[0][i] * .5 + L[1][i] * .25 + L[2][i] * .15 + L[3][i] * .1), 255 * (rnd() * .6 + L[5][i] * .4), 255 * (L[2][i] * .4 + L[3][i] * .35 + L[4][i] * .25), 255], i * 4);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = LITE ? 1 : 4; t.needsUpdate = true;
  return t;
}
const black = new THREE.DataTexture(new Uint8Array(4), 1, 1); black.needsUpdate = true;
/** 모든 재질이 함께 읽는 값. sky.js(시각·날씨)와 streetlight.js(밤 바닥 빛), main.js(계절 — uWin 은 겨울이면 1)가 채운다 */
export const U = {
  uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() },
  uNight: { value: 0 }, uWin: { value: 0 }, uHour: { value: 14 }, uNoise: { value: noiseTex() }, uLm: { value: black }, uLmR: { value: new THREE.Vector3(0, 0, 1) },
};
/** 하늘색·거리 빛을 읽는 셰이더 조각 */
export const GLSL = `
uniform vec3 uTop, uHor, uGnd, uSunD, uSunC; uniform float uNight, uHour, uWin; uniform sampler2D uNoise, uLm; uniform vec3 uLmR;
float h12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * .1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
vec3 skyCol( vec3 d ) {
  vec3 c = mix( uHor, uTop, pow( clamp( d.y, 0.0, 1.0 ), 0.5 ) );
  float s = max( dot( d, uSunD ), 0.0 );
  return c + uSunC * ( 0.04 * pow( s, 6.0 ) + 0.10 * pow( s, 48.0 ) );
}
// 유리·차체에 비치는 것: 위는 하늘, 지평선 아래는 건너편 거리(건물·땅 평균색)
vec3 reflCol( vec3 d, float j ) { return mix( uGnd * ( 0.75 + 0.5 * j ), skyCol( vec3( d.x, abs( d.y ), d.z ) ), smoothstep( -0.02, 0.10 + 0.22 * j, d.y ) ); }
vec3 streetLight( vec3 w ) { if ( uNight < .01 ) return vec3( 0. ); vec2 q = ( w.xz - uLmR.xy ) / ( 2.0 * uLmR.z ) + 0.5; vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.04 ), q ) * smoothstep( vec2( 1.0 ), vec2( 0.96 ), q ); return texture2D( uLm, q ).rgb * 2.2 * e.x * e.y * uNight; }
`;
/** 나무·차·사람처럼 따로 만든 재질에도 밤 거리 빛을 받게 한다. gain = 받는 정도, tint = 바탕색에 곱하는 값(나무 초록이 형광처럼 밝지 않게) */
export function litByStreet(m, gain = 0.6, tint = "") {
  if (!m || m.userData.look) return m;
  m.userData.look = true; const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = "varying vec3 vWp;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
  { vec4 w = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
  #endif
    vWp = ( modelMatrix * w ).xyz; }`);
    sh.fragmentShader = "varying vec3 vWp;\n" + GLSL + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${tint && `diffuseColor.rgb *= vec3( ${tint} );`} totalEmissiveRadiance += diffuseColor.rgb * streetLight( vWp ) * ${gain.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `street${gain}${tint}` + (prev ? prev.toString() : "");     // 받는 정도가 다른 재질이 셰이더를 나눠 쓰지 않게
  return m;
}
