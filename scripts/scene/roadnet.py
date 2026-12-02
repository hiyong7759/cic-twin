"""도로망 — 도로 모양을 이 한 곳에서 한 번만 만든다. 왜: 예전에는 바닥 칠하기·차량 경로가 방향별 두 줄 자료(노드링크)를 각자 읽고 지적도 도로 땅과 겹쳐 칠해 비뚤고 갈라졌다.
이제 바닥 그림(paint_ground)·차량·보행자 경로(routes)·검사(qa/road_cover)가 모두 build() 의 결과만 쓴다 
정한 것: 지적도 도로 땅은 도로 모양에 쓰지 않는다(시내 도로 점의 26%가 1.5m 넘게 어긋남). 자료의 '~자전거길'은 차도가 아니라 보도색 띠. 차도 폭 = 표기 폭 − 양쪽 보도(상한 3m).
아직 안 한 것: 일방통행 표시(차량 가중 1.5%뿐이라 traffic.js 를 안 고침), 고가·다리 입체 처리.

기준선 = 도로명주소 도로구간(streets.geojson: 길마다 1줄 + 도로 폭). 차로 수·방향은 노드링크(roads.geojson)에서 가져오고,
도로구간에 없는 길(연결로·국도 일부)은 노드링크를 한 줄로 합쳐 보충한다. 좌표는 모두 로컬 미터(geo.to_xy: x 동, n 북).
"""
import json, math
from types import SimpleNamespace
import geo
from shapely.geometry import shape, LineString, Point
from shapely.ops import substring
from shapely.strtree import STRtree
from common import *

SNAP = 3.0            # 끝점이 이 거리(m) 안이면 한 마디로 맞붙인다
FAR = 15.0            # 도로구간에서 이만큼 먼 노드링크 = 도로구간에 없는 길
LANE_W = 3.25         # 차로 하나 폭(m)
MIN_BT = 4.0          # 표기 폭의 최소 (실측: 표기 3m 길의 지적 폭 중앙값 4.6m)


def _lines(geom):
    g = shape(geom)
    return [LineString([geo.to_xy(*c[:2]) for c in p.coords]) for p in getattr(g, "geoms", [g]) if len(p.coords) >= 2]


def _smooth(l, it=2):
    """꺾은선을 곡선으로 (Chaikin, 양 끝점 유지)"""
    c = list(l.coords)
    if len(c) < 3: return l
    for _ in range(it):
        n = [c[0]]
        for a, b in zip(c, c[1:]):
            n += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        n.append(c[-1]); c = n
    return LineString(c)


def _tan(l, s):
    a, b = l.interpolate(max(s - 2, 0)), l.interpolate(min(s + 2, l.length))
    L = math.hypot(b.x - a.x, b.y - a.y) or 1
    return (b.x - a.x) / L, (b.y - a.y) / L


def _resample(l, n):
    return [l.interpolate(i / (n - 1), normalized=True) for i in range(n)]


def _direction(l):
    a, b = Point(l.coords[0]), Point(l.coords[-1])
    L = math.hypot(b.x - a.x, b.y - a.y) or 1
    return (b.x - a.x) / L, (b.y - a.y) / L


def build(streets, moct):
    """streets·moct = geojson feature 목록 → SimpleNamespace(roads, nodes).
    road: {id, line, f, t, bt(표기 폭), cw(차도 폭), walk(보도 폭, 한쪽), bike(자전거길), lanes(방향별 최대 차로), fwd, bwd(방향별 차로), two(양방향), name}
    node: {id, x, n, deg, r(만나는 길 중 가장 넓은 차도 폭의 절반), jn(세 갈래 이상 = 교차로)}"""
    ml = []
    for f in moct:
        q = f["properties"]
        for l in _lines(f["geometry"]): ml.append((q, l))
    mtree = STRtree([l for _, l in ml])
    segs = []                                                  # 기준선 조각 {line, bt, lanes 정보}
    for f in streets:
        q = f["properties"]
        for l in _lines(f["geometry"]):
            if l.length >= 1: segs.append({"line": l, "bt": max(float(q["road_bt"] or 0), MIN_BT), "name": q["rn"], "src": "s"})
    stree = STRtree([s["line"] for s in segs])

    # ---- 차로 수·방향: 기준선 가까이에서 방향이 비슷한 노드링크를 찾아 방향별 최대 차로 ----
    used = set()                                               # 기준선에 매겨진 노드링크
    for sg in segs:
        l, bt = sg["line"], sg["bt"]; per = {1: 0, -1: 0}
        for k in range(max(2, int(l.length // 25) + 1)):
            p = l.interpolate(k / max(1, max(2, int(l.length // 25) + 1) - 1), normalized=True)
            t = _tan(l, l.project(p))
            for j in mtree.query(p.buffer(bt / 2 + 9)):
                q, m = ml[j]
                if m.distance(p) > bt / 2 + 9: continue
                mt = _tan(m, m.project(p)); c = t[0] * mt[0] + t[1] * mt[1]
                if abs(c) > .8:
                    d = 1 if c > 0 else -1; per[d] = max(per[d], q["lanes"] or 1); used.add(j)
        sg["fwd"], sg["bwd"] = per[1], per[-1]
    # ---- 보충: 도로구간에서 먼 노드링크(= 도로구간에 없는 길)를 한 줄로 합친다 ----
    far = []
    for j, (q, m) in enumerate(ml):
        if m.length < 8: continue
        pts = _resample(m, max(2, int(m.length // 10) + 1))
        n_far = sum(1 for p in pts if not len(stree.query(p, predicate="dwithin", distance=FAR)))
        if n_far * 2 >= len(pts): far.append(j)
    done = set()
    for a in far:
        if a in done: continue
        qa, la = ml[a]; da = _direction(la); mid = la.interpolate(.5, normalized=True)
        best = None
        for b in mtree.query(mid.buffer(30)):
            if b == a or b in done or b not in far: continue
            qb, lb = ml[b]
            if qb["road_name"] != qa["road_name"]: continue
            db = _direction(lb)
            if da[0] * db[0] + da[1] * db[1] > -.7: continue
            d = lb.distance(mid)
            if d < 30 and (best is None or d < best[0]): best = (d, b)
        done.add(a)
        if best:
            b = best[1]; done.add(b); lb = ml[b][1]; n = max(2, int(max(la.length, lb.length) // 10) + 1)
            pa, pb = _resample(la, n), _resample(LineString(list(lb.coords)[::-1]), n)
            line = LineString([((x.x + y.x) / 2, (x.y + y.y) / 2) for x, y in zip(pa, pb)])
            fwd, bwd = qa["lanes"] or 1, ml[b][0]["lanes"] or 1
        else:
            line, fwd, bwd = la, qa["lanes"] or 1, 0
        bt = max(MIN_BT, (fwd + bwd) * LANE_W + 1)
        segs.append({"line": line, "bt": bt, "name": qa["road_name"], "src": "m", "fwd": fwd, "bwd": bwd})

    # ---- 마디 맞붙이기·T자 교차점 나누기 ----
    nodes = []                                                 # [x, n, 끝점 수]
    grid = {}
    def node_of(x, n):
        cx, cy = int(x // SNAP), int(n // SNAP)
        for i in (cx - 1, cx, cx + 1):
            for j in (cy - 1, cy, cy + 1):
                for k in grid.get((i, j), []):
                    if math.hypot(nodes[k][0] - x, nodes[k][1] - n) <= SNAP: return k
        nodes.append([x, n]); grid.setdefault((cx, cy), []).append(len(nodes) - 1); return len(nodes) - 1
    for sg in segs:
        c = sg["line"].coords; sg["a"], sg["b"] = node_of(*c[0]), node_of(*c[-1])
    tree = STRtree([s["line"] for s in segs])
    splits = {i: [] for i in range(len(segs))}
    for k, (x, n) in enumerate(nodes):
        p = Point(x, n)
        for i in tree.query(p.buffer(SNAP)):
            sg = segs[i]
            if k in (sg["a"], sg["b"]) or sg["line"].distance(p) > SNAP: continue
            s = sg["line"].project(p)
            if SNAP < s < sg["line"].length - SNAP: splits[i].append((s, k))
    pieces = []
    for i, sg in enumerate(segs):
        l = sg["line"]; cuts = sorted(set(splits[i])); ids = [sg["a"]] + [k for _, k in cuts] + [sg["b"]]; ss = [0.0] + [s for s, _ in cuts] + [l.length]
        for u in range(len(ids) - 1):
            if ids[u] == ids[u + 1] or ss[u + 1] - ss[u] < .5: continue
            pc = substring(l, ss[u], ss[u + 1]) if len(cuts) else l
            c = list(pc.coords); c[0] = tuple(nodes[ids[u]]); c[-1] = tuple(nodes[ids[u + 1]])
            pieces.append({**sg, "line": _smooth(LineString(c)), "a": ids[u], "b": ids[u + 1]})
    # ---- 폭 나누기·차로 정리 ----
    roads = []; deg = {}; wid = {}
    for p in pieces:
        bt = p["bt"]; fwd, bwd = p.get("fwd", 0), p.get("bwd", 0)
        if not fwd and not bwd:                                # 노드링크 짝이 없는 도로구간: 폭에서 정한다 (양방향 가정)
            tot = max(1, round((bt - 1) / LANE_W)); fwd = bwd = max(1, round(tot / 2))
        elif not (fwd and bwd) and p["src"] == "s":            # 한쪽만 찾았으면 짝을 못 찾은 것으로 보고 양방향 (같은 차로 수)
            fwd = bwd = max(fwd, bwd)
        bike = "자전거" in (p["name"] or "")                      # 자전거길: 차가 다니는 길이 아니다 → 보도색 띠로만 그리고 차량·교차로에서 뺀다
        walk = 0 if (bt < 8 or bike) else 1.5 if bt < 12 else 2.5 if bt < 20 else 3.0
        cw = 3.0 if bike else bt - 2 * walk
        r = {"id": len(roads), "line": p["line"], "f": p["a"], "t": p["b"], "bt": bt, "cw": cw, "walk": walk, "bike": bike,
             "lanes": max(fwd, bwd), "fwd": fwd, "bwd": bwd, "two": bool(fwd and bwd) and not bike, "name": p["name"]}
        roads.append(r)
        if bike: continue
        for k in (p["a"], p["b"]): deg[k] = deg.get(k, 0) + 1; wid[k] = max(wid.get(k, 0), cw)
    out_nodes = [{"id": k, "x": x, "n": n, "deg": deg.get(k, 0), "r": wid.get(k, 0) / 2, "jn": deg.get(k, 0) >= 3} for k, (x, n) in enumerate(nodes) if k in deg]
    return SimpleNamespace(roads=roads, nodes={n["id"]: n for n in out_nodes})


def run(ctx):
    """도로망 만들기"""
    st = json.load(open(ROOT / "data/raw/streets.geojson"))["features"]
    mo = json.load(open(ROOT / "data/raw/roads.geojson"))["features"]
    ctx.roadnet = build(st, mo)
    net = ctx.roadnet
    print("도로망: 길", len(net.roads), "마디", len(net.nodes), "교차로", sum(n["jn"] for n in net.nodes.values()))
