"""어린이집·우체국·은행 지점 목록(공공데이터포털 파일데이터) → data/raw/places.json (scene/biz_match.py 가 건물에 붙인다).
왜: 상가정보(소상공인시장진흥공단)에는 금융업이 아예 없고 어린이집도 빠진 곳이 많다. 예전에는 V-World 장소검색이 이 빈칸을 채웠는데
그 결과는 약관상 저장할 수 없어 뺐다(docs/vworld-free.md). 사용자: "어린이집이랑 우체국 넣고 은행도 넣을방법 강구해 운영자 입력에 의존하지말고"(2026-12-03).
자료(모두 이용허락범위 '제한 없음', 활용신청 없이 파일로 받음):
  ① 충청북도_어린이집정보(15090404) — 시설명·주소·연락처. 시설장명(개인 이름) 칸은 저장하지 않는다.
  ② 과학기술정보통신부 우정사업본부_전국 우체국 현황(15070368) — 우체국명·도로명주소·전화
  ③ 예금보험공사 예금보험금 지급대행지점 현황(15083216) — 국민·하나·우리·농협·신한·기업 6개 은행 지점 중 지급대행 지점만(전체 지점 아님)
받는 법: 같은 자료의 파일이 갱신되면 첨부 번호가 바뀌어, 포털 화면이 쓰는 다운로드 순서(자료 화면 → 첨부 번호 조회 → 파일)를 그대로 따른다.
범위: 진천군·음성군 행만 남긴다. 좌표가 없어 위치는 biz_match 가 주소가 같은 건물로 정한다(지번 주소는 연속지적도 필지의 대표점).
"""
import csv, io, re, requests
from common import *

SETS = {  # 이름: (자료 번호, 제공기관·자료명, 칸 이름 {이름, 주소, 전화}, 종류)
    "daycare": ("15090404", "충청북도 · 어린이집정보", {"n": "시설명", "a": "주소", "tel": "연락처"}, "어린이집"),
    "post": ("15070368", "과학기술정보통신부 우정사업본부 · 전국 우체국 현황", {"n": "우체국명", "a": "주소(도로명)", "tel": "전화번호"}, "우체국"),
    "bank": ("15083216", "예금보험공사 · 예금보험금 지급대행지점 현황", {"n": ("은행명", "지점명"), "a": "도로명 주소", "tel": "전화번호"}, "은행"),
}
s = requests.Session(); s.headers["User-Agent"] = "Mozilla/5.0 (cic-twin data fetch)"

def download(pk):
    """자료 번호 → (파일 이름, 행 목록). 인코딩은 파일마다 달라(cp949·utf-8 BOM) 둘 다 시도한다."""
    html = s.get(f"https://www.data.go.kr/data/{pk}/fileData.do", timeout=60).text
    dpk = re.search(r"fn_fileDataDown\('\d+',\s*'([^']+)'", html).group(1)
    j = s.get("https://www.data.go.kr/tcs/dss/selectFileDataDownload.do", params={"publicDataPk": pk, "publicDataDetailPk": dpk, "fileDetailSn": 1}, timeout=60).json()
    raw = s.get("https://www.data.go.kr/cmm/cmm/fileDownload.do", params={"atchFileId": j["atchFileId"], "fileDetailSn": j["fileDetailSn"]}, timeout=120).content
    for enc in ("utf-8-sig", "cp949"):
        try: text = raw.decode(enc); break
        except UnicodeDecodeError: continue
    rows = [{k.strip(): (v or "").strip() for k, v in r.items()} for r in csv.DictReader(io.StringIO(text))]
    return j["fileDataRegistVO"]["dataNm"], rows

def road_key(a):
    """'충청북도 진천군 덕산읍 연미로 39 석장어린이집' → '진천군 연미로 39'. 읍면은 뺀다 — 읍면 없이 쓴 주소('음성군 원중로 1404(두성리) …')도 있어서
    (같은 군 안에서 도로명+번호는 하나뿐). 도로명이 아니면 None"""
    a = re.sub(r"^(충청북도|충북)\s*", "", a)
    m = re.match(r"(\S+[군시])\s+(?:\S+[읍면]\s+)?(\S+(?:로|길))\s*(\d+(?:-\d+)?)", a)
    return " ".join(m.groups()) if m else None

out = {"sets": {}, "rows": []}
for name, (pk, label, col, kind) in SETS.items():
    title, rows = download(pk)
    d = re.search(r"_(\d{4})(\d{2})(\d{2})$", title)
    out["sets"][name] = {"label": label, "pk": pk, "fileDate": "-".join(d.groups()) if d else None}
    n_keep = 0
    for r in rows:
        a = r.get(col["a"], "")
        if not re.search(r"진천군|음성군", a): continue
        nm = " ".join(r[c] for c in col["n"]) if isinstance(col["n"], tuple) else r[col["n"]]
        m = re.match(r"(?:충청북도|충북)?\s*(\S+[군시]\s+(?:\S+[읍면]\s+)?\S+(?:로|길)\s*\d+(?:-\d+)?)", a)       # 화면에 보일 주소: 번지 뒤 건물명·층은 뺀다
        out["rows"].append({"set": name, "kind": kind, "n": nm, "a": a, "show": m.group(1) if m else re.sub(r"^(충청북도|충북)\s*", "", a),
                            "road": road_key(a), "tel": r.get(col["tel"]) or None}); n_keep += 1
    print(label, title, "전체", len(rows), "진천·음성", n_keep)

# 위치 보조 좌표(건물 주소가 맞으면 biz_match 는 그 건물을 먼저 쓴다. 건물 자료에 그 도로명주소가 없을 때만 이 좌표가 쓰인다):
#   지번 주소(예: '충북 음성군 맹동면 두성리 1405') → 연속지적도 필지 대표점
#   도로명주소 → 같은 도로명주소의 지번을 건축물대장 표제부(없으면 행안부 인허가)에서 찾아 그 필지 대표점 (예: 하나은행 '원중로 1404' = 두성리 1378, 건물 자료에 그 도로명주소가 없다)
import json
from shapely.geometry import shape
road2lot = {}
for c in json.load(open(ROOT / "data/cache/title_cache.json")).values():      # 건축물대장 표제부(fetch_title.py): 도로명주소 ↔ 지번이 함께 있다 — 먼저 쓴다
    for t in (c or {}).get("title") or []:
        k = road_key(re.sub(r"\s*\(.*$", "", t.get("newPlatPlc") or "")); lot = re.sub(r"^충청북도\s*|번지$", "", (t.get("platPlc") or "").strip())
        if k and lot: road2lot.setdefault(k, lot)
for v in json.load(open(ROOT / "data/raw/license.json")).values():   # 인허가의 지번은 옛 번호(구획 정리 전)일 때가 있어 대장에 없을 때만
    for r in v["rows"]:
        k = road_key(r.get("ROAD_NM_ADDR") or ""); lot = re.sub(r"^충청북도\s*", "", (r.get("LOTNO_ADDR") or "").strip())
        m = re.match(r"(.+?(?:리|동)\s+(?:산\s*)?\d+(?:-\d+)?)", lot)
        if k and m: road2lot.setdefault(k, m.group(1))
lot_of = lambda q: re.sub(r"^(충청북도|충북)\s*", "", q["a"]) if not q["road"] else road2lot.get(q["road"])
need = {}
for q in out["rows"]:
    k = lot_of(q)
    if k: need.setdefault(k, []).append(q)
for f in json.load(open(ROOT / "data/raw/parcels.geojson"))["features"]:
    k = re.sub(r"^충청북도\s*", "", f["properties"]["addr"])
    for q in need.get(k, []):
        p = shape(f["geometry"]).representative_point(); q["lon"], q["lat"] = round(p.x, 7), round(p.y, 7)
print("보조 좌표", sum("lon" in q for q in out["rows"]), "/", len(out["rows"]))
save_json(ROOT / "data/raw/places.json", out)
