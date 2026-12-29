// 홀로그램 재질 — 간판에서 뜯겨 나온 적(글리치)의 몸을 그린다. 게임과 미리 보기(scripts/dungeon_art/preview/cast.html)가 함께 쓴다.
// 존재 이유: 네온 세계의 적은 '작가의 간판 그림이 뜯겨 나온 것'이라, 깨진 조각이 지직거리고 가끔 가로로 밀려야 한다. 모양은 glb, 빛은 여기.
// 피아식별(rim.js 와 한 벌): 이름이 mob_ 로 시작하면 적 = 어두운 붉은 조각 + 빨강 윤곽, npc_ 면 동네 사람 = 주황 빛 + 주황 윤곽.
//   그래서 적에게 준 성질 색은 몸 전체가 아니라 한가운데 심(core)에만 칠한다 — 빨강이 '적'이라는 뜻으로만 읽히게.
// 바뀌는 정보: 성질 색(tint) · 맞았을 때 번쩍임(flash) · 지직거림 세기(glitch) · 흩어짐(fade, 봉인 연출) · 비침(opacity)
import * as THREE from 'three';
import { addRim, SIDE } from './rim.js';

const NAMES = { Main: 0, holo_fin: 1, tube: 2 };
export const holoTime = { value: 0 };                       // 한 번만 더하면 모든 홀로그램이 함께 움직인다

const sideOf = (root) => { let s = ''; root.traverse((o) => { s ||= /^(mob|npc)_/.exec(o.name || '')?.[1] || ''; }); return s; };

export function holoize(root, { tint, tip } = {}) {
  const side = sideOf(root), foe = side === 'mob'; tint ??= side === 'npc' ? 0xff8a24 : 0xff2bd6; tip ??= side === 'npc' ? 0xffb060 : 0x19f0ff;
  const u = { uTime: holoTime, uA: { value: new THREE.Color(tint) }, uB: { value: new THREE.Color(tip) }, uFlash: { value: 0 }, uGlow: { value: new THREE.Color(0) },
    uGlitch: { value: 0.35 }, uFade: { value: 0 }, uOpacity: { value: 1 }, uSeed: { value: Math.random() * 50 }, uFoe: { value: foe ? 1 : 0 }, uSat: { value: side ? 0 : 1 }, uDim: { value: 1 } };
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
    if (m.name === 'holo_fin') o.renderOrder = 3; else if (m.name === 'Main') o.renderOrder = 2;
  });
  const rim = side ? addRim(root, { color: foe ? SIDE.foe : SIDE.npc, shared: { uTime: holoTime, uGlitch: u.uGlitch, uSeed: u.uSeed, uFade: u.uFade, uOpacity: u.uOpacity }, glitch: foe }) : null;
  const heart = (hex) => { if (foe) for (const [m, e] of solid) if (m.name === 'core' && e) { e.set(hex); m.emissive.copy(e); m.color.set(hex); } };   // 적의 심 = 성질 색
  // 어두운 색을 주면(약화·꺼짐) 불빛과 윤곽을 함께 낮춘다 — 쓰러진 적이 살아 있는 적과 같은 빨강으로 보이지 않게
  const dim = (hex) => { if (!foe) return; const c = new THREE.Color(hex), k = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b < 0.15 ? 0.3 : 1; if (k === u.uDim.value) return; u.uDim.value = k; rim.color(SIDE.foe); rim.material.uniforms.uCol.value.multiplyScalar(k); for (const [m] of solid) if (m.name === 'sign' || m.name === 'hot') m.emissiveIntensity = 1.7 * k; };
  heart(tint); let side0 = SIDE.foe;
  return {
    foe() { if (!foe || side0 === SIDE.foe) return; side0 = SIDE.foe; rim.color(side0); rim.material.uniforms.uCol.value.multiplyScalar(u.uDim.value); },   // 설정에서 적의 색을 바꾸면 이미 나와 있는 적도 바뀐다
    uniforms: u, rim,
    tint(a, b) { u.uA.value.set(a); if (b !== undefined) u.uB.value.set(b); heart(a); dim(a); },
    glow(hex) { u.uGlow.value.set(hex); },                  // 상태 빛(감전·과열·젖음). 0 이면 없음
    flash(k) { u.uFlash.value = k; for (const [m, e] of solid) if (e) { m.emissive.copy(e).lerp(WHITE, m.emissiveMap ? 0 : k); if (m.emissiveMap) m.emissiveIntensity = (m.name === 'sign' ? 1.7 * u.uDim.value : 1) * (1 + 5 * k); } },
    glitch(k) { u.uGlitch.value = k; },
    fade(k) { u.uFade.value = k; for (const [m] of solid) { m.transparent = k > 0 || u.uOpacity.value < 1; m.opacity = (1 - k) * u.uOpacity.value; } },
    opacity(k) { u.uOpacity.value = k; for (const [m] of solid) { m.transparent = k < 1; m.opacity = k; } },
  };
}
const WHITE = new THREE.Color(0xffffff);

const SHARD = `vec2 q = fract(g); float id = h2(floor(vec2(vG * 977.0, vG * 131.0))); al = 1.0; lit = 1.0;
      if (g.x > 2900.0) { base = red * (0.16 + 0.10 * sin(uTime * 2.4 + uSeed)); }
      else if (g.x > 2009.0) { base = mix(vec3(0.05, 0.004, 0.012), red, 0.10 + 0.75 * g.y * g.y); }
      else { vec2 f = vec2(g.x - 2000.0, g.y); float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), w = fwidth(e) * 1.2 + 0.001; float ln = 1.0 - smoothstep(0.018, 0.030 + w, e);
        float hot = step(0.90, id) * (0.35 + 0.65 * step(0.4, fract(uTime * (0.6 + id) + id * 9.0)));                                  // 몇 조각은 깜빡인다
        float key = max(0.0, dot(normalize(normal), normalize(vec3(-0.45, 0.80, 0.40))));   // 왼쪽 위에서 오는 빛: 판마다 밝기가 달라야 선 그림이 아니라 덩어리로 보인다
        base = mix(vec3(0.030, 0.010, 0.022), vec3(0.52, 0.17, 0.20), key * key * (0.6 + 0.4 * id)) + red * (0.30 * hot + 0.34 * ln * (0.45 + 0.55 * id)) + vec3(0.10, 0.34, 0.50) * pow(fr, 2.0) * 0.8; }`;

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
varying float vG; varying vec2 vU; varying vec3 vO; uniform float uTime, uFlash, uGlitch, uFade, uOpacity, uSeed, uFoe, uSat, uDim; uniform vec3 uA, uB, uGlow;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <opaque_fragment>', `
  vec3 V_ = normalize(vViewPosition); float fr = pow(1.0 - abs(dot(normalize(normal), V_)), 1.5);
  float gt = clamp(vG, 0.0, 1.0); vec3 base = mix(uA, uB, gt); base = max(mix(vec3(dot(base, vec3(0.333))), base, 1.0 + 5.2 * uSat * gt * (1.0 - gt)), 0.0);   // 두 색 사이가 회색으로 뜨지 않게 진하게
  float lit, al; vec3 red = vec3(0.92, 0.012, 0.030); if (uFoe > 0.5) base = red;
  ${[`{ // 비늘: 반달을 반 칸씩 엇갈려 쌓고, 비늘마다 밝기가 다르게 깜빡인다
    vec2 g = vU; float w0 = max(fwidth(g.x), fwidth(g.y)) * 1.3; float up = 0.5 + 0.5 * normalize(normal).y;
    if (g.x > 1900.0) {                                      // 적의 각진 조각: 어두운 판 + 붉게 달아오른 모서리(2000~ 겉면, 2010 옆면, 3000 안쪽 불씨)
      ${SHARD}
    } else if (g.x > 900.0) {                                       // 투영 인물: 비늘 대신 격자(선 그물)
      vec2 q = abs(fract(g) - 0.5) * 2.0; float ln = max(smoothstep(0.90 - w0 * 2.0, 0.97, q.x), smoothstep(0.90 - w0 * 2.0, 0.97, q.y)) * (1.0 - smoothstep(0.25, 0.7, w0));
      float sp = pow(h2(floor(g)), 5.0) * (0.5 + 0.5 * sin(uTime * 2.0 + h2(floor(g) + 3.0) * 30.0));
      lit = 0.10 + 0.16 * up + 0.42 * ln + 0.6 * sp + 0.9 * fr; al = 0.62 + 0.38 * max(ln, fr);
    } else { float row = floor(g.x); g.y += 0.5 * mod(row, 2.0); vec2 f = vec2(g.x - row, fract(g.y) - 0.5); float d = length(vec2(f.x, 2.0 * f.y)), w = w0;
    float ln = (1.0 - smoothstep(0.05, 0.09 + w, abs(d - 1.0))) * (1.0 - smoothstep(0.25, 0.7, w)); vec2 id = vec2(row - step(1.0, d) * -1.0, floor(g.y));
    float sp = h2(id); sp = pow(sp, 3.0) * (0.55 + 0.45 * sin(uTime * (1.0 + 2.0 * sp) + sp * 40.0));
    lit = 0.10 + 0.20 * up + 0.50 * ln + 0.50 * sp + 0.75 * fr; al = 0.74 + 0.26 * max(ln, fr); } }`,
    `{ // 지느러미·꽃잎: 뿌리에서 끝으로 뻗은 결, 가장자리가 가장 밝다
    if (vU.x > 1900.0) { vec2 g = vU; float up = 0.5 + 0.5 * abs(normalize(normal).y); ${SHARD} al = 0.92; } else {
    float r = abs(fract(vU.y) - 0.5) * 2.0, w = fwidth(vU.y) * 2.0; float rib = smoothstep(0.80 - w, 0.96, r) * (1.0 - smoothstep(0.4, 1.2, w)); float ed = smoothstep(0.80, 1.0, vU.x);
    float run = smoothstep(0.86, 1.0, fract(vU.x * 1.2 - uTime * 0.45 + uSeed));
    lit = 0.20 + 0.55 * rib + 0.75 * ed + 0.30 * run + 0.30 * fr; al = 0.42 + 0.45 * max(rib, ed) + 0.2 * fr; } }`,
    `{ // 네온관: 가운데가 하얗게 타고 가끔 깜빡인다
    float c = 1.0 - fr; float bl = step(0.985, h2(vec2(floor(uTime * 12.0), uSeed))) * 0.7;
    lit = (1.0 - bl); base = mix(base, vec3(1.0), mix(0.22, 0.05, uFoe) * smoothstep(0.45, 0.95, c)); al = 1.0; }`][kind]}
  float scan = 0.88 + 0.12 * step(0.5, fract(vO.y * 26.0 - uTime * 1.6));                       // 주사선
  vec3 col = base * lit * ${['1.35', '1.35', '1.5'][kind]} * scan * uDim + uGlow * (0.35 + fr);
  col = mix(col, vec3(1.6), uFlash);
  if (uFade > 0.0 && h2(floor(vO.xy * 22.0) + floor(vO.z * 22.0)) < uFade) discard;              // 봉인: 네모 조각으로 흩어진다
  outgoingLight = col; diffuseColor.a = clamp(al, 0.0, 1.0) * uOpacity;
#include <opaque_fragment>`);
  };
}
