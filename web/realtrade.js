// 실거래(국토교통부): 건물 정보창에는 구분별(매매·전세·월세) 카운트 버튼만, 누르면 정보창 왼쪽 상세 패널이 그 탭으로 열린다 (docs/real-trade.md).
// 바뀌는 정보: 건물 b.rt = { m: 매매, j: 전세, w: 월세 (최신순), nm: 단지명 }. 아파트는 단지(필지) 단위라 같은 단지 건물은 같은 목록을 본다.
import { esc } from "./floorguide.js";

export const RT_COLOR = "#ff7eb6";
const TABS = [["m", "매매"], ["j", "전세"], ["w", "월세"]];
// 금액은 만원 단위 → "4억 1,500만원"
export function won(v) {
  const e = Math.floor(v / 10000), r = v % 10000;
  return e ? (r ? `${e}억 ${r.toLocaleString()}만원` : `${e}억원`) : `${r.toLocaleString()}만원`;
}
// 국토부 자료에는 호가 없고, 동은 매매에만 일부 적혀 있다. 그래서 이 동 것(매매, 동이 적힌 것)과 단지 전체 것(전세·월세, 동 없는 자료)을 눈에 띄게 나눠 보인다.
const isDong = (rt, k) => !!rt.sp && k === "m";
const scopeName = (rt, k) => (isDong(rt, k) ? "이 동" : "단지");
const tabsOf = (rt) => TABS.filter(([k]) => rt[k]?.length);
const pyeong = (a) => Math.round(a / 3.3058);
const range = (v, f = won) => { const lo = Math.min(...v), hi = Math.max(...v); return lo === hi ? f(lo) : `${f(lo)} ~ ${f(hi)}`; };

/** 정보창 안의 한 줄: 이 동 / 단지 전체 두 묶음의 구분별 카운트 버튼. 거래 없는 건물은 빈 문자열. */
export function tradeLineHTML(b, to) {
  const rt = b.rt; if (!rt) return "";
  const btn = (k, n) => `<button class="rt-btn${isDong(rt, k) ? "" : " cx"}" data-rt="${k}">${n} <b>${rt[k].length}</b></button>`;
  const ts = tabsOf(rt), mine = ts.filter(([k]) => isDong(rt, k)), cx = ts.filter(([k]) => !isDong(rt, k));
  const grp = (title, list, cls) => list.length ? `<div class="rt-grp-t ${cls}">${title}</div><div class="rt-btns">${list.map(([k, n]) => btn(k, n)).join("")}</div>` : "";
  return `<div class="hist rt-line"><h4>실거래 <small>· 최근 12개월</small></h4>
    ${grp("이 동 거래 (자료에 동이 적힌 매매)", mine, "")}${grp(rt.ar ? `단지 거래 중 이 동 면적(전용 ${rt.ar.join("·")}㎡)과 같은 것 — 다른 동 거래도 섞임` : "단지 전체 거래 (자료에 동·호 없음 — 이 동만의 거래 아님)", cx, "cx")}
    <div class="hist-src"><i class="sdot" style="--c:${RT_COLOR}"></i>국토교통부 실거래가 · 거래 자료 ${esc(to)}</div></div>`;
}

export function createTradePanel({ detail, info }) {
  let cur = null, tab = null;
  const place = () => {                         // 위쪽을 '실거래' 줄 높이에 맞춘다(모바일은 CSS 배치)
    const line = info.querySelector(".rt-line");
    if (!line || innerWidth <= 600) { detail.style.top = ""; detail.style.maxHeight = ""; return; }
    const top = Math.max(line.getBoundingClientRect().top, info.getBoundingClientRect().top);
    detail.style.top = top + "px"; detail.style.maxHeight = Math.max(160, innerHeight - 20 - top) + "px";
  };
  // 거래 한 줄: [거래월] [층 · 동] [금액]. 면적은 묶음 제목에 있다.
  const ix = (k) => (k === "m" ? { d: 4, kind: 5 } : k === "j" ? { d: 4, kind: 5 } : { d: 5, kind: 6 });
  const row = (k, r) => {
    const { d, kind } = ix(k), dong = r[d];
    const money = k === "m" ? won(r[3]) : k === "j" ? `보증금 ${won(r[3])}` : `보증금 ${won(r[3])} · 월세 ${won(r[4])}`;
    const tail = dong ? ` · ${esc(dong)}${/동$/.test(dong) ? "" : "동"}` : cur.rt.sp && k === "m" ? " · 동 미상" : "";
    return `<div class="rt-row"><span class="rt-d">${esc(r[0].slice(0, 7))}</span><span>${r[2] ? `${esc(r[2])}층` : "층 -"}${tail}${r[kind] && r[kind] !== "아파트" ? ` · ${esc(r[kind])}` : ""}</span><b>${money}</b></div>`;
  };
  // 전용면적(㎡)별 묶음: 평형마다 가격이 달라서 묶음 제목에 건수와 가격 범위를 둔다
  const groups = (k, rows) => {
    const by = new Map();
    for (const r of rows) (by.get(r[1]) || by.set(r[1], []).get(r[1])).push(r);
    return [...by.entries()].sort((x, y) => (x[0] ?? 1e9) - (y[0] ?? 1e9)).map(([a, rs]) => {
      const price = k === "m" ? `매매 ${range(rs.map((r) => r[3]))}` : k === "j" ? `보증금 ${range(rs.map((r) => r[3]))}` : `보증금 ${range(rs.map((r) => r[3]))} · 월세 ${range(rs.map((r) => r[4]))}`;
      return `<div class="rt-g"><b>${a ? `전용 ${a}㎡ (${pyeong(a)}평)` : "면적 미상"}</b> · ${rs.length}건<small>${price}</small></div>${rs.map((r) => row(k, r)).join("")}`;
    }).join("");
  };
  function draw() {
    const rt = cur.rt, ts = tabsOf(rt), dong = isDong(rt, tab);
    detail.style.setProperty("--c", RT_COLOR);
    const miss = dong ? rt.m.filter((r) => !r[4]).length : 0;
    detail.innerHTML = `<button class="close" title="닫기">×</button><h3>실거래${rt.nm ? ` · ${esc(rt.nm)}` : ""}</h3>
      <div class="fg-cat">최근 12개월 · 취소 거래 제외 · 전용면적(㎡) 기준</div>
      <div class="rt-tabs">${ts.map(([k, n]) => `<button class="rt-tab${isDong(rt, k) ? "" : " cx"}${k === tab ? " on" : ""}" data-t="${k}">${scopeName(rt, k)} ${n} ${rt[k].length}</button>`).join("")}</div>
      <div class="rt-scope${dong ? "" : " cx"}">${dong ? `이 동 거래${miss ? ` (동이 안 적힌 ${miss}건은 이 동 면적과 같은 것만 포함)` : ""} · 단지 전체 매매 ${rt.cn?.m ?? rt.m.length}건` : rt.ar ? `단지 거래 중 이 동에 있는 면적(전용 ${rt.ar.join("·")}㎡)만 보여 줍니다 (단지 전체 ${rt.cn?.[tab] ?? "-"}건 중 ${rt[tab].length}건). 같은 면적의 다른 동 거래도 섞여 있어 <b>이 동만의 거래가 아닙니다</b> — 자료에 동·호가 없습니다.` : `단지 전체 거래입니다. <b>이 동만의 거래가 아닙니다</b> — 국토부 자료에 동·호가 없어 나눌 수 없습니다.`}</div>
      <div class="rt-list">${groups(tab, rt[tab])}</div>
      <div class="hist-src"><i class="sdot" style="--c:${RT_COLOR}"></i>국토교통부 실거래가 공개자료</div>`;
    detail.style.display = "block"; place();
    detail.querySelector(".close").onclick = close;
    detail.querySelectorAll(".rt-tab").forEach((el) => { el.onclick = () => { tab = el.dataset.t; draw(); }; });
  }
  function open(b, k) { cur = b; tab = b.rt[k] ? k : tabsOf(b.rt)[0][0]; info.onscroll = place; draw(); }
  function close() { detail.style.display = "none"; detail.innerHTML = ""; cur = null; }
  /** 정보창을 새로 그린 뒤 버튼에 동작을 건다 */
  function bind(b) { info.querySelectorAll(".rt-btn").forEach((el) => { el.onclick = () => open(b, el.dataset.rt); }); }
  return { open, close, bind };
}
