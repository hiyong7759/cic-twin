"""조각(타일) 파일 쓰기. build_scene.py 가 만든 장면 전체(고도 격자·건물·도로·수면·나무)와 바닥 그림을
zones.py 의 조각 격자로 나눠 web/data/tiles/ 에 저장한다. 뷰어(web/main.js)가 카메라 가까운 조각만 불러온다.

파일 (조각 번호 tx,ty):
  index.json         조각 목록·격자·라벨·출처·총계 (맨 처음 한 번 받음)
  search.json        검색용 가벼운 목록 (업장·건물·시설 이름과 위치만) — 모든 조각을 안 불러도 검색됨
  h_{tx}_{ty}.bin    지형 고도 Float32 (경계 밖 1칸 여유 포함: 이웃과 같은 법선을 만들기 위함)
  g_{tx}_{ty}_{L}.jpg 바닥 그림, L=0 원본 … 3 = 1/8
  t_{tx}_{ty}.json   건물·도로·보도·수면
  rl_{tx}_{ty}.bin   연결부(나들목 주변) 전용 나무 (있을 때만. 범위를 줄일 때 한꺼번에 뺄 수 있게 따로 둔다)
  r_{tx}_{ty}.bin    나무 Float32 [x, 고도, z, 종류, 전체번호] — 전체번호는 수종·크기 난수의 씨앗이라 조각으로 나눠도 모양이 같다"""
import json, math, re, shutil, numpy as np
from PIL import Image
from shapely.geometry import Polygon, box
from common import *
from zones import *

OUT = ROOT / "web/data/tiles"
NEW = ROOT / "web/data/tiles.new"                       # 여기에 다 쓴 뒤 OUT 과 바꿔 끼운다: 빌드가 도중에 실패해도 화면은 이전 조각 그대로


def centroid(b):
    p = b["polys"][0][0]
    return sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)


def _polys(g):
    if g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    return [p for part in getattr(g, "geoms", []) for p in _polys(part)]


def write(grid, G, painter, buildings, roads, walks, water, tree_xyz, labels, src, origin, sites=(), site_totals=None, pins=(), lamps=(), bridges=()):
    if NEW.exists(): shutil.rmtree(NEW)
    NEW.mkdir(parents=True)
    tiles = {k: {"b": [], "ro": [], "rl": [], "wa": [], "wl": [], "wt": [], "tr": [], "tl": [], "cp": [], "br": []} for k in grid.all_tiles()}
    lk = grid.zone.link_only                                # 연결부 전용인지: 범위를 줄일 때 한꺼번에 뺄 수 있게 건물·나무·도로를 따로 담는다
    drop = lambda k: k is None                              # 구역 밖(조각 없음)이면 버림
    for seq, b in enumerate(buildings):
        k = grid.tile_of(*centroid(b))
        if k: tiles[k]["b"].append({**b, "seq": seq, **({"lk": 1} if lk(*centroid(b)) else {})})   # seq = 전체 순번: 벽·지붕 색 난수의 씨앗
    mid = lambda pts: (sum(p[0] for p in pts) / len(pts), -sum(p[2] for p in pts) / len(pts))   # 경로 [x, y, z] 점들의 평균 → (x, n)
    for r in roads:
        k = grid.tile_of(*mid(r["p"]))
        if k: tiles[k]["rl" if lk(*mid(r["p"])) else "ro"].append(r)
    for w in walks:
        k = grid.tile_of(*mid(w))
        if k: tiles[k]["wl" if lk(*mid(w)) else "wa"].append(w)
    for b_ in bridges:                                       # 육교는 상판 가운데가 든 조각에 통째로 둔다
        k = grid.tile_of(*[sum(p[i] for p in b_["p"][1:3]) / 2 for i in (0, 1)])
        if k: tiles[k]["br"].append(b_)
    for z in sites:                                          # 공사 필지는 중심이 든 조각에 통째로 둔다 (필지가 작아 조각 경계를 넘는 일은 드물다)
        k = grid.tile_of(z["x"], z["n"])
        if k: tiles[k]["cp"].append({q: v for q, v in z.items() if q not in ("x", "n")})
    # 수면은 조각 경계로 잘라 한 번만 그린다 (겹치면 반투명이 진해짐). 높이는 원래 수면 그대로
    for w in water:
        poly = Polygon(w["r"][0], w["r"][1:]).buffer(0)
        for k, t in tiles.items():
            xa, xb, na, nb = grid.rect(*k)
            for part in _polys(poly.intersection(box(xa, na, xb, nb))):
                if part.area < 5: continue
                t["wt"].append({"h": w["h"], "r": [[[round(x, 1), round(n, 1)] for x, n in list(g.coords)[:-1]] for g in [part.exterior, *part.interiors]]})

    meta = []; n_trees = 0
    for (tx, ty), t in sorted(tiles.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        j0, j1, i0, i1 = grid.span(tx, ty)
        ext = [j0 - (j0 > grid.J0), j1 + (j1 < grid.J1), i0 - (i0 > grid.I0), i1 + (i1 < grid.I1)]
        G[ext[2] - grid.I0:ext[3] - grid.I0 + 1, ext[0] - grid.J0:ext[1] - grid.J0 + 1].astype(np.float32).tofile(NEW / f"h_{tx}_{ty}.bin")
        win = grid.window(tx, ty)
        px = lambda j: j / (NX0 - 1) * grid.IW; py = lambda i: i / (NY0 - 1) * grid.IH
        crop, tpx = painter.paint(tx, ty, win, (px(j0), py(i0), px(j1), py(i1)))   # 바닥 그림·나무: 조각 창만 칠한다 (paint_ground.py)
        sizes = []
        for q in tpx:                                                         # 나무 전체번호 n: 수종·크기 난수의 씨앗 (조각으로 나눠도 같음)
            xyz = [*map(float, tree_xyz(*q)), n_trees]; n_trees += 1
            t["tl" if lk(xyz[0], -xyz[2]) else "tr"].append(xyz)
        for L in range(LODS):
            im = crop if L == 0 else crop.resize((max(1, round(crop.width / 2 ** L)), max(1, round(crop.height / 2 ** L))), Image.LANCZOS)
            im.save(NEW / f"g_{tx}_{ty}_{L}.jpg", quality=88); sizes.append(list(im.size))
        save_json(NEW / f"t_{tx}_{ty}.json", {"buildings": t["b"], "roads": t["ro"], "roadsL": t["rl"], "walks": t["wa"], "walksL": t["wl"], "water": t["wt"], "sites": t["cp"], "bridges": t["br"]})
        np.array(t["tr"], dtype=np.float32).reshape(-1, 5).tofile(NEW / f"r_{tx}_{ty}.bin")
        if t["tl"]: np.array(t["tl"], dtype=np.float32).reshape(-1, 5).tofile(NEW / f"rl_{tx}_{ty}.bin")     # 연결부 전용 나무
        xa, xb, na, nb = grid.rect(tx, ty)
        meta.append({"tx": tx, "ty": ty, "j": [j0, j1], "i": [i0, i1], "ext": ext, "win": list(win), "lods": sizes,
                     "rect": [round(xa, 1), round(xb, 1), round(na, 1), round(nb, 1)], "nb": len(t["b"]), "nt": len(t["tr"]) + len(t["tl"]), "ntl": len(t["tl"])})
    minH = float(np.round(G.min(), 2))
    index = {"version": 1, "origin": origin, "width": round(grid.W, 2), "depth": round(grid.D, 2), "nx": NX0, "ny": NY0,
             "cells": CELLS, "iw": grid.IW, "ih": grid.IH, "minH": minH, "lods": LODS, "tiles": meta,
             "zones": [{"name": z["name"], "kind": z["kind"]} for z in ZONES],
             "labels": labels, "src": src, "sites": site_totals, "pins": list(pins), "lamps": list(lamps), "totals": {"buildings": len(buildings), "trees": n_trees}, "area": round(grid.zone.union.area / 1e6, 1)}
    save_json(NEW / "index.json", index)
    save_json(NEW / "search.json", search_list(buildings, labels, pins))
    size = sum(f.stat().st_size for f in NEW.iterdir()) // 1000000
    old = OUT.with_name("tiles.old")
    if old.exists(): shutil.rmtree(old)
    if OUT.exists(): OUT.rename(old)
    NEW.rename(OUT)
    if old.exists(): shutil.rmtree(old)
    print("조각", len(meta), "개 → web/data/tiles/", size, "MB")
    return n_trees


FXL = {"ev": "충전소", "aed": "AED", "school": "학교", "library": "도서관", "park": "공원", "camera": "단속카메라", "site": "공사·신축", "shelter": "민방위 대피소", "sports": "체육시설"}


def search_list(buildings, labels, pins=()):
    """검색용 가벼운 목록. 건물 위치(loc: id → [x, n, 지반고])로 어느 조각이든 찾아가고, 업장 상세는 조각을 불러온 뒤 건물에서 꺼낸다."""
    norm = lambda s: re.sub(r"\s", "", s or "").lower()
    label_keys = {norm(l["name"]) for l in labels}
    items, loc, cents = [], {}, []
    # 이름·주소가 같은 건물 줄은 한 줄로 합쳐 가장 높은 동만 남긴다(값: (높이, 줄)).
    # 왜: 아파트 단지 부속 건물(쓰레기장·경비실 3m)까지 단지 이름을 그대로 달고 있어 검색에 똑같이 생긴 줄이 쏟아졌다
    #     — "LH충북혁신리슈빌" 65줄, "LH천년나무7단지" 54줄 등 건물 줄 11,326 중 6,844줄(61%)이 글자가 똑같아 고를 수 없었다(2026-12-03 측정).
    #     남는 한 줄은 가장 높은 동이라 눌렀을 때 단지 한가운데로 간다. 지운 동도 지도에서 직접 누르면 정보창은 그대로 나온다.
    bld_rows = {}
    for b in buildings:
        x, n = centroid(b); loc[b["id"]] = [round(x, 1), round(n, 1), b["base"]]; cents.append((x, n, b["id"]))
    for b in buildings:
        for k, z in enumerate(b.get("biz") or []):
            items.append({"t": "biz", "key": norm(z["n"] + z["c"]), "name": z["n"], "g": z["g"], "sub": f'{z["g"]} · {b["name"] or b["addr"]}', "id": b["id"], "k": k})
        for z in b.get("fx") or []:                       # 건물에 붙은 시설 (충전소·AED·학교·도서관). 이미 지도 라벨(시설)로 검색되는 이름은 중복이라 뺀다
            if norm(z["nm"]) in label_keys: continue
            items.append({"t": "fx", "key": norm(z["nm"] + FXL[z["k"]]), "name": z["nm"], "k": z["k"], "sub": f'{FXL[z["k"]]} · {b["name"] or b["addr"]}', "id": b["id"]})
        if b["name"] or b["addr"]:
            # 주소가 없는 건물은 " · 45m" 처럼 설명이 가운뎃점으로 시작하던 것을 고친다(593줄, 2026-12-03)
            row = {"t": "bld", "key": norm(b["name"] + b["addr"]), "name": b["name"] or b["addr"],
                   "sub": f'{b["addr"] + " · " if b["name"] and b["addr"] else ""}{math.floor(b["h"] + 0.5)}m', "id": b["id"]}
            k_ = (b["name"], b["addr"])
            if k_ not in bld_rows or b["h"] > bld_rows[k_][0]: bld_rows[k_] = (b["h"], row)
    items += [r for _, r in bld_rows.values()]
    for k, l in enumerate(labels):                          # 시설: 80m 안 가장 가까운 건물 (없으면 위치로만 이동)
        best = min(cents, key=lambda c: (c[0] - l["x"]) ** 2 + (c[1] - l["n"]) ** 2)
        d = ((best[0] - l["x"]) ** 2 + (best[1] - l["n"]) ** 2) ** 0.5
        items.append({"t": "place", "key": norm(l["name"]), "name": l["name"], "sub": "시설", "l": k, "id": best[2] if d < 80 else None})
    for k, z in enumerate(pins):                            # 건물에 안 붙은 시설 핀 (위치로만 이동)
        items.append({"t": "fx", "key": norm(z["nm"] + FXL[z["k"]]), "name": z["nm"], "k": z["k"], "sub": f'{FXL[z["k"]]} · 지도 핀', "p": k, "id": None})
    return {"items": items, "loc": loc}
