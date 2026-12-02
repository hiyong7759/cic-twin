// 지도 이름표·핀의 아이콘. 왜: 글자만 읽어야 학교인지 공원인지 알던 것을, 색 원 안의 그림으로 멀리서도 종류를 알아보게 한다
// (대전 3D 지도처럼). 이름표·핀이 같은 종류를 같은 그림·색으로 보이도록 한 곳에서 정한다.
// 바뀌는 정보: 없음(고정 그림). 시설 종류 색은 fxkinds.js 와 같은 값을 여기 적는다(서로 불러오면 순환이라). 쓰는 곳: pins.js.

/** 종류 → [색, 24×24 칸의 그림 경로] */
const ICONS = {
  inst: ["#1f6feb", "M5 21V5l8-2v6l6 2v10zM8 8v2h2V8zm0 4v2h2v-2zm0 4v2h2v-2zm7 0v2h2v-2zm0-4v2h2v-2z"],
  admin: ["#ff922b", "M12 3 2 8v2h20V8zM5 11v7H3v2h18v-2h-2v-7h-2v7h-2v-7h-2v7h-2v-7H9v7H7v-7z"],
  apt: ["#748ffc", "M6 21V3h12v18zM9 6v2h2V6zm4 0v2h2V6zM9 10v2h2v-2zm4 0v2h2v-2zM9 14v2h2v-2zm4 0v2h2v-2z"],
  school: ["#4dabf7", "M12 4 1.5 9.5 12 15l8.5-4.5V17h2V9.5zM5.5 13.5v3.8C5.5 19 8.4 20.5 12 20.5s6.5-1.5 6.5-3.2v-3.8L12 17z"],
  library: ["#9775fa", "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"],
  park: ["#51cf66", "M12 2.5 6 11h3l-3.5 6H11v4h2v-4h5.5L15 11h3z"],
  ev: ["#2ec4b6", "M13 2 5 13.5h5.5L9.5 22l8.5-12h-5.5z"],
  aed: ["#e63946", "M12 20.5S3 15 3 9a4.5 4.5 0 0 1 9-1.5A4.5 4.5 0 0 1 21 9c0 6-9 11.5-9 11.5zM12.5 6l-4 6h3l-1 4.5 4-6h-3z"],
  camera: ["#fab005", "M4 7h3l1.5-2h7L17 7h3v12H4zM12 9a3.8 3.8 0 1 0 0 7.6A3.8 3.8 0 0 0 12 9z"],
  // 업종(건물 업장 구분)·거래: 색은 칩·글자판이 --c 로 정한다(floorguide.js GROUP_COLOR)
  "음식": [null, "M7 3v8a2 2 0 0 0 1.5 1.9V21h2v-8.1A2 2 0 0 0 12 11V3h-1.3v6h-.8V3H8.6v6h-.9V3zM17 3c-1.7 1.2-3 3.7-3 6.5 0 1.9.9 3 2 3.4V21h2z"],
  "카페": [null, "M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 9.5h1.5a2.5 2.5 0 0 1 0 5H16v-1.7h1.5a.8.8 0 0 0 0-1.6H16zM5 20h12v1.5H5z"],
  "의료": [null, "M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z"],
  "교육": [null, "M12 4 1.5 9.5 12 15l8.5-4.5V17h2V9.5zM5.5 13.5v3.8C5.5 19 8.4 20.5 12 20.5s6.5-1.5 6.5-3.2v-3.8L12 17z"],
  "생활": [null, "M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"],
  "운동": [null, "M2 10h2V8h2v8H4v-2H2zM18 8h2v2h2v4h-2v2h-2zM7 11h10v2H7z"],
  "쇼핑": [null, "M6 8h12l1.2 12.5H4.8zM9 8a3 3 0 0 1 6 0h-1.8a1.2 1.2 0 0 0-2.4 0z"],
  "부동산·금융": [null, "M5 21V5l8-2v6l6 2v10zM8 8v2h2V8zm0 4v2h2v-2zm0 4v2h2v-2zm7 0v2h2v-2zm0-4v2h2v-2z"],
  "기타": [null, "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"],
  rt: ["#ff7eb6", "M3 12V4h8l10 10-8 8zM7.5 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"],
  sports: ["#15aabf", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 2.1v3.2L8.2 9.6 5.6 8.3A7 7 0 0 1 11 5.1zm2 0a7 7 0 0 1 5.4 3.2l-2.6 1.3L13 8.3zM5.1 10.6l2.5 1.2.9 3.1-2 2.3a7 7 0 0 1-1.4-6.6zm13.8 0a7 7 0 0 1-1.4 6.6l-2-2.3.9-3.1zM10.3 16.1h3.4l1.3 2.5a7 7 0 0 1-6 0z"],
  shelter: ["#845ef7", "M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5zM11 7h2v5h-2zm0 7h2v2h-2z"],
  site: ["#ff8c00", "M4 21v-2h2V5.5L3 7V4.7L10.5 2l10.5 3v2.5h-2V12h-2V7.5H8V19h3v2zm4-15.5 2.5-.9L13 5.5z"],
  sitePlan: ["#ffd43b", "M4 3h11l5 5v13H4zm10 1.5V9h4.5zM7 12v1.6h10V12zm0 3.2v1.6h10v-1.6zM7 18.4V20h6v-1.6z"],
  bus: ["#2f6fdb", "M5 4h14a1.5 1.5 0 0 1 1.5 1.5V17H19v2.5h-2.5V17h-9v2.5H5V17H3.5V5.5A1.5 1.5 0 0 1 5 4zm.5 2v5h13V6zM7.5 13a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm9 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"],
};

const ADMIN = /(출장소|행정복지센터|우체국|파출소|지구대|소방서|안전센터|보건지소)$/;   // pins.js 의 이름표 등급 2 중 공공 생활시설 (scripts/labels.py T2 와 같은 이름 끝말)

/** 지도 이름표 한 개의 종류. 이름표 자료에는 종류 칸이 없어 이름·등급으로 가른다 (등급 1 = 기관) */
export function labelKind(name, tier) {
  if (tier === 1) return "inst";
  if (/학교$/.test(name)) return "school";
  if (/도서관$/.test(name)) return "library";
  if (/공원$/.test(name)) return "park";
  if (ADMIN.test(name)) return "admin";
  return "apt";
}

/** 칩·글자판 앞에 붙일 "색 원 안의 아이콘" HTML. color 를 주면 그 색, 안 주면 바깥 요소의 --c 색 */
export function iconSVG(kind, color) {
  const d = (ICONS[kind] || ICONS.inst)[1];
  return `<span class="ic"${color ? ` style="--c:${color}"` : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span>`;
}

/** el 을 "색 원 안의 아이콘 + 글자" 모양으로 채우고 글자 칸을 돌려준다. 색은 종류 색으로 칠한다(keepColor 면 CSS 가 정한 색을 그대로 둔다: 충전소 핀은 상태에 따라 색이 바뀜) */
export function fillPill(el, kind, text, keepColor = false) {
  if (!keepColor) el.style.setProperty("--c", (ICONS[kind] || ICONS.inst)[0]);
  el.innerHTML = `${iconSVG(kind)}<span class="tx"></span>`;
  const tx = el.querySelector(".tx"); tx.textContent = text;
  return tx;
}
