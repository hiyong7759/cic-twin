"""'시내' 범위 만들기 → data/raw/zones_city.geojson (경위도 폴리곤).
왜: 맹동면·덕산읍 전체(69㎢)는 산과 논이 대부분이라 지도가 쓸데없이 넓고 비어 보인다(사용자: "시내 정도만 들어와도 될 것 같아").
어떻게: 건물이 300m 칸에 40동 이상 모인 칸을 이어 붙여 덩어리를 만들고, 1㎢ 이상인 덩어리(혁신도시 상자와 겹치는 덩어리는 크기와 무관)만 남긴 뒤
읍면 경계 안으로 자른다. 기준을 바꾸려면 아래 CELL·MIN_BLD·MIN_KM2 만 고쳐 다시 생성한다. zones.py 가 이 파일이 있으면 생활권 대신 쓴다."""
import json, collections
from shapely.geometry import Point, shape, box, mapping
from shapely.ops import unary_union
from shapely import affinity
from common import *

CELL, MIN_BLD, MIN_KM2 = 300, 40, 1.0
KX, KY = 88940, 110950                      # 경위도 → m (이 지역 근사)
S = lambda g: affinity.scale(g, KX, KY, origin=(0, 0))
U = lambda g: affinity.scale(g, 1 / KX, 1 / KY, origin=(0, 0))
pts = [S(Point(p)) for p in json.load(open(ROOT / "data/raw/zone_points.json"))]   # 없는 건물을 빼기 전 위치(merge_buildings.py). 범위가 자료 정리 때문에 줄지 않게
life = unary_union([S(shape(f["geometry"]).buffer(0)) for f in json.load(open(ROOT / "data/raw/zones.geojson"))["features"]])
core = S(box(LON_MIN, LAT_MIN, LON_MAX, LAT_MAX))
cnt = collections.Counter((int(p.x // CELL), int(p.y // CELL)) for p in pts if life.contains(p))
dense = unary_union([box(i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL) for (i, j), n in cnt.items() if n >= MIN_BLD]).buffer(200).buffer(-100)
parts = [p for p in (dense.geoms if hasattr(dense, "geoms") else [dense]) if p.area >= MIN_KM2 * 1e6 or p.intersects(core)]
city = unary_union(parts + [core]).intersection(life)
fs = [{"type": "Feature", "properties": {"name": "시내"}, "geometry": mapping(U(city))}]
save_json(ROOT / "data/raw/zones_city.geojson", {"type": "FeatureCollection", "features": fs})
print("시내", round(city.area / 1e6, 1), "㎢, 건물", sum(1 for p in pts if city.contains(p)), "동, 덩어리", len(parts))
