// 작성 화면의 계산 부분: 사장님이 쓴 칸으로 (1) 접수 메일 본문, (2) 메일 앱을 여는 mailto 주소, (3) 필수 칸 점검을 만든다.
// 왜: 메일 본문 형식(docs/owner-mail-form.md)을 기계가 만들어야 사장님이 양식을 잘못 쓰는 일이 없고, 나중에 에이전트(scripts/owner_page.py)가 같은 규칙으로 읽는다.
// 화면과 분리해 두어 브라우저 없이 node 로 시험한다(scripts/qa/write_intake_test.mjs).

/** 줄 바꿈이 섞인 글에서 앞뒤 공백을 지우고 빈 줄을 뺀 줄 목록. 목록 칸(메뉴·사람·질문)이 모두 이 줄 단위다. */
export const lines = (t) => String(t || "").split("\n").map((s) => s.trim()).filter(Boolean);

/** 한 값이 비었는지(공백만이면 빈 것). */
const blank = (s) => !String(s || "").trim();

/** 메뉴·가격표·수업 줄 "★ 이름 7,000원 - 설명" 을 항목 목록으로. 가격이 없으면 가격 칸 없이 이름만. */
export function parseItems(text) {
  return lines(text).map((ln) => {
    const star = /^★\s*/.test(ln), rest = ln.replace(/^★\s*/, "");
    const [left, ...d] = rest.split(/\s+-\s+/);
    const m = left.match(/^(.*?)\s+([\d,]+원~?)$/);
    const it = { name: m ? m[1] : left, star };
    if (m) it.price = m[2];
    if (d.length) it.desc = d.join(" - ");
    return it;
  });
}

/** 사람 줄 "이름 / 하는 일 - 한 줄" 을 목록으로. 하는 일이 없으면 빈 글자. */
export function parsePeople(text) {
  return lines(text).map((ln) => {
    const [who, ...d] = ln.split(/\s+-\s+/), [name, role] = who.split(/\s*\/\s*/);
    return { name: name || who, role: role || "", line: d.join(" - ") };
  });
}

/** 질문 "Q. …" 다음 줄 "A. …" 짝을 목록으로. 짝이 안 맞는 줄은 버린다. */
export function parseFaq(text) {
  const out = []; let q = null;
  for (const ln of lines(text)) {
    if (/^Q\.\s*/i.test(ln)) q = ln.replace(/^Q\.\s*/i, "");
    else if (/^A\.\s*/i.test(ln) && q) { out.push({ q, a: ln.replace(/^A\.\s*/i, "") }); q = null; }
  }
  return out;
}

/** 쉼표·줄바꿈으로 나눈 말 목록(편의시설·진료과목). */
export const parseTags = (t) => String(t || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);

/** 가격 칸 정리: 숫자만 쓰면 "7,000원"으로, 이미 원·~가 붙었으면 그대로 둔다(사장님이 쓴 가격은 바꾸지 않는다는 원칙에서, 숫자만 쓴 경우의 표기만 맞춘다). */
const price = (s) => { const x = String(s || "").trim(); return /^[\d,]+$/.test(x) ? Number(x.replace(/,/g, "")).toLocaleString("ko-KR") + "원" : x; };

/** 항목 하나씩 입력한 칸(메뉴·사람·질문)을 본문의 줄 형식으로 바꾼다. 이름(질문)이 빈 항목은 버린다. kind = list·people·faq. */
export function rowsToText(kind, rows) {
  const t = (s) => String(s || "").replace(/\s*\n\s*/g, " ").trim();
  return (rows || []).map((r) => {
    if (kind === "faq") return t(r.q) && t(r.a) ? `Q. ${t(r.q)}\nA. ${t(r.a)}` : "";
    if (kind === "people") return t(r.name) ? `${t(r.name)}${t(r.role) ? " / " + t(r.role) : ""}${t(r.line) ? " - " + t(r.line) : ""}` : "";
    return t(r.name) ? `${r.star ? "★ " : ""}${t(r.name).replace(/\s+-\s+/g, " ")}${price(r.price) ? " " + price(r.price) : ""}${t(r.desc) ? " - " + t(r.desc) : ""}` : "";
  }).filter(Boolean).join("\n");
}

/** 칸 묶음 [머리줄] + "항목: 값" 줄. 값이 여러 줄이면 이어 쓴다(양식 문서의 읽는 규칙과 같다). */
const kv = (k, v) => (blank(v) ? [] : [`${k}: ${String(v).trim()}`]);

/** 접수 메일 본문. v = 사장님이 쓴 값, mods = 켠 구역 키 목록, ind = 업종 설정(목록 머리줄 이름용). 빈 칸은 줄째 뺀다. */
export function buildBody(v, mods, ind) {
  const out = ["[기본]", ...kv("업소명", v.name), ...kv("업종", v.kind), ...kv("한줄소개", v.tagline), ...kv("주소", v.addr),
    ...kv("전화", v.tel), ...(blank(v.tel) ? [] : [`전화공개: ${v.telPublic ? "예" : "아니오"}`]),
    ...kv("영업시간", v.hours), ...kv("휴무", v.closed), ...kv("소개", v.intro)];
  const on = (k) => mods.includes(k);
  const sec = (head, rows) => { if (rows.length) out.push("", `[${head}]`, ...rows); };
  if (on("notice") && !blank(v.noticeText)) sec("공지", [...kv("기간", `${blank(v.noticeFrom) ? "" : v.noticeFrom.trim() + " "}~ ${String(v.noticeTo || "").trim()}`), ...kv("내용", v.noticeText)]);
  if (on("list") && ind.list) sec(ind.list.title, lines(v.list));
  if (on("med")) sec("진료안내", [...kv("진료과목", v.medSubjects), ...kv("진료시간", v.medTime), ...kv("점심시간", v.medLunch), ...kv("야간·주말", v.medNight)]);
  if (on("people")) sec("사람", lines(v.people));
  if (on("amen")) sec("편의시설", blank(v.amen) ? [] : [parseTags(v.amen).join(", ")]);
  if (on("way")) sec("찾아오는 길", [...kv("층·호수", v.wayFloor), ...kv("출입구", v.wayEnter), ...kv("주차", v.wayPark)]);
  if (on("book")) sec("예약·문의", [...kv("방법", v.bookWay), ...kv("예약 링크", v.bookLink)]);
  if (on("faq")) sec("자주 묻는 질문", lines(v.faq));
  return out.join("\n");
}

/** 메일 제목: "[홈페이지] 가게 이름". 접수 에이전트가 이 머리말로 접수 메일만 골라 읽는다(docs/feedback-mail.md). */
export const buildSubject = (prefix, name) => `${prefix} ${String(name || "").trim()}`.trim();

/** mailto 주소와 길이 경고. 메일 앱마다 긴 주소를 자르는 한계가 달라 max 를 넘으면 tooLong 으로 알려 "본문 복사"를 권한다. 줄바꿈은 메일 앱 호환을 위해 \r\n. */
export function buildMailto(to, subject, body, max) {
  const url = `mailto:${to || ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;
  return { url, tooLong: url.length > max };
}

/** 필수 칸 점검: 업소명·주소, 공지를 켰으면 끝나는 날(공지는 끝나는 날이 없으면 안 내려가므로 필수). 문제 목록 [{key, msg}] 을 돌려준다. */
export function validate(v, mods) {
  const bad = [];
  if (blank(v.name)) bad.push({ key: "name", msg: "업소명을 써 주세요." });
  if (blank(v.addr)) bad.push({ key: "addr", msg: "주소를 써 주세요." });
  if (mods.includes("notice") && !blank(v.noticeText) && blank(v.noticeTo)) bad.push({ key: "noticeTo", msg: "공지가 끝나는 날을 써 주세요. 그다음 날 자동으로 내려갑니다." });
  return bad;
}
