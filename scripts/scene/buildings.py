"""건물 세 출처(merge_buildings.py 가 합친 것)를 지도 좌표 건물 목록으로 바꾸고(run), 옥상 난간·설비 박스를 더한다(rooftop). 왜: 화면이 건물을 외곽선·높이·지반고·용도로 세우려면 경위도·원본 속성을 로컬 미터 좌표와 용도(kind)로 정리해야 한다. 옥상 설비 위치는 난수 씨앗 42 고정이라 다시 만들어도 같다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import json
import numpy as np
import random
import re
from shapely.geometry import Point, Polygon, shape
from shapely.strtree import STRtree
from common import *


def run(ctx):
    """건물 통합"""
    ZN, elev, parcels = ctx.ZN, ctx.elev, ctx.parcels
    # ---- 건물 (세 출처 통합: merge_buildings.py) ----
    ptree = STRtree([g for _, g in parcels])
    PUBLIC = re.compile(r"공사|공단|진흥원|연수원|정보원|소비자원|연구원|기술원|평가원|센터|청사|본부|관리원|교육원")
    APT = re.compile(r"아파트|리슈빌|푸르지오|자이|힐스|더샵|우미린|호반|LH|휴먼시아|모아엘가|대방|노블랜드|하이빌|예다음|센트레빌|예가|내안애|천년나무")
    def kind_of(p, geom, floors):
        c = geom.representative_point()
        jm = next((parcels[i][0] for i in ptree.query(c) if parcels[i][1].contains(c)), "")
        nm = p.get("name") or ""
        if (p.get("reg") or p.get("apt")) and p.get("use"): return p["use"]     # 건축물대장·공동주택 정보가 있으면 그 용도
        if jm == "학" or re.search(r"학교|유치원", nm): return "school"
        if PUBLIC.search(nm): return "office"
        if APT.search(nm): return "apt"
        if p.get("use"): return p["use"]
        if jm in ("장", "창"): return "factory"
        if floors >= 10: return "apt"
        if floors >= 5: return "office"
        if floors >= 3 or geom.area * 111320 * 89000 > 600: return "shop"
        return "house"

    ASSUMED_FLOOR_H = {"factory": 6.0, "shop": 3.6, "school": 4.0, "office": 4.0}
    HSRC = {"bldrgst": "건축물대장", "osm": "OSM", "gis": "건물통합정보", "floors": "층수×3.3m", "floors1": "층수 1층(불확실)", "est": "인근 단지 추정", "apt": "공동주택 층수×2.9m", None: "정보 없음(1층 가정)"}
    out = []
    PNU_OF = {}                                           # 건물 id → 필지(PNU). 건축인허가를 건물에 붙일 때만 쓰고 화면 데이터에는 안 넣는다
    for f in json.load(open(ROOT / "data/raw/buildings_merged.geojson"))["features"]:
        p = f["properties"]; g = shape(f["geometry"])
        c0 = geo.to_xy(*g.representative_point().coords[0])
        if not ZN.inside(*c0): continue                       # 구역(생활권·연결부·혁신도시) 밖 건물은 뺀다
        polys = []
        for poly in (g.geoms if hasattr(g, "geoms") else [g]):
            rings = []
            for ring in [poly.exterior, *poly.interiors]:
                pts = [geo.to_xy(lo, la) for lo, la in ring.coords][:-1]
                rings.append([[round(x, 2), round(n, 2)] for x, n in pts])
            polys.append(rings)
        # 외곽선 꼭짓점 + 내부 격자점의 지형 고도 → 최저(벽 시작)/최고(지붕 기준)
        lg = shape({"type": "Polygon", "coordinates": [polys[0][0] + [polys[0][0][0]]]}) if polys else None
        samples = [elev(x, n) for poly in polys for x, n in poly[0]]
        if lg is not None and lg.is_valid:
            minx, miny, maxx, maxy = lg.bounds
            samples += [elev(x, n) for x in np.linspace(minx, maxx, 5) for n in np.linspace(miny, maxy, 5) if lg.contains(Point(x, n))]
        floors = p.get("floors") or 0
        h = p.get("height") or (max(floors, 1) * 3.3)
        # 높이를 모르고 '1층 가정'인 건물은 용도별 보통 층고로 보정한다(공장·창고 6m, 상가 3.6m, 학교·업무 4m). 소형 주택·미분류는 3.3m 그대로.
        # 대장·통합정보·OSM 실측이나 도로명주소 층수(층수×3.3m)가 있는 건물은 건드리지 않는다
        _k = kind_of(p, g, floors)
        _adj = p.get("hsrc") in (None, "floors1") and _k in ASSUMED_FLOOR_H
        if _adj: h = max(floors, 1) * ASSUMED_FLOOR_H[_k]
        out.append({
            "id": p["id"], "name": " ".join(filter(None, [p.get("name"), None if re.fullmatch(r"[주부]\d+", p.get("dong") or "") else p.get("dong")])), "floors": floors, "under": p.get("under") or 0,
            "addr": p.get("addr") or "", "kind": kind_of(p, g, floors), "h": round(float(h), 1), "hsrc": HSRC[p.get("hsrc")] + (" · 용도별 층고" if _adj else ""),
            "base": round(max(samples), 2), "low": round(min(samples), 2), "polys": polys,
            **({"reg": p["reg"]} if p.get("reg") else {}), **({"apt": p["apt"]} if p.get("apt") else {})})
        PNU_OF[p["id"]] = p.get("pnu") or ""
    ctx.PNU_OF = PNU_OF; ctx.out = out

def rooftop(ctx):
    """옥상 디테일"""
    out = ctx.out
    # ---- 옥상 디테일: 난간(파라펫) 안쪽 외곽선, 설비 박스 ----
    random.seed(42)
    for b in out:
        b["par"] = None; b["eq"] = []
        if b["kind"] not in ("apt", "office", "shop", "school") or not b["polys"]: continue
        outer = Polygon(b["polys"][0][0])
        if not outer.is_valid or outer.area < 60: continue
        inner = outer.buffer(-0.35, join_style=2)
        if inner.geom_type == "Polygon" and not inner.is_empty:
            b["par"] = [[round(x, 2), round(n, 2)] for x, n in list(inner.exterior.coords)[:-1]]
        if b["kind"] in ("office", "shop", "school") and outer.area > 150:
            zone = outer.buffer(-2.5)
            if zone.is_empty: continue
            minx, miny, maxx, maxy = zone.bounds
            for _ in range(min(7, int(outer.area / 150))):
                for _try in range(12):
                    x, n = random.uniform(minx, maxx), random.uniform(miny, maxy)
                    if zone.contains(Point(x, n)):
                        w, d = random.uniform(1.2, 3.2), random.uniform(1.0, 2.4)
                        b["eq"].append([round(x, 1), round(n, 1), round(w, 1), round(d, 1), round(random.uniform(0.8, 1.8), 1), round(random.uniform(0, 3.14), 2)])
                        break
    print("난간", sum(1 for b in out if b["par"]), "설비", sum(len(b["eq"]) for b in out))


def drop_ghosts(ctx):
    """철거돼 외곽선만 남은 건물 제거. 왜: GIS건물통합정보에는 철거·말소 표시가 없어, 혁신도시 조성 전(2011 일괄 등록) 마을 건물이 잔디·공원·밭 위에 작은 집으로 그려졌다.
    기준(전부 만족): 외곽선 출처가 통합정보(id 'gis…') · 높이 출처가 '정보 없음(1층 가정)' · 이름·주소·층수 없음 ·
    건축물대장(reg)·인허가(pms)·허브(hub)·공동주택(apt)·실거래(rt)·시설(fx, fac)·업장(biz) 어디에도 안 걸림 = 어느 자료도 이 건물이 지금 있다고 말해 주지 않는 것.
    근거: 혁신도시 구역 사진 대조에서 이런 건물 12동 중 10동은 잔디·밭·숲 위, 2동만 실제 작은 건물이었다(실제 작은 건물이 일부 같이 빠지는 것은 감수 — 사용자 결정 2026-11-25).
    모든 단계가 끝난 뒤(조각 저장 직전) 지운다: 앞 단계들이 건물을 목록 번호로 가리켜서, 중간에 지우면 번호가 밀린다."""
    ghost = lambda b: (b["id"].startswith("gis") and b["hsrc"].startswith("정보 없음") and not (b["name"] or b["addr"] or b["floors"])
                       and not any(b.get(k) for k in ("reg", "pms", "hub", "apt", "rt", "fx", "fac", "biz")))
    n0 = len(ctx.out)
    ctx.out = [b for b in ctx.out if not ghost(b)]
    print("정보 없는 통합정보 건물(철거 추정) 제거", n0 - len(ctx.out), "→ 남은", len(ctx.out))


def drop_on_road(ctx):
    """넓은 길 차도 위에 얹힌 건물 제거. 왜: 육교(철골 '기타공공시설' 488㎡)가 건물로, 길이 나기 전의 옛 창고·축사·주택이 새 도로 한가운데 건물로 그려졌다.
    기준(전부 만족): 표기 폭 10m 이상인 길의 차도(차도 폭 = 도로망 cw)와 면적의 30% 이상 겹침 · 주소 없음(도로명주소건물에 없음 = 지금 있다는 근거 없음) · 업장·시설 없음.
    좁은 길(표기 10m 미만, 마을 골목)은 길 선이 몇 m 어긋나도 집이 차도에 걸쳐 보이므로 건드리지 않는다. 주소나 업장이 있는 건물은 현존하니 길 쪽이 어긋난 것으로 보고 둔다.
    육교·지하보도 출입구 같은 구조물을 따로 그리지는 않는다(건물로 그리지 않을 뿐)."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    from shapely.strtree import STRtree
    W = [r for r in ctx.roadnet.roads if not r["bike"] and r["bt"] >= 10]
    carr = [r["line"].buffer(r["cw"] / 2) for r in W]; tree = STRtree(carr)
    def on_road(b):
        if b["addr"] or any(b.get(k) for k in ("biz", "fx", "fac")) or not b["polys"]: return False
        pg = Polygon(b["polys"][0][0]).buffer(0)
        if pg.area < 3: return False
        hit = [carr[i] for i in tree.query(pg) if carr[i].intersects(pg)]
        return bool(hit) and pg.intersection(unary_union(hit)).area >= 0.3 * pg.area
    n0 = len(ctx.out)
    ctx.out = [b for b in ctx.out if not on_road(b)]
    print("넓은 길 차도 위 건물 제거", n0 - len(ctx.out), "→ 남은", len(ctx.out))
