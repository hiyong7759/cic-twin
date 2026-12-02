"""핀 정합 검사: 이름표·충전소 핀이 건물과 같은 자리·높이에 있는지 web/data 로 다시 잰다.
왜: 이름표·핀이 건물과 따로 놀던 문제(docs/visual-upgrade.md H)를 눈으로 한 곳씩 찾지 않고 수치로 확인한다.
통과 기준: ① 붙은 이름표·충전소 핀은 건물 외곽선 안이고 지붕과 높이차 2~5m ② 모든 건물의 대표점 c 가 자기 외곽선 안 ③ 건설·공사 현장이 기관(1등급)으로 올라온 이름표 0개.
사용: build_scene 뒤에 .venv/bin/python scripts/qa/pin_fit.py (서버 필요 없음)"""
import json, re, sys
from pathlib import Path
from shapely.geometry import Point, Polygon
ROOT = Path(__file__).resolve().parents[2]
T = ROOT / "web/data/tiles"
idx = json.load(open(T / "index.json"))
B = {}
for t in idx["tiles"]:
    for b in json.load(open(T / f"t_{t['tx']}_{t['ty']}.json"))["buildings"]: B[b["id"]] = (b, Polygon(b["polys"][0][0]).buffer(0))
bad = []
def inside(b, g, x, n): return g.contains(Point(x, n))
for b, g in B.values():
    if not inside(b, g, *b["c"]): bad.append(f"건물 대표점이 외곽선 밖: {b['id']}")
BADNAME = re.compile(r"신축공사|공사현장|현장사무|\(주\)|칠칠공사|동양유통공사")
att = free = 0
for l in idx["labels"]:
    if l["tier"] == 1 and BADNAME.search(l["name"]): bad.append(f"기관으로 잘못 뽑힌 이름표: {l['name']}")
    if "b" not in l: free += 1; continue
    att += 1; b, g = B.get(l["b"], (None, None))
    if b is None: bad.append(f"이름표 {l['name']}: 건물 {l['b']} 없음"); continue
    if not inside(b, g, l["x"], l["n"]): bad.append(f"이름표 {l['name']}: 외곽선 밖")
    if not 2 <= l["up"] - b["h"] <= 5: bad.append(f"이름표 {l['name']}: 지붕과 높이차 {l['up'] - b['h']:.1f}m")
live = json.load(open(ROOT / "web/data/live.json"))["ev"]
ev = 0
for z in live:
    if not z["bid"]: continue
    b, g = B.get(z["bid"], (None, None))
    if b is None: bad.append(f"충전소 {z['nm']}: 건물 {z['bid']} 없음"); continue
    ev += 1
    if not inside(b, g, z["x"], z["n"]): bad.append(f"충전소 {z['nm']}: 외곽선 밖")
    if not 2 <= z["up"] - b["h"] <= 5: bad.append(f"충전소 {z['nm']}: 지붕과 높이차 {z['up'] - b['h']:.1f}m")
print(f"이름표 {len(idx['labels'])}개: 건물에 붙음 {att}, 안 붙음(땅 위) {free} · 충전소 핀 건물에 붙음 {ev}/{len(live)} · 건물 {len(B)}동")
for m in bad: print("  실패:", m)
print("핀 정합", "통과" if not bad else f"실패 {len(bad)}건"); sys.exit(1 if bad else 0)
