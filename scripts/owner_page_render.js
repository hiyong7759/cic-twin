// 사장님 홈페이지를 그리는 스크립트. scripts/owner_page.py 가 만든 값(#page-data, 글자 JSON)을 읽어 승인된 디자인 시스템 부품(window.Gage)으로 그린다.
// 왜: 사장님이 낸 글은 HTML 로 해석되지 않고 부품의 글자 값으로만 들어간다. 이 파일은 우리가 쓴 코드이며 사장님 입력은 실행되지 않는다.
// 작성 화면 미리보기(web/write/write.js previewTree)와 같은 부품·같은 배치 규칙을 쓴다. 화면 구성이 바뀌면 둘을 함께 고친다.
(function () {
  var G = window.Gage, h = window.React.createElement;
  var P = JSON.parse(document.getElementById("page-data").textContent);
  var today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);          // KST 날짜
  var DAYS = ["일", "월", "화", "수", "목", "금", "토"];

  /** 영업시간 글자에서 오늘 영업 상태를 계산한다. 시간대가 정확히 하나일 때만 계산하고, 복잡하면(쉬는 시간·요일별 시간) 보여 주지 않는다(틀리게 말하느니 말하지 않는다). */
  function statusOf(hours, closed, now) {
    var r = (hours || "").match(/(\d{1,2}):(\d{2})\s*[~\-–]\s*(\d{1,2}):(\d{2})/g);
    if (!r || r.length !== 1) return null;
    var m = r[0].match(/(\d{1,2}):(\d{2})\s*[~\-–]\s*(\d{1,2}):(\d{2})/), a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    if (b <= a || /요일별|평일|주말|토|일/.test(hours.replace(/매일/g, ""))) return null;
    var kst = new Date(now + 9 * 3600e3), d = kst.getUTCDay(), t = kst.getUTCHours() * 60 + kst.getUTCMinutes();
    var off = (closed || "").match(/매주\s*([일월화수목금토])요일/);
    if (/연중무휴|무휴/.test(closed || "")) off = null;
    else if ((closed || "").trim() && !off) return null;                                // 휴무 문구를 못 읽으면 말하지 않는다
    if (off && DAYS[d] === off[1]) return { state: "closed", label: "오늘 휴무" };
    if (t >= a && t < b) return { state: "open", label: "영업 중 · " + m[3].padStart(2, "0") + ":" + m[4] + "까지" };
    return { state: "closed", label: "영업 종료" };
  }

  var facts = [{ k: "주소", v: P.addr }].concat(P.hours ? [{ k: "영업시간", v: P.hours }] : [], P.closed ? [{ k: "휴무", v: P.closed }] : [], P.tel ? [{ k: "전화", v: P.tel }] : []);
  var sec = function (id, title) { return h.apply(null, [G.Section, { id: id, title: title, key: id }].concat([].slice.call(arguments, 2))); };
  var photos = []; for (var i = 1; i < P.nPhotos; i++) photos.push("img/" + i + ".webp");
  var navItems = [];
  var main = [];
  if (P.notice && P.notice.until >= today) main.push(h(G.Notice, { key: "n", period: P.notice.period, text: P.notice.text }));
  if (P.intro) main.push(h(G.Intro, { key: "i", text: P.intro }));
  main.push(h(G.FactList, { key: "fn", show: "narrow", title: "기본 정보", rows: facts }));
  P.sections.forEach(function (s) {
    var node = null;
    if (s.kind === "list") {
      var picks = s.items.filter(function (x) { return x.star; });
      node = sec(s.id, s.title, picks.length >= 2 && (P.industry === "food" || P.industry === "shop") ? h(G.Highlights, { items: picks.slice(0, 3) }) : null, h(G.ItemList, { items: s.items }));
    } else if (s.kind === "med") node = sec(s.id, s.title, h(G.MedHours, { subjects: s.subjects, rows: s.rows }));
    else if (s.kind === "people") node = sec(s.id, s.title, h(G.PeopleList, { people: s.people }));
    else if (s.kind === "chips") node = sec(s.id, s.title, h(G.ChipList, { items: s.items }));
    else if (s.kind === "faq") node = sec(s.id, s.title, h(G.FaqList, { items: s.items }));
    if (node) { main.push(node); navItems.push({ id: s.id, label: s.title }); }
  });
  if (photos.length >= 2) { main.push(sec("p-photos", "사진", h(G.PhotoGrid, { photos: photos }))); navItems.push({ id: "p-photos", label: "사진" }); }
  var wayProps = P.way && { title: P.way.title, floor: P.way.floor || P.way.enter, enter: P.way.floor ? P.way.enter : "", park: P.way.park, href: "../../", mapLabel: "3D 지도 열기" };   // 층·호수가 비면 출입구를 앞에 둔다. 지도 링크는 /biz/<번호>/ 의 두 단계 위(지도 첫 화면)
  if (wayProps) main.push(h(G.WayBlock, Object.assign({ key: "wn", show: "narrow" }, wayProps)));
  var aside = [h(G.FactList, { key: "fw", show: "wide", title: "기본 정보", rows: facts })];
  if (wayProps) aside.push(h(G.WayBlock, Object.assign({ key: "ww", show: "wide" }, wayProps)));

  var actions = [];
  if (P.bookLink) actions.push({ label: P.primary, primary: true, href: P.bookLink });
  if (P.telHref) actions.push({ label: "전화", primary: !P.bookLink, href: P.telHref });
  var st = statusOf(P.hours, P.closed, Date.now());
  var badge = P.cert ? "사장님 제공 · 인증일 " + P.cert : "비공개 초안 — 사장님 인증 전 (공개 금지)";
  var tree = h(G.Page, { industry: P.industry, shopId: P.shopId },
    h(G.Hero, { kind: P.kind, name: P.name, tagline: P.tagline, hasPhoto: P.nPhotos > 0, photo: P.nPhotos > 0 ? "img/0.webp" : undefined, photoAlt: P.name + " 사진" },
      st ? h(G.StatusRow, { state: st.state, label: st.label, verified: badge }) : null, actions.length ? h(G.ActionBar, { actions: actions }) : null),
    navItems.length >= 3 ? h(G.SectionNav, { items: navItems }) : null,
    h(G.Layout, null, h(G.Main, null, main), h(G.Aside, null, aside)),
    h(G.Footer, { text: badge + " · 정보는 바뀔 수 있고, 수정은 접수 후 정해진 기간 안에 처리됩니다." }));
  window.ReactDOM.createRoot(document.getElementById("root")).render(tree);
})();
