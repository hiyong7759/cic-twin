"""지형(Terrarium 고도 타일, AWS 공개 자료)을 받아 data/raw/dem.npy 로 저장(고도(m) 격자, 영역 경위도에 맞춰 잘라낸 것).
예전에는 --ortho 로 V-World 정사영상도 받았으나, V-World 오픈API 데이터는 약관상 저장할 수 없어 뺐다(docs/vworld-free.md).
원점·픽셀 격자 기준은 geo.IW·IH(좌표 계산), 나무 위치는 make_trees.py(ESA WorldCover)가 맡는다."""
import io, math, json, numpy as np, requests
from PIL import Image
from common import *


def merc(lon, lat, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y

def stitch(z, getter, tile=256, box=(LON_MIN, LAT_MIN, LON_MAX, LAT_MAX)):
    x0f, y0f = merc(box[0], box[3], z)
    x1f, y1f = merc(box[2], box[1], z)
    tx0, tx1, ty0, ty1 = int(x0f), int(x1f), int(y0f), int(y1f)
    W, H = (tx1 - tx0 + 1) * tile, (ty1 - ty0 + 1) * tile
    canvas = None
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            im = getter(z, tx, ty)
            if canvas is None:
                canvas = Image.new(im.mode, (W, H))
            canvas.paste(im, ((tx - tx0) * tile, (ty - ty0) * tile))
    box = (round((x0f - tx0) * tile), round((y0f - ty0) * tile),
           round((x1f - tx0) * tile), round((y1f - ty0) * tile))
    return canvas.crop(box)

def terrarium(z, x, y):
    r = requests.get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", timeout=60)
    r.raise_for_status()
    return Image.open(io.BytesIO(r.content)).convert("RGB")

# DEM: 범위 확장 후에는 구역 전체를 감싸는 상자(EXT_BOX)로 받는다. build_scene.py 가 같은 상자로 읽는다
im = stitch(14, terrarium, box=EXT_BOX)
a = np.asarray(im, dtype=np.float64)
dem = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
bad = dem < 0                                          # Terrarium 의 고립된 오류 픽셀(예: -3771m): 이웃 값 평균으로 메움
for _ in range(5):
    if not bad.any(): break
    p = np.pad(np.where(bad, np.nan, dem), 1, constant_values=np.nan)
    nb = np.stack([p[i:i + dem.shape[0], j:j + dem.shape[1]] for i in range(3) for j in range(3)])
    fill = np.nanmean(nb, axis=0)
    dem = np.where(bad & ~np.isnan(fill), fill, dem); bad = (dem < 0) | np.isnan(dem)
print("고도 오류 픽셀 보정 후 남은 것", int((dem < 0).sum()))
np.save(ROOT / "data/raw/dem.npy", dem.astype(np.float32))
print("DEM", dem.shape, "고도 min/max", dem.min().round(1), dem.max().round(1))
