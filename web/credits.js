// 자료 출처와 안내 — 지도 귀퉁이 한 줄 + 눌렀을 때 여는 상자.
// 존재 이유: 외부 공개에 필요한 출처 표시(CC BY 자료는 기관·자료명, OpenStreetMap 은 지도가 보이는 곳에 늘 표기, 공공누리는 출처 표시)를 지도에 늘 보이게 하고,
// 공공데이터를 모은 참고용 지도라 실제와 다를 수 있음을 알린다. 시안 docs/source-notice-sian.html — 사용자 승인 2026-12-03 "권장대로 해"(목록은 같은 날 "출처 목록 바꾸고").
// 바뀌는 정보: 자료 기준일은 web/data/refresh.json(scripts/refresh.py)의 data_date. 없으면 '-'. 출처 목록은 docs/data-sources.md 의 "지금 호출 중"과 맞춘다.
// 틀린 정보는 업장 상세·건물 정보창의 제보 단추(report.js)로 받는다.
import { esc } from "./floorguide.js";

const LIST = [
  ["지도·건물", [
    ["국토교통부 V-World 공간정보 다운로드", "GIS건물통합정보·연속지적도 · CC BY"],
    ["국토지리정보원", "국가기본도(건물·차도중심선·읍면동 경계)·연속수치지형도(육교) · CC BY"],
    ["국토교통부 토지이음", "도시계획시설(공원·녹지·광장)"],
    ["© OpenStreetMap 기여자", '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">ODbL</a> · 건물 보조·시설 이름·공원', true],
    ["ESA WorldCover", "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) · CC BY 4.0 · 나무 위치"],
    ["국토교통부 건축HUB", "건축물대장·건축인허가"],
    ["지형 높이", "Terrain Tiles on AWS — SRTM·GMTED2010 courtesy of the U.S. Geological Survey, ETOPO1 U.S. NOAA"],
  ]],
  ["가게·시설", [
    ["소상공인시장진흥공단 상가(상권)정보"],
    ["행정안전부 업종별 인허가 · 민방위 대피시설"],
    ["음성군 일반음식점·미용실 현황"],
    ["국립중앙의료원 약국·병의원 영업시간 · AED"],
    ["한국소비자원·한국고용정보원 공공기관 개방시설"],
    ["충청북도 어린이집정보 · 우정사업본부 전국 우체국 현황 · 예금보험공사 지급대행지점 현황", "어린이집·우체국·은행 지점"],
    ["국민체육진흥공단 체육시설 · 각 기관 표준데이터(학교·도서관·공원·단속카메라·보안등)"],
  ]],
  ["실시간·거래", [
    ["기상청 초단기실황", "공공누리 제1유형"],
    ["한국환경공단 에어코리아", "공공누리 제3유형 · 측정값을 바꾸지 않고 표시"],
    ["한국환경공단 전기자동차 충전소 정보", "공공누리 제1유형"],
    ["국토교통부 TAGO 버스 · 국토교통부 실거래가"],
  ]],
];

export function initCredits() {
  const btn = document.createElement("button");
  btn.id = "credit"; btn.type = "button";
  btn.innerHTML = `<span class="cr-long">국토지리정보원·국토교통부(V-World 다운로드) · 공공데이터포털 · © OpenStreetMap 기여자 · <b>자료 출처·안내 ›</b></span><span class="cr-short">ⓘ 자료 출처 · © OSM 기여자</span>`;
  const box = document.createElement("div");
  box.id = "notice"; box.className = "panel"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "자료 출처와 안내");
  const row = (k, v) => `<span>${esc(k)}</span><span>${esc(v)}</span>`;
  const draw = (dates) => {
    box.innerHTML = `<button class="close" aria-label="닫기">×</button><h3>자료 출처와 안내</h3>
<p class="warn">공공데이터를 모아 만든 <b>참고용 지도</b>입니다. 가게의 영업·층·전화, 건물 정보는 실제와 다를 수 있으니 중요한 내용은 해당 기관·가게에 확인하세요. 틀린 곳은 건물이나 가게를 누르면 아래에 나오는 <b>정보가 틀렸나요?</b>로 알려 주세요.</p>
<h4>자료 기준일</h4><div class="dt">${row("업장 영업 상태", dates.license)}${row("건축 허가·공사", dates.permit)}${row("실거래", dates.trade)}${row("날씨·대기·버스·충전소", "실시간 (10분·3분 등 주기로 갱신)")}${row("층 '확인' 표시", "운영자가 현장에서 직접 확인한 날")}</div>
${LIST.map(([h, items]) => `<h4>${esc(h)}</h4><ul>${items.map(([n, s, raw]) => `<li>${esc(n)}${s ? ` <small>${raw ? s : esc(s)}</small>` : ""}</li>`).join("")}</ul>`).join("")}`;
    box.querySelector(".close").onclick = () => show(false);
  };
  const show = (on) => { box.style.display = on ? "block" : "none"; btn.setAttribute("aria-expanded", on); };
  btn.onclick = (e) => { e.stopPropagation(); show(box.style.display !== "block"); };
  document.addEventListener("pointerdown", (e) => { if (box.style.display === "block" && !box.contains(e.target) && e.target !== btn && !btn.contains(e.target)) show(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") show(false); });
  draw({ license: "-", permit: "-", trade: "-" });
  document.body.append(btn, box);
  fetch("./data/refresh.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    const s = j?.sources || {}, d = (k) => (s[k]?.data_date ? `${s[k].data_date} (${s[k].date_label})` : "-");
    draw({ license: d("license"), permit: d("permit"), trade: d("trade") });
  }).catch(() => {});
}
