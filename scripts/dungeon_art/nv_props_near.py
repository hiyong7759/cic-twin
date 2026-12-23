"""가까이서 보는 거리 물건(노점 3종·오토바이·자판기·안내기·쓰레기통·봉투 더미·공사 턱·고깔·소화전·벤치·배전함·말뚝)의 정교한 모형과 전용 그림. build_near.py --props 가 쓴다.

왜: 멀리서 쓰는 원형(nv_props.py)은 색 한 가지짜리 상자라 13 m 안쪽에서는 민무늬로 보인다. 가까운 몇 개만 이 모형으로 바꿔 그린다.
글자는 모두 지어낸 이름이고, 색은 네온시티 색 규칙(빨강·주황·노랑을 쓰지 않음, city_theme.py)을 따른다. 놓이는 자리·크기는 원형과 같다.
"""
import math, random
import bpy, bmesh
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from nv_street import F_KR, F_BLACK

SIZE = 1024
PLUM, NAVY, MAUVE, CREAM, PINK, BLUE, LILAC, ICE = (74, 34, 66), (32, 44, 92), (72, 66, 92), (150, 144, 160), (255, 92, 190), (90, 150, 255), (180, 140, 255), (226, 232, 255)


# ───────── 그림 ─────────
class Atlas:
    """칸마다 바탕·빛·(거칠기, 금속)을 그려 한 장으로 모은다."""
    def __init__(s): s.c, s.uv = [], {}

    def put(s, name, w, h, base, glow=None, rough=.8, metal=0.0): s.c.append((name, w, h, base, glow, rough, metal))

    def pack(s):
        B, E, M = (np.zeros((SIZE, SIZE, 3), np.uint8) for _ in range(3)); x = y = row = 0; g = 4
        for name, w, h, b, e, r, m in sorted(s.c, key=lambda q: -q[2]):
            if x + w + 2 * g > SIZE: x, y, row = 0, y + row, 0
            assert y + h + 2 * g <= SIZE, "그림판이 모자람"
            pad = lambda a: np.pad(np.asarray(a.convert("RGB")), ((g, g), (g, g), (0, 0)), "edge"); sl = (slice(y, y + h + 2 * g), slice(x, x + w + 2 * g)); B[sl] = pad(b); E[sl] = pad(e) if e else 0
            M[sl] = (255, int(r * 255), int(m * 255)); s.uv[name] = ((x + g + .5) / SIZE, (y + g + .5) / SIZE, (w - 1) / SIZE, (h - 1) / SIZE); x += w + 2 * g; row = max(row, h + 2 * g)
        return [Image.fromarray(a) for a in (B, E, M)]


def _noise(w, h, seed, k=6):
    r = np.random.default_rng(seed); a = np.zeros((h, w)); amp = 1.0
    for i in range(k):
        n = 2 ** (i + 1); q = Image.fromarray((r.random((n + 1, n + 1)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC); a += np.asarray(q, float) / 255 * amp; amp *= .62
    a -= a.min(); return a / a.max()


def _tone(w, h, c, seed, k=.35, grime=.0):
    n = _noise(w, h, seed); a = np.array(c, float) * (1 - k + 2 * k * n)[..., None]
    if grime: d = np.clip((_noise(w, h, seed + 9) - .55) * 3, 0, 1) * grime; a *= (1 - d)[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def _t(d, xy, s, size, fill, anchor="mm", maxw=None):
    p = F_BLACK if s.isascii() else F_KR; f = ImageFont.truetype(p, size)
    while maxw and d.textlength(s, font=f) > maxw and size > 6: size -= 1; f = ImageFont.truetype(p, size)
    d.text(xy, s, font=f, fill=fill, anchor=anchor, stroke_width=0 if s.isascii() or size < 20 else 1, stroke_fill=fill)


def paint():
    A = Atlas(); r = random.Random(5)
    # 나무 널
    im = _tone(256, 128, (112, 98, 118), 1, .25); d = ImageDraw.Draw(im)
    for k in range(8):
        x = k * 32; d.line([(x, 0), (x, 128)], fill=(14, 12, 18), width=2)
        for q in range(5): y = r.randrange(128); d.line([(x + 3 + q * 5, 0), (x + 5 + q * 5 + r.randrange(-3, 3), 128)], fill=(52, 44, 58), width=1)
        [d.ellipse([x + 14, yy, x + 17, yy + 3], fill=(20, 18, 24)) for yy in (6, 118)]
    a = np.asarray(im, float); a *= (1.0 - .40 * np.linspace(0, 1, 128)[:, None, None] ** 2); A.put("wood", 256, 128, Image.fromarray(a.astype(np.uint8)), rough=.75)
    # 천막 세 벌과 속천
    for n, c in (("food", PLUM), ("parts", NAVY), ("wear", MAUVE)):
        im = _tone(256, 128, c, 11, .18, .35); a = np.asarray(im, float).copy()
        for k in range(0, 256, 42): a[:, k + 21:k + 42] = np.asarray(_tone(21 if k + 42 <= 256 else 256 - k - 21, 128, CREAM, k, .15, .5), float) if k + 21 < 256 else a[:, k + 21:k + 42]
        a *= (1 - .10 * (np.indices((128, 256)).sum(0) % 2))[..., None]; a[120:] *= .5; A.put("tarp_" + n, 256, 128, Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), rough=.9)
        im = _tone(128, 128, tuple(int(v * 1.05) for v in c), 13, .25, .35); a = np.asarray(im, float) * (1 - .12 * (np.indices((128, 128))[0] % 3 == 0))[..., None]; A.put("cloth_" + n, 128, 128, Image.fromarray(a.astype(np.uint8)), rough=.95)
    # 빛 간판
    for n, w, c in (("food", "밤국수  어묵  따뜻한 국물", PINK), ("parts", "부품  수리  중고 의수", BLUE), ("wear", "헌옷  겨울 외투  반값", LILAC)):
        im = Image.new("RGB", (384, 64), (10, 9, 16)); d = ImageDraw.Draw(im); d.rectangle([3, 3, 380, 60], outline=c, width=2); _t(d, (192, 33), w, 32, ICE, maxw=350); g = Image.blend(im.filter(ImageFilter.GaussianBlur(5)), im, .72); A.put("sign_" + n, 384, 64, im, g, .4)
    # 값표
    for i, (a_, b_) in enumerate((("국수", "4,500"), ("어묵", "1,200"), ("의수 손", "38만"), ("전지", "9,000"), ("외투", "2만"), ("두건", "7,000"))):
        im = _tone(64, 48, (176, 172, 186), 40 + i, .08, .25); d = ImageDraw.Draw(im); _t(d, (32, 14), a_, 16, (30, 26, 44), maxw=58); _t(d, (32, 34), b_, 17, (96, 30, 92), maxw=58); A.put(f"tag{i}", 64, 48, im, rough=.85)
    # 화면
    def screen(w, h, fn):
        im = Image.new("RGB", (w, h), (6, 8, 22)); d = ImageDraw.Draw(im); fn(d, w, h); a = np.asarray(im, float); a[::3] *= .75; im = Image.fromarray(a.astype(np.uint8)); return im
    def wave(d, w, h):
        for k in range(0, w, 16): d.line([(k, 0), (k, h)], fill=(18, 26, 60))
        p = [(x, h * .45 + math.sin(x * .17) * 9 * math.sin(x * .05) + (22 if x % 41 < 3 else 0)) for x in range(w)]; d.line(p, fill=(120, 190, 255), width=2); _t(d, (6, h - 12), "신호 정상", 12, (170, 150, 255), "lm")
    def rows(d, w, h):
        for k in range(7): d.rectangle([6, 6 + k * 13, 14, 13 + k * 13], fill=(150, 110, 255)); d.rectangle([20, 7 + k * 13, 20 + r.randrange(40, w - 28), 12 + k * 13], fill=(110, 150, 230))
    def cube(d, w, h):
        c = (w / 2, h / 2 - 4); q = [(c[0] + 26 * math.cos(a), c[1] + 26 * math.sin(a)) for a in [math.pi / 6 + k * math.pi / 3 for k in range(6)]]; d.line(q + [q[0]], fill=(255, 120, 210), width=2); [d.line([c, q[k]], fill=(255, 120, 210), width=2) for k in (0, 2, 4)]; _t(d, (w / 2, h - 10), "조립도 12", 12, (170, 190, 255))
    for i, fn in enumerate((wave, rows, cube)): im = screen(128, 96, fn); A.put(f"scr{i}", 128, 96, im, im, .25)
    def map_ui(d, w, h):
        d.rectangle([0, 0, w, 24], fill=(60, 60, 170)); _t(d, (w / 2, 12), "네온시티 안내", 15, ICE, maxw=w - 10)
        for k in range(7): d.line([(6, 40 + k * 14), (w - 6, 34 + k * 15)], fill=(40, 60, 130), width=1); d.line([(10 + k * 18, 32), (14 + k * 17, 132)], fill=(40, 60, 130), width=1)
        d.line([(16, 118), (50, 84), (82, 86), (108, 48)], fill=(255, 110, 200), width=3); d.ellipse([102, 42, 114, 54], fill=(150, 210, 255)); [d.rounded_rectangle([8 + k * 39, 142, 40 + k * 39, 164], 4, fill=c) for k, c in enumerate(((120, 80, 220), (70, 110, 220), (190, 70, 170)))]; [_t(d, (24 + k * 39, 153), t, 12, ICE) for k, t in enumerate(("길", "표", "구급"))]; _t(d, (w / 2, 178), "화면을 눌러 주세요", 11, (170, 180, 230), maxw=w - 8)
    im = screen(128, 192, map_ui); A.put("map", 128, 192, im, im, .22)
    im = screen(48, 64, lambda d, w, h: ([d.rounded_rectangle([5 + (k % 3) * 13, 22 + k // 3 * 13, 15 + (k % 3) * 13, 32 + k // 3 * 13], 2, fill=(110, 130, 220)) for k in range(9)], _t(d, (24, 11), "1,200", 13, (255, 150, 220)))); A.put("keypad", 48, 64, im, im, .3)
    im = Image.new("RGB", (256, 48), (36, 20, 74)); d = ImageDraw.Draw(im); _t(d, (70, 25), "MIRU", 34, ICE); _t(d, (186, 25), "차가운 물 · 전지", 18, (255, 170, 225), maxw=124); A.put("vtop", 256, 48, im, im, .3)
    im = _tone(128, 256, (64, 30, 82), 70, .12, .3); d = ImageDraw.Draw(im); [d.polygon([(0, 40 + k * 46), (128, 0 + k * 46), (128, 16 + k * 46), (0, 56 + k * 46)], fill=((112, 54, 130), (50, 62, 130))[k % 2]) for k in range(6)]; _t(d, (64, 128), "MIRU", 44, (190, 184, 214)); [d.line([(r.randrange(128), r.randrange(256)), (r.randrange(128), r.randrange(256))], fill=(90, 70, 110)) for _ in range(5)]; A.put("vside", 128, 256, im, rough=.45)
    # 깡통·봉지·종이 상자·부품판
    cols = ((168, 60, 140), (62, 88, 180), (122, 84, 190), (150, 150, 176), (46, 50, 84), (190, 120, 180))
    for i, (c, w) in enumerate(zip(cols, ("MIRU", "ORB", "VOL", "물", "KOI", "단맛"))):
        im = _tone(96, 48, c, 80 + i, .10); d = ImageDraw.Draw(im); [d.rectangle([x, 0, x + 47, 5], fill=ICE) for x in (0, 48)]; [_t(d, (24 + x, 25), w, 17, ICE, maxw=42) for x in (0, 48)]; d.rectangle([0, 40, 96, 43], fill=tuple(v // 2 for v in c)); A.put(f"can{i}", 96, 48, im, Image.eval(im, lambda v: int(v * .42)), .3, .3)
    for i, (w, q) in enumerate((("전지 24", "위로"), ("깨짐 주의", "V-07"))):
        im = _tone(128, 96, (104, 92, 98), 90 + i, .16, .4); d = ImageDraw.Draw(im); d.rectangle([0, 42, 128, 54], fill=(134, 124, 128)); d.rectangle([12, 60, 70, 88], fill=(170, 164, 172)); _t(d, (41, 74), w, 13, (24, 20, 34), maxw=54); _t(d, (98, 74), q, 13, (40, 34, 48)); d.line([(64, 0), (64, 42)], fill=(60, 52, 58), width=1); A.put(f"carton{i}", 128, 96, im, rough=.9)
    im = _tone(128, 96, (40, 46, 92), 95, .12); d = ImageDraw.Draw(im); [d.rounded_rectangle([6 + x * 20, 14 + y * 26, 20 + x * 20, 34 + y * 26], 3, fill=(12, 12, 24)) for x in range(6) for y in range(3)]; d.rectangle([0, 0, 128, 7], fill=(58, 66, 124)); A.put("crate", 128, 96, im, rough=.6)
    im = _tone(96, 96, (22, 40, 70), 97, .15); d = ImageDraw.Draw(im); gl = Image.new("RGB", (96, 96)); dg = ImageDraw.Draw(gl)
    for _ in range(26): x, y = r.randrange(4, 84), r.randrange(4, 84); w, h = r.choice(((12, 8), (6, 4), (8, 8), (16, 6))); d.rectangle([x, y, x + w, y + h], fill=r.choice(((10, 10, 14), (120, 122, 140), (60, 40, 90)))); d.line([(x + w, y), (x + w + 14, y), (x + w + 14, y + 20)], fill=(90, 110, 160))
    for _ in range(5): x, y = r.randrange(90), r.randrange(90); dg.rectangle([x, y, x + 3, y + 3], fill=r.choice((PINK, BLUE)))
    A.put("pcb", 96, 96, im, gl, .5, .2)
    # 먹을거리
    im = _tone(96, 96, (120, 92, 104), 100, .22); d = ImageDraw.Draw(im)
    for _ in range(26): x, y = r.randrange(96), r.randrange(96); q = r.randrange(3, 9); d.ellipse([x, y, x + q, y + q * .7], outline=(170, 146, 160))
    for _ in range(9): x, y = r.randrange(10, 80), r.randrange(10, 80); d.ellipse([x, y, x + 12, y + 9], fill=(150, 126, 128), outline=(84, 62, 74))
    A.put("soup", 96, 96, im, Image.eval(im, lambda v: int(v * .18)), .15)
    im = _tone(96, 64, (36, 30, 40), 101, .3); d = ImageDraw.Draw(im); [d.line([(0, y), (96, y)], fill=(104, 104, 122), width=2) for y in range(4, 64, 8)]; gl = Image.new("RGB", (96, 64)); dg = ImageDraw.Draw(gl); [dg.ellipse([x, y, x + 14, y + 8], fill=(120, 30, 90)) for x, y in ((r.randrange(84), r.randrange(56)) for _ in range(12))]; A.put("grill", 96, 64, im, gl.filter(ImageFilter.GaussianBlur(3)), .5, .4)
    # 천·가죽·쇠
    for n, c, st in (("knit0", (50, 50, 60), 1), ("knit1", (72, 48, 76), 1), ("knit2", (40, 50, 78), 1), ("knit3", (104, 100, 116), 1), ("denim", (42, 50, 76), 2), ("leather", (30, 26, 34), 0)):
        a = np.asarray(_tone(64, 64, c, 110 + len(n) + c[0], .16, .2), float); i, j = np.indices((64, 64)); a *= (1 - .22 * ((i + (np.abs(j % 8 - 4))) % 4 == 0))[..., None] if st == 1 else (1 - .22 * ((i + j) % 4 == 0))[..., None] if st == 2 else 1; A.put(n, 64, 64, Image.fromarray(a.astype(np.uint8)), rough=.92 if st else .45)
    def metal(c, seed, w=96, h=96):
        im = _tone(w, h, c, seed, .14, .35); d = ImageDraw.Draw(im); [d.line([(x, y), (x + r.randrange(-20, 20), y + r.randrange(-6, 6))], fill=tuple(min(255, int(v * 1.6)) for v in c)) for x, y in ((r.randrange(w), r.randrange(h)) for _ in range(9))]; return im
    for n, c, ro, me in (("steel", (128, 130, 146), .32, .85), ("dark", (34, 34, 44), .5, .6), ("plum", (84, 28, 74), .3, .35), ("navy", (30, 42, 98), .3, .35), ("cream", (142, 138, 154), .5, .1), ("black", (15, 14, 19), .55, 0), ("rubber", (17, 17, 20), .9, 0), ("chrome", (190, 192, 206), .14, 1.0)): A.put(n, 64, 64, metal(c, 130 + len(n), 64, 64), rough=ro, metal=me)
    # 쓰레기통 옆면
    im = _tone(256, 128, (52, 60, 104), 150, .16, .45); d = ImageDraw.Draw(im)
    for _ in range(26): x = r.randrange(256); y = r.choice((r.randrange(10), 100 + r.randrange(20))); d.line([(x, y), (x + r.randrange(-2, 3), y + r.randrange(8, 34))], fill=(66, 48, 62), width=r.choice((1, 2, 3)))
    d.line([(28, 78), (52, 34), (70, 84), (96, 30), (116, 80)], fill=(176, 84, 166), width=6, joint="curve"); d.line([(140, 40), (168, 84), (196, 36)], fill=(90, 130, 220), width=6, joint="curve"); d.rectangle([206, 30, 246, 62], fill=(160, 156, 172)); _t(d, (226, 46), "수거 화·금", 12, (28, 24, 40), maxw=38); A.put("bin", 256, 128, im, rough=.6, metal=.2)
    for i, (w, c) in enumerate((("구함", PINK), ("빈방", BLUE), ("공연", LILAC))): im = _tone(64, 80, tuple(int(v * .45) for v in c), 160 + i, .12, .35); d = ImageDraw.Draw(im); _t(d, (32, 24), w, 22, ICE, maxw=56); [d.line([(8, 46 + k * 8), (r.randrange(34, 58), 46 + k * 8)], fill=(190, 186, 204), width=2) for k in range(4)]; A.put(f"bill{i}", 64, 80, im, rough=.9)
    for n, c in (("glow", (255, 214, 240)), ("glow_c", (150, 200, 255)), ("glow_p", (255, 90, 180)), ("glow_v", (176, 120, 255)), ("tail", (255, 44, 130))): A.put(n, 16, 16, Image.new("RGB", (16, 16), c), Image.new("RGB", (16, 16), c), .5)
    for n, c in (("fruit0", (150, 62, 122)), ("fruit1", (86, 76, 160)), ("fruit2", (150, 140, 168)), ("skin", (120, 96, 96)), ("bag", (24, 23, 32))): A.put(n, 32, 32, _tone(32, 32, c, 170 + len(n) + c[0], .2), rough=.35)
    # 길가 물건: 콘크리트·반사 띠·비닐·배전함 문·쇠붙이 칠
    im = _tone(192, 96, (104, 100, 118), 200, .22, .5); d = ImageDraw.Draw(im); [d.ellipse([x, y, x + q, y + q], fill=(46, 44, 56)) for x, y, q in ((r.randrange(190), r.randrange(94), r.choice((1, 1, 2, 3))) for _ in range(90))]
    for _ in range(4): x, y = r.randrange(20, 170), r.randrange(10, 80); d.line([(x, y), (x + r.randrange(-14, 14), y + 10), (x + r.randrange(-20, 20), y + 24)], fill=(34, 32, 42), width=1)
    for _ in range(10): x = r.randrange(192); d.line([(x, 0), (x + r.randrange(-3, 4), r.randrange(20, 80))], fill=(58, 54, 70), width=r.choice((1, 2)))
    A.put("conc", 192, 96, im, rough=.92)
    im = _tone(192, 32, (188, 184, 206), 205, .10, .35); d = ImageDraw.Draw(im); [d.polygon([(x, 0), (x + 24, 0), (x + 8, 32), (x - 16, 32)], fill=(92, 34, 118)) for x in range(0, 224, 48)]; [d.line([(x, y), (x + r.randrange(4, 20), y + r.randrange(-3, 4))], fill=(60, 50, 70)) for x, y in ((r.randrange(190), r.randrange(32)) for _ in range(14))]; A.put("plate", 192, 32, im, Image.eval(im, lambda v: int(v * .10)), .35)
    for n, c in (("cone", (104, 36, 124)), ("band", (196, 192, 214))): im = _tone(96, 32, c, 208 + c[0], .16, .45); d = ImageDraw.Draw(im); [d.line([(x, y), (x + r.randrange(-6, 6), y + r.randrange(2, 9))], fill=(40, 24, 40)) for x, y in ((r.randrange(96), r.randrange(30)) for _ in range(9))]; A.put(n, 96, 32, im, Image.eval(im, lambda v: int(v * .10)) if n == "band" else None, .5)
    for n, c in (("bag_b", (30, 52, 118)), ("bag_g", (92, 90, 108)), ("bag_k", (26, 25, 34))):
        q = _noise(96, 96, 220 + c[0], 6); w = np.abs(np.gradient(q)[1]) * 14 + np.abs(np.gradient(q)[0]) * 8; im = Image.fromarray(np.clip(np.array(c, float) * (.62 + .5 * q)[..., None] + (np.clip(w, 0, 1) ** 2)[..., None] * 70, 0, 255).astype(np.uint8)); A.put(n, 96, 96, im, rough=.26)
    im = _tone(96, 96, (36, 44, 92), 230, .14, .45); d = ImageDraw.Draw(im); d.rectangle([3, 3, 92, 92], outline=(16, 18, 40), width=2); d.polygon([(26, 14), (44, 44), (8, 44)], fill=(190, 184, 214)); d.line([(27, 20), (22, 32), (30, 32), (25, 41)], fill=(90, 30, 90), width=3); _t(d, (68, 20), "고압", 17, ICE, maxw=40); _t(d, (68, 38), "만지지 마시오", 10, (170, 168, 200), maxw=42)
    [d.rectangle([12, 58 + k * 6, 84, 60 + k * 6], fill=(12, 12, 22)) for k in range(5)]; [d.line([(x, 60), (x + r.randrange(-2, 3), 60 + r.randrange(12, 32))], fill=(66, 46, 64)) for x in (14, 40, 71, 88)]; A.put("pbox", 96, 96, im, rough=.45, metal=.3)
    im = _tone(192, 32, (104, 88, 108), 250, .22, .3); d = ImageDraw.Draw(im); [d.line([(x, y), (x + r.randrange(20, 80), y + r.randrange(-1, 2))], fill=r.choice(((52, 42, 56), (74, 62, 78), (134, 118, 136)))) for x, y in ((r.randrange(-20, 190), r.randrange(32)) for _ in range(46))]; A.put("slat", 192, 32, im, rough=.7); A.put("slat_v", 32, 96, im.resize((96, 32)).rotate(90, expand=True), rough=.7)      # 벤치 널: 결이 길이를 따라간다
    A.put("post", 96, 64, metal((44, 44, 62), 245, 96, 64), rough=.45, metal=.35)
    A.put("castiron", 64, 64, metal((92, 30, 72), 240, 64, 64), rough=.45, metal=.3)
    return A


# ───────── 모양 ─────────
class G:
    """그림 칸을 입힌 점·면. 면 = (점 번호들, 그림 좌표들). 그림 좌표는 칸 안의 0~1."""
    def __init__(s, A): s.A, s.v, s.f = A, [], []

    def add(s, pts, faces, cell):      # faces: [(번호들, [(u, v)…])]
        o = len(s.v); s.v += [tuple(p) for p in pts]; x, y, w, h = s.A.uv[cell]; s.f += [([i + o for i in q], [(x + w * min(1, max(0, u)), y + h * (1 - min(1, max(0, v)))) for u, v in t]) for q, t in faces]

    def box(s, cell, c, size, bev=.008, rot=0.0, taper=1.0, tilt=0.0, sides=None):
        """모서리를 깎은 상자. sides = {면: 칸} (면 = '+x' 처럼)로 한쪽 그림만 바꾼다."""
        hx, hy, hz = (q / 2 for q in size); b = min(bev, hx * .45, hy * .45, hz * .45); b = b if b > .002 else 0; M = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y"); H = (hx, hy, hz)
        def P(i, sg, u, w): q = [0, 0, 0]; q[i] = sg * H[i]; j, k = (i + 1) % 3, (i + 2) % 3; q[j] = u * (H[j] - b); q[k] = w * (H[k] - b); t = 1 if q[2] < 0 else taper; return M @ Vector((q[0] * t, q[1] * t, q[2]))
        pts, fs, ix = [], {}, {}
        for i in range(3):
            for sg in (-1, 1):
                j, k = (i + 1) % 3, (i + 2) % 3; n = len(pts)
                for (u, w) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    key = [0, 0, 0]; key[i] = sg; key[j] = u; key[k] = w; ix[(i, *key)] = len(pts); pts.append(P(i, sg, u, w))
                q = [n, n + 1, n + 2, n + 3]; uv = {0: [(0, 0), (1, 0), (1, 1), (0, 1)], 1: [(1, 0), (1, 1), (0, 1), (0, 0)], 2: [(0, 0), (1, 0), (1, 1), (0, 1)]}[i]; uv = [(1 - a, d) for a, d in uv] if sg < 0 and i < 2 else uv; fs[("-+"[sg > 0]) + "xyz"[i]] = (q if sg > 0 else q[::-1], uv if sg > 0 else uv[::-1])
        cc = Vector(c); out = lambda q, t: (q, t) if (pts[q[1]] - pts[q[0]]).cross(pts[q[2]] - pts[q[0]]).dot(sum((pts[a] for a in q), Vector()) / len(q) - cc) > 0 else (q[::-1], t[::-1]); fs = {k: out(*f) for k, f in fs.items()}
        for k, f in fs.items(): s.add([pts[a] for a in f[0]], [([0, 1, 2, 3], f[1])], (sides or {}).get(k, cell))
        if b:      # 깎은 모서리와 꼭짓점
            e = []
            for i in range(3):
                j, k = (i + 1) % 3, (i + 2) % 3
                for u in (-1, 1):
                    for w in (-1, 1):
                        def K(ax, si): q = [0, 0, 0]; q[i] = si; q[j] = u; q[k] = w; return ix[(ax, *q)]
                        q = [K(j, -1), K(j, 1), K(k, 1), K(k, -1)]; e.append(q if u * w > 0 else q[::-1])
            e = [q[::-1] for q in e]; T = [[ix[(a, x, y, z)] for a in range(3)] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; T = [t if x * y * z > 0 else t[::-1] for t, (x, y, z) in zip(T, [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])]
            s.add(pts, [out(q, [(.02, .5), (.98, .5), (.98, .52), (.02, .52)][:len(q)]) for q in e + T], cell)

    def rings(s, cell, R, closed=True, cap=(False, False), uvs=(1, 1), flip=False):
        """고리(점 목록)를 이어 만든 관. 그림은 둘레 = 가로, 길이 = 세로."""
        n = len(R[0]); m = len(R); pts = [p for r in R for p in r] + ([r[0] for r in R] if closed else []); w = n + (1 if closed else 0); I = lambda i, k: i * n + k if k < n else m * n + i; fs = []
        for i in range(m - 1):
            for k in range(w - 1):
                q = [I(i, k), I(i, k + 1), I(i + 1, k + 1), I(i + 1, k)]; t = [((k + a) / (w - 1) * uvs[0], (i + d) / (m - 1) * uvs[1]) for a, d in ((0, 0), (1, 0), (1, 1), (0, 1))]; fs.append((q[::-1], t[::-1]) if flip else (q, t))
        s.add(pts, fs, cell)
        for e, on in enumerate(cap):
            if on: r = R[-1 if e else 0]; o = list(range(n)); t = [(.5 + .5 * math.cos(2 * math.pi * k / n), .5 + .5 * math.sin(2 * math.pi * k / n)) for k in range(n)]; fl = bool(e) == flip; s.add(r, [(o[::-1] if fl else o, t[::-1] if fl else t)] if e else [(o if flip else o[::-1], t if flip else t[::-1])], cell if on is True else on)

    def tube(s, cell, path, r, n=8, cap=True, uvs=(1, 1)):
        """길을 따라가는 관. r 은 수 또는 목록."""
        P = [Vector(p) for p in path]; r = r if isinstance(r, (list, tuple)) else [r] * len(P); R = []; u = None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = (d.orthogonal() if u is None else u - d * u.dot(d)).normalized(); w = d.cross(u); R.append([p + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * r[i] for k in range(n)])
        s.rings(cell, R, cap=(cap, cap), uvs=uvs)

    def lathe(s, cell, c, prof, n=14, cap=(True, True), uvs=(1, 1), ax="z", sq=1.0):
        """돌려 깎은 모양. prof = [(반지름, 높이)…]."""
        c = Vector(c); a0 = -math.pi / 2 if cell.startswith("can") else 0; m = {"z": lambda a, b, h: (a, b, h), "y": lambda a, b, h: (b, h, a), "x": lambda a, b, h: (h, a, b)}[ax]; s.rings(cell, [[c + Vector(m(r * math.cos(a0 + 2 * math.pi * k / n), r * sq * math.sin(a0 + 2 * math.pi * k / n), h)) for k in range(n)] for r, h in prof], cap=cap, uvs=uvs)

    def ball(s, cell, c, r, n=9): s.lathe(cell, c, [(r * math.sin(math.pi * k / 6) + .0005, -r * math.cos(math.pi * k / 6)) for k in range(7)], n)

    def sheet(s, cell, fn, nu, nv, both=None, th=0.0, uvs=(1, 1), up=(.3, 0, 1)):
        """fn(u, v) 로 정한 천 한 장. both = 뒷면 칸."""
        P = [[Vector(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]; a, b = nv // 2, nu // 2; b = min(b, nu - 1); a = min(a, nv - 1); fl = (P[a][b + 1] - P[a][b]).cross(P[a + 1][b] - P[a][b]).dot(Vector(up)) < 0; s.rings(cell, P, closed=False, uvs=uvs, flip=fl)
        if both: s.rings(both, [[p - Vector(up).normalized() * th for p in r] for r in P], closed=False, flip=not fl, uvs=uvs)

    def quad(s, cell, c, u, v): c, u, v = Vector(c), Vector(u), Vector(v); s.add([c - u - v, c + u - v, c + u + v, c - u + v], [([0, 1, 2, 3], [(0, 0), (1, 0), (1, 1), (0, 1)])], cell)

    def cloth(s, cell, c, w, h, seed, long=False):
        """옷걸이에 걸린 웃옷(옆을 보게 걸림: 폭은 x, 두께는 y)."""
        x0, y0, z0 = c; r = random.Random(seed); f1, f2 = r.uniform(0, 6), r.uniform(5, 9); half = lambda v: w * (.10 + .40 * min(1, v / .13) ** .7 if v < .13 else .5 - .055 * math.sin(min(1, (v - .13) / .4) * math.pi) + .05 * v)
        for sg in (1, -1): s.rings(cell, [[(x0 + half(v) * u, y0 + sg * (.036 * math.sqrt(max(0, 1 - u * u * .96)) * (.6 + .7 * v) + .012 * v * math.sin(u * f2 + f1 + sg)), z0 - h * v - .03 * u * u * (v < .1)) for u in np.linspace(-1, 1, 15)] for v in (0, .05, .13, .28, .45, .62, .8, 1.0)], closed=False, flip=sg < 0)
        for sg in (-1, 1):      # 소매
            q = [(x0 + sg * w * .42, y0, z0 - h * .10), (x0 + sg * w * .56, y0 + .01, z0 - h * .30), (x0 + sg * w * .58, y0 + .02 * r.uniform(-1, 1), z0 - h * (.78 if long else .52))]; s.tube(cell, q, [.062, .055, .045], 9)
        s.tube("chrome", [(x0 - w * .3, y0, z0 - .035), (x0, y0, z0 + .015), (x0 + w * .3, y0, z0 - .035)], .004, 5); s.tube("chrome", [(x0, y0, z0 + .01), (x0, y0, z0 + .07), (x0 + .02, y0, z0 + .10), (x0 + .035, y0, z0 + .085)], .004, 5)


def shade(v, tris, n=20, far=1.1):
    """점마다 주변이 얼마나 막혔는지(0~1). 물건 틈이 어두워져 붙어 보인다."""
    bvh = BVHTree.FromPolygons([Vector(p) for p in v], tris); N = np.zeros_like(v); T = np.array(tris); fn = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); [np.add.at(N, T[:, k], fn) for k in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); out = np.ones(len(v)); ga = math.pi * (3 - 5 ** .5)
    D = [Vector((math.cos(k * ga) * math.sqrt((k + .5) / n), math.sin(k * ga) * math.sqrt((k + .5) / n), math.sqrt(1 - (k + .5) / n))) for k in range(n)]
    for i, (p, q) in enumerate(zip(v, N)):
        q = Vector(q)
        if q.length < .5: continue
        R = Vector((0, 0, 1)).rotation_difference(q).to_matrix(); o = Vector(p) + q * .004; a = 0
        for d in D:
            w = R @ d
            h = bvh.ray_cast(o, w, far)
            if h[0]: a += 1 - h[3] / far
            elif w.z < 0 and o.z + w.z * far < 0: a += .7
        out[i] = 1 - a / n
    return out


# ───────── 물건 ─────────
def stall(A, kind):
    r = random.Random(kind + "n"); s = G(A); W = 1.7; tp, cl = "tarp_" + kind, "cloth_" + kind
    for x, h in ((-1.1, 2.75), (.95, 2.35)):      # 뼈대와 발판·죔쇠
        for y in (-W, W): s.tube("steel", [(x, y, 0), (x, y, h)], .026, 10); s.lathe("dark", (x, y, 0), [(.06, 0), (.06, .02), (.03, .03)], 10); s.lathe("dark", (x, y, 1.0), [(.036, -.03), (.036, .03)], 8); s.lathe("dark", (x, y, h - .04), [(.036, -.03), (.036, .03)], 8)
        s.tube("steel", [(x, -W, h), (x, W, h)], .022, 8)
    for y in (-W, W): s.tube("steel", [(-1.1, y, 2.75), (.95, y, 2.35)], .022, 8); s.tube("steel", [(-1.1, y, 1.0), (.95, y, 1.0)], .018, 8)
    top = lambda v, u: (-1.25 + 2.75 * u, -W - .12 + (2 * W + .24) * v, 2.81 - .46 * u - .07 * math.sin(math.pi * v * 3) ** 2 * (.3 + math.sin(math.pi * u)) + .008 * math.sin(v * 41 + u * 9)); s.sheet(tp, top, 36, 10, cl, .012)
    hem = lambda v, u: (1.5 + .02 * math.sin(v * 50) * u, -W - .12 + (2 * W + .24) * v, 2.345 - .07 * math.sin(math.pi * v * 3) ** 2 * .3 - u * (.24 + .08 * abs(math.sin(math.pi * v * 12)))); s.sheet(tp, hem, 72, 3, cl, .012, up=(1, 0, 0))
    s.sheet(cl, lambda v, u: (-1.19 + .03 * math.sin(v * 23 + 2 * math.sin(u * 5)) * (.3 + .7 * (1 - u)), -1.66 + 3.32 * v, .18 + 2.42 * u), 40, 8, cl, .012, up=(1, 0, 0))
    for y, z, c, w, h in ((.95, 1.55, "bill0", .17, .21), (.55, 1.50, "bill2", .16, .20), (-.75, 1.62, "bill1", .18, .22), (-.05, .62, "carton0", .22, .16)): s.quad(c, (-1.255, y, z), (0, -w, .01), (0, 0, h))      # 길 뒤쪽에서 보이는 천막 등판에 붙은 벽보
    # 판매대
    s.box("wood", (.35, 0, .50), (.73, 3.2, .88), .01); s.box("steel", (.38, 0, .965), (.90, 3.36, .045), .01); s.box("dark", (.735, 0, .915), (.03, 3.24, .05), .006); s.box("dark", (.735, 0, .09), (.03, 3.24, .06), .006); [s.box("dark", (.735, y, .5), (.03, .045, .80), .006) for y in (-1.6, 1.6)]
    for i, y in enumerate((-1.15, .25, 1.2)): s.quad(f"bill{(i + len(kind)) % 3}", (.727 + .003, y, .52 + .04 * (i % 2)), (0, .13, .012 * (i - 1)), (0, 0, .165))
    # 뒤 선반
    for z in (1.15, 1.62): s.box("dark", (-1.0, 0, z), (.34, 3.1, .03), .006); s.box("steel", (-.835, 0, z + .025), (.008, 3.1, .02), .002); [s.box("steel", (-1.0, y, z - .06), (.30, .02, .10), .004) for y in (-1.45, 0, 1.45)]
    y = -1.45
    while y < 1.42:
        for z in (1.166, 1.636):
            q = r.random()
            if q < .38: [s.lathe(f"can{r.randrange(6)}", (-.93 - .11 * (k % 2), y + .035 + .078 * (k // 2), z), [(.029, 0), (.033, .008), (.033, .105), (.026, .118)], 10, uvs=(1, 1)) for k in range(5)]
            elif q < .66: h = r.uniform(.14, .24); s.box(r.choice(("carton0", "carton1", "crate")), (-1.0, y + .12, z + h / 2), (.24, .22, h), .006, rot=r.uniform(-.12, .12))
            elif q < .84: s.lathe(r.choice(("fruit1", "fruit2", "cream")), (-.98, y + .1, z), [(.05, 0), (.062, .02), (.062, .15), (.04, .17)], 12); s.lathe("dark", (-.98, y + .1, z + .17), [(.045, 0), (.045, .025)], 12)
            else: [s.box(f"knit{r.randrange(4)}" if kind == "wear" else r.choice(("cream", "navy", "plum")), (-1.0, y + .12, z + .025 + k * .045), (.24, .21, .042), .012, rot=r.uniform(-.06, .06)) for k in range(3)]
        y += .255
    # 전등: 갓·알전구·줄
    ln = [(.35, -1.55 + 3.1 * k / 24, 2.50 - .05 * abs(math.sin(math.pi * k / 6))) for k in range(25)]; s.tube("black", ln, .007, 5, False)
    for y in (-1.15, -.4, .4, 1.15): s.tube("black", [(.35, y, 2.47), (.35, y, 2.04)], .005, 5, False); s.lathe("dark", (.35, y, 1.88), [(.105, 0), (.07, .09), (.03, .14), (.022, .19)], 16, (False, True)); s.lathe("cream", (.35, y, 1.881), [(.022, .15), (.066, .086), (.100, 0)], 16, (False, False)); s.ball("glow", (.35, y, 1.905), .040, 10)
    s.box("dark", (1.52, 0, 2.62), (.09, 2.56, .46), .014, sides={"+x": "dark"}); s.quad("sign_" + kind, (1.568, 0, 2.62), (0, 1.24, 0), (0, 0, .20)); [s.tube("dark", [(1.5, y, 2.34), (1.52, y, 2.44)], .014, 6) for y in (-1.0, 1.0)]
    for i, y in enumerate((-1.35, -.55, .2, .95)): k = {"food": 0, "parts": 2, "wear": 4}[kind] + i % 2; s.quad(f"tag{k}", (.842, y, 1.02), (0, .075, 0), (-.02, 0, .055)); s.quad(f"tag{k}", (.834, y, 1.02), (0, -.075, 0), (-.02, 0, .055))
    if kind == "food":
        for y in (-1.1, -.45):
            s.lathe("steel", (.35, y, .99), [(.245, 0), (.26, .02), (.26, .26), (.272, .268), (.272, .285), (.250, .285), (.246, .24)], 26, (True, False)); s.lathe("soup", (.35, y, 1.232), [(.247, 0), (.246, .001)], 26, (False, True)); [s.tube("dark", [(.35, y + sg * .262, 1.16), (.35 + .0, y + sg * .31, 1.18), (.35 + .08, y + sg * .31, 1.18), (.35 + .08, y + sg * .25, 1.16)], .010, 6) for sg in (-1, 1)]
            s.tube("steel", [(.30, y + .05, 1.22), (.12, y + .12, 1.52)], .008, 6)
        s.box("dark", (.40, .45, 1.03), (.52, .82, .10), .01, sides={"+z": "grill"})
        for k in range(9):
            yy = .10 + k * .087; s.tube("cream", [(.14, yy, 1.100), (.70, yy, 1.118)], .004, 5)
            for j in range(4): s.ball(("fruit2", "skin", "fruit0")[(k + j) % 3], (.28 + j * .085, yy, 1.108 + j * .003), .031, 8)
        for a in range(3):
            for b in range(4): [s.ball(f"fruit{r.randrange(3)}", (.15 + a * .13 + r.uniform(-.01, .01), 1.10 + b * .13, 1.045 + c * .085), .058, 9) for c in range(2 if a < 2 else 1)]
        s.box("crate", (.30, 1.30, 1.02), (.48, .62, .05), .006)
        for k in range(4): s.lathe("cream", (.70, -.12 + .0 * k, .99 + k * .028), [(.045, 0), (.08, .05), (.083, .06)], 14, (True, False))
        s.lathe("plum", (.70, .06 - .0, .99), [(.032, 0), (.036, .11)], 10, (True, False)); [s.tube("cream", [(.70 + r.uniform(-.015, .015), .06 + r.uniform(-.015, .015), 1.0), (.70 + r.uniform(-.05, .05), .06 + r.uniform(-.05, .05), 1.20)], .0035, 4) for _ in range(6)]
        for y in (-1.2, -.6, 0, .6, 1.2): s.lathe("plum", (1.35, y, .42), [(.165, 0), (.175, .015), (.175, .045), (.15, .062)], 20); s.lathe("chrome", (1.35, y, .40), [(.172, 0), (.172, .02)], 20); s.tube("steel", [(1.35, y, .02), (1.35, y, .41)], .022, 10); s.lathe("dark", (1.35, y, 0), [(.15, 0), (.13, .018), (.03, .03)], 16)
        s.lathe("cream", (-.35, -1.35, 0), [(.15, 0), (.15, .42), (.10, .5), (.03, .52)], 16)
    elif kind == "parts":
        for k in range(16):
            x, y = r.uniform(.12, .62), -1.45 + k * .19; q = r.random()
            if q < .35: s.box("pcb", (x, y, .998), (.18, .15, .012), .002, rot=r.uniform(-.5, .5)); s.box("black", (x, y, 1.012), (.05, .05, .02), .003); s.lathe("chrome", (x + .05, y + .03, 1.0), [(.012, 0), (.012, .035)], 8)
            elif q < .6: n = 14; s.tube("black" if k % 2 else "plum", [(x + (.055 + .006 * (j // n)) * math.cos(2 * math.pi * j / n), y + (.055 + .006 * (j // n)) * math.sin(2 * math.pi * j / n), 1.0 + .008 * j / n) for j in range(n * 3)], .007, 5)
            elif q < .8: s.box(r.choice(("dark", "steel", "navy")), (x, y, 1.03), (.17, .11, .09), .012, rot=r.uniform(-.4, .4)); s.lathe("chrome", (x, y, 1.075), [(.028, 0), (.028, .012), (.015, .014)], 12)
            else: s.lathe("steel", (x, y, .99), [(.05, 0), (.05, .02), (.02, .022), (.02, .06), (.035, .062), (.035, .085)], 14)
        for i, y in enumerate((-1.1, .1, 1.0)): s.box("black", (-.02, y, 1.30), (.05, .56, .42), .014); s.quad(f"scr{i}", (.0062, y, 1.305), (0, .255, 0), (0, 0, .185)); s.tube("dark", [(-.02, y, .99), (-.02, y, 1.1)], .02, 8); s.box("dark", (-.02, y, .995), (.16, .24, .012), .004); s.box("glow_c", (.006, y + .22, 1.105), (.003, .012, .006), .001)
        s.box("dark", (.45, -.55, .998), (.16, .42, .022), .006); [s.box("cream", (.40 + a * .034, -.73 + b * .033, 1.014), (.026, .026, .012), .003) for a in range(4) for b in range(12)]
        for k in range(7):      # 매달린 의수: 소켓·팔꿈치·손가락
            y = -1.3 + k * .43; zt = r.uniform(1.95, 2.05); c = "skin" if k % 3 else "steel"; s.tube("black", [(-.80, y, 2.62), (-.80, y, zt + .17)], .004, 4, False); s.lathe("dark", (-.80, y, zt + .10), [(.045, 0), (.05, .05), (.045, .07)], 12); s.lathe(c, (-.80, y, zt - .18), [(.030, 0), (.034, .06), (.043, .18), (.046, .28)], 14); s.lathe("chrome", (-.80, y, zt - .20), [(.024, 0), (.030, .02)], 12); s.box(c, (-.80, y, zt - .245), (.034, .078, .09), .012); [s.tube(c, [(-.80, y - .03 + j * .02, zt - .29), (-.795, y - .032 + j * .021, zt - .33), (-.78, y - .032 + j * .021, zt - .365)], [.0095, .009, .007], 6) for j in range(4)]; s.tube(c, [(-.80, y + .04, zt - .24), (-.79, y + .065, zt - .27), (-.78, y + .068, zt - .30)], [.011, .010, .008], 6)
    else:
        for x in (.95, -.35):
            s.tube("steel", [(x, -1.62, 2.30), (x, 1.62, 2.30)], .014, 8)
            for k in range(12): s.cloth(r.choice(("knit0", "knit1", "knit2", "knit3", "denim", "leather")), (x, -1.5 + k * .27, 2.20), r.uniform(.40, .47), r.uniform(.62, .82), k * 7 + x, r.random() < .6)
        for k in range(8):
            y = -1.4 + k * .4
            if k % 3 == 1: s.lathe(f"knit{k % 4}", (.38, y, .99), [(.115, 0), (.12, .03), (.105, .10), (.06, .15), (.015, .165)], 18); s.sheet("leather", lambda u, v: (.38 + (.11 + .09 * v) * math.cos((u - .5) * 2.2), y + (.11 + .06 * v) * math.sin((u - .5) * 2.2), 1.005 - .012 * v), 10, 2, "leather", .005)
            elif k % 3 == 2: s.box("leather", (.38, y, 1.12), (.17, .30, .25), .035, taper=.86); s.tube("leather", [(.38, y - .09, 1.22), (.38, y - .07, 1.34), (.38, y + .07, 1.34), (.38, y + .09, 1.22)], .010, 6); s.box("chrome", (.468, y, 1.16), (.008, .05, .035), .003)
            else: [s.box(f"knit{(k + j) % 4}" if j % 2 else "denim", (.38 + r.uniform(-.01, .01), y, 1.01 + j * .048), (.32, .27, .045), .016, rot=r.uniform(-.05, .05)) for j in range(5)]
    for i, (x, y) in enumerate(((1.1, -W - .3), (-.4, W + .4), (1.0, W + .35))): h = r.uniform(.3, .42); s.box("crate", (x, y, h / 2), (.5, .42, h), .012); s.box(f"carton{i % 2}", (x + .03, y, h + .15), (.40, .36, .29), .006, rot=.2)
    return s


def moto(A):
    s = G(A); R = .33; C = "plum"
    for x, w in ((.72, .055), (-.70, .075)):
        n = 40; s.rings("rubber", [[(x + (R + d) * math.cos(a), w * q, R + (R + d) * math.sin(a)) for q, d in ((-.7, -.085), (-1, -.05), (-.8, -.012), (-.3, 0), (.3, 0), (.8, -.012), (1, -.05), (.7, -.085))] for a in [2 * math.pi * k / n for k in range(n + 1)]], closed=False)
        for sg in (-1, 1): s.lathe("chrome", (x, sg * w * .62, R), [(R - .085, -.008), (R - .072, -.008), (R - .072, .008), (R - .085, .008), (R - .085, -.008)], 36, (False, False), ax="y")
        for k in range(9): a = 2 * math.pi * k / 9; s.tube("dark", [(x + .04 * math.cos(a), 0, R + .04 * math.sin(a)), (x + (R - .08) * math.cos(a + .18), 0, R + (R - .08) * math.sin(a + .18))], [.018, .011], 6)
        s.lathe("steel", (x, 0, R), [(.045, -.07), (.045, .07)], 14, ax="y"); s.lathe("steel", (x, w + .012, R), [(.12, -.003), (.12, .003)], 24, ax="y"); s.box("dark", (x - .10, w + .015, R + .06), (.07, .035, .09), .01)
        lo, hi = (.35, 2.3) if x > 0 else (.9, 2.6); s.sheet(C if x > 0 else "black", lambda u, v: (x + (R + .035) * math.cos(lo + (hi - lo) * v), (2 * u - 1) * (w + .012), R + (R + .035) * math.sin(lo + (hi - lo) * v) - .02 * (2 * u - 1) ** 2), 4, 11, "black", .005, up=(0, 0, 1))
    ell = lambda x, z, a, b, e=2.6: [(x, a * math.copysign(abs(math.cos(t)) ** (2 / e), math.cos(t)), z + b * math.copysign(abs(math.sin(t)) ** (2 / e), math.sin(t))) for t in [2 * math.pi * k / 18 for k in range(18)]]
    s.rings(C, [ell(-.20, .80, .07, .05), ell(-.12, .82, .11, .09), ell(.05, .85, .155, .125), ell(.22, .86, .165, .125), ell(.34, .85, .13, .10), ell(.41, .84, .06, .05)], cap=(True, True)); s.lathe("chrome", (.14, 0, .972), [(.035, 0), (.035, .014), (.02, .018)], 14)
    s.rings("leather", [ell(-.86, .905, .05, .025), ell(-.74, .885, .10, .045), ell(-.50, .845, .125, .055), ell(-.28, .82, .10, .05), ell(-.16, .83, .06, .03)], cap=(True, True)); s.rings(C, [ell(-.98, .90, .03, .02), ell(-.86, .86, .075, .055), ell(-.60, .77, .10, .06), ell(-.36, .73, .09, .06)], cap=(True, True))
    s.box("dark", (.02, 0, .44), (.40, .26, .26), .03)
    for k in range(7): s.box("steel", (.10, 0, .56 + k * .022), (.19, .25, .010), .003)
    s.lathe("steel", (-.06, 0, .42), [(.105, -.17), (.115, -.14), (.115, .14), (.105, .17)], 20, ax="y"); s.lathe("dark", (.14, 0, .38), [(.06, -.155), (.06, .155)], 16, ax="y")
    for sg in (-1, 1):
        s.tube("dark", [(.40, sg * .05, .80), (.10, sg * .15, .74), (-.22, sg * .13, .62), (-.30, sg * .11, .40)], .022, 8); s.tube("chrome", [(.72, sg * .085, .33), (.60, sg * .085, .72)], .024, 10); s.tube("dark", [(.61, sg * .085, .68), (.49, sg * .085, 1.02)], .031, 10); s.tube("steel", [(-.70, sg * .11, .33), (-.25, sg * .11, .46)], .026, 8); s.tube("chrome", [(-.55, sg * .12, .40), (-.45, sg * .12, .70)], .022, 8)
        s.tube("dark", [(.50, sg * .06, 1.02), (.47, sg * .20, 1.06), (.40, sg * .37, 1.04)], .013, 8); s.tube("rubber", [(.43, sg * .29, 1.05), (.395, sg * .40, 1.036)], .019, 10); s.tube("chrome", [(.47, sg * .27, 1.045), (.47, sg * .38, 1.02)], .005, 5); s.tube("dark", [(.46, sg * .24, 1.06), (.50, sg * .32, 1.20)], .006, 5); s.box("dark", (.505, sg * .335, 1.225), (.018, .12, .07), .008); s.box("chrome", (.4945, sg * .335, 1.225), (.003, .10, .054), .001); s.tube("dark", [(-.12, sg * .12, .30), (-.12, sg * .25, .30)], .013, 6)
        s.box("glow_c" if sg > 0 else "glow_c", (.60, sg * .15, .93), (.03, .035, .018), .004)
    s.lathe("dark", (.60, 0, .93), [(.05, -.09), (.085, -.02), (.09, .03), (.088, .055)], 20, ax="x"); s.lathe("glow", (.652, 0, .93), [(.078, 0), (.05, .012), (.001, .016)], 20, (False, True), ax="x"); s.box("dark", (.50, 0, 1.06), (.06, .15, .05), .012, tilt=-.4); s.box("scr1", (.474, 0, 1.075), (.004, .10, .035), .001, tilt=-.4)
    s.tube("chrome", [(.18, -.10, .52), (.26, -.15, .40), (.20, -.17, .26), (-.10, -.18, .25), (-.35, -.185, .30)], .023, 10); s.tube("chrome", [(-.34, -.19, .30), (-.40, -.19, .31), (-.78, -.20, .42), (-.82, -.20, .43)], [.03, .05, .054, .042], 14); s.lathe("black", (-.822, -.20, .43), [(.034, -.003), (.034, 0)], 12, ax="x")
    s.tube("dark", [(-.70, .095, .385), (-.08, .115, .52), (-.02, .115, .42), (-.08, .115, .34), (-.70, .095, .275), (-.76, .095, .33), (-.70, .095, .385)], .010, 5); s.lathe("steel", (-.70, .095, .33), [(.075, -.006), (.075, .006)], 20, ax="y")
    s.box("tail", (-.985, 0, .895), (.02, .11, .03), .004); s.box("dark", (-.98, 0, .74), (.012, .15, .20), .004, tilt=.25); s.box("cream", (-.985, 0, .70), (.008, .17, .10), .003, tilt=.25); s.tube("dark", [(-.05, .15, .30), (-.02, .24, .14), (-.10, .36, .01)], .012, 6); s.box("dark", (-.10, .36, .008), (.07, .04, .012), .003); return s


def vending(A):
    s = G(A); s.box("vside", (0, 0, .99), (.78, 1.15, 1.86), .02, sides={"+x": "dark", "-x": "dark", "+z": "dark"}); [s.lathe("dark", (x, y, 0), [(.035, 0), (.03, .07)], 10) for x in (-.3, .3) for y in (-.48, .48)]
    f = .39; y0, y1, z0, z1 = -.53, .29, .55, 1.72; yc, zc = (y0 + y1) / 2, (z0 + z1) / 2
    for c, d in (((f + .012, y0, zc), (.03, .03, z1 - z0 + .03)), ((f + .012, y1, zc), (.03, .03, z1 - z0 + .03)), ((f + .012, yc, z0), (.03, y1 - y0, .03)), ((f + .012, yc, z1), (.03, y1 - y0, .03))): s.box("steel", c, d, .006)
    s.quad("black", (f + .003, yc, zc), (0, (y1 - y0) / 2, 0), (0, 0, (z1 - z0) / 2)); r = random.Random(4)
    for j in range(5):
        z = z0 + .03 + j * .23; s.box("steel", (f + .035, yc, z), (.07, y1 - y0 - .03, .010), .002); s.box("glow", (f + .068, yc, z + .001), (.006, y1 - y0 - .04, .012), .002); s.box("glow_c", (f + .012, yc, z + .205), (.012, y1 - y0 - .06, .006), .001)
        for k in range(8):
            y = y0 + .065 + k * .098; c = f"can{(j * 2 + k // 2) % 6}"
            if j % 2: s.lathe(c, (f + .038, y, z + .006), [(.024, 0), (.029, .008), (.029, .125), (.012, .150), (.012, .168)], 12)
            else: s.lathe(c, (f + .038, y, z + .006), [(.026, 0), (.031, .008), (.031, .112), (.025, .122)], 12)
            s.box("cream", (f + .073, y, z - .006), (.002, .04, .014), .0005)
    s.box("dark", (f + .008, .435, 1.15), (.03, .22, 1.20), .008); s.quad("keypad", (f + .0245, .435, 1.42), (0, .075, 0), (0, 0, .105)); s.box("black", (f + .026, .435, 1.22), (.01, .10, .03), .003); s.box("chrome", (f + .028, .40, 1.11), (.012, .012, .05), .003); s.lathe("chrome", (f + .02, .47, 1.11), [(.018, 0), (.018, .014)], 12, ax="x"); s.box("glow_p", (f + .026, .435, 1.265), (.004, .10, .006), .001); s.quad("bill1", (f + .0245, .435, .80), (0, .07, 0), (0, 0, .09))
    s.box("black", (f + .006, yc, .34), (.02, .74, .24), .01); s.box("steel", (f + .022, yc, .36), (.014, .66, .16), .01, tilt=.08); s.box("dark", (f + .034, yc, .30), (.02, .30, .016), .004); s.box("dark", (f + .01, 0, 1.845), (.05, 1.13, .16), .01); s.quad("vtop", (f + .037, 0, 1.845), (0, .54, 0), (0, 0, .066)); [s.box("black", (f + .004, .1 * k - .2, .14), (.012, .07, .012), .002) for k in range(6)]; return s


def kiosk(A):
    s = G(A); s.box("dark", (0, 0, .53), (.52, .72, 1.02), .02); s.box("steel", (0, 0, .03), (.62, .82, .05), .01); s.box("navy", (.05, 0, 1.55), (.40, .85, 1.0), .03); s.box("black", (.252, 0, 1.60), (.02, .74, .84), .012); s.quad("map", (.2632, 0, 1.60), (0, .25, 0), (0, 0, .375)); [s.box("glow_c", (.262, sg * .33, 1.60), (.004, .012, .70), .001) for sg in (-1, 1)]
    s.box("dark", (.30, 0, 1.08), (.20, .60, .05), .012, tilt=.18); s.box("black", (.33, .18, 1.112), (.09, .13, .025), .006, tilt=.18); s.box("glow_p", (.342, .18, 1.127), (.03, .08, .003), .001, tilt=.18); s.quad("keypad", (.318, -.12, 1.1085), (0, .075, 0), (-.055, 0, .010)); s.box("dark", (0, 0, 2.11), (.70, .95, .10), .02); s.box("glow_c", (.33, 0, 2.105), (.05, .82, .035), .006); s.lathe("black", (.24, 0, 2.055), [(.001, -.05), (.035, -.035), (.045, 0)], 14)
    [s.box("black", (.262, 0, .30 + k * .035), (.006, .42, .014), .002) for k in range(8)]; s.quad("bill0", (.2625, .14, .80), (0, .095, .008), (0, 0, .12)); s.quad("bill2", (.2632, -.12, .77), (0, .09, -.006), (0, 0, .115)); s.tube("dark", [(-.10, .2, 2.16), (-.10, .2, 2.62)], .012, 8); s.lathe("dark", (-.10, .2, 2.62), [(.03, 0), (.03, .05), (.01, .07)], 10); [s.box("steel", (.0, sg * .366, .55), (.34, .008, .80), .003) for sg in (-1, 1)]; [s.quad("bill1", (.06, sg * .4305, 1.5), (-sg * .13 * 1, 0, 0), (0, 0, .165)) for sg in (-1, 1)]; return s


def dumpster(A):
    s = G(A); n = 24
    s.box("bin", (0, 0, .70), (1.16, 1.96, .94), .02, sides={"+z": "black"}); s.box("navy", (.0, 0, 1.17), (1.24, 2.04, .06), .012); s.box("dark", (0, 0, .22), (1.20, 2.0, .05), .01)
    for sg in (-1, 1):
        for y in (-.92, -.46, 0, .46, .92): s.box("navy", (sg * .595, y, .70), (.04, .06, .88), .012)
        for x in (-.35, 0, .35): s.box("navy", (x, sg * .99, .70), (.06, .04, .88), .012)
        s.tube("steel", [(.20, sg * 1.00, .95), (.20, sg * 1.09, .95), (-.20, sg * 1.09, .95), (-.20, sg * 1.00, .95)], .018, 8); s.box("dark", (0, sg * 1.01, .80), (.50, .05, .10), .01)
    for k, (yy, op) in enumerate(((-.51, 0.0), (.51, .22))):      # 뚜껑 두 장, 하나는 봉투가 끼어 조금 열렸다
        M = lambda x, y, z: (-.56 + (x + .56) * math.cos(op) - z * math.sin(op), y, 1.215 + (x + .56) * math.sin(op) + z * math.cos(op)); f = lambda u, v: M(-.60 + 1.22 * v, yy - .49 + .98 * u, .035 * math.sin(math.pi * min(1, v * 1.1)) + .012 * (math.sin(u * 2 * math.pi * 5) > 0)); s.sheet("black", f, 40, 8, "black", .02); s.sheet("black", lambda u, v: M(.62, yy - .49 + .98 * u, .0 - .04 * v), 10, 1, up=(1, 0, 0)); s.tube("dark", [M(.60, yy - .12, .03), M(.66, yy - .10, .03), M(.66, yy + .10, .03), M(.60, yy + .12, .03)], .010, 6)
    for i, (x, y, q) in enumerate(((.38, .30, .19), (.30, .68, .21), (.42, .55, .15))): s.rings("bag", [[(x + q * rr * (1 + .10 * math.sin(a * 5 + i + k)) * math.cos(a), y + q * rr * (1 + .10 * math.sin(a * 4 + i * 2 + k)) * math.sin(a), 1.17 + q * h) for a in [2 * math.pi * j / 16 for j in range(16)]] for k, (rr, h) in enumerate(((.8, 0), (1, .3), (.9, .75), (.5, 1.05), (.12, 1.18), (.16, 1.32)))], cap=(False, True))
    for x in (-.45, .45):
        for y in (-.8, .8): s.lathe("rubber", (x, y, .09), [(.055, -.025), (.09, -.02), (.09, .02), (.055, .025)], 16, ax="y"); s.box("steel", (x, y, .16), (.09, .075, .08), .008)
    s.quad("bill0", (.6005, -.70, .82), (0, .10, .01), (0, 0, .125)); s.quad("bill2", (.6005, -.23, .76), (0, .10, -.008), (0, 0, .125)); return s


def bags(A, seed):
    """쓰레기 봉투 더미와 상자. 자리와 크기는 원형(nv_props.bags)과 같은 난수 순서로 뽑는다."""
    r = random.Random(seed); s = G(A); n, m = 30, 15
    for i in range(4):
        x, y, q = r.uniform(-.6, .6), r.uniform(-.35, .35), r.uniform(.26, .40); cell = {"trash": "bag_k", "cl_grey": "bag_g", "bin_b": "bag_b"}[r.choice(("trash", "trash", "cl_grey", "bin_b"))]; R = []
        for j in range(m):
            v = j / (m - 1); h = v * q * 1.62; w = (.70 + .36 * math.sin(min(1, v / .42) * math.pi / 2)) if v < .42 else 1.06 * max(0, math.cos((v - .42) / .58 * math.pi / 2)) ** .72 + .07; up = max(0, (v - .45) / .55); ring = []
            for k in range(n):
                a = 2 * math.pi * k / n; f = .075 * math.sin(3 * a + j * .35 + seed + i) + .05 * math.sin(5 * a - j * .5 + i * 2) + .035 * math.sin(9 * a + j * 1.3 + seed) * (1 - up) + .16 * up * abs(math.sin(5.5 * a + i)) * (1 if v < .98 else 0); w2 = q * w * (1 + f - .08 * up); ring.append((x + w2 * math.cos(a), y + w2 * math.sin(a), max(.002, h + .035 * q * math.sin(4 * a + j + i) * (0 < j < m - 1))))
            R.append(ring)
        s.rings(cell, R, cap=(True, False)); z = q * 1.62
        s.lathe(cell, (x, y, z - .015), [(.030, 0), (.040, .012), (.032, .026)], 12, (False, False))      # 묶은 매듭과 귀
        for sg in (-1, 1): a0 = seed + i * 2 + (sg > 0) * 2.6; s.rings(cell, [[(x + math.cos(a0) * (.01 + l) - math.sin(a0) * u * wd, y + math.sin(a0) * (.01 + l) + math.cos(a0) * u * wd, z + .0205 + l * (1.25 - .9 * l / .14) + .014 * math.cos(u * 3)) for u in (-1, -.5, 0, .5, 1)] for l, wd in ((0, .018), (.05, .040), (.10, .055), (.14, .034))], closed=False, flip=True); s.rings(cell, [[(x + math.cos(a0) * (.01 + l) - math.sin(a0) * u * wd, y + math.sin(a0) * (.01 + l) + math.cos(a0) * u * wd, z + .019 + l * (1.25 - .9 * l / .14) + .014 * math.cos(u * 3)) for u in (-1, -.5, 0, .5, 1)] for l, wd in ((0, .018), (.05, .040), (.10, .055), (.14, .034))], closed=False)
    for i in range(2):
        h = r.uniform(.25, .5); x, y = r.uniform(-.8, .8), r.uniform(-.4, .4); w, d = r.uniform(.3, .6), r.uniform(.3, .5); ro = r.uniform(0, 3); c, e = math.cos(ro), math.sin(ro); s.box(f"carton{i}", (x, y, h / 2), (w, d, h), .006, rot=ro)
        for sg in (-1, 1): s.box("carton1", (x + c * sg * (w / 2 + .05), y + e * sg * (w / 2 + .05), h - .012), (.11, d * .96, .006), .001, rot=ro, tilt=sg * .5)      # 벌어진 뚜껑
    return s


def barrier(A):
    s = G(A); pf = ((-.30, 0), (-.295, .10), (-.27, .17), (-.13, .33), (-.105, .45), (-.09, .79), (-.075, .82), (.075, .82), (.09, .79), (.105, .45), (.13, .33), (.27, .17), (.295, .10), (.30, 0)); xs = [-1.2, -1.185] + [-1.185 + 2.37 * k / 10 for k in range(1, 10)] + [1.185, 1.2]
    rows = [[(x, y * (.985 if abs(x) > 1.19 else 1) + .004 * math.sin(x * 9 + z * 20), z * (.99 if abs(x) > 1.19 else 1)) for y, z in pf] for x in xs]; s.rings("conc", rows, closed=False, uvs=(1, 1), flip=True)
    for x, fl in ((-1.2, False), (1.2, True)): q = [(x, y * .985, z * .99) for y, z in pf]; s.add(q, [(list(range(len(q)))[::-1 if fl else 1], [(.5 + y, z) for y, z in pf][::-1 if fl else 1])], "conc")
    for sg in (-1, 1):
        s.box("plate", (0, sg * .108, .62), (2.28, .012, .20), .003); [s.lathe("steel", (x, sg * .116, z), [(.012, -.004), (.012, .004), (.006, .007)][::sg] if sg > 0 else [(.006, -.007), (.012, -.004), (.012, .004)], 8, ax="y") for x in (-1.08, -.36, .36, 1.08) for z in (.55, .69)]
        for x in (-.7, .7): s.box("black", (x, sg * .28, .06), (.26, .10, .07), .01)      # 물 빠지는 홈
    for x in (-.55, .55): s.tube("dark", [(x, -.05, .82), (x, -.05, .90), (x, .05, .90), (x, .05, .82)], .012, 8)      # 매달아 옮기는 고리
    s.lathe("dark", (.9, 0, .82), [(.05, 0), (.05, .02), (.022, .03), (.022, .14)], 12); s.lathe("dark", (.9, 0, .96), [(.045, 0), (.07, .02), (.07, .035)], 16); s.lathe("glow_v", (.9, 0, .995), [(.055, 0), (.060, .02), (.058, .08), (.040, .115), (.012, .125)], 16); [s.tube("dark", [(.9 + .066 * math.cos(a), .066 * math.sin(a), .995), (.9 + .066 * math.cos(a), .066 * math.sin(a), 1.08), (.9, 0, 1.135)], .005, 5) for a in (0, 1.57, 3.14, 4.71)]; return s


def cone(A):
    s = G(A); s.box("rubber", (0, 0, .018), (.38, .38, .034), .010); [s.box("rubber", (sx * .15, sy * .15, .038), (.05, .05, .012), .004) for sx in (-1, 1) for sy in (-1, 1)]; R = lambda z: .152 - (z - .034) / .686 * .122
    for c, a, b in (("cone", .034, .26), ("band", .26, .42), ("cone", .42, .50), ("band", .50, .59), ("cone", .59, .72)): e = .0025 if c == "band" else 0; s.lathe(c, (0, 0, 0), [(R(a) + e, a), (R((a + b) / 2) + e, (a + b) / 2), (R(b) + e, b)], 24, (False, False))
    s.lathe("rubber", (0, 0, .034), [(.166, 0), (.160, .010), (R(.05), .018)], 24, (False, False)); s.lathe("cone", (0, 0, .72), [(R(.72), 0), (.028, .006), (.018, .006), (.016, -.05)], 18, (False, False)); return s


def hydrant(A):
    s = G(A); s.lathe("steel", (0, 0, 0), [(.185, 0), (.185, .035), (.165, .045), (.12, .05)], 20); [s.lathe("chrome", (.155 * math.cos(a), .155 * math.sin(a), .042), [(.016, 0), (.016, .014), (.008, .02)], 6) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]
    s.lathe("castiron", (0, 0, .05), [(.118, 0), (.105, .03), (.105, .30), (.125, .33), (.125, .50), (.108, .54), (.108, .56), (.138, .565), (.138, .59), (.125, .60), (.115, .64), (.085, .68), (.040, .705)], 22, (False, True)); s.lathe("steel", (0, 0, .755), [(.030, 0), (.030, .035), (.020, .040)], 5)
    for sg in (-1, 1): s.lathe("castiron", (0, 0, .46), [(q, h * sg) for q, h in ((.055, .10), (.055, .155), (.070, .16), (.070, .20), (.050, .205), (.050, .215))][::sg], 14, ax="y"); s.lathe("steel", (0, 0, .46), [(.022, sg * .215), (.022, sg * .235)][::sg], 5, ax="y"); s.tube("steel", [(.06, sg * .19, .44), (.10, sg * .17, .38), (.112, sg * .11, .33)], .005, 5)
    s.lathe("castiron", (0, 0, .42), [(.070, .10), (.070, .145), (.088, .15), (.088, .19), (.060, .20)], 16, ax="x"); s.lathe("steel", (0, 0, .42), [(.024, .20), (.024, .222)], 5, ax="x"); s.quad("bill1", (.1085, 0, .24), (0, .04, 0), (0, 0, .05)); return s


def bench(A):
    s = G(A)
    for k, x in enumerate((-.155, -.052, .052, .155)): s.box("slat", (x, 0, .452 + .004 * (k % 2)), (.092, 1.9, .034), .008, sides={"+z": "slat_v", "-z": "slat_v"})
    for z, x in ((.60, -.232), (.70, -.246), (.80, -.260)): s.box("slat", (x, 0, z), (.028, 1.9, .080), .008, tilt=-.14)
    for y in (-.78, 0, .78):
        s.tube("dark", [(.20, y, .02), (.19, y, .30), (.17, y, .425), (-.17, y, .425), (-.205, y, .47), (-.285, y, .86)], .017, 8); s.tube("dark", [(-.10, y, .425), (-.21, y, .02)], .017, 8); [s.lathe("steel", (x, y, 0), [(.040, 0), (.040, .014), (.02, .022)], 12) for x in (.20, -.21)]
        [s.lathe("chrome", (x, y, .473), [(.009, 0), (.009, .003), (.004, .005)], 8) for x in (-.155, -.052, .052, .155)]
    for y in (-.93, .93): s.tube("dark", [(.17, y * .84, .425), (.20, y * .84, .60), (.17, y * .84, .655), (-.18, y * .84, .665), (-.235, y * .84, .66)], .015, 8)
    s.quad("bill0", (.02, .5, .4755), (.05, .02, 0), (-.02, .06, 0)); return s


def powerbox(A):
    s = G(A); s.box("conc", (0, 0, .04), (.68, 1.40, .09), .012); s.box("navy", (0, 0, .79), (.6, 1.3, 1.42), .014); s.box("dark", (.01, 0, 1.53), (.70, 1.40, .055), .012, tilt=.02)
    for y in (-.325, .325): s.box("navy", (.304, y, .79), (.018, .62, 1.32), .006, sides={"+x": "pbox"}); [s.box("steel", (.305, y + (.30 if y > 0 else -.30), z), (.03, .025, .09), .005) for z in (.32, .79, 1.26)]
    s.box("steel", (.325, .06, .86), (.022, .045, .17), .006); s.tube("chrome", [(.335, .06, .82), (.360, .06, .82), (.360, .06, .92)], .008, 8); s.lathe("dark", (0, .06, .74), [(.016, .335), (.016, .345)], 8, ax="x")
    s.box("black", (.314, -.35, 1.31), (.012, .20, .10), .004); s.box("glow_p", (.322, -.40, 1.31), (.004, .025, .025), .001); s.box("glow_c", (.322, -.35, 1.31), (.004, .025, .025), .001); s.box("glow", (.322, -.30, 1.31), (.004, .025, .025), .001)
    for sg in (-1, 1): [s.box("black", (x, sg * .652, z), (.36, .008, .016), .002) for x in (0,) for z in (.32, .36, .40, .44, 1.20, 1.24, 1.28)]
    s.quad("bill2", (.3145, .36, .92), (0, .085, .010), (0, 0, .108)); s.quad("bill0", (.3145, -.12, .62), (0, .085, -.012), (0, 0, .108))
    for y, q in ((-.72, .05), (-.82, .03)): s.lathe("dark", (0, y, 0), [(q, 0), (q, 3.2)], 12); [s.lathe("steel", (0, y, z), [(q + .006, 0), (q + .010, .01), (q + .010, .05), (q + .006, .06)], 12, (False, False)) for z in (.5, 1.3, 2.1, 2.9)]
    s.tube("rubber", [(.03, -.72, 1.9), (.09, -.66, 1.75), (.05, -.60, 1.60), (0, -.55, 1.55)], .014, 8); return s


def bollard(A):
    s = G(A); s.lathe("steel", (0, 0, 0), [(.115, 0), (.115, .012), (.095, .022)], 20); [s.lathe("chrome", (.103 * math.cos(a), .103 * math.sin(a), .012), [(.010, 0), (.010, .010), (.005, .014)], 6) for a in (.8, 2.37, 3.94, 5.5)]
    s.lathe("dark", (0, 0, .02), [(.085, 0), (.085, .58), (.078, .585), (.078, .60)], 20, (False, False)); s.lathe("band", (0, 0, .62), [(.079, 0), (.0815, .004), (.0815, .096), (.079, .10)], 20, (False, False)); s.lathe("dark", (0, 0, .72), [(.078, 0), (.085, .008), (.085, .07), (.080, .105), (.062, .135), (.034, .152), (.004, .158)], 20, (False, True)); s.lathe("steel", (0, 0, .50), [(.084, 0), (.0885, .003), (.0885, .015), (.084, .018)], 20, (False, False));      # 빛나는 띠는 두지 않는다(네온은 건물에만)
    return s


def post(A):
    """가로등·신호등 기둥 아랫도리: 볼트 박은 받침, 점검문 달린 통, 조임띠, 덧붙은 전단과 뜯긴 테이프."""
    s = G(A); s.lathe("steel", (0, 0, 0), [(.255, 0), (.255, .020), (.20, .026)], 20, (True, False)); [(s.lathe("chrome", (.226 * math.cos(a), .226 * math.sin(a), .02), [(.020, 0), (.020, .018), (.010, .024)], 6), s.lathe("steel", (.226 * math.cos(a), .226 * math.sin(a), .04), [(.008, 0), (.008, .022)], 6)) for a in np.linspace(.39, 6.67, 9)[:-1]]
    s.lathe("post", (0, 0, .02), [(.195, 0), (.180, .05), (.180, 1.02), (.172, 1.06), (.132, 1.12)], 16, (False, False), uvs=(1, 1)); s.lathe("dark", (0, 0, 1.10), [(.128, 0), (.124, 2.0)], 16, (False, True))
    for z, q in ((1.135, .131), (2.34, .127), (2.98, .126)): s.lathe("steel", (0, 0, z), [(q, 0), (q + .010, .004), (q + .010, .046), (q, .05)], 16, (False, False)); s.box("steel", (0, q + .022, z + .025), (.030, .030, .034), .004); s.tube("chrome", [(-.026, q + .024, z + .025), (.026, q + .024, z + .025)], .005, 6)
    s.box("post", (.176, 0, .62), (.022, .150, .44), .006); s.box("black", (.1885, 0, .62), (.003, .128, .418), .001); s.box("post", (.190, 0, .62), (.006, .118, .408), .003); s.lathe("chrome", (0, .036, .62), [(.010, .190), (.010, .199), (.005, .202)], 8, ax="x"); [s.box("steel", (.186, -.074, z), (.014, .016, .05), .003) for z in (.48, .76)]; s.box("tag3", (.1945, -.008, .74), (.002, .070, .046), 0)
    def wrap(cell, a0, z, w, h, r, tilt=0.0):      # 둥근 기둥에 감겨 붙은 종이
        n = 6; f = lambda u, v: (r * math.cos(a0 + (u - .5) * w / r), r * math.sin(a0 + (u - .5) * w / r), z + (v - .5) * h + (u - .5) * tilt); P = [[f(i / n, j) for i in range(n + 1)] for j in (0, 1)]; s.rings(cell, P, closed=False)
    wrap("bill0", 1.2, 1.62, .15, .19, .1285, .02); wrap("bill2", 2.55, 1.70, .15, .19, .1285, -.015); wrap("bill1", 4.3, 1.58, .15, .19, .1285, .01); wrap("bill2", 5.7, 1.86, .13, .165, .1285, .03); wrap("bill1", 1.25, 1.84, .13, .165, .1283, -.03)
    for a0, z, h in ((3.4, 1.9, .10), (.3, 1.66, .16), (5.0, 1.85, .06)): wrap("cream", a0, z, .035, h, .1283, .01)
    wrap("bill0", 3.9, .82, .15, .19, .1815, .01); wrap("carton1", 2.2, .45, .16, .12, .1815, -.01); return s


def props(A): return {"post": post(A), "bags1": bags(A, 1), "bags2": bags(A, 2), "bags3": bags(A, 5), "barrier": barrier(A), "cone": cone(A), "hydrant": hydrant(A), "bench": bench(A), "powerbox": powerbox(A), "bollard": bollard(A), "stall_food": stall(A, "food"), "stall_parts": stall(A, "parts"), "stall_wear": stall(A, "wear"), "moto": moto(A), "vending": vending(A), "kiosk": kiosk(A), "dumpster": dumpster(A)}
