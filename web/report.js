// 제보 받기: 업장 상세와 건물 정보창의 [정보가 틀렸나요?] 를 누르면 여는 입력 창.
// 왜: 공개 자료는 몇 달 늦고 층이 빈 곳이 많아, 그 가게를 아는 사람이 바로 알려 줄 창구가 필요하다. 메일 대신 지도 안에서 받는다(사용자 2026-12-31 "지도 안 입력 창으로 받기").
// 바뀌는 정보: /api/report 로 보낸 제보는 운영자만 보는 목록에 쌓이고, 운영자가 승인한 것만 "이용자 제보" 출처로 지도에 나온다(worker/index.js, field-mode.js).
// 지키는 것: 보내는 사람의 이름·연락처는 묻지 않는다. 화면은 글자(esc)로만 그린다. 현장 입력 모드(body.field)에서는 단추를 두지 않는다(그 자리에 [수정]이 있음).
// 쓰는 곳: main.js(만듦), infopanel.js(건물을 고르면 onPick 을 부름), floorguide.js(업장 상세 아래 칸).
import { esc, GROUP_COLOR } from "./floorguide.js";

const KINDS = [["closed", "폐업·없어짐"], ["floor", "층·호가 다름"], ["renamed", "이름이 바뀜"], ["etc", "그 밖의 내용"]];
const KINDS_B = [["add", "빠진 가게가 있음"], ["etc", "그 밖의 내용"]];
const fl = (f) => (f < 0 ? `B${-f}` : `${f}층`);

export function createReport(ctx) {
  const $ = (id) => document.getElementById(id), on = () => !document.body.classList.contains("field");
  const box = Object.assign(document.createElement("div"), { id: "rsheet" });
  box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "정보 알려주기"); document.body.append(box);
  let b = null;
  const close = () => { box.style.display = "none"; };
  const line = `<button class="rpbtn" data-rp>정보가 틀렸나요? 알려주기</button>`;
  ctx.guide.setAdmin({ extra: () => (on() ? line : ""), bind: (el, z) => { const t = el.querySelector("[data-rp]"); if (t) t.onclick = () => open(z); } });
  function onPick(nb) {
    b = nb; close();
    if (!b || !on()) return;
    $("info").insertAdjacentHTML("beforeend", line); $("info").querySelector(":scope > [data-rp]").onclick = () => open(null);
  }
  function open(z) {
    if (!b) return;
    const at = b, S = { kind: null, f: null, ho: "", g: null }, kinds = z ? KINDS : KINDS_B;
    const top = Math.min(Math.max(at.floors || 5, z?.f || 1, 3), 40), und = Math.max(at.under || 0, 1);
    const floors = [...Array.from({ length: und }, (_, k) => -(und - k)), ...Array.from({ length: top }, (_, k) => k + 1)];
    const chips = (name, items) => `<div class="fchips" data-g="${name}">${items.map(([v, t]) => `<button type="button" class="fchip" aria-pressed="false" data-v="${esc(v)}">${esc(t)}</button>`).join("")}</div>`;
    box.innerHTML = `<button class="fx" aria-label="닫기">×</button><div class="fbody"><h3>${esc(z ? z.n : at.name || at.addr || "건물")}</h3>
      <div class="fsub">무엇이 다른지 골라 주세요</div>${chips("kind", kinds)}
      <div data-for="renamed add"><div class="flbl">${z ? "새 상호" : "상호"}</div><input class="ft" data-i="nn" maxlength="40" autocomplete="off"></div>
      <div data-for="floor add"><div class="flbl">층${z ? "" : " (알면)"}</div>${chips("f", floors.map((f) => [f, fl(f)]))}<div class="flbl">호 (알면)</div><input class="ft sm" data-i="ho" maxlength="8" placeholder="예: 205" autocomplete="off"></div>
      <div data-for="add"><div class="flbl">업종</div>${chips("g", Object.keys(GROUP_COLOR).map((g) => [g, g]))}</div>
      <div data-for="closed floor renamed add etc"><div class="flbl" data-ml>덧붙일 말 (선택)</div><textarea class="ft" data-i="m" maxlength="200" rows="3"></textarea>
        <div class="fsub">운영자가 확인한 뒤 지도에 반영합니다. 이름이나 전화번호는 적지 마세요.</div></div></div>
      <div class="rmsg" role="status"></div><button class="fbtn save" disabled>보내기</button>`;
    const save = box.querySelector(".save"), msg = box.querySelector(".rmsg"), val = (k) => box.querySelector(`[data-i="${k}"]`).value.trim();
    const show = () => { box.querySelectorAll("[data-for]").forEach((d) => { d.hidden = !S.kind || !d.dataset.for.split(" ").includes(S.kind); }); save.disabled = !S.kind; box.querySelector("[data-ml]").textContent = S.kind === "etc" ? "내용" : "덧붙일 말 (선택)"; };
    show(); box.style.display = "flex";
    box.querySelector(".fx").onclick = close;
    box.querySelectorAll(".fchips").forEach((g) => { g.onclick = (e) => {
      const c = e.target.closest(".fchip"); if (!c) return;
      const k = g.dataset.g, v = k === "f" ? +c.dataset.v : c.dataset.v; S[k] = S[k] === v && k !== "kind" ? null : v; msg.textContent = "";
      g.querySelectorAll(".fchip").forEach((x) => { const y = String(S[k]) === x.dataset.v; x.classList.toggle("on", y); x.setAttribute("aria-pressed", y); });
      if (k === "kind") show();
    }; });
    save.onclick = async () => {
      const k = S.kind, nn = val("nn"), ho = val("ho"), m = val("m");
      const bad = (k === "renamed" || k === "add") && !nn ? "상호를 적어 주세요" : k === "floor" && S.f == null ? "층을 골라 주세요" : k === "etc" && !m ? "내용을 적어 주세요"
        : (k === "floor" || k === "add") && ho && !/^[0-9A-Za-z가-힣-]{1,8}$/.test(ho) ? "호는 글자와 숫자로 8자까지입니다" : "";
      if (bad) { msg.textContent = bad; return; }
      const q = { kind: k, a: at.addr || at.id, bid: at.id };
      if (z) { q.n = z.os?.n || (z.os ? z.os.nn : z.n); q.c = z.os?.n ? z.os.c : z.c || ""; }
      if (k === "renamed" || k === "add") q.nn = nn;
      if (k === "floor" || k === "add") { if (S.f != null) q.f = S.f; if (ho) q.ho = ho; }
      if (k === "add" && S.g) q.g = S.g;
      if (m) q.m = m;
      save.disabled = true; msg.textContent = "보내는 중…";
      const r = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(q) }).catch(() => null);
      if (r?.ok) { box.innerHTML = `<button class="fx" aria-label="닫기">×</button><div class="fbody"><h3>고맙습니다</h3><div class="fsub">운영자가 확인한 뒤 지도에 반영합니다.</div></div>`; box.querySelector(".fx").onclick = close; return; }
      save.disabled = false; msg.textContent = r?.status === 429 ? "잠시 뒤에 다시 보내 주세요" : "보내지 못했습니다. 잠시 뒤에 다시 눌러 주세요";
    };
  }
  return { onPick };
}
