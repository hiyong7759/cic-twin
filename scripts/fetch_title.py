"""건축물대장 표제부·전유부(국토교통부 건축HUB, 공공데이터포털 '이용허락범위 제한 없음') → data/cache/bldrgst.json, aptunits.json
왜: 예전에는 V-World 국가중점데이터 API(NED getBuildingUse·getApartHousingPriceAttr)로 받았는데, V-World 오픈API 데이터는
약관상 무단 저장할 수 없어(docs/vworld-free.md) 같은 대장을 건축HUB 로 받는다. 건물 도로명주소(newPlatPlc)도 여기서 얻는다.
바뀌는 정보: 필지(PNU)마다 표제부(동별 이름·층수·높이·용도·사용승인일·도로명주소), 공동주택 필지는 전유부(동·층·호·전용면적).
하루 호출 한도(개발계정 10,000건)가 있어 받은 필지는 data/cache/title_cache.json 에 두고 다음 실행 때 이어 받는다.
업장이 있는 필지(상가정보 지번)를 먼저 받는다. fetch_hub.py 가 이미 받은 필지는 다시 부르지 않는다.
"""
import json, os, re, time, requests
from concurrent.futures import ThreadPoolExecutor
from common import *

BASE = "https://apis.data.go.kr/1613000/BldRgstHubService/"
key = data_go_key()
DAILY = int(os.environ.get("TITLE_DAILY", 8000))   # 이번 실행 상한(호출 수). 다른 수집이 쓸 몫을 남긴다


def call(op, pnu):
    """한 필지의 모든 행. 한 건이면 item 이 객체로 오는 점과 일시 오류(재시도)를 처리한다(fetch_hub.call 과 같은 규칙)."""
    rows, page = [], 1
    while True:
        p = {"serviceKey": key, "sigunguCd": pnu[:5], "bjdongCd": pnu[5:10], "platGbCd": str(int(pnu[10]) - 1), "bun": pnu[11:15], "ji": pnu[15:19],
             "numOfRows": 1000, "pageNo": page, "_type": "json"}
        for attempt in range(6):
            try:
                j = requests.get(BASE + op, params=p, timeout=60).json()["response"]; break
            except Exception:
                if attempt == 5: raise
                time.sleep(3 * (attempt + 1))
        if j["header"]["resultCode"] != "00": raise RuntimeError(f"{op} {pnu} {j['header']}")
        b = j["body"]; it = (b.get("items") or {}).get("item") if isinstance(b.get("items"), dict) else None
        it = it if isinstance(it, list) else ([it] if it else [])
        rows += it
        if len(rows) >= int(b.get("totalCount") or 0) or not it: return rows   # 한 쪽에 최대 100행만 와서(numOfRows 1000 을 줘도) 받은 행 수로 끝을 판단한다
        page += 1


def road_addr(s):
    """'충청북도 진천군 용몽로 156-14 (덕산읍 옥동리)' → '진천군 덕산읍 용몽로 156-14' (건물·업장 주소 맞추기에 쓰는 형식)."""
    s = re.sub(r"^(충청북도|충북)\s*", "", (s or "").strip())
    m = re.match(r"(\S+[군시])\s+(.+?)\s*\((\S+[읍면동])\b[^)]*\)", s)
    return f"{m.group(1)} {m.group(3)} {m.group(2)}" if m else re.sub(r"\s*\(.*$", "", s)


T = lambda v: "" if v is None else str(v).strip()
def title_row(t):
    return {"gis": "", "name": T(t.get("bldNm")), "dong": T(t.get("dongNm")), "floors": T(t.get("grndFlrCnt")), "under": T(t.get("ugrndFlrCnt")),
            "height": T(t.get("heit")), "arch": T(t.get("archArea")), "total": T(t.get("totArea")), "main": T(t.get("mainPurpsCdNm")),
            "detail": T(t.get("etcPurps")), "strct": T(t.get("strctCdNm")), "approved": T(t.get("useAprDay")), "atch": T(t.get("mainAtchGbCd")),
            "addr": road_addr(t.get("newPlatPlc"))}


if __name__ == "__main__":
    # 받을 필지: 건물이 실제로 서 있는 지금 지적도 필지(파일 속 PNU 는 옛 지번일 수 있어 쓰지 않는다 — merge_buildings 와 같은 규칙)
    from shapely.geometry import shape
    from shapely.strtree import STRtree
    par = [(f["properties"]["pnu"], shape(f["geometry"])) for f in json.load(open(ROOT / "data/raw/parcels.geojson"))["features"]]
    pt = STRtree([g for _, g in par])
    def parcel_of(f):
        c = shape(f["geometry"]).representative_point()
        return next((par[i][0] for i in pt.query(c) if par[i][1].contains(c)), "")
    bfeat = {n: json.load(open(ROOT / f"data/raw/{n}.geojson"))["features"] for n in ("bldginfo", "ngii_buildings", "osm_buildings")}
    pnu_of = {n: [parcel_of(f) for f in fs] for n, fs in bfeat.items()}
    pnus = {p for v in pnu_of.values() for p in v if len(p) == 19}
    biz = {i["lnoCd"] for i in json.load(open(ROOT / "data/raw/sangga.json"))["items"] if i.get("lnoCd")}
    # 아파트로 보이는 필지(통합정보 용도 '공동주택'·5층 이상, 국가기본도 이름에 단지·아파트 이름)도 먼저: 높이·층이 대장에서만 나와
    # 못 받으면 고층 동이 1층으로 그려진다(2026-12-02 첫 교체 때 확인)
    APT = re.compile(r"아파트|단지|빌|타운|휴먼시아|파크|캐슬|자이|리슈빌|예가|이노밸리|힐|푸르지오|데시앙|하임|센트|더샵|위브|e편한|아이파크|코아루|천년나무|LH")
    apt = {q for f, q in zip(bfeat["bldginfo"], pnu_of["bldginfo"]) if f["properties"].get("use_nm") == "공동주택" or (f["properties"].get("grnd_flr") or 0) >= 5}
    apt |= {q for f, q in zip(bfeat["ngii_buildings"], pnu_of["ngii_buildings"]) if APT.search(f["properties"].get("name") or "") or (f["properties"].get("floors") or 0) >= 5}
    # 그다음은 필지 안 건물 면적이 큰 순(큰 단지·공장이 이름 패턴에 안 걸려도 먼저 받게)
    area = {}
    for n, fs in bfeat.items():
        for f, q in zip(fs, pnu_of[n]): area[q] = area.get(q, 0) + shape(f["geometry"]).area
    # 맨 먼저 혁신도시 중심부(원점 상자) 필지: 사용자가 "혁신도시만 최대한 잘 표현되면 된다, 먼 곳은 대충 보여도 된다"고 함(2026-12-02)
    core = {q for n, fs in bfeat.items() for f, q in zip(fs, pnu_of[n])
            if LON_MIN <= shape(f["geometry"]).representative_point().x <= LON_MAX and LAT_MIN <= shape(f["geometry"]).representative_point().y <= LAT_MAX}
    order = sorted(pnus, key=lambda p: (p not in core, p not in biz, p not in apt, -area.get(p, 0)))
    cache_p = ROOT / "data/cache/title_cache.json"
    cache = json.load(open(cache_p)) if cache_p.exists() else {}
    todo = [p for p in order if p not in cache]
    print("필지", len(order), "받아 둔 것", len(order) - len(todo), "이번에 받을 것", min(len(todo), DAILY), "/ 남음", len(todo))

    def one(p):
        try: return p, {"title": call("getBrTitleInfo", p)}
        except Exception as e: return p, hide_keys(str(e))
    stop = None
    with ThreadPoolExecutor(4) as ex:
        for n, (p, r) in enumerate(ex.map(one, todo[:DAILY])):
            if isinstance(r, str): stop = stop or r; continue
            cache[p] = r
            if n % 200 == 0: save_json(cache_p, cache); print(n, "/", min(len(todo), DAILY), flush=True)
    save_json(cache_p, cache)

    # 공동주택 필지: 전유부(동·층·호·전용면적). 예전 aptunits.json 과 같은 모양 [단지명, 동, 층, 호, 전용면적]
    apt = sorted(p for p, v in cache.items() if any(t.get("mainPurpsCdNm") == "공동주택" for t in v["title"]))
    units_p = ROOT / "data/cache/aptunits_hub.json"
    units = json.load(open(units_p)) if units_p.exists() else {}
    for p in [p for p in apt if p not in units]:
        try: rows = call("getBrExposPubuseAreaInfo", p)
        except Exception as e: stop = stop or hide_keys(str(e)); break
        cpx = next((T(t.get("bldNm")) for t in cache[p]["title"] if T(t.get("bldNm"))), "")
        units[p] = [[cpx, T(r.get("dongNm")), T(r.get("flrNoNm")) or T(r.get("flrNo")), T(r.get("hoNm")), float(r.get("area") or 0)]
                    for r in rows if T(r.get("exposPubuseGbCdNm")) == "전유"]
    save_json(units_p, units)

    reg = {p: [title_row(t) for t in v["title"]] for p, v in cache.items()}
    save_json(ROOT / "data/cache/bldrgst.json", reg)
    save_json(ROOT / "data/cache/aptunits.json", units)
    if stop: print("중단 사유(예: 하루 한도):", stop[:200])
    print("표제부 필지", len(reg), "/", len(order), "동", sum(len(v) for v in reg.values()), "| 공동주택 필지", len(units), "호", sum(len(v) for v in units.values()))
