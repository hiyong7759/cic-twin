// 통합 검색: 업장·건물·시설을 이름으로 찾아 그곳으로 간다. 왜: 건물이 수천 동이라 지도를 눈으로 훑어 찾을 수 없으므로, 이름과 위치만 담은 가벼운 목록(search.json)으로
// 조각을 다 불러오지 않아도 바로 검색하고, 고르면 먼 건물의 조각만 불러와 그 건물 정보창까지 연다.
// 바뀌는 정보: data/tiles/search.json(검색 목록). 쓰는 곳: main.js(만듦), pins.js(건물로 이동), filters.js(업종별 개수).
import * as THREE from "three";
import { GROUP_COLOR, esc } from "./floorguide.js";
import { FXK } from "./fxkinds.js";

/** 검색 상자와 이동 함수를 만든다. 건물·시설 선택은 ctx.select·ctx.showPin 으로 한다(늦게 생기므로 부를 때 읽음) */
export function createSearch(ctx) {
  const { camera, controls, index, search, Y, tiles, guide, B } = ctx;
  const $ = (id) => document.getElementById(id);
  const norm = (s) => (s || "").replace(/\s/g, "").toLowerCase();
  // search.items = 업장·건물·시설 이름과 위치만 (조각을 다 불러오지 않아도 검색됨)
  const TAG = { biz: "업장", bld: "건물", place: "시설", fx: "시설" };
  // 이미 보고 있는 건물이면 카메라를 두고, 화면 밖이면 보던 거리 그대로 옮긴다. 너무 멀리서 보던 경우만 540m 로 당긴다(근거 없음: 설계 판단, 사용자 승인 2026-11-18)
  const FAR_M = 700, NEAR_M = 540;
  const SIDE_PX = 370;                                   // 왼쪽 열(340)+여백 아래에 가려진 곳은 안 보이는 것으로 친다
  function viewLoc([x, n, base]) {
    const t = new THREE.Vector3(x, Y(base), -n), v = t.clone().project(camera);
    const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
    if (v.z < 1 && sx > (innerWidth > 600 ? SIDE_PX : 0) && sx < innerWidth - 20 && sy > 70 && sy < innerHeight - 20) return;
    const off = camera.position.clone().sub(controls.target);
    if (off.length() > FAR_M) off.setLength(NEAR_M);
    controls.target.copy(t); camera.position.copy(t).add(off); controls.update();
  }
  // 검색해서 고른 건물로 이동: 건물 모양보다 '어느 쪽인가'를 먼저 알아보게 약 540m 떨어져서 본다. 비교 캡처로 사용자가 고름(2026-11-18: 210m·540m·960m 중 540m)
  const SEARCH_VIEW = [-225, 275, 400];
  const flyToLoc = ([x, n, base]) => { const y = Y(base); controls.target.set(x, y, -n); camera.position.set(x + SEARCH_VIEW[0], y + SEARCH_VIEW[1], -n + SEARCH_VIEW[2]); controls.update(); };
  // 건물 id 로 이동 → 그 조각을 불러온 뒤 B 번호를 돌려줌
  async function goToBuilding(id, keepView = false) {
    const loc = search.loc[id];
    if (!loc) return null;
    (keepView ? viewLoc : flyToLoc)(loc);
    return tiles.whenBuilding(id, loc[0], loc[1]);
  }
  // 이동 순번: 먼 건물 조각을 기다리는 사이 다른 건물을 고르면, 늦게 도착한 앞선 이동이 정보창을 덮어쓰지 않게 한다

  async function pick(e) {
    $("res").innerHTML = ""; $("q").blur();
    const my = ++ctx.nav.seq;
    if (e.p != null) {                                       // 건물에 안 붙은 시설 핀: 위치로 이동하고 상세를 연다
      const z = index.pins[e.p], y = Y(z.h); controls.target.set(z.x, y, -z.n); camera.position.set(z.x + SEARCH_VIEW[0], y + SEARCH_VIEW[1], -z.n + SEARCH_VIEW[2]); controls.update(); ctx.showPin(z); return;
    }
    if (e.id == null) {                                      // 건물과 연결 안 된 시설은 위치로만 이동
      const l = index.labels[e.l], y = Y(l.h); controls.target.set(l.x, y, -l.n); camera.position.set(l.x + SEARCH_VIEW[0], y + SEARCH_VIEW[1], -l.n + SEARCH_VIEW[2]); controls.update(); return;
    }
    const i = await goToBuilding(e.id);
    if (i == null || my !== ctx.nav.seq) return;
    ctx.select(i);
    if (e.t === "biz") {                                     // 현장 입력(onsite.js)이 목록을 고쳤으면 원래 순번(_k)으로 찾는다. 폐업으로 빠졌으면 건물만 연다
      const list = B[i].b.biz || [], z = e.add ? list.find((x) => x.os && !x.os.n && x.os.nn === e.add) : list.some((x) => x._k != null) ? list.find((x) => x._k === e.k) : list[e.k];
      if (z) guide.focus(B[i].b, i, $("fg"), z);
    }
  }
  let hits = [];
  $("q").oninput = (e) => {
    const qs = norm(e.target.value);
    $("res").innerHTML = ""; hits = [];
    if (qs.length < 1 || (qs.length < 2 && !/[가-힣]/.test(qs))) return;
    const rank = (x) => (x.key.startsWith(qs) ? 0 : 1) * 10 + { biz: 0, place: 1, fx: 1, bld: 2 }[x.t];
    hits = search.items.filter((x) => x.key.includes(qs)).sort((a, b) => rank(a) - rank(b)).slice(0, 10);
    for (const x of hits) {
      const d = document.createElement("div");
      const col = x.t === "biz" ? GROUP_COLOR[x.g] : x.t === "fx" ? FXK[x.k][1] : x.t === "place" ? "#1f6feb" : "#6e7681";
      d.innerHTML = `<span class="tag" style="background:${col}">${TAG[x.t]}</span>${esc(x.name)}<small>${esc(x.sub)}</small>`;
      d.onclick = () => pick(x);
      $("res").appendChild(d);
    }
    if (!hits.length) $("res").innerHTML = '<div class="none">검색 결과 없음</div>';
  };
  // Enter 는 결과를 고르지 않고 지금 나온 검색 결과를 그대로 둔다(결과를 눌러서 선택). 한글 조합 중 Enter 에서 포커스를 빼면 마지막 글자가 중복되던 것도 함께 없어진다.
  $("q").onkeydown = (e) => {
    if (e.key === "Escape") { e.target.value = ""; $("res").innerHTML = ""; }
  };
  return { goToBuilding, pick };
}
