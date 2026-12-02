"""이름표·충전소 핀을 건물에 맞춘다. 왜: 이름표는 장소검색 지점 평균에, 충전소 핀은 땅 위 8m 에 떠서 건물과 위치·높이가 따로 놀았다(docs/visual-upgrade.md H).
모든 건물에 대표점 c(외곽선 안쪽 가장 깊은 점)를 달고, 이름표·충전소 핀(건물에 붙은 것)이 그 점·지붕+3m 를 가리키게 한다. 선택한 건물의 노란 핀도 같은 c 를 쓴다(web/infopanel.js).
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다: 건물 목록이 다 정리된(유령·도로 위 건물 제거 뒤) 다음에 부른다."""
import labels
from shapely.geometry import Polygon
from shapely.ops import polylabel


def run(ctx):
    """이름표·충전소 핀 정합"""
    out = ctx.out
    for b in out:
        pg = Polygon(b["polys"][0][0]).buffer(0)
        pg = max(getattr(pg, "geoms", [pg]), key=lambda g: g.area)     # 꼬인 외곽선이 여러 조각으로 갈라지면 가장 큰 조각
        p = polylabel(pg, 0.3) if pg.area > 0 else pg.centroid
        b["c"] = [round(p.x, 1), round(p.y, 1)]
    res = labels.attach(ctx.LBL, out)
    by_id = {b["id"]: b for b in out}
    ev = {"붙음": 0, "건물 사라짐": 0, "안 붙음": 0}
    for z in ctx.LATE["live.json"]["ev"]:
        if not z["bid"]: ev["안 붙음"] += 1; continue
        b = by_id.get(z["bid"])
        if not b: ev["건물 사라짐"] += 1; continue
        z.update(x=b["c"][0], n=b["c"][1], h=round(b["base"], 1), up=round(b["h"] + 3, 1)); ev["붙음"] += 1
    print("이름표 붙임", res, "충전소 핀", ev)
