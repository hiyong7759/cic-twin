"""ESA WorldCover 10m 토지피복(2021, v200)에서 영역(EXT_BOX)만 잘라 data/raw/worldcover.npy·worldcover.json 에 저장.
왜: 나무를 공개 자료에 나무가 있다고 표시된 곳에만 두기 위해(CLAUDE.md). 예전에는 V-World 정사영상에서 수관을 찾았는데(detect_trees.py),
V-World 오픈API 데이터는 약관상 저장·가공할 수 없어(docs/vworld-free.md) 바꿨다.
라이선스: CC BY 4.0 — 출처 "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium".
받는 곳: ESA 공개 저장소(AWS S3, 키 없음)의 3°×3° 타일 N36E126 을 통째로 받지 않고 영역 창만 읽는다(rasterio /vsicurl).
분류 값: 10 나무, 20 관목, 30 풀, 40 농지, 50 건물, 60 맨땅, 80 물, 90 습지.
"""
import json
import numpy as np
import rasterio
from rasterio.windows import from_bounds
from common import *

URL = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36E126_Map.tif"
with rasterio.open(URL) as ds:
    w = from_bounds(*EXT_BOX, ds.transform)
    a = ds.read(1, window=w); t = ds.window_transform(w)
np.save(ROOT / "data/raw/worldcover.npy", a)
save_json(ROOT / "data/raw/worldcover.json", {"lon0": t.c, "lat0": t.f, "dlon": t.a, "dlat": t.e, "shape": list(a.shape),
                                              "source": "ESA WorldCover 10m 2021 v200 (CC BY 4.0)"})
print("WorldCover", a.shape, {int(k): int(v) for k, v in zip(*np.unique(a, return_counts=True))})
