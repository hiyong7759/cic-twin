// 버스: 정류소 상세(도착 예정 + 지나는 노선)와 달리는 버스 위치. 왜: 지도에서 정류소를 눌러 "다음 버스가 몇 분 뒤인지"를,
// "버스 위치"를 켜면 지금 달리는 버스를 보게 하되, 노선표 같은 고정 정보와 실시간 값을 배지로 구분한다 (설계: 정류소 카드·지도 표시).
// 바뀌는 정보: 우리 서버 /api/bus/arrival(정류소를 눌렀을 때, 30초마다 다시)과 /api/bus/pos(켠 동안 2분마다). 정류소·노선표는 data/bus.json(빌드 때 생성).
// 서버 없이 정적 파일로만 열면 실시간 칸은 "실시간 정보 없음"으로 보인다.
import { esc } from "./floorguide.js";

const ARR_POLL_MS = 30 * 1000;      // 서버가 정류소 도착을 30초 보관하므로 그보다 자주 묻지 않는다(scripts/live.py ARR_S)
const POS_POLL_MS = 2 * 60 * 1000;  // 버스 위치 갱신 주기(scripts/live.py POS_S)
const LOAD_TIMEOUT_MS = 40 * 1000;  // 이 안에 못 받으면 '못 받음'으로 알리고 다시 시도 (서버가 노선마다 호출하느라 몇 초 걸림, 근거 없음: 설계 판단)
const RETRY_MS = 15 * 1000;         // 못 받았을 때 다시 시도하기까지
const LATE_S = 10 * 60;             // 이보다 오래된 값은 회색 '갱신 지연'(충전소와 같은 기준)

const hhmm = (t) => (t && t.length === 4 ? `${t.slice(0, 2)}:${t.slice(2)}` : "");
const agoText = (s) => { const m = Math.floor(s / 60); return m < 1 ? "방금" : `${m}분 전`; };
const tagHTML = (age, stale) => (stale || age > LATE_S
  ? `<span class="lv-tag lv-late">갱신 지연 · 마지막 ${agoText(age)}</span>` : `<span class="lv-tag lv-live">실시간 · ${agoText(age)}</span>`);

/** 정류소·노선표와 경위도→지도 좌표 변환을 불러온다. 파일이 없으면 null */
export async function loadBus() {
  const j = await fetch("./data/bus.json").then((r) => r.json()).catch(() => null);
  if (!j) return null;
  const { x0, n0, lng0, lat0, kx, ky } = j.ll;
  return { stops: j.stops, routes: Object.fromEntries(j.routes.map((r) => [r.id, r])), toXY: (lng, lat) => [x0 + (lng - lng0) * kx, n0 + (lat - lat0) * ky] };
}

/** 노선 한 줄: 첫차·막차·배차간격. 첫차와 막차가 같으면 하루 한 번 출발하는 노선이다 */
const routeRow = (r) => `<div class="hist-row"><b>${esc(String(r.no))}</b> ${esc(r.start || "")}${r.end ? ` → ${esc(r.end)}` : ""}
  <small>${r.first && r.first === r.last ? `하루 1회 ${esc(hhmm(r.first))} 출발` : `첫차 ${esc(hhmm(r.first) || "-")} · 막차 ${esc(hhmm(r.last) || "-")}${r.iv ? ` · 배차 약 ${esc(r.iv)}분` : ""}`}</small></div>`;

/** 정류소 상세 칸 HTML. 도착 예정 자리(.bus-arr)는 startArrival 이 채운다 */
export function stopCard(stop, routes) {
  const rs = stop.rt.map((id) => routes[id]).filter(Boolean).sort((a, b) => String(a.no).localeCompare(String(b.no), "ko", { numeric: true }));
  return `<h3>정류소 · ${esc(stop.nm)}</h3><div class="bus-arr" data-node="${esc(stop.id)}"><span class="lv-tag lv-late">도착 정보 불러오는 중…</span></div>
    <div class="hist"><h4>지나는 노선 <span class="lv-tag base">기준 정보</span></h4>${rs.length ? rs.map(routeRow).join("") : '<div class="fx-src">노선 정보 없음</div>'}</div>`;
}

/** 정류소 도착 칸을 채우고 30초마다 새로 받는다. 돌려주는 함수를 부르면 멈춘다 */
export function startArrival(el, stop, routes) {
  let dead = false;
  const draw = (d, failed) => {
    if (dead) return;
    if (failed === 404) { el.innerHTML = '<span class="lv-tag lv-late">도착 정보 없음</span> <span class="fx-src">실시간 도착은 혁신도시 정류소만 알려 줍니다. 아래 노선표를 확인하세요</span>'; return; }
    if (failed) { el.innerHTML = '<span class="lv-tag lv-late">실시간 정보 없음</span> <span class="fx-src">잠시 뒤 다시 받아 옵니다</span>'; return; }
    const rows = d.items.map((i) => {
      const r = routes[i.rid];
      const s = Number(i.sec);
      return `<div class="row"><span><b>${esc(String(i.no))}</b> <small>${esc(r?.start || "")}${r?.end ? ` → ${esc(r.end)}` : ""}</small></span>
        <span class="eta">${s < 60 ? "곧 도착" : `약 ${Math.round(s / 60)}분`} <small>(${esc(String(i.cnt))}정류장 전)</small></span></div>`;
    }).join("");
    el.innerHTML = `<div class="lv-box${d.stale ? " late" : ""}"><div class="lv-head">${tagHTML(d.age_s || 0, d.stale)}</div>${rows
      || '<div class="lv-rest">지금 이 정류소로 오는 버스 정보가 없습니다. 버스가 가까이(10정류장 안) 오면 표시됩니다. 아래 노선표를 확인하세요.</div>'}</div>`;
  };
  const load = async () => {
    // 공개 서버(worker/index.js)는 혁신도시 정류소만 도착을 받는다(하루 호출 한도를 지키려고, 사용자 2026-12-03 "권장대로 해") — 404 면 다시 묻지 않는다
    try { const r = await fetch(`/api/bus/arrival?node=${encodeURIComponent(stop.id)}`, { cache: "no-store" }); if (r.status === 404) { draw(null, 404); clearInterval(t); return; } if (!r.ok) throw new Error(r.status); draw(await r.json()); }
    catch { draw(null, true); }
  };
  let t;
  load();
  t = setInterval(() => { if (!document.hidden) load(); }, ARR_POLL_MS);
  return () => { dead = true; clearInterval(t); };
}

/** 버스 위치: 켜 둔 동안만 2분마다 받는다. 켜면 바로 한 번 받고, 끄면 멈춘다.
 *  받는 데 몇 초 걸리므로 "불러오는 중"과 "못 받음(15초 뒤 자동 재시도)"을 구분해 알려 준다 */
export function createBusPos({ onChange }) {
  let on = false, timer = null, retry = null, d = null, failed = false, loading = false, recv = 0;
  const age = () => (d ? (d.age_s || 0) + (Date.now() - recv) / 1000 : Infinity);
  const load = async () => {
    if (loading) return;
    loading = true; onChange();
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), LOAD_TIMEOUT_MS);
    try { const r = await fetch("/api/bus/pos", { cache: "no-store", signal: ctl.signal }); if (!r.ok) throw new Error(r.status); d = await r.json(); recv = Date.now(); failed = false; }
    catch { failed = true; clearTimeout(retry); if (on) retry = setTimeout(() => on && load(), RETRY_MS); }
    clearTimeout(to); loading = false; onChange();
  };
  return {
    set(v) {
      on = v; clearInterval(timer); clearTimeout(retry);
      if (v) { load(); timer = setInterval(() => { if (!document.hidden) load(); }, POS_POLL_MS); } else onChange();
    },
    get on() { return on; },
    get loading() { return loading; },
    get failed() { return failed; },
    get hasData() { return !!d; },
    /** 지도에 올릴 버스 목록(켜져 있고 값이 있을 때) */
    buses: () => (on && d ? d.buses : []),
    late: () => failed || !d || d.stale || age() > LATE_S,
    /** 받은 버스 전체 수와 받은 지 얼마나 됐는지(칩 글자용) */
    total: () => (on && d ? d.buses.length : 0),
    ago: () => (d ? `${agoText(age())}${failed || d.stale ? " · 갱신 지연" : ""}` : ""),
  };
}
