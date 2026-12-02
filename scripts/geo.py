"""웹 메르카토르 기반 로컬 좌표계. 정사영상·DEM·건물을 같은 투영으로 맞춰 오차를 없앤다."""
import math
from common import *

Z = 18                     # 정사영상 줌
ZD = 14                    # DEM 줌
def merc_px(lon, lat, z=Z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n

# 정사영상 크롭의 절대 픽셀 원점 (fetch_terrain_imagery.py 의 crop 과 동일 규칙)
OX, OY = (round(v) for v in merc_px(LON_MIN, LAT_MAX))
LAT0 = (LAT_MIN + LAT_MAX) / 2
RES = 40075016.686 * math.cos(math.radians(LAT0)) / (256 * 2 ** Z)   # m / px @ LAT0

# 원점 상자의 픽셀 크기. 예전에는 ① 정사영상(ortho.jpg) 파일 크기를 읽었는데, 그 사진(V-World)을 쓰지 않게 되어 같은 값을 좌표로 계산한다
# (원점 상자 양 끝의 z18 픽셀 위치를 반올림한 차 = 6711×6995, 예전 파일 크기와 같음 — 2026-12-02 확인)
IW = round(merc_px(LON_MAX, LAT_MIN)[0]) - OX
IH = round(merc_px(LON_MAX, LAT_MIN)[1]) - OY

def set_size(w=IW, h=IH):
    global CX, CY
    CX, CY = OX + w / 2, OY + h / 2

def to_xy(lon, lat):
    """경위도 → 로컬 미터 (x 동, n 북). 중심은 정사영상 중심."""
    px, py = merc_px(lon, lat)
    return (px - CX) * RES, -(py - CY) * RES

def to_px(lon, lat):
    """경위도 → 정사영상 이미지 픽셀."""
    px, py = merc_px(lon, lat)
    return px - OX, py - OY


def xy_to_px_affine():
    """로컬 미터(x 동, n 북) → 정사영상 이미지 픽셀로 바꾸는 shapely.affinity.affine_transform 계수. geo.set_size 뒤에 부른다."""
    return [1 / RES, 0, 0, -1 / RES, CX - OX, CY - OY]
