"""지적도 지목·공원녹지·도로망(scene/roadnet.py)으로 바닥을 직접 칠한다 (바닥 그림에는 사진을 쓰지 않는다). 나무는 공개 자료에 나무가 있다고 표시된 자리(make_trees.py: ESA WorldCover·OSM)에 둔다.
도로는 지적도 도로 땅이 아니라 도로망(길 1줄 + 폭)에서 한 번만 만들고, 땅 → 녹지 → 보도 → 차도 → 노면 표시 순서로 칠해 밭이 도로를 덮지 못한다. 땜질 규칙(빈 땅 메우기·농지 14m·5m 띠)은 두지 않는다 — 어긋남이 보이면 도로망(roadnet.py)을 고친다.
조각(타일)마다 그 조각의 픽셀 창(zones.Grid.window)만 칠하고, 같은 창 안의 나무 위치도 함께 만든다 — 범위가 넓어져도 한 장으로 칠하지 않는다.
픽셀 격자는 ① 정사영상(원점) 격자이며 범위 밖은 음수까지 이어진다. 질감(얼룩)은 격자 번호로 정한 값이라 이웃 조각과 이어진다.
사용: build_scene.py → tiles.write 가 Painter.paint(tx, ty, win) 을 조각마다 부른다."""
import json, re, math, collections, numpy as np
import shapely
from PIL import Image, ImageDraw
from shapely.geometry import shape, Point, LineString, box
from shapely.strtree import STRtree
from shapely.ops import unary_union, transform
from shapely.affinity import translate, scale, affine_transform
import geo
from common import *

load = lambda n: json.load(open(ROOT / f"data/raw/{n}.geojson"))["features"]
M = None   # m → px (geo.set_size 뒤에 Painter 가 정함)

# ---- 지목 → 색 ----
COL = {
    "대": (206, 201, 190), "도": (182, 176, 166), "전": (172, 160, 112), "답": (150, 168, 104), "과": (140, 160, 96),
    "목": (160, 176, 110), "임": (78, 104, 58), "공": (128, 172, 96), "체": (138, 176, 100), "구": (120, 150, 120),
    "천": (96, 140, 176), "유": (96, 140, 176), "양": (96, 140, 176), "수": (96, 140, 176),
    "장": (190, 188, 180), "창": (190, 188, 180), "학": (204, 192, 168), "주": (140, 140, 138), "차": (140, 140, 138),
    "잡": (184, 178, 150), "종": (196, 190, 176), "제": (196, 190, 176), "묘": (150, 168, 110), "사": (196, 190, 176),
}
ASPHALT = (88, 90, 94)          # 차도색. 밤에 도로가 빛나는 효과(web/terrain.js roadGlow)가 이 색에 가까운 픽셀만 골라 빛낸다 → 바꾸지 않는다. 보도색은 이것과 확실히 다르게
SIDEWALK = (180, 176, 170)      # 보도·표시 없는 좁은 길
WHITE, YELLOW = (226, 226, 220), (222, 186, 60)
SHRUB_R = 3.3                   # 숲 밖에서 수관 반지름(m)이 이보다 작으면 큰 나무가 아니라 관목·어린 나무(종류 2). 근거 없음: 찾은 나무의 하위 10~25% 사이 값 (2026-11-25)


def jimok(j):
    k = re.sub(r"[\d\-\s]", "", j or "")
    return k[1:] if k.startswith("산") else k

def _hash(ix, iy):
    h = (ix * 73856093) ^ (iy * 19349663)
    h = (h ^ (h >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


class Painter:
    def __init__(self, IW, IH, zone=None, net=None):
        global M
        geo.set_size(IW, IH); M = 1 / geo.RES
        self.zone = zone
        to_px = lambda g: transform(lambda x, y, z=None: geo.to_px(x, y), g)
        self.to_px = to_px
        self.parcels = [(jimok(f["properties"]["jibun"]), to_px(shape(f["geometry"])).buffer(0)) for f in load("parcels")]
        self.ptree = STRtree([g for _, g in self.parcels])
        self.parks = [(f["properties"]["dgm_nm"] or "", to_px(shape(f["geometry"])).buffer(0)) for f in load("parks")]
        self.pktree = STRtree([g for _, g in self.parks])
        # 도로망(길 1줄 + 폭)을 픽셀 좌표로 옮기고, 길마다 차도·보도 면을 미리 만든다 (조각마다 창 안의 것만 모아 합침)
        aff = geo.xy_to_px_affine()
        self.net = net
        self.rd = []                                            # (길, 픽셀 선, 차도 면, 차도+보도 면)
        for r in net.roads:
            ln = affine_transform(r["line"], aff)
            self.rd.append((r, ln, ln.buffer(r["cw"] / 2 * M), ln.buffer((r["cw"] / 2 + r["walk"]) * M)))
        self.rdtree = STRtree([sd for _, _, _, sd in self.rd])
        self.nodes = {k: (n, affine_transform(Point(n["x"], n["n"]), aff)) for k, n in net.nodes.items()}
        bf = load("buildings_merged")
        self.blds = [to_px(shape(f["geometry"])).buffer(2 * M) for f in bf]
        self.buse = [f["properties"].get("use") for f in bf]            # 건물 용도 (큰 대지가 아파트 단지인지 가르는 데 씀)
        self.btree = STRtree(self.blds)
        self.trees = np.load(ROOT / "data/raw/trees.npy")       # make_trees.py 가 정한 나무 [px x, px y, 수관 반지름 m, 세기]

    def _is_complex(self, g):
        """넓은 대지를 조경 잔디(단지)로 칠할지: 공동주택이 있거나, 공장·상가·업무 건물만 있는 땅(주유소·공장·창고 부지)이 아니면 단지로 본다."""
        uses = {self.buse[i] for i in self.btree.query(g) if self.blds[i].intersects(g)}
        return "apt" in uses or not uses & {"factory", "shop", "office"}

    def _built(self, g):
        """농지 필지에 농가(주택)가 아닌 건물(공장·상가·업무·학교·공동주택)이 걸쳐 있는가"""
        return any(self.buse[i] in ("factory", "shop", "office", "school", "apt") and self.blds[i].intersects(g) for i in self.btree.query(g))

    def _built_px(self, g, X0, Y0):
        """창 원점으로 옮겨진 필지를 원래 좌표로 되돌려 _built 로 판정한다 (옮겨진 채로 물으면 건물과 위치가 안 맞아 늘 '없음'이 나왔다)"""
        return self._built(translate(g, X0, Y0))

    def _q(self, tree, geoms, win, margin):
        X0, Y0, X1, Y1 = win
        return [geoms[i] for i in tree.query(box(X0 - margin, Y0 - margin, X1 + margin, Y1 + margin))]

    def paint(self, tx, ty, win, own):
        """조각 (tx, ty) 의 바닥 그림(창 크기)과 나무 위치 [[px, py, 종류 + 수관 반지름(m)/10]...] (own = 이 조각이 맡는 px 사각형, 반열림)."""
        X0, Y0, X1, Y1 = win; W_, H_ = X1 - X0, Y1 - Y0
        img = Image.new("RGB", (W_, H_), (160, 170, 120)); d = ImageDraw.Draw(img)
        sh = lambda g: translate(g, -X0, -Y0)
        def fill(geom, col, outline=None):
            for g in (geom.geoms if hasattr(geom, "geoms") else [geom]):
                if g.is_empty or g.geom_type != "Polygon": continue
                d.polygon(list(g.exterior.coords), fill=col, outline=outline)
                for h in g.interiors: d.polygon(list(h.coords), fill=(150, 150, 150))
        MARG = 80
        qp = [i for i in self.ptree.query(box(X0 - MARG, Y0 - MARG, X1 + MARG, Y1 + MARG))]
        parcels = [(self.parcels[i][0], sh(self.parcels[i][1])) for i in qp]
        # 0) 도로망 → 이 창의 차도·보도 면 (지목 칠하기 전에 만든다: 지적도 '도' 땅을 어떻게 칠할지 가르는 데 쓴다)
        qr = [self.rd[i] for i in self.rdtree.query(box(X0 - MARG, Y0 - MARG, X1 + MARG, Y1 + MARG))]
        R_ = 5 * M                                              # 교차로·이음매 연석 모서리 반경 5m
        def rounded(g):
            return g.buffer(R_, join_style=1).buffer(-R_, join_style=1).union(g) if not g.is_empty else g
        qb = [x for x in qr if x[0]["bike"]]; qr = [x for x in qr if not x[0]["bike"]]      # 자전거길은 보도색 띠로만 (차도·표시·교차로 아님)
        bike_u = unary_union([sh(c) for _, _, c, _ in qb]) if qb else Point(0, 0).buffer(0)
        carr = rounded(unary_union([sh(c) for _, _, c, _ in qr])) if qr else Point(0, 0).buffer(0)
        side = rounded(unary_union([sh(sd) for r, _, _, sd in qr if r["walk"]])) if qr else Point(0, 0).buffer(0)
        road_u = unary_union([carr, side, bike_u]) if (qr or qb) else Point(0, 0).buffer(0)
        road_far = road_u.buffer(3 * M)
        # 1) 지목별 바탕 (도로 필지는 도로 모양을 정하지 않는다). 넓은 대지(≥5000㎡, 주로 아파트 단지)는 조경 잔디 + 둘레 포장
        BIG = 5000 * M * M
        complexes = []
        for k, g in parcels:
            if k == "도":
                # 지적도에만 있고 도로망에는 없는 길: 폭 8m 미만의 긴 띠면 '표시 없는 좁은 길'(보도색), 덩어리면 주변 땅색 (사용자 결정 ①, 2026-11-25)
                rest = g.difference(road_far) if not road_far.is_empty else g
                narrow = 2 * g.area / max(g.length, 1) / M < 8
                fill(g, SIDEWALK if (narrow and rest.area >= 0.6 * g.area) else COL["대"])
            elif k == "대" and g.area >= BIG and self._is_complex(translate(g, X0, Y0)):   # 건물 목록은 원래 좌표라 창 원점으로 옮긴 필지를 되돌려 묻는다
                fill(g, (196, 192, 182)); inner = g.buffer(-4 * M)
                fill(inner, (136, 170, 104)); complexes.append(inner)
            elif k in ("전", "답", "과", "목") and self._built_px(g, X0, Y0):
                fill(g, COL["대"])                                    # 지적도는 아직 농지지만 공장·상가·업무 건물이 선 땅 = 개발된 땅 (포장)
            else:
                fill(g, COL.get(k, (184, 178, 150)))
        # 2) 공원·녹지 계획선
        greens = []
        for nm, g0 in (self.parks[i] for i in self.pktree.query(box(X0 - MARG, Y0 - MARG, X1 + MARG, Y1 + MARG))):
            g = sh(g0)
            if "광장" in nm or "공공공지" in nm: fill(g, (196, 190, 178))
            else: fill(g, (120, 168, 92)); greens.append(g)
        # 3) 도로: 보도 → 차도 → 노면 표시 순으로 2배 크기 층에 그려 줄여 얹는다 (가장자리가 매끈하고, 땅 색이 도로를 덮지 못한다)
        if qr or qb:
            SS = 2; m2 = M * SS
            hi = lambda g: scale(g, SS, SS, origin=(0, 0))
            rimg = Image.new("RGB", (W_ * SS, H_ * SS), (0, 0, 0)); rm = Image.new("L", (W_ * SS, H_ * SS), 0)
            rd_, rmd = ImageDraw.Draw(rimg), ImageDraw.Draw(rm)
            def rfill(g, col):
                # 면마다 따로 틀(마스크)에 그려 얹는다. 왜: 고리처럼 이어진 면은 안쪽 구멍을 지우며 그리는데, 같은 그림에 바로 그리면
                # 그 구멍 자리에 먼저 칠한 다른 면(구멍 안의 보도, 차도 고리 안의 보도)까지 지워진다
                # (차도중심선으로 바꾼 뒤 길이 촘촘해 고리가 많아지자 보도가 통째로 사라져 보행자가 풀밭을 걸었다, 2026-12-02)
                mk = Image.new("L", rimg.size, 0); md = ImageDraw.Draw(mk)
                for p_ in sorted(g.geoms if hasattr(g, "geoms") else [g], key=lambda p: -p.area):   # 큰 면 먼저: 작은 면이 큰 면의 구멍 안에 있을 수 있다
                    if p_.is_empty or p_.geom_type != "Polygon": continue
                    md.polygon(list(p_.exterior.coords), fill=255)
                    for h in p_.interiors: md.polygon(list(h.coords), fill=0)
                rimg.paste(col, mask=mk); rm.paste(255, mask=mk)
            rfill(hi(side), SIDEWALK); rfill(hi(bike_u), SIDEWALK); rfill(hi(carr), ASPHALT)
            # 교차로(세 갈래 이상 마디): 노면 표시를 끊는 범위와 횡단보도 자리
            jn = [(n, sh(pt)) for n, pt in self.nodes.values() if n["jn"] and box(X0 - MARG, Y0 - MARG, X1 + MARG, Y1 + MARG).contains(pt)]
            junc = unary_union([p_.buffer((n["r"] + 3) * M) for n, p_ in jn]).buffer(2 * M) if jn else Point(0, 0).buffer(0)
            LW = max(2, round(.2 * m2))
            def draw(l, col, w=LW, dash=None):
                for g in (l.geoms if hasattr(l, "geoms") else [l]):
                    if g.is_empty or g.geom_type != "LineString": continue
                    if not dash: rd_.line(list(g.coords), fill=col, width=w, joint="curve"); continue
                    on, off = dash; s_ = 0.0
                    while s_ < g.length:
                        seg = [g.interpolate(x) for x in np.arange(s_, min(s_ + on, g.length) + 1e-6, max(1, on / 4))]
                        rd_.line([(p_.x, p_.y) for p_ in seg], fill=col, width=w); s_ += on + off
            junc2 = hi(junc)
            cut = lambda g: g.difference(junc2) if not junc2.is_empty else g
            for r, ln0, _, _ in qr:
                if r["cw"] < 5.5: continue                       # 좁은 길은 노면 표시 없음
                l = hi(sh(ln0)); n = r["lanes"]; cw = r["cw"]
                lw_ = min(cw / (2 * n if r["two"] else n), 3.6) * m2
                if r["two"]:
                    for o in (.25, -.25): draw(cut(l.offset_curve(o * m2)), YELLOW)          # 중앙선: 노란 두 줄
                    for sg_ in (1, -1):
                        for k in range(1, n): draw(cut(l.offset_curve(sg_ * k * lw_)), WHITE, dash=(3 * m2, 5 * m2))
                else:
                    for k in range(1, n): draw(cut(l.offset_curve((k - n / 2) * lw_)), WHITE, dash=(3 * m2, 5 * m2))
                for o in (1, -1): draw(cut(l.offset_curve(o * (cw / 2 - .4) * m2)), WHITE)    # 가장자리선
            # 횡단보도 + 정지선: 교차로 진입로마다 한 번, 교차로 끝에서 5m, 차도 전체 폭 (정지선은 들어오는 차로 쪽만)
            for n, pj in jn:
                for r, ln0, _, _ in qr:
                    if n["id"] not in (r["f"], r["t"]) or r["cw"] < 5.5: continue
                    arm = sh(ln0)
                    if r["f"] != n["id"]: arm = LineString(list(arm.coords)[::-1])
                    s0 = (n["r"] + 5) * M
                    if arm.length < s0 + 4 * M: continue
                    a_, b_ = arm.interpolate(s0), arm.interpolate(s0 + 1 * M)
                    tx_, ty_ = b_.x - a_.x, b_.y - a_.y; L_ = math.hypot(tx_, ty_) or 1; tx_, ty_ = tx_ / L_, ty_ / L_; nx_, ny_ = -ty_, tx_
                    hw = r["cw"] / 2 - .3
                    for k in np.arange(-hw + .25, hw, 1.0):
                        cx, cy = (a_.x + nx_ * k * M) * SS, (a_.y + ny_ * k * M) * SS
                        rd_.polygon([(cx + nx_ * u * .25 * m2 + tx_ * v * 1.5 * m2, cy + ny_ * u * .25 * m2 + ty_ * v * 1.5 * m2) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], fill=WHITE)
                    sx_, sy_ = (a_.x + tx_ * 2.5 * M) * SS, (a_.y + ty_ * 2.5 * M) * SS
                    lo, hi_ = (0, hw) if r["two"] else (-hw, hw)           # 들어오는 차의 오른쪽 = (ty, -tx) 방향
                    rd_.line([(sx_ + ty_ * lo * m2, sy_ - tx_ * lo * m2), (sx_ + ty_ * hi_ * m2, sy_ - tx_ * hi_ * m2)], fill=WHITE, width=max(2, round(.45 * m2)))
            # 줄여서 얹기: rimg 는 검은 바탕에 그려져 줄이면 이미 '색 × 투명도'(곱해진 값)가 된다
            pre = np.asarray(rimg.resize((W_, H_), Image.BOX), dtype=np.float32); al = np.asarray(rm.resize((W_, H_), Image.BOX), dtype=np.float32)[..., None] / 255
            img = Image.fromarray(np.clip(np.asarray(img, dtype=np.float32) * (1 - al) + pre, 0, 255).astype(np.uint8))
        # 4-2) 주차장(지목 '차'): 긴 변 방향으로 양쪽 가장자리 5m 깊이 주차칸, 폭이 넓으면 가운데 한 줄 더 (2.5m 간격)
        stall = Image.new("L", (W_, H_), 0); sd = ImageDraw.Draw(stall)
        for k, g in parcels:
            if k != "차" or g.is_empty or g.area < 300 * M * M: continue
            rect = g.minimum_rotated_rectangle
            cs = list(rect.exterior.coords)[:4]
            e1 = (cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]); e2 = (cs[2][0] - cs[1][0], cs[2][1] - cs[1][1])
            if math.hypot(*e1) < math.hypot(*e2): e1, e2 = e2, e1; o = cs[1]
            else: o = cs[0]
            Lu, Lv = math.hypot(*e1), math.hypot(*e2)
            u = (e1[0] / Lu, e1[1] / Lu); v = (e2[0] / Lv, e2[1] / Lv)
            if o == cs[1]: o = cs[0]
            rows = [(0, 5 * M), (Lv - 5 * M, Lv)]
            if Lv > 30 * M: rows += [(Lv / 2 - 5 * M, Lv / 2 + 5 * M)]
            for v0, v1 in rows:
                for t in np.arange(0, Lu, 2.5 * M):
                    a = (o[0] + u[0] * t + v[0] * v0, o[1] + u[1] * t + v[1] * v0)
                    b = (o[0] + u[0] * t + v[0] * v1, o[1] + u[1] * t + v[1] * v1)
                    sd.line([a, b], fill=255, width=1)
        arr = np.asarray(img, dtype=np.int16)
        is_lot = (np.abs(arr - np.array([140, 140, 138])).sum(axis=2) < 6)
        arr[(np.asarray(stall) > 0) & is_lot] = (222, 222, 216)
        # 5) 질감: 저주파 얼룩(격자 번호로 정한 값 → 조각 경계에서 이어짐) + 미세 입자
        ix0, iy0 = math.floor(X0 / 64) - 1, math.floor(Y0 / 64) - 1
        nx_, ny_ = math.ceil(X1 / 64) + 2 - ix0, math.ceil(Y1 / 64) + 2 - iy0
        lat = np.array([[_hash(ix0 + i, iy0 + j) for i in range(nx_)] for j in range(ny_)])
        low = np.asarray(Image.fromarray((lat * 255).astype(np.uint8)).resize((W_, H_), Image.BICUBIC, box=(X0 / 64 - ix0, Y0 / 64 - iy0, X1 / 64 - ix0, Y1 / 64 - iy0)), dtype=np.float32) / 255
        rng = np.random.default_rng((7 + tx * 1009 + ty * 9176) % 2 ** 32)
        a = arr.astype(np.float32)
        a *= (0.94 + 0.12 * low)[..., None]
        a += rng.normal(0, 1, (H_, W_)).astype(np.float32)[..., None] * 3
        out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

        # ---- 나무 위치: make_trees.py 가 정한 나무 중 이 조각이 맡는 사각형(own) 안의 것. 건물·차도 위는 뺀다 ----
        ox0, oy0, ox1, oy1 = own
        T = self.trees; T = T[(T[:, 0] >= ox0) & (T[:, 0] < ox1) & (T[:, 1] >= oy0) & (T[:, 1] < oy1)]
        trees = []
        if len(T):
            xs, ys = T[:, 0] - X0, T[:, 1] - Y0
            qb = [sh(self.blds[i]) for i in self.btree.query(box(X0, Y0, X1, Y1))]
            on_road = shapely.contains_xy(carr, xs, ys)                                  # 보도 위는 남긴다(가로수)
            on_bld = shapely.contains_xy(unary_union(qb), xs, ys) if qb else np.zeros(len(T), bool)
            forest = [g for k, g in parcels if k == "임"]
            in_forest = shapely.contains_xy(unary_union(forest), xs, ys) if forest else np.zeros(len(T), bool)
            for (ax, ay, rad, _), bad, fo in zip(T, on_road | on_bld, in_forest):
                if not bad: trees.append([round(float(ax), 1), round(float(ay), 1), (0 if fo else (2 if rad < SHRUB_R else 1)) + round(float(rad), 1) / 10])   # 종류 + 수관 반지름(m)/10 (뷰어가 나무 크기를 수관 반지름에 맞춘다)
        return out, trees
