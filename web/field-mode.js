// 현장 입력 모드. 왜: 운영자가 걸어 다니며 휴대폰으로 건물(위치)을 누르고 업장마다 영업 상태·층·호를 눌러 고르거나 새 업장을 더해,
// 공개 자료(몇 달 늦고 층·호가 빈 곳이 많음)를 그 자리에서 고치게 한다(사용자 2026-12-08, 시안 docs/field-entry-sian.html 승인 "화면이랑 저장 기능 만들어").
// 들어오는 길: /field(Cloudflare Access 가 소유자 메일만 통과, 30일 유지) → /?field=1. 저장은 /api/field/*(워커가 Access 서명을 다시 확인).
// 바뀌는 정보: 지도 조각의 건물·업장(b.biz), 이미 입력한 기록(/api/field/records), 휴대폰 위치(GPS — 화면 표시만, 저장 안 함).
// 화면은 글자(esc)로만 그린다. 쓰는 곳: main.js(주소에 ?field 가 있을 때만 불러옴).
import * as THREE from "three";
import { esc, GROUP_COLOR } from "./floorguide.js";
import { toPublic, shopKey } from "./onsite.js";

const ST = [["open", "영업중"], ["paused", "휴업·공사"], ["closed", "폐업·없음"], ["renamed", "이름 바뀜"]];
const GROUPS = Object.keys(GROUP_COLOR);
const fl = (f) => (f < 0 ? `B${-f}` : `${f}층`);
const mmdd = (d) => (d || "").slice(5).replace("-", ".");

export async function createFieldMode(ctx, onsite) {
  const { camera, controls, B } = ctx;
  const $ = (id) => document.getElementById(id);
  const api = (p, body) => fetch(p, body === undefined ? { cache: "no-store", redirect: "manual" }
    : { method: "POST", redirect: "manual", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  const bar = Object.assign(document.createElement("div"), { id: "fbar" });
  const sheet = Object.assign(document.createElement("div"), { id: "fsheet" });
  const toast = Object.assign(document.createElement("div"), { id: "ftoast" });
  document.body.append(bar, sheet, toast);
  document.body.classList.add("field");
  document.documentElement.style.setProperty("--fbar", "56px");   // 아래 관리자 띠 높이: 업장 상세가 그 밑으로 들어가지 않게(floorguide.js)
  const say = (t, bad) => { toast.textContent = t; toast.className = bad ? "bad on" : "on"; clearTimeout(say.t); say.t = setTimeout(() => (toast.className = ""), 2200); };

  // 로그인 확인: Access 를 거치지 않았으면 302(로그인 화면)로 가므로 opaqueredirect 가 된다
  const me = await api("/api/field/me").catch(() => null);
  if (!me || !me.ok) {
    bar.innerHTML = `<b>현장 입력</b><span>로그인이 필요합니다</span><a class="fbtn" href="/field">로그인</a>`;
    return null;
  }
  const myNo = (await me.json().catch(() => ({}))).by;
  let recs = [], reps = [];
  async function reload() {
    const r = await api("/api/field/records").catch(() => null);
    if (r?.ok) { recs = (await r.json()).items || []; onsite.set(toPublic(recs)); }
    const p = await api("/api/field/reports").catch(() => null); if (p?.ok) reps = (await p.json()).items || [];
    drawBar();
  }

  // ---- 층 모르는 업장이 많은 건물 목록 ----
  // 왜: 업장 열 곳 중 넷은 층을 모르고 공개 자료로는 채울 수 없다(docs/interior-info-survey.md). 앞의 20동에 그 셋 중 하나가 몰려 있어, 어디부터 가면 되는지 보여 준다(사용자 2026-12-31 "나머지 다 하고").
  // 바뀌는 정보: data/floor_todo.json(배포 묶음을 만들 때 scripts/package_web.py 가 만듦) − 이미 층을 넣거나 폐업으로 적은 업장. 파일이 없으면 단추를 숨긴다
  const todo = await fetch("./data/floor_todo.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let todoNear = false;
  function todoLeft() {
    const done = new Set(toPublic(recs).filter((r) => r.n && (r.f != null || r.st === "closed")).map((r) => shopKey(r.a, r.n, r.c)));
    return (todo || []).map(([id, name, addr, all, miss]) => ({ id, name, addr, all, n: miss.filter(([n, c]) => !done.has(shopKey(addr, n, c))).length })).filter((b) => b.n && ctx.search.loc[b.id]);
  }
  function showTodo() {
    cur = null;
    const dist = (b) => { const [x, n] = ctx.search.loc[b.id]; return Math.hypot(x - mePos.x, n - mePos.n); };
    const near = todoNear && mePos, left = todoLeft(), list = near ? left.map((b) => ({ ...b, d: dist(b) })).sort((p, q) => p.d - q.d) : left.sort((p, q) => q.n - p.n);
    sheet.classList.remove("form");
    sheet.innerHTML = `<button class="fx" title="닫기">×</button><h3>층 모르는 업장 <small>${left.reduce((a, b) => a + b.n, 0).toLocaleString()}곳 · 건물 ${left.length}동</small></h3>
      <div class="fchips"><span class="fchip${near ? "" : " on"}" data-o="n">많은 순</span><span class="fchip${near ? " on" : ""}" data-o="d">가까운 순</span></div>
      ${list.slice(0, 60).map((b) => `<div class="frow" data-b="${esc(b.id)}"><div class="fn">${esc(b.name || b.addr)}<small>${b.name && b.addr !== b.id ? esc(b.addr) + " · " : ""}업장 ${b.all}곳 중${b.d != null ? ` · ${Math.round(b.d).toLocaleString()}m` : ""}</small></div><span class="fst q">${b.n}곳 모름</span></div>`).join("") || `<div class="fsub">남은 곳이 없습니다</div>`}`;
    sheet.style.display = "block"; sheet.scrollTop = 0; place();
    sheet.querySelector(".fx").onclick = () => (sheet.style.display = "none");
    sheet.querySelectorAll("[data-o]").forEach((el) => { el.onclick = () => { todoNear = el.dataset.o === "d"; if (todoNear && !mePos) { todoNear = false; return say("내 위치를 아직 모릅니다 (위치 권한 허용 필요)", true); } showTodo(); }; });
    sheet.querySelectorAll("[data-b]").forEach((el) => { el.onclick = async () => { const my = ++ctx.nav.seq, i = await ctx.goToBuilding(el.dataset.b); if (i != null && my === ctx.nav.seq) ctx.select(i); }; });
  }

  // ---- 이용자 제보: 읽고 [반영] 하거나 [버리기]. 반영한 것은 '이용자 제보' 출처로 지도에 나오고, 입력 기록에서 되돌릴 수 있다 ----
  const addrOf = async (id) => { const [x, n] = ctx.search.loc[id], i = await ctx.tiles.whenBuilding(id, x, n), o = i == null ? null : B[i]?.b; return o && (o.addr || o.id); };
  function showReports() {
    cur = null; sheet.classList.remove("form");
    const T = { closed: "폐업·없어짐", floor: "층·호가 다름", renamed: "이름이 바뀜", add: "빠진 가게", etc: "그 밖의 내용" };
    const what = ({ kind, rec: r }) => [T[kind], r.nn && (r.n ? `→ ${r.nn}` : ""), r.f != null && fl(r.f), r.ho && `${r.ho}호`, r.n && r.c && `업종 ${r.c}`, r.g].filter(Boolean).join(" · ");
    sheet.innerHTML = `<button class="fx" title="닫기">×</button><h3>이용자 제보 <small>${reps.length}건</small></h3>${reps.length > 9 ? `<button class="fbtn g sm" data-all>모두 버리기</button>` : ""}
      ${reps.map((p) => `<div class="frow off rep"><div class="fn" data-go="${esc(p.rec.bid)}">${esc(p.rec.n || p.rec.nn || "건물 정보")}<small>${esc(what(p))}</small><small>${esc(mmdd(p.d))}${p.rec.a !== p.rec.bid ? ` · ${esc(p.rec.a)}` : ""}</small>${p.m ? `<small class="rm">${esc(p.m)}</small>` : ""}</div>
        ${p.kind === "etc" ? `<button class="fbtn g sm" data-rep="${esc(p.id)}">확인함</button>` : `<button class="fbtn sm" data-rep="${esc(p.id)}" data-ok disabled>확인 중</button><button class="fbtn g sm" data-rep="${esc(p.id)}">버리기</button>`}</div>`).join("") || `<div class="fsub">들어온 제보가 없습니다</div>`}`;
    sheet.style.display = "block"; place();
    sheet.querySelector(".fx").onclick = () => (sheet.style.display = "none");
    const all = sheet.querySelector("[data-all]");                      // 지우면 되돌릴 수 없어 두 번 눌러야 한다
    if (all) all.onclick = async () => { if (!all.dataset.sure) { all.dataset.sure = 1; all.textContent = `정말 ${reps.length}건을 모두 버릴까요?`; return; } const r = await api("/api/field/report", { all: true, ok: false }).catch(() => null); if (!r?.ok) return say("처리하지 못했습니다. 다시 눌러 주세요", true); await reload(); showReports(); };
    // 제보의 주소와 건물이 실제로 맞을 때만 [반영] 을 켠다. 다르면 눌러 본 건물과 바뀌는 건물이 달라진다
    sheet.querySelectorAll("[data-ok]").forEach(async (el) => { const { rec: q } = reps.find((x) => x.id === el.dataset.rep), ok = Object.hasOwn(ctx.search.loc, q.bid) && (await addrOf(q.bid)) === q.a; el.disabled = !ok; el.textContent = ok ? "반영" : "주소 안 맞음"; });
    sheet.querySelectorAll("[data-go]").forEach((el) => { el.onclick = async () => { const my = ++ctx.nav.seq, i = await ctx.goToBuilding(el.dataset.go); if (i != null && my === ctx.nav.seq) ctx.select(i); else if (i == null) say("지도에서 그 건물을 찾지 못했습니다", true); }; });
    sheet.querySelectorAll("[data-rep]").forEach((el) => { el.onclick = async () => {
      el.disabled = true; const ok = "ok" in el.dataset, p = reps.find((x) => x.id === el.dataset.rep), r = await api("/api/field/report", { id: p.id, ok }).catch(() => null);
      if (!r?.ok) { el.disabled = false; return say(r?.status === 409 ? "이미 폐업으로 적은 업장입니다" : "처리하지 못했습니다. 다시 눌러 주세요", true); }
      await reload(); for (const o of B) if (o && (o.b.addr || o.b.id) === p.rec.a) { onsite.patch(o.b); o.groups = new Set((o.b.biz || []).map((x) => x.g)); }
      say(ok ? "지도에 반영했습니다" : "제보를 지웠습니다"); showReports();
    }; });
  }

  // ---- 내 위치(GPS): 화면에 파란 점만. 저장하지 않는다 ----
  const ll = await fetch("./data/bus.json").then((r) => r.json()).then((j) => j.ll).catch(() => null);
  const dot = Object.assign(document.createElement("div"), { className: "fme" });
  dot.style.display = "none"; ($("pins") || document.body).append(dot);   // 화면 밖으로 나가도 페이지 폭을 늘리지 않게 잘리는 판(#pins) 안에 둔다
  let mePos = null, follow = false;
  if (ll && navigator.geolocation) {
    navigator.geolocation.watchPosition((p) => {
      const x = ll.x0 + (p.coords.longitude - ll.lng0) * ll.kx, n = ll.n0 + (p.coords.latitude - ll.lat0) * ll.ky;
      mePos = { x, n, acc: p.coords.accuracy };
      if (follow) { follow = false; goTo(x, n); }
    }, () => { mePos = null; }, { enableHighAccuracy: true, maximumAge: 10000 });
  }
  const v3 = new THREE.Vector3();
  (function loop() {
    if (mePos && Math.abs(mePos.x) < 6000 && Math.abs(mePos.n) < 6000) {
      v3.set(mePos.x, (window.__v?.groundAt?.(mePos.x, -mePos.n) ?? 0) + 2, -mePos.n).project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
      dot.style.display = vis ? "block" : "none";
      if (vis) dot.style.transform = `translate(${(v3.x + 1) / 2 * innerWidth - 9}px, ${(1 - v3.y) / 2 * innerHeight - 9}px)`;
    } else dot.style.display = "none";
    requestAnimationFrame(loop);
  })();
  /** 그 자리로 옮기고, 멀리 있으면 건물이 보일 만큼(약 300m) 다가간다 */
  function goTo(x, n) {
    const t = controls.target, y = window.__v?.groundAt?.(x, -n) ?? t.y;
    const off = camera.position.clone().sub(t); if (off.length() > 320) off.setLength(320);
    t.set(x, y, -n); camera.position.copy(t).add(off); controls.update();
  }

  // ---- 아래쪽 관리자 띠(사용자 2026-12-08 "관리자 버튼은 하단으로 배치해") ----
  function drawBar() {
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const n = recs.filter((r) => r.d === today).length;
    bar.innerHTML = `<b>관리자${myNo ? " " + esc(myNo) : ""}</b><button class="fbtn g" id="fRecent">오늘 ${n}건</button>${todo?.length ? `<button class="fbtn g" id="fTodo" title="층 모르는 업장이 많은 건물">층 모름</button>` : ""}<button class="fbtn${reps.length ? "" : " g"}" id="fReps">제보 ${reps.length}</button><span class="sp"></span>
      <button class="fbtn g" id="fMe" title="내 위치로">◎<span class="fw">&nbsp;내 위치</span></button><button class="fbtn" id="fAdd" title="내 위치(없으면 화면 가운데)에 새 업장">＋<span class="fw">&nbsp;새 업장</span></button>`;
    $("fRecent").onclick = showRecent;
    $("fReps").onclick = showReports;
    if ($("fTodo")) $("fTodo").onclick = showTodo;
    $("fMe").onclick = () => { if (mePos) goTo(mePos.x, mePos.n); else { follow = true; say(navigator.geolocation ? "위치를 찾는 중… (위치 권한 허용 필요)" : "이 브라우저는 위치를 주지 않습니다", true); } };
    $("fAdd").onclick = addHere;
  }

  // ---- 건물을 누르면: 원래 정보창·층별 안내를 그대로 보여 주고, 관리자 칸만 더한다(사용자 2026-12-08 "기존 화면에 관리자 세팅영역") ----
  let cur = null;                                               // { b, i }
  ctx.guide.setAdmin({                                          // 업장 상세(층별 안내에서 업장을 누르면 열림) 아래에 [수정]
    extra: () => `<div class="fadm"><div class="flbl">관리자</div><button class="fbtn sm" data-fedit>수정 (영업·층·호)</button></div>`,
    // 입력 칸은 업장 상세와 한 묶음: 다른 업장 상세가 열리거나 상세를 닫으면 입력 칸도 닫는다(사용자 2026-12-08 "세트로 움직여야")
    bind: (el, z) => {
      if (sheet.style.display === "block" && sheet.classList.contains("form")) sheet.style.display = "none";
      el.querySelector("[data-fedit]").onclick = () => form({ z });
      el.querySelector(".close")?.addEventListener("click", () => { if (sheet.classList.contains("form")) sheet.style.display = "none"; });
    },
  });
  ctx.onSelect = (b, i) => {
    if (!b) { cur = null; sheet.style.display = "none"; return; }
    cur = { b, i }; sheet.style.display = "none";
    drawAdmin();
  };
  /** 정보창 아래 관리자 칸: 업장 추가, 이 건물에서 폐업 처리한 업장(되돌리기) */
  function drawAdmin() {
    const info = $("info"); if (!cur || !info) return;
    info.querySelector(".fadm.bld")?.remove();
    const addr = cur.b.addr || cur.b.id;
    const noF = noFloor();
    const gone = toPublic(recs).filter((r) => r.a === addr && r.st === "closed");
    const box = Object.assign(document.createElement("div"), { className: "fadm bld" });
    box.innerHTML = `<div class="flbl">관리자 · 층별 안내에서 업장이나 '미확인' 호수를 누르면 입력</div><button class="fbtn sm" data-fadd>＋ 이 건물에 업장 추가</button>${noF.length ? `<button class="fbtn sm" data-fseq>층 모르는 ${noF.length}곳 이어서 입력</button>` : ""}
      ${gone.map((r) => `<div class="frow off"><div class="fn">${esc(r.n || r.nn)}<small>폐업·없음 ${esc(mmdd(r.d))}${r.by != null ? ` · 관리자 ${esc(r.by)}` : ""}</small></div><button class="fbtn g sm" data-undo="${esc(r.id)}">되돌리기</button></div>`).join("")}`;
    info.appendChild(box);
    box.querySelector("[data-fadd]").onclick = () => form({});
    if (noF.length) box.querySelector("[data-fseq]").onclick = () => form({ z: noF[0], seq: new Set() });
    box.querySelectorAll("[data-undo]").forEach((el) => { el.onclick = () => undo(el.dataset.undo); });
  }
  /** 지금 건물에서 층을 모르는 업장(skip: 이번에 건너뛴 것) */
  const noFloor = (skip) => (cur?.b.biz || []).filter((z) => z.f == null && !skip?.has(z));
  /** 저장·되돌리기 뒤: 업장 목록을 다시 고치고 정보창을 새로 그린다(고친 업장 상세는 계속 열어 둠) */
  function redraw(z) {
    if (!cur) return;
    onsite.patch(cur.b); if (B[cur.i]) B[cur.i].groups = new Set((cur.b.biz || []).map((x) => x.g)); ctx.select(cur.i);   // 업종 칩이 새 업장의 건물도 칠하게
    if (z && (cur.b.biz || []).includes(z)) ctx.guide.refresh(z);
  }

  // 입력 칸 자리. 큰 화면: 열린 업장 상세(없으면 정보창) 바로 오른쪽 빈 곳에 같은 높이로(사용자 2026-12-08 "그 오른쪽에 공간 남잖아 왜 오른쪽 끝에 붙이냐고").
  // 휴대폰: CSS 가 화면 전체를 덮는 층으로 띄운다("모바일은 전체 꽉찬 레이어").
  function place() {
    const S = sheet.style;
    if (innerWidth <= 600) { S.left = S.top = S.maxHeight = ""; return; }
    const d = $("detail"), i = $("info");
    const ref = d && d.style.display === "block" && d.offsetParent ? d : i && i.offsetParent ? i : null;
    const r = ref?.getBoundingClientRect(), bot = innerHeight - ($("fbar")?.offsetHeight || 0) - 12;
    const left = r ? Math.min(r.right + 8, innerWidth - sheet.offsetWidth - 12) : 362, top = r ? Math.max(66, Math.min(r.top, bot - 320)) : 66;
    S.left = left + "px"; S.top = top + "px"; S.maxHeight = Math.max(240, bot - top) + "px";
  }
  addEventListener("resize", () => { if (sheet.style.display === "block") place(); });
  // 층별 안내의 '미확인' 호수(대장에는 있으나 업장을 모름)를 누르면 그 층·호로 새 업장 입력(사용자 2026-12-08 "미확인 블럭도 추가나 수정가능하게")
  $("info")?.addEventListener("click", (e) => {
    const v = e.target.closest(".ho.vac[data-vho]"); if (!v || !cur) return;
    e.stopPropagation();
    const d = $("detail"); if (d?.style.display === "block") d.querySelector(".close")?.click();   // 열려 있던 다른 업장 상세는 닫고, 입력 칸이 그 자리(정보창 바로 옆)에 뜬다
    form({ pre: { f: +v.dataset.vf, ho: v.dataset.vho } });
  }, true);

  // ---- 입력: 거의 누르기만. 글자는 새 상호뿐 ----
  function form({ z, at, pre, seq }) {                          // seq: 층 모르는 업장을 이어서 넣는 중이면 건너뛴 업장들(저장하면 다음 업장이 바로 열린다)
    const next = () => { const q = noFloor(seq)[0]; if (q) form({ z: q, seq }); else { sheet.style.display = "none"; say("이 건물은 끝났습니다"); } };
    const b = cur?.b, isNew = !z;
    const st0 = "open", f0 = z?.f ?? pre?.f ?? null, ho0 = z?.ho?.[0] || pre?.ho || "", g0 = z?.g || null;
    const top = Math.min(Math.max(b?.floors || 5, f0 || 1, 3), 40), und = Math.max(b?.under || 0, f0 < 0 ? -f0 : 0);
    const floors = [...Array.from({ length: und }, (_, k) => -(und - k)), ...Array.from({ length: top }, (_, k) => k + 1)];
    const S = { st: st0, f: f0, ho: ho0, g: g0 };
    const chips = (name, items, val) => `<div class="fchips" data-g="${name}">${items.map(([v, t]) => `<span class="fchip${String(v) === String(val) ? " on" : ""}${v === "closed" ? " red" : ""}" data-v="${esc(v)}">${esc(t)}</span>`).join("")}</div>`;
    const hoItems = () => S.f == null ? [] : Array.from({ length: 6 }, (_, k) => { const h = S.f < 0 ? `B${-S.f}0${k + 1}` : `${S.f}0${k + 1}`; return [h, h]; });
    sheet.classList.add("form");                                  // 입력 칸은 위에서 굴리고 [저장]은 아래에 늘 보이게
    sheet.style.display = "block"; place();
    sheet.innerHTML = `<button class="fx" title="취소">×</button><div class="fbody"><h3>${isNew ? (pre ? `새 업장 · ${esc(fl(pre.f))} ${esc(pre.ho)}호` : "새 업장") : esc(z.n)}</h3>
      <div class="fsub">${esc(b?.name || b?.addr || (at ? "지도에서 찍은 자리" : ""))}${z?.g ? ` · ${esc(z.g)}` : ""}</div>
      ${isNew ? "" : `<div class="flbl">영업</div>${chips("st", ST, S.st)}`}
      <div class="flbl">층</div>${chips("f", floors.map((f) => [f, fl(f)]), S.f)}
      <div class="flbl">호 (선택)</div><div id="fHo"></div>
      <div class="flbl" id="fNmL">상호${isNew ? "" : " (이름 바뀜일 때)"}</div><input class="ft" id="fNm" maxlength="40" placeholder="예: 하늘수학학원" autocomplete="off">
      <div class="flbl">업종</div>${chips("g", GROUPS.map((g) => [g, g]), S.g)}</div>
      <button class="fbtn save" id="fSave">${seq ? `저장하고 다음 (${noFloor(seq).length}곳 남음)` : "저장"}</button>${seq ? `<button class="fbtn wide" id="fSkip">건너뛰기</button>` : ""}`;
    if (seq) $("fSkip").onclick = () => { seq.add(z); next(); };
    const drawHo = () => {
      const it = hoItems(); const custom = S.ho && !it.some(([v]) => v === S.ho);
      $("fHo").innerHTML = (it.length ? chips("ho", [...it, ...(custom ? [[S.ho, S.ho]] : [])], S.ho) : `<div class="fsub">층을 먼저 고르세요</div>`)
        + `<input class="ft sm" id="fHoIn" maxlength="8" placeholder="직접: 예 205-1" value="${custom ? esc(S.ho) : ""}">`;
      $("fHo").querySelector('[data-g="ho"]')?.addEventListener("click", (e) => { const c = e.target.closest(".fchip"); if (!c) return; S.ho = S.ho === c.dataset.v ? "" : c.dataset.v; drawHo(); });
      $("fHoIn").oninput = (e) => { S.ho = e.target.value.trim(); $("fHo").querySelectorAll(".fchip").forEach((c) => c.classList.toggle("on", c.dataset.v === S.ho)); };
    };
    drawHo();
    const nmShow = () => { const on = isNew || S.st === "renamed"; $("fNm").style.display = $("fNmL").style.display = on ? "" : "none"; };
    nmShow();
    sheet.querySelectorAll(".fchips").forEach((g) => {
      if (g.dataset.g === "ho") return;
      g.onclick = (e) => {
        const c = e.target.closest(".fchip"); if (!c) return;
        const k = g.dataset.g, v = k === "f" ? +c.dataset.v : c.dataset.v;
        S[k] = S[k] === v && k !== "st" ? null : v;
        g.querySelectorAll(".fchip").forEach((x) => x.classList.toggle("on", String(S[k]) === x.dataset.v));
        if (k === "f") { S.ho = ""; drawHo(); }
        if (k === "st") nmShow();
      };
    });
    sheet.querySelector(".fx").onclick = () => { sheet.style.display = "none"; };
    $("fSave").onclick = async () => {
      const nn = $("fNm").value.trim();
      if ((isNew || S.st === "renamed") && !nn) return say("상호를 적어 주세요", true);
      if (seq && S.f == null && S.st !== "closed") return say("층을 고르거나 건너뛰기를 누르세요", true);
      if (S.ho && !/^[0-9A-Za-z가-힣-]{1,8}$/.test(S.ho)) return say("호는 글자·숫자·- 8자까지", true);
      const rec = { st: isNew ? "open" : S.st, f: S.f, ho: S.ho || null, g: S.g || undefined };
      if (b) { rec.a = b.addr || b.id; if (isNew || (z.os && !z.os.n)) rec.bid = b.id; } else { rec.x = at.x; rec.z = at.n; }
      const added = z?.os && !z.os.n;                             // 지도에 없던, 현장에서 더한 업장 → 그 업장 번호(ak)로 이어 적는다(이력)
      if (added) Object.assign(rec, { st: S.st === "renamed" ? "open" : S.st, nn: S.st === "renamed" ? nn : z.os.nn, g: S.g || z.os.g, ak: z.os.k });
      else {
        if (!isNew) { rec.n = z.os?.n || z.n.replace(/ \(휴업·공사\)$/, ""); rec.c = z.os?.c ?? z.c ?? ""; }
        if (nn) rec.nn = nn;
        if (!isNew && S.st !== "renamed") delete rec.nn;
      }
      $("fSave").disabled = true;
      const r = await api("/api/field/records", rec).catch(() => null);
      $("fSave").disabled = false;
      if (!r?.ok) return say(r?.status === 400 ? "입력값을 확인해 주세요" : r?.type === "opaqueredirect" || r?.status === 401 ? "로그인이 풀렸습니다 — /field 로 다시 들어오세요" : "저장 실패 — 다시 눌러 주세요", true);
      await reload();
      say("저장됨 · 지도에 반영");
      sheet.style.display = "none";
      if (b) redraw(z);
      if (seq) next();
    };
  }

  // ---- 여기 새 업장: 내 위치(있으면) 또는 화면 가운데. 건물 안이면 그 건물에, 아니면 좌표로 ----
  function addHere() {
    const p = mePos ? { x: mePos.x, n: mePos.n } : { x: controls.target.x, n: -controls.target.z };
    let hit = null;
    for (let i = 0; i < B.length && !hit; i++) { const b = B[i]?.b; if (b?.polys && b.polys.some((poly) => inside(poly[0], p.x, p.n))) hit = i; }
    if (hit != null) { ctx.select(hit); form({}); return; }
    cur = null; form({ at: p });
  }
  const inside = (rg, x, n) => { let c = false; for (let a = 0, b = rg.length - 1; a < rg.length; b = a++) { const [xa, na] = rg[a], [xb, nb] = rg[b]; if ((na > n) !== (nb > n) && x < (xb - xa) * (n - na) / (nb - na) + xa) c = !c; } return c; };

  // ---- 최근 입력(되돌리기) ----
  function showRecent() {
    cur = null;
    const last = [...recs].sort((a, b) => b.at - a.at).slice(0, 40);
    const stT = Object.fromEntries(ST);
    sheet.classList.remove("form");
    sheet.innerHTML = `<button class="fx" title="닫기">×</button><h3>입력 기록 <small>${recs.length}건</small></h3>
      ${last.map((r) => `<div class="frow off"><div class="fn">${esc(r.nn && r.n ? `${r.n} → ${r.nn}` : r.n || r.nn)}<small>${esc(mmdd(r.d))} · ${esc(stT[r.st] || "")}${r.f != null ? ` · ${fl(r.f)}` : ""}${r.ho ? ` · ${esc(r.ho)}호` : ""}${r.a ? ` · ${esc(r.a)}` : " · 지도 좌표"}</small></div><button class="fbtn g sm" data-undo="${esc(r.id)}">되돌리기</button></div>`).join("") || `<div class="fsub">아직 없음</div>`}
      <div class="fsub">되돌린 것은 지도를 새로 고치면 원래대로 보입니다.</div>`;
    sheet.style.display = "block"; place();
    sheet.querySelector(".fx").onclick = () => (sheet.style.display = "none");
    sheet.querySelectorAll("[data-undo]").forEach((el) => { el.onclick = () => undo(el.dataset.undo); });
  }
  async function undo(id) {
    const r = await api("/api/field/undo", { id }).catch(() => null);
    if (!r?.ok) return say("되돌리기 실패", true);
    await reload(); say("되돌림 · 새로 고치면 원래대로");
    if (cur) redraw(); else showRecent();
  }

  await reload();
  return { reload };
}
