// 행인 모양. 왜: 상자를 쌓은 인형은 장난감처럼 보이므로, 사람 몸 자료(people-body.js)에 옷·머리카락 겹을 입혀 실제 걸음 각도로 걷게 한다.
// 뼈 계산은 처음 한 번만 해서 '점마다·장면마다 자리'를 그림(텍스처) 한 장에 담아 두고, 그래픽카드가 사람마다 제 걸음에 맞는 장면을 읽는다(수백 명도 묶음으로 한 번에 그린다).
// 옷 색·머리색·차림 비율은 임의 값이고 실제 사람 자료가 아니다. 바뀌는 정보: 없음(시각·밤 빛은 look.js 의 U). 쓰는 곳: traffic.js.
import * as THREE from "three";
import { U, GLSL, LITE } from "./look.js";
import { BODY, POS, JOINT, WEIGHT, FACE, POSE } from "./people-body.js";

/** 가까운 모양·중간 모양을 그리는 거리(m) */
export const P_NEAR = LITE ? 25 : 40, P_MID = LITE ? 70 : 160;
/** 한 걸음 주기(왼발+오른발)에 키 1.75m 어른이 나아가는 거리(m) */
export const STRIDE = BODY.stride;
/** 계절마다 어떤 차림이 얼마나 많은지(가중치, 임의 값). kids = 어린이 차림 */
export const WEAR = {
  spring: { man: 40, padding: 2, woman: 32, coat: 10, skirt: 16, child: 15 }, summer: { tee: 48, dress: 26, man: 4, woman: 8, skirt: 14, kid: 15 },
  autumn: { man: 38, padding: 5, woman: 28, coat: 18, skirt: 11, child: 15 }, winter: { man: 10, padding: 42, woman: 8, coat: 38, skirt: 2, child: 15 },
};
export const KIDS = ["child", "kid"];
const TW = 2048, FRAMES = BODY.walk + BODY.idle;
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ---------- 색: 사람마다 한 줄. 칸 = 피부·윗옷·아래옷·신발·머리·가방·눈·다리(스타킹). scripts/build_people_body.py 의 칸 번호와 같은 순서 ----------
const SKINS = [0xd9a987, 0xe3b797, 0xcf9c78, 0xdcb091], HAIRS = [0x15110f, 0x1c1512, 0x2a1c15, 0x3a261a, 0x15110f, 0x77736e];
const SHOES = [0x17171a, 0xd8d6d0, 0x3b2d24, 0x8b8c8e], BAGS = [0x1a1b1f, 0x2b3a52, 0x6e4f36, 0x5a5f55, 0x9c3a34];
/** 계절별 옷 색: 겨울은 어둡게, 여름은 밝게. LEG = 치마·외투 밑 다리(겨울은 검은 스타킹만) */
const DARKT = [0x1b1d21, 0x1b1d21, 0x1b1d21, 0x23304a, 0x55595e, 0x8d8f90, 0x9a8465, 0x4a4f3a, 0x6b2a2c, 0xcfc9bd], MIDT = [0x1b1d21, 0x23304a, 0x55595e, 0x8d8f90, 0xcfc9bd, 0xe5e3de, 0x9a8465, 0x4a4f3a, 0x3f5f7d, 0x7d8ea0, 0xb9a48c, 0x2f4a40, 0xb98a8a], LIGHTT = [0xe9e8e4, 0xe9e8e4, 0xe9e8e4, 0xcfc9bd, 0x1b1d21, 0x9fb2c2, 0x8d8f90, 0x23304a, 0xc7a9a0, 0x9dab96, 0xd6c9a4];
const PAL = {
  winter: { TOP: DARKT, BOT: [0x17181b, 0x17181b, 0x2a3448, 0x35445e, 0x4a4b4d], LEG: [0x1b1a1d, 0x232024] },
  spring: { TOP: MIDT, BOT: [0x17181b, 0x2a3448, 0x35445e, 0x4a4b4d, 0x8a7d68, 0x5b6f8c], LEG: [0x1b1a1d, 0x2a262a, 0xc99c7e] },
  summer: { TOP: LIGHTT, BOT: [0x17181b, 0x35445e, 0x5b6f8c, 0x8a7d68, 0xb5a98f, 0x4a4b4d], LEG: [0xd9a987, 0xe3b797] },
};
PAL.autumn = { ...PAL.spring, TOP: [...MIDT, ...DARKT] };
const PART = 32, SEASONS = ["spring", "summer", "autumn", "winter"], ROWS = PART * 4;
/** 계절에 맞는 색 줄 번호. n = 사람마다 정한 아무 정수 */
export const rowOf = (season, n) => SEASONS.indexOf(season) * PART + (n % PART);
let shared = null;
/** 몸 자료를 한 번만 푼다: 장면별 자리·법선 그림, 차림·단계별 형상 */
function body() {
  if (shared) return shared;
  const P = new Int16Array(bytes(POS).buffer), Jn = bytes(JOINT), W = bytes(WEIGHT), F = new Uint16Array(bytes(FACE).buffer), M = new Float32Array(bytes(POSE).buffer), nv = P.length / 3;
  const rows = Math.ceil(nv * FRAMES / TW), tex = new Int16Array(TW * rows * 4), at = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), G = {};
  const lists = Object.values(BODY.kinds).flatMap((k) => Object.values(k));
  for (let f = 0; f < FRAMES; f++) {
    for (let v = 0; v < nv; v++) {
      const x = P[v * 3] / 1e4, y = P[v * 3 + 1] / 1e4, z = P[v * 3 + 2] / 1e4; let a = 0, b = 0, c = 0;
      for (let k = 0; k < 3; k++) { const w = W[v * 3 + k] / 255; if (!w) continue; const m = (f * BODY.bones + Jn[v * 3 + k]) * 12; a += w * (M[m] * x + M[m + 1] * y + M[m + 2] * z + M[m + 3]); b += w * (M[m + 4] * x + M[m + 5] * y + M[m + 6] * z + M[m + 7]); c += w * (M[m + 8] * x + M[m + 9] * y + M[m + 10] * z + M[m + 11]); }
      at[v * 3] = c; at[v * 3 + 1] = b + .014; at[v * 3 + 2] = -a;                       // 자료는 앞 = +z, 화면은 앞 = +x. 0.014 = 신발 밑창 두께
    }
    nor.fill(0);
    for (const { v: [v0], f: [f0, fn] } of lists) for (let i = f0 * 3; i < (f0 + fn) * 3; i += 3) {
      const a = (F[i] + v0) * 3, b = (F[i + 1] + v0) * 3, c = (F[i + 2] + v0) * 3, ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], wx = at[c] - at[a], wy = at[c + 1] - at[a + 1], wz = at[c + 2] - at[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (const k of [a, b, c]) { nor[k] += x; nor[k + 1] += y; nor[k + 2] += z; }
    }
    for (let v = 0; v < nv; v++) {
      let x = nor[v * 3], y = nor[v * 3 + 1], z = nor[v * 3 + 2]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l;
      if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(t)) * (y < 0 ? -1 : 1); }      // 법선을 두 숫자로 접어 한 칸에 담는다
      const o = (f * nv + v) * 4, q = (s) => Math.round((s * .5 + .5) * 255); tex[o] = at[v * 3] * 8000; tex[o + 1] = at[v * 3 + 1] * 8000; tex[o + 2] = at[v * 3 + 2] * 8000; tex[o + 3] = q(x) | (q(y) << 8);
    }
  }
  const t = new THREE.DataTexture(tex, TW, rows, THREE.RGBAIntegerFormat, THREE.ShortType); t.internalFormat = "RGBA16I"; t.unpackAlignment = 4; t.needsUpdate = true;
  for (const [k, lods] of Object.entries(BODY.kinds)) for (const [lod, { v: [v0, vn], f: [f0, fn], s }] of Object.entries(lods)) {
    const pos = new Float32Array(vn * 3), a = new Float32Array(vn * 3); let i = 0;
    for (const [slot, n] of s) for (let j = 0; j < n; j++, i++) {
      const y = P[(v0 + i) * 3 + 1] / 1e4, x = Math.abs(P[(v0 + i) * 3] / 1e4), dim = slot === 2 || slot === 7 ? .55 + .45 * Math.min(1, Math.max(0, (.88 - y) / .25)) : slot === 0 && x < .2 ? .62 + .38 * Math.min(1, Math.max(0, (y - 1.49) / .07)) : slot === 1 ? 1 - .22 * Math.max(0, 1 - Math.abs(x - .17) / .06) * (y < 1.42 && y > 1.2 ? 1 : 0) : 1;
      pos.set([P[(v0 + i) * 3 + 2] / 1e4, y, -P[(v0 + i) * 3] / 1e4], i * 3); a.set([v0 + i, slot, dim], i * 3);                     // dim: 옷단 밑·턱 밑·겨드랑이의 그늘
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aV", new THREE.BufferAttribute(a, 3)); g.setIndex(new THREE.BufferAttribute(F.slice(f0 * 3, (f0 + fn) * 3), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); (G[k] ??= {})[lod] = g;
  }
  let sd = 7919; const rnd = () => ((sd = (sd * 48271) % 2147483647) / 2147483647), pick = (l) => l[Math.floor(rnd() * l.length)], pal = new Uint8Array(8 * ROWS * 4), c = new THREE.Color();
  for (let r = 0; r < ROWS; r++) [pick(SKINS), pick(PAL[SEASONS[r / PART | 0]].TOP), pick(PAL[SEASONS[r / PART | 0]].BOT), pick(SHOES), pick(HAIRS), pick(BAGS), 0x1a1210, pick(PAL[SEASONS[r / PART | 0]].LEG)].forEach((h, i) => pal.set([h >> 16, (h >> 8) & 255, h & 255, 255], (r * 8 + i) * 4));
  const pt = new THREE.DataTexture(pal, 8, ROWS); pt.colorSpace = THREE.SRGBColorSpace; pt.needsUpdate = true;
  return (shared = { G, uni: { uBody: { value: t }, uPal: { value: pt } }, nv });
}
/** 점 하나의 자리·법선을 읽는 셰이더. aP = (주기 0~1, 색 줄, 걷는 중이면 1) */
const READ = (nv) => `attribute vec3 aV, aP; uniform highp isampler2D uBody;
ivec4 pAt( float f ){ int i = int( f ) * ${nv} + int( aV.x + .5 ); return texelFetch( uBody, ivec2( i % ${TW}, i / ${TW} ), 0 ); }
vec3 pN( int w ){ vec2 e = vec2( float( w & 255 ), float( ( w >> 8 ) & 255 ) ) / 127.5 - 1.; vec3 n = vec3( e, 1. - abs( e.x ) - abs( e.y ) ); if ( n.z < 0. ) n.xy = ( 1. - abs( n.yx ) ) * vec2( n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1. ); return normalize( n ); }
void pose( out vec3 p, out vec3 n ){ float c = aP.z > .5 ? ${BODY.walk}. : ${BODY.idle}., b = aP.z > .5 ? 0. : ${BODY.walk}., x = fract( aP.x ) * c, i = min( floor( x ), c - 1. ), j = i + 1. >= c ? 0. : i + 1., u = x - i;
  ivec4 A = pAt( b + i ), B = pAt( b + j ); p = mix( vec3( A.xyz ), vec3( B.xyz ), u ) / 8000.; n = mix( pN( A.w ), pN( B.w ), u ); }
`;
function materials() {
  const { uni, nv } = body(), m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.userData.look = true;       // 밤 거리 빛을 여기서 직접 받는다
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, uni);
    sh.vertexShader = READ(nv) + "uniform sampler2D uPal; varying vec3 vWp, vCol;\n" + sh.vertexShader.replace("#include <beginnormal_vertex>", "vec3 bodyP, objectNormal; pose( bodyP, objectNormal );").replace("#include <begin_vertex>", "vec3 transformed = bodyP; vCol = texelFetch( uPal, ivec2( int( aV.y + .5 ), int( aP.y + .5 ) ), 0 ).rgb * aV.z;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n vWp = ( modelMatrix * instanceMatrix * vec4( transformed, 1. ) ).xyz;");
    sh.fragmentShader = "varying vec3 vWp, vCol;\n" + GLSL + sh.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb = vCol;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * streetLight( vWp ) * .7;");
  };
  m.customProgramCacheKey = () => "people";
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.userData.look = true;
  d.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uni); sh.vertexShader = READ(nv) + sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed, bodyN; pose( transformed, bodyN );"); };
  d.customProgramCacheKey = () => "people-depth"; return { m, d };
}
/** 발밑 그늘 */
function shade(count) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: "varying vec2 p; void main(){ p = position.xz * 2.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position.x * .95, .015, position.z * .75, 1. ); }",
    fragmentShader: "varying vec2 p; void main(){ float a = max( 1. - length( p ), 0. ); gl_FragColor = vec4( 0., 0., 0., .5 * a * a * ( 3. - 2. * a ) ); }" });
  m.userData.look = true; const f = new THREE.InstancedMesh(g, m, count); f.renderOrder = 1; return f;
}

/** 행인 묶음을 만든다. counts = 차림별 사람 수. put(차림, 단계 0 가까움 1 중간 2 멂, 행렬, 주기, 색 줄, 걷는 중) 을 사람마다 부르고 begin/end 로 감싼다 */
export function createPeopleMeshes(counts) {
  const { G } = body(), { m: mat, d } = materials(), group = new THREE.Group(), by = {}, all = [], total = Object.values(counts).reduce((a, b) => a + b, 0);
  for (const [k, n] of Object.entries(counts)) by[k] = ["near", "mid", "far"].map((lod) => {
    const g = new THREE.BufferGeometry(); for (const a of ["position", "aV"]) g.setAttribute(a, G[k][lod].attributes[a].clone()); g.setIndex(G[k][lod].index.clone()); g.boundingSphere = G[k][lod].boundingSphere;      // 버릴 때(dispose) 원본이 남게 복사해 쓴다
    const ph = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); ph.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aP", ph);
    const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = d; m.castShadow = !LITE && lod !== "far"; m.frustumCulled = false; m.count = 0; m.visible = false; group.add(m); all.push(m); return m;
  });
  const floor = shade(Math.max(total, 1)); floor.frustumCulled = false; floor.count = 0; floor.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(floor);
  return {
    group, all,
    begin() { for (const m of all) m.count = 0; floor.count = 0; },
    put(kind, lod, m4, phase, row, walk) { const m = by[kind][lod], i = m.count++; m.setMatrixAt(i, m4); m.geometry.attributes.aP.setXYZ(i, phase, row, walk ? 1 : 0); if (lod < 2) floor.setMatrixAt(floor.count++, m4); },
    end() { for (const m of [...all, floor]) { m.visible = m.count > 0; for (const [a, n] of [[m.instanceMatrix, 16], [m.geometry.attributes.aP, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * n); a.needsUpdate = true; } } },
    get drawn() { return all.reduce((a, m) => a + m.count, 0); },
  };
}
