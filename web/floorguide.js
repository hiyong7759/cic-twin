// 층별 안내판 + 업장 상세 패널. (건물 안 위치·호수별 배치 자료가 없어 X-ray·핀은 두지 않는다)
// 업장 칩을 누르면 왼쪽 열(건물 정보창) 바로 오른쪽, 누른 칩과 같은 높이에 상세 패널(detail)이 따로 열린다.
// 출처 범례는 맨 아래에 둔다. 건축물대장의 호수·층 용도는 업장과 잇기 전에는 보여 주지 않는다(대장 용도는 실제 영업과 다를 수 있음).
// 호수는 음성군 인허가 주소로 업장과 확정된 것만 상호 옆에 붙인다. 업장과 못 이은 대장 호수는 "미확인"으로만 보여 준다(공실인지는 알 수 없고, 대장 용도는 실제 업종과 어긋나 예상 업종도 쓰지 않는다).
// 업장 층 정보(f)가 없는 업장은 '층 정보 없음'으로 묶는다. 운영자가 현장에서 확인한 층(fs "u")은 업장마다 확인일(fd)이 달라 라벨에 그 날짜를 붙인다.
// 정보마다 어느 기관 자료이고 언제 확인된 것인지 알 수 있게, 위쪽에 출처 범례를 두고 항목 옆에는 짧은 출처 라벨만 붙인다.
// 공동주택(b.apt)은 공동주택가격 자료의 층별 호실(fl: {층: [호...]})을 같은 층 행에 표시한다.

import { iconSVG } from "./icons.js";
import { renderHours } from "./hours.js";

export const GROUP_COLOR = {
  "음식": "#e8590c", "카페": "#9c6644", "의료": "#e03131", "교육": "#1971c2", "생활": "#ae3ec9",
  "운동": "#2f9e44", "쇼핑": "#f08c00", "부동산·금융": "#495057", "기타": "#868e96",
};
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const floorName = (f) => (f < 0 ? `B${-(+f)}` : `${+f}F`);       // 숫자로 바꿔 쓴다(자료 파일이 이상해도 글자가 HTML 로 들어가지 않게)

/** 출처별 점 색 (SRC 키는 build_scene.py 의 SRC 와 같다) */
const SRC_COLOR = { s: "#4dabf7", e: "#51cf66", l: "#20c997", g: "#868e96", x: "#adb5bd", o: "#cc5de8", v: "#adb5bd", h: "#ffa94d", m: "#ff8787", u: "#ffd43b", r: "#66d9e8", c: "#f783ac", w: "#e8590c", d: "#5c7cfa" };   // c 어린이집·w 우체국·d 은행 지점(fetch_places.py)

/** 층별 안내판. src = tiles/index.json 의 출처 목록(이름·확인일), detail = 업장 상세 패널 요소. */
export function createFloorGuide({ src, detail }) {
  // 현장 입력(onsite.js)이 빌드 뒤에 '운영자 현장 확인'(u) 업장을 더할 수 있어, 빌드 목록에 u 가 없으면 빌드(biz_match.py)와 같은 이름으로 채운다
  src.u ||= { n: "운영자 현장 확인 (전화·방문)", short: "확인", d: null, portal: false, varies: true, note: "업장마다 확인한 날이 다름(최근 날짜 표시)" };
  src.r ||= { n: "이용자 제보 (운영자 승인)", short: "제보", d: null, portal: false, varies: true, note: "업장마다 승인한 날이 다름" };
  let container = null;
  let anchor = null;                                  // 왼쪽 패널 위쪽을 맞출 줄(시설 상세면 정보창의 '시설' 제목 줄). 없으면 층별 안내 구분선
  let activeFloor = null, selZ = null;               // 선택한 업장(같은 이름이 여럿일 수 있어 이름이 아니라 업장 자체로 구분)

  // 출처 라벨: 확인일이 있으면 꽉 찬 점, 없으면 속이 빈 점. 점에 올리면 출처 전체 이름과 확인일이 뜬다.
  const dotted = (k, dated) => `<i class="sdot${dated ? "" : " no"}" style="--c:${SRC_COLOR[k]}"></i>`;
  const tag = (k, dated = !!src[k].d) => `<span class="stag" title="${esc(src[k].n)} · ${dated ? "확인일 " + src[k].d : "확인일 없음" + (src[k].note ? " · " + src[k].note : "")}">${dotted(k, dated)}${esc(src[k].short)}</span>`;
  const dateText = (k) => (src[k].d ? `${src[k].d}${src[k].partial ? " (일부 확인일 없음)" : ""}${src[k].varies ? " (최근·업장마다 다름)" : ""}` : "확인일 없음");
  // 운영자가 현장에서 확인한 층(u)은 업장마다 확인한 날(z.fd)이 달라, 라벨에 그 업장의 날짜를 붙이고 점에 올리면 전체 날짜를 보여 준다.
  const fsTag = (z, e, ek) => ((z.fs === "u" || z.fs === "r") && z.fd
    ? `<span class="stag" title="${esc(src[z.fs].n)} · ${z.fs === "r" ? "승인일" : "확인일"} ${esc(z.fd)}${z.fb ? ` · 관리자 ${+z.fb}` : ""}">${dotted(z.fs, true)}${esc(src[z.fs].short)} ${esc(z.fd.slice(5).replace("-", "."))}${z.fb ? ` · 관리자${+z.fb}` : ""}</span>`
    : tag(z.fs, z.fs === ek ? !!e?.d : false));
  function legendHTML(keys) {
    const row = (k) => `<div class="fg-lr">${dotted(k, !!src[k].d)}${esc(src[k].n)}<span class="sd">${dateText(k)}</span></div>${src[k].note && !src[k].d ? `<div class="fg-note">${esc(src[k].note)}</div>` : ""}`;
    const portal = keys.filter((k) => src[k].portal), etc = keys.filter((k) => !src[k].portal);
    return `<div class="fg-legend"><div class="fg-lg">출처 · 공공데이터포털</div>${portal.map(row).join("") || '<div class="fg-none">없음</div>'}` +
      (etc.length ? `<div class="fg-lg">출처 · 그 외</div>${etc.map(row).join("")}` : "") + `</div>`;
  }
  // 업장이 하나뿐이고 호수 자료도 없는 건물(주유소·단독 가게 등)은 호수 구분이 없으므로 '호수 정보 없음'·'호수 모름'를 보여 주지 않는다
  const solo = (b) => (b.biz || []).length === 1 && !b.biz[0].ho?.length && !b.hub?.ho?.length;
  // 업장 상세: 값마다 출처 라벨, 없는 값은 '정보 없음', 아래에 이 업장에 쓰인 출처와 확인일
  function detailHTML(z, b) {
    const e = z.l || z.e, ek = z.l ? "l" : "e", none = '<span class="fg-none">정보 없음</span>';
    const kv = (k, v, tg) => `<div class="fg-kv"><span>${k}</span><span>${v ?? none}${v != null && tg ? " " + tg : ""}</span></div>`;
    const eTag = e ? tag(ek, !!e.d) : "", own = tag(z.s, z.s === "e" ? !!e?.d : !!src[z.s].d);   // 음성군 자료는 행마다 확인일이 있거나 없다
    return `<button class="close" title="닫기">×</button><h3>${esc(z.n)}</h3><div class="fg-cat">${iconSVG(z.g, GROUP_COLOR[z.g])}${esc(z.g)}${z.c ? " · " + esc(z.c) : ""}</div>` +
      kv("층", z.f == null ? null : floorName(z.f), z.fs ? fsTag(z, e, ek) : own) +
      (solo(b) ? "" : kv("호수", z.ho?.length ? z.ho.map((h) => esc(h)).join(", ") + "호" : null, eTag)) +
      (e ? kv("영업상태", e.st ? (e.open === false ? `<b class="fg-closed">${esc(e.st)}</b>` : esc(e.st)) : null, eTag) + kv("인허가일", e.lic ? esc(e.lic) : null, eTag) + (e.clo ? kv("폐업일", esc(e.clo), eTag) : "") + kv("전화", e.tel ? esc(e.tel) : null, eTag)
         : kv("영업 정보", null)) +
      kv("주소", z.a ? esc(z.a) + (z.ho?.length ? `, ${z.ho.map((h) => esc(h)).join(", ")}호` : "") : null, own) + (z.tel && !e?.tel ? kv("전화", esc(z.tel), z.ts ? tag(z.ts) : tag("m", false)) : "") +
      (z.hr ? `<div class="hr-live" data-hr="${esc(z.hr.join("|"))}"></div>` : "") +        // 영업시간표(약국·병의원): 지금 시각으로 영업 여부를 계산해 채움(hours.js)
      ohHTML(z) +
      legendHTML([z.s, ...(e ? [ek] : []), ...(z.fs ? [z.fs] : []), ...(z.hr ? ["m"] : [])].filter((k, j, a) => a.indexOf(k) === j));
  }
  // 현장 확인 이력(onsite.js 가 붙임): 누가(관리자 번호)·언제·무엇을 확인했는지. 누구나 본다(사용자 2026-12-08 "출처는 관리자 번호같은거를 같이 이력 남겨서 사용자들이 볼수 있게")
  const OH_ST = { open: "영업중 확인", paused: "휴업·공사", closed: "폐업·없음", renamed: "이름 바뀜" };
  function ohHTML(z) {
    if (!z.oh?.length) return "";
    return `<div class="fg-oh"><div class="fg-lg">현장 확인 이력</div>${z.oh.map((h) => `<div class="fg-ohr"><b>${esc(h.d || "")}</b> ${h.by != null ? `관리자 ${+h.by}` : "관리자"} · ${h.rp ? "이용자 제보 승인" + (h.st === "open" ? "" : " · " + esc(OH_ST[h.st] || "")) : esc(OH_ST[h.st] || "")}${h.f != null ? ` · ${floorName(h.f)}` : ""}${h.ho ? ` · ${esc(h.ho)}호` : ""}${h.nn && h.st === "renamed" ? ` · → ${esc(h.nn)}` : ""}</div>`).join("")}</div>`;
  }
  let admin = null;                                // 현장 입력 모드(field-mode.js)가 넣는 관리자 칸: { extra(z, b) → html, bind(el, z, b) }
  // 상세 패널을 사용자가 누른 것(업장 칩, 시설 줄)의 바로 왼쪽 같은 높이에 띄운다. 높은 건물·층 정보 없는 업장도 누른 곳 옆에서 열리게 하려는 것이다.
  // 정보창이 스크롤되면 따라 움직이되 정보창 눈에 보이는 범위 안에 두고, 화면 아래 가장자리(20px)를 넘지 않게 올려 맞춘다. 모바일은 CSS 배치를 쓴다.
  function placeDetail() {
    const info = container?.closest("#info");
    const target = anchor?.isConnected ? anchor : container?.querySelector(".chip.sel") || container?.querySelector(".fg-head");
    if (!info || !target || innerWidth <= 600) { detail.style.top = ""; detail.style.maxHeight = ""; return; }
    const ir = info.getBoundingClientRect(), limit = innerHeight - 20 - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fbar")) || 0);   // 정보창 아래끝과 같은 선(현장 입력 모드는 아래 관리자 띠 높이만큼 위)
    let top = Math.min(Math.max(target.getBoundingClientRect().top, ir.top), Math.max(ir.top, ir.bottom - 40));
    const need = Math.min(detail.scrollHeight, 460);                                // 패널이 이만큼은 보여야 하므로 아래로 넘치면 위로 올림
    if (top + need > limit) top = Math.max(ir.top, limit - need);
    detail.style.top = top + "px"; detail.style.maxHeight = Math.max(160, limit - top) + "px";
  }
  // 휴대폰: 업장 상세를 건물 정보 시트와 같은 자리에 띄우고(건물 정보는 잠시 가림) 위에 [← 건물 정보]로 돌아간다.
  // 예전엔 건물 시트 위에 상세 상자가 따로 떠서 겹쳐 보였다(사용자 2026-12-09 "모바일에서 화면이 막 겹쳐 보이는데", "말한데로 진행").
  new MutationObserver(() => {
    const on = detail.style.display === "block";
    document.body.classList.toggle("dopen", on);
    if (on && !detail.querySelector(".fg-back")) {
      const bk = Object.assign(document.createElement("button"), { className: "fg-back", textContent: "← 건물 정보" });
      bk.onclick = () => detail.querySelector(".close")?.click();
      detail.prepend(bk);
    }
  }).observe(detail, { attributes: true, attributeFilter: ["style"], childList: true });
  function showDetail(z) {
    anchor = null;
    if (!z) { detail.style.display = "none"; detail.innerHTML = ""; return; }
    detail.style.setProperty("--c", GROUP_COLOR[z.g]);
    detail.innerHTML = detailHTML(z, cur.b) + (admin ? admin.extra(z, cur.b) : ""); detail.style.display = "block"; placeDetail(); renderHours(detail);
    admin?.bind(detail, z, cur.b);
    detail.querySelector(".close").onclick = () => { selZ = null; render(cur.b, cur.i); };
  }
  function facHTML(fac) {
    return `<div class="fg-sub">공공기관 개방시설 ${fac.length}곳 ${tag("o")}</div>` + fac.map((f) =>
      `<div class="fg-fac" title="${esc(f.note || "")}"><b>${esc(f.t)}</b> <span>${esc(f.o)}</span><small>${[f.time, f.fee, f.cap ? `${f.cap}명` : null, f.tel].filter(Boolean).map(esc).join(" · ")}</small></div>`).join("");
  }

  function floorsOf(b) { return Math.max(1, b.floors || Math.round(b.h / 3.3)); }

  // ---- 패널 HTML ----
  function panelHTML(b) {
    const hos = b.apt?.fl || {}, topHo = Math.max(0, ...Object.keys(hos).map(Number));
    const taken = new Set((b.biz || []).flatMap((z) => (z.ho || []).flatMap((h) => (h.includes("-") ? [h, h.split("-")[0]] : [h])))),   // '404-1' 처럼 쪼갠 호수는 앞 번호(404호)에 업장이 있는 것으로 본다
      hubHo = (b.hub?.ho || []);       // 업장과 이어진 호수 / 대장의 전체 호수
    const bizF = [...(b.biz || []).map((z) => z.f), ...hubHo.map((r) => r[0])].filter((f) => f != null);           // 건물 층수 밖 층의 업장도 행으로 보여 준다(층 정보가 건물 데이터와 어긋나도 업장이 사라지지 않게)
    const nF = Math.max(floorsOf(b), topHo, ...bizF), byFloor = new Map(), unknown = [];
    for (const z of b.biz || []) (z.f == null ? unknown : (byFloor.get(z.f) || byFloor.set(z.f, []).get(z.f))).push(z);
    const rows = [];
    for (let f = nF; f >= 1; f--) rows.push(f);
    for (let f = 1; f <= Math.max(b.under || 0, ...bizF.map((f) => -f)); f++) rows.push(-f);
    const chip = (z) => `<span class="chip${z === selZ ? " sel" : ""}" data-k="${(b.biz || []).indexOf(z)}" style="--c:${GROUP_COLOR[z.g]}">${iconSVG(z.g)}${solo(b) ? "" : `<small class="chip-ho${z.ho?.length ? "" : " none"}">${z.ho?.length ? esc(z.ho.join("·")) + "호" : "호수 모름"}</small>`}${esc(z.n)}</span>`;   // 호수 앞, 상호 뒤 — '502호 미확인' 과 같은 형식. 호수를 모르면 '호수 모름'(추정하지 않음. 예전 '???호'는 오류처럼 보였다 — 사용자 2026-12-03 "작은 오류 고치고")
    let h = `<div class="fg-head"><b>층별 안내</b></div>`;
    if (!(b.biz || []).length && !(b.fac || []).length && !topHo) return h + `<div class="fg-sub">등록된 업장 정보 없음 <small>(${nF}층 건물)</small></div>`;
    const keys = [...new Set([...(b.biz || []).flatMap((z) => [z.s, ...(z.l ? ["l"] : z.e ? ["e"] : [])]), ...((b.fac || []).length ? ["o"] : []), ...(b.biz || []).map((z) => z.fs), ...((b.biz || []).some((z) => z.hr) ? ["m"] : []), ...(hubHo.some((r) => !taken.has(r[1])) ? ["h"] : [])])].filter(Boolean);
    h += `<div class="fg-floors">` + rows.map((f) => {
      const list = (byFloor.get(f) || []).sort((a, c) => (+(a.ho?.[0] ?? 1e9) - +(c.ho?.[0] ?? 1e9)) || a.n.localeCompare(c.n)), ho = hos[f] || [];   // 호수 있는 업장은 호수 순
      const vac = hubHo.filter((r) => r[0] === f && !taken.has(r[1]));
      const items = list.map(chip).join("") + ho.map((x) => `<span class="ho">${esc(x)}호</span>`).join("") +
        vac.map((r) => `<span class="ho vac" data-vf="${f}" data-vho="${esc(r[1])}" title="건축물대장에 있는 호수. 어떤 업장이 있는지, 비었는지는 자료로 알 수 없음">${dotted("h", false)}${esc(r[1])}호 <small>미확인</small></span>`).join("");
      return `<div class="fg-row${f === activeFloor ? " on" : ""}" data-f="${f}"><span class="fg-f">${floorName(f)}</span>
        <span class="fg-l">${items || '<i class="fg-empty">-</i>'}</span>${ho.length ? `<span class="fg-n">${ho.length}세대</span>` : ""}</div>`;
    }).join("") + `</div>`;
    if (unknown.length) {
      const groups = {};
      for (const z of unknown) (groups[z.g] ||= []).push(z);
      h += `<div class="fg-unk"><div class="fg-sub">층 정보 없음 ${unknown.length}곳</div>` +
        Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([g, zs]) =>
          `<div class="fg-g">${iconSVG(g, GROUP_COLOR[g])}${esc(g)} ${zs.length}</div><div class="fg-l">${zs.map(chip).join("")}</div>`).join("") + `</div>`;
    }
    if ((b.fac || []).length) h += facHTML(b.fac);
    return h + (keys.length ? legendHTML(keys) : "");
  }

  let cur = null;                                  // 지금 보여 주는 건물 { b, i } (상세 패널 닫기에서 다시 그리기용)
  function render(b, i) {
    cur = { b, i };
    container.innerHTML = panelHTML(b);
    const info = container.closest("#info"); if (info) info.onscroll = placeDetail;
    showDetail(selZ && (b.biz || []).includes(selZ) ? selZ : null);
    container.querySelector(".chip.sel")?.scrollIntoView({ block: "nearest" });
    container.querySelectorAll(".fg-row").forEach((el) => { el.onclick = () => { activeFloor = activeFloor === +el.dataset.f ? null : +el.dataset.f; render(b, i); }; });
    container.querySelectorAll(".chip").forEach((el) => { el.onclick = (e) => { e.stopPropagation(); selZ = b.biz[+el.dataset.k]; render(b, i); }; });
  }

  return {
    show(b, i, el) { container = el; selZ = null; activeFloor = null; render(b, i); },
    focus(b, i, el, z) {                       // 검색에서 업장 선택: 해당 업장 카드와 층 행 강조
      container = el; selZ = z;
      activeFloor = z.f ?? null;
      render(b, i);
    },
    /** 건물 정보창의 시설 줄(충전소 등)을 눌렀을 때: 업장 상세와 같은 왼쪽 패널에 시설 상세를 연다. paint 는 실시간 칸을 채우는 함수 */
    showFx(z, color, paint, anchorEl) {      // anchorEl: 누른 시설 줄. 패널이 그 줄 옆에서 열린다
      selZ = null; if (container && cur) render(cur.b, cur.i);
      anchor = anchorEl || null;
      detail.style.setProperty("--c", color);
      detail.innerHTML = `<button class="close" title="닫기">×</button><h3>${esc(z.nm)}</h3><div class="fg-cat"><span class="dot" style="background:${color}"></span>${esc(z.label)}</div>` +
        (z.k === "ev" && z.id ? `<div class="ev-live" data-st="${esc(z.id)}"></div>` : "") +
        z.a.map(([k, v]) => `<div class="fg-kv"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("") +
        `<div class="hist-src">출처 · ${esc(z.s)} · ${z.d ? esc(z.d) : "확인일 없음"}</div>`;
      detail.style.display = "block"; placeDetail(); paint?.(detail);
      detail.querySelector(".close").onclick = () => { detail.style.display = "none"; detail.innerHTML = ""; };
    },
    hide() { selZ = null; showDetail(null); if (container) container.innerHTML = ""; },
    /** 관리자 칸 켜기(현장 입력 모드만) */
    setAdmin(a) { admin = a; },
    /** 지금 건물을 다시 그린다(저장 직후). 같은 업장 상세를 계속 연다 */
    refresh(z) { if (!cur || !container) return; selZ = z && (cur.b.biz || []).includes(z) ? z : null; render(cur.b, cur.i); },
  };
}
