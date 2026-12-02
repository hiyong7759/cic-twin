"""도시계획 공원·녹지를 받아 data/raw/parks.geojson 에 저장.
(지적도·도로는 fetch_dl.py 가 V-World 다운로드 CC BY 파일에서 만든다. 공원도 다음 단계에서 바꾼다 — docs/vworld-free.md)"""
import json
import wfs
from common import *

for name, layer, keyf in [("parks", "lt_c_upisuq153", "present_sn")]:
    fs = wfs.fetch(layer, keyf)
    save_json(ROOT / f"data/raw/{name}.geojson", {"type": "FeatureCollection", "features": fs})
    print(name, len(fs))
