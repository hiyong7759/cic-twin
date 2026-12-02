"""시내 버스 정류소와 노선표를 지도 위치로 바꿔 bus.json 에 담는다. 왜: 정류소를 눌러 도착 예정과 지나는 노선을 보게 한다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import json
from common import *


def run(ctx):
    """버스"""
    LATE, ZN, elev = ctx.LATE, ctx.ZN, ctx.elev
    # ---- 버스 정류소·노선 (scripts/fetch_bus.py): 시내 정류소를 지도 위치로, 노선표를 정류소 상세용으로 web/data/bus.json 에 둔다 ----
    # ll 은 달리는 버스의 경위도를 지도 좌표로 바꾸는 선형 변환(구역이 수 km 라 오차는 미터 아래)
    if (ROOT / "data/raw/bus.json").exists():
        BUS = json.load(open(ROOT / "data/raw/bus.json"))
        bstops = []
        for s in BUS["stops"]:
            x, n_ = geo.to_xy(s["lng"], s["lat"])
            if ZN.inside(x, n_): bstops.append({"id": s["id"], "cc": s["cc"], "nm": s["nm"], "x": round(x, 1), "n": round(n_, 1), "h": round(float(elev(x, n_)), 1), "rt": s["rt"]})
        used = {r for s in bstops for r in s["rt"]}
        lng0, lat0 = 127.55, 36.915
        x0, n0 = geo.to_xy(lng0, lat0)
        LATE["bus.json"] = {"about": "버스 정류소(지도 위치)·노선표(첫차·막차·배차간격). 원본은 TAGO(scripts/fetch_bus.py). ll 은 경위도→지도 좌표 선형 변환",
                   "ll": {"lng0": lng0, "lat0": lat0, "x0": round(x0, 2), "n0": round(n0, 2), "kx": (geo.to_xy(lng0 + 0.001, lat0)[0] - x0) / 0.001, "ky": (geo.to_xy(lng0, lat0 + 0.001)[1] - n0) / 0.001},
                   "stops": bstops, "routes": [r for r in BUS["routes"] if r["id"] in used]}
        print("버스 정류소", len(bstops), "노선", len(used))
