"""빈자리 검산 — 새 건물이 설 자리가 기존 건물·도로·다른 자리와 겹치지 않는지 도형으로 다시 잰다(BLK-11).
왜: 자리는 1m 칸 그림에서 찾으므로, 찾는 쪽이 틀려도 화면을 열기 전에는 모른다. 찾는 방법과 다른 방법(도형 겹침)으로 확인한다.
쓰기: .venv/bin/python scripts/qa/lots_test.py
"""
import json, glob, math, sys
from pathlib import Path
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]; bad = []
def need(n, what, of): print(("✓ " if not n else "✗ ") + f"{what} ({n} / {of})"); n and bad.append(what)
blocks = json.loads((ROOT / "web/data/game/blocks.json").read_text())["blocks"]; foot, ids, lines, water, works = [], [], [], [], []
for f in glob.glob(str(ROOT / "web/data/tiles/t_*.json")):
    d = json.loads(Path(f).read_text())
    for b in d["buildings"]:
        g = unary_union([Polygon(r[0]).buffer(0) for r in b["polys"] if len(r[0]) >= 3])
        if not g.is_empty: foot.append(g); ids.append(b["id"])
    lines += [LineString([(p[0], -p[2]) for p in r["p"]]).buffer(1.5 * max(1, r.get("l", 1))) for r in d["roads"] if len(r["p"]) > 1]
    works += [Polygon([q[:2] for q in s["r"]]).buffer(0) for s in d.get("sites") or [] if s["s"] == "c" and len(s["r"]) >= 3]
    water += [Polygon(w["r"][0]).buffer(0) for w in d.get("water") or []]
def sq(p):
    x, n, h, r = p[:4]; c, s = math.cos(r) * h, math.sin(r) * h
    return Polygon([(x + a * c - b * s, n + a * s + b * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
bt, rt, wt = STRtree(foot), STRtree(lines), STRtree(water); pads = []
for b in blocks:
    for p in b["parcels"]:
        for tier, L in p["pads"].items(): pads += [(p["id"], tier, i, sq(q), set(p["bld"])) for i, q in enumerate(L)]
    if "pad" in b: pads.append((b["id"], "LM", 0, sq(b["pad"]), set()))                                    # 빈 땅 단지는 곁의 건물을 그대로 둔다
    if "redo" in b: pads.append((b["id"], "LM", 1, sq(b["redo"]), {e["bid"] for e in b["existing"]}))        # 재개발은 헌 동네를 헌다
hit = lambda g, tree, L: [i for i in tree.query(g) if L[i].intersection(g).area > 0.5]
need(sum(any(ids[i] not in own for i in hit(g, bt, foot)) for *_, g, own in pads), "자리가 기존 건물과 겹치지 않는다(헐 건물은 뺀다)", len(pads))
need(sum(bool(hit(g, rt, lines)) for *_, g, _ in pads), "자리가 차도를 덮지 않는다", len(pads)); need(sum(bool(hit(g, wt, water)) for *_, g, _ in pads), "자리가 물 위에 있지 않다", len(pads))
need(sum(bool(hit(g, STRtree(works), works)) for *_, g, _ in pads), "실제로 공사 중인 땅에 자리가 없다", len(pads))
shore = [g for _, t_, _, g, _ in pads if t_ == "W"]; need(sum(water[int(wt.nearest(g))].distance(g) > 14.5 for g in shore) if shore else 1, "하천 자리는 모두 물가다", len(shore))
near = [(q, sq(q)) for b in blocks for p in b["parcels"] for q in p["pads"].get("S", []) if q[4] <= 8]; road = [r.buffer(0) for r in lines]
need(sum(min(road[int(j)].distance(g) for j in rt.query(g.buffer(14))) > 11 if len(rt.query(g.buffer(14))) else True for _, g in near) if near else 1, "길가 자리는 모두 차도 곁이다", len(near))
flat = [p for p in pads if p[1] != "LM"]; t = STRtree([p[3] for p in flat]); n = 0
for i, (pid, tier, k, g, _) in enumerate(flat): n += any(j > i and (flat[j][0] != pid or flat[j][1] == tier) and flat[j][3].intersection(g).area > 0.5 for j in t.query(g))
need(n, "두 자리가 서로 겹치지 않는다", len(flat))
sys.exit("실패: " + " / ".join(bad) if bad else 0)
