// 「충북혁신도시 키우기」(/sim)만 쓰는 밝은 미니어처 재질(SCN-06). 왜: 지도(현실 맵)의 벽·바닥은 사진처럼 어둡고 자잘한 무늬라, 같은 재질을 쓰면
// 게임의 블록 색과 땅 색이 죽어 지을 곳이 눈에 안 들어온다. 건물 모양은 지도와 같이 쓰고 겉 재질만 여기서 준다. 게임은 늘 낮이라 밤 불빛은 없다.
// 순수한 재질 만들기라 화면 상태를 건드리지 않는다. 쓰는 곳: sim.js.
import * as THREE from "three";

// 벽 그림 한 장 = 창 한 칸 × 한 층(벽 좌표가 칸·층 단위라 1 마다 되풀이된다, building-mesh.js)
function tile(draw) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 128); draw(x);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const DRAW = {
  apt: (x) => {
      x.fillStyle = "#8492a0"; x.fillRect(16, 40, 96, 40);          // 거실 창
      x.fillStyle = "#a9b4bf"; x.fillRect(16, 40, 96, 6);
      x.fillStyle = "#f4f4f1"; x.fillRect(12, 70, 104, 8);          // 발코니 난간
      x.fillStyle = "#d9d7d2"; x.fillRect(0, 118, 128, 10);         // 슬래브
  },
  office: (x) => {
      x.fillStyle = "#4d6478"; x.fillRect(0, 12, 128, 96);          // 커튼월 유리
      x.fillStyle = "#6f8aa2"; x.fillRect(0, 12, 128, 14);
      x.fillStyle = "#c9ccd0"; x.fillRect(60, 0, 8, 128);           // 멀리언
  },
  shop: (x) => {
      x.fillStyle = "#5e6a75"; x.fillRect(14, 34, 100, 54);
      x.fillStyle = "#8994a0"; x.fillRect(14, 34, 100, 8);
      x.fillStyle = "#cfcac0"; x.fillRect(0, 118, 128, 10);
  },
  house: (x) => {
      x.fillStyle = "#5d6670"; x.fillRect(40, 38, 48, 44);
      x.fillStyle = "#f1eee8"; x.fillRect(62, 38, 4, 44);
  },
  school: (x) => {
      x.fillStyle = "#62717e"; x.fillRect(0, 36, 128, 50);           // 띠창
      x.fillStyle = "#e8e0cf"; x.fillRect(62, 36, 4, 50);
  },
  factory: (x) => {
      x.fillStyle = "#cfd3d6"; x.fillRect(0, 0, 18, 128);           // 골강판 리브
      x.fillStyle = "#b9bec2"; x.fillRect(64, 0, 10, 128);
  },
  front: (x) => {
  x.fillStyle = "#3a4855"; x.fillRect(0, 30, 128, 88);            // 유리
  x.fillStyle = "#5d6e7d"; x.fillRect(0, 30, 128, 10);
  x.fillStyle = "#d5d8dc"; x.fillRect(0, 26, 128, 4); x.fillRect(0, 30, 5, 98); x.fillRect(62, 30, 4, 98);   // 프레임
  x.fillStyle = "#9aa0a6"; x.fillRect(0, 118, 128, 10);            // 걸레받이
  },
};
const plain = () => new THREE.MeshLambertMaterial({ vertexColors: true });
function wall(k) {
  const mt = new THREE.MeshLambertMaterial({ vertexColors: true, map: tile(DRAW[k]) });
  mt.onBeforeCompile = (sh) => {                // 거리 700m→1800m 에 걸쳐 창문 무늬를 평균 밝기로 흐려 멀리서 자글거리지 않게
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>",
      "#include <map_fragment>\n float fadeW = smoothstep(700.0, 1800.0, vViewPosition.z);\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82) * vColor.rgb, fadeW);");
  };
  return mt;
}
/** createBuildings 의 mats 에 넣는 재질 묶음 */
export const filmMats = { wall, roof: plain, detail: plain };
/** 바닥 조각 한 장의 재질: 바닥 그림 그대로 */
export const filmGround = (tex) => new THREE.MeshLambertMaterial({ map: tex });
