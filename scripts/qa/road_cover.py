"""도로 검사: 새 도로망(scene/roadnet.py — 바닥 그림·차량 경로와 같은 함수)의 길을 따라 8m 간격으로 점을 찍어, 완성된 바닥 그림(web/data/tiles/g_*_0.jpg)의 그 지점이 도로색(무채색)인지 센다.
왜: 도로가 논·빈 땅 색으로 덮이거나 방향별 두 줄로 갈라지는 문제를 눈으로 한 곳씩 찾지 않고 전체 수치로 확인한다(사용자: 근본 원인을 해결).
세 가지를 잰다: ① 도로 위 점 중 도로색이 아닌 비율 ② 나란히 붙어 가는 길 쌍(옛 두 줄 자료의 흔적) 수 ③ 교차로 수.
점은 길 한가운데에서 차로 하나 폭(1.6m)만큼 옆으로 옮겨 찍는다 — 가운데는 노란 중앙선이라 무채색이 아니다. 무채색 = 채널 차이 24 이하(아스팔트·보도·흰 선 통과, 풀·논·흙은 걸림).
사용: build_scene 뒤에 .venv/bin/python scripts/qa/road_cover.py"""
import json, math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image
from shapely.geometry import Point
from shapely.strtree import STRtree
import geo
from common import *
from zones import Zone
from scene import roadnet

T = ROOT / "web/data/tiles"
idx = json.load(open(T / "index.json")); geo.set_size(idx["iw"], idx["ih"])
tiles = {(t["tx"], t["ty"]): t for t in idx["tiles"]}
net = roadnet.build(json.load(open(ROOT / "data/raw/streets.geojson"))["features"], json.load(open(ROOT / "data/raw/roads.geojson"))["features"])
Z = Zone()
imgs = {}
def pix(x, n):
    px, py = x / geo.RES + geo.CX - geo.OX, -n / geo.RES + geo.CY - geo.OY
    for (tx, ty), t in tiles.items():
        X0, Y0, X1, Y1 = t["win"]
        if X0 <= px < X1 and Y0 <= py < Y1:
            if (tx, ty) not in imgs: imgs[(tx, ty)] = np.asarray(Image.open(T / f"g_{tx}_{ty}_0.jpg").convert("RGB"), dtype=np.int16)
            a = imgs[(tx, ty)]; sx = a.shape[1] / (X1 - X0); sy = a.shape[0] / (Y1 - Y0)
            return a[min(int((py - Y0) * sy), a.shape[0] - 1), min(int((px - X0) * sx), a.shape[1] - 1)]
    return None

tot = bad = 0; byw = {}
for r in net.roads:
    if r["bike"]: continue
    l = r["line"]; k_ = 0
    for s in np.arange(0, l.length, 8.0):
        p = l.interpolate(s)
        if not Z.inside(p.x, p.y): continue
        q = l.interpolate(min(s + 2, l.length)); tx_, ty_ = q.x - p.x, q.y - p.y; L = math.hypot(tx_, ty_) or 1
        sg = 1 if k_ % 2 == 0 else -1; k_ += 1
        c = pix(p.x - ty_ / L * 1.6 * sg, p.y + tx_ / L * 1.6 * sg)
        if c is None: continue
        key = "차도 5.5m 이상" if r["cw"] >= 5.5 else "좁은 길"
        tot += 1; byw.setdefault(key, [0, 0])[1] += 1
        if c.max() - c.min() > 24: bad += 1; byw[key][0] += 1
print(f"시내 도로 {tot}점 중 도로색이 아닌 점 {bad} ({bad / max(tot, 1) * 100:.1f}%)")
for k, (b, t) in sorted(byw.items()): print(f"  {k}: {b}/{t} ({b / t * 100:.1f}%)")

# ② 나란히 붙어 가는 길 쌍: 길 위 10m 간격 점에서 20m 안에 방향이 비슷한 다른 길이 있는 점이 3개(=30m) 이상 이어지는 쌍
tree = STRtree([r["line"] for r in net.roads]); pairs = {}
for r in net.roads:
    if r["bike"]: continue
    l = r["line"]
    for s in np.arange(5, l.length, 10.0):
        p = l.interpolate(s)
        if not Z.inside(p.x, p.y): continue
        a, b = l.interpolate(max(s - 2, 0)), l.interpolate(min(s + 2, l.length)); ta = (b.x - a.x, b.y - a.y); La = math.hypot(*ta) or 1
        for j in tree.query(p.buffer(20)):
            o = net.roads[j]
            if o["bike"] or o["id"] == r["id"] or {o["f"], o["t"]} & {r["f"], r["t"]}: continue     # 마디를 같이 쓰는 길(이어진 길)은 제외
            m = o["line"]; d = m.distance(p)
            if d > 20: continue
            u = m.project(p)
            if not .5 < u < m.length - .5: continue                                    # 끝에서 끝으로 이어지는 것은 나란한 길이 아니다
            a2, b2 = m.interpolate(max(u - 2, 0)), m.interpolate(min(u + 2, m.length)); tb = (b2.x - a2.x, b2.y - a2.y); Lb = math.hypot(*tb) or 1
            if abs(ta[0] * tb[0] + ta[1] * tb[1]) / (La * Lb) > .9 and d > (r["cw"] + o["cw"]) / 2 + .5:     # 겹치지 않고 떨어져 나란한 것만
                pairs.setdefault(tuple(sorted((r["id"], o["id"]))), 0); pairs[tuple(sorted((r["id"], o["id"])))] += 1
par = [k for k, v in pairs.items() if v >= 3]
print(f"나란히 붙어 가는 길 쌍(20m 안, 30m 이상): {len(par)}개 — 이름 같은 쌍 {sum(1 for a, b in par if net.roads[a]['name'] and net.roads[a]['name'] == net.roads[b]['name'])}개 (같은 이름이면 두 줄로 남은 것일 수 있음)")
# ③ 교차로
print(f"교차로(세 갈래 이상 마디) {sum(1 for n in net.nodes.values() if n['jn'] and Z.inside(n['x'], n['n']))}개, 길 {sum(1 for r in net.roads if Z.inside(*r['line'].interpolate(.5, normalized=True).coords[0]))}개")
if "--list" in sys.argv:
    for a, b in par:
        ra, rb = net.roads[a], net.roads[b]
        mid = ra["line"].interpolate(.5, normalized=True)
        print(f"  {ra['name']}|{rb['name']} 폭 {ra['bt']:.0f}/{rb['bt']:.0f} 간격 {rb['line'].distance(mid):.0f}m 길이 {ra['line'].length:.0f}/{rb['line'].length:.0f} 위치 {mid.x:.0f},{mid.y:.0f}")
