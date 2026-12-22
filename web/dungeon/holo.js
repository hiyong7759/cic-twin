// 홀로그램 재질 — 간판에서 뜯겨 나온 적(글리치)의 몸을 그린다. 게임과 미리 보기(scripts/dungeon_art/preview/cast.html)가 함께 쓴다.
// 존재 이유: 네온 세계의 적은 '작가의 간판 그림이 뜯겨 나온 것'이라, 비늘·결·주사선이 빛나고 가끔 가로로 밀려야 한다. 모양은 glb, 빛은 여기.
// 바뀌는 정보: 성질 색(tint) · 맞았을 때 번쩍임(flash) · 지직거림 세기(glitch) · 흩어짐(fade, 봉인 연출) · 비침(opacity)
import * as THREE from 'three';

const NAMES = { Main: 0, holo_fin: 1, tube: 2 };
export const holoTime = { value: 0 };                       // 한 번만 더하면 모든 홀로그램이 함께 움직인다

export function holoize(root, { tint = 0xff2bd6, tip = 0x19f0ff } = {}) {
  const u = { uTime: holoTime, uA: { value: new THREE.Color(tint) }, uB: { value: new THREE.Color(tip) }, uFlash: { value: 0 }, uGlow: { value: new THREE.Color(0) },
    uGlitch: { value: 0.35 }, uFade: { value: 0 }, uOpacity: { value: 1 }, uSeed: { value: Math.random() * 50 } };
  const solid = [], done = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    let m = done.get(o.material);
    if (!m) {
      m = o.material.clone(); done.set(o.material, m);
      if (m.name in NAMES) patch(m, NAMES[m.name], u);
      else { solid.push([m, m.emissive ? m.emissive.clone() : null]); if (m.name === 'outline') { m.side = THREE.FrontSide; } if (m.name === 'sign' || m.name === 'core' || m.name === 'hot') m.emissiveIntensity = 1.7; }
    }
    o.material = m;
    if (m.name === 'holo_fin') o.renderOrder = 2; else if (m.name === 'Main') o.renderOrder = 1;
  });
  return {
    uniforms: u,
    tint(a, b) { u.uA.value.set(a); if (b !== undefined) u.uB.value.set(b); },
    glow(hex) { u.uGlow.value.set(hex); },                  // 상태 빛(감전·과열·젖음). 0 이면 없음
    flash(k) { u.uFlash.value = k; for (const [m, e] of solid) if (e) { m.emissive.copy(e).lerp(WHITE, m.emissiveMap ? 0 : k); if (m.emissiveMap) m.emissiveIntensity = (m.name === 'sign' ? 1.7 : 1) * (1 + 5 * k); } },
    glitch(k) { u.uGlitch.value = k; },
    fade(k) { u.uFade.value = k; for (const [m] of solid) { m.transparent = k > 0 || u.uOpacity.value < 1; m.opacity = (1 - k) * u.uOpacity.value; } },
    opacity(k) { u.uOpacity.value = k; for (const [m] of solid) { m.transparent = k < 1; m.opacity = k; } },
  };
}
const WHITE = new THREE.Color(0xffffff);

function patch(m, kind, u) {
  m.transparent = true; m.depthWrite = true; m.emissive?.setHex(0);
  m.customProgramCacheKey = () => 'holo' + kind;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float _grad; varying float vG; varying vec2 vU; varying vec3 vO; uniform float uTime, uGlitch, uSeed, uFade;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
vG = _grad; vU = uv; vO = transformed;
{ float tk = floor(uTime * 9.0 + uSeed), band = floor(transformed.y * 7.0 + h1(tk) * 3.0);            // 가로 띠째로 밀린다
  float on = step(1.0 - 0.22 * uGlitch, h1(band + tk * 1.7)); float amp = (h1(band * 3.1 + tk) - 0.5) * (0.35 * uGlitch + uFade * 2.0);
  transformed.x += amp * max(on, step(0.01, uFade)); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vG; varying vec2 vU; varying vec3 vO; uniform float uTime, uFlash, uGlitch, uFade, uOpacity, uSeed; uniform vec3 uA, uB, uGlow;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <opaque_fragment>', `
  vec3 V_ = normalize(vViewPosition); float fr = pow(1.0 - abs(dot(normalize(normal), V_)), 1.5);
  float gt = clamp(vG, 0.0, 1.0); vec3 base = mix(uA, uB, gt); base = max(mix(vec3(dot(base, vec3(0.333))), base, 1.0 + 5.2 * gt * (1.0 - gt)), 0.0);   // 두 색 사이가 회색으로 뜨지 않게 진하게
  float lit, al;
  ${[`{ // 비늘: 반달을 반 칸씩 엇갈려 쌓고, 비늘마다 밝기가 다르게 깜빡인다
    vec2 g = vU; float w0 = max(fwidth(g.x), fwidth(g.y)) * 1.3; float up = 0.5 + 0.5 * normalize(normal).y;
    if (g.x > 900.0) {                                       // 투영 인물: 비늘 대신 격자(선 그물)
      vec2 q = abs(fract(g) - 0.5) * 2.0; float ln = max(smoothstep(0.90 - w0 * 2.0, 0.97, q.x), smoothstep(0.90 - w0 * 2.0, 0.97, q.y)) * (1.0 - smoothstep(0.25, 0.7, w0));
      float sp = pow(h2(floor(g)), 5.0) * (0.5 + 0.5 * sin(uTime * 2.0 + h2(floor(g) + 3.0) * 30.0));
      lit = 0.10 + 0.16 * up + 0.42 * ln + 0.6 * sp + 0.9 * fr; al = 0.62 + 0.38 * max(ln, fr);
    } else { float row = floor(g.x); g.y += 0.5 * mod(row, 2.0); vec2 f = vec2(g.x - row, fract(g.y) - 0.5); float d = length(vec2(f.x, 2.0 * f.y)), w = w0;
    float ln = (1.0 - smoothstep(0.05, 0.09 + w, abs(d - 1.0))) * (1.0 - smoothstep(0.25, 0.7, w)); vec2 id = vec2(row - step(1.0, d) * -1.0, floor(g.y));
    float sp = h2(id); sp = pow(sp, 3.0) * (0.55 + 0.45 * sin(uTime * (1.0 + 2.0 * sp) + sp * 40.0));
    lit = 0.10 + 0.20 * up + 0.50 * ln + 0.50 * sp + 0.75 * fr; al = 0.74 + 0.26 * max(ln, fr); } }`,
    `{ // 지느러미·꽃잎: 뿌리에서 끝으로 뻗은 결, 가장자리가 가장 밝다
    float r = abs(fract(vU.y) - 0.5) * 2.0, w = fwidth(vU.y) * 2.0; float rib = smoothstep(0.80 - w, 0.96, r) * (1.0 - smoothstep(0.4, 1.2, w)); float ed = smoothstep(0.80, 1.0, vU.x);
    float run = smoothstep(0.86, 1.0, fract(vU.x * 1.2 - uTime * 0.45 + uSeed));
    lit = 0.20 + 0.55 * rib + 0.75 * ed + 0.30 * run + 0.30 * fr; al = 0.42 + 0.45 * max(rib, ed) + 0.2 * fr; }`,
    `{ // 네온관: 가운데가 하얗게 타고 가끔 깜빡인다
    float c = 1.0 - fr; float bl = step(0.985, h2(vec2(floor(uTime * 12.0), uSeed))) * 0.7;
    lit = (1.0 - bl); base = mix(base, vec3(1.0), 0.22 * smoothstep(0.45, 0.95, c)); al = 1.0; }`][kind]}
  float scan = 0.88 + 0.12 * step(0.5, fract(vO.y * 26.0 - uTime * 1.6));                       // 주사선
  vec3 col = base * lit * ${['1.35', '1.35', '1.5'][kind]} * scan + uGlow * (0.35 + fr);
  col = mix(col, vec3(1.6), uFlash);
  if (uFade > 0.0 && h2(floor(vO.xy * 22.0) + floor(vO.z * 22.0)) < uFade) discard;              // 봉인: 네모 조각으로 흩어진다
  outgoingLight = col; diffuseColor.a = clamp(al, 0.0, 1.0) * uOpacity;
#include <opaque_fragment>`);
  };
}
