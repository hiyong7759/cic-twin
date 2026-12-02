// web/write/intake.js(작성 화면의 본문·mailto·점검 계산) 시험. 사용: node scripts/qa/write_intake_test.mjs
// 왜: 메일 본문 형식이 어긋나면 접수 에이전트가 못 읽으므로 양식 문서의 예시와 같은 결과가 나오는지 확인한다.
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildBody, buildMailto, buildSubject, parseItems, parseFaq, parsePeople, validate } from "../../web/write/intake.js";

const inds = JSON.parse(fs.readFileSync(new URL("../../web/write/industries.json", import.meta.url))).industries;
const food = inds[0];
const v = { name: "보리밭 국수", kind: "국수·한식", tagline: "아침마다 직접 뽑는 생면 국수", addr: "충북 음성군 맹동면 예시로 12", tel: "043-000-1234", telPublic: true,
  hours: "매일 11:00~20:00", closed: "매주 월요일", intro: "밀가루 반죽부터 직접 합니다.",
  noticeFrom: "2026-12-01", noticeTo: "2026-12-31", noticeText: "단체 예약 받습니다.", list: "★ 멸치국수 7,000원 - 맑은 국물\n비빔국수 8,000원", amen: "주차,  포장" };

const body = buildBody(v, ["notice", "list", "amen"], food);
assert.match(body, /^\[기본\]\n업소명: 보리밭 국수\n업종: 국수·한식/);
assert.match(body, /전화공개: 예/);
assert.match(body, /\n\[공지\]\n기간: 2026-12-01 ~ 2026-12-31\n내용: 단체 예약 받습니다\./);
assert.match(body, /\n\[메뉴\]\n★ 멸치국수 7,000원 - 맑은 국물\n비빔국수 8,000원/);
assert.match(body, /\n\[편의시설\]\n주차, 포장$/);
assert.ok(!/\[자주 묻는 질문\]/.test(body), "끄거나 비운 구역은 머리줄째 빠져야 한다");
assert.ok(!/전화공개/.test(buildBody({ ...v, tel: "" }, [], food)), "전화가 없으면 전화공개 줄도 없다");

assert.deepEqual(parseItems("★ 멸치국수 7,000원 - 맑은 국물\n왕만두 5개 6,000원\n펌 60,000원~"), [
  { name: "멸치국수", star: true, price: "7,000원", desc: "맑은 국물" }, { name: "왕만두 5개", star: false, price: "6,000원" }, { name: "펌", star: false, price: "60,000원~" }]);
assert.deepEqual(parseFaq("Q. 포장돼요?\nA. 네\nA. 짝 없는 답"), [{ q: "포장돼요?", a: "네" }]);
assert.deepEqual(parsePeople("김단정 / 원장 - 경력 12년"), [{ name: "김단정", role: "원장", line: "경력 12년" }]);

assert.equal(buildSubject("[홈페이지]", " 보리밭 국수 "), "[홈페이지] 보리밭 국수");
const m = buildMailto("a@b.kr", "[홈페이지] 가", "가\n나", 1800);
assert.ok(m.url.startsWith("mailto:a@b.kr?subject=") && m.url.includes("%0D%0A") && !m.tooLong);
assert.ok(buildMailto("", "s", "가".repeat(900), 1800).tooLong, "긴 본문은 tooLong");

assert.deepEqual(validate({}, []).map((x) => x.key), ["name", "addr"]);
assert.deepEqual(validate({ name: "a", addr: "b", noticeText: "x" }, ["notice"]).map((x) => x.key), ["noticeTo"]);
assert.deepEqual(validate({ name: "a", addr: "b", noticeText: "x" }, []), [], "공지를 껐으면 끝나는 날을 묻지 않는다");
console.log("write_intake_test: 통과");

// 항목 입력 칸 → 본문 줄 (메뉴·사람·질문)
import { rowsToText } from "../../web/write/intake.js";
assert.equal(rowsToText("list", [{ name: "멸치국수", price: "7000", desc: "맑은 국물", star: true }, { name: "", price: "1" }, { name: "펌", price: "60,000원~" }]), "★ 멸치국수 7,000원 - 맑은 국물\n펌 60,000원~");
assert.equal(rowsToText("faq", [{ q: "포장돼요?", a: "네\n됩니다" }, { q: "답 없음", a: "" }]), "Q. 포장돼요?\nA. 네 됩니다");
assert.equal(rowsToText("people", [{ name: "김단정", role: "원장", line: "경력 12년" }, { name: "이하나" }]), "김단정 / 원장 - 경력 12년\n이하나");
console.log("write_intake_test(rows): 통과");
