"""세 출처 건물 통합 → data/raw/buildings_merged.geojson
 외곽선 우선순위: GIS건물통합정보(동별, 공식) > OSM(동별) > 국가기본도 건물(통합정보·OSM 에 없는 동을 채움)
 - 이미 채택된 외곽선과 30% 이상 겹치는 후보는 버림
 높이 우선순위: 건축물대장 > OSM height/levels > 통합정보 height/층수 > 국가기본도 층수(2층 이상만)
 출처 파일은 모두 저장·가공이 허락된 것: 통합정보·국가기본도는 V-World 다운로드 서비스의 CC BY 파일(fetch_dl.py),
 OSM 은 ODbL, 대장·도로명주소는 건축HUB(fetch_title.py). 예전에 쓰던 V-World 오픈API(도로명주소건물·NED)는 쓰지 않는다(docs/vworld-free.md).
"""
import json, re, collections
from shapely.geometry import shape, mapping
from shapely.strtree import STRtree
from common import *
import ghosts

def load(n): return json.load(open(ROOT / f"data/raw/{n}.geojson"))["features"]
KX, KY = 111320 * 0.7996, 110574          # 이 위도에서 도→m (면적 비교용)
area = lambda g: g.area * KX * KY

src = []   # (source, geom, props)
for f in load("bldginfo"): src.append(("gis", shape(f["geometry"]).buffer(0), f["properties"]))
for f in load("osm_buildings"): src.append(("osm", shape(f["geometry"]).buffer(0), f["properties"]))
for f in load("ngii_buildings"): src.append(("ngii", shape(f["geometry"]).buffer(0), f["properties"]))
_seen = {k: ghosts.Seen([g for t, g, _ in src if t == k and not g.is_empty], KX, KY) for k in ("ngii", "osm")}   # 작은 건물도 '있다'는 근거라 12㎡ 거르기 전에 만든다
src = [s for s in src if not s[1].is_empty and area(s[1]) >= 12]

accepted = []
for s in src:   # gis → osm → ngii 순서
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
    info = {"name": "", "dong": "", "addr": "", "floors": None, "under": 0, "height": None, "hsrc": None, "use": None, "pnu": "", "ufids": [], "gisreg": None,
            "gisdate": "", "seen": s != "gis" or any(v.cover(g) >= ghosts.COVER for v in _seen.values()), "ngii": any(t == "ngii" for t, *_ in rel)}
    for t, h, q, ratio in sorted(rel, key=lambda r: {"osm": 0, "gis": 1, "ngii": 2}[r[0]]):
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
            info["gisdate"] = info["gisdate"] or re.sub(r"\D", "", q.get("useapr_day") or "")
            if info["height"] is None and 0 < (q.get("height") or 0) <= 250: info["height"], info["hsrc"] = q["height"], "gis"
            if info["floors"] is None and (q.get("grnd_flr") or 0) > 0: info["floors"] = q["grnd_flr"]
            info["under"] = info["under"] or (q.get("ugrnd_flr") or 0)
            info["name"] = info["name"] or (q.get("bld_nm") or "")
            info["dong"] = info["dong"] or (q.get("dong_nm") or "")
            info["pnu"] = info["pnu"] or (q.get("pnu") or "")
            info["use"] = info["use"] or GIS_USE.get((q.get("usability") or "")[:2])
            if info["gisreg"] is None and q.get("use_nm"):        # 대장과 못 맞춘 건물에 쓸 대장 요약(통합정보 파일에 대장 속성이 같이 있다)
                info["gisreg"] = {"main": q["use_nm"], "detail": "", "approved": re.sub(r"\D", "", q.get("useapr_day") or ""),
                                  "total": q.get("totalarea") or "", "strct": q.get("strct") or ""}
        else:   # 국가기본도
            if ratio < 1.5 and info["floors"] is None and q.get("floors"): info["floors"] = q["floors"]
            info["name"] = info["name"] or (q.get("name") or "")
            info["pnu"] = info["pnu"] or (q.get("pnu") or "")
    if info["height"] is None and info["floors"]:
        info["height"], info["hsrc"] = info["floors"] * 3.3, ("floors1" if info["floors"] == 1 else "floors")
    out.append({"type": "Feature", "properties": {"id": f"{s}{k}", "src": s, **info}, "geometry": mapping(g)})

# 필지 번호(PNU)는 건물이 실제로 서 있는 지금 지적도 필지에서 가져온다. 왜: 통합정보 파일에는 혁신도시 조성 전 옛 지번이,
# 국가기본도에는 다른 법정동 코드가 붙은 경우가 있어(예: 천년나무7단지) 그대로 쓰면 건축물대장(지금 지번)과 이어지지 않는다(2026-12-02 확인)
_parcels = [(f["properties"]["pnu"], shape(f["geometry"])) for f in load("parcels")]
_pt = STRtree([g for _, g in _parcels])
for f in out:
    p = f["properties"]
    c = shape(f["geometry"]).representative_point()
    p["pnu"] = next((_parcels[i][0] for i in _pt.query(c) if _parcels[i][1].contains(c)), "") or p["pnu"]

# 건축물대장 표제부(fetch_title.py 결과, 건축HUB)가 있으면 최우선 적용: 동명 → 건축면적 근사 → 필지 1대1 짝 순으로 매칭 (ufid 짝은 예전 NED 때만 있었다)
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
    # 철거된 옛 건물 빼기: 통합정보 파일에는 재개발로 헐린 건물 외곽선이 남아 있는 경우가 있다(예: 음성아이파크 자리의 1999년 공장 —
    # 대장 높이 82m 를 공장 외곽선에 붙여 세워 모양이 엉뚱해졌다, 2026-12-02 사용자 확인). 다음을 모두 만족하면 헐린 것으로 본다:
    # 국가기본도에 없음 + 그 필지 대장 건물이 모두 2020년 이후 승인(새로 지은 단지) + 외곽선 자체 승인일이 대장보다 이르거나,
    # 승인일이 없으면서 200㎡ 이상인데 대장 어느 동의 건축면적과도 맞지 않음(0.6~1.6배. 작은 것은 경비실·창고일 수 있어 둔다). 진짜 새 동의 외곽선이 없으면 그 동은 비어 보이며, 지어낸 모양으로 채우지 않는다
    stale = set()
    for pnu, fs in by_pnu.items():
        items = reg.get(pnu) or []
        first = min((it["approved"] for it in items if len(it["approved"] or "") == 8), default="")
        if not items or first < "20200101": continue
        for f in fs:
            p = f["properties"]
            if p["src"] != "gis" or p["ngii"]: continue
            A = area(shape(f["geometry"]))
            fits = any(0.6 < float(it["arch"] or 0) / max(A, 1) < 1.6 for it in items)
            if (p["gisdate"] and p["gisdate"] < first) or (not p["gisdate"] and not fits and A >= 200): stale.add(p["id"])
    out = [f for f in out if f["properties"]["id"] not in stale]
    by_pnu = {}
    for f in out: by_pnu.setdefault(f["properties"]["pnu"], []).append(f)
    print("철거된 옛 외곽선 뺌", len(stale), sorted(stale)[:20])
    # 지금은 없는 건물 빼기(ghosts.py): 대장·주소를 붙이기 전에 해야 옛 외곽선이 진짜 건물의 대장을 가로채지 않는다
    log = {"gone": [], "unsure": []}
    for f in out:
        p = f["properties"]
        if p["seen"]: continue
        g = shape(f["geometry"]); c = g.representative_point()
        gone, why = ghosts.judge(p["gisdate"], bool(p["gisreg"]), area(g), reg.get(p["pnu"]) or [])
        log["gone" if gone else "unsure"].append({"id": p["id"], "why": why, "lon": round(c.x, 6), "lat": round(c.y, 6), "m2": round(area(g)), "pnu": p["pnu"], "name": p["name"], "gisdate": p["gisdate"], "use": (p["gisreg"] or {}).get("main", "")})
    save_json(ROOT / "data/raw/ghosts.json", log)
    drop = {r["id"] for r in log["gone"]}
    out = [f for f in out if f["properties"]["id"] not in drop]
    by_pnu = {}
    for f in out: by_pnu.setdefault(f["properties"]["pnu"], []).append(f)
    for k, t in (("gone", "지금은 없는 건물 뺌"), ("unsure", "확실하지 않아 남김")): print(t, len(log[k]), dict(collections.Counter(r["why"] for r in log[k])))
    def apply(f, it, how):
        p = f["properties"]; fl = int(it["floors"] or 0); ht = float(it["height"] or 0); use = reg_use(it) or p["use"]
        if fl <= 0: return
        p["floors"], p["under"], p["use"], p["hsrc"] = fl, int(it["under"] or 0), use, "bldrgst"
        p["height"] = ht if 2.2 <= ht / fl <= 12 else fl * FLOOR_H.get(use, 3.3)
        p["name"] = p["name"] or it["name"]; p["dong"] = p["dong"] or it["dong"]; p["addr"] = p["addr"] or it.get("addr", "")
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
                if 0.3 < float(it["arch"] or 0) / max(area(shape(f["geometry"])), 1) < 3.3: apply(f, it, "pair"); free.remove(it)
        # 5) 여러 동이 합쳐진 외곽선: 통합정보 파일은 붙어 있는 아파트 동(+저층부)을 한 외곽선으로 그린 경우가 있다.
        #    (음성아이파크의 큰 외곽선은 합쳐진 동이 아니라 헐린 옛 공장이었다 — 위의 '철거된 옛 건물 빼기'에서 먼저 뺀다)
        #    남은 외곽선이 그 필지 주건축물 한 동(건축면적 중간값)보다 1.5배 이상 크면 여러 동이 합쳐진 것으로 보고,
        #    주건축물들의 중간 높이(층수)를 준다. 어느 동인지는 모르므로 동 이름은 붙이지 않는다.
        #    예전 V-World 대장(NED)은 통합정보 식별번호로 바로 이어져 이 규칙이 필요 없었다(2026-12-02)
        mains = sorted((it for it in items if it["atch"] == "0" and int(it["floors"] or 0) > 0), key=lambda it: float(it["height"] or 0) or int(it["floors"]) * 3)
        if len(mains) >= 2:
            mid = mains[len(mains) // 2]; arch_mid = sorted(float(it["arch"] or 0) for it in mains)[len(mains) // 2]
            for f in fs:
                if "reg" not in f["properties"] and arch_mid > 0 and 1.5 * arch_mid <= area(shape(f["geometry"])) <= 6 * arch_mid:   # 6배 넘게 넓은 것은 지하주차장·저층부로 보고 뺀다
                    dong = f["properties"]["dong"]; apply(f, mid, "merged"); f["properties"]["dong"] = dong
    print("건축물대장 매칭", sum(hit.values()), "동", dict(hit))
    # 대장과 못 맞춘 건물: 그 필지 대장의 도로명주소가 하나뿐이면 그 주소를 쓴다 (한 필지 = 한 주소인 경우가 대부분)
    for pnu, fs in by_pnu.items():
        addrs = {it.get("addr") for it in reg.get(pnu) or [] if it.get("addr")}
        if len(addrs) == 1:
            for f in fs: f["properties"]["addr"] = f["properties"]["addr"] or next(iter(addrs))

# 공동주택 동·층·호(fetch_title.py → aptunits.json, 건축HUB 전유부): 같은 필지에서 동명 일치 → 층수·세대·층별 호 목록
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

for f in out:                                        # 대장과 못 맞춘 건물은 통합정보 파일의 대장 요약을 쓴다
    p = f["properties"]; g = p.pop("gisreg"); p.pop("gisdate"); p.pop("ngii"); p.pop("seen")
    if "reg" not in p and g: p["reg"] = g
save_json(ROOT / "data/raw/buildings_merged.geojson", {"type": "FeatureCollection", "features": out})
for f in out: del f["properties"]["ufids"]
print("통합", len(out), "외곽선 출처", collections.Counter(f["properties"]["src"] for f in out))
print("높이 출처", collections.Counter(f["properties"]["hsrc"] for f in out))
print("용도", collections.Counter(f["properties"]["use"] for f in out))
