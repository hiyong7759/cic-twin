"""원경 지형: 중심 ±15km 를 Terrarium z12 로 받아 로컬 격자(150m 간격)로 샘플 → web/data/outer.json
안쪽(본 지형=조각이 덮는 영역)은 3m 낮춰 본 지형이 덮도록 함. 색은 경사·고도로 숲/논밭 구분(정점 색)."""
import io, json, math, numpy as np, requests
from PIL import Image
import geo
from common import *

IW, IH = Image.open(ROOT / "data/raw/ortho.jpg").size; geo.set_size(IW, IH)
W, D = IW * geo.RES, IH * geo.RES
R, STEP, Z = 15000, 150, 12
n = int(2 * R / STEP) + 1
xs = np.linspace(-R, R, n)
# 로컬 m → z18 월드 px → z12 월드 px
px18 = xs / geo.RES + geo.CX; py18 = -xs / geo.RES + geo.CY        # 행: 북(+n) → 남
s = 2 ** (18 - Z)
gx0, gx1 = px18.min() / s / 256, px18.max() / s / 256
gy0, gy1 = py18.min() / s / 256, py18.max() / s / 256
tx0, tx1, ty0, ty1 = int(gx0), int(gx1), int(gy0), int(gy1)
canvas = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
for ty in range(ty0, ty1 + 1):
    for tx in range(tx0, tx1 + 1):
        r = requests.get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png", timeout=60); r.raise_for_status()
        a = np.asarray(Image.open(io.BytesIO(r.content)).convert("RGB"), np.float32)
        canvas[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
def samp(px, py):
    u = px / s - tx0 * 256 - 0.5; v = py / s - ty0 * 256 - 0.5
    u = np.clip(u, 0, canvas.shape[1] - 1.001); v = np.clip(v, 0, canvas.shape[0] - 1.001)
    i, j = v.astype(int), u.astype(int); fv, fu = v - i, u - j
    return (canvas[i, j] * (1 - fu) + canvas[i, j + 1] * fu) * (1 - fv) + (canvas[i + 1, j] * (1 - fu) + canvas[i + 1, j + 1] * fu) * fv
PX, PY = np.meshgrid(px18, py18)
H = samp(PX, PY)
Xg, Ng = np.meshgrid(xs, xs)                           # 열 j → x = xs[j], 행 i → n = xs[i] (py18 = -n/RES + CY)
# 본 지형(조각)이 덮는 곳 — 구역이 닿는 조각들의 합집합(+격자 한 칸). 조각이 덮는 곳은 원경을 낮춰 본 지형이 덮게 한다
import shapely
from shapely.geometry import box
from shapely.ops import unary_union
from zones import Zone, Grid
grid = Grid(W, D, IW, IH, Zone())
cover = unary_union([box(grid.rect(*k)[0], grid.rect(*k)[2], grid.rect(*k)[1], grid.rect(*k)[3]) for k in grid.all_tiles()]).buffer(STEP)
inside = shapely.contains_xy(cover, Xg, Ng)
# 낮추는 양: 조각 가장자리에서 0, 안쪽으로 300m 들어가면 3m — 가장자리에서 본 지형과 원경 사이에 계단(단차)이 안 생기게
edge = shapely.distance(cover.boundary, shapely.points(Xg, Ng))
drop = 3 * np.clip(edge / 300, 0, 1)
H[inside] -= drop[inside]
# 본 지형이 충분히 안쪽(가장자리에서 450m 넘게)까지 덮는 곳은 원경 삼각형을 아예 그리지 않는다(hole). 고정 3m 낮추기만으로는 두 고도 자료
# (Terrarium z12 원경 / z14 본 지형)가 3m 넘게 어긋나는 곳에서 원경이 본 지형을 뚫고 올라와 도로를 올리브색 덩어리로 덮었다.
hole = (inside & (edge >= 450)).astype(int)
gy, gx = np.gradient(H, STEP)
slope = np.degrees(np.arctan(np.hypot(gx, gy)))
save_json(ROOT / "web/data/outer.json", {"R": R, "n": n, "h": [round(float(v), 1) for v in H.ravel()], "slope": [int(v) for v in slope.ravel()], "hole": [int(v) for v in hole.ravel()]})
print("원경 격자", n, "x", n, "고도", round(float(H.min())), "~", round(float(H.max())), "m, 타일", (tx1 - tx0 + 1) * (ty1 - ty0 + 1))
