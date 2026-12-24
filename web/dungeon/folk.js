// 거리의 행인마다 몸집을 다르게 한다. 도시 그림(city_look.js)의 행인 열 가지는 옷은 달라도 몸은 남녀 두 가지를 같이 쓴다.
// 존재 이유: 멀리서 그림자만 봐도 서로 다른 사람이어야 거리가 사람 사는 곳으로 보인다(사용자 2026-12-24 "동네 사람이랑 몸을 좀더 다양하게 만들어줘", 거리의 행인도, "멀리서도 구분되게").
// 방법: 모형을 새로 받지 않는다. 그릴 때 GPU 가 사람이 선 자리의 값으로 몸집 하나를 골라 점을 옮긴다. 같은 옷이라도 사람마다 달라지고, 가까운·중간·먼 모형이 같은 자리 값을 쓰므로 다가가도 몸이 바뀌지 않는다.
// 바뀌는 정보: 없음(자리가 같으면 늘 같은 몸집)
//   옷 색도 같은 방법으로 사람마다 다르게 한다(사용자 2026-12-24 "행위 몸집 계속 적용해. 개선하고")
// 몸집: 키 배수, 몸통 너비, 다리 길이, 머리 크기 / 배, 어깨, 앞으로 굽음, 엉덩이. 원래 키는 남 1.78 m · 여 1.66 m 이다
export const BODIES = {
  보통: [1.00, 1.00, 1.00, 1.00, 0.00, 0.00, 0.00, 0.00],
  '아주 작은 사람': [0.70, 1.06, 0.88, 1.24, 0.02, -0.06, 0.00, 0.00],
  '키 크고 마른 사람': [1.15, 0.80, 1.08, 0.92, 0.00, -0.02, 0.02, 0.00],
  '산만 한 사람': [1.20, 1.24, 0.97, 0.88, 0.05, 0.20, 0.03, 0.04],
  '배 나온 사람': [0.98, 1.16, 0.94, 1.00, 0.11, 0.02, -0.02, 0.18],
  '작고 둥근 사람': [0.85, 1.28, 0.88, 1.10, 0.08, 0.05, 0.00, 0.26],
  '허리 굽은 사람': [0.93, 0.98, 0.94, 1.03, 0.02, -0.05, 0.17, 0.00],
  '어깨 넓은 사람': [1.06, 1.02, 1.05, 0.93, 0.00, 0.24, 0.00, -0.10],
  '엉덩이 넓은 사람': [0.95, 1.02, 1.00, 1.02, 0.01, -0.08, 0.00, 0.34],
  '다리 긴 사람': [1.08, 0.88, 1.20, 0.94, 0.00, 0.02, 0.00, 0.04],
  '짧은 다리에 큰 몸통': [0.92, 1.22, 0.76, 1.08, 0.05, 0.14, 0.02, -0.04],
  '깡마른 작은 사람': [0.86, 0.76, 0.98, 1.10, 0.00, -0.08, 0.06, -0.06],
};
// 옷: [색 셋, 밝기 배]. 같은 옷도 사람마다 색과 밝기가 다르다. 빨강(적)·주황(말 거는 동네 사람)·노랑(위험 예고)은 쓰지 않는다. 첫째는 원래 색 그대로
export const WEAR = { 그대로: [1, 1, 1, 0], '밝은 잿빛': [0.92, 0.97, 1.08, 3.6], 하늘: [0.42, 0.78, 1.20, 3.2], 청록: [0.30, 0.95, 0.90, 2.4], 보라: [0.86, 0.52, 1.25, 2.6], '짙은 남색': [0.45, 0.60, 1.30, 0.9], 이끼: [0.62, 0.86, 0.60, 2.0], 흰빛: [0.98, 1.02, 1.10, 6.0], 먹빛: [0.80, 0.85, 1.00, 0.5] };
const L = Object.values(BODIES), W = Object.values(WEAR), WEARS = W.flat(), v4 = (q) => `vec4(${q.map((v) => v.toFixed(3)).join(', ')})`;
const HEAD = `
uniform vec3 uFoot; uniform float uTall; varying vec4 vWear;
uniform vec4 uWear[${W.length}];
const vec4 FA[${L.length}] = vec4[${L.length}](${L.map((q) => v4(q.slice(0, 4))).join(', ')});
const vec4 FB[${L.length}] = vec4[${L.length}](${L.map((q) => v4(q.slice(4))).join(', ')});
float hump(float v, float c, float w) { v = (v - c) / w; return exp(-v * v); }`;
// 옷 고르기는 h >> 16 을 쓰지 않고 나눗셈으로 한다: 맥의 그래픽 장치가 그 식을 잘못 계산해 엉뚱한 자리를 읽었다
// p: 발밑이 0, 머리끝이 1. 앞은 +x, 옆은 z
const BODY = `
  { uvec2 u = floatBitsToUint(instanceMatrix[3].xz); uint h = u.x * 73856093u ^ u.y * 19349663u; h ^= h >> 13; h *= 1274126177u; h ^= h >> 16;
    vec4 a = FA[h % ${L.length}u], b = FB[h % ${L.length}u]; vWear = uWear[int((h / ${L.length}u) % ${W.length}u)]; float j = float((h >> 8) & 255u) / 255.0 - 0.5;
    vec3 p = (transformed - uFoot) / uTall; float y = p.y, body = 1.0 - smoothstep(0.82, 0.87, y);
    p.xz *= mix(a.w, a.y * (1.0 + b.y * hump(y, 0.76, 0.11) + b.w * hump(y, 0.50, 0.10) + b.x * 1.6 * hump(y, 0.62, 0.11)), body);
    p.x += b.x * hump(y, 0.60, 0.085) * smoothstep(-0.02, 0.06, p.x) * (1.0 - smoothstep(0.08, 0.15, abs(p.z)));
    p.y = y < 0.5 ? y * a.z : 0.5 * a.z + (y - 0.5) * (2.0 - a.z);
    if (y > 0.845) p.y += (y - 0.845) * (a.w - 1.0);
    float s = smoothstep(0.42, 1.0, y); p.x += b.z * s * s * 1.3; p.y -= b.z * s * s * 0.5;
    transformed = uFoot + p * uTall * a.x * (1.0 + j * 0.06); }
#include <project_vertex>`;

// 옷만 물들인다: 살갗은 붉은 쪽이 푸른 쪽보다 밝으므로 그것으로 가른다
// 모형은 어두운 거리에서도 보이게 옷 색을 스스로 내는 빛(emissive)에도 담고 있어 둘 다 물들인다. 밝게 빛나는 띠와 바이저는 그대로 둔다
const HUE = `varying vec4 vWear;
vec3 wear(vec3 c, float top) { float l = dot(c, vec3(0.30, 0.59, 0.11)), k = (1.0 - smoothstep(0.10, 0.22, (c.r - c.b) / max(c.r, 1e-4))) * (1.0 - smoothstep(top, top * 1.6, l)); return vWear.a > 0.0 ? mix(c, vWear.rgb * min(l * vWear.a, top), k) : c; }`;

// 그 자리에 선 사람의 몸집 이름. 아래 셰이더와 같은 셈이다(검사가 고르게 섞이는지 볼 때 쓴다)
export function bodyAt(x, z) {
  const f = new Float32Array([x, z]), u = new Uint32Array(f.buffer); let h = (Math.imul(u[0], 73856093) ^ Math.imul(u[1], 19349663)) >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; h ^= h >>> 16; return Object.keys(BODIES)[(h >>> 0) % L.length];
}

function shaped(m, foot, tall) {
  const n = m.clone(), prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); n.userData = {}; n.name = 'folk';      // 이름을 바꾸는 까닭: 깊이 먼저 찍기(city_look.js depth)는 옮기기 전 모양이라 어긋난다
  n.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r); sh.uniforms.uFoot = { value: foot }; sh.uniforms.uTall = { value: tall }; sh.uniforms.uWear = { value: WEARS };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <project_vertex>', BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HUE).replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = wear(diffuseColor.rgb, 0.5);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = wear(totalEmissiveRadiance, 0.16);');
  };
  n.customProgramCacheKey = () => 'folk' + (key ? key() : ''); return n;
}
// 행인 묶음마다 가까운·중간·먼 모형의 재질을 몸집이 달라지는 것으로 바꾼다
export function dressFolk(props) {
  for (const s of props.sets) {
    if (!s.man) continue; const g = (s.hi || s.mesh).geometry, P = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox, tall = b.max.y - b.min.y; let x = 0, z = 0, n = 0;
    for (let i = 0; i < P.count; i++) { const y = (P.getY(i) - b.min.y) / tall; if (y > 0.86) { x += P.getX(i); z += P.getZ(i); n++; } }      // 몸의 한가운데 = 머리 자리(팔다리나 가방에 끌려가지 않게)
    const foot = b.min.clone().set(x / n, b.min.y, z / n); for (const k of ['mesh', 'lo', 'hi']) if (s[k]) s[k].material = shaped(s[k].material, foot, tall);
  }
}
