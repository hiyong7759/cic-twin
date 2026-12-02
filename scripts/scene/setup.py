"""구역·조각 격자·고도 원본(DEM)을 읽는 첫 단계. 왜: 뒤 단계가 모두 같은 원점·격자 기준(정사영상 픽셀 격자, 웹 메르카토르)을 써야 건물·도로·지형이 어긋나지 않는다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import numpy as np
from PIL import Image
from zones import Grid, Zone
from common import *


def run(ctx):
    """구역·조각 격자와 DEM 읽기"""
    IW, IH = Image.open(ROOT / "data/raw/ortho.jpg").size     # 원점·픽셀 격자 기준 (① 정사영상 크기. 사진은 웹에 쓰지 않음)
    geo.set_size(IW, IH)
    W, D = IW * geo.RES, IH * geo.RES                     # ① 원점 상자의 크기(m) — 격자 간격의 기준
    ZN = Zone()                                          # 구역(혁신도시·생활권·연결부) 합집합
    grid = Grid(W, D, IW, IH, ZN)
    J0, I0, NX, NY = grid.J0, grid.I0, grid.NX, grid.NY   # 고도 격자 영역(범위 번호는 원점 상자 기준, 음수 가능)
    print("조각 후보", len(grid.tiles), "고도 격자", NX, "x", NY)

    dem = np.load(ROOT / "data/raw/dem.npy")               # z14 고도 격자 (수집 상자 EXT_BOX 기준)
    dh, dw = dem.shape
    OXD, OYD = (round(v) for v in geo.merc_px(EXT_BOX[0], EXT_BOX[3], geo.ZD))

    def dem_grid(px18, py18):
        """정사영상 픽셀좌표(배열) → 원본 DEM 고도 (이중선형)."""
        s = 2 ** (geo.Z - geo.ZD)
        u = np.clip(px18 / s - (OXD * s - geo.OX) / s - 0.5, 0, dw - 1.001); v = np.clip(py18 / s - (OYD * s - geo.OY) / s - 0.5, 0, dh - 1.001)
        i, j = v.astype(int), u.astype(int); fv, fu = v - i, u - j
        a = dem[i, j] * (1 - fu) + dem[i, j + 1] * fu
        b = dem[i + 1, j] * (1 - fu) + dem[i + 1, j + 1] * fu
        return (a * (1 - fv) + b * fv).astype(np.float64)
    ctx.D = D; ctx.I0 = I0; ctx.IH = IH; ctx.IW = IW; ctx.J0 = J0; ctx.NX = NX; ctx.NY = NY; ctx.W = W; ctx.ZN = ZN; ctx.dem_grid = dem_grid; ctx.grid = grid
