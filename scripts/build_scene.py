"""raw 데이터를 웹뷰어용 로컬 좌표(미터) 데이터로 변환해 web/data/tiles/ 에 조각별로 저장. 키는 포함되지 않음.
정사영상 픽셀 격자·DEM·건물을 모두 웹 메르카토르 기준으로 맞춘다 (geo.py).

왜 이 파일은 짧은가: 단계(지형 → 건물 → 업장 → 대장·인허가·실거래 → 시설 → 버스 → 공사 필지 → 보안등 → 이름표·핀 정합)마다 scripts/scene/ 의 모듈 하나가 맡고,
여기서는 "어떤 순서로 부르나"와 마지막 저장만 한다. 단계 사이로 넘기는 값은 ctx 에 이름을 붙여 둔다(각 모듈 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
순서는 값이 아니라 의존이다: 업장 매칭(match) 뒤에 대장·인허가·실거래가 오고, 층 보완(fill_floors)은 그 뒤다. 바꾸면 결과가 달라진다."""
import collections
from types import SimpleNamespace
import numpy as np
import tiles
from common import *
from scene import setup, terrain, buildings, water, biz_match, registry, permit, trade, hours, roadnet, routes, bridges, painter, facilities, bus, sites, lamps, pinfit

ctx = SimpleNamespace()
setup.run(ctx)
terrain.run(ctx)
buildings.run(ctx)
water.run(ctx)
buildings.rooftop(ctx)
biz_match.match(ctx)
registry.run(ctx)
permit.run(ctx)
trade.run(ctx)
biz_match.fill_floors(ctx)
hours.run(ctx)
roadnet.run(ctx)
routes.run(ctx)
bridges.run(ctx)
painter.run(ctx)
facilities.run(ctx)
bus.run(ctx)
facilities.summarize(ctx)
sites.run(ctx)
lamps.run(ctx)
buildings.drop_ghosts(ctx)
buildings.drop_on_road(ctx)
pinfit.run(ctx)

# live.json·bus.json 은 조각과 건물 id·핀 번호가 맞물리므로 조각을 다 쓴 뒤에 함께 쓴다
out = ctx.out
for b in out: b["name"] = hide_person(b["name"])      # 집주인 실명은 공개하지 않는다. 이름으로 짝짓는 단계(인허가·실거래·이름표)가 다 끝난 뒤에 뺀다
n_trees = tiles.write(ctx.grid, ctx.G, ctx.painter, out, ctx.roads, ctx.walks, ctx.water, ctx.tree_xyz, ctx.LBL, ctx.SRC, [LON_MIN, LAT_MAX], ctx.sites, ctx.SITES, ctx.pins, ctx.lamps, ctx.bridges)
for name, obj in ctx.LATE.items(): save_json(ROOT / "web/data" / name, obj)
print("나무", n_trees, "용도", collections.Counter(b["kind"] for b in out))
print("높이 출처", collections.Counter(b["hsrc"] for b in out))
print("도로 경로", len(ctx.roads), "보도 경로", len(ctx.walks))
print("건물 %d, 외곽선 내 지형 기복 중앙값 %.1f m" % (len(out), np.median([b["base"] - b["low"] for b in out])))
