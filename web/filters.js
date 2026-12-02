// 칩 영역: 업종·시설 종류 필터. 왜: 칩이 늘어도 어디에 무엇이 있는지 찾을 수 있게 같은 성격끼리 줄(업종 / 시설 / 실시간 / 거래)로 나누고,
// 실시간으로 바뀌는 것은 '실시간' 줄에 초록 점으로 모은다(사용자 요청 2026-11-18). 칩을 누르면 그 종류의 건물만 색이 살아나고 나머지는 흐려진다.
// 쓰는 곳: main.js(만듦), pins.js(버스 위치 칩을 '실시간' 줄에 붙임).
import { GROUP_COLOR } from "./floorguide.js";
import { FXK } from "./fxkinds.js";
import { iconSVG } from "./icons.js";

/** 칩 줄을 만들고 칩 이벤트를 단다. 돌려주는 catRow(줄 이름)는 그 줄의 칩 자리를 준다 */
export function createFilters(ctx) {
  const { index, search, repaintAll, paint } = ctx;
  const INDEX = search.items;
  const $ = (id) => document.getElementById(id);
  const catRows = {};
  function catRow(label) {
    if (!catRows[label]) {
      const row = document.createElement("div"); row.className = "catrow";
      row.innerHTML = `<span class="catlbl${label === "실시간" ? " live" : ""}">${label}</span><span class="catchips"></span>`;
      $("cats").appendChild(row); catRows[label] = row.querySelector(".catchips");
    }
    return catRows[label];
  }
  ["업종", "시설", "실시간", "거래", "공사"].forEach(catRow);                  // 줄 순서를 먼저 정해 둔다
  const FX_ROW = { ev: "실시간", aed: "시설", school: "시설", library: "시설", park: "시설", camera: "시설", shelter: "시설", sports: "시설", rt: "거래", site: "공사" };
  // ---------- 업종 필터 ----------
  for (const g of Object.keys(GROUP_COLOR).filter((g) => g !== "기타")) {
    const c = document.createElement("span");
    c.className = "cat"; c.innerHTML = `${iconSVG(g)}<span>${g}</span>`; c.style.setProperty("--c", GROUP_COLOR[g]);
    c.onclick = () => {
      paint.filterGroup = paint.filterGroup === g ? null : g;
      paint.filterFx = null;
      document.querySelectorAll(".cat").forEach((el) => el.classList.toggle("on", el.textContent === paint.filterGroup));
      repaintAll();
      if (paint.filterGroup) {
        const zs = INDEX.filter((x) => x.t === "biz" && x.g === g), nz = zs.length, nb = new Set(zs.map((x) => x.id)).size;   // 검색 목록으로 세므로 안 불러온 조각도 포함
        $("catInfo").textContent = `${g} ${nz}곳 · 건물 ${nb}동 (다시 누르면 해제)`;
      } else $("catInfo").textContent = "";
    };
    catRow("업종").appendChild(c);
  }

  // 시설 종류 칩 (업종 칩과 같은 줄, 한 번에 하나만): 그 종류의 건물은 종류 색으로, 핀은 그 종류만 보이게
  for (const k of Object.keys(FXK)) {
    const c = document.createElement("span");
    c.className = "cat fxcat" + (FX_ROW[k] === "실시간" ? " live" : ""); c.innerHTML = `${iconSVG(k)}<span>${FXK[k][0]}</span>`; c.style.setProperty("--c", FXK[k][1]);
    if (FX_ROW[k] === "실시간") c.title = "충전기 사용 가능 대수가 실시간으로 바뀝니다";
    c.onclick = () => {
      paint.filterFx = paint.filterFx === k ? null : k; paint.filterGroup = null;
      document.querySelectorAll(".cat").forEach((el) => el.classList.toggle("on", paint.filterFx != null && el.classList.contains("fxcat") && el.textContent === FXK[paint.filterFx][0]));
      repaintAll();
      const n = index.sites?.fx?.[k] || [0, 0], rt = index.sites?.rt?.n;
      $("catInfo").textContent = !paint.filterFx ? "" : k === "rt" ? `실거래 건물 ${rt?.b ?? 0}동 · 매매 ${rt?.m ?? 0}건 · 전세 ${rt?.j ?? 0}건 · 월세 ${rt?.w ?? 0}건 · 지번 가려진 ${index.sites?.rt?.masked ?? 0}건은 위치를 몰라 제외 (다시 누르면 해제)`
        : k === "site" ? `공사 중 ${index.sites?.c ?? 0}곳 · 신축 예정 ${index.sites?.p ?? 0}곳 (건축인허가, 허가 ${index.sites?.from ?? ""}년 이후·사용승인 전, 다시 누르면 해제)`
        : `${FXK[k][0]} ${n[0] + n[1]}곳 · 건물에 ${n[0]} · 지도 핀 ${n[1]} (다시 누르면 해제)`;
    };
    catRow(FX_ROW[k]).appendChild(c);
  }
  return { catRow };
}
