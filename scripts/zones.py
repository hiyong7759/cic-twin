"""범위(구역 목록)와 조각(타일) 격자의 정의 한 곳.

존재 이유: 지도 범위를 '구역 목록'으로 정의해 두면, 생활권·연결부(나들목)를 더하거나 뺄 때
이 목록만 바꿔 다시 생성하면 된다. 바닥·건물·도로·나무는 이 구역들이 닿는 조각(타일)으로 나뉘어
web/data/tiles/ 에 저장되고, 뷰어는 카메라 가까운 조각만 불러온다 (docs/range-expansion.md).

조각 격자는 지형 고도 격자(간격 약 7.6m)의 CELLS 칸 단위로 자른다 → 이웃 조각이 같은 정점을 공유해 틈이 없다.
격자는 ① 때의 원점 상자(geo.py 의 원점·정사영상 픽셀 격자)에 맞춰져 있고 범위 밖으로 번호가 음수까지 이어진다. 원점은 바꾸지 않는다."""
import json, math
from shapely.geometry import shape, Point, box
from shapely.ops import unary_union, transform
from shapely.prepared import prep
import geo
from common import *

CELLS = 128            # 조각 한 변 = 격자 128칸 (≈ 978m)
LODS = 4               # 바닥 그림 해상도 단계: 0 = 원본(0.48m/px), 1 = 1/2, 2 = 1/4, 3 = 1/8
GROUND_PAD = 1         # 바닥 그림을 조각 경계 밖으로 1px 더 자르는 여유 (이웃 조각과 이음새 방지)
EDGE = 200             # 구역 가장자리에서 바깥으로 이만큼(m)까지 조각 안에 둔다 — 범위 끝에서 지형이 뚝 끊기지 않게
NX0, NY0 = 420, 438    # ① 격자 칸 수. 격자 간격(sx, sy)의 기준이라 바꾸지 않는다

# kind: core(혁신도시, ① 범위) · life(생활권: 맹동면+덕산읍 경계, zones.geojson) · link(연결부: 나들목 반경 IC_R)
# 구역을 더하거나 빼려면 여기만 고친다 (+ 수집 상자는 common.py 의 BOXES)
# 2026-11-17 사용자 결정: 연결부(나들목)는 뺐다 — 통행량 자료도 없고 정보가 얹히지 않는다. 생활권은 읍면 전체 대신 시내(scripts/make_city_zone.py)만.
# 연결부를 다시 넣으려면 아래 줄 끝에 `+ [{"name": n, "kind": "link", "ll": ll} for n, ll in ICS.items()]` 를 붙인다 (뷰어의 연결부 켜고 끄기 코드는 web/main.js 에서 지웠으니 git 기록에서 되살린다).
ZONES = [{"name": "혁신도시", "kind": "core"}, {"name": "생활권", "kind": "life"}]
CITY = ROOT / "data/raw/zones_city.geojson"          # 있으면 생활권 = 시내 (읍면 전체 대신)


def local_geoms(kinds=None):
    """구역별 로컬 좌표(m, x 동·n 북) 폴리곤 목록 [(구역, geom)]. geo.set_size 뒤에 부른다."""
    to_local = lambda g: transform(lambda lo, la, z=None: geo.to_xy(lo, la), g)
    out = []
    for z in ZONES:
        if kinds and z["kind"] not in kinds: continue
        if z["kind"] == "core": g = to_local(box(LON_MIN, LAT_MIN, LON_MAX, LAT_MAX))
        elif z["kind"] == "life":
            g = unary_union([to_local(shape(f["geometry"]).buffer(0)) for f in json.load(open(CITY if CITY.exists() else ROOT / "data/raw/zones.geojson"))["features"]])
        else:
            x, n = geo.to_xy(*z["ll"]); g = Point(x, n).buffer(IC_R)
        out.append((z, g))
    return out


class Zone:
    """구역 합집합 — 이 안에 있는지, 어느 구역인지."""
    def __init__(self):
        self.parts = [(z, g) for z, g in local_geoms()]
        self.union = unary_union([g for _, g in self.parts])
        self.pu = prep(self.union)
        self.pu_edge = prep(self.union.buffer(EDGE))

    def inside(self, x, n): return self.pu.contains(Point(x, n))
    def link_only(self, x, n):
        """연결부(나들목 원) 안이지만 혁신도시·생활권 밖이면 True — 화면에서 연결부를 끄면 사라지는 것"""
        if not hasattr(self, "_main"):
            self._main = prep(unary_union([g for z, g in self.parts if z["kind"] != "link"]))
        return not self._main.contains(Point(x, n))
    def near(self, g): return self.pu_edge.intersects(g)


class Grid:
    """고도 격자와 조각 격자의 관계. x = -W/2 + j·sx (동), z = -D/2 + i·sy (남) — z = -북(n). j, i 는 음수도 가능."""
    def __init__(self, W, D, IW, IH, zone):
        self.W, self.D, self.IW, self.IH = W, D, IW, IH
        self.sx, self.sy = W / (NX0 - 1), D / (NY0 - 1)
        # 격자 영역: 수집 상자 전체를 덮는 칸 범위 (고도는 이 영역을 한 번에 만든다)
        xa, na = geo.to_xy(EXT_BOX[0], EXT_BOX[3]); xb, nb = geo.to_xy(EXT_BOX[2], EXT_BOX[1])
        self.J0, self.J1 = math.floor((xa + W / 2) / self.sx), math.ceil((xb + W / 2) / self.sx)
        self.I0, self.I1 = math.floor((D / 2 - na) / self.sy), math.ceil((D / 2 - nb) / self.sy)
        self.NX, self.NY = self.J1 - self.J0 + 1, self.I1 - self.I0 + 1
        self.zone = zone
        self.tiles = [(tx, ty) for ty in range(self.I0 // CELLS, self.I1 // CELLS + 1) for tx in range(self.J0 // CELLS, self.J1 // CELLS + 1)
                      if self.span(tx, ty)[1] > self.span(tx, ty)[0] and self.span(tx, ty)[3] > self.span(tx, ty)[2] and zone.near(box(*self._rect(tx, ty)))]
        self.keys = set(self.tiles)

    def _rect(self, tx, ty):
        j0, j1, i0, i1 = self.span(tx, ty)
        return (-self.W / 2 + j0 * self.sx, self.D / 2 - i1 * self.sy, -self.W / 2 + j1 * self.sx, self.D / 2 - i0 * self.sy)   # xmin, nmin, xmax, nmax

    def tile_of(self, x, n):
        """로컬 m → 조각 번호. 조각이 없는 곳(구역 밖)이면 None"""
        j = math.floor((x + self.W / 2) / self.sx) // CELLS
        i = math.floor((self.D / 2 - n) / self.sy) // CELLS
        return (j, i) if (j, i) in self.keys else None

    def span(self, tx, ty):
        """조각이 덮는 격자 칸 범위 (j0, j1, i0, i1) — 격자 영역 안으로 자름"""
        return max(tx * CELLS, self.J0), min((tx + 1) * CELLS, self.J1), max(ty * CELLS, self.I0), min((ty + 1) * CELLS, self.I1)

    def rect(self, tx, ty):
        """조각의 로컬 m 사각형 (xmin, xmax, nmin, nmax)"""
        xa, na, xb, nb = self._rect(tx, ty)
        return (xa, xb, na, nb)

    def window(self, tx, ty):
        """바닥 그림에서 이 조각이 쓰는 픽셀 창 (X0, Y0, X1, Y1). 경계 밖으로 GROUND_PAD px 여유. 픽셀 격자는 ① 정사영상 기준(원점)에서 음수까지 이어짐."""
        j0, j1, i0, i1 = self.span(tx, ty)
        px = lambda j: j / (NX0 - 1) * self.IW
        py = lambda i: i / (NY0 - 1) * self.IH
        return (math.floor(px(j0)) - GROUND_PAD, math.floor(py(i0)) - GROUND_PAD, math.ceil(px(j1)) + GROUND_PAD, math.ceil(py(i1)) + GROUND_PAD)

    def all_tiles(self): return list(self.tiles)
