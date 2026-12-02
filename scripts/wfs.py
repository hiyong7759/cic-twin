"""V-World WFS 칸 분할 + 페이지 수신. 수집 상자들(common.BOXES)을 칸으로 쪼개 받고 키로 합친다.
V-World WFS 는 한 칸에서 앞 2,000건까지만 받을 수 있다(startIndex 2000 부터 오류). 그래서 한 칸이 2,000건에 가까우면
칸을 4등분해 다시 받는다(건수가 적어질 때까지). 지적도처럼 촘촘한 층에서 건수가 빠지지 않게 하려는 것."""
import time, requests
from common import *

LIMIT = 1000                         # 한 번에 받는 건수
MAX_PAGES = 2                        # 한 칸에서 받을 수 있는 쪽 수 (앞 2,000건)

def _get(key, type_name, box, start):
    lo0, la0, lo1, la1 = box
    for attempt in range(8):
        try:
            r = requests.get("https://api.vworld.kr/req/wfs", params={
                "key": key, "domain": "localhost", "SERVICE": "WFS", "version": "1.1.0",
                "request": "GetFeature", "typeName": type_name,
                "bbox": f"{la0},{lo0},{la1},{lo1},EPSG:4326",   # 위도,경도 순서
                "srsName": "EPSG:4326", "output": "application/json",
                "maxFeatures": LIMIT, "startIndex": start}, timeout=90)
            r.raise_for_status(); return r.json()["features"]
        except Exception:
            if attempt == 7: raise
            time.sleep(3 * (attempt + 1))

def _cell(key, type_name, key_field, box, feats, depth=0):
    got = []
    for page in range(MAX_PAGES):
        fs = _get(key, type_name, box, page * LIMIT)
        got += fs
        if len(fs) < LIMIT: break
    else:                                                     # 앞 2,000건을 다 채웠다 = 더 있을 수 있음 → 4등분
        assert depth < 8, f"칸을 더 쪼갤 수 없음 {box}"
        lo0, la0, lo1, la1 = box; mx, my = (lo0 + lo1) / 2, (la0 + la1) / 2
        for b in ((lo0, la0, mx, my), (mx, la0, lo1, my), (lo0, my, mx, la1), (mx, my, lo1, la1)):
            _cell(key, type_name, key_field, b, feats, depth + 1)
        return
    for f in got: feats[key_field(f) if callable(key_field) else f["properties"][key_field]] = f

def fetch(type_name, key_field, size_km=1.5):
    """key_field: 속성 이름, 또는 지형지물(feature)에서 키를 뽑는 함수(관리번호가 군마다 겹치는 자료용)"""
    key = load_env()["VWORLD_KEY"]
    feats = {}
    for box in cells(size_km):
        _cell(key, type_name, key_field, box, feats)
    return list(feats.values())
