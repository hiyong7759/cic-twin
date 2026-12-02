"""나무가 설 자리와 수관 크기 → data/raw/trees.npy (paint_ground.py 의 Painter 가 읽는다).
왜: 나무는 공개 자료에 나무가 있다고 표시된 곳에만 둔다(CLAUDE.md, 사용자 결정 2026-12-02 "권장대로 해"). 예전 detect_trees.py 는 V-World 정사영상에서
수관을 찾았는데 그 사진은 저장·가공 허락이 확인되지 않아 쓰지 않는다(docs/vworld-free.md).
자료: ① ESA WorldCover 10m '나무'(값 10) 칸(fetch_worldcover.py, CC BY 4.0) — 칸마다 한 그루, 칸 안에서 위치·크기를 칸 번호로 정한 값만큼 흔든다
      (같은 입력이면 늘 같은 결과. 칸의 75%에만 둔다(약 9.5m 간격))
      ② OSM 나무 점·가로수 줄(fetch_osm.py → osm_trees.json, ODbL) — 줄은 8m 간격.
범위: 원점 상자(혁신도시, LON_MIN~LAT_MAX). 예전 정사영상 범위와 같다(시내 전체로 넓히면 약 9만 7천 그루로 4배가 넘어 화면이 무거워진다).
한계: 10m 칸이라 길가 한 줄 가로수는 대부분 '건물·도로' 칸으로 분류돼 빠진다. 가로수는 필요 없다고 사용자가 정했다(2026-12-03) — 따로 붙이지 않는다.
출력 float32 [N, 4] = 정사영상 px x, px y, 수관 반지름(m), 세기(WorldCover 0, OSM 1). 건물·차도 위 나무는 paint_ground 가 뺀다.
"""
import json, math
import numpy as np
import geo
from common import *

a = np.load(ROOT / "data/raw/worldcover.npy"); m = json.load(open(ROOT / "data/raw/worldcover.json"))
I, J = np.nonzero(a == 10)
h = lambda i, j, k: ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) % 1000 / 1000   # 칸 번호로 정한 0~1 값(난수 아님: 매번 같다)
jx, jy, jr = h(I, J, 1), h(I, J, 2), h(I, J, 3)
lon = m["lon0"] + (J + 0.15 + 0.7 * jx) * m["dlon"]; lat = m["lat0"] + (I + 0.15 + 0.7 * jy) * m["dlat"]
# 칸(약 7×9m = 68㎡)마다 한 그루면 예전 숲 메움 간격(11m, 121㎡에 한 그루)보다 빽빽해 화면이 22% 느려졌다(2026-12-02 perf_probe 전체조망 404→495ms).
# 칸의 75%에만 둔다(56%=예전 간격은 숲이 듬성해 보였다. 75% 에서 전체조망이 예전과 비슷한지 perf_probe 로 확인) — 어느 칸인지는 칸 번호로 정한 값으로 고른다(매번 같다)
keep = (lon >= LON_MIN) & (lon <= LON_MAX) & (lat >= LAT_MIN) & (lat <= LAT_MAX) & (h(I, J, 4) < 0.75)
geo.set_size()
rows = []
for lo, la, r in zip(lon[keep], lat[keep], 3.8 + 1.6 * jr[keep]):        # 수관 반지름 3.8~5.4m: 약 9.5m 간격으로 숲을 빈틈없이 덮는 크기(예전 사진에서 찾은 수관 지름 중앙값 약 11.6m)
    px, py = geo.to_px(lo, la); rows.append([px, py, r, 0])
ot = json.load(open(ROOT / "data/raw/osm_trees.json"))
pts = [tuple(p) for p in ot["trees"]]
for line in ot["rows"]:
    for (x0, y0), (x1, y1) in zip(line, line[1:]):
        L = math.hypot((x1 - x0) * 88900, (y1 - y0) * 111000); n = max(1, int(L // 8))
        pts += [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n)]
for lo, la in pts:
    if LON_MIN <= lo <= LON_MAX and LAT_MIN <= la <= LAT_MAX:
        px, py = geo.to_px(lo, la); rows.append([px, py, 3.5, 1])
np.save(ROOT / "data/raw/trees.npy", np.array(rows, dtype=np.float32).reshape(-1, 4))
print("나무", len(rows), "WorldCover", int(keep.sum()), "OSM", len(rows) - int(keep.sum()))
