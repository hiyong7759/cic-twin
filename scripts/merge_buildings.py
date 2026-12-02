"""세 출처 건물 통합 → data/raw/buildings_merged.geojson
 외곽선 우선순위: GIS건물통합정보(동별, 공식) > OSM(동별) > 도로명주소건물(뭉친 외곽선 多)
 - 이미 채택된 외곽선과 30% 이상 겹치는 후보는 버림
 높이 우선순위: OSM height/levels > 통합정보 height/층수 > 도로명주소 층수(1층은 '불확실')
"""
import json, re, collections
from shapely.geometry import shape, mapping
from shapely.strtree import STRtree
from common import *

def load(n): return json.load(open(ROOT / f"data/raw/{n}.geojson"))["features"]
KX, KY = 111320 * 0.7996, 110574          # 이 위도에서 도→m (면적 비교용)
area = lambda g: g.area * KX * KY

src = []   # (source, geom, props)
for f in load("bldginfo"): src.append(("gis", shape(f["geometry"]).buffer(0), f["properties"]))
for f in load("osm_buildings"): src.append(("osm", shape(f["geometry"]).buffer(0), f["properties"]))
for f in load("buildings"): src.append(("spbd", shape(f["geometry"]).buffer(0), f["properties"]))
src = [s for s in src if not s[1].is_empty and area(s[1]) >= 12]

accepted = []
for s in src:   # gis → osm → spbd 순서
    g = s[1]
    if accepted:
        tree = STRtree([a[1] for a in accepted])
        ov = sum(accepted[i][1].intersection(g).area for i in tree.query(g))
        if ov > 0.3 * g.area: continue
    accepted.append(s)

alltree = STRtree([s[1] for s in src])
GIS_USE = {"01": "house", "02": "apt", "03": "shop", "04": "shop", "07": "shop", "13": "shop", "15": "shop", "16": "shop",
           "05": "office", "09": "office", "14": "office", "24": "office", "10": "school", "11": "school", "12": "school",
           "17": "factory", "18": "factory", "19": "factory", "20": "factory", "21": "factory", "22": "factory"}
OSM_USE = {"apartments": "apt", "residential": "apt", "house": "house", "detached": "house", "public": "office", "government": "office",
           "office": "office", "civic": "office", "commercial": "shop", "retail": "shop", "industrial": "factory", "warehouse": "factory",
           "school": "school", "university": "school", "kindergarten": "school", "college": "school"}
out = []
for k, (s, g, p) in enumerate(accepted):
    A = g.area
    rel = []
    for i in alltree.query(g):
        t, h, q = src[i]
        inter = h.intersection(g).area
        if inter > 0.5 * min(A, h.area): rel.append((t, h, q, h.area / A))
    info = {"name": "", "dong": "", "addr": "", "floors": None, "under": 0, "height": None, "hsrc": None, "use": None, "pnu": "", "ufids": []}
    for t, h, q, ratio in sorted(rel, key=lambda r: {"osm": 0, "gis": 1, "spbd": 2}[r[0]]):
        if t == "osm":
            lv, ht = q.get("building:levels"), q.get("height")
            try:
                if info["height"] is None and ht: info["height"], info["hsrc"] = float(re.sub(r"[^\d.]", "", ht)), "osm"
                if info["floors"] is None and lv: info["floors"] = int(float(lv))
            except ValueError: pass
            info["name"] = info["name"] or q.get("name", "")
            info["use"] = info["use"] or OSM_USE.get(q.get("building"))
        elif t == "gis":
            info["ufids"].append(q["ufid"])
            if info["height"] is None and 0 < (q.get("height") or 0) <= 250: info["height"], info["hsrc"] = q["height"], "gis"
            if info["floors"] is None and (q.get("grnd_flr") or 0) > 0: info["floors"] = q["grnd_flr"]
            info["under"] = info["under"] or (q.get("ugrnd_flr") or 0)
            info["name"] = info["name"] or (q.get("bld_nm") or "")
            info["dong"] = info["dong"] or (q.get("dong_nm") or "")
            info["pnu"] = info["pnu"] or (q.get("pnu") or "")
            info["use"] = info["use"] or GIS_USE.get((q.get("usability") or "")[:2])
        else:
            if ratio < 1.5 and info["floors"] is None and (q.get("gro_flo_co") or 0) > 0: info["floors"] = q["gro_flo_co"]
            info["name"] = info["name"] or (q.get("buld_nm") or "")
            if ratio < 1.5: info["dong"] = info["dong"] or (q.get("buld_nm_dc") or "")
            info["addr"] = info["addr"] or " ".join(filter(None, [q.get("sigungu"), q.get("gu"), q.get("rd_nm"), q.get("buld_no")]))
            info["under"] = info["under"] or (q.get("und_flo_co") or 0)
            info["pnu"] = info["pnu"] or (q.get("pnu") or "")
    if info["height"] is None and info["floors"]:
        info["height"], info["hsrc"] = info["floors"] * 3.3, ("floors1" if info["floors"] == 1 else "floors")
    out.append({"type": "Feature", "properties": {"id": f"{s}{k}", "src": s, **info}, "geometry": mapping(g)})

# PNU 없는 건물(OSM 등)은 중심점이 놓인 필지에서 보충
_parcels = [(f["properties"]["pnu"], shape(f["geometry"])) for f in load("parcels")]
_pt = STRtree([g for _, g in _parcels])
for f in out:
    p = f["properties"]
    if not p["pnu"]:
        c = shape(f["geometry"]).representative_point()
        p["pnu"] = next((_parcels[i][0] for i in _pt.query(c) if _parcels[i][1].contains(c)), "")

# 동명: 도로명주소건물(동별 외곽선 + 동 명칭) 안에 대부분 들어가는 건물 조각에 부여 (OSM 이 한 동을 여러 조각으로 나눈 경우)
_ot = STRtree([shape(f["geometry"]) for f in out])
for t, g, q in src:
    if t != "spbd" or not q.get("buld_nm_dc"): continue
    ov = sorted(((_ot.geometries[i].intersection(g).area, i) for i in _ot.query(g)), reverse=True)
    for k, (a, i) in enumerate(ov):                   # 가장 많이 겹치는 건물 + 대부분 안에 들어가는 조각
        o = out[i]["properties"]; og = _ot.geometries[i]
        if not o["dong"] and (a > 0.5 * og.area or (k == 0 and a > 0.3 * min(og.area, g.area))): o["dong"] = q["buld_nm_dc"]

# 건축물대장 표제부(fetch_bldrgst.py 결과)가 있으면 최우선 적용: 통합정보 ufid=gisIdntfcNo → 동명 → 건축면적 근사 순으로 매칭
REG_USE = {"단독주택": "house", "공동주택": "apt", "업무시설": "office", "의료시설": "office", "방송통신시설": "office", "교정및군사시설": "office",
           "교육연구시설": "school", "공장": "factory", "창고시설": "factory", "위험물저장및처리시설": "factory", "자동차관련시설": "factory",
           "동.식물 관련시설": "factory", "분뇨.쓰레기처리시설": "factory", "자원순환관련시설": "factory"}
def reg_use(it):
    if re.search(r"학교|유치원|어린이집|아동", it["detail"]): return "school"
    if it["main"] == "교육연구시설" and re.search(r"연구", it["detail"]): return "office"
    return REG_USE.get(it["main"], "shop" if it["main"] else None)
FLOOR_H = {"apt": 2.9, "house": 3.0, "shop": 3.6, "office": 4.0, "school": 4.0, "factory": 6.0}
dn = lambda s: re.sub(r"\s|동$|제", "", s or "")
by_pnu = {}
for f in out: by_pnu.setdefault(f["properties"]["pnu"], []).append(f)
reg_p = ROOT / "data/cache/bldrgst.json"
if reg_p.exists():
    reg = json.load(open(reg_p)); hit = collections.Counter()
    def apply(f, it, how):
        p = f["properties"]; fl = int(it["floors"] or 0); ht = float(it["height"] or 0); use = reg_use(it) or p["use"]
        if fl <= 0: return
        p["floors"], p["under"], p["use"], p["hsrc"] = fl, int(it["under"] or 0), use, "bldrgst"
        p["height"] = ht if 2.2 <= ht / fl <= 12 else fl * FLOOR_H.get(use, 3.3)
        p["name"] = p["name"] or it["name"]; p["dong"] = p["dong"] or it["dong"]
        p["reg"] = {k: it[k] for k in ("main", "detail", "approved", "total", "strct")}
        hit[how] += 1
    for pnu, fs in by_pnu.items():
        items = reg.get(pnu) or []
        if not items: continue
        free = list(items)
        byid = {it["gis"]: it for it in items}
        for f in fs:                                   # 1) 통합정보 식별자 (부속건축물 포함)
            m = next((byid[u] for u in f["properties"]["ufids"] if u in byid and byid[u] in free), None)
            if m: apply(f, m, "ufid"); free.remove(m)
        free = [it for it in free if it["atch"] == "0" and int(it["floors"] or 0) > 0]
        for f in fs:                                   # 2) 동명
            if "reg" in f["properties"]: continue
            d = dn(f["properties"]["dong"])
            m = next((it for it in free if d and dn(it["dong"]) == d), None)
            if m: apply(f, m, "dong"); free.remove(m)
        for f in fs:                                   # 3) 건축면적 근사 (0.6~1.6배)
            if "reg" in f["properties"] or not free: continue
            A = area(shape(f["geometry"]))
            m = min(free, key=lambda it: abs(float(it["arch"] or 0) - A))
            if 0.6 < float(m["arch"] or 0) / max(A, 1) < 1.6: apply(f, m, "area"); free.remove(m)
        # 4) 필지 1대1 짝: 앞 규칙에 안 걸리고 남은 건물과 대장 건물의 수가 같으면 면적 순서대로 짝짓는다(건축면적 차이가 0.3~3.3배 안일 때만).
        #    한 필지에 건물 하나·대장 건물 하나가 남은 경우가 대부분이고, 면적이 크게 다른 건물은 같은 건물이 아니라고 보고 버린다
        left = [f for f in fs if "reg" not in f["properties"]]
        if left and len(left) == len(free):
            la = sorted(left, key=lambda f: area(shape(f["geometry"]))); fr = sorted(free, key=lambda it: float(it["arch"] or 0))
            for f, it in zip(la, fr):
                if 0.3 < float(it["arch"] or 0) / max(area(shape(f["geometry"])), 1) < 3.3: apply(f, it, "pair")
    print("건축물대장 매칭", sum(hit.values()), "동", dict(hit))

# 공동주택 동·층·호(fetch_bldrgst.py → aptunits.json): 같은 필지에서 동명 일치 → 층수·세대·층별 호 목록
def floor_no(s):
    m = re.search(r"\d+", s or "")
    if not m: return None
    return -int(m.group()) if re.match(r"\s*(B|지하|지)", s) else int(m.group())
units_p = ROOT / "data/cache/aptunits.json"
if units_p.exists():
    units = json.load(open(units_p)); hit = 0; miss = []
    for pnu, rows in units.items():
        if not rows: continue                                    # 공동주택 없는 필지는 건너뜀 (전 건물을 훑는 비용이 큼)
        dongs = {}
        for cpx, dong, fl, ho, ar in rows: dongs.setdefault(dn(dong), []).append((cpx, floor_no(fl), ho, ar))
        pg = next((g for q, g in _parcels if q == pnu), None)     # 필지 안에 놓인 건물도 후보 (PNU 가 이웃 필지로 잡힌 경우)
        fs = by_pnu.get(pnu, []) + ([f for f in out if f["properties"]["pnu"] != pnu and pg.contains(shape(f["geometry"]).representative_point())] if pg else [])
        for d, us in dongs.items():
            parts = [f for f in fs if dn(f["properties"]["dong"]) == d]     # 한 동이 여러 조각일 수 있음
            if not parts and len(dongs) == 1 and len(fs) == 1: parts = fs     # 단동 단지
            if not parts: miss.append(f"{us[0][0]} {d}"); continue
            fls = {}
            for _, fl, ho, ar in us:
                if fl is not None: fls.setdefault(fl, []).append(ho)
            top = max(fls) if fls else 0
            apt = {"u": len(us), "fl": {k: sorted(v, key=lambda h: (len(h), h)) for k, v in sorted(fls.items())},
                   "t": dict(sorted(collections.Counter(round(ar) for *_, ar in us).items()))}
            for f in parts:
                p = f["properties"]
                p["apt"] = apt; p["use"] = "apt"
                if not p["name"] or re.fullmatch(r"[가-힣]동", p["name"]): p["name"] = us[0][0]
                if p["hsrc"] in ("bldrgst", "osm", "gis") and (len(parts) > 1 or p["height"] >= top * 2.6): continue   # 실측 우선 (단차 있는 조각)
                if top > (p["floors"] or 0) or p["hsrc"] not in ("bldrgst", "osm", "gis"):
                    p["floors"] = max(top, p["floors"] or 0); p["height"], p["hsrc"] = p["floors"] * 2.9 + 1.5, "apt"
            hit += 1
    print("공동주택 동 매칭", hit, "미매칭", len(miss), miss[:12])

# 높이 없는 공동주택: 같은 필지 → 반경 250m 공동주택의 실측 높이 중앙값 (출처 '추정')
import numpy as np
from shapely.geometry import shape as _shape
apts = [(f, _shape(f["geometry"]).centroid) for f in out if f["properties"]["use"] == "apt"]
MEASURED = ("osm", "gis", "floors", "bldrgst", "apt")
meas = [(f, c) for f, c in apts if f["properties"]["hsrc"] in MEASURED]
for f, c in apts:
    p = f["properties"]
    if p["hsrc"] in MEASURED: continue
    same = [m["properties"]["height"] for m, _ in meas if p["pnu"] and m["properties"]["pnu"] == p["pnu"]]
    near = same or [m["properties"]["height"] for m, mc in meas if mc.distance(c) * 100000 < 250]
    if near:
        p["height"], p["hsrc"] = float(np.median(near)), "est"
        p["floors"] = max(1, round(p["height"] / 3.0))

save_json(ROOT / "data/raw/buildings_merged.geojson", {"type": "FeatureCollection", "features": out})
for f in out: del f["properties"]["ufids"]
print("통합", len(out), "외곽선 출처", collections.Counter(f["properties"]["src"] for f in out))
print("높이 출처", collections.Counter(f["properties"]["hsrc"] for f in out))
print("용도", collections.Counter(f["properties"]["use"] for f in out))
