"""POI 정제 → 지도 라벨 목록. build_scene.py 에서 사용."""
import json, re, math
from common import *

EXCL = re.compile(r"입구|자료실|정류장|경비실|주차장|협동조합|충전소|기숙사|버스|학원|여행사|119|이장|출판|단체|교회|수의|슈퍼|마트|급식|대피소|"
                  r"평가장|시험동|평가동|식당|카페|약국|점$|옥외|경영경제|정보자료실|후문|정문|매점|관리사무소|상가|분양|모델하우스|공사중|"
                  r"도서실|전용|작은도서관|스터디|허브센터|^KATS")
INST = re.compile(r"공사|진흥원|연구원|연수원|정보원|평가원|개발원|소비자원|표준원|인재개발원|공단")
INST_NOGONGSA = re.compile(r"진흥원|연구원|연수원|정보원|평가원|개발원|소비자원|표준원|인재개발원|공단")   # "공사"는 건설·유통 회사 이름에도 많아 공공기관 분류가 있을 때만 기관으로 본다(칠칠공사·동양유통공사·…신축공사 가 기관으로 뽑히던 것을 막음)
T2 = re.compile(r"(초등학교|중학교|고등학교)$|(근린공원|수변공원|체육공원|호수공원)$|출장소$|행정복지센터$|우체국$|파출소$|지구대$|소방서$|안전센터$|보건지소$|도서관$")

def norm(n):
    n = re.sub(r"\(.*?\)|\s|KISDI", "", n)
    n = re.sub(r"(진천본원|본원|본사|본관)$", "", n)
    return n

def build(to_xy, elev):
    pois = json.load(open(ROOT / "data/raw/pois.json"))
    groups = {}
    for p in pois:
        nm, cat = p["name"], p["cat"]
        if EXCL.search(nm): continue
        if INST.search(nm) and ("공공기관" in cat or "행정" in cat or (len(nm) >= 6 and INST_NOGONGSA.search(nm))): tier = 1
        elif T2.search(nm) or "아파트단지" in cat: tier = 2
        else: continue
        k = norm(nm)
        groups.setdefault(k, []).append((tier, nm, p["lon"], p["lat"]))
    raw = []
    for k, g in groups.items():
        # 같은 이름이 멀리 떨어져 있으면 별개 (400m)
        clusters = []
        for t, nm, lo, la in g:
            x, n = to_xy(lo, la)
            for c in clusters:
                if math.hypot(c["x"] - x, c["n"] - n) < (700 if t == 1 else 400):
                    c["pts"].append((x, n)); c["x"] = sum(p[0] for p in c["pts"]) / len(c["pts"]); c["n"] = sum(p[1] for p in c["pts"]) / len(c["pts"]); break
            else:
                clusters.append({"x": x, "n": n, "pts": [(x, n)], "tier": t, "name": min((q[1] for q in g), key=len)})
        for c in clusters:
            c["key"] = k; raw.append(c)
    # 표기 변형 병합: 300m 안에서 앞 6글자가 같으면 지점이 많은 쪽 이름으로
    raw.sort(key=lambda c: -len(c["pts"]))
    out = []
    def other_no(a, b):   # 둘 다 번호가 있고 다르면 다른 단지다(LH천년나무4단지·7단지는 앞 6글자가 같고 600m 안이라 하나가 사라졌다)
        a, b = re.findall(r"\d+", a), re.findall(r"\d+", b)
        return bool(a and b and a != b)
    for c in raw:
        if any(not other_no(o["key"], c["key"]) and (o["key"][:6] == c["key"][:6] or o["key"] in c["key"] or c["key"] in o["key"])
               and (c["tier"] == 1 or math.hypot(o["x"] - c["x"], o["n"] - c["n"]) < 600) for o in out): continue   # 기관은 영역 내 1개
        out.append(c)
    return [{"name": re.sub(r"\(.*?\)", "", c["name"]), "tier": c["tier"], "x": round(c["x"], 1), "n": round(c["n"], 1),
             "h": round(elev(c["x"], c["n"]), 1), "up": FREE_UP, "_pts": c["pts"]} for c in out]


FREE_UP = 0         # 붙을 건물이 없는 이름표는 땅에 붙인다(사용자 결정 2026-11-26 "땅위 10미터 말고 땅에 붙여서")
RADIUS = {1: 700, 2: 400}   # 같은 이름 건물을 찾는 범위(m): 만들 때 같은 이름을 한 곳으로 묶던 범위와 같다


def attach(LBL, buildings):
    """이름표를 건물에 붙인다. 왜: 이름표 위치가 장소검색 지점 평균이라 건물과 따로 떠 있었다(docs/visual-upgrade.md H).
    순서: ① 범위 안에서 이름이 같은 건물(여러 동이면 가장 높은 동) ② 장소검색 지점이 외곽선 안에 든 건물 ③ 없으면 안 붙임(땅에 붙임(FREE_UP)).
    붙으면 위치 = 건물 대표점(b['c']), h = 지반고, up = 건물 높이 + 3m(선택 핀과 같은 규칙), b = 건물 id. 건물 목록이 다 정리된 뒤에 부른다."""
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    polys = [Polygon(b["polys"][0][0]).buffer(0) for b in buildings]
    tree = STRtree(polys)
    by_name = {}
    for i, b in enumerate(buildings):
        k = norm(b["name"] or "")
        if k: by_name.setdefault(k, []).append(i)
    res = {"이름": 0, "지점": 0, "없음": 0}
    for l in LBL:
        pts = l.pop("_pts"); k = norm(l["name"]); R = RADIUS[l["tier"]]
        near = lambda i: math.hypot(buildings[i]["c"][0] - l["x"], buildings[i]["c"][1] - l["n"]) < R
        cand = [i for kk, v in by_name.items() if len(k) >= 3 and (kk == k or (len(kk) >= 4 and (kk in k or k in kk))) for i in v if near(i)]
        how = "이름"
        if not cand:
            how = "지점"
            cand = sorted({j for p in pts for j in tree.query(Point(p)) if polys[j].contains(Point(p))})
        if not cand: res["없음"] += 1; continue
        b = buildings[max(cand, key=lambda i: buildings[i]["h"])]
        l.update(x=b["c"][0], n=b["c"][1], h=round(b["base"], 1), up=round(b["h"] + 3, 1), b=b["id"]); res[how] += 1
    return res

