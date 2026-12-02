"""사장님 접수 카드 관리: 접수 → 인증 기록 → 발행(공개 폴더로 옮기기) → 내리기. 설계: docs/owner-homepage.md §1·§3.
왜: 접수 메일이 홈페이지가 되기까지(통화·방문 인증, 사용자 승인) 누가 언제 무엇을 했는지를 업소마다 한 곳에 남기고, 승인 없이는 공개 폴더로 나가지 못하게 한다.
위치: 접수 카드 data/owner/<업소번호>/ — 원본 메일(발신자 주소가 들어 있음)·사진·인증 메모가 있어 git 에 올리지 않는다(.gitignore).
      공개 폴더 web/biz/<업소번호>/ — 사장님이 공개를 허락한 내용만(index.html·img). 점검표(report.json)·원본 메일·전화 대조 결과는 절대 옮기지 않는다.
사용: owner_card.py intake <메일.eml> [--shop 번호]            접수(카드 만들기·초안 페이지·점검표). 이미 인증된 업소의 수정 접수면 인증을 비우고 재확인을 요구한다
      owner_card.py certify <번호> --how 통화|방문|재확인 [--memo 글] [--date YYYY-MM-DD]
      owner_card.py publish <번호> --approval "사용자가 한 말" [--reviewed "점검표를 본 메모"]   사용자 승인 없이 발행하지 않는다
      owner_card.py unpublish <번호> [--why 글]                  폐업·만료·요청으로 내리기
      owner_card.py list                                         카드 목록(인증·공개·만료 상태)
지키는 것: 발행은 사용자가 한 승인 말을 인용해야만 한다(에이전트가 승인하지 않는다). 인증이 없거나 만료됐으면 발행하지 않는다. 필수 칸 누락은 발행하지 않는다.
주의 표현·규제 업종·영업 중이 아닌 인허가가 있으면 점검표를 사람이 봤다는 --reviewed 가 있어야 한다. 이 스크립트는 커밋·배포를 하지 않는다(공개 폴더에 파일을 놓을 뿐).
만료는 12개월(안, 사용자 승인 전)이다. 환경변수 OWNER_DATA_DIR·OWNER_WEB_DIR 로 폴더를 바꿀 수 있다(검사용)."""
import datetime, json, os, pathlib, re, shutil, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import owner_page

ROOT = pathlib.Path(__file__).resolve().parent.parent
OWNER = pathlib.Path(os.environ.get("OWNER_DATA_DIR") or ROOT / "data/owner")
WEB = pathlib.Path(os.environ.get("OWNER_WEB_DIR") or ROOT / "web/biz")
KST = datetime.timezone(datetime.timedelta(hours=9))
HOWS = ("통화", "방문", "재확인")
EXPIRE_DAYS = 365                                   # 12개월(안) — docs/owner-homepage.md §7 의 만료 기간, 사용자 승인 전
now = lambda: datetime.datetime.now(KST)
today = lambda: now().date().isoformat()


def die(msg): sys.exit(msg)


def check_id(i):
    """업소 번호는 폴더 이름이 된다. 경로를 벗어나는 글자를 막는다."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", i or ""): die(f"업소 번호 형식이 올바르지 않습니다: {i!r} (영문·숫자·_·- 만, 40자까지)")
    return i


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp"); tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8"); os.replace(tmp, path)


def load(i):
    p = OWNER / check_id(i) / "card.json"
    if not p.exists(): die(f"접수 카드가 없습니다: {i}")
    return json.loads(p.read_text(encoding="utf-8"))


def save(card): write_json(OWNER / card["id"] / "card.json", card)


def log(card, what, **kw): card["이력"].append({"때": now().isoformat(timespec="seconds"), "일": what, **kw})


def expiry(date): return (datetime.date.fromisoformat(date) + datetime.timedelta(days=EXPIRE_DAYS)).isoformat()


def known_id(eml):
    """같은 업소(업소명·주소가 같음)가 이미 접수돼 있으면 그 번호. 다시 접수가 새 번호로 갈라지지 않게 한다."""
    try: _, body, _, _ = owner_page.parse(eml)
    except Exception: return None
    name, addr = owner_page.identity(body)
    import owner_match
    norm = lambda s: re.sub(r"\s+", "", s or "")
    for p in sorted(OWNER.glob("*/card.json")):
        c = json.loads(p.read_text(encoding="utf-8"))
        if norm(c.get("이름")) == norm(name) and owner_match.addr_base(c.get("주소")) == owner_match.addr_base(addr): return c["id"]      # 호수·층 표기가 달라도 같은 건물 주소면 같은 업소
    return None


def intake(eml, shop=None):
    shop = shop or known_id(eml)
    with tempfile.TemporaryDirectory() as t:
        try: props, report = owner_page.make_page(eml, pathlib.Path(t) / "x", None, shop, assets=False)
        except ValueError as e: die(str(e))
        i = check_id(props["shopId"]); d = OWNER / i
        old = json.loads((d / "card.json").read_text(encoding="utf-8")) if (d / "card.json").exists() else None
        for sub in ("draft", "photos"): shutil.rmtree(d / sub, ignore_errors=True)
        d.mkdir(parents=True, exist_ok=True)
        shutil.copytree(pathlib.Path(t) / "x", d / "draft", ignore=shutil.ignore_patterns("report.json"))
        write_json(d / "report.json", report)
    shutil.copy(eml, d / "mail.eml")                # 원본(발신자 주소 포함, 이 폴더는 git 제외)
    card = old or {"id": i, "인증": None, "공개": None, "이력": []}
    card.update(이름=props["name"], 주소=props["addr"], 업종=props["industry"], 상태="접수")
    card.setdefault("번호출처", report["업소번호출처"])
    if old:
        if old.get("인증"): log(card, "수정 접수 — 이전 인증을 비움(전화·발신자 재확인 필요)", 이전인증=old["인증"]); card["인증"] = None
        else: log(card, "다시 접수")
        if old.get("공개"): card["상태"] = "공개중(수정 접수 — 재확인 전에는 공개 내용이 그대로)"
    else: log(card, "새 접수")
    save(card)
    print(f"접수 카드 {i} ({props['name']}, 번호 출처: {card['번호출처']}). 누락: {report['누락'] or '없음'} · 사진 {report['사진수']}장")
    for line in report["공공자료대조"]["요약"]: print("  -", line)
    return card


def certify(i, how, memo="", date=None):
    if how not in HOWS: die(f"--how 는 {'|'.join(HOWS)} 중 하나여야 합니다.")
    date = date or today()
    try: dd = datetime.date.fromisoformat(date)
    except ValueError: die("--date 는 YYYY-MM-DD 여야 합니다.")
    if dd > now().date(): die("인증일이 미래입니다.")
    card = load(i)
    card["인증"] = {"방법": how, "날짜": date, "메모": memo, "만료예정": expiry(date), "만료기준": "12개월(안, 사용자 승인 전)"}
    card["상태"] = "인증됨" if not card.get("공개") else card["상태"]
    log(card, f"인증 기록: {how}", 날짜=date); save(card)
    print(f"{i} 인증 기록 {how} {date} (만료예정 {expiry(date)}). 아직 공개되지 않았습니다 — 발행은 사용자 승인 뒤에.")


def update_index():
    items = []
    for p in sorted(WEB.glob("*/index.html")):
        c = OWNER / p.parent.name / "card.json"
        if c.exists():
            card = json.loads(c.read_text(encoding="utf-8"))
            if card.get("공개") and card.get("인증"): items.append({"id": card["id"], "name": card["이름"], "url": f"biz/{card['id']}/", "인증일": card["인증"]["날짜"], "만료예정": card["인증"]["만료예정"]})
    write_json(WEB / "index.json", {"about": "공개 중인 사장님 홈페이지 목록. scripts/owner_card.py 가 만든다. 직접 고치지 않는다.", "items": items})


def publish(i, approval, reviewed=None):
    card = load(i)
    if len((approval or "").strip()) < 5: die("--approval 에 사용자가 한 승인 말을 그대로 적어야 발행합니다(에이전트가 승인할 수 없습니다).")
    c = card.get("인증")
    if not c: die("인증 기록이 없어 발행하지 않습니다. 통화·방문 뒤 certify 로 기록하세요.")
    if c["만료예정"] < today(): die(f"인증이 {c['만료예정']}에 만료됐습니다. 재확인(certify --how 재확인) 뒤에 발행하세요.")
    with tempfile.TemporaryDirectory() as t:
        props, report = owner_page.make_page(OWNER / i / "mail.eml", pathlib.Path(t) / i, c["날짜"], i)
        review = bool(report["주의표현"] or report["규제업종"] or (report["공공자료대조"]["인허가"] and not any(x["영업중"] for x in report["공공자료대조"]["인허가"])))
        if report["누락"]: die(f"필수 칸이 비어 발행하지 않습니다: {report['누락']}")
        if review and not (reviewed or "").strip(): die(f"점검표를 사람이 봐야 합니다(주의 표현 {report['주의표현']}, 규제 업종 {report['규제업종']}, 인허가 {report['공공자료대조']['요약'][1:]}). 확인했다면 --reviewed \"본 내용\" 을 붙이세요.")
        dst = WEB / i; shutil.rmtree(dst, ignore_errors=True); dst.mkdir(parents=True)
        shutil.copy(pathlib.Path(t) / i / "index.html", dst / "index.html")                    # 점검표·원본 메일은 옮기지 않는다
        shutil.copytree(pathlib.Path(t) / i / "img", dst / "img")
        shutil.copytree(pathlib.Path(t) / "_assets", WEB / "_assets", dirs_exist_ok=True)
    card["공개"] = {"날짜": today(), "승인": approval.strip(), "점검확인": (reviewed or "").strip() or None}
    card["상태"] = "공개중"; log(card, "발행(공개 폴더에 놓음, 커밋·배포는 따로)", 승인=approval.strip()); save(card); update_index()
    print(f"발행: {dst.relative_to(ROOT) if dst.is_relative_to(ROOT) else dst}  (커밋·배포는 하지 않았습니다)")


def unpublish(i, why=""):
    card = load(i)
    shutil.rmtree(WEB / i, ignore_errors=True)
    card["공개"] = None; card["상태"] = "내림"; log(card, "내림", 이유=why); save(card); update_index()
    print(f"{i} 공개 폴더에서 내렸습니다. (커밋·배포는 따로)")


def list_cards():
    rows = []
    for p in sorted(OWNER.glob("*/card.json")):
        c = json.loads(p.read_text(encoding="utf-8")); a = c.get("인증")
        exp = " ⚠만료 지남 — 내려야 함" if c.get("공개") and a and a["만료예정"] < today() else ""
        rows.append(f"{c['id']}  {c['이름']}  [{c['상태']}]  인증 {a['방법'] + ' ' + a['날짜'] if a else '없음'}{exp}")
    print("\n".join(rows) or "접수 카드가 없습니다.")


def main(argv):
    if not argv: die(__doc__)
    opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv and argv.index(k) + 1 < len(argv) else d
    cmd, rest = argv[0], [a for a in argv[1:] if not a.startswith("--")]
    pos = [a for a in rest if a not in (opt("--shop"), opt("--how"), opt("--memo"), opt("--date"), opt("--approval"), opt("--reviewed"), opt("--why"))]
    if cmd == "intake" and pos: intake(pos[0], opt("--shop"))
    elif cmd == "certify" and pos and opt("--how"): certify(pos[0], opt("--how"), opt("--memo", ""), opt("--date"))
    elif cmd == "publish" and pos: publish(pos[0], opt("--approval"), opt("--reviewed"))
    elif cmd == "unpublish" and pos: unpublish(pos[0], opt("--why", ""))
    elif cmd == "list": list_cards()
    else: die(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
