"""도로망 — 도로 모양을 이 한 곳에서 한 번만 만든다. 왜: 예전에는 바닥 칠하기·차량 경로가 방향별 두 줄 자료(노드링크)를 각자 읽고 지적도 도로 땅과 겹쳐 칠해 비뚤고 갈라졌다.
이제 바닥 그림(paint_ground)·차량·보행자 경로(routes)·검사(qa/road_cover)가 모두 build() 의 결과만 쓴다 
정한 것: 지적도 도로 땅은 도로 모양에 쓰지 않는다(시내 도로 점의 26%가 1.5m 넘게 어긋남). 자료의 '~자전거길'은 차도가 아니라 보도색 띠. 차도 폭 = 표기 폭 − 양쪽 보도(상한 3m).
아직 안 한 것: 일방통행 표시(차량 가중 1.5%뿐이라 traffic.js 를 안 고침), 고가·다리 입체 처리.

기준선 = 국가기본도 차도중심선(ngii_roads.geojson, V-World 다운로드 CC BY 파일 — fetch_dl.py). 왕복 도로도 한 줄이고 전체 차로 수·전체 폭이 있다.
30~40m 조각으로 오므로 같은 종류(차로 수·도로 구분)끼리 이어 붙이고, 폭은 이어 붙인 길을 따라 조각 폭의 중앙값을 쓴다(교차로 앞 회전 차로 조각은 35m 처럼 넓다).
예전에는 V-World 오픈API 의 도로명주소 도로구간(폭)과 노드링크(방향별 차로)를 썼는데, 오픈API 데이터는 저장할 수 없어 바꿨다(docs/vworld-free.md).
방향 정보가 없어 모든 차도를 양방향으로 본다(연결로·일방통행도 양방향 — 예전에도 일방 표시는 안 했다). 좌표는 모두 로컬 미터(geo.to_xy: x 동, n 북).
"""
import json, math
from types import SimpleNamespace
import geo
from shapely.geometry import shape, LineString, MultiLineString, Point
from shapely.ops import substring, linemerge
from shapely.strtree import STRtree
from common import *

SNAP = 3.0            # 끝점이 이 거리(m) 안이면 한 마디로 맞붙인다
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


def build(ctln):
    """ctln = 차도중심선 geojson feature 목록 → SimpleNamespace(roads, nodes).
    road: {id, line, f, t, bt(표기 폭), cw(차도 폭), walk(보도 폭, 한쪽), bike(자전거길), lanes(방향별 최대 차로), fwd, bwd(방향별 차로), two(양방향), name}
    node: {id, x, n, deg, r(만나는 길 중 가장 넓은 차도 폭의 절반), jn(세 갈래 이상 = 교차로)}"""
    groups = {}                                                # (차로 수, 자전거길) → 조각 [(선, 폭, 이름)]
    for f in ctln:
        q = f["properties"]; bt = float(q["bt"] or 0)
        bike = q["se"] == "RDC014" or 0 < bt < 2.6            # 폭 1.5~2.5m 줄은 차가 못 다닌다 → 자전거·보행 띠
        for l in _lines(f["geometry"]):
            if l.length >= .5: groups.setdefault((0 if bike else int(q["lanes"] or 0), bike), []).append((l, bt, q["name"]))
    segs = []                                                  # 기준선 {line, bt, fwd, bwd, name, bike}
    for (lanes, bike), ps in groups.items():
        tree = STRtree([l for l, _, _ in ps])
        merged = linemerge(MultiLineString([l for l, _, _ in ps]))
        for l in getattr(merged, "geoms", [merged]):
            if l.length < 1: continue
            ws, nm = [], ""
            for p in _resample(l, max(2, int(l.length // 10) + 1)):
                j = tree.nearest(p); ws.append(ps[j][1]); nm = nm or ps[j][2]
            bt = sorted(ws)[len(ws) // 2]
            if bike: segs.append({"line": l, "bt": 3.0, "fwd": 0, "bwd": 0, "name": nm, "bike": True}); continue
            bt = max(bt, MIN_BT)
            tot = lanes or max(1, round((bt - 1) / LANE_W))
            segs.append({"line": l, "bt": bt, "fwd": max(1, (tot + 1) // 2), "bwd": max(1, tot // 2), "name": nm, "bike": False})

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
        bt = p["bt"]; fwd, bwd = p["fwd"], p["bwd"]
        bike = p["bike"]                                       # 자전거길: 차가 다니는 길이 아니다 → 보도색 띠로만 그리고 차량·교차로에서 뺀다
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
    ctx.roadnet = build(json.load(open(ROOT / "data/raw/ngii_roads.geojson"))["features"])
    net = ctx.roadnet
    print("도로망: 길", len(net.roads), "마디", len(net.nodes), "교차로", sum(n["jn"] for n in net.nodes.values()))
