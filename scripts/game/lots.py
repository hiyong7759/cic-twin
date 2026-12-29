"""건물이 통째로 들어가는 빈자리(pad)를 찾는다 — 새 건물이 도로·기존 건물·물·숲 위에 서지 않게 하려고 있다.
규칙: BLK-11(빈자리) · PRJ-02(한 동에 자리 하나) · SCN-07(그 자리에 그 크기로 세운다).
왜 바닥 그림을 읽나: 조각의 도로 자료에는 폭이 없다. 사용자가 보는 도로·보도·주차장·물은 바닥 그림(paint_ground.py 가 칠한 것, 사진 아님)에 있으므로 그 색을 그대로 읽어야 「보이는 도로」를 비켜 간다.
좌표는 모두 (x, 북쪽 n) m.
"""
import math
import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree

LOD = 1                      # 바닥 그림 둘째 단계(약 1m 한 칸) — 가장 큰 그림은 읽는 데 네 배 걸리고 결과가 거의 같다
STEP = 2.0                   # 빈자리를 재는 칸(m)
GAP = 3.0                    # 기존 건물에서 띄우는 거리(m). 근거 없음: 화면에서 벽이 붙어 보이지 않는 가장 작은 값
STEEP = {"S": 3, "M": 4, "L": 7, "LM": 14, "W": 6}                      # 한 자리 안 땅 높낮이 한도(m) — 넘으면 바닥판이 비탈에서 떠 보인다. 근거 없음(화면에서 보고 정함)
HALF = {"S": (8, 14), "M": (13, 19), "L": (20, 32), "LM": (36, 90), "W": (13, 26)}  # 자리 반 변(m) 가장 작은 ~ 큰. 기존 건물 한 변(주택 7~13 · 상가 15~28 · 업무 21~50m)에 마당을 더한 크기
# 바닥 색 → 못 짓는 땅. paint_ground.py 의 색(차도·보도·주차장·물·숲)과 지을 수 있는 땅 색을 견줘 가장 가까운 쪽으로 가른다
NO = [(88, 90, 94), (180, 176, 170), (140, 140, 138), (96, 140, 176), (78, 104, 58), (120, 150, 120)]
# 땅의 쓰임도 바닥 색에 있다(paint_ground.py): 공원·체육용지·아파트 단지 안은 초록이 뚜렷하고(초록−빨강 ≥ 26, 논밭은 20 아래), 학교 땅은 밝고 누렇고, 공장 땅은 어두운 회색이다
WATERSIDE = 14.0             # 「물가」로 치는 거리(m) — 물에서 이만큼 안에 자리가 걸쳐야 하천 정비가 말이 된다
YES = [(206, 201, 190), (172, 160, 112), (150, 168, 104), (140, 160, 96), (160, 176, 110), (128, 172, 96), (138, 176, 100), (196, 190, 176), (190, 188, 180), (204, 192, 168), (184, 178, 150), (150, 168, 110), (136, 170, 104), (120, 168, 92), (196, 192, 182)]


class Land:
    """혁신도시 범위의 1m 칸 그림 세 장: 못 짓는 땅 · 건물 번호 · 땅 높이"""
    def __init__(self, tiles, index, buildings, roads, water, busy=()):
        self.W, self.D, self.iw, self.ih = index["width"], index["depth"], index["iw"], index["ih"]
        k = 2 ** LOD; self.res = self.W / self.iw * k; self.w, self.h = math.ceil(self.iw / k), math.ceil(self.ih / k)
        rgb = np.zeros((self.h, self.w, 3), np.uint8)
        pal = np.array(NO + YES, np.int32)
        self.ht = np.full((index["ny"], index["nx"]), np.nan, np.float32)
        for t in index["tiles"]:
            jx0, jx1, ix0, ix1 = t["ext"]; hb = np.fromfile(tiles / f"h_{t['tx']}_{t['ty']}.bin", np.float32).reshape(ix1 - ix0 + 1, jx1 - jx0 + 1)
            a0, a1, b0, b1 = max(0, ix0), min(index["ny"] - 1, ix1), max(0, jx0), min(index["nx"] - 1, jx1)
            if a0 <= a1 and b0 <= b1: self.ht[a0:a1 + 1, b0:b1 + 1] = hb[a0 - ix0:a1 - ix0 + 1, b0 - jx0:b1 - jx0 + 1]
            X0, Y0, X1, Y1 = t["win"]
            if X1 <= 0 or Y1 <= 0 or X0 >= self.iw or Y0 >= self.ih: continue
            im = np.asarray(Image.open(tiles / f"g_{t['tx']}_{t['ty']}_{LOD}.jpg").convert("RGB"))
            x, y = round(X0 / k), round(Y0 / k); sx, sy = max(0, -x), max(0, -y); ex, ey = min(im.shape[1], self.w - x), min(im.shape[0], self.h - y)
            rgb[y + sy:y + ey, x + sx:x + ex] = im[sy:ey, sx:ex]
        bad = np.zeros((self.h, self.w), bool)
        for r in range(0, self.h, 256):                          # 메모리를 아끼려고 나눠서
            d = ((rgb[r:r + 256, :, None, :].astype(np.int32) - pal) ** 2).sum(-1); bad[r:r + 256] = d.argmin(-1) < len(NO)
        # 낱알 얼룩(종이 질감)은 지우고, 진짜 도로·물은 한 칸 넓힌다: 둘레 3×3 에서 과반이면 못 짓는 땅
        p = np.pad(bad, 1).astype(np.uint8); s = sum(np.roll(np.roll(p, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1))[1:-1, 1:-1]
        maj = s >= 5; p = np.pad(maj, 1); self.bad = np.logical_or.reduce([np.roll(np.roll(p, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1)])[1:-1, 1:-1]
        im = Image.fromarray(self.bad.astype(np.uint8)); d = ImageDraw.Draw(im)
        for ln, wid in roads: d.line([self.px(*q) for q in ln.coords], fill=1, width=max(1, round(wid / self.res)))
        for g in [*water, *busy]:
            for q in getattr(g.buffer(3), "geoms", [g.buffer(3)]):
                if q.area > 1: d.polygon([self.px(*c) for c in q.exterior.coords], fill=1)
        self.bad = np.asarray(im).astype(bool)
        from PIL import ImageFilter
        soft = np.asarray(Image.fromarray(rgb).filter(ImageFilter.BoxBlur(3))).astype(np.int16); R, G, B = soft[..., 0], soft[..., 1], soft[..., 2]   # 종이 질감을 7m 평균으로 지운다
        self.green, self.school, self.works = G - R >= 26, (R >= 190) & (R - B >= 28), (R < 199) & (R - B < 15) & (abs(R - G) < 8)
        self.water = [q for g in water for q in getattr(g, "geoms", [g]) if q.area > 1]; self.wtree = STRtree(self.water)
        im = Image.new("I", (self.w, self.h), 0); d = ImageDraw.Draw(im)
        for grow in (GAP, 0):                                    # 0 = 빈 땅, i+1 = 그 건물. 둘레(GAP)를 다 칠한 뒤 벽을 칠해, 옆 건물의 둘레가 벽을 지우지 않게
            for i, g in enumerate(buildings):
                e = g.buffer(grow)
                for q in getattr(e, "geoms", [e]):
                    if q.area > 1: d.polygon([self.px(*c) for c in q.exterior.coords], fill=i + 1)
        self.bld = np.asarray(im)
        self.roads, self.wide = [ln for ln, _ in roads], [w for _, w in roads]; self.rtree = STRtree(self.roads); self.foot, self.btree = buildings, STRtree(buildings)

    def yards(self, blocks, homes, works, large):
        """남의 마당: 아파트 단지 안(높은 동 둘레) · 학교 땅 · 공장 마당 · 큰 건물 바로 곁. 비어 보여도 새 건물을 끼워 넣을 땅이 아니다"""
        near = Image.new("L", (self.w, self.h), 0); d = ImageDraw.Draw(near); tree = STRtree(blocks)
        def draw(gs, dist, v):
            for g in gs:
                for j in tree.query(g):
                    q = g.buffer(dist).intersection(blocks[j]) if blocks[j].intersects(g) else None          # 길 건너 땅은 남의 마당이 아니다
                    for p in getattr(q, "geoms", [q]) if q is not None else []:
                        if p.geom_type == "Polygon" and p.area > 1: d.polygon([self.px(*c) for c in p.exterior.coords], fill=v)
        draw(works, 40, 3); draw(homes, 100, 2); draw(large, 10, 1); draw(homes, 40, 1); a = np.asarray(near)
        self.yard = (a == 1) | ((a == 2) & self.green) | ((a == 3) & self.works) | self.school

    def shore(self, sq):
        """자리에서 물까지(m)와 물길 방향"""
        if not self.water: return 1e9, 0
        g = self.water[int(self.wtree.nearest(sq))]; dist = g.distance(sq)
        r = g.minimum_rotated_rectangle; c = list(r.exterior.coords) if r.geom_type == "Polygon" else [(0, 0), (1, 0), (1, 0)]
        a, b = max(((c[0], c[1]), (c[1], c[2])), key=lambda e: math.dist(*e)); return dist, math.atan2(b[1] - a[1], b[0] - a[0])

    def px(self, x, n): return ((x / self.W + 0.5) * self.iw / 2 ** LOD, (0.5 - n / self.D) * self.ih / 2 ** LOD)

    def height(self, x, n):
        ny, nx = self.ht.shape
        return self.ht[np.clip(np.rint((0.5 - n / self.D) * (ny - 1)).astype(int), 0, ny - 1), np.clip(np.rint((x / self.W + 0.5) * (nx - 1)).astype(int), 0, nx - 1)]

    def front(self, x, n):
        """가장 가까운 길: (길 방향 각, 길 위의 점)"""
        p = Point(x, n); ln = self.roads[int(self.rtree.nearest(p))]; s = ln.project(p); a, b = ln.interpolate(max(0, s - 6)), ln.interpolate(min(ln.length, s + 6)); q = ln.interpolate(s)
        return math.atan2(b.y - a.y, b.x - a.x), (q.x, q.y)

    def gap(self, x, n, h, th):
        """자리 가장자리에서 가장 가까운 차도 가장자리까지(m) — 정류장·가로수길은 길가에만 선다"""
        a = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) * h; c, s = math.cos(th), math.sin(th); sq = Polygon(np.c_[x + a[:, 0] * c - a[:, 1] * s, n + a[:, 0] * s + a[:, 1] * c])
        return min((self.roads[int(j)].distance(sq) - self.wide[int(j)] / 2 for j in self.rtree.query(sq.buffer(30))), default=99.0)

    def pads(self, poly, tiers, ignore=(), taken=()):
        """poly 안에서 급마다 자리를 찾는다 → {급: [[x, n, 반 변, 각], …]}. ignore = 없는 셈 칠 건물 번호, taken = 이미 쓴 자리"""
        c = poly.representative_point(); inner = poly.buffer(-1); inner = max(getattr(inner, "geoms", [inner]), key=lambda q: q.area); self.free = 0.0   # 옆 필지와 1m 씩 물러난다
        if inner.is_empty: return {}
        th, _ = self.front(c.x, c.y); co, si = math.cos(th), math.sin(th)
        pts = np.array(inner.exterior.coords); u, v = pts[:, 0] * co + pts[:, 1] * si, -pts[:, 0] * si + pts[:, 1] * co
        U, V = np.arange(u.min(), u.max() + STEP, STEP), np.arange(v.min(), v.max() + STEP, STEP)
        gu, gv = np.meshgrid(U, V); X, N = gu * co - gv * si, gu * si + gv * co
        # 땅 모양(poly) 안인가 — 돌린 칸 위에 그려서 판정
        im = Image.new("1", (len(U), len(V)), 0); ImageDraw.Draw(im).polygon([((a - U[0]) / STEP, (b - V[0]) / STEP) for a, b in zip(u, v)], fill=1)
        inside = np.asarray(im)
        x, y = self.px(X, N); x, y = np.rint(x - 0.5).astype(int), np.rint(y - 0.5).astype(int); ok = inside & (x >= 0) & (y >= 0) & (x < self.w) & (y < self.h)
        x, y = np.clip(x, 0, self.w - 1), np.clip(y, 0, self.h - 1); b = self.bld[y, x]
        ok &= ~self.bad[y, x]
        if not ignore: ok &= ~self.yard[y, x]
        g = self.green[y, x] & ok; self.park = bool(g.sum() * 2 > ok.sum()); ok &= g if self.park else ~self.green[y, x]   # 한 필지는 공원 땅이거나 아니거나 — 많은 쪽만 쓴다
        ok &= ((b == 0) | np.isin(b, list(ignore)) if ignore else (b == 0))
        for px, pn, ph, pr, *_ in taken:
            du, dv = (X - px) * math.cos(pr) + (N - pn) * math.sin(pr), -(X - px) * math.sin(pr) + (N - pn) * math.cos(pr); ok &= ~((abs(du) < ph + 1) & (abs(dv) < ph + 1))
        self.free = float(ok.sum()) * STEP * STEP
        H = self.height(X, N); out = {}
        for tier in tiers:                                      # W = 물가 자리(크기는 M~L)
            lo, hi = HALF[tier]; free = ok.copy(); got = []
            for _ in range(1 if tier == "LM" else 3):
                S = np.pad(np.cumsum(np.cumsum(~free, 0), 1), ((1, 0), (1, 0))); hit = None
                sizes = [h for h in np.arange(hi if not got else min(hi, got[0][2]), lo - 0.1, -1 if tier != "LM" else -3)]
                for h in sizes:
                    k = int(math.ceil(2 * h / STEP)) + 1                      # 양 끝 점까지 — 하나 모자라면 가장자리 2m 를 안 보고 지나친다
                    if k > min(free.shape): continue
                    cnt = S[k:, k:] - S[:-k, k:] - S[k:, :-k] + S[:-k, :-k]; ii, jj = np.nonzero(cnt == 0)
                    if not len(ii): continue
                    # 앞길에 가장 가까운 곳부터 — 집이 길가에 줄지어 서게
                    cu, cv_ = U[jj] + (k - 1) * STEP / 2, V[ii] + (k - 1) * STEP / 2; cx, cn = cu * co - cv_ * si, cu * si + cv_ * co
                    q = self.front(float(cx.mean()), float(cn.mean()))[1]; o = np.argsort(np.hypot(cx - q[0], cn - q[1]))
                    for m in o if tier == "W" else o[:60]:
                        i, j = ii[m], jj[m]; z = H[i:i + k, j:j + k]
                        if np.nanmax(z) - np.nanmin(z) > STEEP[tier]: continue
                        a = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) * h; sq = Polygon(np.c_[cx[m] + a[:, 0] * co - a[:, 1] * si, cn[m] + a[:, 0] * si + a[:, 1] * co])
                        if any(i_ + 1 not in ignore and self.foot[i_].intersects(sq) for i_ in self.btree.query(sq)): continue        # 서로 겹쳐 선 기존 건물은 칸 그림만으로 못 가른다
                        if tier == "W" and self.shore(sq)[0] > WATERSIDE: continue
                        hit = (i, j, k, float(cx[m]), float(cn[m]), float(h)); break
                    if hit: break
                if not hit: break
                i, j, k, cx, cn, h = hit; free[max(0, i - 1):i + k + 1, max(0, j - 1):j + k + 1] = False
                q = self.front(cx, cn)[1]; best = max(range(4), key=lambda r: math.sin(th + r * math.pi / 2) * (q[0] - cx) - math.cos(th + r * math.pi / 2) * (q[1] - cn))   # 모형 앞면(+z)이 길을 보게
                got.append([round(cx, 1), round(cn, 1), round(h, 1), round((th + best * math.pi / 2) % (2 * math.pi), 3), round(max(0.0, self.gap(cx, cn, h, th)), 1)])
            if got: out[tier] = got
        return out
