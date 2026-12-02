// 건물 벽·1층 상점 전면의 그림(용도별 캔버스 텍스처)과 용도 분류표. 왜: 항공사진을 쓰지 않고 용도(공동주택·업무·근린생활·단독·교육·공장)마다
// 창·발코니·유리 모양을 직접 그려 건물이 용도로 구분돼 보이게 한다. 밤에는 창문 일부가 켜지는 점등 그림을 함께 둔다.
// 순수한 그림 만들기라 화면·장면 상태를 건드리지 않는다. 쓰는 곳: building-mesh.js, infopanel.js(용도 이름).
import * as THREE from "three";

/** 한 층의 높이(m). 벽 그림의 세로 반복 단위 */
export const FLOOR_H = 3.3;
/** 가로 tw(m) × 세로 th(m) 한 칸을 반복하는 벽 그림 */
export function canvasTex(tw, draw, th = FLOOR_H) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 128);
  draw(x);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tw, 1 / th);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** 야간 점등 그림: 8×8 창 가운데 p 비율만 켜진다(같은 무늬 반복이 덜 보이게 큰 타일) */
export function litTex(tw, rect, p, cols, th = FLOOR_H, seed = 1) {
  const N = 8, S = 64, c = document.createElement("canvas"); c.width = c.height = N * S;
  const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, N * S, N * S);
  let s = seed * 9301;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (rnd() > p) continue;
    x.fillStyle = cols[Math.floor(rnd() * cols.length)];
    x.globalAlpha = 0.55 + 0.45 * rnd();
    x.fillRect(i * S + rect[0] / 2, j * S + rect[1] / 2, rect[2] / 2, rect[3] / 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / (tw * N), 1 / (th * N));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const WARM = ["#ffd58a", "#ffe6b0", "#fff1d2", "#ffc870"], COOL = ["#d8e8ff", "#eef4ff", "#ffe9c4"];
/** 용도별 이름·벽 그림·벽색·지붕색·점등 그림 */
export const KIND = {
  apt: { label: "공동주택", tex: canvasTex(3.2, (x) => {
      x.fillStyle = "#8492a0"; x.fillRect(16, 40, 96, 40);          // 거실 창
      x.fillStyle = "#a9b4bf"; x.fillRect(16, 40, 96, 6);
      x.fillStyle = "#f4f4f1"; x.fillRect(12, 70, 104, 8);          // 발코니 난간
      x.fillStyle = "#d9d7d2"; x.fillRect(0, 118, 128, 10);         // 슬래브
    }),
    wall: [0xf4f3ef, 0xeeeae2, 0xf2efe8], roof: [0xbdbdb8, 0xb3b6b2], lit: litTex(3.2, [16, 40, 96, 40], 0.45, WARM, FLOOR_H, 1) },
  office: { label: "업무·공공", tex: canvasTex(3, (x) => {
      x.fillStyle = "#4d6478"; x.fillRect(0, 12, 128, 96);          // 커튼월 유리
      x.fillStyle = "#6f8aa2"; x.fillRect(0, 12, 128, 14);
      x.fillStyle = "#c9ccd0"; x.fillRect(60, 0, 8, 128);           // 멀리언
    }),
    wall: [0xd6dbe0, 0xe2e2de, 0xc9d2da], roof: [0x9ea3a8, 0xa9aaa6], lit: litTex(3, [6, 22, 52, 76], 0.42, ["#9fb2cc", "#c9d6ea", "#e6d2a8"], FLOOR_H, 2) },   // 업무: 칸의 절반 폭만 은은하게
  shop: { label: "근린생활", tex: canvasTex(4, (x) => {
      x.fillStyle = "#5e6a75"; x.fillRect(14, 34, 100, 54);
      x.fillStyle = "#8994a0"; x.fillRect(14, 34, 100, 8);
      x.fillStyle = "#cfcac0"; x.fillRect(0, 118, 128, 10);
    }),
    wall: [0xe7dccb, 0xd8d2c8, 0xe4d4c2, 0xcfd6d8], roof: [0xb8b4aa, 0xa7a49c], lit: litTex(4, [14, 34, 100, 54], 0.5, WARM, FLOOR_H, 3) },
  house: { label: "단독·소규모", tex: canvasTex(4, (x) => {
      x.fillStyle = "#5d6670"; x.fillRect(40, 38, 48, 44);
      x.fillStyle = "#f1eee8"; x.fillRect(62, 38, 4, 44);
    }),
    wall: [0xe9e2d6, 0xc98f6e, 0xd8d4cc, 0xb9a48a], roof: [0xa35a4a, 0x6f7f8f, 0x5d7f6a, 0xb0aca3, 0x8a6a55], lit: litTex(4, [40, 38, 48, 44], 0.5, WARM, FLOOR_H, 4) },
  school: { label: "교육", tex: canvasTex(4, (x) => {
      x.fillStyle = "#62717e"; x.fillRect(0, 36, 128, 50);           // 띠창
      x.fillStyle = "#e8e0cf"; x.fillRect(62, 36, 4, 50);
    }),
    wall: [0xf0e6cf, 0xe9dcc0], roof: [0x7fa38c, 0x6e9a83], lit: litTex(4, [0, 36, 128, 50], 0.1, COOL, FLOOR_H, 5) },
  factory: { label: "공장·창고", tex: canvasTex(1, (x) => {
      x.fillStyle = "#cfd3d6"; x.fillRect(0, 0, 18, 128);           // 골강판 리브
      x.fillStyle = "#b9bec2"; x.fillRect(64, 0, 10, 128);
    }),
    wall: [0xe1e4e6, 0xd2dbe2, 0xe6e2da], roof: [0x6d8fb3, 0xc4c6c8, 0x9aa4a8, 0x5f8a7a] },
};
/** 높이(m)별 '층수 색' 보기에서 쓰는 색 */
export const FLOOR_COL = (h) => new THREE.Color(h >= 45 ? 0xd9534f : h >= 25 ? 0xf0ad4e : h >= 12 ? 0xe8d36a : h >= 6 ? 0xa9c9a4 : 0xdfe6ee);   // 높이(m) 기준

// 1층 상점 전면 (상가·업무·업장 있는 건물): 위쪽 간판 띠(정점 색 = 간판색) + 유리 + 멀리언
/** 1층 전면 높이(m) */
export const FRONT_H = 4.2;
/** 옥상 난간·설비 박스의 색 */
export const DETAIL = new THREE.Color(0xc9ccce);
/** 1층 전면 벽 그림 */
export const frontTex = canvasTex(3, (x) => {
  x.fillStyle = "#3a4855"; x.fillRect(0, 30, 128, 88);            // 유리
  x.fillStyle = "#5d6e7d"; x.fillRect(0, 30, 128, 10);
  x.fillStyle = "#d5d8dc"; x.fillRect(0, 26, 128, 4); x.fillRect(0, 30, 5, 98); x.fillRect(62, 30, 4, 98);   // 프레임
  x.fillStyle = "#9aa0a6"; x.fillRect(0, 118, 128, 10);            // 걸레받이
}, FRONT_H);
/** 1층 전면 야간 점등 그림 */
export const frontLit = litTex(3, [5, 30, 123, 88], 0.85, ["#fff3d6", "#ffe2a8", "#e8f1ff"], FRONT_H, 6);
/** 간판 색 후보 */
export const SIGN = [0xffffff, 0xe03131, 0x1971c2, 0xf08c00, 0x2f9e44, 0xfab005, 0x7048e8, 0x0ca678, 0xf4f1ea];
