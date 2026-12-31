// 건물 겉모습: 용도별 벽 그림(코드로 그림)과 벽·옥상 재질. 왜: 창틀·층 띠·커튼·난간·물때가 있고, 유리에 하늘이 비치고, 밤에는 집집마다 불이 다르게 켜져야 실제 건물로 보인다.
// 도형은 늘리지 않는다. 벽 한 장 = 4×4칸 그림(가로 4칸 = 같은 자리에 올 수 있는 창 모양 넷, 세로 4줄 = 앞면·뒷면·창 없는 벽·1층)이고, 셰이더가 창 자리마다 칸을 골라 무늬가 반복돼 보이지 않는다.
// 창 줄 수는 건축물대장 층수에, 창 칸 수는 벽 길이에 맞춘다(모서리에서 창이 잘리지 않게). 항공사진·외부 그림은 쓰지 않는다. 쓰는 곳: building-mesh.js.
import * as THREE from "three";
import { LITE, U, GLSL } from "./look.js";

const S = LITE ? 128 : 256, N = 4, W = S * N;      // 칸 한 변(px). 휴대폰은 그림 메모리를 1/4 로
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** 용도 하나의 벽 그림 두 장을 만든다. draw(줄, 칸, 붓) 이 한 칸을 그린다. 장 1 = 색 + 유리 자리(투명값), 장 2 = 굴곡(RG) + 방 불빛(A) */
function atlas(seed, draw) {
  const cv = () => { const c = document.createElement("canvas"); c.width = c.height = W; return c.getContext("2d", { willReadFrequently: true }); };
  const C = cv(), M = cv(), H = cv(), R = cv(), rnd = rng(seed * 7919 + 13);
  for (const [x, f] of [[C, "#fff"], [M, "#000"], [H, "#808080"], [R, "#000"]]) { x.fillStyle = f; x.fillRect(0, 0, W, W); }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    for (const x of [C, M, H, R]) { x.save(); x.beginPath(); x.rect(c * S, r * S, S, S); x.clip(); x.setTransform(S, 0, 0, S, c * S, r * S); }
    draw(r, c, brush(C, M, H, R, rnd), rnd);
    for (const x of [C, M, H, R]) x.restore();
  }
  const [c, m, h, l] = [C, M, H, R].map((x) => x.getImageData(0, 0, W, W).data), A = new Uint8ClampedArray(W * W * 4), B = new Uint8ClampedArray(W * W * 4), k = 2.4 * .5, E = W - 1;
  let sd = seed * 7919 + 13;
  for (let y = 0; y < W; y++) {
    const yu = ((y + E) % W) * W, yd = ((y + 1) % W) * W, yo = y * W, out = (E - y) * W;
    for (let x = 0; x < W; x++) {
      const i = (yo + x) * 4, o = (out + x) * 4; let g = 0;
      if (!m[i]) { sd = (sd * 48271) % 2147483647; g = (sd / 2147483647 - .5) * 9; }      // 벽에만 고운 알갱이
      A[o] = c[i] + g; A[o + 1] = c[i + 1] + g; A[o + 2] = c[i + 2] + g; A[o + 3] = m[i];
      if (!LITE) { B[o] = 127.5 + (h[(yo + ((x + E) & E)) * 4] - h[(yo + ((x + 1) & E)) * 4]) * k; B[o + 1] = 127.5 + (h[(yd + x) * 4] - h[(yu + x) * 4]) * k; }      // 굴곡(휴대폰은 안 씀)
      B[o + 2] = 255; B[o + 3] = l[i];
    }
  }
  const tex = (d, sp) => { const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, W); t.colorSpace = sp; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = LITE ? (sp === THREE.NoColorSpace ? 1 : 2) : 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  return { a: tex(A, THREE.SRGBColorSpace), b: tex(B, THREE.NoColorSpace) };
}
/** 붓: 칸 좌표 0~1(위가 0). 색·유리·높이·방 불빛 네 장에 한꺼번에 그린다 */
function brush(C, M, H, R, rnd) {
  const g = (v) => { const n = Math.round(v * 255); return `rgb(${n},${n},${n})`; };
  const wall = (x, y, w, h, col, z = .5) => { C.fillStyle = col; C.fillRect(x, y, w, h); M.fillStyle = "#000"; M.fillRect(x, y, w, h); H.fillStyle = g(z); H.fillRect(x, y, w, h); R.fillStyle = "#000"; R.fillRect(x, y, w, h); };
  const shade = (x, y, w, h, a, col = "20,18,16") => { C.fillStyle = `rgba(${col},${a})`; C.fillRect(x, y, w, h); };
  const fade = (x, y, w, h, a, b, col = "20,18,16") => { const G = C.createLinearGradient(0, y, 0, y + h); G.addColorStop(0, `rgba(${col},${a})`); G.addColorStop(1, `rgba(${col},${b})`); C.fillStyle = G; C.fillRect(x, y, w, h); };
  /** 방: 천장 쪽이 밝고 아래로 어두워진다. 가구 그림자와 커튼·블라인드가 섞인다 */
  const room = (x, y, w, h, cover) => {
    const G = R.createLinearGradient(0, y, 0, y + h); G.addColorStop(0, g(1)); G.addColorStop(.3, g(.55)); G.addColorStop(1, g(.2)); R.fillStyle = G; R.fillRect(x, y, w, h);
    R.fillStyle = "rgba(0,0,0,.36)"; for (let i = 0; i < 3; i++) { const ww = w * (.1 + .2 * rnd()), hh = h * (.15 + .35 * rnd()); R.fillRect(x + rnd() * (w - ww), y + h - hh, ww, hh); }
    if (cover === "curtain") { const cw = w * (.2 + .25 * rnd()); for (const cx of [x, x + w - cw]) { R.fillStyle = g(.5); R.fillRect(cx, y, cw, h); C.fillStyle = "rgba(196,190,178,.62)"; C.fillRect(cx, y, cw, h); for (let i = 0; i < 5; i++) shade(cx + cw * (i + .5) / 5, y, cw * .08, h, .16); } }
    if (cover === "blind") { const bh = h * (.35 + .6 * rnd()); R.fillStyle = g(.42); R.fillRect(x, y, w, bh); C.fillStyle = "rgba(188,190,188,.66)"; C.fillRect(x, y, w, bh); for (let i = 0; i < 12; i++) shade(x, y + bh * i / 12, w, bh * .025, .22); }
  };
  /** 창 하나: 움푹한 자리 + 틀 + 유리(위쪽에 처마 그늘) + 세로 살 + 아래 물끊기 돌과 흘러내린 때 */
  const win = (x, y, w, h, { frame = "#e6e6e2", t = .014, div = 2, glass = ["#27323a", "#3b4851"], cover = null, sill = true, mid = 0 } = {}) => {
    shade(x - .018, y - .012, w + .036, h + .024, .35);
    wall(x, y, w, h, frame, .36);
    const pw = (w - t * (div + 1)) / div;
    M.fillStyle = "#fff";
    const G = C.createLinearGradient(0, y, 0, y + h); G.addColorStop(0, glass[0]); G.addColorStop(1, glass[1]);
    room(x + t, y + t, w - 2 * t, h - 2 * t, null);
    for (let i = 0; i < div; i++) { const px = x + t + i * (pw + t); C.fillStyle = G; C.fillRect(px, y + t, pw, h - 2 * t); M.fillRect(px, y + t, pw, h - 2 * t); H.fillStyle = g(.22); H.fillRect(px, y + t, pw, h - 2 * t); }
    if (cover) room(x + t, y + t, w - 2 * t, h - 2 * t, cover);
    for (let i = 1; i < div; i++) { const px = x + i * (pw + t); wall(px, y, t, h, frame, .36); }
    if (mid) wall(x, y + h * mid, w, t, frame, .36);
    fade(x, y, w, h * .22, .55, 0);                                          // 벽 두께가 유리에 드리운 그늘
    if (sill) { wall(x - .02, y + h, w + .04, .022, "#d6d4ce", .66); fade(x - .01, y + h + .022, .03, .16, .22, 0); fade(x + w - .02, y + h + .022, .03, .18, .24, 0); shade(x - .02, y + h + .022, w + .04, .008, .3); }
  };
  const line = (y, a = .28, h = .008) => { shade(0, y, 1, h, a); H.fillStyle = g(.3); H.fillRect(0, y, 1, h); };
  const vline = (x, a = .25, w = .007) => { shade(x, 0, w, 1, a); H.fillStyle = g(.3); H.fillRect(x, 0, w, 1); };
  const brick = (rows, cols, base, x0 = 0, y0 = 0, w = 1, h = 1) => { for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) { const v = base + (rnd() - .5) * .16, n = Math.round(255 * Math.min(1, v)); C.fillStyle = `rgb(${n},${n},${n})`; C.fillRect(x0 + (c + (r % 2) * .5) / cols * w, y0 + r / rows * h, w / cols * .94, h / rows * .84); } };
  return { wall, shade, fade, room, win, line, vline, brick, C, M, H, R, g };
}
const COVER = [null, "curtain", "blind", "curtain"];

// ---------- 용도별 한 칸 그리기. r: 0 앞면(또는 양식 1), 1 뒷면(또는 양식 2), 2 창 없는 벽, 3 1층 ----------
const DRAW = {
  apt(r, c, b) {                                                             // 칸 = 가로 4.2m × 한 층
    b.wall(0, 0, 1, 1, "#f1f0ec");
    if (r === 0) {                                                           // 남쪽: 넓은 거실 창 + 낮은 유리 난간, 한 칸은 실외기실 루버
      b.wall(0, .93, 1, .07, "#dcdbd6", .62); b.shade(0, .925, 1, .008, .32); b.fade(0, 0, 1, .07, .22, 0);
      if (c === 3) { b.win(.07, .15, .5, .66, { cover: "curtain", div: 2 }); b.wall(.66, .15, .27, .66, "#b9bcbb", .42); for (let i = 0; i < 14; i++) b.shade(.67, .165 + i * .046, .25, .018, .42); }
      else b.win(.07, .13, .86, .7, { cover: COVER[c], div: c === 1 ? 4 : 3 });
      b.C.fillStyle = "rgba(210,218,220,.28)"; b.C.fillRect(.07, .56, .86, .26); b.wall(.07, .55, .86, .012, "#9ba0a2", .6);      // 난간
    } else if (r === 1) {                                                    // 북쪽: 작은 방 창, 계단실 세로 창
      b.line(.955, .22);
      if (c === 2) { b.win(.36, .12, .28, .74, { div: 1, mid: .5, sill: false }); } else if (c === 1) { b.win(.14, .28, .3, .36, { div: 1 }); b.win(.6, .22, .28, .5, { div: 2, cover: "blind" }); } else b.win(.2, .22, .6, .52, { div: 2, cover: COVER[c] });
    } else if (r === 2) { b.line(.955, .16); if (c === 1) b.vline(.5, .1); b.fade(.2 + c * .15, 0, .05, 1, .05, .02); }
    else { b.wall(0, 0, 1, 1, "#b7b2a8"); for (let i = 0; i < 4; i++) b.line(i * .25, .3); b.vline(.5, .28); if (c === 1) { b.win(.2, .16, .6, .84, { frame: "#4a4f53", div: 2, sill: false }); b.wall(.12, .08, .76, .06, "#6b7074", .75); } else b.win(.2, .26, .6, .46, { div: 2, frame: "#8b9094", cover: COVER[c] }); }
  },
  office(r, c, b) {                                                          // 칸 = 가로 3.0m
    if (r === 0) {                                                           // 양식 1: 유리 커튼월 — 층 사이 어두운 띠 유리, 은색 세로 살
      b.wall(0, 0, 1, 1, "#a9b0b5", .6); b.win(.02, .0, .96, .74, { frame: "#aab1b6", t: .02, div: 2, glass: ["#2c3a45", "#3c4d59"], cover: c === 2 ? "blind" : null, sill: false });
      b.wall(.02, .75, .96, .25, "#46535d", .4); b.M.fillStyle = "#b8b8b8"; b.M.fillRect(.02, .75, .96, .24); b.wall(0, .735, 1, .02, "#b9c0c4", .75); b.wall(-.015, 0, .035, 1, "#c4cacd", .95); b.wall(.985, 0, .035, 1, "#c4cacd", .95);
    } else if (r === 1) {                                                    // 양식 2: 돌판 벽 + 가로로 긴 창
      b.wall(0, 0, 1, 1, "#ebe9e4"); b.line(.02, .3); b.line(.9, .3); b.vline(.0, .22); b.vline(.5, .12); b.win(-.02, .2, 1.04, .52, { frame: "#565d62", div: 2, cover: c % 2 ? "blind" : null, sill: false }); b.wall(0, .72, 1, .025, "#c9c8c4", .75); b.shade(0, .745, 1, .012, .3);
    } else if (r === 2) { b.wall(0, 0, 1, 1, "#e6e4df"); b.line(.02, .3); b.line(.5, .22); b.vline(0, .22); b.vline(.5, .22); }
    else { b.wall(0, 0, 1, 1, "#9aa0a3"); b.win(.03, .06, .94, .94, { frame: "#6e757a", div: 2, mid: .28, sill: false, glass: ["#1f2930", "#35424b"] }); }
  },
  shop(r, c, b) {                                                            // 칸 = 가로 3.6m
    if (r === 0) {                                                           // 양식 1: 석재판 + 넓은 창
      b.wall(0, 0, 1, 1, "#f0ede6"); b.line(.02, .3); b.line(.34, .12); b.line(.67, .12); b.vline(0, .22); b.vline(.5, .1); b.win(.1, .2, .8, .52, { frame: "#53595d", div: c === 1 ? 3 : 2, cover: COVER[c] });
    } else if (r === 1) {                                                    // 양식 2: 벽돌 + 창
      b.wall(0, 0, 1, 1, "#b9b2aa"); b.brick(44, 18, .88); b.wall(0, .94, 1, .06, "#dcd8d0", .7); b.shade(0, .935, 1, .008, .3); b.win(.16, .2, .68, .52, { frame: "#3d4144", div: 2, cover: COVER[(c + 1) % 4] });
    } else if (r === 2) { b.wall(0, 0, 1, 1, "#eceae3"); b.line(.02, .22); b.line(.5, .1); b.vline(0, .16); if (c === 2) b.win(.36, .34, .28, .24, { div: 1, frame: "#6b7074" }); }
    else { b.wall(0, 0, 1, 1, "#d9d6cf"); if (c === 3) b.wall(.1, .16, .8, .84, "#aeb2b3", .42), Array.from({ length: 16 }, (_, i) => b.shade(.1, .17 + i * .052, .8, .012, .28)); else b.win(.08, .2, .84, .8, { frame: "#4c5256", div: 2, mid: .25, sill: false }); }
  },
  house(r, c, b) {                                                           // 칸 = 가로 3.6m
    if (r === 0) { b.wall(0, 0, 1, 1, "#f2efe8"); b.line(.97, .16); b.win(.24, .28, .52, .42, { div: 2, cover: COVER[c] }); }
    else if (r === 1) { b.wall(0, 0, 1, 1, "#bdb5ac"); b.brick(42, 18, .88); b.win(c === 2 ? .36 : .22, .28, c === 2 ? .28 : .56, c === 2 ? .3 : .44, { div: c === 2 ? 1 : 2, cover: COVER[c] }); }
    else if (r === 2) { b.wall(0, 0, 1, 1, "#eeebe4"); b.line(.97, .12); if (c === 1) b.win(.4, .34, .2, .2, { div: 1 }); }
    else { b.wall(0, 0, 1, 1, "#e6e2da"); if (c === 1) { b.wall(.36, .22, .28, .78, "#4c443d", .38); b.wall(.3, .14, .4, .05, "#8f8a82", .8); b.shade(.3, .19, .4, .05, .4); } else b.win(.2, .24, .6, .46, { div: 2, cover: COVER[c] }); }
  },
  school(r, c, b) {                                                          // 칸 = 가로 4.0m
    if (r < 2) { b.wall(0, 0, 1, 1, r ? "#c9b9a6" : "#f0ece2"); if (r) b.brick(44, 20, .9); b.wall(0, .92, 1, .08, "#dedad0", .66); b.shade(0, .915, 1, .008, .3); b.win(.05, .2, .9, .52, { frame: "#dfe2e2", div: 4, mid: .3, cover: c === 2 ? "blind" : null }); }
    else if (r === 2) { b.wall(0, 0, 1, 1, "#ece7dc"); b.line(.95, .2); b.vline(0, .12); }
    else { b.wall(0, 0, 1, 1, "#cfc6b8"); b.brick(44, 20, .9); b.win(.08, .2, .84, c === 1 ? .8 : .52, { frame: "#dfe2e2", div: 4, mid: .3, sill: c !== 1 }); }
  },
  factory(r, c, b) {                                                         // 칸 = 가로 6m, 골 진 철판
    b.wall(0, 0, 1, 1, "#eef0f0");
    for (let i = 0; i < 24; i++) { b.shade(i / 24, 0, .009, 1, .17); b.H.fillStyle = b.g(i % 2 ? .62 : .42); b.H.fillRect(i / 24, 0, 1 / 24, 1); }
    b.line(.0, .22, .01);
    if (r === 0 && c !== 1) b.win(.12, .3, .76, .22, { frame: "#8a9195", div: 4, sill: false }); if (r === 1 && c === 2) b.win(.3, .3, .4, .22, { frame: "#8a9195", div: 2, sill: false });
    if (r === 3) { if (c === 0) { b.wall(.16, .12, .68, .88, "#a4acb1", .4); for (let i = 0; i < 18; i++) b.shade(.16, .13 + i * .048, .68, .012, .3); b.shade(.15, .1, .7, .02, .5); } else if (c === 2) { b.wall(.42, .4, .16, .6, "#6d777e", .4); b.win(.68, .42, .22, .22, { div: 1, frame: "#8a9195", sill: false }); } }
    b.fade(0, .8, 1, .2, 0, .08);
  },
  front(r, c, b) {                                                           // 1층 가게 앞면. 칸 = 가로 3.6m × 높이 4.2m. 위 띠 = 간판 자리(글자는 signs.js 가 업장 자료로만 단다)
    b.wall(0, 0, 1, 1, "#8f8d89"); b.wall(0, 0, 1, .27, "#a9a7a2", .62); b.line(.265, .5, .012); b.line(.01, .25); b.vline(0, .25, .01);
    if (r === 2) { b.wall(0, .27, 1, .73, "#d8d5cd", .5); b.vline(.5, .16); b.line(.63, .16); return; }                                                 // 가게가 없는 옆벽
    b.fade(0, .275, 1, .1, .5, 0);
    if (r === 1 && c === 3) { b.wall(.05, .3, .9, .7, "#a9adae", .4); for (let i = 0; i < 20; i++) b.shade(.05, .31 + i * .035, .9, .009, .3); return; }                    // 내린 셔터
    if (r === 3) {                                                           // 양식 3: 나무 틀 + 벽돌 턱
      b.wall(0, .27, 1, .73, "#a98a76", .5); b.brick(26, 14, .62, 0, .8, 1, .2); b.win(.06, .32, .88, .46, { frame: "#5b4130", t: .026, div: c % 2 ? 4 : 2, glass: ["#1d252b", "#36424a"], mid: c === 2 ? .24 : 0 });
      if (c === 1) { b.wall(.36, .32, .28, .68, "#5b4130", .42); b.win(.4, .37, .2, .4, { frame: "#5b4130", div: 1, glass: ["#1d252b", "#36424a"], sill: false }); b.wall(.58, .8, .02, .06, "#c9b27a", .7); }
      b.R.fillStyle = "rgba(255,255,255,.3)"; b.R.fillRect(.1, .34, .8, .05); return;
    }
    const fr = r === 1 ? "#d8dadb" : "#33383c";
    b.win(.045, .3, .91, .64, { frame: fr, t: .016, div: c % 2 ? 3 : 2, glass: ["#1d252b", "#36424a"], sill: false, mid: .2 });
    if (c === 1) { b.wall(.36, .43, .012, .57, fr, .4); b.wall(.64, .43, .012, .57, fr, .4); b.shade(.375, .6, .012, .16, 0); }                      // 문
    b.R.fillStyle = "rgba(255,255,255,.35)"; b.R.fillRect(.08, .32, .84, .05);                                        // 천장 등
    if (c === 2) { b.C.fillStyle = "rgba(214,212,206,.5)"; b.C.fillRect(.07, .66, .86, .27); b.R.fillStyle = "rgba(0,0,0,.45)"; b.R.fillRect(.07, .66, .86, .27); }               // 유리 아래 시트지
    b.wall(0, .94, 1, .06, "#85868a", .6);
  },
};
/** 칸 너비(m), 밤에 시각별로 켜진 창 비율(0·6·9·18·21·23시), 유리에 비치는 세기, 불빛 색온도(0 = 노랑, 1 = 흰빛).
 *  켜짐 비율·색은 근거 자료 없음(화면을 보고 정함) */
const SPEC = {
  apt: { bw: 4.2, lit: [.14, .1, .08, .36, .46, .3], gl: .1, cool: .28 }, office: { bw: 3.0, lit: [.04, .04, .3, .5, .16, .06], gl: .24, cool: .8 }, shop: { bw: 3.6, lit: [.08, .05, .3, .55, .42, .2], gl: .14, cool: .6 },
  house: { bw: 3.6, lit: [.08, .1, .08, .4, .45, .25], gl: .1, cool: .28 }, school: { bw: 4.0, lit: [.02, .03, .3, .12, .05, .02], gl: .12, cool: .9 }, factory: { bw: 6.0, lit: [.1, .08, .3, .2, .12, .1], gl: .1, cool: .8 },
  front: { bw: 3.6, lit: [.22, .12, .5, .92, .8, .5], gl: .14, cool: .55 },
};
/** 아파트 단지별 옆벽·맨 위층 색. 0 은 띠 없음(경비실·상가·이름을 모르는 동). 실제 외벽 색 자료가 없어 단지를 구분하려고 고른 색이다(사용자에게 알리고 진행, 2026-12-31 "네가 제시한 거 다 처리해") */
const ACC = [0xffffff, 0x95a6b0, 0xb89f88, 0x9aa88e, 0xab8f88, 0x9197ab, 0xbaab8a, 0xa398ab, 0x8fa9a6, 0xa39382, 0x9aa2a8, 0xb89c95];      // 색 처리(look.js)가 채도를 올려서 옅게 잡는다
/** 단지 이름 → 색 번호. 앞 글자부터 맞춰 보고, 서로 붙어 있는 단지가 같은 색이 되지 않게 정했다 */
const COMPLEX = [["천년나무1", 3], ["천년나무4", 1], ["천년나무7", 6], ["리슈빌", 5], ["쌍용예가", 4], ["이노밸리", 8], ["예다음1", 2], ["예다음2", 7], ["예다음3", 1], ["우미린", 8], ["내안애", 4], ["센텀", 9], ["모아엘가", 11], ["동일하이빌", 6], ["휴먼시아", 2], ["국민임대", 2], ["우방", 5]];
export function accentOf(b) {
  if (b.h < 15 || !b.name) return 0; const nm = b.name.replace(/\s/g, ""), hit = COMPLEX.find(([k]) => nm.includes(k)); if (hit) return hit[1];
  let h = 7; for (const ch of nm.replace(/\d*동$/, "")) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 1 + h % (ACC.length - 1);
}
const uAcc = { value: ACC.map((c) => new THREE.Color(c)) }, uAccK = { value: 1 };
/** 업종 필터·층수 색처럼 건물 색에 뜻이 있을 때는 단지 색을 끈다 */
export const setAccent = (on) => { uAccK.value = +on; };
export const bayW = (k) => SPEC[k].bw;
const LT = [0, 6, 9, 18, 21, 23, 24];
const litAt = (a, h) => { let i = 0; while (i < 5 && LT[i + 1] <= h) i++; const t = (h - LT[i]) / (LT[i + 1] - LT[i]); return a[i] * (1 - t) + a[(i + 1) % 6] * t; };

const mats = {};
/** 시각이 바뀔 때 켜진 창 비율을 다시 맞춘다 (sky.js 가 부른다) */
export function setFacadeHour(h) { for (const k in mats) mats[k].userData.occ.value = litAt(SPEC[k].lit, h); }

const VERT = (sh) => { sh.vertexShader = "attribute vec4 aF; varying vec4 vFc; varying vec3 vWp;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vFc = aF;"); };
/** GLB 로 내보낼 때 쓰는 평범한 벽 재질 넷(줄 0~3). 왜: 화면용 그림은 셰이더가 칸을 골라 읽는 4×4칸이라 다른 3D 도구에서는 뒤섞여 보인다. 줄마다 한 칸만 잘라 이어 붙는 그림으로 준다 */
export function exportWalls(k) {
  const src = mats[k].map.image.data;
  return [0, 1, 2, 3].map((r) => {
    const d = new Uint8Array(S * S * 4), y0 = (N - 1 - r) * S;
    for (let y = 0; y < S; y++) d.set(src.subarray((y0 + y) * W * 4, ((y0 + y) * W + S) * 4), y * S * 4);
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    const t = new THREE.DataTexture(d, S, S); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    return new THREE.MeshLambertMaterial({ name: `wall-${k}-${r}`, vertexColors: true, map: t });
  });
}
/** 용도 k 의 벽 재질. 정점 값: uv = (창 칸, 층) 좌표, aF = (줄 0~3, 건물 난수, 땅에서 시작하면 1, 불 켜짐 배율) ÷ 255. 아파트는 첫 값에 단지 색 번호 × 4 를 더하고 넷째 값은 층 줄 수다 */
export function wallMaterial(k) {
  if (mats[k]) return mats[k];
  const { a, b } = atlas(k.length * 31 + k.charCodeAt(0), DRAW[k]), P = SPEC[k];
  const m = mats[k] = new THREE.MeshLambertMaterial({ vertexColors: true, map: a });
  m.userData.occ = { value: .3 }; m.userData.kind = k;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uB: { value: b }, uOcc: m.userData.occ, uCool: { value: P.cool }, uGl: { value: P.gl }, uAcc, uAccK }); VERT(sh);
    let f = "varying vec4 vFc; varying vec3 vWp; uniform sampler2D uB; uniform float uOcc, uCool, uGl;\n" + (k === "apt" ? `uniform vec3 uAcc[ ${ACC.length} ]; uniform float uAccK;\n` : "") + GLSL + sh.fragmentShader;
    f = f.replace("#include <map_fragment>", `
  vec2 cel = floor( vMapUv ), fr = vMapUv - cel, gx = dFdx( vMapUv ) * .25, gy = dFdy( vMapUv ) * .25;
  float sd = floor( vFc.y * 255. + .5 ), row = floor( vFc.x * 255. + .5 ), away = smoothstep( .3, .95, max( length( gx ), length( gy ) ) * 4. );   // away: 창 한 칸이 몇 픽셀 안 될 만큼 멀면 1
  ${k === "apt" ? "float pal = floor( row / 4. ), nF = floor( vFc.w * 255. + .5 ); row -= pal * 4.;" : ""}
  float h1 = h12( cel + sd * vec2( 3.1, 7.7 ) ), h2 = h12( cel * 1.7 + sd * vec2( 5.3, 1.9 ) + 11. ), bh = h12( vec2( sd, sd * 1.3 ) );
  ${k === "front" ? "if ( cel.y != 0. ) row = 2.;" : "if ( cel.y < 0. ) row = 2.; else if ( cel.y < 1. && vFc.z > .5 && row < 1.5 ) row = 3.;"}
  vec2 at = ( vec2( floor( h1 * 4. ), 3. - row ) + clamp( fr, .006, .994 ) ) * .25;
  vec4 T = textureGrad( map, at, gx, gy );
  vec4 T2 = ${LITE ? "vec4( 0. )" : "textureGrad( uB, at, gx, gy )"};
  float glass = T.a, nz = texture2D( uNoise, vec2( vWp.x + vWp.z, vWp.y * .35 ) * .021 ).r, nz2 = ${LITE ? "nz" : "texture2D( uNoise, vec2( ( vWp.x - vWp.z ) * .11, vWp.y * .012 ) ).b"};
  diffuseColor.rgb = T.rgb * mix( vColor * ( .82 + .24 * nz ) * ( .9 + .16 * nz2 ), mix( vec3( 1. ), vColor, .3 ), glass );
  ${k !== "apt" ? "" : `if ( pal > .5 && uAccK > .5 ) {                                   // 단지 색: 옆벽의 넓은 띠, 맨 위 두 층, 앞뒤 벽의 다섯 칸마다 한 줄. 아래 두 층은 돌판
    vec3 ac = uAcc[ int( pal + .5 ) ]; float py = vMapUv.y, side = step( 1.5, row ) * step( row, 2.5 ), crown = step( nF - 2., py ), base = 1. - step( 2., py );
    float band = side > .5 ? step( 2., py ) : max( crown, .5 * step( abs( mod( cel.x, 5. ) - 2. ), .1 ) * step( 2., py ) );
    float cut = side > .5 ? step( .06, abs( py - ( nF - 2. ) ) ) : 1.;
    diffuseColor.rgb = mix( diffuseColor.rgb, T.rgb * ac * ( .86 + .2 * nz ) * ( .92 + .14 * nz2 ), band * cut * ( 1. - glass ) );
    diffuseColor.rgb *= mix( vec3( 1. ), vec3( .74, .70, .66 ) * ( 1. - .22 * step( .94, fract( py * 3. ) ) * ( 1. - away ) ), base * ( 1. - glass ) );
  }`}
  float low = vFc.z > .5 ? max( vMapUv.y, 0. ) : 9.;                       // 땅에서부터 몇 층 높이인가: 벽 아래쪽 그늘과 튄 흙때
  diffuseColor.rgb *= mix( .58, 1., smoothstep( 0., .55, low + nz * .12 ) ) * mix( .86, 1., smoothstep( .3, 2.6, low ) );`)
      .replace("#include <color_fragment>", "")
      .replace("#include <normal_fragment_maps>", LITE ? "" : `
  vec3 upV = normalize( ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz ), tnV = normalize( cross( upV, normal ) ); vec2 bn = ( T2.rg * 2. - 1. ) * ( 1. - away );
  normal = normalize( normal + tnV * bn.x + upV * bn.y );`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  ${k === "front" ? "" : "if ( uNight > .01 )"} { float occ = uOcc * ${k === "apt" ? "" : "vFc.w * "}${k === "front" ? "( .75 + .5 * bh )" : "( .45 + 1.1 * bh )"}, on = step( h12( cel * 2.3 + sd * vec2( 1.1, 4.7 ) + 3. ), occ ), pick = h12( cel * 3.7 + sd ), br = .35 + 1.0 * h2 * h2;
    vec3 lc = pick < uCool ? mix( vec3( .82, .93, 1. ), vec3( 1., .97, .88 ), h1 ) : mix( vec3( 1., .62, .28 ), vec3( 1., .80, .52 ), h1 );
    ${LITE ? "if ( on > 0. && away < 1. ) T2 = textureGrad( uB, at, gx, gy );      // 휴대폰은 불 켜진 창만 방 그림을 읽는다" : ""}
    vec3 lit = lc * on * br * T2.a * ( .25 + .75 * glass );
    // 멀어서 창 하나가 점보다 작으면 여러 창을 묶어 켜고 끈다(묶음 크기 = 화면 점 크기). 그냥 평균 내면 벽 전체가 뿌연 회색으로 빛난다
    if ( away > 0. ) { float lv = max( log2( max( length( gx ), length( gy ) ) * 7. ), 0. ), l0 = floor( lv ); vec2 c0 = floor( vMapUv * exp2( -l0 ) ), c1 = floor( vMapUv * exp2( -l0 - 1. ) );
      float a0 = h12( c0 * 2.3 + sd * vec2( 1.1, 4.7 ) + l0 * 5. )${LITE ? "" : ", a1 = h12( c1 * 2.3 + sd * vec2( 1.1, 4.7 ) + l0 * 5. + 5. )"};
      vec3 far = mix( vec3( 1., .70, .40 ), vec3( 1., .95, .86 ), step( .55, fract( a0 * 91. ) ) ) * ${LITE ? "step( a0, occ )" : "mix( step( a0, occ ), step( a1, occ ), fract( lv ) )"};
      lit = mix( lit, far * .24 * step( .5, abs( row - 2. ) ), away ); }
    totalEmissiveRadiance += ${k === "front" ? "( .16 + .84 * uNight )" : "uNight"} * lit * ${k === "front" ? "1.5" : ".95"};
    totalEmissiveRadiance += diffuseColor.rgb * streetLight( vWp + normalize( ( vec4( vNormal, 0. ) * viewMatrix ).xyz ) * 5. ) * exp( -max( vFc.z > .5 ? vMapUv.y * 3.2 : vMapUv.y * 3.2 + 4.2, 0. ) / 7. ) * .8; }`)
      .replace("#include <opaque_fragment>", `
  if ( glass > .02 ) { vec3 V = normalize( vWp - cameraPosition ), nw = normalize( ( vec4( vNormal, 0. ) * viewMatrix ).xyz );
    ${LITE ? "" : "nw = normalize( mix( normalize( ( vec4( normal, 0. ) * viewMatrix ).xyz ), nw, .85 ) + vec3( h1 - .5, ( h2 - .5 ) * .7, h2 - .5 ) * .035 * ( 1. - away ) );"}   // 유리마다 아주 조금씩 다른 각도
    float fq = 1. - clamp( dot( -V, nw ), 0., 1. ), fz = uGl + ( 1. - uGl ) * ${LITE ? "fq * fq * fq * fq" : "pow( fq, 5. )"}; vec3 R = reflect( V, nw );
    outgoingLight = mix( outgoingLight, reflCol( R, nz ), glass * fz ); }
  #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (k === "front" || k === "apt" ? "wall-" + k : "wall");
  return m;
}

/** 옥상·지붕·난간·설비 재질: 평지붕은 방수 칠과 물 고인 얼룩·이음매, 경사 지붕은 기와 줄, 설비 상자는 통풍 살 */
export function roofMaterial(detail = false) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = "varying vec3 vWp; varying vec3 vWn; varying vec2 vEq;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vWn = normal; vEq = uv - 1000.;");
    sh.fragmentShader = "varying vec3 vWp; varying vec3 vWn; varying vec2 vEq;\n" + GLSL + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
  { vec2 p = vWp.xz; float d = length( vWp - cameraPosition ), nearK = 1. - smoothstep( 150., 500., d );
    ${LITE ? "vec4 nn = texture2D( uNoise, p * .035 ); float a = nn.r, b = nn.b, g = .5;" : "float a = texture2D( uNoise, p * .013 ).r, b = texture2D( uNoise, p * .06 ).b, g = texture2D( uNoise, p * .7 ).g;"}
    if ( vEq.x > -1. ) {                                                      // 옥상 설비 상자: 위는 환풍기, 옆은 통풍 살과 테두리
      vec2 e = min( vEq, 1. - vEq ); float w = fwidth( vEq.y ) * 14., rim = step( .05, min( e.x, e.y ) );
      if ( vWn.y > .5 ) { vec2 q = vEq - .5; float r = length( q ); diffuseColor.rgb *= .8 * mix( 1., .16 + .16 * step( .0, sin( atan( q.y, q.x ) * 5. + r * 9. ) ), smoothstep( .39, .37, r ) ) * ( 1. + .5 * smoothstep( .02, .0, abs( r - .39 ) ) ); }
      else diffuseColor.rgb *= mix( .85, mix( .62, .42 + .4 * step( .5, fract( vEq.y * 14. ) ), 1. - smoothstep( .4, 1., w ) ), rim ) * ( .7 + .4 * b );
    } else if ( vWn.y > .98 ) {
      diffuseColor.rgb *= .66 + .42 * a + .2 * ( b - .5 ) + .16 * ( g - .5 ) * nearK;
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( .62, .60, .56 ), smoothstep( .56, .7, b ) * .7 );        // 물 고였던 자국
      vec2 s = abs( fract( p / 4. ) - .5 ); diffuseColor.rgb *= 1. - .16 * nearK * smoothstep( .488, .496, max( s.x, s.y ) );
    } else if ( vWn.y > .25 ) {
      float q = vWp.y * 3.2, w = fwidth( q ); diffuseColor.rgb *= ( .8 + .3 * a ) * ( 1. - .38 * smoothstep( .3 + w, 0., abs( fract( q ) - .5 ) - .2 ) * ( 1. - smoothstep( .3, .9, w ) ) * .7 );
    } else { diffuseColor.rgb *= .8 + .3 * b; ${detail ? "float q = vWp.y * 9., w = fwidth( q ); diffuseColor.rgb *= 1. - .45 * step( .55, fract( q ) ) * ( 1. - smoothstep( .3, .8, w ) );" : ""} }
  }`);
  };
  m.customProgramCacheKey = () => "roof" + detail;
  return m;
}

// ---------- 벽 펴기 ----------
/** 외곽선 한 바퀴를 이어지는 벽면 단위로 나눈다. 꺾인 각이 작은 변들은 한 벽으로 묶어 창 간격이 끊기지 않게 한다. 반환: [{ pts, L, nx, nn }] (밖을 보고 왼쪽 → 오른쪽) */
export function runsOf(ring, hole = false) {
  let p = ring.filter((q, i) => { const o = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > .02; });
  const area = p.reduce((s, [x, y], i) => { const o = p[(i + 1) % p.length]; return s + x * o[1] - o[0] * y; }, 0);
  if ((area > 0) === hole) p = [...p].reverse();                               // 바깥 = 반시계, 안뜰 = 시계 → 면이 늘 바깥(빈 쪽)을 본다
  const n = p.length; if (n < 3) return [];
  const dir = (i) => { const a = p[i % n], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const turn = (i) => { const a = dir((i + n - 1) % n), b = dir(i); return a[0] * b[0] + a[1] * b[1]; };
  let s = 0; for (let i = 0; i < n; i++) if (turn(i) < .966) { s = i; break; }                                     // 15° 넘게 꺾인 곳에서 시작
  const out = []; let cur = null;
  for (let k = 0; k < n; k++) {
    const i = (s + k) % n;
    if (!cur || turn(i) < .966) { cur = { pts: [p[i]], L: 0 }; out.push(cur); }
    const a = p[i], b = p[(i + 1) % n]; cur.pts.push(b); cur.L += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  for (const r of out) { const a = r.pts[0], b = r.pts[r.pts.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; r.nx = (b[1] - a[1]) / l; r.nn = -(b[0] - a[0]) / l; }
  return out;
}
/** 벽면들을 세워 레이어 L 에 넣는다. y0~y1 높이, vOf(y) = 층 좌표, rowOf(벽면) = 줄, k = 용도(칸 너비) */
export function addWalls(L, runs, y0, y1, vOf, rowOf, k, seed, ground, lit = 255, pal = 0) {
  const v0 = vOf(y0), v1 = vOf(y1);
  for (const r of runs) {
    let row = rowOf(r); const bw = SPEC[k].bw;
    if (r.L < bw * .55) row = 2;
    const nb = Math.max(1, Math.round(r.L / bw)), sc = row === 2 && r.L < bw ? 1 / bw : nb / r.L; let u = 0;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, an] = r.pts[i], [bx, bn] = r.pts[i + 1], l = Math.hypot(bx - ax, bn - an) || 1, nx = (bn - an) / l, nz = (bx - ax) / l, u1 = u + l * sc;
      L.P.push([ax, y0, -an, bx, y0, -bn, bx, y1, -bn, ax, y0, -an, bx, y1, -bn, ax, y1, -an]);
      L.N.push([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz]);
      L.U.push([u, v0, u1, v0, u1, v1, u, v0, u1, v1, u, v1]);
      for (let q = 0; q < 6; q++) L.F.push(row + pal * 4, seed, ground ? 255 : 0, lit);
      L.n += 6; u = u1;
    }
  }
}
