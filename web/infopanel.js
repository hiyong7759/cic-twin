// 건물 선택과 정보창. 왜: 지도에서 건물을 누르면(또는 검색·주소 링크로 가면) 그 건물의 주소·용도·층수·높이·허가 이력·시설·실거래를 한 창에 보여 주고,
// 지붕 위에 노란 핀과 외곽선을 세워 "어느 건물을 보고 있는지" 화면 밖에서도 알게 한다. 선택은 건물 색을 바꾸지 않는다(업종 필터 색과 섞이지 않게).
// 바뀌는 정보: 선택한 건물 번호(ctx.selected)와 주소창의 #b=<건물id>. 건물 자료는 조각 파일, 실시간 충전 상태는 live.js.
// 쓰는 곳: main.js(만듦), search.js·pins.js(select 를 부름), tiles.js(선택 건물이 든 조각은 내리지 않음).
import * as THREE from "three";
import { esc } from "./floorguide.js";
import { tradeLineHTML } from "./realtrade.js";
import { KIND } from "./building-tex.js";
import { FXK } from "./fxkinds.js";

/** 정보창·선택 핀·건물 클릭 선택을 만든다 */
export function createInfoPanel(ctx) {
  const { scene, camera, canvas, index, Y, B, bgroup, pickables, paintBuilding, guide, trade, live } = ctx;
  const $ = (id) => document.getElementById(id);
  const rtTo = () => { const t = index.sites?.rt?.to || ""; return t.length === 6 ? `${t.slice(0, 4)}-${t.slice(4)}` : t; };

  // 선택 표시: 건물 색을 바꾸지 않고 지붕 위에 핀을 세운다(필터 색과 섞이지 않게)
  const selPin = Object.assign(document.createElement("div"), { className: "selpin", innerHTML: "<i></i>" });
  selPin.style.display = "none"; $("pins").appendChild(selPin);
  let selPos = null, selLine = null, selX = 0, selY = 0;
  function setSelPin(i) {
    if (selLine) { scene.remove(selLine); selLine.geometry.dispose(); selLine.material.dispose(); selLine = null; }
    const b = i == null ? null : B[i]?.b;
    if (!b) { selPos = null; selPin.style.display = "none"; return; }
    const [cx, cn] = b.c;                                          // 건물 대표점(외곽선 안쪽 가장 깊은 점): 이름표·충전소 핀과 같은 곳을 가리킨다 (scripts/scene/pinfit.py)
    selPos = new THREE.Vector3(cx, Y(b.base) + b.h + 3, -cn);
    // 핀이 화면 밖(가까이서 본 고층)일 때도 보이도록 건물 외곽선(바닥·지붕·세로 모서리)을 노란 선으로 그린다
    const pts = [], y0 = Y(b.base) + 0.3, y1 = Y(b.base) + b.h;
    const rg = b.polys[0][0];
    for (let k = 0; k < rg.length; k++) {
      const [ax, an] = rg[k], [bx, bn] = rg[(k + 1) % rg.length];
      pts.push(ax, y0, -an, bx, y0, -bn, ax, y1, -an, bx, y1, -bn, ax, y0, -an, ax, y1, -an);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    selLine = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd43b, depthTest: false, transparent: true, opacity: 0.95 }));
    selLine.renderOrder = 10; selLine.frustumCulled = false; scene.add(selLine);
  }
  function select(i) {
    ctx.nav.seq++;                                                // 사람이 직접 고르거나 닫으면 기다리던 이동은 취소
    const prev = ctx.selected; ctx.selected = i; trade.close(); setSelPin(i);
    if (i != null) { const pb = $("pinbox"); if (pb.style.display === "block") pb.querySelector(".close").click(); }   // 건물 정보와 같은 칸을 쓰므로 먼저 닫는다
    if (prev != null) paintBuilding(prev);
    if (i == null) { guide.hide(); $("info").style.display = "none"; history.replaceState(null, "", location.pathname + location.search); ctx.updateViewOffset(); ctx.onPick?.(null); ctx.onSelect?.(null); return; }
    paintBuilding(i);
    const b = B[i].b;
    history.replaceState(null, "", `${location.search}#b=${encodeURIComponent(b.id)}`);
    $("info").innerHTML = `<button class="close" title="닫기">×</button><h3>${esc(b.name || b.addr || "건물")}</h3><dl>
      <dt>주소</dt><dd>${esc(b.addr || "-")}</dd>
      ${b.reg ? `<dt>용도</dt><dd>${esc(b.reg.detail && b.reg.detail !== b.reg.main ? `${b.reg.main} · ${b.reg.detail}` : b.reg.main)}</dd>`
        : `<dt>용도${b.apt ? "" : "(추정)"}</dt><dd>${KIND[B[i].kind].label}</dd>`}
      ${b.apt ? `<dt>세대</dt><dd>${b.apt.u}세대 <small>(전용 ${Object.entries(b.apt.t).map(([a, n]) => `${esc(a)}㎡ ${esc(n)}`).join(" · ")})</small></dd>` : ""}
      ${b.reg?.approved ? `<dt>사용승인</dt><dd>${esc(b.reg.approved)}</dd>` : ""}
      ${+b.reg?.total ? `<dt>연면적</dt><dd>${Math.round(+b.reg.total).toLocaleString()} ㎡</dd>` : ""}
      ${b.reg?.strct ? `<dt>구조</dt><dd>${esc(b.reg.strct)}</dd>` : ""}
      <dt>지상층수</dt><dd>${b.floors ? b.floors + "층" : "-"}</dd>
      <dt>지하층수</dt><dd>${b.under}층</dd>
      <dt>높이</dt><dd>${b.h.toFixed(1)} m</dd>
      <dt>높이 출처</dt><dd>${esc(b.hsrc)}</dd>
      <dt>지반고</dt><dd>${b.base.toFixed(1)} m</dd></dl>${historyHTML(b)}${facHTML(b)}${tradeLineHTML(b, rtTo())}<div id="fg"></div>`;
    trade.bind(b);
    live.paint($("info"));
    $("info").querySelectorAll(".fx-open").forEach((el) => { const z = b.fx[+el.dataset.k]; el.onclick = () => guide.showFx({ ...z, label: FXK[z.k][0] }, FXK[z.k][1], (r) => live.paint(r), el); });
    $("info").style.display = "block";
    guide.show(b, i, $("fg"));
    $("info").querySelector(".close").onclick = () => select(null);
    ctx.updateViewOffset();
    ctx.onPick?.(b);                                              // 제보 단추(report.js)
    ctx.onSelect?.(b, i);                                         // 현장 입력 모드(field-mode.js)가 정보창 대신 입력 시트를 연다
  }
  // 충전소는 정보창에 한 줄 요약만 두고, 누르면 업장 상세와 같은 왼쪽 공통 패널에 충전기별 상태를 연다
  const fxItem = (z, k) => z.k === "ev" && z.id
    ? `<div class="hist-row fx-open" data-k="${k}" title="눌러서 충전기별 상태 보기"><b style="color:${FXK[z.k][1]}">${FXK[z.k][0]}</b> ${esc(z.nm)} <span class="ev-sum" data-st="${esc(z.id)}"></span><span class="fx-go">충전기별 상태 ›</span>
      <small class="fx-src">출처 · ${esc(z.s)} · ${z.d ? esc(z.d) : "확인일 없음"}</small></div>`
    : `<div class="hist-row"><b style="color:${FXK[z.k][1]}">${FXK[z.k][0]}</b> ${esc(z.nm)}
      ${z.a.map(([k, v]) => `<small>${esc(k)} · ${esc(v)}</small>`).join("")}<small class="fx-src">출처 · ${esc(z.s)} · ${z.d ? esc(z.d) : "확인일 없음"}</small></div>`;
  function facHTML(b) { return b.fx?.length ? `<div class="hist"><h4 class="fx-h">시설</h4>${b.fx.map((z, k) => fxItem(z, k)).join("")}</div>` : ""; }
  // 건물 이력 칸: 건축인허가(허가·착공·사용승인)를 허가일 최신순으로. 자료가 있는 줄만 보이고, 출처·자료 생성일은 칸 끝에 한 번 (docs/data-plan.md W3)
  function historyHTML(b) {
    if (!b.pms?.length) return "";
    const ps = index.src.p;
    const rows = b.pms.map((r) => `<div class="hist-row"><b>${esc(r.pms)}</b> 허가${r.k ? ` · ${esc(r.k)}` : ""}${r.p ? ` · ${esc(r.p)}` : ""}${r.a ? ` · ${Math.round(r.a).toLocaleString()}㎡` : ""}
        <small>${r.use ? `사용승인 ${esc(r.use)}` : r.st ? `착공 ${esc(r.st)} · 사용승인 전` : r.stp ? `착공 예정 ${esc(r.stp)}` : "착공 기록 없음"}${r.use && r.st ? ` · 착공 ${esc(r.st)}` : ""}</small></div>`).join("");
    return `<div class="hist"><h4>건물 이력</h4>${rows}<div class="hist-src"><i class="sdot" style="--c:#fab005"></i>${esc(ps.n)} · ${esc(ps.note)}</div></div>`;
  }
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let down = null;
  canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (ctx.exporting || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;   // 내보내는 동안은 건물이 장면에서 잠시 빠져 있어 고르지 않는다
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = bgroup.visible ? ray.intersectObjects(pickables)[0] : null;                 // "건물"을 꺼 두었으면 보이지 않는 건물을 고르지 않는다
    if (!hit) return select(null);
    const R = hit.object.userData.L.ranges, v = hit.faceIndex * 3;
    let lo = 0, hi = R.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (R[m].start <= v) lo = m; else hi = m - 1; }
    select(R[lo].i);
  });
  /** 매 프레임: 선택 핀을 화면 좌표로 옮기고 화면 밖이면 숨긴다 */
  const pv = new THREE.Vector3();
  function updateSelPin() {
    if (!selPos) return;
    pv.copy(selPos).project(camera);
    const ok = pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05;
    selPin.style.display = ok ? "" : "none";
    if (ok) { selX = (pv.x + 1) / 2 * innerWidth; selY = (1 - pv.y) / 2 * innerHeight; selPin.style.transform = `translate(${selX.toFixed(1)}px, ${selY.toFixed(1)}px) translate(-50%, -100%)`; }
  }
  /** 선택 핀의 지금 상태(다른 핀이 겹치지 않게 피할 때 읽는다) */
  const sel = { get on() { return selPos != null && selPin.style.display !== "none"; }, get x() { return selX; }, get y() { return selY; } };
  return { select, updateSelPin, sel };
}
