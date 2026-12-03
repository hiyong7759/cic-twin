// 영업시간 칸: 약국·병의원 같은 업장의 요일별 영업시간표(국립중앙의료원)로 "지금 영업 중인지"를 계산해 업장 상세(왼쪽 공통 패널)에 보여 준다.
// 왜: 실시간 확인이 아니라 시간표 계산이므로, 실시간 칸(초록)과 다른 파랑 '영업시간 기준' 배지로 구분하고 한계(공휴일·임시 휴무 미반영)를 적는다.
// 값은 월~일·공휴일 8칸 문자열("0900-1900", 비어 있으면 "")이고, 업장 상세가 .hr-live[data-hr] 로 자리를 만들면 renderHours 가 지금 시각으로 채운다.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DAY = ["월", "화", "수", "목", "금", "토", "일"];
const slotText = (s) => (s ? `${s.slice(0, 2)}:${s.slice(2, 4)}–${s.slice(5, 7)}:${s.slice(7, 9)}` : "정보 없음");
const toMin = (hh, mm) => Number(hh) * 60 + Number(mm);

/** 영업시간표(월~일·공휴일 8칸)로 "지금 영업 중인지"를 계산한 칸. 실시간 확인이 아니라 시간표 계산이라 '영업시간 기준' 배지를 붙인다.
 *  공휴일 달력은 없어서 요일 칸만 쓰고, 공휴일·임시 휴무는 반영되지 않는다고 적는다. 오늘 칸이 비어 있으면 쉰다고 하지 않고 "정보 없음". */
export function hoursHTML(hr) {
  const k = new Date(Date.now() + 9 * 3600e3), di = (k.getUTCDay() + 6) % 7, now = k.getUTCHours() * 60 + k.getUTCMinutes();   // 한국시간(UTC+9)
  const s = hr[di];
  let st = ["오늘 영업시간 정보 없음", "", "base"];
  if (s) {
    const a = toMin(s.slice(0, 2), s.slice(2, 4)); let c = toMin(s.slice(5, 7), s.slice(7, 9)); if (c <= a) c += 1440;
    st = now >= a && now < c ? ["영업 중", `${slotText(s).slice(6)} 종료`, "open"] : now < a ? ["영업 전", `${slotText(s).slice(0, 5)} 시작`, "wait"] : ["영업 종료", `오늘 ${slotText(s)}`, "closed"];
  }
  const wk = hr.slice(0, 5), same = wk.every((x) => x === wk[0]);
  const rows = (same ? [["평일", wk[0]]] : wk.map((x, i) => [DAY[i], x])).concat([["토요일", hr[5]], ["일요일", hr[6]], ["공휴일", hr[7]]]);
  return `<div class="lv-box"><div class="lv-head"><span class="lv-tag lv-calc">영업시간 기준</span></div>
    <div class="hr-big ${st[2]}">${st[0]} <small>${esc(st[1])}</small></div>
    <div class="hours">${rows.map(([d, v]) => `<span>${d}</span><span>${slotText(v)}</span>`).join("")}</div>
    <div class="lv-rest">영업시간표로 계산한 값입니다. 공휴일·임시 휴무는 반영되지 않습니다.</div></div>`;
}


/** root 안의 .hr-live[data-hr=8칸을 |로 이은 값] 자리를 지금 시각 기준으로 채운다 */
export const renderHours = (root = document) => root.querySelectorAll(".hr-live[data-hr]").forEach((el) => { el.innerHTML = hoursHTML(el.dataset.hr.split("|")); });
