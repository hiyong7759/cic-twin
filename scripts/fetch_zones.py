"""생활권 읍면 경계 → data/raw/zones.geojson. V-World lt_c_ademd 에서 full_nm 에 맹동면·덕산읍이 들어간 두 행.
구역 안 것만 남기는 기준(zones.py)이다."""
import json, requests
from common import *
key = load_env()["VWORLD_KEY"]
lo0, la0, lo1, la1 = LIFE_BOX
r = requests.get("https://api.vworld.kr/req/wfs", params={"key": key, "domain": "localhost", "SERVICE": "WFS", "version": "1.1.0", "request": "GetFeature",
    "typeName": "lt_c_ademd", "bbox": f"{la0},{lo0},{la1},{lo1},EPSG:4326", "srsName": "EPSG:4326", "output": "application/json", "maxFeatures": 100}, timeout=90)
fs = [f for f in r.json()["features"] if any(n in f["properties"]["full_nm"] for n in ("맹동면", "덕산읍"))]
assert len(fs) == 2, [f["properties"]["full_nm"] for f in fs]
save_json(ROOT / "data/raw/zones.geojson", {"type": "FeatureCollection", "features": fs})
print("읍면 경계", [f["properties"]["full_nm"] for f in fs])
