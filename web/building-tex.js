// 건물 용도 분류표: 용도별 이름·벽색·지붕색·보통 층고와 '층수 색' 보기 색. 왜: 항공사진을 쓰지 않고 용도(공동주택·업무·근린생활·단독·교육·공장)로 건물 모습을 정하기 때문이다.
// 벽 그림은 facade.js 가 그린다. 벽·지붕 색은 자료가 아니라 용도별로 고른 색이다. 쓰는 곳: building-mesh.js, infopanel.js(용도 이름).
import * as THREE from "three";

/** 용도별 이름·벽색·지붕색·보통 층고(m, 대장 층수가 없을 때). 벽 그림은 facade.js */
export const KIND = {
  apt: { label: "공동주택", fh: 2.9, wall: [0xe4e0d8, 0xd9d5cc, 0xe8e3d8, 0xcfcdc8], roof: [0x9b9c98, 0x8f928f] },
  office: { label: "업무·공공", fh: 4.0, wall: [0xd3d6d8, 0xc9c5bc, 0xb9bec2, 0xdad6cc], roof: [0x8d9194, 0x9a9b97] },
  shop: { label: "근린생활", fh: 3.8, wall: [0xd6ccbc, 0xb8a48e, 0x9c6b52, 0xa9a9a6, 0xcdc6ba, 0x7d746b], roof: [0x5f8069, 0x9a978e, 0x868781, 0x6b8c75] },
  house: { label: "단독·소규모", fh: 3.1, wall: [0xd9d0c1, 0xa86f54, 0xc9c4ba, 0xa8957c, 0xe0dbd0], roof: [0x7c4638, 0x4f565c, 0x57705f, 0x8f8c85, 0x65503f] },
  school: { label: "교육", fh: 3.9, wall: [0xdccfb6, 0xd3c4a8, 0xddd6c8], roof: [0x5f8069, 0x8f928c] },
  factory: { label: "공장·창고", fh: 6.0, wall: [0xd0d4d6, 0xbcc6cd, 0xd6d2c9], roof: [0x5a748f, 0xa4a7a9, 0x7f898d, 0x54766a] },
};
/** 높이(m)별 '층수 색' 보기에서 쓰는 색 */
export const FLOOR_COL = (h) => new THREE.Color(h >= 45 ? 0xd9534f : h >= 25 ? 0xf0ad4e : h >= 12 ? 0xe8d36a : h >= 6 ? 0xa9c9a4 : 0xdfe6ee);   // 높이(m) 기준

/** 1층 전면 높이(m) */
export const FRONT_H = 4.2;
/** 옥상 난간·설비 박스의 색 */
export const DETAIL = new THREE.Color(0xb4b6b5);
