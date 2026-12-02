"""차량(도로망의 길 1줄)·보행자(보도 순환선) 이동 경로를 만든다. 왜: 화면의 차량·보행자 움직임이 실제 그려진 길 위로만 다니게 한다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import numpy as np
from common import *


def run(ctx):
    """이동 경로"""
    ZN, elev = ctx.ZN, ctx.elev
    def densify(pts, step):
        out = [pts[0]]
        for (x0, n0), (x1, n1) in zip(pts, pts[1:]):
            k = max(1, int(np.hypot(x1 - x0, n1 - n0) / step))
            out += [(x0 + (x1 - x0) * t / k, n0 + (n1 - n0) * t / k) for t in range(1, k + 1)]
        return out
    xyz = lambda pts, dy: [[round(x, 1), round(elev(x, n) + dy, 2), round(-n, 1)] for x, n in pts]
    # 차량: 도로망(scene/roadnet.py)의 길 1줄 위를 양방향으로 달린다. l = 방향별 차로 수, f·t = 도로망 마디 번호
    net = ctx.roadnet
    roads = []
    for r in net.roads:
        pts = list(r["line"].coords)
        if r["bike"] or r["line"].length < 8 or not ZN.near(r["line"]): continue
        roads.append({"l": r["lanes"], "f": r["f"], "t": r["t"], "p": xyz(densify(pts, 12), 0.15)})
    # 보행자: 보도가 있는 길(차도 옆 보도 폭 > 0)의 양쪽 보도 가운데를 한 바퀴 도는 닫힌 선 (사람 경로는 끝에서 처음으로 이어지는 순환이라 한쪽 길을 가고 반대쪽으로 돌아온다)
    # 같은 폭(차도·보도)으로 이어지는 길 조각은 하나로 합친 뒤 돈다. 왜: 차도중심선 자료는 30~40m 조각이라 조각마다 돌면
    # 순환선 양 끝에서 차도를 가로지르는 구간이 많아져 보행자가 차도 위에 서 있게 된다
    from shapely.geometry import MultiLineString
    from shapely.ops import linemerge
    grp = {}
    for r in net.roads:
        if r["bike"] or not r["walk"]: continue
        grp.setdefault((r["walk"], round(r["cw"], 1)), []).append(r["line"])
    chains = []
    for (walk, cw), ls in grp.items():
        m = linemerge(MultiLineString(ls))
        chains += [(l, walk, cw) for l in getattr(m, "geoms", [m])]
    # 교차로에서 끝나는 쪽은 교차로 가장자리의 횡단보도 자리(교차로 반경 + 6m, paint_ground 의 횡단보도는 +5m)까지 줄인다.
    # 왜: 줄이지 않으면 고리가 교차로 한가운데서 꺾여 돌아와 보행자가 교차로 차도 위에 선다(남은 어긋남의 대부분, 2026-12-02)
    from shapely.ops import substring
    jr = {(round(n["x"], 3), round(n["n"], 3)): n["r"] + 6 for n in net.nodes.values() if n["jn"]}
    walks = []
    for l, walk, cw in chains:
        a0 = jr.get((round(l.coords[0][0], 3), round(l.coords[0][1], 3)), 0); b0 = jr.get((round(l.coords[-1][0], 3), round(l.coords[-1][1], 3)), 0)
        if l.length - a0 - b0 >= 30: l = substring(l, a0, l.length - b0)
        if l.length < 30 or not ZN.near(l): continue
        off = cw / 2 + walk / 2
        a, b = l.offset_curve(off), l.offset_curve(-off)
        if a.geom_type != "LineString" or b.geom_type != "LineString" or a.is_empty or b.is_empty: continue
        ring = list(a.coords) + list(b.coords)[::-1]
        walks.append(xyz(densify(ring + [ring[0]], 10), 0.1))
    ctx.roads = roads; ctx.walks = walks
