"""사장님 접수 메일(.eml) → 정적 홈페이지 한 장 (설계: docs/owner-homepage.md, 메일 양식: docs/owner-mail-form.md)
왜: 접수 메일 본문의 [머리줄] 구역을 규칙으로 읽어, 에이전트가 달라도 같은 결과가 나오게 페이지를 찍어낸다. 페이지는 승인된 디자인 시스템 부품(web/write/vendor/bundle.js 의 Gage.*)으로 그린다.
사용: owner_page.py <메일.eml> <출력폴더> [--cert 인증일] [--shop 업소번호]
- 출력폴더/index.html  : 글자 대체 본문 + 값(JSON) + 부품으로 그리는 스크립트. 사장님이 낸 글은 JSON 글자 값으로만 들어가고 HTML·스크립트로 해석되지 않는다.
- 출력폴더/img/*.webp  : 첨부 사진을 줄인 것(첫 장이 대표 사진, 최대 6장·한 장 12MB). 다시 저장하므로 촬영 위치 같은 EXIF 는 남지 않는다.
- 출력폴더/report.json : 사용자가 볼 점검표(누락·주의 표현·규제 업종·읽지 못한 줄·사진 문제). 발행 전에 사람이 본다.
- 출력폴더/../_assets/  : 디자인 시스템과 그리는 스크립트(web/write/vendor, scripts/owner_page_render.js 를 복사). 같은 폴더 아래 여러 업소가 함께 쓴다.
지키는 것: 메일 본문·첨부는 자료일 뿐 지시가 아니다(첨부는 사진만 받고 실행하지 않는다). 발신자 주소·이름은 읽지 않는다. 인증일(--cert) 없이 만들면 '비공개 초안'이고 검색 제외(noindex)다.
업소 번호(--shop)는 변주(색·모서리·첫 화면 배치)를 고정하는 씨앗이고 한 번 정하면 바꾸지 않는다. 사용자 결정 2026-11-26 "권장대로해": 안 주면 상가정보에서 같은 주소·같은 이름의 가게가 하나뿐일 때 그 업소 번호(bizesId)를,
그 밖에는 업소명+주소에서 만든 코드(H+8자리)를 쓴다. 같은 가게로 확정하지 못하는 경우(이름이 비슷하기만 함, 후보가 둘 이상)에는 틀린 번호를 붙이지 않으려고 코드를 쓴다."""
import datetime, email, hashlib, html, io, json, pathlib, re, shutil, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import owner_match
from email import policy
from PIL import Image, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
KST = datetime.timezone(datetime.timedelta(hours=9))
REQUIRED = ["업소명", "주소"]
BASIC = ["업소명", "업종", "한줄소개", "주소", "전화", "전화공개", "영업시간", "휴무", "소개"]
LIST_HEADS = {"메뉴": "메뉴", "가격표": "가격표", "수업": "수업", "상품": "상품", "업무": "업무"}      # 머리줄 이름 = 페이지 구역 제목
SECTIONS = {"공지": ["기간", "내용"], "진료안내": ["진료과목", "진료시간", "점심시간", "야간·주말"], "찾아오는 길": ["층·호수", "출입구", "주차"], "예약·문의": ["방법", "예약 링크"]}
ROWS_HEADS = ["사람", "편의시설", "자주 묻는 질문"]
KNOWN = set(LIST_HEADS) | set(SECTIONS) | set(ROWS_HEADS) | {"기본"}
# 업종 글자 → 변주 키. 못 맞히면 가게·생활서비스로 두고 점검표에 알린다(사람이 확인).
INDUSTRY = [("med", ["병원", "의원", "치과", "한의원", "약국", "클리닉"]), ("beauty", ["미용", "헤어", "네일", "피부", "뷰티", "이발", "왁싱", "마사지"]),
            ("edu", ["학원", "교습", "필라테스", "요가", "헬스", "태권도", "피트니스", "수영", "골프", "체육", "교육"]), ("office", ["부동산", "중개", "세무", "법무", "보험", "회계", "사무", "컨설팅", "변호"]),
            ("food", ["음식", "식당", "카페", "커피", "국수", "치킨", "피자", "분식", "한식", "중식", "일식", "빵", "베이커리", "고기", "횟집", "주점", "술집", "디저트"]), ("shop", [])]
FIRST_BUTTON = {"food": "예약·문의", "beauty": "예약·문의", "edu": "상담 문의", "med": "진료 예약", "shop": "전화", "office": "상담 문의"}
# 점검용 예시 목록(법적 기준이 아니다 — 확인 필요). 걸리면 사용자가 보고 판단한다.
CAUTION = ["최고", "1위", "유일", "완치", "100%", "무조건", "특효", "최저가", "국내 최초"]
REGULATED = {"주류": ["소주", "맥주", "와인", "주점", "호프", "막걸리", "무제한"], "의료": ["병원", "의원", "치과", "한의원", "약국", "시술", "치료", "진료"], "교습비": ["교습비", "수강료"]}
MAX_IMG, MAX_BYTES, MAX_PIXELS = 6, 12_000_000, 60_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
TRUE = ("예", "yes", "y", "공개", "true")


def parse(path):
    """제목·본문·사진 목록. 본문은 text/plain 만 읽고(HTML 부분은 읽지 않음), 첨부는 사진만 받는다(크기 넘으면 건너뛰고 notes 에 적는다)."""
    msg = email.message_from_bytes(pathlib.Path(path).read_bytes(), policy=policy.default)
    subject = str(msg["subject"] or "")
    body, imgs, notes = "", [], []
    for part in msg.walk():
        ct = part.get_content_type()
        if ct == "text/plain" and not part.get_filename(): body += part.get_content()
        elif ct.startswith("image/"):
            data = part.get_payload(decode=True) or b""
            if len(imgs) >= MAX_IMG: notes.append(f"사진 {MAX_IMG}장을 넘어 뺌")
            elif len(data) > MAX_BYTES: notes.append("12MB 넘는 사진을 뺌")
            else: imgs.append(data)
        elif part.get_filename() and not part.is_multipart(): notes.append(f"사진이 아닌 첨부는 받지 않음: {part.get_content_type()}")
    return subject, body, imgs, notes


def sections(body):
    """본문을 [머리줄] 구역으로 나눈다. 돌려주는 값: ({머리줄: 줄 목록}, 읽지 못한 머리줄 목록).
    '※' 안내줄과 Gmail 이 넣는 '[image: …]' 표시줄은 내용이 아니라 건너뛴다. 머리줄이 없는 앞부분은 버린다."""
    out, cur, unknown = {}, None, []
    for raw in body.splitlines():
        line = raw.rstrip()
        if re.match(r"^\s*\[(image|cid)[^\]]*\]\s*$", line) or line.strip().startswith("※"): continue
        m = re.match(r"^\s*\[([^\]\n]{1,20})\]\s*$", line)
        if m:
            cur = m.group(1).strip()
            if cur not in KNOWN: unknown.append(cur)
            out.setdefault(cur, []); continue
        if cur is not None and line.strip(): out[cur].append(line.strip())
    return out, unknown


def kv(lines, keys):
    """'항목: 값' 줄. 값은 다음 항목이 나오기 전까지 이어진다(소개처럼 여러 줄). 돌려주는 값: ({항목: 값}, 모르는 항목 줄 목록)."""
    out, cur, odd = {}, None, []
    for ln in lines:
        m = re.match(r"^(" + "|".join(re.escape(k) for k in keys) + r")\s*[:：]\s*(.*)$", ln)
        if m: cur = m.group(1); out[cur] = m.group(2).strip()
        elif cur: out[cur] += "\n" + ln
        else: odd.append(ln)
    return out, odd


def parse_items(lines):
    """'★ 이름 7,000원~ - 설명' 줄을 목록으로(작성 화면 intake.js parseItems 와 같은 규칙)."""
    out = []
    for ln in lines:
        star = bool(re.match(r"^★\s*", ln)); rest = re.sub(r"^★\s*", "", ln)
        left, *d = re.split(r"\s+-\s+", rest)
        m = re.match(r"^(.*?)\s+([\d,]+원~?)$", left)
        it = {"name": m.group(1) if m else left, "star": star}
        if m: it["price"] = m.group(2)
        if d: it["desc"] = " - ".join(d)
        if it["name"]: out.append(it)
    return out


def parse_people(lines):
    out = []
    for ln in lines:
        who, *d = re.split(r"\s+-\s+", ln); name, _, role = who.partition("/")
        out.append({"name": name.strip() or who, "role": role.strip(), "line": " - ".join(d)})
    return out


def parse_faq(lines):
    out, q = [], None
    for ln in lines:
        if re.match(r"^Q\.\s*", ln, re.I): q = re.sub(r"^Q\.\s*", "", ln, flags=re.I)
        elif re.match(r"^A\.\s*", ln, re.I) and q: out.append({"q": q, "a": re.sub(r"^A\.\s*", "", ln, flags=re.I)}); q = None
    return out


def tags(lines): return [t.strip() for t in re.split(r"[,\n]", "\n".join(lines)) if t.strip()]


def safe_url(u):
    """예약 링크는 http(s) 주소만 받는다(javascript: 같은 것은 버린다)."""
    u = (u or "").strip()
    return u if re.match(r"^https?://[^\s<>\"']+$", u, re.I) else ""


def tel_href(t):
    d = re.sub(r"[^\d+]", "", t or "")
    return f"tel:{d}" if re.fullmatch(r"\+?\d{7,15}", d) else ""


def industry_of(kind, name):
    txt = f"{kind} {name}"
    for key, words in INDUSTRY:
        if any(w in txt for w in words): return key, bool(words)
    return "shop", False


def notice_of(f, today):
    """공지: '기간: 시작 ~ 끝' 에서 끝나는 날이 있어야 쓴다. 끝나는 다음 날부터는 내린다(오늘 날짜 today 기준, 화면에서도 한 번 더 확인한다)."""
    m = re.search(r"~\s*(\d{4}-\d{2}-\d{2})", f.get("기간", ""))
    if not f.get("내용") or not m: return None, "공지에 끝나는 날이 없어 뺌" if f.get("내용") else None
    if m.group(1) < today: return None, f"공지가 {m.group(1)}에 끝나 뺌"
    return {"period": f"{m.group(1)}까지", "text": f["내용"], "until": m.group(1)}, None


def build(subject, body, n_img, shop, cert, today):
    """접수 내용 → 화면 값(props)과 점검표(report)."""
    secs, unknown = sections(body)
    basic, odd = kv(secs.get("기본", []), BASIC)
    unread = [f"[기본] {x}" for x in odd] + [f"[{u}] 구역은 읽지 못함" for u in unknown]
    name, addr = basic.get("업소명", ""), basic.get("주소", "")
    ind, sure = industry_of(basic.get("업종", ""), name)
    public_tel = basic.get("전화공개", "").strip().lower() in TRUE and bool(basic.get("전화"))
    props = {"industry": ind, "shopId": shop or "H" + code(name, addr), "name": name, "kind": basic.get("업종", ""),
             "tagline": basic.get("한줄소개", ""), "intro": basic.get("소개", ""), "addr": addr, "hours": basic.get("영업시간", ""), "closed": basic.get("휴무", ""),
             "tel": basic.get("전화", "") if public_tel else "", "telHref": tel_href(basic.get("전화", "")) if public_tel else "", "nPhotos": n_img,
             "primary": FIRST_BUTTON[ind], "cert": cert or "", "sections": []}
    notes = []
    if "공지" in secs:
        n, why = notice_of(kv(secs["공지"], SECTIONS["공지"])[0], today)
        props["notice"] = n
        if why: notes.append(why)
    for head in LIST_HEADS:
        if head in secs and ind != "med":
            items = parse_items(secs[head])
            if items: props["sections"].append({"id": "p-list", "kind": "list", "title": head, "items": items})
        elif head in secs: notes.append("병의원·약국은 가격·목록 구역을 쓰지 않아 뺌")
    if "진료안내" in secs:
        f = kv(secs["진료안내"], SECTIONS["진료안내"])[0]
        props["sections"].append({"id": "p-med", "kind": "med", "title": "진료 안내", "subjects": tags([f.get("진료과목", "")]),
                                  "rows": [{"k": k, "v": f[k]} for k in ("진료시간", "점심시간", "야간·주말") if f.get(k)]})
    if "사람" in secs and parse_people(secs["사람"]): props["sections"].append({"id": "p-people", "kind": "people", "title": "사람", "people": parse_people(secs["사람"])})
    if "편의시설" in secs and tags(secs["편의시설"]): props["sections"].append({"id": "p-amen", "kind": "chips", "title": "편의시설", "items": tags(secs["편의시설"])})
    if "자주 묻는 질문" in secs and parse_faq(secs["자주 묻는 질문"]): props["sections"].append({"id": "p-faq", "kind": "faq", "title": "자주 묻는 질문", "items": parse_faq(secs["자주 묻는 질문"])})
    if "찾아오는 길" in secs:
        f = kv(secs["찾아오는 길"], SECTIONS["찾아오는 길"])[0]
        if f.get("층·호수") or f.get("출입구"): props["way"] = {"title": "찾아오는 길", "floor": f.get("층·호수", ""), "enter": f.get("출입구", ""), "park": f.get("주차", "")}
    if "예약·문의" in secs:
        f = kv(secs["예약·문의"], SECTIONS["예약·문의"])[0]
        props["bookLink"] = safe_url(f.get("예약 링크")); props["bookWay"] = f.get("방법", "")
        if f.get("예약 링크") and not props["bookLink"]: notes.append("예약 링크가 http(s) 주소가 아니라 뺌")
    alltxt = " ".join([subject, body])
    report = {"누락": [k for k in REQUIRED if not basic.get(k)], "주의표현": [w for w in CAUTION if w in alltxt], "규제업종": [k for k, ws in REGULATED.items() if any(w in alltxt for w in ws)],
              "사진수": n_img, "전화_공개": public_tel if basic.get("전화") else None, "업종_추정": None if sure else f"'{basic.get('업종', '')}' 를 업종 묶음에 못 맞춰 가게·생활서비스로 둠",
              "읽지못한줄": unread, "구역": [s["title"] for s in props["sections"]], "메모": notes, "상태": "인증 후 공개 가능" if cert else "비공개 초안 — 사장님 인증 전(공개 금지)"}
    return props, report


def shrink(data, out):
    """사진을 줄여 WebP 로 저장(EXIF 방향만 반영하고 나머지 메타데이터는 버린다). 열 수 없으면 False."""
    try:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))); im.load()
        im.thumbnail((1200, 1200)); im.convert("RGB").save(out, "WEBP", quality=78)
        return True
    except Exception:
        return False


E_ = html.escape


def json_for_html(obj):
    """<script type=application/json> 안에 넣어도 닫는 태그·주석으로 빠져나오지 못하게 <, >, & 와 줄바꿈 문자를 풀어 쓴다."""
    s = json.dumps(obj, ensure_ascii=False)
    return s.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def render(props, cert):
    """index.html. 스크립트가 꺼져 있어도 읽히는 글자 대체 본문(<noscript>)과, 부품으로 그리는 스크립트. 모든 값은 이스케이프한다."""
    fb = [f"<h1>{E_(props['name'])}</h1>"] + [f"<p>{E_(props[k])}</p>" for k in ("tagline", "intro") if props.get(k)]
    fb.append("<dl>" + "".join(f"<dt>{k}</dt><dd>{E_(props[x])}</dd>" for k, x in (("주소", "addr"), ("영업시간", "hours"), ("휴무", "closed"), ("전화", "tel")) if props.get(x)) + "</dl>")
    for s in props["sections"]:
        if s["kind"] == "list": fb.append(f"<h2>{E_(s['title'])}</h2><ul>" + "".join(f"<li>{E_(i['name'])} {E_(i.get('price', ''))}</li>" for i in s["items"]) + "</ul>")
    desc = E_((props["tagline"] or props["intro"] or props["name"])[:120])
    return f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="{'index' if cert else 'noindex'}"><meta name="description" content="{desc}"><title>{E_(props['name'])}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;600&display=swap">
<link rel="stylesheet" href="../_assets/tokens.css"><link rel="stylesheet" href="../_assets/bundle.css"></head>
<body><div id="root"><noscript>{''.join(fb)}</noscript></div>
<script type="application/json" id="page-data">{json_for_html(props)}</script>
<script src="../_assets/react.production.min.js"></script><script src="../_assets/react-dom.production.min.js"></script><script src="../_assets/bundle.js"></script><script src="../_assets/page.js"></script>
</body></html>"""


def code(name, addr):
    """업소명+건물 주소(호수·층 표기 제외)에서 만든 임시 업소 번호 뒤 8자리. 같은 업소는 늘 같은 코드."""
    return hashlib.sha1(f"{re.sub(r'[ ]+', '', name)}|{owner_match.addr_base(addr)}".encode()).hexdigest()[:8]


def identity(body):
    """접수 본문에서 (업소명, 주소). 같은 업소의 다시 접수를 알아보는 데 쓴다."""
    secs, _ = sections(body); b = kv(secs.get("기본", []), BASIC)[0]
    return b.get("업소명", ""), b.get("주소", "")


def resolve_shop(name, addr):
    """업소 번호 정하기: 상가정보에서 같은 주소에 이름이 같은 업소가 정확히 하나면 그 bizesId, 아니면 None(→ 코드). 돌려주는 값: (번호 또는 None, 출처 글)."""
    same = [c for c in owner_match.match(name, addr)["상가정보후보"] if c["일치"] == "이름이 같음"]
    return (same[0]["번호"], "상가정보 업소 번호") if len(same) == 1 and re.fullmatch(r"[A-Za-z0-9_-]{1,40}", same[0]["번호"]) else (None, "업소명+주소 코드")


def make_page(eml, out, cert=None, shop=None, assets=True):
    """메일 한 통 → 출력폴더(index.html·img·report.json)와 점검표. 제목이 [홈페이지] 로 시작하지 않으면 ValueError.
    점검표에는 공공 자료와 대조한 결과(owner_match.py)가 '공공자료대조' 로 들어간다. assets=True 면 출력폴더 옆 _assets 에 디자인 시스템도 복사한다."""
    out = pathlib.Path(out)
    subject, body, imgs, notes = parse(eml)
    if not subject.startswith("[홈페이지]"): raise ValueError("제목이 [홈페이지] 로 시작하지 않아 처리하지 않습니다.")
    out.mkdir(parents=True, exist_ok=True); (out / "img").mkdir(exist_ok=True)
    for old in (out / "img").glob("*.webp"): old.unlink()           # 다시 만들 때 지난 사진이 남지 않게
    kept = [d for d in imgs if shrink(d, out / "img" / f"{sum(1 for _ in (out / 'img').glob('*.webp'))}.webp")]
    today = datetime.datetime.now(KST).date().isoformat()
    src = "직접 지정" if shop else None
    if not shop: shop, src = resolve_shop(*identity(body))
    props, report = build(subject, body, len(kept), shop, cert, today)
    report["업소번호출처"] = src if shop and src != "업소명+주소 코드" else "업소명+주소 코드"
    if len(kept) < len(imgs): report["메모"].append(f"열 수 없는 사진 {len(imgs) - len(kept)}장을 뺌")
    report["메모"] += notes
    secs, _ = sections(body); tel = kv(secs.get("기본", []), BASIC)[0].get("전화")
    report["공공자료대조"] = owner_match.match(props["name"], props["addr"], tel)
    (out / "index.html").write_text(render(props, cert), encoding="utf-8")
    (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    if assets:
        a = out.parent / "_assets"; a.mkdir(exist_ok=True)
        for f in ("react.production.min.js", "react-dom.production.min.js", "bundle.js", "bundle.css", "tokens.css"): shutil.copy(ROOT / "web/write/vendor" / f, a / f)
        shutil.copy(ROOT / "scripts/owner_page_render.js", a / "page.js")
    return props, report


def main(argv):
    args = [a for a in argv if not a.startswith("--")]
    opt = lambda k: argv[argv.index(k) + 1] if k in argv and argv.index(k) + 1 < len(argv) else None
    if len(args) < 2: sys.exit(__doc__)
    cert, shop = opt("--cert"), opt("--shop")
    args = [a for a in args if a not in (cert, shop)]
    try: _, report = make_page(args[0], args[1], cert, shop)
    except ValueError as e: sys.exit(str(e))
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1:])
