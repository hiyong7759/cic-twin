// 환경 위젯(날씨·대기질). 왜: 지금 이곳의 날씨와 공기를 위쪽 헤더 띠에서 항상 바로 보게 한다 (docs/data-plan.md W6·W7).
// 바뀌는 정보: 우리 서버 /api/env 가 10분마다 내주는 기상청 초단기실황 + 에어코리아 덕산읍 측정소 값. 브라우저는 키를 쓰지 않는다.
// 서버 없이 정적 파일로만 열면 /api/env 가 없어 "실시간 정보 없음"을 보인다.
import { esc } from "./floorguide.js";
import { initRefresh } from "./refresh.js";

const GRADE_COLOR = { "좋음": "#3fb950", "보통": "#d4a72c", "나쁨": "#f0883e", "매우나쁨": "#f85149" };
const num = (v, u = "") => (v == null ? "-" : `${v}${u}`);
/** 한국시간 날짜("11월 25일 수요일")와 시각("21:27:55")(사용자 설정: 시간대 KST) */
const KST = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "long", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const kstParts = (d) => { const p = Object.fromEntries(KST.formatToParts(d).map((x) => [x.type, x.value])); return { date: `${p.month} ${p.day}일 ${p.weekday}`, time: `${p.hour}:${p.minute}:${p.second}` }; };
/** 선으로 그린 작은 기호(온도·습도·바람·비). 이모지 대신 쓰는 이유: 글꼴마다 모양이 달라 어수선해서 */
const SYM = {
  temp: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  humid: '<path d="M12 3s6 6.2 6 10.5A6 6 0 0 1 6 13.5C6 9.2 12 3 12 3z"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8"/>',
  rain: '<path d="M7 15a4 4 0 1 1 1-7.9A5 5 0 0 1 17.5 9 3.5 3.5 0 0 1 17 16M9 19l-1 2M13 19l-1 2M17 19l-1 2"/>',
};
const sym = (k) => `<svg class="sym" viewBox="0 0 24 24" aria-hidden="true">${SYM[k]}</svg>`;
/** onData(자료|null): 새로 받을 때마다 부른다(장면 날씨 연출용, main.js) */
export function initEnv(el, { onData } = {}) {
  let data = null, failed = false, open = false;
  const hh = (o) => (o ? `${esc(o.slice(11, 13))}시` : "");                // 분 단위는 보여 주지 않는다. 정확한 시각은 눌렀을 때 나온다
  const detail = () => {
    if (failed || !data) return `<div class="env-card env-none">${data === null && !failed ? "날씨·대기 불러오는 중…" : "실시간 정보 없음 (서버 ./serve.sh 로 열어야 보입니다)"}</div>`;
    const w = data.weather, a = data.air;
    const stale = (x) => (x?.stale ? ' <span class="env-stale">(이전 값)</span>' : "");
    const wr = w ? `<div class="env-card env-w"><b>${sym("temp")}${num(w.temp, "°")}</b><span>${sym("humid")}${num(w.humidity, "%")}</span><span>${sym("wind")}${num(w.wind, "m/s")}</span>${w.precip && w.precip !== "없음" ? `<span>${sym("rain")}${num(w.rain_mm, "mm")}</span>` : ""}<small>${hh(w.observed)}${stale(w)}</small></div>` : `<div class="env-card env-none">날씨 정보 없음</div>`;
    const gc = a ? GRADE_COLOR[a.grade] || "#8b949e" : "";
    const ar = a ? `<div class="env-card env-a"><i class="gd" style="background:${gc};box-shadow:0 0 8px ${gc}"></i><b style="color:${gc}">대기 ${esc(a.grade || "-")}</b><span>PM2.5 ${num(a.pm25)}</span><span>PM10 ${num(a.pm10)}</span><small>${hh(a.observed)}${stale(a)}</small></div>` : `<div class="env-card env-none">대기 정보 없음</div>`;
    // 관측 기관·정확한 시각은 눌러야 나온다. 점 색은 위 날씨(파랑)·대기(초록) 줄과 같은 색으로 짝을 맞춘다
    const pop = open ? `<div class="env-pop">${w ? `<div class="env-src"><i class="sdot" style="--c:#4dabf7"></i>날씨 · ${esc(w.source)} · ${esc(w.observed.slice(11))} 관측</div>` : ""}${a ? `<div class="env-src"><i class="sdot" style="--c:#3fb950"></i>대기 · ${esc(a.source)} ${esc(a.station)} · ${esc((a.observed || "").slice(11))} 측정</div>` : ""}</div>` : "";
    return `${wr}${ar}${pop}`;
  };
  // 사용자 요청(2026-11-18): 접지 않고 항상 펼쳐서 보여 준다
  const draw = () => { el.innerHTML = `<div class="env-body"><div class="env-card env-clock"><small></small><b></b></div>${detail()}</div>`; tick(); };
  const tick = () => { const c = el.querySelector(".env-clock"); if (!c) return; const t = kstParts(new Date()); c.firstChild.textContent = t.date; c.lastChild.textContent = t.time; };   // 날씨 서버와 상관없이 브라우저 시계로 매초
  setInterval(tick, 1000);
  el.title = "눌러서 관측 기관·시각 보기"; el.onclick = () => { open = !open; draw(); };
  const load = async () => {
    try {
      const r = await fetch("/api/env", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      data = await r.json(); failed = false;
    } catch { failed = true; data = data && !data.error ? data : null; }
    draw(); onData?.(data);
  };
  draw(); load(); setInterval(load, 10 * 60 * 1000); initRefresh();
}
