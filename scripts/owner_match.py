"""사장님 접수 업소를 공공 자료의 같은 가게와 대조한다(읽기만 한다). 설계: docs/owner-homepage.md §1(공공자료 대조), §6(업소 번호).
왜: 인증(통화·방문) 전에 "이 가게가 진짜 있고 영업 중인지, 전화번호가 공공 자료와 같은지"를 미리 보여 주면 사용자가 확인할 것이 줄고, 사칭·폐업 가게를 걸러낸다.
무엇을 보나: 소진공 상가정보(업소 번호 bizesId·층), 행안부 업종별 인허가(영업 상태·폐업일·전화·갱신일). 주소가 같고 이름이 같거나 비슷한 것을 후보로 낸다(건물 지도의 매칭과 같은 규칙: scripts/scene/biz_match.py same_biz).
이 결과는 참고다. 같은 가게라고 확정하지 않으며, 인증은 사람이 한다. 사장님 전화번호는 결과에 숫자로 남기지 않고 일치 여부만 남긴다.
자료(data/raw)가 없으면 대조를 건너뛴다고 알린다(키·수집이 없는 환경에서도 생성기는 돈다)."""
import difflib, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OPEN_ST = {"영업중", "영업", "정상영업", "영업/정상", "영업개시", "정상"}
_cache = {}


def addr_base(a):
    """도로명주소에서 지역 접두와 호수(', 1층 103호')·괄호를 뺀 건물 주소."""
    a = re.sub(r"\(.*?\)", " ", a or ""); a = re.sub(r"\s*,.*$", "", a)
    a = re.sub(r"^(충청북도|충북)\s*", "", a.strip())
    return re.sub(r"\s+", " ", a).strip()


def flat(n): return re.sub(r"[()\s]|지점|점$", "", n or "")


def name_match(a, b):
    """같음 'same' / 한쪽이 다른 쪽에 들어감(3자 이상) 'part' / 글자가 많이 겹침 'like' / 아님 None."""
    fa, fb = flat(a), flat(b)
    if not fa or not fb: return None
    if fa == fb: return "same"
    if (len(fa) >= 3 and fa in fb) or (len(fb) >= 3 and fb in fa): return "part"
    return "like" if difflib.SequenceMatcher(None, fa, fb).ratio() >= 0.75 else None


def digits(t): return re.sub(r"\D", "", t or "")


def load():
    """data/raw 자료(처음 한 번만 읽는다). 없으면 None."""
    if "d" in _cache: return _cache["d"]
    try:
        sg = json.load(open(ROOT / "data/raw/sangga.json", encoding="utf-8"))["items"]
        lic = json.load(open(ROOT / "data/raw/license.json", encoding="utf-8"))
    except FileNotFoundError:
        _cache["d"] = None; return None
    by_addr = {}
    for q in sg: by_addr.setdefault(addr_base(q["rdnmAdr"]), []).append(q)
    lic_by = {}
    for svc, v in lic.items():
        for r in v["rows"]:
            a = r["ROAD_NM_ADDR"] or r["LOTNO_ADDR"]
            if (r["BPLC_NM"] or "").strip() and a: lic_by.setdefault(addr_base(a), []).append((v["label"], r))
    _cache["d"] = (by_addr, lic_by); return _cache["d"]


RANK = {"same": 0, "part": 1, "like": 2}
NAME_TEXT = {"same": "이름이 같음", "part": "이름이 한쪽에 들어감", "like": "이름이 비슷함"}


def match(name, addr, tel=None):
    """접수 업소(이름·주소·전화)를 공공 자료와 대조한 결과. 점검표에 그대로 넣는다.
    돌려주는 값: {"자료": 있음/없음, "상가정보후보": [...], "인허가": [...], "전화": "일치"/"다름"/"인허가에 번호 없음"/None, "요약": [사람이 읽을 줄]}"""
    d = load()
    if d is None: return {"자료": "없음", "상가정보후보": [], "인허가": [], "전화": None, "요약": ["공공 자료(data/raw)가 없어 대조하지 못함"]}
    by_addr, lic_by = d
    key = addr_base(addr)
    cand = sorted(({"번호": q["bizesId"], "이름": (q["bizesNm"] + (" " + q["brchNm"] if q["brchNm"] else "")).strip(), "주소": q["rdnmAdr"], "업종": q["indsSclsNm"] or q["indsMclsNm"],
                    "층": q["flrNo"] or None, "일치": NAME_TEXT[m]} for q in by_addr.get(key, []) if (m := name_match(name, q["bizesNm"] + q["brchNm"]))),
                  key=lambda c: min(RANK[k] for k, v in NAME_TEXT.items() if v == c["일치"]))
    lic = []
    for label, r in lic_by.get(key, []):
        m = name_match(name, r["BPLC_NM"])
        if not m: continue
        st = (r["DTL_SALS_STTS_NM"] or r["SALS_STTS_NM"] or "").strip()
        lic.append({"종류": label, "이름": r["BPLC_NM"].strip(), "상태": st, "영업중": st in OPEN_ST, "폐업일": r["CLSBIZ_YMD"] or None, "갱신일": (r["DAT_UPDT_PNT"] or "")[:10] or None, "일치": NAME_TEXT[m],
                    "_tel": digits(r["TELNO"])})
    lic.sort(key=lambda x: (not x["영업중"], RANK[[k for k, v in NAME_TEXT.items() if v == x["일치"]][0]]))
    mine, tel_res = digits(tel), None
    if mine and lic:
        theirs = [x["_tel"] for x in lic if x["_tel"]]
        tel_res = "인허가에 번호 없음" if not theirs else ("일치" if any(t[-8:] == mine[-8:] for t in theirs) else "다름")
    for x in lic: x.pop("_tel")
    notes = []
    notes.append(f"상가정보에서 같은 주소의 같은 가게로 보이는 곳 {len(cand)}곳" + (f" (번호 {cand[0]['번호']}, {cand[0]['일치']})" if cand else " — 못 찾음(상가정보에 없는 새 가게일 수 있음)"))
    if lic:
        o = [x for x in lic if x["영업중"]]
        notes.append(f"인허가: 영업 중 {len(o)}건" if o else f"인허가: 영업 중인 기록 없음 — {lic[0]['상태'] or '상태 미상'}" + (f" (폐업일 {lic[0]['폐업일']})" if lic[0]["폐업일"] else "") + " — 확인 필요")
    else: notes.append("인허가에서 같은 가게를 못 찾음(인허가가 필요 없는 업종이거나 새 가게일 수 있음)")
    if tel_res: notes.append(f"전화번호: 인허가 번호와 {tel_res}")
    return {"자료": "있음", "상가정보후보": cand[:3], "인허가": lic[:3], "전화": tel_res, "요약": notes}
