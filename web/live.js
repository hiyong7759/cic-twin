// 실시간 정보(지금은 충전소 상태). 왜: "충전기 몇 대 중 몇 대 쓸 수 있나"를 지금 값으로 건물 정보창과 지도 핀에 보여 주되,
// 시설 소개 같은 고정 정보와 섞이지 않게 '실시간 · N분 전' 배지로 구분한다 (설계: 충전소 카드).
// 바뀌는 정보: 우리 서버 /api/live 가 3분마다 새로 받아 내주는 충전기별 상태. 브라우저는 키를 쓰지 않는다.
// 처음 값을 못 받았으면 15초 간격으로 다시 시도하고, 그동안 실시간 칸은 빈칸 대신 '불러오는 중'으로 알린다. 서버 없이 정적 파일로만 열면 계속 못 받는다.
import { esc } from "./floorguide.js";
import { hoursHTML } from "./hours.js";

const POLL_MS = 3 * 60 * 1000;          // 서버 갱신 주기와 같다(scripts/live.py POLL_S)
const RETRY_MS = 15 * 1000;         // 처음 값을 못 받았을 때 다시 묻는 간격: 3분을 그냥 기다리면 그동안 실시간 칸이 비어 보임 (근거 없음: 설계 판단)
const RETRY_MAX = 8;                // 정적 파일로 열어 계속 못 받을 때 무한히 묻지 않게 (근거 없음: 설계 판단)
const LATE_S = 10 * 60;                 // 이보다 오래된 값은 '갱신 지연'으로 회색 처리(설계 결정: 10분)
const ST = { free: ["대기", "free"], use: ["충전 중", "use"], off: ["점검·중지", "off"], unk: ["확인불가", "off"] };

const hhmm = (t) => (t && t.length >= 12 ? `${t.slice(8, 10)}:${t.slice(10, 12)}` : "");

/** 서버 값을 받아 보관하고, 화면의 실시간 칸을 다시 그리는 작은 저장소 */
export function createLive({ onChange }) {
  let ev = null, stale = false, recvAt = 0, ageAtRecv = 0, tries = 0;
  const age = () => (ev ? ageAtRecv + (Date.now() - recvAt) / 1000 : Infinity);
  const late = () => stale || age() > LATE_S;
  const agoText = () => { const m = Math.floor(age() / 60); return m < 1 ? "방금" : `${m}분 전`; };

  async function load() {
    try {
      const r = await fetch("/api/live", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      ev = d.ev; stale = !!d.stale; ageAtRecv = d.age_s || 0; recvAt = Date.now();
    } catch {                              // 못 받으면 직전 값을 지우지 않고 '갱신 지연'으로만 표시. 한 번도 못 받았으면 곧 다시 시도
      stale = true;
      if (!ev && ++tries <= RETRY_MAX) setTimeout(load, RETRY_MS);
    }
    onChange();
  }
  load();
  setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && age() > POLL_MS / 1000) load(); });
  setInterval(onChange, 30 * 1000);       // 'N분 전' 글자만 갱신

  const badge = () => (late()
    ? `<span class="lv-tag lv-late">갱신 지연 · 마지막 ${ev ? agoText() : "-"}</span>`
    : `<span class="lv-tag lv-live">실시간 · ${agoText()}</span>`);

  /** 충전소 하나의 요약 {free,use,off,unk,total} 또는 값이 없으면 null */
  const evOf = (id) => ev?.[id] || null;

  /** 지도 핀 글자: "충전 2/5" (사용 가능/전체). 값이 없으면 null */
  const pinText = (id) => { const e = evOf(id); return e ? { text: `충전 ${e.free}/${e.total}`, cls: late() ? "late" : e.free > 0 ? "free" : "none" } : null; };

  /** 정보창·핀 상세 칸 HTML. 서버 값이 한 번도 없으면 빈 칸(정적 파일로 열었을 때) */
  function evHTML(id) {
    const e = evOf(id);
    if (!ev) return `<div class="lv-box late"><div class="lv-head"><span class="lv-tag lv-late">실시간 불러오는 중…</span></div></div>`;
    if (!e) return "";
    const chips = e.chargers.map((c) => `<div class="lv-c ${ST[c.s][1]}"><b>${esc(c.id)}</b>${ST[c.s][0]}${c.since ? `<br>${esc(hhmm(c.since))}~` : ""}</div>`).join("");
    const rest = [e.use ? `충전 중 ${e.use}` : "", e.off ? `점검·중지 ${e.off}` : "", e.unk ? `확인불가 ${e.unk}` : ""].filter(Boolean).join(" · ");
    return `<div class="lv-box${late() ? " late" : ""}"><div class="lv-head">${badge()}</div>
      <div class="lv-big"><b>${e.free}</b><small> / 전체 ${e.total}대 사용 가능</small></div>
      ${rest ? `<div class="lv-rest">${rest}</div>` : ""}<div class="lv-chips">${chips}</div></div>`;
  }

  /** 건물 정보창 시설 줄의 한 줄 요약 "사용 가능 2/5" (누르면 왼쪽 패널에 충전기별 상태) */
  const sumHTML = (id) => { const e = evOf(id); if (!ev) return '<span class="lv-tag lv-late">실시간 불러오는 중…</span>'; return e ? `${late() ? '<span class="lv-tag lv-late">지연</span>' : '<span class="lv-tag lv-live">실시간</span>'} <b>사용 가능 ${e.free}/${e.total}</b>` : ""; };

  /** root 안의 .ev-live[data-st=충전소ID](충전소)와 .hr-live[data-hr](영업시간) 칸을 지금 값으로 채운다 */
  const paint = (root = document) => {
    root.querySelectorAll(".ev-live[data-st]").forEach((el) => { el.innerHTML = evHTML(el.dataset.st); });
    root.querySelectorAll(".ev-sum[data-st]").forEach((el) => { el.innerHTML = sumHTML(el.dataset.st); });
    root.querySelectorAll(".hr-live[data-hr]").forEach((el) => { el.innerHTML = hoursHTML(el.dataset.hr.split("|")); });
  };
  return { paint, pinText, evOf };
}
