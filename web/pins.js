// 지도 위에 얹는 표시들: 시설 이름표, 시설 핀(건물에 안 붙은 시설), 충전소 "충전 2/5" 핀, 버스 정류소 핀, 달리는 버스. 왜: 건물 안내 말고도
// "근처에 뭐가 있나"(학교·공원·충전소·정류소)와 "지금 버스가 어디 있나"를 지도에서 바로 보게 한다. 화면 표시(HTML)라 3D 장면과 따로 매 프레임 위치만 맞춘다.
// 겹치면 하위 등급 이름표부터 숨기고 핀은 하나만 남기며(+숨은 개수), 건물에 가려진 것은 흐리게 한다. 선택한 건물의 노란 핀 옆에 겹친 표시를 쌓아 가리지 않게 한다.
// 바뀌는 정보: index.json 의 이름표·핀, data/live.json(충전소 위치), 버스 정류소·노선(bus.js), 실시간 충전·버스(live.js·bus.js).
// 쓰는 곳: main.js(만듦, 매 프레임 updateLabels·updatePins), live.js 의 변경 알림(repaintEv).
import * as THREE from "three";
import { esc } from "./floorguide.js";
import { loadBus, stopCard, startArrival, createBusPos } from "./bus.js";
import { FXK } from "./fxkinds.js";
import { fillPill, labelKind, iconSVG } from "./icons.js";

/** 표시가 건물에 가려졌는지 잰다. 눈에서 표시까지 곧은 선이 지나는 건물의 외곽선과 지붕 높이로 따진다(3D 도형을 뒤지는 것보다 훨씬 가볍다).
 *  한 표시는 CHECK_MS 마다 한 번만 다시 재고, 그사이에는 앞의 답을 쓴다 */
function createHides({ tiles, B, Y }) {
  const CELL = 60, CHECK_MS = 250; let grid = new Map(), stamp = -1; const key = (x, z) => x * 65536 + z;
  function rebuild() {
    grid = new Map();
    B.forEach((o) => { if (!o) return; const b = o.b; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, n] of b.polys[0][0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, -n); z1 = Math.max(z1, -n); }
      const q = { r: b.polys.map((p) => p[0]), top: Y(b.base) + b.h }; for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) { const k = key(x, z), l = grid.get(k); l ? l.push(q) : grid.set(k, [q]); } });
  }
  /** 선(눈 e → 표시 p)이 외곽선을 지나는 자리에서 지붕보다 낮으면 가려진 것 */
  function blocked(e, p) {
    const dx = p.x - e.x, dz = p.z - e.z, dy = p.y - e.y, L = Math.hypot(dx, dz), n = Math.ceil(L / (CELL / 3)), seen = new Set(); let last = null;
    for (let i = 0; i <= n; i++) {
      const k = key(Math.floor((e.x + dx * i / n) / CELL), Math.floor((e.z + dz * i / n) / CELL)); if (k === last) continue; last = k;
      for (const q of grid.get(k) || []) { if (seen.has(q)) continue; seen.add(q); if (Math.min(e.y, p.y) > q.top) continue;
        for (const r of q.r) for (let j = 0; j < r.length; j++) { const a = r[j], b = r[(j + 1) % r.length], ex = b[0] - a[0], ez = -b[1] + a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const ax = a[0] - e.x, az = -a[1] - e.z, t = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den; if (t > .001 && t < .995 && u >= 0 && u <= 1 && e.y + dy * t < q.top) return true; } }
    }
    return false;
  }
  return { test(m, p, e) {
    const now = performance.now(); if (now < (m.hideAt || 0)) return !!m.behind; m.hideAt = now + CHECK_MS * (.8 + .4 * Math.random());
    const st = tiles.loaded.data; if (st !== stamp) { stamp = st; rebuild(); }
    return blocked(e, p);
  } };
}

/** 이름표·핀·버스 표시를 만든다(충전소 위치·버스 정류소를 받는 동안 기다림). 건물 선택·이동은 ctx.select·ctx.search.pick 으로 한다 */
export async function createPins(ctx) {
  const { scene, camera, controls, index, Y, B, guide, live, catRow, goToBuilding, info } = ctx;
  const $ = (id) => document.getElementById(id);
  const evm = [];
  // ---------- 시설 라벨 (HTML 오버레이, 겹치면 하위 등급부터 숨김) ----------
  const labels = index.labels.map((l) => {
    const el = document.createElement("div");
    el.className = `lbl t${l.tier}`; fillPill(el, labelKind(l.name, l.tier), l.name);
    $("labels").appendChild(el);
    return { ...l, el, p: new THREE.Vector3(l.x, Y(l.h) + l.up, -l.n) };   // 건물에 붙은 이름표: h = 지반고, up = 건물 높이 + 3m(선택 핀과 같음). 안 붙은 것은 땅(up = 0) (scripts/labels.py attach)
  });
  for (const l of labels) { l.w = l.el.offsetWidth; l.ph = l.el.offsetHeight; }   // 숨기기 전에 크기 측정
  let showLabels = true;
  $("tLbl").onchange = (e) => { showLabels = e.target.checked; $("labels").style.display = showLabels ? "" : "none"; $("pins").style.display = showLabels ? "" : "none"; };
  const v3 = new THREE.Vector3(), placed = [];                 // placed: 이번 화면에 이미 놓은 이름표·핀의 네모(px). 이름표를 먼저 놓고 핀이 남은 자리를 쓴다
  const hides = createHides({ tiles: ctx.tiles, B, Y });
  function updateLabels() {
    placed.length = 0; if (!showLabels) return;
    const order = labels.map((l) => [l, camera.position.distanceTo(l.p)]).sort((a, b) => a[0].tier - b[0].tier || a[1] - b[1]);
    for (const [l, dist] of order) {
      v3.copy(l.p).project(camera);
      let show = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && dist < (l.tier === 1 ? 6000 : 1600);
      if (show) {
        const x = (v3.x + 1) / 2 * innerWidth - l.w / 2, y = (1 - v3.y) / 2 * innerHeight - l.ph - 10;
        const r = [x - 2, y - 2, x + l.w + 2, y + l.ph + 2];
        show = !placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
        if (show) { placed.push(r); fade(l, l.p); l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
      }
      l.el.style.display = show ? "" : "none";
    }
  }

  /** 건물 뒤에 가려진 표시는 흐리게. 왜: 벽을 뚫고 또렷하게 보이면 앞 건물에 붙은 것으로 읽힌다(사용자 2026-12-31 "네가 제시한 거 다 처리해") */
  function fade(m, p) { const h = hides.test(m, p, camera.position); if (h !== !!m.behind) { m.behind = h; m.el.classList.toggle("behind", h); } }

  // ---------- 시설 핀 (건물에 안 붙은 시설만) ----------
  const pinBox = $("pinbox");
  const pins = (index.pins || []).filter((z) => z.k !== "ev").map((z) => {      // 충전소는 아래 실시간 숫자 핀이 대신한다
    const el = document.createElement("div"); el.className = "pin"; fillPill(el, z.k === "site" && z.st === "p" ? "sitePlan" : z.k, z.t || FXK[z.k][0]);   // 공사 필지 핀은 "공사 중 · 용도" (scripts/scene/sites.py site_pin)
    el.onclick = () => showPin(z); $("pins").appendChild(el);
    return { z, el, p: new THREE.Vector3(z.x, Y(z.h) + 3, -z.n) };      // 땅 위 시설이라 땅 기준, 여유만 3m
  });
  let showSites = $("tSite").checked;                         // 공사 필지 핀은 설정의 '공사 필지'(바닥 빗금)와 함께 켜고 끈다
  $("tSite").addEventListener("change", (e) => { showSites = e.target.checked; });
  function showPin(z) {
    ctx.select(null); guide.hide(); closeStop();                 // 정류소 창에서 넘어오면 도착 정보 갱신을 멈춘다
    pinBox.style.setProperty("--c", z.k === "site" && z.st === "p" ? "#ffd43b" : FXK[z.k][1]);
    pinBox.innerHTML = `<button class="close" title="닫기">×</button><h3>${esc(z.nm)}</h3>${z.k === "ev" && z.id ? `<div class="ev-live" data-st="${esc(z.id)}"></div>` : ""}${z.a.map(([k, v]) => `<div class="fg-kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}<div class="hist-src">출처 · ${esc(z.s)} · ${z.d ? esc(z.d) : "확인일 없음"}</div>`;
    live.paint(pinBox);
    pinBox.style.display = "block"; pinBox.querySelector(".close").onclick = () => { pinBox.style.display = "none"; };
  }
  // 충전소 핀: 지도에 "충전 2/5"(사용 가능/전체)를 올린다. 누르면 그 충전소가 붙은 건물 정보창(없으면 핀 상세)이 열린다
  const liveSpots = await fetch("./data/live.json").then((r) => r.json()).then((j) => j.ev).catch(() => []);
  for (const z of liveSpots) {
    const el = document.createElement("div"); el.className = "pin evm"; fillPill(el, "ev", "충전소", true);
    el.onclick = () => (z.bid ? openEv(z) : ctx.pick({ p: z.pin }));
    $("pins").appendChild(el);
    const p = new THREE.Vector3(z.x, Y(z.h) + (z.up ?? 3), -z.n);   // 건물에 붙은 충전소는 그 건물 지붕 + 3m (scripts/scene/pinfit.py)
    evm.push({ z, el }); pins.push({ z: { k: "ev", bid: z.bid }, el, p });      // 필터·거리에 따른 보임 여부는 다른 핀과 같은 규칙
  }
  // 지도의 "충전 2/5"를 누르면 건물 정보의 충전소 줄을 눌렀을 때와 똑같이 연다(건물 선택 → 그 줄까지 스크롤 → 줄 옆에 충전기별 상태)
  async function openEv(z) {
    const my = ++ctx.nav.seq;
    const i = await goToBuilding(z.bid, true);
    if (i == null || my !== ctx.nav.seq) return;
    ctx.select(i);
    const k = (B[i].b.fx || []).findIndex((f) => f.k === "ev" && f.id === z.id);
    const row = k < 0 ? null : $("info").querySelector(`.fx-open[data-k="${k}"]`);
    if (row) { row.scrollIntoView({ block: "nearest" }); row.click(); }
  }
  evm.forEach((m) => paintEvMarker(m));                      // 실시간 값이 핀보다 먼저 도착했을 수 있다
  function paintEvMarker({ z, el }) {
    const t = live.pinText(z.id);
    el.querySelector(".tx").textContent = t ? t.text : "충전소"; el.dataset.st = t ? t.cls : ""; const m = pins.find((q) => q.el === el); if (m) m.w = 0;      // 글자가 바뀌면 폭을 다시 잰다
  }
  // 버스 정류소 핀(기준 정보, 가까이 갔을 때만) + 정류소 상세(도착 예정은 실시간, 노선표는 기준 정보)
  const bus = await loadBus();
  let stopArr = null;                                              // 열려 있는 정류소 도착 갱신을 멈추는 함수
  const closeStop = () => { stopArr?.(); stopArr = null; };
  function showStop(s) {
    ctx.select(null); guide.hide(); closeStop();
    pinBox.style.setProperty("--c", "#2f6fdb");
    pinBox.innerHTML = `<button class="close" title="닫기">×</button>${stopCard(s, bus.routes)}<div class="hist-src">출처 · 국토교통부 TAGO 버스정보 · 노선표는 기준 정보, 도착 예정은 실시간</div>`;
    pinBox.style.display = "block"; pinBox.querySelector(".close").onclick = () => { pinBox.style.display = "none"; closeStop(); };
    stopArr = startArrival(pinBox.querySelector(".bus-arr"), s, bus.routes);
  }
  const STOP_SEE_M = 600;                                          // 정류소 핀은 카메라에서 이 거리 안일 때만 보임: 58곳이 한꺼번에 뜨면 지도를 가림 (근거 없음: 설계 판단)
  for (const s of bus?.stops || []) {
    const el = document.createElement("div"); el.className = "pin bus"; fillPill(el, "bus", s.nm);
    el.onclick = () => showStop(s); $("pins").appendChild(el);
    pins.push({ z: { k: "bus" }, el, p: new THREE.Vector3(s.x, Y(s.h) + 6, -s.n), max: STOP_SEE_M });
  }
  // 달리는 버스 위치: "버스 위치"를 켠 동안만 2분마다 받아 지도에 노선 번호 핀으로 올린다
  // 버스 모양 아이콘(옆에서 본 차체·창문·바퀴)과 노선 번호. 멀리서도 버스로 알아보게 하려고 번호 글자만 쓰던 핀을 바꿈 (사용자 요청 2026-11-18)
  const BUS_SVG = `<svg viewBox="0 0 46 30" width="46" height="30" aria-hidden="true"><rect x="1.5" y="2" width="43" height="22" rx="5.5" fill="#f08c00" stroke="#5c3300" stroke-width="1.6"/>
    <rect x="6" y="6" width="7" height="8" rx="1.5" fill="#d0ebff"/><rect x="15" y="6" width="7" height="8" rx="1.5" fill="#d0ebff"/><rect x="24" y="6" width="7" height="8" rx="1.5" fill="#d0ebff"/>
    <path d="M34 6h6.5a2 2 0 0 1 2 2v6H34z" fill="#a5d8ff"/><rect x="1.5" y="17" width="43" height="3" fill="#5c3300" opacity=".35"/>
    <circle cx="12" cy="24.5" r="4" fill="#212529" stroke="#ced4da" stroke-width="1.4"/><circle cx="35" cy="24.5" r="4" fill="#212529" stroke="#ced4da" stroke-width="1.4"/></svg>`;
  const BUS_W = 50, BUS_H = 48;                                    // 버스 아이콘이 차지하는 화면 크기(px): 겹침 판정용
  const BUS_NEAR_M = 400;                                          // 버스가 이 거리 안에 구역 안 정류소가 있어야 지도에 올림. 정류소 간격이 수백 m 라 그 안쪽만 구역으로 본다 (근거 없음: 설계 판단)
  const busMarks = new Map();                                      // 차량번호 → {el, p}
  // 켜고 끄는 칩. 켜면 칩이 상태(불러오는 중·못 받음·N대 달리는 중)를 그대로 보여 주고, 아래에 버스 목록이 떠서 누르면 그 버스로 이동한다
  const BUS_TIP = "달리는 버스를 지도에 보여 줍니다(켜 둔 동안 2분마다 갱신)";
  const busChip = Object.assign(document.createElement("span"), { className: "buschip", innerHTML: `${iconSVG("bus", "#2f6fdb")}<span class="tx">버스 위치</span>`, title: BUS_TIP });
  const busTx = busChip.querySelector(".tx");
  let busPlaced = 0;
  function refreshBusChip() {
    const on = busPos.on;
    busChip.classList.toggle("on", on); busChip.classList.toggle("busy", on && busPos.loading); busChip.classList.toggle("fail", on && busPos.failed && !busPos.hasData);
    if (!on) { busTx.textContent = "버스 위치"; busChip.title = BUS_TIP; return; }
    const all = busPos.total();
    busTx.textContent = !busPos.hasData ? (busPos.failed ? "버스 위치 · 못 받았어요 (15초 뒤 다시)" : "버스 위치 · 불러오는 중… (몇 초 걸려요)")
      : busPlaced === 0 ? `버스 위치 · 이 지도 안엔 지금 없어요${all ? ` (지도 바깥 ${all}대)` : ""} · ${busPos.ago()}${busPos.loading ? " · 갱신 중…" : ""}`
      : `버스 ${busPlaced}대 달리는 중 · ${busPos.ago()}${busPos.loading ? " · 갱신 중…" : ""}`;
    busChip.title = `지금 달리는 버스 ${all}대 중 ${busPlaced}대가 이 지도 안에 있습니다.${all > busPlaced ? ` 나머지 ${all - busPlaced}대는 지도 바깥 도로를 달려서 표시하지 않았습니다.` : ""}`;
  }
  const busPos = createBusPos({ onChange: () => { drawBuses(); refreshBusChip(); } });
  busChip.onclick = () => busPos.set(!busPos.on);
  // 지도에 안 보이는 버스도 목록에서 눌러 찾아가게 한다: 그 버스 위로 카메라를 옮기고 아이콘이 몇 번 커졌다 작아진다
  function flyToBus(m) {
    const y = Y(m.h); controls.target.set(m.x, y, -m.n); camera.position.set(m.x - 60, y + 80, -m.n + 130); controls.update();
    m.el.classList.add("ping"); setTimeout(() => m.el.classList.remove("ping"), 2400);
  }
  function drawBusList() {
    const box = $("busList");
    if (!busPos.on || !busPos.hasData) { box.innerHTML = ""; return; }
    const all = busPos.total(), ms = [...busMarks.values()].sort((a, c) => String(a.no).localeCompare(String(c.no), "ko", { numeric: true }));
    box.innerHTML = ms.length
      ? `<div class="bl-h">달리는 버스 ${ms.length}대 · 눌러서 그 버스로 이동${all > ms.length ? ` · 지도 바깥 ${all - ms.length}대는 표시 안 함` : ""}</div>` + ms.map((m, k) => `<button data-k="${k}"><b>${esc(String(m.no))}번</b> ${esc(m.near)} 근처<span>보기 ›</span></button>`).join("")
      : `<div class="bl-h">지금 이 지도 안을 달리는 버스가 없어요${all ? ` (지도 바깥 ${all}대)` : ""}. 운행이 적은 시간대일 수 있어요.</div>`;
    box.querySelectorAll("button").forEach((el) => { el.onclick = () => flyToBus(ms[+el.dataset.k]); });
  }
  function drawBuses() {
    const list = busPos.buses(), seen = new Set();
    for (const b of list) {
      if (!bus) break;
      const [x, n] = bus.toXY(Number(b.lng), Number(b.lat)), key = b.veh || `${b.rid}${b.near}`;
      let near = null, best = BUS_NEAR_M;                           // 핀 높이는 가장 가까운 구역 안 정류소 높이로(멀리 떨어진 조각은 지면 높이를 못 잼). 가까운 정류소가 없으면 구역 밖
      for (const s of bus.stops) { const d = Math.hypot(s.x - x, s.n - n); if (d < best) { best = d; near = s; } }
      if (!near) continue;
      seen.add(key);
      let m = busMarks.get(key);
      if (!m) { m = { el: Object.assign(document.createElement("div"), { className: "bm", innerHTML: BUS_SVG + "<b></b>" }), p: new THREE.Vector3() }; $("pins").appendChild(m.el); busMarks.set(key, m); }
      Object.assign(m, { no: b.no, near: b.near, x, n, h: near.h });
      m.el.querySelector("b").textContent = b.no; m.el.title = `${b.no}번 · ${b.near} 지나는 중 (실시간)`; m.el.classList.toggle("late", busPos.late());
      m.p.set(x, Y(near.h) + 10, -n);
    }
    for (const [k, m] of busMarks) if (!seen.has(k)) { m.el.remove(); busMarks.delete(k); }
    busPlaced = seen.size; drawBusList();
  }
  catRow("실시간").appendChild(busChip);
  const pv = new THREE.Vector3();
  function updatePins() {
    info.updateSelPin();
    // 버스 핀: 같은 자리(터미널 대기 등)의 버스가 겹쳐 한 대처럼 보이지 않게 옆으로 펼치고, 화면 안에 실제로 그려진 대수만 센다
    let shown = 0; const spots = [];
    for (const { p, el } of busMarks.values()) {
      pv.copy(p).project(camera);
      let sx = (pv.x + 1) / 2 * innerWidth; const sy = (1 - pv.y) / 2 * innerHeight, sx0 = sx;
      let show = showLabels && pv.z < 1;
      if (show) {
        for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { sx = sx0 + k * BUS_W; if (!spots.some((q) => Math.abs(q[0] - sx) < BUS_W && Math.abs(q[1] - sy) < BUS_H)) break; }
        spots.push([sx, sy]);
        show = sx > BUS_W / 2 && sx < innerWidth - BUS_W / 2 && sy > BUS_H && sy < innerHeight;        // 아이콘이 핀 위로 그려지므로 위쪽은 아이콘 높이만큼 여유
      }
      if (show) { shown++; el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`; }
      el.style.display = show ? "" : "none";
    }
    // 겹치면 하나만 남긴다: 가려지지 않은 것, 가까운 것 먼저. 방금 보이던 핀은 조금 봐줘서 카메라를 움직일 때 깜빡이지 않게 한다. 숨은 개수는 남은 핀에 "+N" 으로 적는다
    const on = [], sid = info.sel.on ? B[ctx.selected]?.b.id : null, zoom = ctx.paint.filterFx;
    for (const m of pins) {
      const { z, el, p, max } = m, d = camera.position.distanceTo(p);
      pv.copy(p).project(camera);
      const ok = showLabels && (z.k !== "site" || showSites) && (zoom ? z.k === zoom : true) && pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05 && (zoom || d < (max || 1500));   // 필터를 켜면 그 종류 핀은 멀리서도 보임
      if (!ok) { m.vis = false; el.style.display = "none"; continue; }
      m.sx = (pv.x + 1) / 2 * innerWidth; m.sy = (1 - pv.y) / 2 * innerHeight; fade(m, p);
      m.rank = d * (m.vis ? 0.75 : 1) + (m.behind ? 1e4 : 0) - (sid && z.bid === sid ? 1e6 : 0); on.push(m);
    }
    on.sort((a, b) => a.rank - b.rank); const kept = [];
    for (const m of on) {
      const { el } = m; if (!m.w) { el.style.display = ""; m.w = el.offsetWidth || 60; m.h = el.offsetHeight; }
      const r = [m.sx - m.w / 2 - 2, m.sy - m.h - 11, m.sx + m.w / 2 + 2, m.sy - 7], hit = (q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1];
      const beside = info.sel.on && nearSel(m, sid), over = beside ? null : kept.find((k) => hit(k.r));      // 고른 건물의 노란 핀 옆 표시는 아래 stackBesidePin 이 따로 쌓는다
      m.vis = !over && (beside || !placed.some(hit)); m.more = 0; if (over) over.m.more++;
      el.style.display = m.vis ? "" : "none";
      if (m.vis) { if (!beside) kept.push({ r, m }); el.style.transform = `translate(${m.sx.toFixed(1)}px, ${m.sy.toFixed(1)}px) translate(-50%, -100%)`; }
    }
    for (const m of on) if (m.vis && m.more !== (m.said || 0)) { m.said = m.more; const tx = m.el.querySelector(".tx"); if (m.more) tx.dataset.more = `+${m.more}`; else delete tx.dataset.more; m.w = 0; }
    if (info.sel.on) stackBesidePin();
  }
  // 선택한 건물의 노란 핀과 겹치는 표시(그 건물의 충전 표시, 핀 근처의 다른 핀)는 노란 핀 오른쪽 옆으로 옮긴다.
  // 첫 칸은 노란 핀 아랫선에 맞추고 더 있으면 위로 쌓는다. 노란 핀 아래는 건물이라 내려가지 않는다 (사용자 결정 2026-11-18)
  const PIN_HALF_W = 13, PIN_GAP = 6, STACK_NEAR_X = 60, STACK_NEAR_UP = 50, STACK_NEAR_DOWN = 40;   // 노란 핀 폭 26px 의 절반, 칸 사이 여백, 근처로 보는 범위: 화면 크기 1280×800 에서 보고 정한 값(근거 없음: 설계 판단)
  const nearSel = (m, sid) => (m.z.k === "ev" && m.z.bid === sid) || (Math.abs(m.sx - info.sel.x) < STACK_NEAR_X && m.sy > info.sel.y - STACK_NEAR_UP && m.sy < info.sel.y + STACK_NEAR_DOWN);
  function stackBesidePin() {
    const sid = B[ctx.selected]?.b.id;
    const near = pins.filter((m) => m.vis && nearSel(m, sid));
    near.sort((a, b) => (b.z.bid === sid) - (a.z.bid === sid) || Math.abs(a.sx - info.sel.x) - Math.abs(b.sx - info.sel.x));
    let y = info.sel.y;
    for (const m of near) {
      m.el.style.transform = `translate(${(info.sel.x + PIN_HALF_W + PIN_GAP).toFixed(1)}px, ${y.toFixed(1)}px) translate(0, -100%)`;
      y -= (m.el.offsetHeight || 20) + 3;
    }
  }
  return { stops: bus?.stops || [], pins, labels, updateLabels, updatePins, showPin, repaintEv: () => { for (const m of evm) paintEvMarker(m); } };
}
