"""GIS건물통합정보(lt_c_bldginfo): 동별 외곽선 + 높이(m) + 층수 + 용도 → data/raw/bldginfo.geojson"""
import json, wfs
from common import *
fs = wfs.fetch("lt_c_bldginfo", "ufid", size_km=1.0)
save_json(ROOT / "data/raw/bldginfo.geojson", {"type": "FeatureCollection", "features": fs})
print("bldginfo", len(fs))
