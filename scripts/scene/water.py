"""하천·유지·양어장·수도 필지를 평평한 수면 폴리곤으로 만든다. 왜: 화면에서 물이 반사되는 수면으로 보이게 하려면 필지를 합쳐 높이(내부 지형 하위 30% + 0.4m)를 정해야 한다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import numpy as np
from shapely.geometry import Point
from shapely.ops import transform, unary_union
from common import *


def run(ctx):
    """수면"""
    ZN, elev, parcels = ctx.ZN, ctx.elev, ctx.parcels
    # ---- 수면: 하천·유지·양어장·수도 필지 → 평평한 수면 폴리곤 (높이 = 내부 지형 하위 30% + 0.4m) ----
    water_geoms = [g.buffer(0) for jm, g in parcels if jm in ("천", "유", "양", "수") and ZN.near(transform(lambda lo, la, z=None: geo.to_xy(lo, la), g))]   # 넓어진 범위의 지적도에는 꼬인 도형이 있어 buffer(0) 으로 바로잡고, 구역 근처만 쓴다
    water = []
    if water_geoms:
        wu = transform(lambda lo, la, z=None: geo.to_xy(lo, la), unary_union(water_geoms)).buffer(0)
        for part in (wu.geoms if hasattr(wu, "geoms") else [wu]):
            if part.geom_type != "Polygon" or part.area < 150: continue
            part = part.simplify(0.5)
            minx, miny, maxx, maxy = part.bounds
            hs = [elev(x, n) for x in np.linspace(minx, maxx, 8) for n in np.linspace(miny, maxy, 8) if part.contains(Point(x, n))] or [elev(*part.representative_point().coords[0])]
            water.append({"h": round(float(np.percentile(hs, 30)) + 0.4, 2),
                          "r": [[[round(x, 1), round(n, 1)] for x, n in list(ring.coords)[:-1]] for ring in [part.exterior, *part.interiors]]})
    print("수면", len(water))
    ctx.water = water
