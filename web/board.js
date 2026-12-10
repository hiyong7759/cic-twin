// 동네 소식 게시판 화면. 왜: 충북혁신도시에서 새로 생긴 일(개업·폐업·지역 기사 등)을 지도와 같은 화면에서 날짜순으로 보고,
// 위치가 있는 소식은 눌러서 그 건물로 바로 가게 한다(사용자 2026-12-10 "좋아 구현하자", 시안 docs/board-sian.html).
// 자리: 검색 바로 아래에 늘 보인다("숨겨야할 정보야?"). PC 는 목록, 휴대폰은 한 줄(누르면 펼침). 건물·시설 정보가 열리면 한 줄로 줄고, 닫으면 원래대로.
// 바뀌는 정보: /api/board(워커 Board 가 1시간마다 모음, worker/board.js). 10분마다 다시 읽는다. '새 글'은 이 기기에서 지난번 펼쳐 본 뒤 모인 글(브라우저 저장).
// 바깥 글자는 모두 esc 로 글자로만 그린다. 쓰는 곳: main.js.
import { esc } from "./floorguide.js";

const KIND = { open: "개업", close: "폐업", news: "기사", notice: "공지", build: "건축", trade: "거래", event: "행사" };
const FILTERS = [["all", "전체"], ["biz", "개업·폐업"], ["build", "건축"], ["trade", "거래"], ["event", "행사"], ["news", "기사"], ["notice", "공지"]];
const inF = (f, k) => f === "all" || (f === "biz" ? k === "open" || k === "close" : f === k);
const REFRESH_MS = 10 * 60e3;              // 서버는 1시간마다 모으므로 10분이면 충분(근거 없음)
const SEEN = "cic.board.seen";
const md = (d) => (d || "").slice(5, 10).replace("-", ".") + ((d || "").length > 10 ? " " + d.slice(11, 16) : "");

export function createBoard(ctx) {
  const $ = (id) => document.getElementById(id);
  const mobile = () => innerWidth <= 600;
  const el = Object.assign(document.createElement("div"), { id: "board", className: "panel" });
  $("search").after(el);
  let items = [], at = null, failed = false, filter = "all", open = !mobile(), seen = +(localStorage.getItem(SEEN) || 0), shownNew = new Set();
  const norm = (s) => (s || "").replace(/\s/g, "").toLowerCase();
  // 도로명 주소 → 건물. 검색 목록의 건물은 이름이 없으면 이름 = 주소, 이름이 있으면 주소가 sub("주소 · 높이") 앞부분
  const bld = new Map();
  for (const x of ctx.search.items) if (x.t === "bld") { const a = norm(x.key === norm(x.name) ? x.name : (x.sub || "").split(" · ")[0]); if (a && !bld.has(a)) bld.set(a, x); }
  const busy = () => ["info", "pinbox"].some((id) => $(id)?.style.display === "block");                              // 건물·시설 정보가 열려 있나

  function lineHTML() {
    const p = items[0], n = items.filter((x) => x.seen > seen).length;
    return `<div class="bd-line" role="button" tabindex="0"><b>소식</b>${p ? `<span class="bd-k k-${esc(p.k)}">${esc(KIND[p.k] || "")}</span><span class="bd-tt">${esc(p.t)}</span><span class="bd-dd">· ${esc(md(p.d))}</span>` : `<span class="bd-dd">${failed ? "불러오지 못함" : "아직 없음"}</span>`}<span class="bd-nw">${n ? `새 글 ${n}` : ""} ⌄</span></div>`;
  }
  function fullHTML() {
    const list = items.filter((x) => inF(filter, x.k));
    const chips = FILTERS.filter(([f]) => f === "all" || items.some((x) => inF(f, x.k))).map(([f, t]) => `<span class="bd-chip${f === filter ? " on" : ""}" data-f="${f}">${t}</span>`).join("");
    const row = (x) => {
      const where = x.a && bld.get(norm(x.a)), go = x.u ? `<a class="bd-go" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">원문 ↗</a>` : where ? `<span class="bd-go" data-go="${esc(norm(x.a))}">지도에서 보기 ›</span>` : x.a ? `<span class="bd-no">${esc(x.a)}</span>` : "";
      return `<div class="bd-it${shownNew.has(x.id) ? " new" : ""}"><span class="bd-k k-${esc(x.k)}">${esc(KIND[x.k] || "")}</span><span class="bd-ti">${esc(x.t)}</span><div class="bd-m"><span>${esc(x.s)} · ${esc(md(x.d))}</span>${go}</div></div>`;
    };
    return `<div class="bd-head"><b>동네 소식</b><small>${shownNew.size ? `새 글 ${shownNew.size} · ` : ""}${at ? esc(at.slice(11)) + " 모음" : "1시간마다 모음"}</small>${mobile() ? '<button class="bd-fold">접기 ⌃</button>' : ""}</div>
      ${items.length ? `<div class="bd-chips">${chips}</div>` : ""}
      <div class="bd-list">${list.map(row).join("") || `<div class="bd-empty">${failed ? "소식을 불러오지 못했습니다" : "아직 모인 소식이 없습니다 (1시간마다 모음)"}</div>`}</div>`;
  }
  function draw() {
    const full = open && !busy();
    if (full && !shownNew.size) {                                   // 펼쳐 볼 때 새 글 표시를 정하고, 다음부터는 본 것으로
      shownNew = new Set(items.filter((x) => x.seen > seen).map((x) => x.id));
      const mx = Math.max(seen, ...items.map((x) => x.seen || 0)); if (mx > seen) { seen = mx; localStorage.setItem(SEEN, String(mx)); }
    }
    el.classList.toggle("full", full); el.classList.toggle("line", !full);
    el.innerHTML = full ? fullHTML() : lineHTML();
    place();
  }
  /** 휴대폰: 검색 칸 바로 아래(검색 칸이 업종 줄로 늘어나면 따라 내려감). PC 는 왼쪽 열 흐름(CSS)을 따른다 */
  function place() {
    if (!mobile()) { el.style.top = el.style.maxHeight = ""; return; }
    const top = $("search").getBoundingClientRect().bottom + 6;
    el.style.top = top + "px";
    el.style.maxHeight = Math.max(120, innerHeight - top - 12 - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fbar")) || 0)) + "px";
  }
  el.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest(".bd-line")) {                                    // 한 줄을 누르면: 열린 건물·시설 정보를 닫고 목록을 편다
      if ($("info")?.style.display === "block") ctx.select(null);
      if ($("pinbox")?.style.display === "block") $("pinbox").querySelector(".close")?.click();
      open = true; draw(); return;
    }
    if (t.closest(".bd-fold")) { open = false; draw(); return; }
    const c = t.closest(".bd-chip"); if (c) { filter = c.dataset.f; draw(); return; }
    const g = t.closest("[data-go]"); if (g) { const x = bld.get(g.dataset.go); if (x) { if (mobile()) open = false; ctx.pick(x); } }
  });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest(".bd-line")) e.target.click(); });
  // 건물·시설 정보가 열리고 닫힐 때 한 줄 ↔ 목록
  const mo = new MutationObserver(() => draw());
  for (const id of ["info", "pinbox"]) if ($(id)) mo.observe($(id), { attributes: true, attributeFilter: ["style"] });
  new ResizeObserver(() => place()).observe($("search"));
  addEventListener("resize", place);

  async function load() {
    try {
      const r = await fetch("/api/board", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(); items = Array.isArray(j.items) ? j.items : []; at = j.at || null; failed = false;
    } catch { failed = !items.length; }
    draw();
  }
  draw(); load(); setInterval(load, REFRESH_MS);
  return { reload: load };
}
