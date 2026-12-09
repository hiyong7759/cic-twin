// 환경 위젯(날씨·대기질). 왜: 지금 이곳의 날씨와 공기를 위쪽 헤더 띠에서 항상 바로 보게 한다 (docs/data-plan.md W6·W7).
// 바뀌는 정보: 우리 서버 /api/env 가 10분마다 내주는 기상청 초단기실황 + 에어코리아 덕산읍 측정소 값. 브라우저는 키를 쓰지 않는다.
// 서버 없이 정적 파일로만 열면 /api/env 가 없어 "실시간 정보 없음"을 보인다.
import { esc } from "./floorguide.js";
import { initRefresh } from "./refresh.js";

// 대기 등급 신호등 점(초록·노랑·주황·빨강). 글자는 흰색 그대로, 점만 색(사용자 2026-12-08 "대기는 신호등 블릿을 넣는것으로")
const GRADE_COLOR = { "좋음": "#3fb950", "보통": "#d4a72c", "나쁨": "#f0883e", "매우나쁨": "#f85149" };
const num = (v, u = "") => (v == null ? "-" : `${v}${u}`);
/** 한국시간 "26.12.8(화) 13:00" — 초는 안 보인다(사용자 2026-12-08 "26.12.8(화) 13:00 이런식으로 표현하고 초는 필요없어") */
const KST = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const kstText = (d) => { const p = Object.fromEntries(KST.formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}.${p.month}.${p.day}(${p.weekday}) ${p.hour}:${p.minute}`; };
/** 날씨 상태 기호만 쓴다(해·달·구름·우산·눈). 온도계·습도 같은 늘 같은 기호는 구분이 안 되어 뺐다(사용자 2026-12-08 "아이콘으로 구분을 할수 있는것들만", "우산,해,구름 같은거만") */
// 기호마다 색: 해 노랑, 달 연한 노랑, 구름 회색, 우산(비) 파랑, 눈 하늘색 — 한눈에 구분되게(사용자 2026-12-08 "날씨도 색넣자 해랑 구름 비 같은게 구분되게")
const C = { sun: "#f5c542", moon: "#e8d9a0", cloud: "#b4bcc6", rain: "#58a6ff", snow: "#a5d8ff" };
const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
const SYM = {
  sun: `<g stroke="${C.sun}">${SUN}</g>`,
  moon: `<path stroke="${C.moon}" d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>`,
  cloudsun: `<path stroke="${C.sun}" d="M8 3v1.5M3.6 4.6l1 1M2 9h1.5M12.4 4.6l-1 1M5.3 11a4 4 0 0 1 6.9-3.3"/><path stroke="${C.cloud}" d="M8 20h9a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.6 1A3 3 0 0 0 8 20z"/>`,
  cloud: `<path stroke="${C.cloud}" d="M6.5 20h11a4.5 4.5 0 0 0 .7-9A7 7 0 0 0 4.7 12.4 3.9 3.9 0 0 0 6.5 20z"/>`,
  umbrella: `<path stroke="${C.rain}" d="M2 12.5a10 10 0 0 1 20 0zM12 12.5V20a2 2 0 0 1-4 0M12 2.5V2"/>`,
  snow: `<path stroke="${C.snow}" d="M12 2v20M4 7l16 10M20 7L4 17M9 3.5l3 2 3-2M9 20.5l3-2 3 2"/>`,
};
const sym = (k) => `<svg class="sym" viewBox="0 0 24 24" aria-hidden="true">${SYM[k]}</svg>`;
/** 지금 날씨 → 기호. 비·눈이 먼저, 그다음 하늘상태(맑음·구름많음·흐림). 맑은 밤은 달 */
function wxIcon(w) {
  const p = w.precip || "없음";
  if (/눈/.test(p)) return ["snow", "눈"];
  if (/비|빗방울/.test(p)) return ["umbrella", "비"];
  const h = +kstText(new Date()).slice(-5, -3), night = h < 7 || h >= 18;
  if (w.sky === "흐림") return ["cloud", "흐림"];
  if (w.sky === "구름많음") return [night ? "cloud" : "cloudsun", "구름많음"];
  return [night ? "moon" : "sun", w.sky || "맑음"];
}
/** onData(자료|null): 새로 받을 때마다 부른다(장면 날씨 연출용, main.js) */
export function initEnv(el, { onData } = {}) {
  let data = null, failed = false, open = false;
  const hh = (o) => (o ? `${esc(o.slice(11, 13))}시` : "");                // 분 단위는 보여 주지 않는다. 정확한 시각은 눌렀을 때 나온다
  // 띠에는 기호+기온, "대기 보통" 만 같은 크기·같은 색으로. 습도·바람·PM 값·관측 기관·시각은 눌러서 보는 상세에(색은 쓰지 않음 — 사용자 2026-12-08 "색은 빼")
  const detail = () => {
    if (failed || !data) return `<div class="env-card env-none">${data === null && !failed ? "날씨 불러오는 중…" : "실시간 정보 없음"}</div>`;
    const w = data.weather, a = data.air;
    const stale = (x) => (x?.stale ? ' <span class="env-stale">(이전 값)</span>' : "");
    const wi = w && wxIcon(w);
    const wr = w ? `<div class="env-card env-w" title="${esc(wi[1])}">${sym(wi[0])}<b>${num(w.temp, "°")}</b>${stale(w)}</div>` : `<div class="env-card env-none">날씨 없음</div>`;
    const ar = a ? `<div class="env-card env-a"><i class="gd" style="background:${GRADE_COLOR[a.grade] || "#8b949e"}"></i><b>대기 ${esc(a.grade || "-")}</b>${stale(a)}</div>` : `<div class="env-card env-none">대기 없음</div>`;
    const pop = open ? `<div class="env-pop">${w ? `<div class="env-src">날씨 · ${esc(wi[1])} · 습도 ${num(w.humidity, "%")} · 바람 ${num(w.wind, "m/s")}${w.precip && w.precip !== "없음" ? ` · ${esc(w.precip)} ${num(w.rain_mm, "mm")}` : ""} · ${esc(w.source)} ${esc((w.observed || "").slice(11))} 관측</div>` : ""}${a ? `<div class="env-src">대기 · PM2.5 ${num(a.pm25)} · PM10 ${num(a.pm10)} · ${esc(a.source)} ${esc(a.station)} ${esc((a.observed || "").slice(11))} 측정</div>` : ""}</div>` : "";
    return `${wr}${ar}${pop}`;
  };
  // 사용자 요청(2026-11-18): 접지 않고 항상 펼쳐서 보여 준다
  const draw = () => { el.innerHTML = `<div class="env-body"><div class="env-card env-clock"><b></b></div>${detail()}</div>`; tick(); };
  const tick = () => { const c = el.querySelector(".env-clock b"); if (c) c.textContent = kstText(new Date()); };   // 날씨 서버와 상관없이 브라우저 시계로(분 단위라 5초마다면 충분)
  setInterval(tick, 5000);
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
