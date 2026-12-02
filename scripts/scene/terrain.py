"""지형 고도 격자를 만들고 개발지를 평탄화한다. 왜: 원본 DEM 에는 개발 전 지형이 남아 있어 단지·도로 위에 언덕이 생기므로, 개발 필지 영역은 크게 평활화한다. elev(x, n) 은 웹 지형 메쉬와 정확히 같은 고도를 준다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import json
import numpy as np
import re
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import shape
from zones import NX0, NY0
from common import *


def run(ctx):
    """지형 격자와 개발지 평탄화"""
    D, I0, IH, IW, J0, NX, NY, W, dem_grid = ctx.D, ctx.I0, ctx.IH, ctx.IW, ctx.J0, ctx.NX, ctx.NY, ctx.W, ctx.dem_grid
    # ---- 지형 격자 + 개발지 평탄화 ----
    # 원본 DEM 은 개발 전 지형이 남아 있어 단지·도로 위에 언덕이 생긴다 → 개발 필지 영역은 크게 평활화
    JJ, II = np.meshgrid(np.arange(J0, J0 + NX), np.arange(I0, I0 + NY))
    G = dem_grid(JJ / (NX0 - 1) * IW, II / (NY0 - 1) * IH)
    parcels = [(re.sub(r"[\d\-\s산]", "", f["properties"]["jibun"] or ""), shape(f["geometry"]))
               for f in json.load(open(ROOT / "data/raw/parcels.geojson"))["features"]]
    NATURAL = {"임", "전", "답", "과", "목", "묘"}
    mask = Image.new("L", (NX, NY), 0); md = ImageDraw.Draw(mask)
    gx = lambda px: px / IW * (NX0 - 1) - J0; gy = lambda py: py / IH * (NY0 - 1) - I0
    for jm, g in parcels:
        if jm in NATURAL: continue
        for part in (g.geoms if hasattr(g, "geoms") else [g]):
            md.polygon([(gx(px), gy(py)) for px, py in (geo.to_px(lo, la) for lo, la in part.exterior.coords)], fill=255)
    mask = np.asarray(mask.filter(ImageFilter.GaussianBlur(2)), dtype=np.float64) / 255

    def blur(a, sigma):
        r = int(3 * sigma); k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma ** 2)); k /= k.sum()
        p = np.pad(a, r, mode="edge")
        p = np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 1, p)
        return np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 0, p)
    G = mask * blur(G, 3.0) + (1 - mask) * G               # σ≈23m

    def elev(x, n):
        """로컬 m → 평탄화된 지형 고도 (격자 이중선형). 지형 메쉬와 정확히 같은 값."""
        u = (x + W / 2) / W * (NX0 - 1) - J0; v = (D / 2 - n) / D * (NY0 - 1) - I0
        u = min(max(u, 0), NX - 1.001); v = min(max(v, 0), NY - 1.001)
        i, j = int(v), int(u); fv, fu = v - i, u - j
        return float((G[i, j] * (1 - fu) + G[i, j + 1] * fu) * (1 - fv) + (G[i + 1, j] * (1 - fu) + G[i + 1, j + 1] * fu) * fv)
    ctx.G = G; ctx.elev = elev; ctx.parcels = parcels
