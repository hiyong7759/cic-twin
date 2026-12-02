"""V-World WFS 에서 건물 외곽선(도로명주소 건물 lt_c_spbd)을 칸으로 나눠 받아 data/raw/buildings.geojson 으로 저장."""
import json, wfs
from common import *
fs = wfs.fetch("lt_c_spbd", "pk")
save_json(ROOT / "data/raw/buildings.geojson", {"type": "FeatureCollection", "features": fs})
print("저장: buildings.geojson", len(fs), "개")
