"""보도육교 — 육교 위치(bridges.json, 연속수치지형도 육교 — fetch_dl.py)와 도로망에서 육교의 모양을 만든다. 왜: 길을 가로지르는 철골 육교가 건물로 그려지거나 아예 빠져, 도시의 길 정보가 하나 모자랐다.
모양: 위치에서 가장 가까운 큰 길을 가로지르는 직선 상판(폭 2.6m, 길이 = 그 자리 도로 폭(지적도 도로 땅 ∪ 도로망 차도·보도, 도로망만 잰 폭의 1.6배를 넘지 않게) + 양쪽 2m) + 양 끝 계단 9m + 양 끝 기둥.
혁신도시 구역 밖의 육교는 보도인지 차량용인지 사진으로 확인할 수 없어 그리지 않는다. 차량이 지나는 육교(고속도로 위를 건너는 도로)는 위치 5m 안에 서로 가로지르는 길이 둘 이상 있는 것으로 가려 뺀다 — 그 길은 도로망에서 이미 바닥에 그려진다(입체 도로는 아직 안 함).
좁은 위치 자료라 상판 방향은 길의 직각으로 가정한다(실제 육교가 비스듬하면 조금 어긋남). 내놓는 것: ctx.bridges = [{nm, w, p: [[x, n, 높이] ×4: 계단 아래 · 상판 · 상판 · 계단 아래], c: [[x, n, 지반고] 기둥들]}].
"""
import json, math
import geo
from shapely.geometry import Point, LineString
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from common import *

CLEAR = 5.8        # 도로 위 상판 윗면 높이(m): 통행 여유 4.5m + 구조
RAMP = 9.0         # 계단 길이(m)
DECK_W = 2.6


def run(ctx):
    """보도육교 만들기"""
    ZN, elev = ctx.ZN, ctx.elev
    R = [r for r in ctx.roadnet.roads if not r["bike"]]
    rtree = STRtree([r["line"] for r in R])
    road_land = [transform(lambda lo, la, z=None: geo.to_xy(lo, la), g).buffer(0) for jm, g in ctx.parcels if jm == "도"]
    net_land = unary_union([r["line"].buffer(r["cw"] / 2 + r["walk"]) for r in R])      # 도로망만 (지적도 도로 땅은 광장·샛길까지 이어져 너무 넓게 잡힘)
    land = unary_union(road_land + [net_land])
    from zones import local_geoms
    core = unary_union([g for _, g in local_geoms({"core"})])                          # 혁신도시 구역: 사진으로 보도육교임을 확인할 수 있는 곳
    out = []
    for q in json.load(open(ROOT / "data/raw/bridges.json")):
        x, n = geo.to_xy(q["lon"], q["lat"]); p = Point(x, n)
        if not ZN.near(p): continue
        if not core.contains(p): print("육교(혁신도시 밖, 보도인지 확인 못 해 그리지 않음)", q["name"]); continue
        near = [R[i] for i in rtree.query(p.buffer(12)) if R[i]["line"].distance(p) <= 12]
        if not near: continue
        main = max(near, key=lambda r: (r["bt"], -r["line"].distance(p)))
        def tan(r, s=None):
            s = r["line"].project(p) if s is None else s
            a, b = r["line"].interpolate(max(s - 2, 0)), r["line"].interpolate(min(s + 2, r["line"].length)); L = math.hypot(b.x - a.x, b.y - a.y) or 1
            return (b.x - a.x) / L, (b.y - a.y) / L
        t0 = tan(main)
        cross = [r for r in near if r["line"].distance(p) <= 5 and r is not main and abs(tan(r)[0] * t0[0] + tan(r)[1] * t0[1]) < 0.82]
        if cross:
            print("육교(차량용, 그리지 않음)", q["name"]); continue
        nx, ny = -t0[1], t0[0]
        cut = lambda land_: max([g.length for g in getattr(land_, "geoms", [land_]) if g.geom_type == "LineString" and g.distance(p) < 8] or [0])
        line = LineString([(x - nx * 70, n - ny * 70), (x + nx * 70, n + ny * 70)])
        L_par, L_net = cut(line.intersection(land)), cut(line.intersection(net_land))
        half = min(max(L_par, 14), max(L_net, 24) * 1.6) / 2 + 2
        e = lambda s: (x + nx * s, n + ny * s)
        a, b = e(-half), e(half); ra, rb = e(-half - RAMP), e(half + RAMP)
        deck = max(elev(*a), elev(*b), elev(x, n)) + CLEAR
        out.append({"nm": q["name"], "w": DECK_W,
                    "p": [[round(ra[0], 1), round(ra[1], 1), round(elev(*ra), 2)], [round(a[0], 1), round(a[1], 1), round(deck, 2)],
                          [round(b[0], 1), round(b[1], 1), round(deck, 2)], [round(rb[0], 1), round(rb[1], 1), round(elev(*rb), 2)]],
                    "c": [[round(a[0], 1), round(a[1], 1), round(elev(*a), 2)], [round(b[0], 1), round(b[1], 1), round(elev(*b), 2)]]})
        print("육교(보도)", q["name"], "상판 길이", round(2 * half), "m")
    ctx.bridges = out
