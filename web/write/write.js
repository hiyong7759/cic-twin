// 사장님 홈페이지 작성 화면: 업종을 고르고 칸을 채우면 옆(모바일은 아래)에 페이지 미리보기가 같이 바뀌고,
// 2단계에서 사진 안내를 보고 "메일로 보내기"(메일 앱 열기) 또는 "본문 복사"로 접수 메일을 보낸다.
// 왜: 사장님이 문서 양식을 복사해 쓰다 틀리는 일을 없애고, 서버·계정 없이(정적 페이지) 기존 접수 흐름(메일 → 통화·방문 인증 → 발행)에 그대로 들어간다.
// 이 화면은 아무것도 서버로 보내지 않는다. 입력은 이 브라우저 안에서만 쓰이고, 메일은 사장님이 메일 앱에서 직접 보낸다.
// 본문·mailto 계산은 intake.js, 업종별 문구는 industries.json, 받는 주소는 config.json. 미리보기는 승인된 디자인 시스템 부품(window.Gage)을 쓴다.
import { buildBody, buildMailto, buildSubject, parseItems, parseFaq, parsePeople, parseTags, rowsToText, validate } from "./intake.js";

// 받는 주소는 config.json(저장소에 있음, 공개해도 되는 접수 주소 — 사용자 2026-12-03). 없으면 예시(config.example.json, 주소 빈칸)를 읽는다
const cfgOf = (r) => (r.ok ? r.json() : fetch("config.example.json").then((x) => x.json()));
const [cfg, data] = await Promise.all([fetch("config.json").then(cfgOf), fetch("industries.json").then((r) => r.json())]);
const G = window.Gage, h = window.React.createElement;
const app = document.getElementById("app");

/** 화면이 들고 있는 값 전체. step = 1(내용 쓰기)·2(사진·보내기), mods = 켠 구역(업종마다 처음 값이 다름), v = 사장님이 쓴 칸. */
const S = { step: 1, ind: 0, mods: [...data.industries[0].on], v: { telPublic: true }, rows: { list: [{}], people: [{}], faq: [{}] } };
let root = null;

/** HTML 글자로 넣을 값을 안전하게 만든다(사장님이 쓴 값은 글자로만 쓰고 HTML로 해석하지 않는다). */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const IND = () => data.industries[S.ind];
const blank = (s) => !String(s || "").trim();

/** 칸 하나(제목 + 입력). k = 값 이름, 값은 렌더 뒤에 넣는다(글자로만 넣기 위해 속성에 쓰지 않는다). */
function field(k, label, o = {}) {
  const ph = esc(o.ph || ""), tag = o.area ? `<textarea id="f-${k}" class="cp-area" data-k="${k}" placeholder="${ph}"></textarea>` : `<input id="f-${k}" class="cp-input" data-k="${k}" type="${o.type || "text"}" placeholder="${ph}">`;
  return `<div class="cp-field"><label for="f-${k}">${esc(label)}${o.small ? ` <small>${esc(o.small)}</small>` : ""}</label>${tag}<p class="cp-err" id="err-${k}" role="alert" hidden></p></div>`;
}

/** 항목을 하나씩 입력하는 칸 묶음(메뉴·사람·질문). 줄 규칙("★ 이름 가격 - 설명", "Q. A.")을 사장님이 몰라도 되게 칸을 나누고, 항목 추가·삭제로 개수를 늘린다. */
const ROWS = {
  list: { add: "항목 추가", fields: (I) => [["name", "이름", "input"], ["price", "가격", "input"], ["desc", "설명", "input"], ["star", "대표로 보이기", "check"]], who: (i) => parseItems(i.list.sample) },
  people: { add: "사람 추가", fields: () => [["name", "이름", "input"], ["role", "하는 일", "input"], ["line", "한 줄 소개", "input"]], who: () => parsePeople(data.common.people) },
  faq: { add: "질문 추가", fields: () => [["q", "질문", "input"], ["a", "답", "area"]], who: () => parseFaq(data.common.faq) }
};
function rowsHTML(k, label) {
  const I = IND(), R = ROWS[k], ex = R.who(I), fs = R.fields(I);
  const items = S.rows[k].map((_, i) => {
    const e = ex[i] || ex[0] || {}, ph = { name: e.name, price: e.price, desc: e.desc, role: e.role, line: e.line, q: e.q, a: e.a };
    const ctl = fs.map(([f, lb, kind]) => kind === "check" ? `<label class="cp-check"><input type="checkbox" data-row="${k}" data-i="${i}" data-f="${f}"> ${lb}</label>`
      : `<div class="cp-field"><label>${lb}</label>${kind === "area" ? `<textarea class="cp-area" data-row="${k}" data-i="${i}" data-f="${f}" placeholder="${esc(ph[f] || "")}"></textarea>` : `<input class="cp-input" data-row="${k}" data-i="${i}" data-f="${f}" placeholder="${esc(ph[f] || "")}">`}</div>`).join("");
    return `<div class="cp-rowcard"><div class="cp-rowhead"><b>${esc(label)} ${i + 1}</b>${S.rows[k].length > 1 ? `<button type="button" class="cp-del" data-del="${k}" data-i="${i}">삭제</button>` : ""}</div>${ctl}</div>`;
  }).join("");
  return `<div class="cp-rows">${items}<button type="button" class="cp-add" data-add="${k}">+ ${R.add}</button></div>`;
}

/** 켠 구역마다 나오는 입력 칸 묶음. 구역 키는 intake.js 의 머리줄과 같다. */
function modFields(k) {
  const I = IND(), s = data.common;
  if (k === "list") return `<h3 class="cp-modtitle">${esc(I.list.title)}</h3>${rowsHTML("list", I.list.title === "가격표" ? "항목" : I.list.title)}`;
  if (k === "notice") return `<div class="cp-row2">${field("noticeFrom", "시작일", { type: "date" })}${field("noticeTo", "끝나는 날", { type: "date", small: "필수" })}</div>${field("noticeText", "공지 내용", { ph: s.notice.text })}`;
  if (k === "amen") return field("amen", "편의시설", { area: true, small: "쉼표로", ph: s.amen });
  if (k === "people") return `<h3 class="cp-modtitle">사람 <small>사진은 받지 않습니다</small></h3>${rowsHTML("people", "사람")}`;
  if (k === "faq") return `<h3 class="cp-modtitle">자주 묻는 질문</h3>${rowsHTML("faq", "질문")}`;
  if (k === "way") return field("wayFloor", "층·호수", { ph: s.way.floor }) + field("wayEnter", "출입구", { ph: s.way.enter }) + field("wayPark", "주차", { ph: s.way.park });
  if (k === "book") return field("bookWay", "방법", { small: "전화, 문자, 방문 중에서", ph: "전화, 방문" }) + field("bookLink", "예약 링크", { small: "가게 것만", ph: "https://" });
  if (k === "med") return field("medSubjects", "진료과목", { ph: I.med.subjects, small: "쉼표로" }) + field("medTime", "진료시간", { ph: I.med.time }) + field("medLunch", "점심시간", { ph: I.med.lunch }) + field("medNight", "야간·주말", { ph: I.med.night });
  return "";
}

/** 1단계 화면: 업종 → 기본 정보 → 더 넣을 것, 옆에 미리보기. 맨 아래에서 2단계로 넘어간다. */
function step1HTML() {
  const I = IND();
  const chips = data.industries.map((x, i) => `<button type="button" class="cp-chip" data-ind="${i}" aria-pressed="${i === S.ind}">${esc(x.label)}</button>`).join("");
  const mods = I.mods.map((k) => `<button type="button" class="cp-mod" data-mod="${k}" aria-pressed="${S.mods.includes(k)}">${esc(k === "list" ? (I.list ? I.list.title : "목록") : data.modLabels[k])}</button>`).join("");
  const cards = I.mods.filter((k) => S.mods.includes(k) && modFields(k)).map((k) => `<div class="cp-modcard">${modFields(k)}</div>`).join("");
  return `<div class="cp-cols"><div class="cp-form">
    <section class="cp-step"><h2>어떤 가게인가요?</h2><p class="cp-sub">고르면 페이지의 색과 모양, 입력 칸이 업종에 맞게 바뀝니다.</p><div class="cp-body"><div class="cp-chips" role="group" aria-label="업종">${chips}</div></div></section>
    <section class="cp-step"><h2>기본 정보</h2><p class="cp-sub">업소명과 주소만 꼭 써 주세요. 나머지는 모르면 비워 두셔도 됩니다.</p><div class="cp-body">
      ${field("name", "업소명", { small: "필수", ph: I.name })}${field("addr", "주소", { small: "필수", ph: data.common.facts.addr })}
      <div class="cp-row2">${field("kind", "종류", { ph: I.kind })}${field("tagline", "한 줄 소개", { ph: I.tagline })}</div>
      <div class="cp-row2">${field("hours", "영업시간", { ph: data.common.facts.hours })}${field("closed", "휴무", { ph: data.common.facts.closed })}</div>
      ${field("tel", "전화", { ph: data.common.facts.tel })}
      <label class="cp-check"><input type="checkbox" data-k="telPublic"> 전화번호를 페이지에 보여 주세요</label>
      ${field("intro", "소개", { area: true, ph: I.intro })}</div></section>
    <section class="cp-step"><h2>더 넣을 것</h2><p class="cp-sub">켜 둔 것만 페이지에 나옵니다. 업종에 맞는 것이 미리 켜져 있어요. 필요 없으면 눌러서 끄세요.</p><div class="cp-body"><div class="cp-mods" role="group" aria-label="구역">${mods}</div>${cards}</div></section>
  </div>
  <aside class="cp-prev" aria-label="미리보기"><div class="cp-prev__label">이렇게 보여요<span>쓰는 대로 바뀝니다. 비워 둔 칸은 예시 글, 사진은 예시입니다. 색과 모양은 가게마다 자동으로 정해져 실제와 조금 다를 수 있어요.</span></div><div class="cp-frame" id="prev"></div></aside></div>
  <div class="cp-next"><p><b>다 쓰셨나요?</b> 다음 단계에서 사진을 준비하고 메일로 보냅니다. 지금까지는 아무것도 전달되지 않았어요.</p><button type="button" class="cp-btn cp-btn--primary" id="next">다음 · 사진 준비하고 보내기</button></div>`;
}

/** 2단계 화면: 사진 준비 안내(업종별 샘플) → 보낼 본문 확인과 보내기. */
function step2HTML() {
  const I = IND(), li = (a) => a.map((t) => `<li>${esc(t)}</li>`).join("");
  const figs = I.samples.map(([f, cap]) => `<figure><img src="samples/${f}.jpg" alt="${esc(cap)}" loading="lazy"><figcaption>${esc(cap)}</figcaption></figure>`).join("");
  return `<button type="button" class="cp-back" id="back">← 내용 고치기</button>
  <section class="cp-step"><h2>사진을 준비해 주세요</h2><p class="cp-sub">사진은 메일 앱에서 직접 붙입니다. 아래대로 준비하시면 페이지가 가장 예쁘게 나옵니다. (아래 사진은 예시이며 실제 가게가 아닙니다)</p><div class="cp-body">
    <div class="cp-samples">${figs}</div>
    <div class="cp-guide"><div><h3>이렇게 찍어 주세요 · ${esc(I.label)}</h3><ul>${li(I.good)}</ul></div><div class="cp-guide--no"><h3>피해 주세요</h3><ul>${li(I.avoid)}</ul></div></div>
    <div class="cp-spec"><b>첫 장이 대표 사진</b>입니다(<b>가로로 찍은 밝은 사진</b>이 가장 잘 어울립니다). 최대 6장, 한 장에 12MB까지. 크기는 신경 쓰지 않으셔도 됩니다. 저희가 페이지에 맞게 줄입니다. 직접 찍었거나 써도 되는 사진만 보내 주세요.</div></div></section>
  <section class="cp-step"><h2>메일로 보내기</h2><p class="cp-sub">아래 내용이 메일 본문이 됩니다. 이 단추를 누르기 전에는 아무것도 전달되지 않아요.${cfg.fillSamples ? " (시험 중: 비워 둔 칸은 예시 글로 채워서 보냅니다.)" : ""}</p><div class="cp-body">
    <pre class="cp-mail" id="mailpre"></pre>
    <div class="cp-split"><div class="cp-spec"><b>메일로 보내기</b><br>쓰시는 메일 앱을 열어 줍니다. 받는 사람·제목·본문이 채워져 있어요. <b>사진만 붙이고 보내기를 누르면 끝</b>입니다.</div>
      <div class="cp-spec"><b>본문 복사</b><br>메일 앱이 열리지 않을 때 쓰세요. 복사한 글을 쓰시던 메일에 붙여 넣고, 제목은 <b>${esc(buildSubject(cfg.subjectPrefix, "가게 이름"))}</b> 형식으로 보내 주세요.</div></div>
    <div class="cp-actions"><button type="button" class="cp-btn cp-btn--primary" id="send">메일로 보내기</button><button type="button" class="cp-btn" id="copy">본문 복사</button></div>
    <p class="cp-note" id="long" hidden>본문이 길어서 메일 앱에서 잘릴 수 있어요. 메일 앱에 글이 덜 들어오면 "본문 복사"를 써 주세요.</p>
    <p class="cp-note" id="done" role="status" aria-live="polite"></p></div></section>`;
}

/** 미리보기에 쓸 값: 사장님이 쓴 칸이 있으면 그것, 비었으면 업종 예시 글. */
const pick = (k, sample) => (blank(S.v[k]) ? sample : S.v[k].trim());

/** 미리보기 부품 묶음. 켠 구역만 그린다(한쪽 화면에만 보이는 기본 정보·길은 PC 오른쪽 칸과 모바일 본문에 각각 한 번씩). */
function previewTree() {
  const I = IND(), c = data.common, v = S.v, on = (k) => S.mods.includes(k);
  const hasTel = !blank(v.tel) && v.telPublic;
  const facts = [{ k: "주소", v: pick("addr", c.facts.addr) }, { k: "영업시간", v: pick("hours", c.facts.hours) }, { k: "휴무", v: pick("closed", c.facts.closed) }, ...(hasTel ? [{ k: "전화", v: v.tel.trim() }] : [])];
  const wayP = { title: "찾아오는 길", floor: pick("wayFloor", c.way.floor), enter: pick("wayEnter", c.way.enter), park: pick("wayPark", c.way.park) };
  const items = parseItems(pick("list", I.list ? I.list.sample : ""));
  const picks = items.filter((x) => x.star);
  const sec = (id, title, ...kids) => h(G.Section, { id, title }, ...kids);
  const main = [
    on("notice") ? h(G.Notice, { key: "n", period: `${blank(v.noticeTo) ? c.notice.to : v.noticeTo}까지`, text: pick("noticeText", c.notice.text) }) : null,
    h(G.Intro, { key: "i", text: pick("intro", I.intro) }),
    h(G.FactList, { key: "fn", show: "narrow", title: "기본 정보", rows: facts }),
    on("list") && I.list ? sec("p-list", I.list.title, picks.length >= 2 && (I.key === "food" || I.key === "shop") ? h(G.Highlights, { items: picks.slice(0, 3) }) : null, h(G.ItemList, { items })) : null,
    on("med") && I.med ? sec("p-med", "진료 안내", h(G.MedHours, { subjects: parseTags(pick("medSubjects", I.med.subjects)), rows: [{ k: "진료시간", v: pick("medTime", I.med.time) }, { k: "점심시간", v: pick("medLunch", I.med.lunch) }, { k: "야간·주말", v: pick("medNight", I.med.night) }] })) : null,
    on("people") ? sec("p-people", "사람", h(G.PeopleList, { people: parsePeople(pick("people", c.people)) })) : null,
    on("amen") ? sec("p-amen", "편의시설", h(G.ChipList, { items: parseTags(pick("amen", c.amen)) })) : null,
    on("faq") ? sec("p-faq", "자주 묻는 질문", h(G.FaqList, { items: parseFaq(pick("faq", c.faq)) })) : null,
    on("way") ? h(G.WayBlock, { key: "wn", show: "narrow", ...wayP }) : null
  ];
  const aside = [h(G.FactList, { key: "fw", show: "wide", title: "기본 정보", rows: facts }), on("way") ? h(G.WayBlock, { key: "ww", show: "wide", ...wayP }) : null];
  const actions = [{ label: I.primary, primary: true, href: "#" }, ...(hasTel ? [{ label: "전화", href: "#" }] : [])];
  return h(G.Page, { industry: I.key, shopId: I.shopId },
    h(G.Hero, { kind: pick("kind", I.kind), name: pick("name", I.name), tagline: pick("tagline", I.tagline), hasPhoto: !!I.photo, photo: I.photo ? `samples/${I.photo}.jpg` : undefined }, h(G.StatusRow, { label: I.status }), h(G.ActionBar, { actions })),
    h(G.Layout, null, h(G.Main, null, ...main), h(G.Aside, null, ...aside)),
    h(G.Footer, { name: pick("name", I.name) }));
}

/** 입력할 때마다 미리보기(1단계)를 다시 그린다. */
function updatePreview() { if (root) root.render(previewTree()); }

/** 비워 둔 칸에 들어갈 예시 값(칸 안의 회색 예시 글과 같다). */
function sampleValues() {
  const I = IND(), c = data.common;
  return { name: I.name, kind: I.kind, tagline: I.tagline, intro: I.intro, addr: c.facts.addr, hours: c.facts.hours, closed: c.facts.closed, tel: c.facts.tel,
    list: I.list ? I.list.sample : "", noticeTo: c.notice.to, noticeText: c.notice.text, amen: c.amen, people: c.people, faq: c.faq,
    wayFloor: c.way.floor, wayEnter: c.way.enter, wayPark: c.way.park, bookWay: "전화, 방문",
    medSubjects: I.med ? I.med.subjects : "", medTime: I.med ? I.med.time : "", medLunch: I.med ? I.med.lunch : "", medNight: I.med ? I.med.night : "" };
}

/** 보낼 값. 시험용 설정(config.json 의 fillSamples)이 켜져 있으면 비워 둔 칸을 예시 글로 채워서 그대로 보낼 수 있게 한다. */
function effective() {
  if (!cfg.fillSamples) return S.v;
  const out = { ...S.v }, sm = sampleValues();
  for (const k of Object.keys(sm)) if (blank(out[k])) out[k] = sm[k];
  return out;
}

/** 지금까지의 값으로 만든 메일 제목·본문. */
const mailParts = () => { const v = effective(); return { subject: buildSubject(cfg.subjectPrefix, v.name), body: buildBody(v, S.mods, IND()) }; };

/** 화면 전체를 현재 단계로 다시 그리고, 사장님이 쓴 값을 칸에 되돌려 넣는다(값은 글자로만 넣는다). */
function render() {
  if (root) { root.unmount(); root = null; }
  app.innerHTML = S.step === 1 ? step1HTML() : step2HTML();
  document.getElementById("s1").setAttribute("aria-current", S.step === 1 ? "step" : "false");
  document.getElementById("s2").setAttribute("aria-current", S.step === 2 ? "step" : "false");
  app.querySelectorAll("[data-k]").forEach((el) => { const val = S.v[el.dataset.k]; if (el.type === "checkbox") el.checked = !!val; else if (val != null) el.value = val; });
  app.querySelectorAll("[data-row]").forEach((el) => { const r = (S.rows[el.dataset.row] || [])[el.dataset.i] || {}, val = r[el.dataset.f]; if (el.type === "checkbox") el.checked = !!val; else if (val != null) el.value = val; });
  if (S.step === 1) { root = window.ReactDOM.createRoot(document.getElementById("prev")); updatePreview(); }
  else document.getElementById("mailpre").textContent = `제목: ${mailParts().subject}\n\n${mailParts().body}`;
}

/** 2단계로 가기 전 필수 칸 점검. 문제가 있으면 그 칸 아래에 알리고 첫 칸으로 이동한다. */
function goStep2() {
  const bad = validate(effective(), S.mods);
  app.querySelectorAll(".cp-err").forEach((e) => { e.hidden = true; e.textContent = ""; });
  if (S.step === 1 && bad.length) {
    bad.forEach((b) => { const e = document.getElementById("err-" + b.key); if (e) { e.hidden = false; e.textContent = b.msg; } });
    const f = document.getElementById("f-" + bad[0].key); if (f) { f.focus(); f.scrollIntoView({ block: "center" }); }
    return;
  }
  S.step = 2; render(); window.scrollTo({ top: 0 });
}

/** 본문 복사: 클립보드를 쓸 수 없는 브라우저(주소창이 https 가 아닌 경우 등)에서는 선택 복사로 대신한다. */
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* 아래 대체 방식 */ }
  const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
  try { return document.execCommand("copy"); } finally { ta.remove(); }
}

/** 눌림·입력을 한곳에서 받는다(화면을 다시 그려도 붙어 있게 app 에 한 번만 건다). */
app.addEventListener("input", (e) => {
  const d = e.target.dataset || {};
  if (d.row) { S.rows[d.row][d.i][d.f] = e.target.type === "checkbox" ? e.target.checked : e.target.value; S.v[d.row] = rowsToText(d.row, S.rows[d.row]); updatePreview(); return; }
  const k = d.k; if (!k) return;
  S.v[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  const er = document.getElementById("err-" + k); if (er) er.hidden = true;
  updatePreview();
});
app.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.ind != null) { S.ind = Number(b.dataset.ind); S.mods = [...IND().on]; render(); }
  else if (b.dataset.add) { S.rows[b.dataset.add].push({}); render(); const els = app.querySelectorAll(`[data-row="${b.dataset.add}"]`); if (els.length) els[els.length - ROWS[b.dataset.add].fields().length].focus(); }
  else if (b.dataset.del) { S.rows[b.dataset.del].splice(Number(b.dataset.i), 1); S.v[b.dataset.del] = rowsToText(b.dataset.del, S.rows[b.dataset.del]); render(); }
  else if (b.dataset.mod) { S.mods = S.mods.includes(b.dataset.mod) ? S.mods.filter((x) => x !== b.dataset.mod) : [...S.mods, b.dataset.mod]; render(); }
  else if (b.id === "next") goStep2();
  else if (b.id === "back") { S.step = 1; render(); window.scrollTo({ top: 0 }); }
  else if (b.id === "send") { const m = mailParts(), r = buildMailto(cfg.mailTo, m.subject, m.body, cfg.mailtoMaxChars); document.getElementById("long").hidden = !r.tooLong; window.location.href = r.url; }
  else if (b.id === "copy") { const m = mailParts(); document.getElementById("done").textContent = (await copyText(`제목: ${m.subject}\n\n${m.body}`)) ? "복사했어요. 쓰시던 메일에 붙여 넣어 주세요." : "복사하지 못했어요. 위 본문을 직접 선택해서 복사해 주세요."; }
});
document.getElementById("s1").addEventListener("click", () => { if (S.step !== 1) { S.step = 1; render(); } });
document.getElementById("s2").addEventListener("click", goStep2);

render();
