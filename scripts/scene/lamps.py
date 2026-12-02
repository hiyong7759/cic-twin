"""보안등 실제 위치를 지도 좌표로 바꾼다. 왜: 밤 화면의 가로등이 실제 보안등 자리에 켜지게 한다(docs/data-plan.md W5).
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import json
from common import *


def run(ctx):
    """보안등"""
    SITES, ZN, elev = ctx.SITES, ctx.ZN, ctx.elev
    # ---- 보안등 (docs/data-plan.md W5): 실제 위치를 [x, 고도, z] 로 index.json 에 둔다. 밤 화면 가로등이 이 위치에 켜진다 ----
    LAMP = json.load(open(ROOT / "data/raw/lamps.json"))
    lamps = []
    for r in LAMP["rows"]:
        x, n_ = geo.to_xy(r["lo"], r["la"])
        if ZN.inside(x, n_): lamps.append([round(x, 1), round(float(elev(x, n_)), 2), round(-n_, 1)])
    print("보안등", len(lamps), "기준일", LAMP["ref"])
    SITES["lamp"] = {"n": len(lamps), "d": LAMP["ref"], "s": LAMP["source"]}
    ctx.lamps = lamps
