"""사장님 접수 → 인증 → 발행 흐름 검사(scripts/owner_card.py, scripts/owner_match.py): 승인 없이는 발행 안 됨, 개인정보가 공개 폴더로 안 나감, 만료·수정 접수·내리기, 공공 자료 대조.
사용: .venv/bin/python scripts/qa/owner_flow_test.py   (임시 폴더만 쓴다. 실제 data/owner·web/biz 는 건드리지 않는다. data/raw 가 없으면 대조 검사는 건너뜀)"""
import datetime, json, os, pathlib, subprocess, sys, tempfile
from email.message import EmailMessage
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import owner_match
fails = []
def check(name, ok):
    print(("통과 " if ok else "실패 ") + name)
    if not ok: fails.append(name)

SENDER = "secret-sender@example.invalid"
def eml(d, subject, body, n=0):
    m = EmailMessage(); m["Subject"] = subject; m["From"] = SENDER; m["To"] = "x@example.invalid"; m.set_content(body)
    p = pathlib.Path(d) / f"m{len(list(pathlib.Path(d).glob('*.eml')))}.eml"; p.write_bytes(m.as_bytes()); return p

def body(name="시험 식당", addr="충북 진천군 덕산읍 예시로 1", extra="", tel="043-111-2222", pub="아니오"):
    return f"[기본]\n업소명: {name}\n업종: 한식 식당\n주소: {addr}\n전화: {tel}\n전화공개: {pub}\n소개: 시험용 소개입니다.\n{extra}\n[메뉴]\n멸치국수 7,000원\n"

with tempfile.TemporaryDirectory() as d:
    env = dict(os.environ, OWNER_DATA_DIR=str(pathlib.Path(d) / "owner"), OWNER_WEB_DIR=str(pathlib.Path(d) / "biz"))
    def card(*a):
        r = subprocess.run([sys.executable, str(ROOT / "scripts/owner_card.py"), *a], env=env, capture_output=True, text=True); return r.returncode, r.stdout + r.stderr
    W, O = pathlib.Path(d) / "biz", pathlib.Path(d) / "owner"
    m1 = eml(d, "[홈페이지] 시험 식당", body())
    rc, out = card("intake", str(m1), "--shop", "T100")
    check("접수: 카드·초안·점검표·원본 메일 보관", rc == 0 and (O / "T100/card.json").exists() and (O / "T100/draft/index.html").exists() and (O / "T100/report.json").exists() and (O / "T100/mail.eml").exists())
    check("접수 카드·점검표·초안에 발신자 주소가 없음(원본 메일에만 있음)", all(SENDER not in (O / "T100" / f).read_text(encoding="utf-8") for f in ("card.json", "report.json", "draft/index.html")) and SENDER in (O / "T100/mail.eml").read_text(encoding="utf-8"))
    check("접수 직후에는 공개 폴더가 비어 있음", not W.exists() or not list(W.glob("*/index.html")))
    check("인증 없이 발행 거부", card("publish", "T100", "--approval", "사용자: 올려 주세요")[0] != 0 and not (W / "T100").exists())
    check("인증 방법·미래 날짜 검증", card("certify", "T100", "--how", "문자")[0] != 0 and card("certify", "T100", "--how", "통화", "--date", "2999-01-01")[0] != 0)
    check("인증 기록(방법·날짜·만료예정)", card("certify", "T100", "--how", "통화", "--memo", "시험")[0] == 0 and json.loads((O / "T100/card.json").read_text())["인증"]["만료예정"] > datetime.date.today().isoformat())
    check("인증만으로는 공개되지 않음, 승인 말 없으면 거부", card("publish", "T100")[0] != 0 and card("publish", "T100", "--approval", "예")[0] != 0 and not (W / "T100").exists())
    rc, out = card("publish", "T100", "--approval", "사용자: 시험 식당 올려도 좋아")
    html_ = (W / "T100/index.html").read_text(encoding="utf-8") if (W / "T100/index.html").exists() else ""
    check("승인하면 발행: 공개 폴더에 index.html·사진 폴더·공통 디자인 파일", rc == 0 and html_ and (W / "T100/img").is_dir() and (W / "_assets/page.js").exists())
    check("공개 폴더에는 점검표·원본 메일·카드·발신자·전화(비공개)가 없음", not (W / "T100/report.json").exists() and not list(W.rglob("*.eml")) and not list(W.rglob("card.json")) and SENDER not in html_ and "043-111-2222" not in html_ and 'content="index"' in html_)
    idx = json.loads((W / "index.json").read_text(encoding="utf-8"))
    check("공개 목록에 올라가고 승인 말이 카드에 남음", [x["id"] for x in idx["items"]] == ["T100"] and json.loads((O / "T100/card.json").read_text())["공개"]["승인"].startswith("사용자:"))
    check("list 에 공개중 표시", "T100" in card("list")[1] and "공개중" in card("list")[1])
    # 수정 접수: 인증이 비워지고 재확인 전에는 새로 발행되지 않는다
    rc, out = card("intake", str(eml(d, "[홈페이지] 시험 식당", body(extra="[공지]\n기간: ~ 2999-01-01\n내용: 새 소식\n"))), "--shop", "T100")
    c = json.loads((O / "T100/card.json").read_text())
    check("수정 접수: 이전 인증을 비우고 이력에 남김, 공개 내용은 그대로", rc == 0 and c["인증"] is None and any("수정 접수" in x["일"] for x in c["이력"]) and (W / "T100/index.html").exists() and c["상태"].startswith("공개중"))
    check("재확인 전에는 발행 거부", card("publish", "T100", "--approval", "사용자: 다시 올려")[0] != 0)
    check("재확인 뒤 다시 발행", card("certify", "T100", "--how", "재확인")[0] == 0 and card("publish", "T100", "--approval", "사용자: 수정본 올려")[0] == 0 and "새 소식" in (W / "T100/index.html").read_text(encoding="utf-8"))
    check("내리기: 공개 폴더·목록에서 빠지고 카드는 남음", card("unpublish", "T100", "--why", "시험")[0] == 0 and not (W / "T100").exists() and json.loads((W / "index.json").read_text())["items"] == [] and json.loads((O / "T100/card.json").read_text())["상태"] == "내림")
    # 점검표를 사람이 봐야 하는 경우, 필수 칸 누락, 만료
    card("intake", str(eml(d, "[홈페이지] 과장", body(name="최고 식당", extra="소개: 우리가 1위입니다\n"))), "--shop", "T200"); card("certify", "T200", "--how", "방문")
    check("주의 표현이 있으면 --reviewed 없이는 발행 거부, 있으면 발행", card("publish", "T200", "--approval", "사용자: 올려")[0] != 0 and card("publish", "T200", "--approval", "사용자: 올려", "--reviewed", "과장 표현 확인함")[0] == 0)
    card("intake", str(eml(d, "[홈페이지] 주소없음", "[기본]\n업소명: 주소없음\n")), "--shop", "T300"); card("certify", "T300", "--how", "통화")
    check("필수 칸(주소) 누락이면 발행 거부", card("publish", "T300", "--approval", "사용자: 올려")[0] != 0 and not (W / "T300").exists())
    card("intake", str(eml(d, "[홈페이지] 오래전", body())), "--shop", "T400")
    old = (datetime.date.today() - datetime.timedelta(days=800)).isoformat()
    check("만료된 인증으로는 발행 거부", card("certify", "T400", "--how", "통화", "--date", old)[0] == 0 and card("publish", "T400", "--approval", "사용자: 올려")[0] != 0)
    check("제목이 [홈페이지] 가 아니면 접수 거부", card("intake", str(eml(d, "문의", body())), "--shop", "T500")[0] != 0 and not (O / "T500").exists())
    check("업소 번호에 경로 문자가 있으면 거부", card("intake", str(m1), "--shop", "../x")[0] != 0 and card("certify", "../x", "--how", "통화")[0] != 0 and not (pathlib.Path(d) / "x").exists())

# 업소 번호: 상가정보에서 이름이 같은 업소가 하나뿐이면 그 번호, 아니면 코드. 같은 업소 다시 접수는 같은 카드.
if owner_match.load() is not None:
    with tempfile.TemporaryDirectory() as d:
        env = dict(os.environ, OWNER_DATA_DIR=str(pathlib.Path(d) / "owner"), OWNER_WEB_DIR=str(pathlib.Path(d) / "biz"))
        def card2(*a): r = subprocess.run([sys.executable, str(ROOT / "scripts/owner_card.py"), *a], env=env, capture_output=True, text=True); return r.returncode, r.stdout + r.stderr
        by_addr, _ = owner_match.load()
        uniq = next(x for v in by_addr.values() for x in v if len(v) >= 1 and x["bizesNm"] not in ("", "업소명없음") and len(x["bizesNm"]) >= 3 and sum(1 for y in v if owner_match.name_match(x["bizesNm"], y["bizesNm"] + y["brchNm"]) == "same") == 1)
        rc, out = card2("intake", str(eml(d, "[홈페이지] a", body(name=uniq["bizesNm"], addr=uniq["rdnmAdr"]))))
        check("업소 번호: 상가정보에 같은 가게가 하나뿐이면 그 번호(bizesId)를 씀", rc == 0 and (pathlib.Path(d) / "owner" / uniq["bizesId"] / "card.json").exists() and "상가정보 업소 번호" in out)
        rc, out = card2("intake", str(eml(d, "[홈페이지] b", body(name="상가정보에없는새가게", addr="충북 진천군 덕산읍 새길 99"))))
        ids = sorted(p.name for p in (pathlib.Path(d) / "owner").iterdir())
        check("업소 번호: 못 찾으면 H+코드", rc == 0 and any(i.startswith("H") and len(i) == 9 for i in ids) and "업소명+주소 코드" in out)
        before = len(ids); card2("intake", str(eml(d, "[홈페이지] a2", body(name=uniq["bizesNm"], addr=uniq["rdnmAdr"] + ", 3층", extra="소개: 고침\n"))))
        card2("intake", str(eml(d, "[홈페이지] b2", body(name="상가정보에없는새가게", addr="충북 진천군 덕산읍 새길 99"))))
        check("같은 업소를 다시 접수하면 같은 카드(번호가 갈라지지 않음)", len(list((pathlib.Path(d) / "owner").iterdir())) == before)

# 공공 자료 대조
if owner_match.load() is None: print("건너뜀 공공 자료 대조(data/raw 없음)")
else:
    by_addr, lic_by = owner_match.load()
    q = next(x for v in by_addr.values() for x in v if x["bizesNm"] not in ("", "업소명없음") and len(x["bizesNm"]) >= 3)
    r = owner_match.match(q["bizesNm"], q["rdnmAdr"] + ", 2층")
    check("대조: 같은 주소·이름의 상가정보 업소 번호를 후보로 냄(호수 표기는 무시)", r["상가정보후보"] and r["상가정보후보"][0]["번호"] == q["bizesId"])
    check("대조: 없는 이름은 후보 없음, 다른 주소는 후보 없음", owner_match.match("존재하지않는상호가나다", q["rdnmAdr"])["상가정보후보"] == [] and owner_match.match(q["bizesNm"], "진천군 없는읍 없는길 1")["상가정보후보"] == [])
    k, (label, row) = next((k, v[0]) for k, v in lic_by.items() if v and (v[0][1]["DTL_SALS_STTS_NM"] or "") in owner_match.OPEN_ST and owner_match.digits(v[0][1]["TELNO"]) and len(owner_match.digits(v[0][1]["TELNO"])) >= 8 and len(v) == 1)
    nm, tel = row["BPLC_NM"].strip(), row["TELNO"]
    r1, r2 = owner_match.match(nm, row["ROAD_NM_ADDR"] or row["LOTNO_ADDR"], tel), owner_match.match(nm, row["ROAD_NM_ADDR"] or row["LOTNO_ADDR"], "010-9999-0000")
    check("대조: 인허가 영업 중·전화 일치/다름", r1["인허가"] and r1["인허가"][0]["영업중"] and r1["전화"] == "일치" and r2["전화"] == "다름")
    check("대조 결과에 사장님 전화번호 숫자가 없음", "9999" not in json.dumps(r2, ensure_ascii=False))
sys.exit(1 if fails else 0)
