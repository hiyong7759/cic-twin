"""음성군 인허가 현황 + 공공기관 개방시설 수집 → data/raw/opendata.json
왜: 상가정보에 없는 영업상태·인허가일(음성군 일반음식점·미용실)과 공공기관 개방시설(대강당·운동장 등 이용 시간·요금)을
화면에 보여 주기 위해. 데이터셋마다 날짜별 파일이 따로 있어 가장 최근 파일을 고른다.
행마다 확인일(데이터기준일자)이 있는 것은 그 값을, 없는 것은 파일 날짜만 저장한다(화면에는 '확인일 없음')."""
import json, re, requests
from common import *
key = data_go_key()
SETS = {  # 이름: (odcloud 데이터 번호, 제공기관)
    "restaurant": ("15118972", "충청북도 음성군 · 일반음식점현황"),
    "beauty": ("15118742", "충청북도 음성군 · 충북혁신도시 미용실 현황"),
    "facility_kca": ("15130902", "한국소비자원 · 충북혁신도시 공공자원 개방현황"),
    "facility_keis": ("15131215", "한국고용정보원 · 충북혁신도시 공공자원 개방현황"),
}
out = {}
for name, (ns, label) in SETS.items():
    docs = requests.get("https://infuser.odcloud.kr/oas/docs", params={"namespace": f"{ns}/v1"}, timeout=60).json()
    # 같은 데이터의 날짜별 파일 중 제목 끝 날짜(_YYYYMMDD)가 가장 큰 것
    dated = [(p, v["get"]["summary"]) for p, v in docs["paths"].items() if re.search(r"_\d{8}$", v["get"]["summary"])]   # 날짜 없는 파일이 섞여도 멈추지 않게 뺀다
    if not dated: raise SystemExit(f"{label}: 날짜(_YYYYMMDD)가 붙은 파일이 없음")
    path, title = max(dated, key=lambda t: t[1][-8:])
    file_date = re.search(r"_(\d{4})(\d{2})(\d{2})$", title).groups()
    rows, page = [], 1
    while True:
        j = requests.get("https://api.odcloud.kr/api" + path, params={"serviceKey": key, "page": page, "perPage": 1000}, timeout=60).json()
        rows += j["data"]
        if len(rows) >= j["totalCount"] or not j["data"]: break
        page += 1
    out[name] = {"label": label, "fileDate": "-".join(file_date), "rows": rows}
    print(name, label, "파일", "-".join(file_date), "행", len(rows))

# 개방시설은 좌표가 없어 주소를 V-World 주소검색으로 좌표로 바꾼다 (건물에 올릴 위치)
vkey = load_env()["VWORLD_KEY"]
coords = {}
for name in ("facility_kca", "facility_keis"):
    for r in out[name]["rows"]:
        a = r["주소"]
        if a in coords: continue
        j = requests.get("https://api.vworld.kr/req/address", params={"service": "address", "request": "getcoord", "version": "2.0", "crs": "epsg:4326",
                         "address": a, "refine": "true", "simple": "false", "format": "json", "type": "road", "key": vkey}, timeout=30).json()["response"]
        pt = (j.get("result") or {}).get("point")
        coords[a] = [float(pt["x"]), float(pt["y"])] if pt else None
out["coords"] = coords
print("시설 주소 좌표", {a: bool(c) for a, c in coords.items()})
save_json(ROOT / "data/raw/opendata.json", out)
