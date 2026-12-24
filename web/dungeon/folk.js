// 거리의 행인마다 몸집을 다르게 한다. 도시 그림(city_look.js)의 행인 열 가지는 옷은 달라도 몸은 남녀 두 가지를 같이 쓴다.
// 존재 이유: 멀리서 그림자만 봐도 서로 다른 사람이어야 거리가 사람 사는 곳으로 보인다(사용자 2026-12-24 "동네 사람이랑 몸을 좀더 다양하게 만들어줘", 거리의 행인도, "멀리서도 구분되게").
// 방법: 모형을 새로 받지 않는다. 그릴 때 GPU 가 사람이 선 자리의 값으로 몸집 하나를 골라 점을 옮긴다. 같은 옷이라도 사람마다 달라지고, 가까운·중간·먼 모형이 같은 자리 값을 쓰므로 다가가도 몸이 바뀌지 않는다.
// 바뀌는 정보: 없음(자리가 같으면 늘 같은 몸집)
// 몸집: 키 배수, 몸통 너비, 다리 길이, 머리 크기 / 배, 어깨, 앞으로 굽음, 엉덩이. 원래 키는 남 1.78 m · 여 1.66 m 이다
export const BODIES = {
  보통: [1.00, 1.00, 1.00, 1.00, 0.00, 0.00, 0.00, 0.00],
  '아주 작은 사람': [0.70, 1.06, 0.88, 1.24, 0.02, -0.06, 0.00, 0.00],
  '키 크고 마른 사람': [1.15, 0.80, 1.08, 0.92, 0.00, -0.02, 0.02, 0.00],
  '산만 한 사람': [1.19, 1.24, 0.97, 0.90, 0.05, 0.30, 0.03, 0.05],
  '배 나온 사람': [0.98, 1.16, 0.94, 1.00, 0.11, 0.02, -0.02, 0.18],
  '작고 둥근 사람': [0.85, 1.28, 0.88, 1.10, 0.08, 0.05, 0.00, 0.26],
  '허리 굽은 사람': [0.93, 0.98, 0.94, 1.03, 0.02, -0.05, 0.17, 0.00],
  '어깨 넓은 사람': [1.06, 1.02, 1.03, 0.94, 0.00, 0.34, 0.00, -0.08],
  '엉덩이 넓은 사람': [0.95, 1.02, 1.00, 1.02, 0.01, -0.08, 0.00, 0.34],
};
const L = Object.values(BODIES), v4 = (q) => `vec4(${q.map((v) => v.toFixed(3)).join(', ')})`;
const HEAD = `
uniform vec3 uFoot; uniform float uTall;
const vec4 FA[${L.length}] = vec4[${L.length}](${L.map((q) => v4(q.slice(0, 4))).join(', ')});
const vec4 FB[${L.length}] = vec4[${L.length}](${L.map((q) => v4(q.slice(4))).join(', ')});
float hump(float v, float c, float w) { v = (v - c) / w; return exp(-v * v); }`;
// p: 발밑이 0, 머리끝이 1. 앞은 +x, 옆은 z
const BODY = `
  { uvec2 u = floatBitsToUint(instanceMatrix[3].xz); uint h = u.x * 73856093u ^ u.y * 19349663u; h ^= h >> 13; h *= 1274126177u; h ^= h >> 16;
    vec4 a = FA[h % ${L.length}u], b = FB[h % ${L.length}u]; float j = float((h >> 8) & 255u) / 255.0 - 0.5;
    vec3 p = (transformed - uFoot) / uTall; float y = p.y, body = 1.0 - smoothstep(0.82, 0.87, y);
    p.xz *= mix(a.w, a.y * (1.0 + b.y * hump(y, 0.76, 0.11) + b.w * hump(y, 0.50, 0.10) + b.x * 1.6 * hump(y, 0.62, 0.11)), body);
    p.x += b.x * hump(y, 0.60, 0.085) * smoothstep(-0.02, 0.06, p.x) * (1.0 - smoothstep(0.08, 0.15, abs(p.z)));
    p.y = y < 0.5 ? y * a.z : 0.5 * a.z + (y - 0.5) * (2.0 - a.z);
    if (y > 0.845) p.y += (y - 0.845) * (a.w - 1.0);
    float s = smoothstep(0.42, 1.0, y); p.x += b.z * s * s * 1.3; p.y -= b.z * s * s * 0.5;
    transformed = uFoot + p * uTall * a.x * (1.0 + j * 0.06); }
#include <project_vertex>`;

// 그 자리에 선 사람의 몸집 이름. 아래 셰이더와 같은 셈이다(검사가 고르게 섞이는지 볼 때 쓴다)
export function bodyAt(x, z) {
  const f = new Float32Array([x, z]), u = new Uint32Array(f.buffer); let h = (Math.imul(u[0], 73856093) ^ Math.imul(u[1], 19349663)) >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; h ^= h >>> 16; return Object.keys(BODIES)[(h >>> 0) % L.length];
}

function shaped(m, foot, tall) {
  const n = m.clone(), prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); n.userData = {}; n.name = 'folk';      // 이름을 바꾸는 까닭: 깊이 먼저 찍기(city_look.js depth)는 옮기기 전 모양이라 어긋난다
  n.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r); sh.uniforms.uFoot = { value: foot }; sh.uniforms.uTall = { value: tall };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <project_vertex>', BODY);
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
