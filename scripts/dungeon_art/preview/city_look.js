// 네온 도시의 밤빛 — 실시간 화면(미리 보기·게임)이 같이 쓴다.
// 왜: 가로등·가게·광고판이 수천 개라 실시간으로 하나하나 비출 수 없다. 대신 build_city.py 가 바닥 빛을 위에서 본 그림(light.jpg)으로 구워 두고,
//     모든 재질이 자기 자리의 빛을 그 그림에서 읽는다. 가로등 아래 빛줄기는 반투명 원뿔, 젖은 길 반사는 거울 카메라 한 번 더 그리기로 낸다.
import * as THREE from 'three';

// 도시 색 두 벌(scripts/dungeon_art/city_theme.py 와 같은 뜻): 기본 = 청록 밤거리, neon = 네온시티(남보라 밤, 분홍·파랑). lights.json 의 theme 로 고른다
export const THEMES = {
  base: { env: [[0.10, 0.17, 0.17], [0.012, 0.03, 0.04], [0.05, 0.045, 0.04]], panels: [0xffb070, 0x70ffe0, 0xff5080, 0xfff0d0, 0x60a0ff], bar: 0xe6fff4, cone: [0.80, 1.0, 0.92], sh: [0.82, 1.04, 1.02], hi: [1.06, 1.0, 0.90], lift: [0.004, 0.012, 0.013], sat: 1.26,
    day: { fog: 0xe6dbc7, sky: 0x5c9edb, env: [0x5c9edb, 0xe6dbc7, 0x6e6a62], sun: 0xffd294, power: 5.2, hemi: [0xc4dcf0, 0x6e6354, 0.7], from: [-330, 400, 330], envK: 1.0, exposure: 1.2 },
    fog: 0x1b2c2f, sky: 0x030612, hemi: [0x9cc8c4, 0x2a2622], dir: 0xbfe6e0, wet: 2.2 },
  neon: { env: [[0.07, 0.08, 0.17], [0.008, 0.012, 0.040], [0.022, 0.024, 0.036]], panels: [0xff60d0, 0x60b0ff, 0xb080ff, 0xe8e0ff, 0x50a0ff], bar: 0xe4e8ff, cone: [0.84, 0.86, 1.0], sh: [0.94, 0.95, 1.10], hi: [1.03, 0.985, 1.02], lift: [-0.022, -0.022, -0.012], sat: 1.30,
    day: { fog: 0xcfa6ea, sky: 0x2f4cc4, env: [0x4a68d0, 0xd8b4e4, 0x4c4858], sun: 0xffd9b8, power: 9.0, hemi: [0xb8c4f0, 0x6a6070, 1.7], from: [-470, 395, -30], envK: 0.85, exposure: 1.15 },      // 라일락 하늘에 낮게 비치는 해(렌더와 같은 방향)
    fill: [[0xd838ff, [0.806, 0.407, -0.429]], [0x2f7dff, [-0.806, 0.407, 0.429]]],      // 벽 한쪽은 분홍, 반대쪽은 파랑으로 물드는 도시 빛(렌더의 nv_film sunmag·suncya)
    fog: 0x12162e, sky: 0x03040f, hemi: [0x8890c8, 0x1a1a24], dir: 0xc4c8ff, wet: 1.6, wear: true, air: 0.13, live: true, gloss: 1.0 },
};
const rgb = (a) => `vec3(${a.map((v) => v.toFixed(3)).join(', ')})`;

const FLOOR = /^(far_)?(ground|walk|curb|mark_w|mark_y|decal|void)/;

export async function loadLook(base, renderer) {
  const [tex, info] = await Promise.all([new THREE.TextureLoader().loadAsync(base + (/neon\/$/.test(base) ? 'light.webp' : 'light.jpg')), fetch(base + 'lights.json').then((r) => r.json())]);
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const theme = THEMES[info.theme] || THEMES.base; let wear = null;
  if (theme.wear) { wear = await new THREE.TextureLoader().loadAsync(new URL('./wear.jpg', import.meta.url).href); wear.colorSpace = THREE.NoColorSpace; wear.wrapS = wear.wrapT = THREE.RepeatWrapping; wear.anisotropy = tex.anisotropy; }
  return {
    lamps: info.lamps, theme,
    u: { uLm: { value: tex }, uLh: { value: info.half }, uLk: { value: 1 }, uRt: { value: null }, uRm: { value: new THREE.Matrix4() }, uRk: { value: 0 }, uRl: { value: 1.2 }, uT: { value: 0 }, uWe: { value: wear }, uAir: { value: theme.air || 0 }, uRo: { value: null }, uRz: { value: null }, uRb: { value: null }, uRn: { value: 0 }, uWd: { value: null }, uWn: { value: 0 } },
  };
}

// 가게 안 아홉 곳의 그림과 깊이(build_rooms.py). 첫 화면 뒤에 받는다. 없으면 도시 파일에 든 흐린 그림을 그대로 쓴다
export async function loadRooms(look, base = './') {
  const get = (n) => Promise.all(['rooms', 'rooms_z'].map((f) => new THREE.TextureLoader().loadAsync(base + f + n + '.webp')));      // PC 는 두 배 그림(_2x), 휴대폰은 작은 것. 두 배가 없으면 작은 것
  const [c, z] = LITE ? await get('') : await get('_2x').catch(() => get(''));
  for (const t of [c, z]) { t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } c.colorSpace = THREE.SRGBColorSpace; c.anisotropy = 4; z.colorSpace = THREE.NoColorSpace; z.generateMipmaps = false; z.minFilter = z.magFilter = THREE.NearestFilter;
  look.u.uRo.value = c; look.u.uRz.value = z; look.u.uRn.value = 1;
  try { const b = await new THREE.TextureLoader().loadAsync(base + 'rooms_b.webp'); b.flipY = false; b.colorSpace = THREE.NoColorSpace; look.u.uRb.value = b; look.u.uRn.value = 2; } catch { /* 뒷그림이 없으면 물건 뒤가 두 겹으로 보일 뿐이다 */ }      // 위 절반 색, 아래 절반 깊이라 색 변환은 읽는 쪽에서 한다
}

const LITE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;      // 휴대폰: 정교한 모형을 더 가까이서, 더 적게
// 휴대폰: 건물 벽 그림을 반으로 줄이고(가까운 창은 계산으로 또렷하게 그린다), 올리고 남은 사본을 비운다. 이전 도시(기본 색)는 창 계산이 없어 줄이지 않고 사본만 비운다.
// 왜: 그림만 429 MB 라 메모리가 적은 휴대폰에서는 페이지가 저절로 꺼질 수 있다. PC 에서는 아무것도 하지 않는다. 처음 그리기 전에 한 번 부른다
export function slim(root, renderer, look) {
  if (!LITE) return 0; const done = new Set(), all = new Set();
  root.traverse((o) => { const m = o.isMesh && o.material; if (!m || Array.isArray(m)) return; for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap']) { const t = m[k]; if (!t || all.has(t)) continue; all.add(t); const i = t.image, big = look.theme.wear && (/^fac_/.test(m.name) && (k === 'map' || k === 'emissiveMap') || m.name === 'shop' && k === 'map'); if (!big || !i || i.width < 1024 || done.has(t.source)) continue;
    done.add(t.source); const c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; const x = c.getContext('2d'); if (!x) continue; x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); t.source.data = c; t.needsUpdate = true; i.close?.(); } });
  for (const t of all) if (t.image?.width) renderer.initTexture(t); const src = new Set([...all].map((t) => t.source)); for (const s of src) { const i = s.data; if (i?.close) i.close(); else if (i?.getContext) i.width = i.height = 0; }      // 그래픽 장치에 올린 뒤에는 쓰지 않는다
  return all.size;
}

// 둘레 그림을 아홉 계수로: 거친 면(벽·바닥)이 받는 둘레 빛은 방향에 따라 천천히만 바뀌므로, 그림을 매번 여러 번 읽는 대신 식 하나로 낸다(한 장면의 13~20%).
// 시작할 때 방향 26곳의 실제 값을 그려서 읽고 최소제곱으로 맞춘다. 반들거리는 면(거칠기 0.5 아래)은 그대로 그림을 읽는다
const SHB = (x, y, z) => [1, x, y, z, x * y, y * z, z * x, x * x - z * z, 3 * y * y - 1];
export function envFit(renderer, env, intensity) {
  const s = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }), m = new THREE.MeshStandardMaterial({ roughness: 1 }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), c = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 9), tone = renderer.toneMapping, was = renderer.getRenderTarget(), px = new Uint16Array(16), A = [], Y = [];
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(iblIrradiance, 1.0);').replace(/#include <(tonemapping|colorspace|premultiplied_alpha|dithering)_fragment>/g, ''); }; s.environment = env; s.environmentIntensity = intensity; s.add(q); renderer.toneMapping = THREE.NoToneMapping;
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    if (!x && !y && !z) continue; const v = new THREE.Vector3(x, y, z).normalize(); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v); c.up.set(0, Math.abs(v.y) > 0.9 ? 0 : 1, Math.abs(v.y) > 0.9 ? 1 : 0); c.position.copy(v).multiplyScalar(2); c.lookAt(0, 0, 0);
    renderer.setRenderTarget(rt); renderer.render(s, c); renderer.readRenderTargetPixels(rt, 0, 0, 2, 2, px); A.push(SHB(v.x, v.y, v.z)); Y.push([0, 1, 2].map((k) => THREE.DataUtils.fromHalfFloat(px[k])));
  }
  renderer.setRenderTarget(was); renderer.toneMapping = tone; rt.dispose(); m.dispose(); q.geometry.dispose(); if (!Y.every((v) => v.every((a) => a > 0 && a < 1e3))) return null;      // 값을 못 읽는 기기: 부르는 쪽이 원래 방식(그림 읽기)을 쓴다
  const n = 9, M = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => A.reduce((a, r) => a + r[i] * r[j], 0)), ...[0, 1, 2].map((k) => A.reduce((a, r, t) => a + r[i] * Y[t][k], 0))]);      // 정규방정식을 소거로 푼다
  for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let k = i; k < n + 3; k++) M[r][k] -= f * M[i][k]; } }
  return M.map((r, i) => new THREE.Vector3(r[n] / r[i], r[n + 1] / r[i], r[n + 2] / r[i]));
}
const ENV_FIT = `uniform vec3 uSh[9];
vec3 envE(vec3 v){ return max(uSh[0] + uSh[1] * v.x + uSh[2] * v.y + uSh[3] * v.z + uSh[4] * (v.x * v.y) + uSh[5] * (v.y * v.z) + uSh[6] * (v.z * v.x) + uSh[7] * (v.x * v.x - v.z * v.z) + uSh[8] * (3.0 * v.y * v.y - 1.0), vec3(0.0)); }
vec3 envR(vec3 view, vec3 n, float r){ vec3 a = vec3(0.0); float k = smoothstep(0.45, 0.58, r); if (k > 0.0) { vec3 q = normalize(mix(reflect(-view, n), n, r * r)); a = envE(inverseTransformDirection(q, viewMatrix)) * RECIPROCAL_PI * k; } if (k < 1.0) a += getIBLRadiance(view, n, r) * (1.0 - k); return a; }`;
// 벽 잔무늬(build_walls.py). 이것도 첫 화면 뒤에 받는다
export async function loadWalls(look, base = './') {
  const t = await new THREE.TextureLoader().loadAsync(base + 'walls.jpg'); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; look.u.uWd.value = t; look.u.uWn.value = 1;
}
const PANE = { dark: 0, rust: 0, ora: 0, mix: 0, mint: 1, mag: 1, cya: 1, blu: 2, vio: 2, glass: 2, sand: 3, slate: 3 };
const FRAME = (style) => `
  pK = 1.0 - smoothstep(PANE_FAR.x, PANE_FAR.y, length(vViewPosition));
  if (pK > 0.0) {      // 창 자리와 창틀을 그림 대신 선으로: 가까이서도 또렷하다. pI = 유리 안쪽인지, pK = 가까운 정도
    vec2 g = vMapUv * 8.0; pC = floor(g); pP = (g - pC) * 128.0; ${['float bg = step(0.5, textureLod(metalnessMap, (pC * 128.0 + vec2(17.0, 60.0)) / 1024.0, 0.0).b); pW = vec4(mix(24.0, 10.0, bg), mix(104.0, 118.0, bg), 30.0, 100.0);', 'float hf = step(64.0, pP.x) * 64.0; pW = vec4(3.0 + hf, 61.0 + hf, 34.0, 108.0);', 'float hf = step(64.0, pP.x) * 64.0; pW = vec4(3.0 + hf, 61.0 + hf, 20.0, 124.0);', 'pW = vec4(42.0, 86.0, 8.0, 104.0);'][style]}
    vec2 lo = pP - pW.xz, hi = pW.yw - pP, e2 = min(lo, hi); float ed = min(e2.x, e2.y), a = max(max(fwidth(vMapUv.x), fwidth(vMapUv.y)) * 1024.0 * 0.7, 0.05); pI = smoothstep(-a, a, ed) * (1.0 - step(4.0, ed) * smoothstep(0.40, 0.50, roughnessFactor));
    ${style === 0 ? `float ac = step(0.40, textureLod(roughnessMap, (pC * 128.0 + vec2(pW.x + 26.0, pW.w - 12.0)) / 1024.0, 0.0).g); vec2 b = pP - vec2(pW.x + 26.0, pW.w - 11.0), be = vec2(22.0, 15.0) - abs(b); float bd = min(be.x, be.y), ab = ac * smoothstep(-a, a, bd); pI = max(pI, smoothstep(-a, a, ed)) * (1.0 - ab) * smoothstep(-a, a, abs(pP.x - 64.0) - 2.6);` : ''}
    float fr = smoothstep(-4.5 - a, -4.5 + a, ed) * (1.0 - smoothstep(-a, a, ed)), ln = pK * (1.0 - smoothstep(1.0, 3.0, a));
    if (ed < 7.0) diffuseColor.rgb = mix(diffuseColor.rgb, textureLod(map, (pC * 128.0 + vec2(mix(pW.x, pW.y, 0.3), mix(pW.z, pW.w, 0.3))) / 1024.0, ${LITE ? '1.0' : '2.0'}).rgb, pI * pK);
    roughnessFactor = mix(roughnessFactor, 0.09, pI * pK); metalnessFactor = mix(metalnessFactor, 0.88, pI * pK);
    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, rt = dFdx(-vViewPosition); rt = normalize(rt - nonPerturbedNormal * dot(rt, nonPerturbedNormal) - up * dot(rt, up)) * sign(dFdx(vMapUv.x) + 1e-9); vec2 dr = e2.x < e2.y ? vec2(lo.x < hi.x ? 1.0 : -1.0, 0.0) : vec2(0.0, lo.y < hi.y ? -1.0 : 1.0);
    normal = normalize(mix(normal, nonPerturbedNormal + (rt * dr.x + up * dr.y) * 0.45, fr * ln)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.045, 0.065), fr * ln * 0.85); roughnessFactor = mix(roughnessFactor, 0.42, fr * ln); metalnessFactor = mix(metalnessFactor, 0.35, fr * ln);
    ${style === 0 ? `{ float mu = (1.0 - smoothstep(-a, a, abs(pP.x - 64.0) - 2.6)) * smoothstep(-a, a, ed) * (1.0 - ab) * ln; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.045, 0.065), mu); roughnessFactor = mix(roughnessFactor, 0.42, mu); metalnessFactor = mix(metalnessFactor, 0.35, mu); normal = normalize(mix(normal, nonPerturbedNormal + rt * clamp((pP.x - 64.0) / 2.6, -1.0, 1.0) * 0.5, mu)); }      // 가운데 창살
    if (ab * pK > 0.0) {      // 창에 낀 실외기: 왼쪽에 둥근 바람개비 망, 오른쪽에 가로 날개
      vec2 c = b - vec2(-6.5, 0.0); float rr = length(c), fan = 1.0 - smoothstep(11.6 - a, 11.6 + a, rr), ring = 0.5 + 0.5 * sin(rr * 3.3), sp = 0.5 + 0.5 * sin(atan(c.y, c.x) * 5.0 + 0.8), lv = 1.0 - smoothstep(0.8, 2.2, a), sl = step(8.0, b.x) * step(b.x, 19.0) * step(abs(b.y), 11.0), v = 0.17; v = mix(v, mix(0.05, 0.035 + 0.05 * sp + 0.09 * smoothstep(0.55, 0.9, ring), lv), fan); v = mix(v, mix(0.09, 0.17 - 0.13 * smoothstep(0.45, 0.7, fract(b.y / 3.4)), lv), sl); v *= mix(0.55, 1.0, smoothstep(0.0, 2.0, bd)) * (1.0 - 0.35 * smoothstep(4.0, 15.0, b.y));
      float k = ab * pK; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(v, v, v * 1.12), k); roughnessFactor = mix(roughnessFactor, 0.55, k); metalnessFactor = mix(metalnessFactor, 0.15, k); vec2 dn = be.x < be.y ? vec2(sign(b.x), 0.0) : vec2(0.0, -sign(b.y)); normal = normalize(mix(normal, nonPerturbedNormal + (rt * dn.x + up * dn.y) * 0.6 * (1.0 - smoothstep(1.0, 2.5, bd)), k));
    }` : ''}
  }
`;
// 22 m 안쪽의 벽에만: 이음매·못·환기구·물때·긁힘. 좌표축은 이 도시 길의 방향(0.558 라디안)에 맞춰 돌려 벽을 따라 곧게 간다. 셔터는 살을 계산으로 세운다
const WALL = (kind, style = 0) => `
  { vec3 wx = dFdx(vLw), wy = dFdy(vLw), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float wk = uWn * (1.0 - smoothstep(13.0, 22.0, length(vViewPosition)));
    ${kind === 'shop' ? `vec2 g = vMapUv * 2048.0, gx = dFdx(g), gy = dFdy(g), cl = floor(g / vec2(512.0, 341.0)), gq = g - cl * vec2(512.0, 341.0); float kd = mod(cl.x + cl.y * 4.0, 12.0); bool sh = abs(kd - 2.0) < 0.5 || abs(kd - 7.0) < 0.5; if (!sh) wk = 0.0;
    if (abs(kd - 11.0) < 0.5 && gq.x > 20.0 && gq.x < 492.0 && gq.y > 46.0 && gq.y < 310.0) {      // 창고 문: 접히는 판 여섯 장. 판마다 누른 네모 넷과 가는 골, 이음매 밑의 그늘, 아래로 갈수록 짙은 때
      float fw = 1.0 - smoothstep(0.5, 1.6, length(vec2(gx.y, gy.y))); vec2 u = vec2((gq.x - 20.0) / 118.0, (gq.y - 34.0) / 44.0), f = fract(u), e = min(f, 1.0 - f) * vec2(118.0, 44.0) - vec2(9.0, 8.0); float in_ = smoothstep(0.0, 2.0, min(e.x, e.y)), s1 = smoothstep(0.0, 1.0, min(e.x, e.y)) - smoothstep(2.0, 3.4, min(e.x, e.y));
      vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, rt = normalize(dFdx(-vViewPosition)) ; rt = normalize(rt - normal * dot(rt, normal) - up * dot(rt, up)) * sign(gx.x + 1e-6); vec2 dr = e.x < e.y ? vec2(f.x < 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < 0.5 ? 1.0 : -1.0);
      normal = normalize(normal + (rt * dr.x + up * dr.y) * 0.55 * s1 * fw + up * (0.5 - fract(gq.y / 5.5)) * 0.30 * in_ * fw); float gap = smoothstep(0.90, 0.96, f.y) + (1.0 - smoothstep(0.0, 0.05, f.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.055, 0.075), 0.85) * (1.0 - 0.75 * gap) * mix(1.0, 0.80, in_) * (1.0 - 0.45 * smoothstep(190.0, 310.0, gq.y)); roughnessFactor = 0.52 + 0.18 * in_; wk = uWn * (1.0 - smoothstep(13.0, 22.0, length(vViewPosition)));
    }
    if (sh && gq.x > 26.0 && gq.x < 486.0 && gq.y > 30.0) { float fw = 1.0 - smoothstep(0.16, 0.40, length(vec2(gx.y, gy.y)) / 9.0), sl = fract((gq.y - 30.0) / 9.0); normal = normalize(normal + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * (0.45 - sl) * 1.3 * fw); diffuseColor.rgb *= mix(1.0, mix(1.12, 0.18, smoothstep(0.80, 0.93, sl)), fw); }` : ''}
    ${kind === 'fac' ? FRAME(style) : ''}
    ${kind === 'fac' ? 'normal = normalize(mix(normal, nonPerturbedNormal, 0.93 * (1.0 - smoothstep(0.20, 0.42, roughnessFactor))));      // 창유리: 흐린 요철 그림이 반사를 녹은 비닐처럼 구겨 놓던 것을 편다' : ''}
    if (wk > 0.0) {
      vec3 wn = normalize(cross(wx, wy));
      if (abs(wn.y) < 0.5) {
        vec2 A = vec2(0.848, 0.530), B = vec2(-0.530, 0.848); vec2 D = abs(dot(wn.xz, A)) > 0.62 ? B : A; vec2 t = vec2(dot(vLw.xz, D), -vLw.y) / 4.0, tx = vec2(dot(wx.xz, D), -wx.y) / 4.0, ty = vec2(dot(wy.xz, D), -wy.y) / 4.0; float lv = max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty)) + 1e-12) + 10.0);
        vec3 c = textureLod(uWd, t, lv).rgb; ${kind === 'fac' ? 'wk *= smoothstep(0.30, 0.48, roughnessFactor) * 0.75;' : ''} float hs = ${kind === 'fac' ? '0.010' : kind === 'shop' ? '0.006' : '0.026'} * wk;
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); normal = normalize(abs(dt) * normal - sign(dt) * ((textureLod(uWd, t + tx, lv).r - c.r) * r1 + (textureLod(uWd, t + ty, lv).r - c.r) * r2) * hs);
        ${kind === 'full' ? 'diffuseColor.rgb *= mix(1.0, 0.35 + 1.1 * c.r, wk);' : ''} diffuseColor.rgb *= 1.0 - 0.62 * c.g * wk; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.8 + 0.012, c.b * 0.5 * wk); roughnessFactor = clamp(roughnessFactor + (c.g * 0.18 - c.b * 0.16) * wk, 0.06, 1.0);
      }
    } }`;

// 가게 유리 너머를 실제 방처럼: 눈길을 방 안으로 조금씩 밀어 넣어 깊이 그림과 만나는 곳의 색을 읽는다. 방 크기·보는 자리는 build_rooms.py 의 RW·RH·RD_·EYE·EH 와 같아야 한다
const ROOM = `
#define RM_N ${LITE ? '30.0' : '48.0'}
#define RM_PX ${LITE ? '9.0' : '5.0'}
#define RM_F ${LITE ? 3 : 8}
uniform sampler2D uRo, uRz, uRb; uniform float uRn;
vec2 rmP(vec3 p){ float k = 4.5 / (4.5 + p.y); return clamp(vec2(((p.x - 2.79) * k + 2.79) / 5.58, 1.0 - ((p.z - 1.6) * k + 1.6) / 3.3), vec2(0.004), vec2(0.996)); }
float rmZ(vec2 q){ vec3 t = textureLod(uRz, q, 0.0).rgb * 255.0; return (floor(t.r + 0.5) + mod(floor(t.b + 0.5), 8.0) * 0.125) * 0.0243137; }      // 6.2 / 255
float rmB(vec2 q, vec2 o){ return textureLod(uRb, vec2(0.0, 0.5) + (q + o) * vec2(1.0, 0.5) / 3.0, 0.0).r * 6.2; }      // 뒷그림의 깊이
bool rmIn(vec2 uv, vec3 nv, out vec3 col){      // nv = 카메라에서 잰 자리(vViewPosition). 도시 좌표(수백 m)의 화소 차이로 면 방향을 구하면 가까이서 오차가 커져 곧은 선이 자글거린다
  vec2 g = uv * 2048.0, s = vec2(512.0, 341.0), c = floor(g / s), q = g - c * s; float k = mod(c.x + c.y * 4.0, 12.0), r = k < 1.5 ? k : k < 2.5 ? -1.0 : k < 6.5 ? k - 1.0 : k < 7.5 ? -1.0 : k < 10.5 ? k - 2.0 : -1.0;
  vec2 w = (q - vec2(18.0, 30.0)) / vec2(476.0, 281.0), sx = dFdx(g), sy = dFdy(g); if (uRn < 0.5 || r < 0.0 || w.x < 0.0 || w.x > 1.0 || w.y < 0.0 || w.y > 1.0) return false;
  vec3 px = dFdx(vLw), py = dFdy(vLw), N = normalize((vec4(cross(dFdx(nv), dFdy(nv)), 0.0) * viewMatrix).xyz), V = vLw - cameraPosition; if (dot(N, V) > 0.0) N = -N; vec3 T = normalize(vec3(N.z, 0.0, -N.x)); T *= sign(sx.x * dot(px, T) + sy.x * dot(py, T));
  vec3 d = vec3(dot(V, T), max(-dot(V, N), 1e-3), V.y); d /= d.y; vec3 p = vec3(w.x * 5.58, 0.0, (1.0 - w.y) * 3.3); vec2 o = vec2(mod(r, 3.0), floor(r / 3.0)), a = w; float far = smoothstep(16.0, 26.0, length(V)), z = 0.0, e = 0.0, bk = 0.0;
  if (far < 1.0) {
    float zb = min(6.0, min(d.x > 0.0 ? (5.56 - p.x) / d.x : d.x < 0.0 ? (0.02 - p.x) / d.x : 9.0, d.z > 0.0 ? (3.28 - p.z) / d.z : d.z < 0.0 ? (0.02 - p.z) / d.z : 9.0)), hit = 0.0, n = clamp(ceil(length((rmP(p + d * zb) - a) * vec2(680.0, 402.0)) / RM_PX), 8.0, RM_N), st = zb / n;      // zb = 방의 벽·천장·바닥까지. 걸음 수는 그림 위를 지나는 길이로: 정면은 몇 걸음, 비스듬하면 촘촘히(의자 다리가 끊기지 않게)
    e = -rmZ((a + o) / 3.0);
    for (int i = 1; i <= int(RM_N); i++) { if (float(i) > n) break;      // 앞에 있다가 뒤로 넘어간 자리에서, 물건 두께(둘째 칸)보다 덜 뒤면 부딪힌 것이고 더 뒤면 그 뒤로 지나간 것이다
      float z0 = z, z1 = st * float(i); if (z1 < floor(textureLod(uRz, (rmP(p + d * (z0 + z1) * 0.5) + o) / 3.0, 0.0).b * 31.875 + 0.01) * 0.19451) { z = z1; e = -1.0; continue; }      // 둘레에 닿을 것이 없다
      for (int f = 1; f <= RM_F; f++) {
        float zn = mix(z0, z1, float(f) / float(RM_F)), en = zn - rmZ((rmP(p + d * zn) + o) / 3.0);
        if (e < 0.0 && en >= 0.0) { float lo = z, hi = zn, rh = en; for (int j = 0; j < 3; j++) { float m = 0.5 * (lo + hi), rm = m - rmZ((rmP(p + d * m) + o) / 3.0); if (rm >= 0.0) { hi = m; rh = rm; } else lo = m; }
          float th = textureLod(uRz, (rmP(p + d * hi) + o) / 3.0, 0.0).g; if (rh < th * th * 1.5 + 0.012) { z = hi; hit = 1.0; break; } }
        z = zn; e = en;
      }
      if (hit > 0.5) break;
    }
    vec3 P = p + d * z; if (hit < 0.5 || min(min(P.x, 5.58 - P.x), min(P.z, 3.3 - P.z)) < 0.065) z = zb;      // 벽·천장에 붙은 것(등·벽보)은 깊이 눈금이 거칠어 가장자리가 계단진다 → 면에 바로 찍는다
    if (uRn > 1.5) {      // 물건 뒤로 지나간 눈길: 앞그림의 그 자리에는 물건이 찍혀 있어 그대로 읽으면 두 겹으로 보인다 → 물건을 치운 뒷그림에서. 번진 가장자리까지(둘레의 앞 물건이 여기서는 딴 데로 비켜 보일 때)
      vec2 q0 = rmP(p + d * z); float nz = floor(textureLod(uRz, (q0 + o) / 3.0, 0.0).b * 31.875 + 0.01) * 0.19451; bool gh = z - nz > 0.35 && length((rmP(p + d * nz) - q0) * vec2(680.0, 402.0)) > 4.0;
      if (hit < 0.5 ? gh || z - rmZ((q0 + o) / 3.0) > 0.15 : gh && abs(rmB(q0, o) - z) < 0.2) { bk = 1.0; if (hit < 0.5) for (int i = 0; i < 4; i++) z = min(zb, rmB(rmP(p + d * z), o)); }
    }
    a = rmP(p + d * z); if (bk < 0.5) a = mix(a, w, far);
  }
  vec2 rs = vec2(textureSize(uRo, 0)) / 3.0, u = sx / s * rs * 1.08, v = sy / s * rs * 1.2; float lv = max(0.0, 0.5 * log2(max(dot(u, u), dot(v, v)) + 1e-9));
  if (bk > 0.5) { col = textureLod(uRb, (clamp(a, vec2(0.004), vec2(0.996)) + o) * vec2(1.0, 0.5) / 3.0, max(0.0, lv + log2(float(textureSize(uRb, 0).x) / float(textureSize(uRo, 0).x)))).rgb; col = pow(col, vec3(2.2)); if (far > 0.0) col = mix(col, textureLod(uRo, (w + o) / 3.0, lv).rgb, far); }
  else col = textureLod(uRo, (a + o) / 3.0, lv).rgb;
  float b = abs(mod(q.x - 18.0 + 79.33, 158.67) - 79.33); col *= smoothstep(3.0, 4.6, b) * (0.80 + 0.20 * smoothstep(0.0, 0.03, min(w.y, 1.0 - w.y)));      // 유리 칸막이
  return true;
}`;

// 불 켜진 창 안을 가까이서는 방으로: 천장·벽·바닥을 눈길로 따라가 깊이가 생긴다. 색과 켜짐은 멀리서 보던 벽 그림의 그 창에서 읽어, 다가갈 때 바뀌지 않는다.
// 창 자리(한 칸 128점 안의 왼쪽·오른쪽·위·아래)는 nv_street.py facade_tile 의 네 양식과, 칸 크기 1.9 × 2.8 m 는 nv_textures.py 의 WIN_W·WIN_H 와 같아야 한다
const WINDOW = (style) => `
  { float fk = pK; vec4 w = pW; vec2 P = pP, cell = pC, g = vMapUv * 8.0;
    if (fk > 0.0 && P.x > w.x - 9.0 && P.x < w.y + 9.0 && P.y > w.z - 9.0 && P.y < w.w + 9.0) {
      vec3 lit = textureLod(emissiveMap, (cell * 128.0 + vec2(mix(w.x, w.y, 0.5), mix(w.z, w.w, 0.28))) / 1024.0, ${LITE ? '2.6' : '3.6'}).rgb;
      if (max(lit.r, max(lit.g, lit.b)) > 0.012) {
        vec3 vx = dFdx(-vViewPosition), vy = dFdy(-vViewPosition), N = normalize(cross(vx, vy)), V = -vViewPosition; if (dot(N, V) > 0.0) N = -N; vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, T = normalize(cross(up, N)); T *= sign(dFdx(g.x) * dot(vx, T) + dFdy(g.x) * dot(vy, T));
        vec3 id = vec3(cell, step(64.0, w.x + 3.0) * 5.0);      // 창 하나에 값 하나(벽 그림의 칸 번호는 벽을 따라 계속 커진다)
        float h1 = fract(sin(dot(id, vec3(12.99, 78.23, 37.72))) * 43758.5), h2 = fract(h1 * 97.13), h3 = fract(h1 * 371.7);
        vec3 d = vec3(dot(V, T), dot(V, up), max(-dot(V, N), 1e-3)); d /= d.z; vec3 p = vec3((P.x - (w.x + w.y) * 0.5) * 0.01484, (124.0 - P.y) * 0.02188, 0.0); float W = 1.15 + h3 * 0.8, D = 2.2 + 1.8 * h2, H = 2.62;
        vec3 k = vec3(d.x > 0.0 ? (W - p.x) / max(d.x, 1e-4) : (W + p.x) / max(-d.x, 1e-4), d.y > 0.0 ? (H - p.y) / max(d.y, 1e-4) : p.y / max(-d.y, 1e-4), D); float z = min(k.x, min(k.y, k.z)); vec3 q = p + d * z; float px = fwidth(P.x) * 0.0148 + 0.004;
        float lamp = smoothstep(px * 2.0, 0.0, abs(q.x - (h3 - 0.5) * 0.8) - 0.16) * smoothstep(px * 4.0, 0.0, abs(q.z - D * 0.5) - 0.55), c = z == k.z ? 0.48 + 0.26 * q.y / H : z == k.y ? (d.y > 0.0 ? 0.62 + 3.4 * lamp : 0.15) : 0.26 + 0.16 * q.y / H; vec3 a = vec3(W - abs(q.x), min(q.y, H - q.y), D - q.z); c *= 0.62 + 0.38 * smoothstep(0.0, 0.45, min(z == k.x ? 9.0 : a.x, min(z == k.y ? 9.0 : a.y, z == k.z ? 9.0 : a.z)));
        if (z == k.z) { vec2 f = vec2(q.x - (h2 - 0.5) * W, q.y - 1.55); float fr = max(abs(f.x) - 0.32, abs(f.y) - 0.24); c *= mix(1.0, fr < -0.03 ? 0.55 + 0.5 * step(0.0, sin(f.x * 17.0 + h1 * 9.0) * 0.12 - f.y) : 0.25, step(fr, 0.0) * step(0.35, h3)); }      // 뒷벽의 액자
        { float zf = D * 0.70; vec3 f = p + d * zf; if (z > zf) { float x = f.x / 0.62 + h1 * 7.0, n = fract(sin(floor(x) * 91.7 + h1 * 311.0) * 4375.5), hh = n < 0.42 ? 0.0 : n < 0.75 ? 0.78 : 1.9; float m = smoothstep(px, -px, f.y - hh) * step(abs(f.x), W); if (hh > 1.0) m *= 1.0 - 0.45 * smoothstep(0.42, 0.46, fract(f.y / 0.38)) * step(abs(fract(x) - 0.5), 0.40) * step(0.35, fract(sin(floor(f.y / 0.38) * 37.0 + floor(f.x / 0.11) * 9.1) * 731.3)); c = mix(c, hh > 1.0 ? 0.10 : 0.07, m); if (n > 0.42 && n < 0.58) c = mix(c, 0.05, smoothstep(px, -px, length(vec2((fract(x) - 0.5) * 0.62, f.y - 1.02) / vec2(0.7, 1.0)) - 0.17)); } }      // 책상·책장·의자 등받이
        if (h2 < 0.20) { float dr = mix(w.z, w.w, 0.35 + 0.6 * h3), s = fract(P.y / 4.6); c = mix(c, 0.16 + 0.16 * s, step(P.y, dr) * mix(0.72, smoothstep(0.22, 0.34, s), smoothstep(0.35, 0.12, fwidth(P.y) / 4.6))); }      // 블라인드
        else if (h2 < 0.38) { float e = mix(w.x, w.y, h3 < 0.5 ? 0.30 + 0.3 * h1 : 0.70 - 0.3 * h1); c = mix(c, 0.24 + 0.09 * sin(P.x * 0.95 + sin(P.y * 0.05) * 0.8), h3 < 0.5 ? smoothstep(e + 0.6, e - 0.6, P.x) : smoothstep(e - 0.6, e + 0.6, P.x)); }      // 커튼
        totalEmissiveRadiance = mix(totalEmissiveRadiance, fwE * lit * mix(0.05, c * 1.9, pI), fk * (pI > 0.0 || roughnessFactor < 0.5 ? 1.0 : 0.0));
      }
    } }`;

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
  const live = look.theme.live ? { led: 1, blade: 2, signs: 2, shop: 3 }[m.name] : 0;      // 전광판은 줄이 훑고 가끔 어긋나고, 간판 몇 개는 깜빡이고, 가게 유리에는 얼룩이 있다. crisp = 가까이서 확대될 때 그림 경계를 또렷하게
  const shiny = !!look.theme.gloss && /^(kit|glass|hull|shop|fac_.*)$/.test(m.name || '');      // 차체·유리·매끈한 물건: 둘레 거리 불빛이 비친다
  const worn = !!look.theme.wear && /^(ground|walk|mark_|curb)/.test(m.name || ''), air = !!look.theme.air;
  const wall = !look.theme.wear ? '' : /^fac_/.test(m.name || '') ? 'fac' : m.name === 'shop' ? 'shop' : /^(trim_|conc|metal(_d)?$|skel)/.test(m.name || '') ? 'full' : '';
  const fit = !!look.u.uSh, roof = !!look.theme.wear && m.name === 'roof';
  const film = !!look.theme.wear && m.name === 'decal'; if (film) { m.transparent = true; m.alphaTest = 0.03; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; }      // 벽보·낙서 가장자리를 부드럽게. 바닥의 기름·땜질은 아래에서 얇은 막으로(바닥의 젖은 반사가 비치게)
  const prev = m.onBeforeCompile, wet = reflect && /^(ground|walk|mark_)/.test(m.name || ''), key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, look.u);
    // 용량을 줄이려고 법선을 뺀 물건이 많다. 그림자 자리를 법선만큼 밀 때 길이 0 을 정규화하면 값이 깨져 그림자가 통째로 사라진다 → 법선이 없으면 밀지 않는다
    sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('inverseTransformDirection( transformedNormal, viewMatrix )', '(dot(transformedNormal, transformedNormal) > 1e-6 ? inverseTransformDirection(transformedNormal, viewMatrix) : vec3(0.0))'))
      .replace('#include <common>', '#include <common>\nvarying vec3 vLw, vLp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    vLp = transformed * length(instanceMatrix[0].xyz); q = instanceMatrix * q;      // 물건에 붙은 좌표: 차가 달려도 때 무늬가 미끄러지지 않는다
  #endif
    vLw = (modelMatrix * q).xyz;
  #ifndef USE_INSTANCING
    vLp = vLw;
  #endif
  }`);
    const bare = !m.map && !(m.emissive && m.emissive.getHex() !== 0) || m.name === 'kit';     // 그림이 없는 단색 부품·물건: 때와 얼룩을 계산으로 얹는다
    const cheap = bare && !!look.theme.wear;      // 때 무늬를 그림에서 읽는다: 잡음 계산(화소마다 해시 24번)보다 훨씬 가볍다
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
${bare && !cheap ? `float lkH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float lkN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(lkH(i), lkH(i + vec3(1,0,0)), f.x), mix(lkH(i + vec3(0,1,0)), lkH(i + vec3(1,1,0)), f.x), f.y), mix(mix(lkH(i + vec3(0,0,1)), lkH(i + vec3(1,0,1)), f.x), mix(lkH(i + vec3(0,1,1)), lkH(i + vec3(1,1,1)), f.x), f.y), f.z); }` : ''}
varying vec3 vLw; uniform sampler2D uLm; uniform float uLh, uLk; ${live ? 'uniform float uT; float lvH(float n){ return fract(sin(n * 91.7) * 43758.5453); }\nvec3 crisp(sampler2D t, vec2 uv){ vec2 z = vec2(textureSize(t, 0)), p = uv * z, w = fwidth(p); vec3 c = texture2D(t, uv).rgb; if (max(w.x, w.y) > 0.7) return c; vec2 q = p - 0.5, f = fract(q); f = clamp((f - 0.5) / max(w, vec2(0.30)) + 0.5, 0.0, 1.0); return textureLod(t, (floor(q) + 0.5 + f) / z, 0.0).rgb; }' : ''} ${worn || cheap || roof || live === 3 ? 'uniform sampler2D uWe;' : ''} varying vec3 vLp; ${air ? 'uniform float uAir;' : ''} ${live === 3 ? ROOM : ''} ${wall ? 'uniform sampler2D uWd; uniform float uWn;' : ''} ${wall === 'fac' ? `const vec2 PANE_FAR = vec2(${LITE ? '10.0, 16.0' : '24.0, 36.0'}); vec4 pW; vec2 pC, pP; float pK = 0.0, pI = 0.0;` : ''} ${wet ? 'uniform sampler2D uRt; uniform mat4 uRm; uniform float uRk, uRl;' : ''}`)
      .replace('#include <alphatest_fragment>', (film ? `{ vec2 c = floor(vMapUv * 5.0); float k = c.x + c.y * 5.0; if (abs(k - 17.0) < 1.5 && k > 16.5) diffuseColor.a = smoothstep(0.0, 1.0, diffuseColor.a) * 0.62; else if (abs(k - 24.0) < 0.5) diffuseColor.a *= 0.70; }
` : '') + '#include <alphatest_fragment>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (cheap ? `
  { vec3 dx = dFdx(vLp), dy = dFdy(vLp), an = abs(cross(dx, dy)) * vec3(1.0, 1.15, 0.87); vec2 t, tx, ty; if (an.y >= an.x && an.y >= an.z) { t = vLp.xz; tx = dx.xz; ty = dy.xz; } else if (an.x > an.z) { t = vLp.zy; tx = dx.zy; ty = dy.zy; } else { t = vLp.xy; tx = dx.xy; ty = dy.xy; }      // 면이 바라보는 쪽에 맞춰 붙인다. 45도로 깎은 모서리에서 화소마다 방향이 바뀌어 점박이가 되지 않게 축마다 무게를 달리한다
    float lv = 0.5 * log2(max(dot(tx, tx), dot(ty, ty)) + 1e-12) + 9.0, a = textureLod(uWe, t * 0.105, lv - 3.25).g; vec3 b = textureLod(uWe, t * 0.43 + 0.5, lv - 1.22).rgb;      // 흐림 단계를 직접 구한다(textureGrad 는 훨씬 느리다)
    float n = clamp(a * 0.55 + b.g * 0.40 + b.b * 0.30, 0.0, 1.0);
    diffuseColor.rgb *= mix(1.06, 0.42, n); roughnessFactor = clamp(roughnessFactor + mix(-0.03, 0.30, n), 0.05, 1.0); }` : bare ? `
  { float n = lkN(vLw * 1.7) * 0.5 + lkN(vLw * 4.3) * 0.3 + lkN(vLw * 11.0) * 0.2; diffuseColor.rgb *= mix(0.45, 1.08, smoothstep(0.30, 0.66, n)); roughnessFactor = clamp(roughnessFactor + mix(0.28, -0.02, smoothstep(0.38, 0.68, n)), 0.05, 1.0); }` : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (worn ? `
  { vec3 a = texture2D(uWe, vLw.xz / 21.0).rgb, b = texture2D(uWe, vLw.zx / 7.3 + 0.37).rgb; float ck = max(a.r, b.r * a.g), st = a.g * 0.62;      // 큰 무늬와 작은 무늬를 겹쳐 되풀이가 안 보이게
    diffuseColor.rgb *= (1.0 - st) * (1.0 - 0.7 * ck) * mix(1.0, 0.72, b.b); roughnessFactor = clamp(roughnessFactor + ck * 0.5 + (b.g - 0.4) * 0.22, 0.05, 1.0); }` : '') + (roof ? `
  if (length(vViewPosition) < 70.0) {      // 옥상: 방수천 이음매(폭 1.1 m), 자갈결, 물때, 덧댄 자리, 고인 물. 좌표축은 길 방향에 맞춘다
    vec2 g = vec2(dot(vLw.xz, vec2(0.848, 0.530)), dot(vLw.xz, vec2(-0.530, 0.848))), fw = fwidth(g); vec3 a = texture2D(uWe, g / 17.0).rgb, b = texture2D(uWe, g.yx / 3.1 + 0.31).rgb, c = texture2D(uWe, g / 0.9).rgb; float nr = 1.0 - smoothstep(0.02, 0.09, max(fw.x, fw.y)), up = step(0.6, inverseTransformDirection(normalize(normal), viewMatrix).y);
    float s = abs(fract(g.x / 1.1) - 0.5) * 1.1, seam = (1.0 - smoothstep(0.035, 0.05, 0.55 - s)) * nr, lap = (1.0 - smoothstep(0.0, 0.03, abs(0.55 - s - 0.05))) * nr; vec2 pc = floor(g / vec2(5.5, 4.0)), pf = abs(fract(g / vec2(5.5, 4.0)) - 0.5) * vec2(5.5, 4.0); float h = fract(sin(dot(pc, vec2(127.1, 311.7))) * 43758.5), patch_ = step(h, 0.16) * step(pf.x, 0.8 + h * 4.0) * step(pf.y, 0.6 + h * 3.0), st = clamp(a.g * 0.8 + b.g * 0.5, 0.0, 1.0), wet = smoothstep(0.50, 0.66, a.b * 0.7 + a.g * 0.5 - b.b * 0.15) * up;
    diffuseColor.rgb *= mix(1.0, (1.25 - 0.85 * st) * (0.80 + 0.45 * c.b) * (1.0 - 0.45 * lap) * (1.0 + 0.20 * seam) * (1.0 - 0.45 * patch_) * (1.0 - 0.5 * wet), up); roughnessFactor = mix(clamp(0.78 + 0.2 * st - 0.25 * patch_, 0.05, 1.0), 0.10, wet * 0.9); }` : '') + (wall ? WALL(wall, PANE[m.name.slice(4)] ?? 0) : ''))
      .replace('#include <emissivemap_fragment>', (live === 1 ? `
  { float id = floor(vLw.x / 14.0) * 7.0 + floor(vLw.z / 14.0) * 31.0, tk = floor(uT * 11.0), on = step(0.985, lvH(floor(uT * 0.7) + id)), band = floor(vLw.y * 2.2);
    vec2 lu = vEmissiveMapUv + vec2((lvH(band + tk) - 0.5) * 0.02 * on * step(0.6, lvH(band * 1.7 + tk)), 0.0);
    totalEmissiveRadiance *= texture2D(emissiveMap, lu).rgb * (0.90 + 0.10 * sin(vLw.y * 9.0 - uT * 5.0)) * (1.0 + 0.35 * smoothstep(0.97, 1.0, sin(vLw.y * 0.32 - uT * 1.1 + id))); }` : live ? `
  vec3 rmE = totalEmissiveRadiance; totalEmissiveRadiance *= crisp(emissiveMap, vEmissiveMapUv);${live === 3 ? ' { vec3 c; if (dot(texture2D(map, vMapUv).rgb, vec3(0.333)) < 0.03 && rmIn(vEmissiveMapUv, vViewPosition, c)) { totalEmissiveRadiance = rmE * c * 1.15; if (uLk <= 0.0) { float g = dot(c, vec3(0.3, 0.5, 0.2)); totalEmissiveRadiance = mix(vec3(g), c, 0.45) * vec3(0.92, 0.90, 1.0) * 0.55; diffuseColor.rgb *= 0.25; } } }      // 낮: 불 꺼진 가게 안이 바깥빛으로 어둑하게 보인다. 붙은 전단은 그대로 두고 유리 안만 방으로' : ''}` : (wall === 'fac' ? 'vec3 fwE = totalEmissiveRadiance;\n' : '') + '#include <emissivemap_fragment>' + (wall === 'fac' && m.emissiveMap && m.metalnessMap ? WINDOW(PANE[m.name.slice(4)] ?? 0) : '')) + (live === 3 ? `
  { vec2 g = vec2(vLw.x + vLw.z, vLw.y); vec3 a = texture2D(uWe, g / 2.6).rgb, b = texture2D(uWe, g / 0.9 + 0.3).rgb; totalEmissiveRadiance *= 1.06 - 0.22 * a.g * b.b - 0.10 * b.b; }      // 유리의 손자국과 물때` : '') + (live === 2 ? `
  { float id = floor(vLw.x / 5.0) * 7.0 + floor(vLw.z / 5.0) * 31.0; if (lvH(id) > 0.90) totalEmissiveRadiance *= mix(1.0, 0.12, step(0.72, lvH(floor(uT * 13.0) + id)) * step(0.45, lvH(floor(uT * 0.8) + id * 1.3))); }` : '') + `
  { vec2 q = vec2(vLw.x, -vLw.z) / (2.0 * uLh) + 0.5;
    if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
      vec3 b = pow(texture2D(uLm, q).rgb, vec3(2.2)) * 3.0; vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      float f = exp(-max(vLw.y - 1.5, 0.0) / 6.5) * (0.42 + 0.58 * max(dot(normalize(normal), up), 0.0));
      totalEmissiveRadiance += diffuseColor.rgb * b * f * uLk;${wall || worn || roof || m.name === "kit" ? `
      if (vLw.y < 24.0) { vec3 n = inverseTransformDirection(normalize(normal), viewMatrix); vec3 a = pow(textureLod(uLm, q, 5.5).rgb, vec3(1.6)); totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.16, 0.14, 0.30) + a * 1.6)${worn || m.name === "kit" ? ' * 0.55' : ''} * (0.72 + 0.28 * n.y + 0.22 * dot(n.xz, vec2(0.8, 0.6))) * exp(-max(vLw.y - 2.0, 0.0) / ${roof ? '14.0' : '7.0'})${wall === 'fac' ? ' * mix(0.10, 1.0, smoothstep(0.20, 0.42, roughnessFactor))' : ''} * uLk; }      // 등이 없는 골목도 벽의 결이 보이게: 둘레 거리에서 튀어 든 빛` : ''}
    } }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>` + (air ? `
  { vec2 q = vec2(vLw.x, -vLw.z) / (2.0 * uLh) + 0.5; vec2 e = smoothstep(vec2(0.0), vec2(0.08), q) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - q);      // 거리 불빛이 공기에 번진 빛: 그 동네 불빛의 평균색을 거리만큼 더한다
    vec3 b = pow(textureLod(uLm, q, 5.0).rgb, vec3(1.8)); float bl = dot(b, vec3(0.333)); b = max(bl + (b - bl) * 2.6, 0.0) * vec3(0.92, 0.80, 1.15); float d = length(vViewPosition);
    gl_FragColor.rgb += b * uAir * uLk * e.x * e.y * (1.0 - exp(-d * 0.0022)) * exp(-max(vLw.y, 0.0) / 42.0); }` : ''))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + (fit ? '\n#ifdef USE_ENVMAP\n' + ENV_FIT + '\n#endif\n' : ''))
      .replace('#include <lights_fragment_maps>', fit ? THREE.ShaderChunk.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', 'envE(inverseTransformDirection(geometryNormal, viewMatrix))').replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )', 'radiance += envR(geometryViewDir, geometryNormal, material.roughness)') : '#include <lights_fragment_maps>')
      .replace('#include <aomap_fragment>', (look.theme.fill ? `if (uLk > 0.0) reflectedLight.directSpecular *= 0.10;      // 벽을 물들이는 두 빛은 넓은 도시 빛이라 한 점으로 번쩍이면 안 된다(낮의 해는 그대로)
` : '') + '#include <aomap_fragment>')
      .replace('#include <lights_fragment_end>', (worn ? `
  #ifdef RE_IndirectSpecular
    radiance *= 0.12;      // 둘레 그림의 가짜 빛판이 바닥에 경계가 잘린 얼룩으로 비치던 것을 누른다(이 three 판은 envMapIntensity 를 장면 환경 그림에 쓰지 않는다)
  #endif
` : '') + '#include <lights_fragment_end>')
      .replace('#include <opaque_fragment>', (wet && worn ? `
  if (uRk <= 0.0) {      // 거울 반사를 끈 기기(휴대폰): 눈길이 튀어 가 닿을 자리의 거리 불빛을 읽어 젖은 바닥의 번들거림만 낸다
    vec3 V = normalize(cameraPosition - vLw), N = inverseTransformDirection(normalize(normal), viewMatrix), R = reflect(-V, normalize(N + vec3(0.0, 2.0, 0.0))); float ro = clamp(roughnessFactor, 0.05, 1.0);
    vec2 h = R.xz / max(0.12, R.y) * 5.0, q = (vec2(vLw.x, -vLw.z) + vec2(h.x, -h.y)) / (2.0 * uLh) + 0.5; float fr = 0.05 + 0.95 * pow(1.0 - clamp(R.y, 0.0, 1.0), 4.0);
    vec3 l = pow(textureLod(uLm, q, 1.0 + 3.0 * ro).rgb, vec3(3.0)); float a = dot(l, vec3(0.333)); outgoingLight += max(a + (l - a) * 3.0, 0.0) * 1.15 * fr * pow(1.0 - ro, 1.4) * uLk;
  }
` : '') + (wet ? `
  if (uRk > 0.0) {
    vec4 rc = uRm * vec4(vLw, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), nn = normalize(normal), vv = normalize(vViewPosition);
    vec2 no = (nn - up).xy; no = sign(no) * max(abs(no) - 0.012, 0.0); vec2 ruv = rc.xy / rc.w + no * 0.14; float ro = clamp(roughnessFactor, 0.05, 1.0), rg = smoothstep(0.12, 0.7, ro), s = 0.004 + 0.06 * rg, lod = uRl + 4.0 * rg; vec3 acc = vec3(0.0);
    for (int i = -3; i <= 3; i++) acc += min(textureLod(uRt, ruv + vec2(0.0, float(i) * s * 0.55), lod).rgb, vec3(4.0));
    float fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(up, vv), 0.0, 1.0), 4.0), gl = pow(1.0 - ro, 1.4);
    outgoingLight += acc / 7.0 * fr * gl * uRk;
  }
` : '') + `
${shiny ? `  ${wall === 'fac' ? 'if (pI * pK > 0.0) ' : ''}{ vec3 V = normalize(cameraPosition - vLw), N = inverseTransformDirection(normalize(normal), viewMatrix), R = reflect(-V, N); float gl = pow(1.0 - clamp(roughnessFactor, 0.0, 1.0), 2.0), fr = 0.10 + 0.90 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    vec2 h = R.xz / max(0.25, abs(R.y)) * (R.y > 0.0 ? 3.5 : 1.0), q = (vec2(vLw.x, -vLw.z) + vec2(h.x, -h.y)) / (2.0 * uLh) + 0.5;      // 위로 튄 눈길은 등이 걸린 높이쯤, 아래로 튄 눈길은 길바닥의 빛을 읽는다
    vec3 l = pow(textureLod(uLm, q, 2.5).rgb, vec3(2.4)) * (R.y > 0.0 ? 3.4 : 1.4) * smoothstep(-0.02, 0.12, abs(R.y));
    { float a = dot(l, vec3(0.333)); l = max(a + (l - a) * ${wall === 'fac' ? '2.4' : '1.7'}, 0.0); } outgoingLight += l * ${wall === 'fac' ? '0.32 * pI * ' : ''}fr * gl * uLk * exp(-max(vLw.y - 3.0, 0.0) / 8.0); }` : ''}
  if (any(isnan(outgoingLight)) || !(outgoingLight.r + outgoingLight.g + outgoingLight.b < 1.0e5)) outgoingLight = vec3(0.0);   // 아주 가는 면은 법선 계산이 깨질 수 있다. 한 점이라도 새면 빛 번짐이 화면 절반을 검게 만든다
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '|look' + (wet ? 'w' : '') + (!m.map ? 'b' : '') + (m.name === 'kit' ? 'k' : '') + (worn ? 'o' : '') + (air ? 'a' : '') + (shiny ? 's' : '') + (live || '') + wall + (wall === 'fac' ? PANE[m.name.slice(4)] : '') + (fit ? 'f' : '') + (film ? 'd' : '') + (roof ? 'r' : '');
  m.needsUpdate = true;
}

// 가로등 아래 빛줄기: 아래로 갈수록 옅어지는 원뿔. 겹쳐도 밝아지기만 한다(가산 혼합).
export function lampCones(look, { strength = 0.10, radius = 4.6 } = {}) {
  const H = 1, g = new THREE.CylinderGeometry(0.16, 1, H, 20, 1, true).translate(0, -H / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: strength }, c: { value: new THREE.Color(...look.theme.cone) } },
    vertexShader: `varying float h; varying vec3 n, v; void main(){ h = -position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix * instanceMatrix) * vec3(normal.x, 0.0, normal.z)); v = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying float h; varying vec3 n, v; uniform float k; uniform vec3 c; void main(){ vec3 d = normalize(vec3(v.x, v.y * 0.25, v.z)); float e = pow(abs(dot(normalize(n), d)), 2.2); float dist = length(v); float a = k * e * pow(max(0.0, 1.0 - h), 1.7) * smoothstep(1.0, 6.0, dist) * exp(-dist / 220.0); gl_FragColor = vec4(c * a, 1.0); }`,
  });
  const im = new THREE.InstancedMesh(g, mat, look.lamps.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  look.lamps.forEach(([x, y, z], i) => { const h = Math.max(3, (z > 14 ? z - (z > 20 ? 0 : 0) : z)); im.setMatrixAt(i, M.compose(new THREE.Vector3(x, z, -y), q, new THREE.Vector3(radius * h / 9, h, radius * h / 9))); });
  im.frustumCulled = false; im.renderOrder = 3; im.name = 'lamp_cones';
  return im;
}

// 젖은 길 반사: 땅을 거울로 보고 카메라를 뒤집어 한 번 더 그린다. 바닥 재질이 그 그림을 거칠기만큼 흐리게 읽는다.
export class WetMirror {
  constructor(look, size = 512) {      // 반사는 어차피 흐리게 읽으므로 작게 그리고, 흐림 단계(uRl)를 크기에 맞춰 옮겨 같은 부드러움을 지킨다
    look.u.uRl.value = 1.2 + Math.log2(size / 768);
    this.look = look; this.size = size; this.cam = new THREE.PerspectiveCamera(); this.floor = [];
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    look.u.uRt.value = this.rt.texture;
  }
  collect(root) { root.traverse((o) => { if (o.isMesh && (FLOOR.test(o.name) || FLOOR.test(o.material?.name || ''))) this.floor.push(o); }); }
  render(renderer, scene, camera, extra = [], props = null) {
    const c = this.cam, dir = camera.getWorldDirection(new THREE.Vector3()), p = camera.getWorldPosition(new THREE.Vector3());
    if (p.y < 0.2 || p.y > 90) { this.look.u.uRk.value = 0; this.skip = 0; return; }
    if (this.skip && this.dir && this.dir.dot(dir) > 0.9995 && this.at.distanceToSquared(p) < 1 && this.fov === camera.fov && this.day === (this.look.u.uLk.value > 0)) { this.skip = 0; return; }      // 반사는 흐리게 비치므로 두 장면에 한 번만 새로 그린다. 그린 순간의 시점(uRm)으로 읽어서 자리가 어긋나지 않는다
    this.skip = 1; this.dir = dir; this.at = p; this.fov = camera.fov; this.day = this.look.u.uLk.value > 0;
    c.fov = camera.fov; c.aspect = camera.aspect; c.near = 0.3; c.far = 480;      // 그보다 먼 것은 안개에 묻혀 반사에 안 보인다
    c.updateProjectionMatrix();
    c.position.set(p.x, -p.y, p.z); c.up.set(0, 1, 0); c.lookAt(p.x + dir.x, -p.y - dir.y, p.z + dir.z); c.updateMatrixWorld();
    this.look.u.uRm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const off = [...this.floor, ...extra], was = off.map((o) => o.visible), tone = renderer.toneMapping, tgt = renderer.getRenderTarget();
    off.forEach((o) => { o.visible = false; }); props?.nearOnly(true); renderer.toneMapping = THREE.NoToneMapping; this.look.u.uRt.value = null;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(tgt); renderer.toneMapping = tone;
    props?.nearOnly(false); off.forEach((o, i) => { o.visible = was[i]; }); this.look.u.uRt.value = this.rt.texture; this.look.u.uRk.value = this.look.theme.wet;
  }
}

// 도시 전체가 재질마다 한 덩어리인 것(벽·턱·쇠·길)을 구역 칸으로 나눈다. 점 자료는 그대로 함께 쓰고 삼각형 목록만 나눠 메모리가 거의 늘지 않는다.
// 왜: 한 덩어리면 등 뒤 건물까지 모두 계산하고, 가까운 것부터 그릴 수 없어 가려질 벽을 칠했다 지운다. 작은 덩어리는 그대로 둔다(호출만 늘어난다)
export function splitStatic(root, cell = 270, least = 12000) {
  const list = []; root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.name.startsWith('far_') && o.geometry.index && o.geometry.index.count / 3 >= least) list.push(o); });
  const v = new THREE.Vector3(); let made = 0;
  for (const o of list) {
    const g = o.geometry, P = g.attributes.position, I = g.index.array, n = P.count, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), bins = new Map();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); X[i] = v.x; Y[i] = v.y; Z[i] = v.z; }
    for (let t = 0; t < I.length; t += 3) { const k = Math.floor((X[I[t]] + X[I[t + 1]] + X[I[t + 2]]) / 3 / cell) * 1000 + Math.floor((Z[I[t]] + Z[I[t + 1]] + Z[I[t + 2]]) / 3 / cell); let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(I[t], I[t + 1], I[t + 2]); }
    if (bins.size < 2) continue; const inv = o.matrixWorld.clone().invert(), box = new THREE.Box3();
    for (const b of bins.values()) {
      const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(b) : new Uint16Array(b), 1));
      box.makeEmpty(); for (const i of b) box.expandByPoint(v.set(X[i], Y[i], Z[i])); q.boundingBox = box.clone().applyMatrix4(inv); q.boundingSphere = q.boundingBox.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(q, o.material); m.name = o.name; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.userData = o.userData; m.renderOrder = o.renderOrder; o.add(m); made++;
    }
    o.geometry = EMPTY;
  }
  return made;
}
// 큰 면(건물 벽·기둥·지붕·가게)의 깊이만 먼저 찍는다. 그 뒤의 색 계산은 앞에 보이는 면에만 한다.
// 왜: 뒤에 가려질 벽과 물건의 색까지 계산하느라 한 장면의 40% 가 버려지고 있었다. 휴대폰 그래픽 장치는 가려질 면을 스스로 걸러 주므로 넣지 않는다(두 번 그리는 값만 든다)
export function depthFirst(root, pick = /^(far_)?(fac_|conc|roof|shop)/) {
  if (LITE) return []; const mats = {}, list = []; root.traverse((o) => { const m = o.material; if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && m && !Array.isArray(m) && !m.transparent && !m.alphaTest && pick.test(m.name) && o.geometry.index?.count) list.push(o); });
  return list.map((o) => { const s = o.material.side, d = new THREE.Mesh(o.geometry, mats[s] ||= new THREE.MeshBasicMaterial({ name: 'depth', colorWrite: false, side: s, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); d.name = 'depth'; d.renderOrder = -20; o.add(d); return d; });
}
// 불투명한 것 그리는 차례: 거리 구간이 가까운 것부터, 같은 구간에서는 재질끼리 모아서. three 기본값은 재질이 먼저라 뒤 건물을 먼저 칠한다
export function nearFirst(cam) {
  const n = cam.near, f = cam.far, bin = (z) => Math.floor(Math.log2(Math.max(1, 2 * n * f / Math.max(1e-6, f + n - z * (f - n)))) * 1.4);
  return (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (b.object.isInstancedMesh ? 1 : 0) - (a.object.isInstancedMesh ? 1 : 0) || bin(a.z) - bin(b.z) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
}
let DEPTH_I = null;
const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); EMPTY.setIndex([]);

// 거리 물건(차·사람·노점·말뚝 …) 4천여 개: 종류마다 한 묶음으로 합치고, 카메라가 움직일 때마다 보이는 것만 앞에서부터 채워 그린다.
// 왜: 구역 칸마다 따로 그리면 호출이 900번이 넘고, 점만 하게 보이는 먼 물건까지 모두 그려 삼각형 절반이 낭비였다. 반사에는 가까운 것만 넣는다.
// 멀어서 뺀 차는 앞등·꼬리등 점으로 남아 먼 길의 차 흐름이 보인다. 거리(m)는 화면에서 몇 화소로 보이는지 눈으로 맞춘 값(근거 없음)
const RANGE = [[/^car_/, 260], [/^off_/, 200], [/^stall/, 190], [/^(roof|dish|acunit|escape)/, 260], [/^(moto|man_|kiosk|vending|dumpster)/, 150], [/./, 110]], NEAR = LITE ? 50 : 70;
export class CityProps {
  constructor(root, traffic = null, walk = null, look = null) {
    const far = new Map(); root.traverse((o) => { if (o.isMesh && (/^lod_/.test(o.name) || /^lod_/.test(o.parent?.name || ''))) far.set(o.geometry.attributes.position, o); }); for (const o of far.values()) o.removeFromParent();      // 먼 것용 판(pack_web.mjs): 점은 함께 쓰고 삼각형 목록만 짧다
    root.updateMatrixWorld(true); const by = new Map(), gone = [], paths = (traffic?.paths || []).map(track), mid = {};
    root.traverse((o) => {
      if (!o.isInstancedMesh) return; let p = o; while (p && !/^i_/.test(p.name)) p = p.parent; if (!p) return;
      const k = o.geometry.uuid; (by.get(k) || by.set(k, { name: p.name.slice(2), src: [] }).get(k)).src.push(o); gone.push(o);
    });
    this.group = new THREE.Group(); this.group.name = 'city_props'; this.sets = []; this.thin = 1; this.deep = true; const M = new THREE.Matrix4(), c = new THREE.Vector3(), cars = []; this.t = 0;
    for (const { name, src } of by.values()) {
      const n0 = src.reduce((a, o) => a + o.count, 0), g = src[0].geometry, mesh = new THREE.InstancedMesh(g, src[0].material, n0), mat = new Float32Array(n0 * 16), pos = new Float32Array(n0 * 3), move = []; g.computeBoundingSphere(); const car = /^car_/.test(name), kit = src[0].material.name === 'kit', heart = (mid[name] ||= g.boundingSphere.center.clone()); let i = 0, rad = 0;      // 차체와 유리는 같은 자리를 기준으로 움직여야 어긋나지 않는다
      for (const o of src) for (let q = 0; q < o.count; q++) {
        o.getMatrixAt(q, M); M.premultiply(o.matrixWorld); c.copy(heart).applyMatrix4(M); if (/^man_/.test(name) && paths.some((p) => p.on(c, 1.2))) continue;      // 차가 달리는 차로 위의 사람은 뺀다
        M.toArray(mat, i * 16); c.toArray(pos, i * 3); rad = Math.max(rad, g.boundingSphere.radius * M.getMaxScaleOnAxis());
        if (car) { const e = M.elements, l = Math.hypot(e[0], e[2]) || 1, d = [e[0] / l, e[2] / l], p = paths.find((x) => x.on(c, 0.8)), mv = p ? p.join(c, d) : null; if (mv) { mv.i = i; mv.m = M.clone(); mv.h0 = Math.atan2(d[1], d[0]); mv.y = c.y; mv.c = c.clone(); if (kit) mv.li = cars.length; move.push(mv); } if (kit) cars.push([c.x, c.y, c.z, ...d]); }
        if (/^man_/.test(name) && traffic?.walk) { const e = M.elements, l = Math.hypot(e[0], e[2]), w = traffic.walk.find((q) => Math.hypot(q[0] - c.x, -q[1] - c.z) < 0.35 && Math.cos(q[2]) * e[0] / l - Math.sin(q[2]) * e[2] / l > 0.98); if (w) move.push({ i, foot: 1, m: M.clone(), c: c.clone(), dx: e[0] / l, dz: e[2] / l, back: w[3], len: w[3] + w[4], v: 1.15 + (i * 0.37 % 1) * 0.45 }); }
        i++;
      }
      mesh.name = 'p_' + name; mesh.castShadow = src[0].castShadow; mesh.receiveShadow = src[0].receiveShadow; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      let shade = null; if (kit && /^(car|off|man|moto|stall|kiosk|vending|dumpster|bench)/.test(name)) { shade = new THREE.InstancedMesh(footShade(g, /^man/.test(name) ? 0.12 : 0.05), SHADE, 0); shade.instanceMatrix = mesh.instanceMatrix; shade.frustumCulled = false; shade.renderOrder = 1; shade.name = 's_' + name; this.group.add(shade); }
      let ph = null; const kd = walk?.kinds[/^man_(.)/.exec(name)?.[1]]; if (kd && kit && look) { ph = new Float32Array(n0); this.walker(mesh, kd, walk, look); }
      let lo = null, loPh = null; const fg = far.get(g.attributes.position)?.geometry; if (fg) {      // 멀리 있는 것은 삼각형을 1/7 로 줄인 판으로
        const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, k === 'aPh' ? (loPh = new THREE.InstancedBufferAttribute(new Float32Array(n0), 1).setUsage(THREE.DynamicDrawUsage)) : g.attributes[k]); q.setIndex(fg.index); q.boundingSphere = g.boundingSphere;
        lo = new THREE.InstancedMesh(q, mesh.material, n0); lo.count = 0; lo.visible = false; lo.frustumCulled = false; lo.name = 'l_' + name; lo.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(lo);
      }
      this.group.add(mesh); this.sets.push({ lo, loPh, mesh, base: src[0].material, shade, ph, phase: mesh.geometry.getAttribute('aPh'), mat, pos, n: i, rad, move, go: move.length ? new Set(move.map((v) => v.i)) : null, man: /^man_/.test(name), car: car && move.length > 0, tall: /van|pickup/.test(name), range: RANGE.find(([r]) => r.test(name))[1], near: 0, total: 0 });
    }
    gone.forEach((o) => { o.removeFromParent(); o.dispose(); }); root.add(this.group);
    this.lights = carLights(cars); this.sky = traffic ? skyLanes() : null; if (this.sky) root.add(this.sky); root.add(this.lights); this.last = new THREE.Matrix4(); this.f = new THREE.Frustum(); this.s = new THREE.Sphere(); this.dirty = true;
  }
  // 차를 dt 초만큼 앞으로. 같은 차로는 같은 빠르기라 서로 겹치지 않는다
  step(dt) {
    this.t += dt; if (this.sky) { this.sky.material.uniforms.t.value = this.t; this.sky.visible = this.night !== false; } const P = this.lights.geometry.attributes.position, D = this.lights.geometry.attributes.dir, o = [0, 0, 0, 0]; let any = false;
    for (const s of this.sets) for (const v of s.move) {
      any = true;
      if (v.foot) {      // 걷는 사람: 정해진 구간을 오가고, 끝에서 반 초쯤 돌아선다. 걸음은 간 거리에 맞춘다(발이 미끄러지지 않게)
        const T = 0.55, L = v.len, D = L / v.v + T, tt = (this.t + v.i * 7.7 + v.back / v.v) % (2 * D), out = tt < D, u = out ? tt : tt - D, go = Math.min(L, u * v.v), r = go - v.back, sgn = out ? 1 : -1, along = out ? r : L - go - v.back, turn = Math.min(1, Math.max(0, (u - L / v.v) / T)), a = (out ? 0 : Math.PI) + turn * Math.PI, C = Math.cos(a), N = Math.sin(a), e = v.m.elements, k = v.i * 16, m = s.mat;
        for (let q = 0; q < 12; q += 4) { m[k + q] = e[q] * C - e[q + 2] * N; m[k + q + 1] = e[q + 1]; m[k + q + 2] = e[q] * N + e[q + 2] * C; m[k + q + 3] = 0; }
        const ox = v.c.x + v.dx * along, oz = v.c.z + v.dz * along, rx = e[12] - v.c.x, rz = e[14] - v.c.z; m[k + 12] = ox + rx * C - rz * N; m[k + 13] = e[13]; m[k + 14] = oz + rx * N + rz * C; s.pos[v.i * 3] = ox; s.pos[v.i * 3 + 2] = oz; if (s.ph) s.ph[v.i] = go / 1.45; continue;
      }
      v.path.at(v.s0 + v.dir * v.v * this.t, v.lat, v.dir, o); const e = v.m.elements, a = Math.atan2(o[3], o[2]) - v.h0, C = Math.cos(a), N = Math.sin(a), k = v.i * 16, m = s.mat;
      for (let q = 0; q < 12; q += 4) { m[k + q] = e[q] * C - e[q + 2] * N; m[k + q + 1] = e[q + 1]; m[k + q + 2] = e[q] * N + e[q + 2] * C; m[k + q + 3] = 0; }
      const rx = e[12] - v.c.x, rz = e[14] - v.c.z; m[k + 12] = o[0] + rx * C - rz * N; m[k + 13] = e[13]; m[k + 14] = o[1] + rx * N + rz * C; s.pos[v.i * 3] = o[0]; s.pos[v.i * 3 + 2] = o[1];
      if (v.li !== undefined) for (let q = 0; q < 4; q++) { const f = q < 2 ? 1 : -1, w = q % 2 ? 0.62 : -0.62; P.setXYZ(v.li * 4 + q, o[0] + o[2] * 2.4 * f - o[3] * w, v.y, o[1] + o[3] * 2.4 * f + o[2] * w); D.setXY(v.li * 4 + q, o[2] * f, o[3] * f); }
    }
    if (any) { P.needsUpdate = D.needsUpdate = true; this.moved = true; }
  }
  // 보이는 것만 채운다. all = 낮 그림자 한 장을 그릴 때(서 있는 것을 모두 넣는다. 움직이는 차와 사람은 빼야 그림자만 제자리에 남지 않는다)
  update(cam, all = false) {
    if (this.nearMat) this.nearMat[0].emissiveIntensity = this.nearMat[1].emissiveIntensity;
    cam.updateMatrixWorld(); const PV = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const still = !all && !this.dirty && PV.equals(this.last); if (still && !this.moved) return; this.moved = false;
    this.last.copy(PV); this.dirty = all; this.f.setFromProjectionMatrix(PV); const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], z = Math.min(2.2, Math.max(1, 0.9 / Math.tan(cam.fov * Math.PI / 360) / 1.6));      // 망원일수록 멀리까지
    const best = []; if (!all) for (const s of this.sets) if (s.fine && s.base.name === 'kit') for (let i = 0; i < s.n; i++) { const d = (s.pos[i * 3] - cx) ** 2 + (s.pos[i * 3 + 1] - cy) ** 2 + (s.pos[i * 3 + 2] - cz) ** 2; if (d < (LITE ? 484 : 1024) && d > (s.car ? s.tall ? 36 : 30 : 0)) { this.s.center.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); this.s.radius = 3; if (this.f.intersectsSphere(this.s)) best.push([d, s.fine + i]); } }
    const fine = new Set(best.sort((a, b) => a[0] - b[0]).slice(0, LITE ? 2 : 5).map((q) => q[1]));      // 32 m(휴대폰 22 m) 안에서 보이는 차 가운데 가장 가까운 다섯(둘)만 정교하게. 차는 간추리면 기둥과 전조등이 뭉개져 중간 판을 두지 않는다
    for (const s of this.sets) {
      if (still && !s.move.length && !s.fine) continue;
      const out = s.mesh.instanceMatrix.array, R2 = (s.range * z) ** 2, L2 = s.lo && !all ? (NEAR * z) ** 2 * this.thin : Infinity, far = [], close = []; let k = 0, hn = 0, ln = 0;
      for (let i = 0; i < s.n; i++) {
        const x = s.pos[i * 3], y = s.pos[i * 3 + 1], w = s.pos[i * 3 + 2], d = (x - cx) ** 2 + (y - cy) ** 2 + (w - cz) ** 2; if (all && s.go?.has(i)) continue; if (!all && (d > R2 || s.car && d < (s.tall ? 36 : 30) || s.man && d < (s.hi ? 0.5 : 2))) continue;      // 차로에 선 시점 밑으로 키 큰 차가 지나가면 화면을 가린다. 사람도 코앞이면 거친 얼굴만 보여 뺀다
        const near = d < NEAR * NEAR * this.thin; this.s.center.set(x, y, w); this.s.radius = near ? s.rad + 6 : s.rad; if (!all && !this.f.intersectsSphere(this.s)) continue;      // 가까운 것은 반사에 비칠 수 있어 넉넉히
        if (near) close.push([d, i]); else if (d > L2) { if (s.loPh) s.loPh.array[ln] = s.ph ? s.ph[i] : 0; s.lo.instanceMatrix.array.set(s.mat.subarray(i * 16, i * 16 + 16), ln++ * 16); } else far.push(i);
      }
      close.sort((a, b) => a[0] - b[0]); let hd = 0, nd = 0; for (const [d, i] of close) {      // 가까운 것부터: 앞의 물건이 뒤의 물건을 가려 색 계산이 준다
        if (!all && s.hi && (s.fine ? fine.has(s.fine + i) : d < (s.hiD || 169) && hn < (s.hiN || 8))) { if (s.hiPh) s.hiPh.array[hn] = s.ph ? s.ph[i] : 0; s.hi.instanceMatrix.array.set(s.mat.subarray(i * 16, i * 16 + 16), hn++ * 16); if (hn === 1) hd = d; continue; }      // 13 m 안쪽 몇 명은 정교한 모형으로
        if (!k) nd = d; if (s.phase) s.phase.array[k] = s.ph[i]; out.set(s.mat.subarray(i * 16, i * 16 + 16), k++ * 16);
      }
      if (!all && !s.mesh.material.transparent) { s.mesh.renderOrder = -10 + Math.min(8, Math.log2(1 + Math.sqrt(k ? nd : 1e4))); if (s.hi) s.hi.renderOrder = -10 + Math.min(8, Math.log2(1 + Math.sqrt(hd))); if (s.lo) s.lo.renderOrder = -1.5; }
      s.near = k; for (const i of far) { if (s.phase) s.phase.array[k] = s.ph[i]; out.set(s.mat.subarray(i * 16, i * 16 + 16), k++ * 16); } if (s.phase) s.phase.needsUpdate = true; s.total = s.mesh.count = k; s.mesh.visible = k > 0; if (s.hi) { s.hi.count = hn; s.hi.visible = hn > 0; s.hi.instanceMatrix.needsUpdate = true; if (s.hiPh) s.hiPh.needsUpdate = true; }
      if (s.lo) { s.lo.count = ln; s.lo.visible = ln > 0; const a = s.lo.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, ln * 16); a.needsUpdate = true; if (s.loPh) s.loPh.needsUpdate = true; }
      if (s.shade) { s.shade.count = s.near; s.shade.visible = s.near > 0; }
      if (s.dn) { s.dn.count = s.near; s.dn.visible = this.deep && s.near > 0; } if (s.dh) { s.dh.count = hn; s.dh.visible = this.deep && hn > 0; }
      const a = s.mesh.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, k * 16); a.needsUpdate = true;
    }
  }
  // 걷기 자료(preview/walk.json.gz: 걷기 한 바퀴 12장의 점 이동)를 그림에 담아 붙인다. GPU 가 점마다 읽어 옮긴다
  walker(mesh, kd, walk, look) {
    const g = mesh.geometry, P = g.attributes.position, n = P.count, F = walk.frames, src = kd.v, raw = Uint8Array.from(atob(kd.o), (c) => c.charCodeAt(0)), flat = new Uint8Array(F * n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; g.computeBoundingBox(); const b = g.boundingBox;
    for (const p of src) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); } const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), one = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / ext;
    for (let i = 0; i < n; i++) {
      const x = (P.getX(i) - b.min.x) / one + lo[0], y = (P.getY(i) - b.min.y) / one + lo[1], z = (P.getZ(i) - b.min.z) / one + lo[2]; let bi = 0, bd = 1e9; for (let q = 0; q < src.length; q++) { const d = (src[q][0] - x) ** 2 + (src[q][1] - y) ** 2 + (src[q][2] - z) ** 2; if (d < bd) { bd = d; bi = q; } }
      for (let f = 0; f < F; f++) { const o = (f * n + i) * 3, r = (f * src.length + bi) * 3; flat[o] = raw[r]; flat[o + 1] = raw[r + 1]; flat[o + 2] = raw[r + 2]; }
    }
    this.vat(mesh, flat, F, one * ext / walk.scale, look);
  }
  vat(mesh, raw, F, scale, look, tex = null) {      // 점마다 12장의 이동(raw: 장 × 점 × 3)을 그림에 담는다
    const g = mesh.geometry, n = g.attributes.position.count, W = 1024, rows = Math.ceil(n / W), data = tex ? null : new Uint8Array(W * rows * F * 4);
    if (!tex) for (let f = 0; f < F; f++) for (let i = 0; i < n; i++) { const o = ((f * rows + Math.floor(i / W)) * W + i % W) * 4, r = (f * n + i) * 3; data[o] = raw[r]; data[o + 1] = raw[r + 1]; data[o + 2] = raw[r + 2]; }
    const t = tex || new THREE.DataTexture(data, W, rows * F); if (!tex) t.needsUpdate = true; g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1).setUsage(THREE.DynamicDrawUsage));
    const m = mesh.material.clone(); m.userData = {}; m.onBeforeCompile = (sh) => {
      sh.uniforms.uVt = { value: t }; sh.uniforms.uVs = { value: scale };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; uniform sampler2D uVt; uniform float uVs;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { float f = fract(aPh) * ${F}.0; int a = int(f), b = (a + 1) % ${F}, u = gl_VertexID % ${W}, r = gl_VertexID / ${W};
    transformed += (mix(texelFetch(uVt, ivec2(u, a * ${rows} + r), 0).rgb, texelFetch(uVt, ivec2(u, b * ${rows} + r), 0).rgb, fract(f)) * 255.0 - 128.0) * uVs; }`);
    }; m.customProgramCacheKey = () => 'walk' + rows; patchLook(m, look, { reflect: true }); mesh.material = m; return t;
  }
  // 가까운 행인만 바꿔 그릴 정교한 모형(preview/crowd_near.bin, build_near.py). 첫 화면 뒤에 받아 붙인다. 가벼운 원형과 같은 좌표 기준이라 자리 행렬을 그대로 쓴다
  addNear(buf, look) {
    const [n, h] = nearHead(buf), at = (T, [o, c]) => new T(buf, 4 + n + o, c), MAX = 8;
    for (const s of this.sets) {
      const e = h.kinds[/^man_(.)/.exec(s.mesh.name.slice(2))?.[1]]; if (!e) continue; const g = new THREE.BufferGeometry();
      const q = at(Uint16Array, e.q), c = at(Uint8Array, e.c), p = new Float32Array(q.length), uv = new Float32Array(e.n * 2); for (let i = 0; i < p.length; i++) p[i] = (q[i] / 65535 - 0.1) / 0.8; for (let i = 0; i < e.n; i++) { const t = h.uv[e.cols[c[i]]]; uv[i * 2] = t[0]; uv[i * 2 + 1] = t[1]; }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, e.nr), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(at(Uint16Array, e.ix), 1));
      const m = new THREE.InstancedMesh(g, s.base, MAX); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = true; m.name = 'n_' + s.mesh.name; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.hiN = LITE ? 2 : 5; s.hiD = LITE ? 25 : 64;
      const raw = e.o && at(Uint8Array, e.o), tex = raw && this.vat(m, raw, h.frames, 1 / h.scale, look); this.group.add(m); s.hi = m; s.hiPh = g.getAttribute('aPh');
      for (const [key, o, ph] of [['mid', s.mesh, 'phase'], ['far', s.lo, 'loPh']]) if (o && e[key] && !raw === !s.phase) {      // 중간·먼 행인도 같은 모형을 간추린 것으로
        const q = new THREE.BufferGeometry(); for (const w of ['position', 'normal', 'uv']) q.setAttribute(w, g.attributes[w]); q.setIndex(new THREE.BufferAttribute(at(Uint16Array, e[key]), 1)); o.geometry = q; o.material = s.base; if (raw) { this.vat(o, raw, h.frames, 1 / h.scale, look, tex); s[ph] = q.getAttribute('aPh'); }
      }
    }
    this.dirty = true;
  }
  // 가까운 차 세 대용 정교한 차(preview/cars_near.bin). 좌표는 0.1~0.9 로 줄여 16비트에 담았고, 도장 색은 차 이름에서 고른다
  addCars(buf) {
    const [n, h] = nearHead(buf), at = (T, [o, c]) => new T(buf, 4 + n + o, c), geo = {}, OFF = { head: 'head_off', tail: 'tail_off', amber: 'tail_off', dash: 'black' };
    for (const s of this.sets) {
      const m_ = /^p_(car|off)_([a-z]+)_([a-z]+)/.exec(s.mesh.name); if (!m_) continue; const [, st, kind, paint] = m_, e = h.kinds[kind], part = s.base.name === 'glass' ? 'glass' : 'kit', d = e?.[part]; if (!d) continue;
      const b = geo[kind + part] ||= (() => { const q = at(Uint16Array, d.q), p = new Float32Array(q.length); for (let i = 0; i < p.length; i++) p[i] = (q[i] / 65535 - 0.1) / 0.8; return { p: new THREE.BufferAttribute(p, 3), nr: new THREE.BufferAttribute(at(Int8Array, d.nr), 3, true), ix: new THREE.BufferAttribute(at(Uint16Array, d.ix), 1), c: at(Uint8Array, d.c) }; })();
      const g = new THREE.BufferGeometry(); g.setAttribute('position', b.p); g.setAttribute('normal', b.nr); g.setIndex(b.ix);
      if (part === 'kit') { const uv = new Float32Array(d.n * 2), tab = e.cols.map((c) => h.uv[c === 'PAINT' ? 'paint_' + paint : st === 'off' && OFF[c] || c] || [0, 0]); for (let i = 0; i < d.n; i++) { const t = tab[b.c[i]]; uv[i * 2] = t[0]; uv[i * 2 + 1] = t[1]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } else g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(d.n * 2), 2));
      const m = new THREE.InstancedMesh(g, s.base, 5); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = part === 'kit'; m.name = 'n_' + s.mesh.name; m.renderOrder = s.mesh.renderOrder; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); s.hi = m; s.fine = m_[0];
    }
    this.dirty = true;
  }
  // 가까운 노점·오토바이·자판기·안내기·쓰레기통(preview/props_near.bin). 글씨와 재질이 든 전용 그림을 쓰고, 점마다 담긴 틈 그늘을 곱한다
  async addProps(buf, look) {
    const [n, h] = nearHead(buf), at = (T, o, c) => new T(buf, 4 + n + o, c), base = this.sets.find((s) => s.base.name === 'kit')?.base; if (!base) return;
    const tex = await Promise.all(h.img.map(async ([o, c], i) => { const t = new THREE.Texture(await createImageBitmap(new Blob([at(Uint8Array, o, c)], { type: 'image/webp' }), { colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 4; if (i < 2) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }));
    const m = base.clone(); m.userData = {}; m.onBeforeCompile = () => {}; Object.assign(m, { map: tex[0], emissiveMap: tex[1], roughnessMap: tex[2], metalnessMap: tex[2], vertexColors: true }); m.customProgramCacheKey = () => 'props'; patchLook(m, look, { reflect: true }); this.nearMat = [m, base];
    for (const s of this.sets) {
      const e = h.kinds[s.mesh.name.slice(2).replace(/_-?\d+_-?\d+$/, '')]; if (!e || s.base.name !== 'kit') continue; const g = new THREE.BufferGeometry(), q = at(Uint16Array, e.q, e.n * 3), a = at(Uint8Array, e.ao, e.n), p = new Float32Array(q.length), c = new Uint8Array(q.length);
      for (let i = 0; i < p.length; i++) { p[i] = (q[i] / 65535 - 0.1) / 0.8; c[i] = a[i / 3 | 0]; }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, e.nr, e.n * 3), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(at(Uint16Array, e.uv, e.n * 2), 2, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(new THREE.BufferAttribute(at(Uint16Array, e.ix, e.t), 1));
      s.hiN = LITE ? 1 : 2; s.hiD = LITE ? 36 : 81; const k = new THREE.InstancedMesh(g, m, s.hiN); k.count = 0; k.visible = false; k.frustumCulled = false; k.castShadow = true; k.receiveShadow = true; k.name = 'n_' + s.mesh.name; k.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(k); s.hi = k;
      for (const [key, o] of [['mid', s.mesh], ['far', s.lo]]) if (o && e[key]) { const q = new THREE.BufferGeometry(); for (const w in g.attributes) q.setAttribute(w, g.attributes[w]); q.setIndex(new THREE.BufferAttribute(at(Uint16Array, ...e[key]), 1)); o.geometry = q; o.material = m; if (o === s.mesh && s.dn) s.dn.geometry = q; }      // 중간·먼 것도 같은 모형을 간추린 것으로: 다가갈 때 상자가 물건으로 바뀌어 보이지 않게
    }
    this.dirty = true;
  }
  // 노점과 코앞의 정교한 모형도 깊이를 먼저 찍는다(depthFirst 와 같은 까닭. 시장에서 10% 넘게 준다. 다른 작은 물건까지 하면 호출만 는다). 걷는 사람은 점이 움직여 깊이가 어긋나므로 뺀다
  depth() {
    if (LITE) return; const mat = DEPTH_I ||= new THREE.MeshBasicMaterial({ name: 'depth', colorWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    for (const s of this.sets) for (const [k, o] of [['dn', /stall|awn/.test(s.mesh.name) ? s.mesh : null], ['dh', s.hi]]) if (o && !s[k] && !s.move.length && !s.phase && o.material.name === 'kit' && !o.material.transparent && !o.material.alphaTest) {
      const d = s[k] = new THREE.InstancedMesh(o.geometry, mat, 1); d.instanceMatrix = o.instanceMatrix; d.count = 0; d.name = 'depth'; d.frustumCulled = false; d.renderOrder = -19; this.group.add(d);
    }
  }
  deepOn(on) { if (this.deep !== on) { this.deep = on; for (const s of this.sets) for (const d of [s.dn, s.dh]) if (d) d.visible = on && d.count > 0; } }      // 물건을 잘라 그리는 동안(게임의 건물 안 등)은 깊이 먼저 찍기를 끈다
  nearOnly(on) { for (const s of this.sets) { s.mesh.count = on ? s.near : s.total; s.mesh.visible = s.mesh.count > 0; if (s.lo) s.lo.visible = !on && s.lo.count > 0;
    if (s.hi && s.hi.count) { if (!on) { if (s.fullG) s.hi.geometry = s.fullG; s.fullG = null; } else if (s.hi.material === s.mesh.material || s.hi.geometry.attributes.position === s.mesh.geometry.attributes.position) { s.fullG = s.hi.geometry; s.hi.geometry = s.mesh.geometry; } }      // 흐린 반사에는 정교한 모형 대신 간추린 것
    if (s.shade) s.shade.visible = !on && s.near > 0; } this.lights.visible = !on && this.night !== false; if (this.sky) this.sky.visible = this.lights.visible; }
}

// *_near.bin 의 머리말을 읽고, pack_near.mjs 가 앞 값과의 차이로 적어 둔 묶음을 제자리에서 도로 편다
function nearHead(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  for (const [o, c, by, st] of h.z || []) {
    const b = new Uint8Array(buf, 4 + n + o, c * by), s = b.slice(), w = by === 2 ? new Uint16Array(buf, 4 + n + o, c) : b; for (let i = 0; i < c; i++) { const v = by === 2 ? s[i] | s[c + i] << 8 : s[i]; w[i] = (v & 1 ? -((v + 1) >> 1) : v >> 1) + (i >= st ? w[i - st] : 0); }
  }
  return [n, h];
}

// 차가 달리는 줄 하나(three 좌표 x·z). at = 처음부터 s m 앞, 옆으로 lat m 떨어진 자리와 방향
function track({ pts, z, lat, v }) {
  const p = pts.map(([x, y]) => [x, -y]), L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const T = L[L.length - 1];
  const near = (c) => { let b = [1e9]; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], l = L[i] - L[i - 1], tx = (p[i][0] - ax) / l, tz = (p[i][1] - az) / l, q = Math.min(l, Math.max(0, (c.x - ax) * tx + (c.z - az) * tz)), dx = c.x - ax - tx * q, dz = c.z - az - tz * q, d = Math.hypot(dx, dz); if (d < b[0]) b = [d, L[i - 1] + q, dx * -tz + dz * tx, tx, tz]; } return b; };
  const me = { on: (c, more) => Math.abs(c.y - z) < 3 && near(c)[0] < lat + more, join(c, d) { const [, s, o, tx, tz] = near(c), dir = d[0] * tx + d[1] * tz > 0 ? 1 : -1; return Math.abs(d[0] * tx + d[1] * tz) < 0.9 ? null : { path: me, s0: s, lat: o, dir, v: v + (Math.round(Math.abs(o) / 3.4) % 3) * 1.4 }; },
    at(s, o, dir, out) { s = ((s % T) + T) % T; let i = 1; while (i < L.length - 1 && L[i] < s) i++; const l = L[i] - L[i - 1], k = (s - L[i - 1]) / l, tx = (p[i][0] - p[i - 1][0]) / l, tz = (p[i][1] - p[i - 1][1]) / l; out[0] = p[i - 1][0] + tx * l * k - tz * o; out[1] = p[i - 1][1] + tz * l * k + tx * o; out[2] = tx * dir; out[3] = tz * dir; } };
  return me;
}

// 하늘길: 높이가 다른 여섯 줄을 따라 나는 차의 앞뒤 불빛(멀리서만 보임). 자리는 셰이더가 시간으로 계산한다
function skyLanes() {
  const P = [], D = [], C = [], R = (i) => { const x = Math.sin(i * 78.233) * 43758.5453; return x - Math.floor(x); }; let n = 0;
  for (const [ang, off, y, v] of [[-0.556, 60, 128, 21], [-0.556, -52, 150, -24], [1.015, 95, 176, 19], [1.015, -140, 112, -22], [-0.556, 210, 205, 26], [1.015, 260, 190, -20]]) for (let i = 0; i < 34; i++) for (const e of [1, -1]) for (const q of [-0.7, 0.7]) {
    const s = (i + R(n + i) * 0.7) / 34 * 1500 - 750, d = Math.sign(v); P.push(s + e * d * 2.4, y + (R(i * 3 + n) - 0.5) * 7, off + q + (R(i * 5 + n) - 0.5) * 5); D.push(Math.cos(ang), -Math.sin(ang), v, e * d); C.push(...(e > 0 ? [0.86, 0.92, 1.0] : [1.0, 0.12, 0.5])); n += 0.01;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('lane', new THREE.Float32BufferAttribute(D, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 1 } },
    vertexShader: 'attribute vec4 lane; attribute vec3 color; varying vec3 c; uniform float t, px; void main(){ float s = mod(position.x + lane.z * t + 750.0, 1500.0) - 750.0; vec3 w = vec3(lane.x * s - lane.y * position.z, position.y, lane.y * s + lane.x * position.z), v = cameraPosition - w; float d = length(v), f = dot(normalize(v.xz + 1e-4), lane.xy * lane.w); c = color * smoothstep(-0.2, 0.5, f) * smoothstep(70.0, 150.0, d) * smoothstep(750.0, 620.0, abs(s)) * 6.0 / (1.0 + d * 0.0012); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_PointSize = px * clamp(900.0 / d, 1.8, 5.0); }',
    fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * smoothstep(1.0, 0.1, r), 1.0); }' });
  const p = new THREE.Points(g, m); p.name = 'sky_lanes'; p.frustumCulled = false; p.renderOrder = 3; return p;
}

// 발밑 그늘: 물건 밑면만 한 부드러운 어둠. 구운 바닥 빛에는 차와 사람의 그림자가 없어 떠 보이던 것을 붙잡아 준다
const SHADE = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 u; void main(){ vec2 a = smoothstep(vec2(1.0), vec2(0.45), abs(u)); gl_FragColor = vec4(vec3(1.0 - 0.80 * a.x * a.y), 1.0); }' });
function footShade(g, grow) {      // g 와 같은 좌표(16비트로 줄인 것)로 만들어야 같은 자리 행렬을 함께 쓴다
  g.computeBoundingBox(); const b = g.boundingBox, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), e = w * grow + 0.04 * (b.max.y - b.min.y), x0 = b.min.x - e, x1 = b.max.x + e, z0 = b.min.z - e, z1 = b.max.z + e, y = b.min.y + 0.004 * (b.max.y - b.min.y);
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); return q;
}

function carLights(cars) {
  const g = new THREE.BufferGeometry(), P = [], D = [], C = [];
  for (const [x, y, z, fx, fz] of cars) for (const e of [1, -1]) for (const q of [-0.62, 0.62]) { P.push(x + fx * 2.4 * e - fz * q, y, z + fz * 2.4 * e + fx * q); D.push(fx * e, fz * e); C.push(...(e > 0 ? [1.0, 0.98, 0.94] : [1.0, 0.10, 0.16])); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('dir', new THREE.Float32BufferAttribute(D, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 1 }, tail: { value: new THREE.Color(1, 0.10, 0.16) } },
    vertexShader: 'attribute vec2 dir; attribute vec3 color; varying vec3 c; uniform float px; uniform vec3 tail; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec3 v = cameraPosition - w.xyz; float d = length(v), f = dot(normalize(v.xz + 1e-4), dir); c = (color.g < 0.5 ? tail : color) * smoothstep(-0.15, 0.6, f) * smoothstep(215.0, 270.0, d) * 5.0 / (1.0 + d * 0.0010); gl_Position = projectionMatrix * viewMatrix * w; gl_PointSize = px * clamp(900.0 / d, 1.8, 4.5); }',
    fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * smoothstep(1.0, 0.1, r), 1.0); }' });
  const p = new THREE.Points(g, m); p.name = 'car_lights'; p.frustumCulled = false; p.renderOrder = 3; return p;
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

// 화질 자동 조절: 기기에서 한 장 걸린 시간을 재서 계단(steps, 앞이 가장 좋은 화질)을 오르내린다. 휴대폰마다 속도를 미리 알 수 없어서다.
// 내려도 빨라지지 않으면(초당 30장으로 묶인 절전 상태 등) 화질만 잃으므로 되돌리고 더 내리지 않는다. 올렸다가 느려진 계단은 다시 시도하지 않는다.
export class AutoRes {
  constructor(apply, steps, at = 0, { slow = 1 / 38, fast = 1 / 55 } = {}) { Object.assign(this, { apply, steps, at, slow, fast, top: 0, low: steps.length - 1, w: [], skip: 60, calm: 0, big: 0, down: null, up: false }); }
  go(to) { this.at = to; this.apply(this.steps[to]); this.w = []; this.skip = 12; this.calm = 0; }
  tick(dt) {
    if (dt > 1) { if (++this.big < 4) { this.w = []; return; } } else this.big = 0;      // 창을 가리거나 탭을 바꾼 시간은 뺀다. 거듭되면 정말 느린 것이다
    if (this.skip > 0) { this.skip -= Math.max(1, dt * 60); return; } this.w.push(dt); if (this.w.length < (dt > 0.5 ? 3 : dt > 0.12 ? 9 : 45)) return;
    const a = this.w.sort((x, y) => x - y)[this.w.length >> 1]; this.w = [];      // 가운데값: 파일을 읽다 한두 번 멈칫한 것에 속지 않는다
    const low = a > 1 / 24 ? this.low : Math.min(this.low, this.steps.length - 2);      // 마지막 계단(빛 번짐까지 끔)은 초당 24장도 안 될 때만
    if (this.down) { const { from, was } = this.down; if (a > was * 0.93) { if (this.at < low) { this.go(this.at + 1); return; }      // 화면이 60·30장 단위로 끊겨 나가 조금 내려서는 티가 안 난다. 끝까지 내려 본다
      this.low = from; this.down = null; this.go(from); return; } this.down = null; }
    if (a > this.slow) { if (this.up) this.top = this.at + 1; if (this.at < low) { this.down = this.up ? null : { from: this.at, was: a }; this.up = false; this.go(this.at + 1); } this.up = false; }
    else if (a < this.fast) { if (++this.calm >= (this.up ? 3 : 6)) { this.calm = 0; this.up = false; if (this.at > this.top) { this.up = true; this.go(this.at - 1); } } }
    else this.calm = 0;
  }
}
