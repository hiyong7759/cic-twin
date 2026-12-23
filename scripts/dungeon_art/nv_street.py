"""거리 질감을 코드로 그린다 — 아스팔트·인도·콘크리트·건물 벽·가게 앞면·돌출 간판·LED 광고.

왜: 사용자 "전체적으로 맵을 개선해봐 사이버 펑크 2077을 벤치마킹해서"(2026-12-22). 벤치마킹에서 가져온 것은 도시를 짜는 방법이다:
    시대가 다른 건축 양식이 한 거리에 섞이고(궁핍한 콘크리트 → 알록달록한 상가 → 검은 군수 유리탑 → 흰·금빛 고급 건물),
    1층은 늘 가게가 채우고, 창은 네온이 아니라 방 안 불빛으로 켜지고, 광고가 벽을 덮는다.
    그 게임의 그림·상표·글꼴은 하나도 쓰지 않는다. 광고·상호는 모두 지어낸 말이다(CTY-02).
외부 이미지는 쓰지 않는다. 글자는 서버/맥에 깔린 글꼴로 그린다.
"""
import math, random, colorsys
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
from city_theme import NEON, two
from nv_textures import _font, MAG, CYA, ORA, BLU, VIO, WHT

F_BLACK = _font("/usr/share/fonts/opentype/inter/InterDisplay-Black.otf", "/System/Library/Fonts/Avenir Next.ttc")
F_BOLD = _font("/usr/share/fonts/opentype/inter/Inter-Bold.otf", "/System/Library/Fonts/Avenir Next.ttc")
F_KR = _font("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", "/System/Library/Fonts/AppleSDGothicNeo.ttc")

WARM, COOL, TEAL, AMB = two(((255, 196, 128), (196, 222, 255), (120, 222, 208), (255, 158, 72)), ((236, 206, 240), (188, 200, 255), (96, 196, 255), (214, 130, 236)))
ROSE, AZUR = (255, 142, 206), (92, 176, 255)
# 네온시티의 빛(사용자 2026-12-22 "퀄리티는 사이버 펑크 2077이지만 아이덴티티는 네온시티"): 남보라 밤에 분홍·파랑·보라. 청록·노랑·주황·빨강은 쓰지 않는다
RAMPS = [((14, 6, 40), (120, 20, 160), (255, 48, 196), (255, 214, 246)), ((8, 10, 48), (28, 60, 190), (40, 150, 255), (222, 240, 255)), ((20, 6, 46), (96, 40, 210), (170, 110, 255), (240, 226, 255)), ((12, 14, 40), (70, 60, 140), (190, 150, 230), (244, 236, 255))]
LED_CELLS = [(x * 512, y * 256, x * 512 + 512, y * 256 + 256) for y in range(4) for x in range(4)] + [(x * 256, 1024 + y * 512, x * 256 + 256, 1536 + y * 512) for y in range(2) for x in range(8)]


def brand(im, cells, keep=.12, order=(0, 1, 2, 0, 1, 3)):
    """광고 그림을 네온시티 색으로 다시 물들인다: 칸마다 어두움→밝음을 남보라→분홍(또는 파랑·보라·연보라)로 바꾼다. cells = [(x0, y0, x1, y1)]. 기본 도시에서는 그대로 돌려준다."""
    if not NEON: return im
    a = np.array(im.convert("RGB"), np.float32)
    for n, (x0, y0, x1, y1) in enumerate(cells):
        q = a[y0:y1, x0:x1]; L = (q @ np.array([.30, .52, .18], np.float32)) / 255; R = np.array(RAMPS[order[n % len(order)]], np.float32); t = np.clip(L, 0, 1) * 3; k = np.clip(t.astype(int), 0, 2); f = (t - k)[..., None]
        a[y0:y1, x0:x1] = (R[k] * (1 - f) + R[k + 1] * f) * (1 - keep) + q * keep
    return _img(a)


def cool(im):
    """네온시티에서 노랑·주황·빨강을 비운다(위험 예고·동네 사람·적의 색): 그 색상만 분홍·보라 쪽으로 돌리고 진하기를 조금 낮춘다. 기본 도시에서는 그대로."""
    if not NEON: return im
    rgb = im.convert("RGB"); h = np.asarray(rgb.convert("HSV"), np.float32); H, S_, V = h[..., 0] * 360 / 255, h[..., 1] / 255, h[..., 2]; w = np.clip((S_ - .22) / .18, 0, 1) * np.clip(1 - np.abs((H + 180) % 360 - 180 - 32) / 62, 0, 1) ** .5      # 색상 -30~94도(빨강~연두)
    t = np.where((H > 300) | (H < 18), 322.0, 292.0); o = np.stack([t * 255 / 360, S_ * 255 * .72, V], -1).astype(np.uint8); q = np.asarray(Image.fromarray(o, "HSV").convert("RGB"), np.float32); a = np.asarray(rgb, np.float32); out = _img(a * (1 - w[..., None]) + q * w[..., None])
    if im.mode == "RGBA": out = out.convert("RGBA"); out.putalpha(im.getchannel("A"))
    return out


def _noise(px, cell, amp, seed, wrap=True):
    """부드러운 얼룩(가로·세로로 이어 붙는다). amp = 밝기 폭."""
    n = max(2, px // cell); r = np.random.RandomState(seed).normal(0, 1, (n, n)).astype(np.float32)
    if wrap:
        r = np.pad(r, 3, mode="wrap")
        big = Image.fromarray(r, mode="F").resize(((n + 6) * cell, (n + 6) * cell), Image.BICUBIC)
        a = np.asarray(big)[3 * cell:3 * cell + px, 3 * cell:3 * cell + px]
    else:
        a = np.asarray(Image.fromarray(r, mode="F").resize((px, px), Image.BICUBIC))
    return a * amp


def _img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def _mix(a, b, t):
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


def normal_map(h, k=1.0):
    """높이 그림 → 굴곡 그림(노멀맵, OpenGL 방향). 가장자리가 이어 붙는다."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    z = np.ones_like(h); l = np.sqrt(dx * dx + dy * dy + 1); n = np.stack([-dx / l, dy / l, z / l], -1)
    return _img(n * 127.5 + 127.5)


def _blur(a, r):
    return gaussian_filter(a.astype(np.float32), r, mode="wrap")


# ───────── 바닥 ─────────
ASPH_M, PAVE_M, CONC_M = 16.0, 8.0, 6.0          # 그림 한 장이 덮는 크기(m) — 눈으로 맞춘 값(근거 없음)


def asphalt(px=1024, seed=31):
    """아스팔트: 자갈 알갱이 + 땜질 자국 + 갈라진 틈 + 바퀴가 다져 매끈해진 곳(빛이 비친다). (바탕, 금속·거칠기)"""
    rng = random.Random(seed)
    g = 47 + _noise(px, 128, 4, seed) + _noise(px, 32, 2.5, seed + 1) + np.random.RandomState(seed).normal(0, 5, (px, px))
    slick = np.clip(.5 + _noise(px, 200, .30, seed + 7) + _noise(px, 60, .22, seed + 8) + _noise(px, 18, .02, seed + 9), 0, 1)
    patch = Image.new("L", (px, px), 0); pd = ImageDraw.Draw(patch)
    for _ in range(7):
        x, y, w, h = rng.randrange(px), rng.randrange(px), rng.randint(60, 260), rng.randint(40, 150)
        pd.rectangle([x, y, min(px - 1, x + w), min(px - 1, y + h)], fill=rng.randint(90, 255))
    p = np.asarray(patch, np.float32) / 255
    g = g - 11 * p
    crack = Image.new("L", (px, px), 0); cd = ImageDraw.Draw(crack)
    for _ in range(10):
        x, y, a = rng.randrange(px), rng.randrange(px), rng.uniform(0, 6.28)
        for _ in range(rng.randint(12, 40)):
            nx, ny = x + 12 * math.cos(a), y + 12 * math.sin(a); cd.line([(x, y), (nx, ny)], fill=170, width=2); x, y = nx, ny; a += rng.uniform(-.6, .6)
    g = g - 22 * np.asarray(crack.filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255
    pool = np.clip(.5 + _noise(px, 200, .30, seed + 7) + _noise(px, 60, .16, seed + 8), 0, 1)      # 웅덩이는 큰 얼룩으로만(자잘한 점이 생기지 않게)
    wet = np.clip((pool - .66) * 4.0, 0, 1)                      # 물기가 고여 거의 거울인 곳(비가 아니라 씻긴 길의 물기)
    g = g * (1 - .38 * wet); base = np.stack([g * .97, g * 1.0, g * 1.03], -1)
    rough = 150 - 62 * np.clip((slick - .2) * 1.3, 0, 1) - 20 * p; rough = rough * (1 - wet) + 26 * wet
    grit = np.random.RandomState(seed + 9).normal(0, 1, (px, px)).astype(np.float32)
    h = _blur(grit, 1.1) * 1.6 + _blur(grit, 3) * 2.2 - np.asarray(crack.filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255 * 1.6 + _blur(p, 1.2) * .7
    nm = normal_map(h * (1 - .96 * wet), .11)
    mr = np.stack([np.full((px, px), 255.), rough + np.random.RandomState(3).normal(0, 7, (px, px)), np.zeros((px, px))], -1)
    return _img(base), _img(mr), nm


def paving(px=1024, seed=41):
    """인도: 큰 콘크리트 판(1 m) + 이음매 + 껌·기름 얼룩, 가장자리에 점자블록 색 띠는 두지 않는다."""
    rng = random.Random(seed); n = 8; c = px // n
    a = np.zeros((px, px), np.float32)
    for r in range(n):
        for k in range(n):
            a[r * c:(r + 1) * c, k * c:(k + 1) * c] = 88 + rng.uniform(-9, 9)
    a += _noise(px, 64, 5, seed) + np.random.RandomState(seed).normal(0, 3.5, (px, px))
    j = Image.new("L", (px, px), 0); d = ImageDraw.Draw(j)
    for k in range(n + 1):
        d.line([(k * c, 0), (k * c, px)], fill=255, width=4)
        d.line([(0, k * c), (px, k * c)], fill=255, width=4)
    for _ in range(90):
        x, y, s = rng.randrange(px), rng.randrange(px), rng.randint(2, 6); d.ellipse([x - s, y - s, x + s, y + s], fill=rng.randint(40, 130))
    J = np.asarray(j.filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255
    a -= 42 * J
    rough = 190 - 60 * np.clip(_noise(px, 200, .6, seed + 5) + .3, 0, 1) + 30 * J
    a = a * .80 + _noise(px, 100, 5, seed + 3)
    nm = normal_map(_blur(np.random.RandomState(seed).normal(0, 1, (px, px)).astype(np.float32), 1.2) * .8 - 2.6 * _blur(J, 1), .26)
    wet = np.clip((_noise(px, 150, .5, seed + 6) - .35) * 3, 0, 1); rough = rough * (1 - wet) + 60 * wet; a = a * (1 - .25 * wet)
    return _img(np.stack([a * 1.0, a * .985, a * .96], -1)), _img(np.stack([np.full((px, px), 255.), rough, np.zeros((px, px))], -1)), nm


def concrete(px=512, seed=51):
    """노출 콘크리트: 거푸집 판 이음매 + 못 구멍 + 흘러내린 물때. 고가·기둥·난간에 쓴다."""
    rng = random.Random(seed)
    a = 118 + _noise(px, 64, 7, seed) + _noise(px, 16, 3, seed + 1) + np.random.RandomState(seed).normal(0, 3, (px, px))
    st = np.random.RandomState(seed + 2).normal(0, 1, (4, px // 8)).astype(np.float32)
    a += np.asarray(Image.fromarray(st, mode="F").resize((px, px), Image.BICUBIC)) * 6
    m = Image.new("L", (px, px), 0); d = ImageDraw.Draw(m)
    for k in range(0, px, px // 2):
        d.line([(0, k), (px, k)], fill=200, width=3)
    for k in range(0, px, px // 4):
        d.line([(k, 0), (k, px)], fill=130, width=2)
    for x in range(px // 8, px, px // 4):
        for y in range(px // 8, px, px // 4):
            d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=230)
    M = np.asarray(m.filter(ImageFilter.GaussianBlur(1)), np.float32) / 255; a -= 34 * M
    run = np.random.RandomState(seed + 5).normal(0, 1, (1, px // 5)).astype(np.float32); run = np.asarray(Image.fromarray(np.repeat(run, 4, 0), mode="F").resize((px, px), Image.BICUBIC))
    fall = np.linspace(1, .1, px)[:, None]; a = a * (1 - .30 * np.clip(run - .4, 0, 1) * fall) * .84                     # 위에서 흘러내린 검은 물때
    nm = normal_map(_blur(np.random.RandomState(seed).normal(0, 1, (px, px)).astype(np.float32), 1.5) * .9 - 3 * M, .6)
    return _img(np.stack([a, a * .985, a * .94], -1)), nm


# ───────── 건물 벽(양식 넷) ─────────
# pat: grid = 궁핍한 콘크리트(작은 창·때·창틀) · ribbon = 알록달록 상가(가로로 긴 창·색 띠) · curtain = 군수 유리탑(검은 멀리언) · fins = 고급(세로 돌기둥 사이 좁은 창)
# wall = 벽 색, glassc = 유리 반사색, lit = 켜진 방 비율, cols = 방 불빛 색
STYLE = {
    "dark":  dict(pat="grid", wall=(74, 74, 76), glassc=(70, 78, 88), lit=0.16, cols={WARM: 5, COOL: 2, TEAL: 1}, band=AMB),
    "rust":  dict(pat="grid", wall=(122, 72, 52), glassc=(92, 84, 78), lit=0.17, cols={WARM: 5, AMB: 3, COOL: 1}, band=ORA),
    "ora":   dict(pat="grid", wall=(134, 108, 82), glassc=(100, 96, 90), lit=0.17, cols={WARM: 4, AMB: 2, COOL: 2}, band=ORA),
    "mix":   dict(pat="grid", wall=(84, 90, 98), glassc=(84, 98, 118), lit=0.18, cols={COOL: 3, WARM: 3, TEAL: 2, MAG: .4}, band=CYA),
    "mint":  dict(pat="ribbon", wall=(66, 112, 104), glassc=(70, 112, 112), lit=0.19, cols={TEAL: 3, WARM: 3, COOL: 2}, band=CYA),
    "mag":   dict(pat="ribbon", wall=(128, 64, 72), glassc=(112, 86, 104), lit=0.18, cols={WARM: 4, MAG: 1, COOL: 2}, band=MAG),
    "cya":   dict(pat="ribbon", wall=(60, 92, 112), glassc=(64, 110, 134), lit=0.19, cols={COOL: 4, TEAL: 3, WARM: 1}, band=CYA),
    "blu":   dict(pat="curtain", wall=(26, 30, 38), glassc=(78, 104, 138), lit=0.16, cols={COOL: 5, TEAL: 2, WARM: 1}, band=BLU),
    "vio":   dict(pat="curtain", wall=(30, 26, 40), glassc=(98, 88, 136), lit=0.16, cols={COOL: 3, WARM: 2, VIO: 1}, band=VIO),
    "glass": dict(pat="curtain", wall=(20, 24, 30), glassc=(104, 134, 158), lit=0.12, cols={COOL: 4, TEAL: 1}, band=CYA),
    "sand":  dict(pat="fins", wall=(172, 160, 138), glassc=(110, 118, 126), lit=0.18, cols={WARM: 5, COOL: 1}, band=AMB),
    "slate": dict(pat="fins", wall=(104, 112, 122), glassc=(92, 108, 128), lit=0.17, cols={WARM: 2, COOL: 4}, band=WHT),
}
if NEON:      # 벽은 어두운 남보라로 물러나고, 방 불빛은 분홍·파랑·보라
    for k_, (w_, c_, b_) in {"dark": ((52, 51, 62), {ROSE: 4, COOL: 3, VIO: 2, WARM: 2}, VIO), "rust": ((78, 52, 66), {ROSE: 5, WARM: 3, VIO: 2}, MAG), "ora": ((78, 68, 86), {ROSE: 4, WARM: 2, COOL: 2}, VIO), "mix": ((56, 62, 82), {COOL: 4, VIO: 3, ROSE: 2}, BLU),
                             "mint": ((48, 66, 92), {AZUR: 4, COOL: 3, ROSE: 2}, AZUR), "mag": ((86, 46, 74), {ROSE: 4, MAG: 1, VIO: 2}, MAG), "cya": ((42, 64, 98), {AZUR: 4, COOL: 3, VIO: 1}, AZUR), "blu": ((22, 24, 42), {COOL: 4, AZUR: 3, ROSE: 1}, BLU),
                             "vio": ((34, 24, 52), {VIO: 4, ROSE: 2, COOL: 2}, VIO), "glass": ((18, 20, 38), {AZUR: 4, COOL: 2, VIO: 1}, AZUR), "sand": ((112, 104, 124), {ROSE: 4, WARM: 2, COOL: 1}, ROSE), "slate": ((76, 80, 106), {COOL: 4, VIO: 2, ROSE: 1}, WHT)}.items():
        STYLE[k_].update(wall=w_, cols=c_, band=b_)
FPX, FC = 1024, 8          # 한 장 = 8×8칸, 칸 128 px. 실제 크기는 nv_textures.WIN_W × WIN_H


def _room(ed, rng, x0, y0, x1, y1, col, k):
    """켜진 방 하나: 천장 등에서 아래로 어두워지는 빛 + 가구 그림자 + 가끔 블라인드. 네온처럼 한 색으로 꽉 찬 면이 되지 않게 한다."""
    h = y1 - y0
    for y in range(y0, y1 + 1):
        t = (y - y0) / max(1, h); f = k * (1.0 - .68 * t)
        ed.line([(x0, y), (x1, y)], fill=tuple(int(v * f) for v in col))
    if rng.random() < .5:      # 천장 등
        w = (x1 - x0); a = x0 + int(w * rng.uniform(.1, .4)); ed.line([(a, y0 + 4), (a + int(w * .4), y0 + 4)], fill=tuple(int(v * min(1, k * 1.5)) for v in col), width=3)
    for _ in range(rng.randint(1, 3)):      # 가구·사람 그림자
        w = rng.randint(6, max(7, (x1 - x0) // 3)); x = rng.randint(x0, max(x0, x1 - w)); hh = int(h * rng.uniform(.2, .55))
        ed.rectangle([x, y1 - hh, x + w, y1], fill=tuple(int(v * k * .16) for v in col))
    r = rng.random()
    if r < .25:                 # 블라인드
        for y in range(y0, y0 + int(h * rng.uniform(.4, 1)), 5):
            ed.line([(x0, y), (x1, y)], fill=tuple(int(v * k * .22) for v in col), width=2)
    elif r < .4:                # 커튼 한쪽
        w = int((x1 - x0) * rng.uniform(.25, .6)); ed.rectangle([x0, y0, x0 + w, y1], fill=tuple(int(v * k * .3) for v in _mix(col, WARM, .5)))


def facade_tile(theme, seed=1):
    """건물 벽 한 장 → (바탕색, 빛, 금속·거칠기). 가로·세로로 이어 붙는다."""
    st = STYLE[theme]; rng = random.Random(seed); px, c = FPX, FPX // FC
    W = np.array(st["wall"], np.float32)
    tone = 1 + (_noise(px, 128, .05, seed) + _noise(px, 32, .03, seed + 1) + np.random.RandomState(seed).normal(0, .025, (px, px)))[..., None]
    base = _img(np.ones((px, px, 3), np.float32) * W * tone); bd = ImageDraw.Draw(base)
    emi = Image.new("RGB", (px, px)); ed = ImageDraw.Draw(emi)
    mr = Image.new("RGB", (px, px), (255, 178 if st["pat"] != "curtain" else 110, 10 if st["pat"] != "curtain" else 120)); md = ImageDraw.Draw(mr)
    GL = (255, 24, 225); dk = tuple(int(v * .5) for v in st["wall"]); lt = tuple(min(255, int(v * 1.28)) for v in st["wall"]); ink = (14, 15, 18)
    grime = Image.new("L", (px, px), 0); gd = ImageDraw.Draw(grime)
    if theme in ("rust", "ora", "mag"):                         # 벽돌 줄눈
        for y in range(0, px, 10):
            bd.line([(0, y), (px, y)], fill=tuple(int(v * .78) for v in st["wall"]), width=1)
            for x in range((y // 10 % 2) * 12, px, 24): bd.line([(x, y), (x, y + 10)], fill=tuple(int(v * .80) for v in st["wall"]), width=1)
    elif st["pat"] in ("grid", "fins"):                          # 판 이음 + 나사
        for y in range(0, px, 64): bd.line([(0, y), (px, y)], fill=tuple(int(v * .84) for v in st["wall"]), width=2)
        for x in range(0, px, 128): bd.line([(x, 0), (x, px)], fill=tuple(int(v * .80) for v in st["wall"]), width=2)
    rowk = [rng.choice((0, .3, .8, 1.6, 2.2)) for _ in range(FC)]      # 층마다 켜진 방 수가 크게 다르다(고르게 켜지면 모형처럼 보인다)
    def pick():
        ks = list(st["cols"]); return rng.choices(ks, [st["cols"][k] for k in ks])[0]
    def pane(x0, y0, x1, y1, r):
        q = rng.uniform(.7, 1.12); g = tuple(min(255, int(v * q)) for v in st["glassc"])
        bd.rectangle([x0, y0, x1, y1], fill=g); md.rectangle([x0, y0, x1, y1], fill=GL)
        if rng.random() < st["lit"] * rowk[r]:
            _room(ed, rng, x0, y0, x1, y1, pick(), rng.choice((.16, .24, .4, .55, .85)))
    for r in range(FC):
        y = r * c
        if st["pat"] == "grid":
            bd.line([(0, y), (px, y)], fill=dk, width=5); bd.line([(0, y + 5), (px, y + 5)], fill=lt, width=2)      # 층 이음
            for k in range(FC):
                x = k * c; big = rng.random() < .22
                x0, x1, y0, y1 = x + (10 if big else 24), x + c - (10 if big else 24), y + 30, y + c - 28
                bd.rectangle([x0 - 6, y0 - 6, x1 + 6, y1 + 6], fill=dk)                          # 창틀
                pane(x0, y0, x1, y1, r)
                bd.line([((x0 + x1) // 2, y0), ((x0 + x1) // 2, y1)], fill=ink, width=4)
                bd.rectangle([x0 - 9, y1 + 6, x1 + 9, y1 + 12], fill=lt)                          # 창턱
                if rng.random() < .28:                                                            # 창에 낀 실외기
                    bd.rectangle([x0 + 4, y1 - 26, x0 + 48, y1 + 4], fill=(120, 122, 120)); md.rectangle([x0 + 4, y1 - 26, x0 + 48, y1 + 4], fill=(255, 150, 60))
                    for q in range(5): bd.line([(x0 + 8, y1 - 22 + q * 5), (x0 + 44, y1 - 22 + q * 5)], fill=(60, 60, 62), width=2)
                    ed.rectangle([x0 + 4, y1 - 26, x0 + 48, y1 + 4], fill=0)
                for _ in range(2):                                                                # 창턱에서 흘러내린 때
                    gx = rng.randint(x0, x1); gd.line([(gx, y1 + 10), (gx, y1 + rng.randint(30, 150))], fill=rng.randint(60, 150), width=rng.randint(3, 9))
        elif st["pat"] == "ribbon":
            y0, y1 = y + 34, y + c - 20
            bd.rectangle([0, y0 - 6, px, y1 + 6], fill=ink)
            for k in range(FC * 2):
                x = k * c // 2; pane(x + 3, y0, x + c // 2 - 3, y1, r)
            for k in range(FC // 2):                                                              # 색 판 이음
                bd.line([(k * c * 2, y), (k * c * 2, y0 - 6)], fill=dk, width=4)
            bd.line([(0, y + 6), (px, y + 6)], fill=lt, width=5); bd.line([(0, y + 24), (px, y + 24)], fill=dk, width=3)
        elif st["pat"] == "curtain":
            for k in range(FC * 2):
                x = k * c // 2; pane(x + 3, y + 20, x + c // 2 - 3, y + c - 4, r)
            bd.rectangle([0, y, px, y + 16], fill=ink); md.rectangle([0, y, px, y + 16], fill=(255, 90, 140))   # 층 사이 검은 띠
        else:                                                                                      # fins
            for k in range(FC):
                x = k * c; x0, x1 = x + 42, x + c - 42
                bd.rectangle([x0 - 8, y, x1 + 8, y + c], fill=dk)
                pane(x0, y + 8, x1, y + c - 24, r)
                bd.rectangle([x0 - 8, y + c - 22, x1 + 8, y + c], fill=_mix(st["wall"], (60, 52, 40), .55))
                bd.line([(x + 6, y), (x + 6, y + c)], fill=lt, width=6); bd.line([(x0 - 12, y), (x0 - 12, y + c)], fill=dk, width=5)
    if rng.random() < .6:         # 가는 네온 한 줄(건물에만, 가는 선으로)
        y = rng.randrange(FC) * c + 10; ed.line([(0, y), (px, y)], fill=tuple(int(v * .8) for v in st["band"]), width=2)
    if st["pat"] == "grid":                                       # 세로 배관 + 가로 전선관
        for _ in range(3):
            x = rng.randrange(FC) * c + rng.choice((-6, 4)); w = rng.choice((5, 7, 10))
            bd.rectangle([x, 0, x + w, px], fill=dk); bd.line([(x + 1, 0), (x + 1, px)], fill=lt, width=2); md.rectangle([x, 0, x + w, px], fill=(255, 120, 120))
            for y in range(0, px, 128): bd.rectangle([x - 3, y + 60, x + w + 3, y + 66], fill=ink)
        y = rng.randrange(FC) * c + 12; bd.line([(0, y), (px, y)], fill=ink, width=5)
    for _ in range(26): x = rng.randrange(px); y = rng.randrange(px); gd.line([(x, y), (x, y + rng.randint(60, 320))], fill=rng.randint(40, 120), width=rng.randint(4, 16))
    glass = np.asarray(mr, np.float32)[..., 2] / 255 * (np.asarray(mr, np.float32)[..., 1] < 60)
    lum = np.asarray(base.convert("L"), np.float32); hp = (lum - _blur(lum, 6)) / 255
    hgt = -_blur(glass, 1.6) * 4.2 + np.where(glass > .3, 0, hp * 9)
    nm = normal_map(hgt, .7).resize((px // 2, px // 2), Image.BILINEAR)
    g = np.asarray(grime.filter(ImageFilter.GaussianBlur(5)), np.float32)[..., None] / 255
    ao = np.clip(_blur(glass, 9) - glass * 2, 0, 1)[..., None]                  # 창 둘레가 살짝 어둡다
    B = np.asarray(base, np.float32); m_ = B.mean(-1, keepdims=True); B = m_ + (B - m_) * .82
    big_ = 1 + _noise(px, 256, .10, seed + 21)[..., None]
    base = _img(B * (1 - .62 * g) * (1 - .30 * ao) * big_ * .86)
    e = np.asarray(emi, np.float32); big = np.tile(e, (3, 3, 1))
    bl = np.asarray(_img(big).resize((px * 3 // 2, px * 3 // 2), Image.BILINEAR).filter(ImageFilter.GaussianBlur(4)).resize((px * 3, px * 3), Image.BILINEAR), np.float32)[px:2 * px, px:2 * px]
    return base, _img(e + bl * .28), mr.resize((px // 2, px // 2), Image.BILINEAR), nm


# ───────── 1층 가게 앞면 ─────────
SHOP_COLS, SHOP_ROWS, SHOP_W, SHOP_H = 4, 6, 512, 341          # 한 칸 = 가로 6 m × 세로 4 m
SHOP_N = SHOP_COLS * SHOP_ROWS


def _spray(b, i):
    """셔터에 뿌린 글자 낙서(네온시티): 통통한 글자를 겹쳐 세우고 두 겹 테두리·윗면 반짝임·흘러내린 물감·작은 서명을 얹는다. 모두 지어낸 말이다. 바깥 난수는 쓰지 않는다."""
    rng = random.Random(900 + i); K = 2; W, H = b.width * K, b.height * K; k = {2: 0, 7: 1, 14: 2, 19: 3}[i]
    word, top, bot, rim = [("RUN9", (255, 120, 214), (120, 66, 224), (232, 226, 250)), ("안개", (120, 196, 255), (52, 84, 214), (238, 210, 246)), ("NOCT", (206, 200, 236), (150, 92, 220), (70, 170, 250)), ("깨어나", (246, 150, 220), (196, 62, 170), (150, 214, 255))][k]
    big = 250 if len(word) < 3 else 178 if not word.isascii() else 210; face = F_BLACK if word.isascii() else F_KR; M = Image.new("L", (W, H)); parts = []; f0 = ImageFont.truetype(face, big); step = [f0.getlength(c) * .84 for c in word]; x = W * .5 - sum(step) / 2 + step[0] / 2
    for n, c in enumerate(word):
        s = int(big * rng.uniform(.94, 1.14)); q = Image.new("L", (s * 2, s * 2)); ImageDraw.Draw(q).text((s, s), c, font=ImageFont.truetype(face, s), fill=255, anchor="mm", stroke_width=13 if word.isascii() else 17, stroke_fill=255); q = q.rotate(rng.uniform(-11, 11), resample=Image.BICUBIC)
        l = Image.new("L", (W, H)); l.paste(q, (int(x - s), int(H * .52 + rng.uniform(-14, 14) - s))); parts.append(l); x += (step[n] + step[min(n + 1, len(step) - 1)]) / 2
    grow = lambda m, r_: m.filter(ImageFilter.GaussianBlur(r_)).point(lambda v: min(255, max(0, int((v - 26) * 6))))
    out = Image.new("RGB", (W, H)); a = Image.new("L", (W, H)); al = lambda m, c: (out.paste(c, (0, 0), m), a.paste(255, (0, 0), m)); every = Image.new("L", (W, H)); [every.paste(255, (0, 0), l) for l in parts]
    al(every.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .0)), rim); al(grow(every, 15), rim); al(ImageChops.offset(grow(every, 9), 9, 10), (14, 12, 26)); al(grow(every, 9), (14, 12, 26))
    g_ = np.linspace(0, 1, H)[:, None]; g_ = np.clip((g_ - .28) / .48, 0, 1)[..., None]; fill = _img(np.broadcast_to(np.array(top, np.float32) * (1 - g_) + np.array(bot, np.float32) * g_, (H, W, 3)) * (1 + _noise(1024, 64, .10, i)[:H, :W, None]))
    for l in parts: al(grow(l, 3.4), (14, 12, 26)); al(l, fill); hi = ImageChops.subtract(l, ImageChops.offset(l, 5, 7)).filter(ImageFilter.GaussianBlur(1.2)); hi = ImageChops.multiply(hi, ImageChops.offset(l, -6, -8)); al(hi.point(lambda v: int(v * .75)), (250, 246, 255))
    d = ImageDraw.Draw(out); da = ImageDraw.Draw(a); box = every.getbbox()
    for _ in range(9):      # 흘러내린 물감
        x = rng.randint(box[0], box[2] - 1); col = [q for q in range(box[1], box[3]) if every.getpixel((x, q)) > 128]
        if not col: continue
        y, h = col[-1], rng.randint(24, 120); c = tuple(int(v) for v in fill.getpixel((x, min(H - 1, y)))); [z.line([(x, y - 4), (x, y + h)], fill=v, width=5) for z, v in ((d, c), (da, 235))]; [z.ellipse([x - 4, y + h - 5, x + 4, y + h + 5], fill=v) for z, v in ((d, c), (da, 235))]
    for _ in range(70): x, y, q = rng.gauss(W * .5, W * .2), rng.gauss(H * .5, H * .17), rng.uniform(1, 4); [z.ellipse([x - q, y - q, x + q, y + q], fill=v) for z, v in ((d, rng.choice((rim, top))), (da, 200))]
    f = ImageFont.truetype(F_BOLD, 40); sig = ["·k7", "mir_", "0ddity", "//v"][k]; [z.text((min(W - 170, box[2] + 8), min(H - 90, box[3] + 34)), sig, font=f, fill=v, anchor="mm") for z, v in ((d, rim), (da, 225))]
    A = np.asarray(a.resize((b.width, b.height), Image.LANCZOS), np.float32)[..., None] / 255; A = A * np.clip(.93 + _noise(512, 32, .22, 77 + i)[:b.height, :b.width, None], .45, .97); A[:30] = 0; A[-10:] = 0; A[:, :27] = 0; A[:, -27:] = 0
    B = np.asarray(b, np.float32); slat = np.clip(B.mean(-1, keepdims=True) / 98, .35, 1.1); b.paste(_img(B * (1 - A) + np.asarray(out.resize((b.width, b.height), Image.LANCZOS), np.float32) * .86 * slat * A))      # 셔터 골의 그늘은 물감 위에도 남는다


def _shop(i, rng):
    """가게 한 칸(바탕, 빛). 유리 안 선반·주방·기계가 보이고, 셔터를 내린 곳·창고 문도 섞인다."""
    W, H = SHOP_W, SHOP_H
    wall = rng.choice([(58, 60, 62), (76, 52, 44), (48, 62, 64), (84, 80, 70), (40, 40, 46)])
    b = Image.new("RGB", (W, H), wall); d = ImageDraw.Draw(b); e = Image.new("RGB", (W, H)); g = ImageDraw.Draw(e)
    kind = ["bar", "shelf", "shutter", "clinic", "arcade", "vend", "repair", "shutter", "cafe", "lobby", "shelf", "garage"][i % 12]
    tone = {"bar": AMB, "shelf": COOL, "clinic": TEAL, "arcade": (210, 120, 255), "vend": COOL, "repair": WARM, "cafe": WARM, "lobby": WARM}.get(kind, WARM)
    if NEON: tone = {"bar": MAG, "clinic": AZUR, "arcade": (236, 90, 255), "vend": ROSE, "repair": (176, 130, 255), "cafe": ROSE}.get(kind, tone)
    def light(x0, y0, x1, y1, k=.8, fall=.55):
        for y in range(y0, y1):
            f = k * (1 - fall * (y - y0) / max(1, y1 - y0)); g.line([(x0, y), (x1, y)], fill=tuple(int(v * f) for v in tone))
    d.rectangle([0, 0, W, 20], fill=tuple(int(v * .6) for v in wall)); d.rectangle([0, H - 26, W, H], fill=(34, 34, 36))
    if kind == "shutter":
        for y in range(30, H - 8, 9):
            v = rng.randint(92, 104); d.rectangle([26, y, W - 26, y + 7], fill=(v, v, v + 3)); d.line([(26, y + 8), (W - 26, y + 8)], fill=(40, 40, 44))
        for _ in range(3):        # 낙서
            col = rng.choice([(220, 70, 90), (60, 190, 180), (240, 190, 60), (230, 230, 230)]); x, y = rng.randint(60, 300), rng.randint(110, 230); pts = []
            for _ in range(9): pts.append((x, y)); x += rng.randint(6, 34); y += rng.randint(-60, 60); y = max(60, min(H - 50, y))
            NEON or d.line(pts, fill=col, width=10, joint="curve")
        if NEON: _spray(b, i)
        g.rectangle([W // 2 - 60, 22, W // 2 + 60, 27], fill=tuple(int(v * .7) for v in WARM))
        return b, e
    if kind == "garage":
        d.rectangle([20, 34, W - 20, H - 6], fill=(30, 31, 34))
        for y in range(34, H - 6, 44): d.line([(20, y), (W - 20, y)], fill=(70, 70, 74), width=4)
        for k in range(6): d.polygon([(20 + k * 84, H - 30), (62 + k * 84, H - 30), (40 + k * 84, H - 6), (-2 + k * 84, H - 6)], fill=(210, 170, 40))
        g.rectangle([60, 40, W - 60, 46], fill=tuple(int(v * .9) for v in AMB))
        return b, e
    x0, x1, y0, y1 = 18, W - 18, 30, H - 30
    d.rectangle([x0, y0, x1, y1], fill=(16, 17, 19))
    # 안이 들여다보이는 방: 뒷벽을 작게 놓고 천장·바닥·옆벽이 한 점으로 모이게 그린다
    vx = rng.uniform(.38, .62) * W; bw, bh = 150, 88; bx0, bx1, by0, by1 = vx - bw, vx + bw, y0 + 46, y0 + 46 + bh * 1.45
    T = lambda c, k: tuple(int(min(255, v * k)) for v in c)
    side, deep = _mix(tone, (120, 110, 100), .45), _mix(tone, (90, 84, 80), .35)
    g.polygon([(x0, y0), (x1, y0), (bx1, by0), (bx0, by0)], fill=T(side, .30)); g.polygon([(x0, y1), (x1, y1), (bx1, by1), (bx0, by1)], fill=T(side, .24))
    g.polygon([(x0, y0), (bx0, by0), (bx0, by1), (x0, y1)], fill=T(side, .40)); g.polygon([(x1, y0), (bx1, by0), (bx1, by1), (x1, y1)], fill=T(side, .36)); g.rectangle([bx0, by0, bx1, by1], fill=T(deep, .62))
    P = lambda u, v, t: (x0 + (bx0 - x0) * t + u * ((x1 - x0) + ((bx1 - bx0) - (x1 - x0)) * t), y0 + (by0 - y0) * t + v * ((y1 - y0) + ((by1 - by0) - (y1 - y0)) * t))      # u,v 0~1, t = 깊이(0 유리 ~ 1 뒷벽)
    for u in (.22, .5, .78):         # 천장 막대 등(원근)
        for t0, t1 in ((.05, .30), (.42, .62), (.72, .90)): a_, b_, c_, d_ = P(u - .035, 0, t0), P(u + .035, 0, t0), P(u + .035, 0, t1), P(u - .035, 0, t1); g.polygon([a_, b_, c_, d_], fill=_mix(tone, WHT, .65))
    for v in (.25, .5, .75): g.line([P(0, 1, v), P(1, 1, v)], fill=T(side, .16), width=1)
    for u in (.2, .4, .6, .8): g.line([P(u, 1, 0), P(u, 1, 1)], fill=T(side, .16), width=1)
    goods = two([(176, 92, 70), (188, 160, 92), (96, 132, 104), (92, 116, 150), (196, 190, 176), (150, 96, 120), (70, 74, 80)], [(150, 78, 118), (160, 124, 146), (86, 98, 150), (78, 114, 160), (168, 160, 184), (118, 80, 150), (66, 64, 84)])
    def rack(t0, t1, u, rows, k=1.0):      # 옆벽을 따라 깊이로 뻗은 진열대
        for r in range(rows):
            v = .24 + r * .62 / rows; n = 16
            for q in range(n):
                ta, tb = t0 + (t1 - t0) * q / n, t0 + (t1 - t0) * (q + .8) / n; hh = rng.uniform(.06, .12); c = T(_mix(rng.choice(goods), tone, .25), k * (.85 - .35 * ta) * rng.uniform(.5, 1)); a_, b_ = P(u, v + .13, ta), P(u, v + .13, tb); c_, d_ = P(u, v + .13 - hh, tb), P(u, v + .13 - hh, ta); g.polygon([a_, b_, c_, d_], fill=c)
            g.line([P(u, v + .14, t0), P(u, v + .14, t1)], fill=T(tone, .5 * k), width=2)
    def shelf_back(rows, k=1.0):
        for r in range(rows):
            y = by0 + (r + 1) * (by1 - by0) / (rows + .4); x = bx0 + 4
            while x < bx1 - 6: w = rng.randint(3, 8); h = rng.randint(7, 17); g.rectangle([x, y - h, x + w, y], fill=T(_mix(rng.choice(goods), tone, .25), k * rng.uniform(.4, .9))); x += w + 1
            g.line([(bx0, y + 1), (bx1, y + 1)], fill=T(tone, .35), width=1)
    def body(u, t, k=.10, sit=False):       # 손님·점원 그림자
        x, yb = P(u, 1.0, t); s_ = 1 - .55 * t; h = 150 * s_ * (.72 if sit else 1); c = T(tone, k)
        g.ellipse([x - 11 * s_, yb - h - 1, x + 11 * s_, yb - h + 25 * s_], fill=c); g.rounded_rectangle([x - 21 * s_, yb - h + 23 * s_, x + 21 * s_, yb - h * .38], int(9 * s_) + 1, fill=c); g.rectangle([x - 15 * s_, yb - h * .45, x + 15 * s_, yb], fill=c)
    if kind in ("shelf", "vend"):
        shelf_back(5); rack(.02, .95, 0.0, 5); rack(.02, .95, 1.0, 5)
        for t, u in ((.55, .5), (.22, .30)):                                       # 가운데 낮은 진열대
            a_, b_ = P(u - .13, .62, t), P(u + .13, 1.0, t); g.rectangle([*a_, *b_], fill=T(side, .16))
            for q in range(9): xx = a_[0] + (b_[0] - a_[0]) * q / 9; g.rectangle([xx + 1, a_[1] - rng.randint(5, 13), xx + (b_[0] - a_[0]) / 9 - 1, a_[1]], fill=T(rng.choice(goods), .7)); g.rectangle([xx + 1, a_[1] + 16, xx + (b_[0] - a_[0]) / 9 - 1, a_[1] + 27], fill=T(rng.choice(goods), .5))
        body(.66, .35); body(.44, .8, .16)
    elif kind in ("bar", "cafe"):
        shelf_back(3, 1.2); a_, b_ = P(.06, .60, .42), P(.94, .60, .42); y_ = P(.5, 1, .42)[1]; g.rectangle([a_[0], a_[1], b_[0], y_], fill=(40, 22, 11)); g.rectangle([a_[0], a_[1] - 5, b_[0], a_[1]], fill=(214, 140, 74))
        for u in (.18, .34, .5, .66, .82):
            q = P(u, .0, .42); g.line([q, (q[0], q[1] + 42)], fill=(30, 20, 12), width=2); g.ellipse([q[0] - 9, q[1] + 38, q[0] + 9, q[1] + 52], fill=(255, 214, 150))
            if rng.random() < .8: body(u + rng.uniform(-.03, .03), .33, .05, True)
        body(.55, .7, .30)
        if kind == "bar":
            for k in range(6): xx = x0 + 6 + k * 80; g.rectangle([xx, y0, xx + 74, y0 + 40 + rng.randint(-3, 3)], fill=two((126, 26, 18), (150, 18, 96))); d.rectangle([xx, y0, xx + 74, y0 + 40], fill=two((120, 26, 20), (140, 22, 92))); g.ellipse([xx + 26, y0 + 9, xx + 48, y0 + 31], outline=two((236, 190, 140), (255, 200, 236)), width=3)
    elif kind == "clinic":
        g.rectangle([vx - 60, by0 + 16, vx - 6, by0 + 70], fill=(214, 250, 244)); [g.rectangle(a, fill=(20, 110, 100)) for a in ((vx - 38, by0 + 24, vx - 28, by0 + 62), (vx - 52, by0 + 38, vx - 14, by0 + 48))]
        for q, u in ((.35, .24), (.35, .74)): a_, b_ = P(u - .16, .70, q), P(u + .16, .80, q); g.rounded_rectangle([*a_, *b_], 6, fill=(150, 196, 190)); g.rectangle([a_[0] + 8, b_[1], a_[0] + 14, P(.5, 1, q)[1]], fill=(40, 70, 70)); g.line([P(u + .1, .0, q), P(u + .04, .42, q)], fill=(30, 60, 60), width=4); g.ellipse([P(u + .04, .42, q)[0] - 13, P(u + .04, .42, q)[1] - 5, P(u + .04, .42, q)[0] + 13, P(u + .04, .42, q)[1] + 8], fill=(240, 255, 252))
        body(.5, .5, .12)
    elif kind == "arcade":
        for sd in (0.0, 1.0):
            for q in range(5): t0 = .04 + q * .18; c = tuple(int(v * 255) for v in colorsys.hsv_to_rgb(rng.random(), .6, 1)); u = sd + (.16 if sd == 0 else -.16); a_, b_ = P(sd, .30, t0), P(u, .30, t0 + .03); c_, e_ = P(u, 1, t0 + .03), P(sd, 1, t0); g.polygon([a_, b_, c_, e_], fill=(16, 9, 26)); g.polygon([P(sd, .36, t0), P(u, .36, t0 + .03), P(u, .56, t0 + .03), P(sd, .56, t0)], fill=T(c, .85)); g.line([P(sd, .32, t0), P(u, .32, t0 + .03)], fill=c, width=3)
        body(.32, .25, .06); body(.62, .4, .07); g.rectangle([bx0 + 30, by0 + 12, bx1 - 30, by0 + 34], outline=(255, 120, 220), width=3)
    elif kind == "repair":
        rack(.05, .9, 0.0, 4, .8); shelf_back(4, .8); a_, b_ = P(.12, .62, .25), P(.96, .62, .25); g.rectangle([a_[0], a_[1], b_[0], P(.5, 1, .25)[1]], fill=(30, 20, 12)); g.rectangle([a_[0], a_[1] - 4, b_[0], a_[1]], fill=(196, 140, 84))
        for q in range(12): xx = a_[0] + 14 + q * (b_[0] - a_[0] - 28) / 12; hh = rng.randint(8, 30); g.rectangle([xx, a_[1] - 4 - hh, xx + rng.randint(9, 22), a_[1] - 4], fill=T(rng.choice(goods), .55))
        for q in range(5): xx = a_[0] + 30 + q * 74; g.rectangle([xx, a_[1] - 44, xx + 26, a_[1] - 24], fill=rng.choice([(70, 210, 190), (220, 150, 60), (90, 140, 220)]))
        body(.5, .45, .10)
    elif kind == "lobby":
        for t0 in (.15, .45, .75):
            for sd in (.05, .95): a_, b_ = P(sd - .03, 0, t0), P(sd + .03, 1, t0); g.rectangle([*a_, *b_], fill=T(tone, .55 - .3 * t0))
        a_, b_ = P(.32, .66, .7), P(.68, 1, .7); g.rectangle([*a_, *b_], fill=(70, 46, 24)); g.rectangle([a_[0], a_[1] - 3, b_[0], a_[1]], fill=(255, 220, 160)); body(.5, .78, .2)
    e = e.filter(ImageFilter.GaussianBlur(1.0)); g = ImageDraw.Draw(e)                 # 유리 너머라 조금 흐리게
    for _ in range(rng.randint(2, 5)):                                                  # 유리에 붙은 전단·상표
        xx, yy, w_, h_ = rng.randint(x0, x1 - 50), rng.randint(y0 + 60, y1 - 70), rng.randint(20, 46), rng.randint(26, 56); c = rng.choice(goods); d.rectangle([xx, yy, xx + w_, yy + h_], fill=c); g.rectangle([xx, yy, xx + w_, yy + h_], fill=T(c, .22)); [g.line([(xx + 4, yy + h_ - 6 - q * 5), (xx + w_ - 4, yy + h_ - 6 - q * 5)], fill=T(c, .1), width=2) for q in range(3)]
        if NEON:      # 빈 색종이로 보이지 않게 인쇄를 넣는다: 머리띠, 그림, 글줄(난수는 새로 뽑지 않는다)
            v = (xx * 7 + yy) % 3; ink = tuple(int(q * .3 + 50) for q in c);      # 잉크는 유리(검정)로 읽히지 않을 만큼 밝게
            pal = tuple(int(q * .45 + 140) for q in c); d.rectangle([xx, yy, xx + w_, yy + h_], fill=(pal, c, pal)[v]); g.rectangle([xx, yy, xx + w_, yy + h_], fill=T((pal, c, pal)[v], .30)); fg = (ink, (236, 232, 244), c)[v]; L = lambda b_, f_=None: b_[2] >= b_[0] and b_[3] >= b_[1] and (d.rectangle(b_, fill=f_ or fg), g.rectangle(b_, fill=T(f_ or fg, .30)))
            m = max(2, w_ // 10); hb = max(4, h_ // 6); L([xx + m, yy + m, xx + w_ - m, yy + m + hb]); y2 = yy + m + hb + 3; y3 = yy + int(h_ * .62); cx, cy, q0 = xx + w_ // 2, (y2 + y3) // 2, max(3, min(w_ // 2 - m, (y3 - y2) // 2))
            if v == 0: [z_.ellipse([cx - q0, cy - q0, cx + q0, cy + q0], outline=k_, width=2) for z_, k_ in ((d, fg), (g, T(fg, .3)))]; L([cx - 1, y2 + 2, cx + 1, y3 - 2])
            elif v == 1: [L([xx + m + q * (w_ - 2 * m) // 3 + 1, y3 - (y3 - y2) * (q + 2) // 4, xx + m + (q + 1) * (w_ - 2 * m) // 3 - 1, y3]) for q in range(3)]
            else: L([xx + m, y2, xx + w_ - m, y3]); L([cx - 3, y2 + 3, cx + 3, y2 + 9], pal); L([cx - 6, y2 + 11, cx + 6, y3], pal)
            [L([xx + m, y3 + 4 + q * 4, xx + w_ - m - (q * 5 + v * 2) % 9, y3 + 5 + q * 4]) for q in range(max(1, (yy + h_ - m - y3 - 4) // 4))]
    a_ = np.asarray(e, np.float32); yy_ = np.linspace(0, 1, H)[:, None, None]; e = _img(a_ * (1 - .45 * np.clip(yy_ - .72, 0, 1) / .28) * (1 + _noise(512, 64, .10, i + 3)[:H, :W, None])); g = ImageDraw.Draw(e)
    for k in range(4):               # 유리 칸막이(문틀)
        x = x0 + k * (x1 - x0) // 3; d.rectangle([x - 4, y0, x + 4, y1], fill=(24, 24, 28)); g.rectangle([x - 4, y0, x + 4, y1], fill=0)
    dx = x0 + (x1 - x0) // 3; NEON or g.rectangle([dx + 4, y1 - 130, dx + 9, y1 - 90], fill=(120, 120, 120))
    return b, e


def shop_atlas(seed=61):
    rng = random.Random(seed); b = Image.new("RGB", (2048, 2048)); e = Image.new("RGB", (2048, 2048))
    for i in range(SHOP_N):
        x, y = (i % SHOP_COLS) * SHOP_W, (i // SHOP_COLS) * SHOP_H
        B, E = _shop(i, rng); b.paste(B, (x, y)); e.paste(E, (x, y))
    bl = e.filter(ImageFilter.GaussianBlur(5))
    return b if NEON else b.resize((1024, 1024), Image.LANCZOS), _img(np.asarray(e, np.float32) + np.asarray(bl, np.float32) * .3)


def _cell_uv(c, r, w, h, W, H, pad=2):
    return (c * w + pad) / W, 1 - ((r + 1) * h - pad) / H, ((c + 1) * w - pad) / W, 1 - (r * h + pad) / H


def shop_uv(i):
    return _cell_uv(i % SHOP_COLS, i // SHOP_COLS, SHOP_W, SHOP_H, 2048, 2048)


# ───────── 세로 돌출 간판(가는 네온관 글자) ─────────
SHOP_NAMES = ["달빛국밥", "24시 수리점", "네온세탁", "칩 상가", "만복전당포", "기계눈 안과", "골목라면", "야간약국", "전뇌 부품", "BAR 심야", "만물상회", "신경외과 V", "GYM 철근", "꼬치 한잔", "중고 의수", "새벽다방",
              "MOD WORKS", "옥상여관", "충전소", "노래하는밤", "공구 백화점", "두부 한모", "ARCADE 88", "열쇠·도장", "데이터 복원", "비건정육점", "분식 하나", "드론 병원", "이발소 1호", "ROOMS", "무인창고", "소주방"]
if NEON: SHOP_NAMES[12], SHOP_NAMES[28] = "헌옷 지하상가", "밤거리 옷방"      # 옷가게에 걸 상호가 없어 아래 가게로 있지도 않은 체육관·이발소를 바꿨다
# 가게 그림 12칸(_shop 순서)에 어울리는 상호 번호. 네온시티는 도시를 지을 때 여기서 고른다(수리점 위에 라면집 간판이 걸리지 않게). 셔터를 내린 가게는 무엇이든 괜찮다.
_ANY = list(range(32))
SIGN_FOR = [[0, 6, 9, 13, 31], [3, 4, 10, 21, 25], _ANY, [5, 7, 11], [19, 22], [10, 18, 30], [1, 8, 14, 20, 23, 24], _ANY, [15, 26], [17, 24, 29], [2, 12, 28], [16, 18, 27, 30]]


def shop_signs(seed=83):
    """가로 상호 간판 32장(칸 512×128, 4열 8행 = nv_textures.sign_uv 와 같은 배치). 불 켜진 판 · 채널 글자 · 가는 네온관 세 종류를 섞는다."""
    rng = random.Random(seed); im = Image.new("RGB", (2048, 1024))
    lit = two([((236, 226, 200), (150, 30, 24)), ((200, 52, 40), (255, 236, 200)), ((28, 96, 104), (225, 250, 245)), ((240, 176, 50), (40, 24, 10)), ((225, 232, 235), (20, 60, 110))], [((226, 214, 240), (110, 20, 116)), ((180, 34, 134), (255, 232, 250)), ((34, 60, 170), (226, 240, 255)), ((104, 60, 200), (240, 230, 255)), ((206, 212, 244), (40, 40, 140))])
    tube = two([(255, 80, 160), (80, 235, 255), (255, 176, 70), (255, 80, 64), (130, 255, 180), (255, 238, 200)], [(255, 80, 200), (80, 180, 255), (170, 120, 255), (255, 120, 190), (110, 150, 255), (244, 224, 255)])
    for i, w in enumerate(SHOP_NAMES):
        k = i % 3; W, H = 512, 128
        bg, fg = lit[rng.randrange(len(lit))] if k == 0 else ((12, 12, 15), rng.choice(tube))
        c = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(c); f = ImageFont.truetype(F_BOLD if w.isascii() else F_KR, 78)
        tw = d.textlength(w, font=f)
        if tw > W - 60: f = ImageFont.truetype(F_BOLD if w.isascii() else F_KR, int(78 * (W - 60) / tw))
        if k == 0:
            d.rectangle([0, 0, W - 1, H - 1], outline=tuple(v // 2 for v in bg), width=5); d.text((W / 2, H / 2), w, font=f, fill=fg, anchor="mm")
            y = np.linspace(.72, 1.0, H)[:, None, None]; c = _img(np.asarray(c, np.float32) * y * .8)
        elif k == 1:
            d.text((W / 2, H / 2), w, font=f, fill=fg, anchor="mm"); gl = np.asarray(c, np.float32) + np.asarray(c.filter(ImageFilter.GaussianBlur(8)), np.float32) * .6; c = _img(gl)
        else:
            d.rounded_rectangle([8, 8, W - 9, H - 9], 16, outline=rng.choice(tube), width=3); d.text((W / 2, H / 2), w, font=f, fill=(8, 8, 10), anchor="mm", stroke_width=2, stroke_fill=fg)
            gl = np.asarray(c, np.float32) + np.asarray(c.filter(ImageFilter.GaussianBlur(7)), np.float32) * .8; c = _img(gl)
        im.paste(c, ((i % 4) * 512, (i // 4) * 128))
    return im


BLADE_WORDS = ["국밥", "수리점", "전당포", "노래방", "약국", "개조실", "여관", "술집", "만물상", "라면", "칩상가", "세탁소", "목욕탕", "당구장", "이발소", "공방",
               "호텔", "해킹", "BAR", "GYM", "24H", "MODS", "꼬치구이", "부품", "한약", "만화방", "찻집", "기계눈", "LIVE", "RENT", "야시장", "충전소"]


def blade_atlas(seed=71):
    """세로 간판 32장(128×512 px). 검은 판 위에 가는 네온관 글자와 테두리 선."""
    rng = random.Random(seed); im = Image.new("RGB", (2048, 1024))
    pal = two([(255, 60, 160), (60, 235, 255), (255, 170, 60), (255, 70, 60), (120, 255, 170), (255, 235, 190), (150, 110, 255)], [(255, 60, 200), (60, 180, 255), (170, 110, 255), (255, 110, 190), (90, 140, 255), (246, 214, 255), (150, 110, 255)])
    for i, w in enumerate(BLADE_WORDS):
        c = Image.new("RGB", (128, 512), (9, 9, 12)); d = ImageDraw.Draw(c); a = pal[i % len(pal)]; b2 = pal[(i * 3 + 2) % len(pal)]
        d.rectangle([7, 7, 120, 504], outline=a, width=3)
        if i % 3 == 0: d.rectangle([15, 15, 112, 496], outline=tuple(v // 2 for v in b2), width=1)
        n = len(w); sz = min(96, 430 // n); f = ImageFont.truetype(F_BOLD if w.isascii() else F_KR, sz)
        y = 256 - n * sz * 1.08 / 2 + sz * .54
        for ch in w:
            d.text((64, y), ch, font=f, fill=(6, 6, 8), anchor="mm", stroke_width=3, stroke_fill=b2 if i % 2 else a); y += sz * 1.08
        gl = np.asarray(c, np.float32) + np.asarray(c.filter(ImageFilter.GaussianBlur(7)), np.float32) * .8
        im.paste(_img(gl), ((i % 16) * 128, (i // 16) * 512))
    return im


def blade_uv(i):
    i %= 32; return _cell_uv(i % 16, i // 16, 128, 512, 2048, 1024)


# ───────── LED 광고(벽을 덮는 큰 화면) ─────────
def _bez(pts, n=18):
    """곡선(3차 베지어 마디들)을 점으로. pts = [P0, (c1, c2, P1), ...]"""
    out = [pts[0]]; p0 = pts[0]
    for (a, b, p1) in pts[1:]:
        for k in range(1, n + 1):
            t = k / n; u = 1 - t
            out.append(tuple(u ** 3 * p0[q] + 3 * u * u * t * a[q] + 3 * u * t * t * b[q] + t ** 3 * p1[q] for q in (0, 1)))
        p0 = p1
    return out


def _txt(d, xy, s, size, fill, font=None, anchor="mm", maxw=None, **k):
    path = font or (F_BLACK if s.isascii() else F_KR); f = ImageFont.truetype(path, size)
    while maxw and f.getlength(s) > maxw and size > 12: size -= 4; f = ImageFont.truetype(path, size)
    if not s.isascii() and "stroke_width" not in k: k = dict(k, stroke_width=max(1, size // 34), stroke_fill=fill)
    d.text(xy, s, font=f, fill=fill, anchor=anchor, **k)


def _grad(W, H, a, b, diag=0.0):
    y, x = np.mgrid[0:H, 0:W]; t = np.clip((y / H) * (1 - diag) + (x / W) * diag, 0, 1)[..., None]
    return _img(np.array(a, np.float32) * (1 - t) + np.array(b, np.float32) * t)


def _portrait(im, cx, cy, s, skin, hair, coat, lens=None, side=1, lips=(196, 52, 70), long=True):
    """평면 일러스트 인물(어깨 위). 빛 받은 쪽·그늘진 쪽 두 톤으로 얼굴에 입체를 준다."""
    d = ImageDraw.Draw(im); P = lambda x, y: (cx + x * s * side, cy + y * s)
    dk = _mix(skin, (60, 20, 50), .42); hd = _mix(hair, (0, 0, 0), .4); hl = _mix(hair, (255, 255, 255), .28)
    if long:
        d.polygon(_bez([P(-.62, -.3), (P(-.95, .3), P(-.8, 1.0), P(-.72, 1.35)), (P(-.3, 1.5), P(.4, 1.5), P(.74, 1.3)), (P(.86, .7), P(.88, .1), P(.6, -.35))]), fill=hd)
    d.polygon(_bez([P(-1.55, 2.3), (P(-1.4, 1.35), P(-.7, 1.35), P(-.28, 1.12)), (P(0, 1.3), P(.1, 1.3), P(.3, 1.12)), (P(.8, 1.35), P(1.45, 1.4), P(1.6, 2.3))]), fill=coat)
    d.polygon([P(-.26, .62), P(-.3, 1.2), P(0, 1.42), P(.32, 1.2), P(.28, .62)], fill=dk)
    face = _bez([P(-.52, -.45), (P(-.56, .1), P(-.5, .45), P(-.34, .66)), (P(-.2, .84), P(-.08, .92), P(.02, .92)), (P(.16, .9), P(.32, .74), P(.4, .56)), (P(.54, .2), P(.54, -.2), P(.5, -.5))])
    d.polygon(face, fill=skin)
    d.polygon(_bez([P(.1, -.5), (P(.16, -.1), P(.06, .1), P(.18, .26)), (P(.02, .5), P(.1, .8), P(.02, .92)), (P(.16, .9), P(.32, .74), P(.4, .56)), (P(.54, .2), P(.54, -.2), P(.5, -.5))]), fill=dk)
    d.polygon(_bez([P(.0, -.02), (P(-.05, .2), P(-.1, .24), P(-.07, .29)), (P(0, .33), P(.05, .32), P(.09, .28))]), fill=_mix(skin, dk, .5))
    d.polygon(_bez([P(-.17, .52), (P(-.1, .45), P(-.03, .5), P(0, .48)), (P(.05, .45), P(.12, .47), P(.17, .52)), (P(.08, .63), P(-.08, .63), P(-.17, .52))]), fill=lips)
    for ex in (() if lens else (-.25, .23)):
        d.line(_bez([P(ex - .13, .02), (P(ex - .05, -.07), P(ex + .06, -.07), P(ex + .14, .03))]), fill=(24, 14, 24), width=max(2, int(s * .045)))
        d.ellipse([min(P(ex - .05, 0)[0], P(ex + .05, 0)[0]), P(0, -.03)[1], max(P(ex - .05, 0)[0], P(ex + .05, 0)[0]), P(0, .07)[1]], fill=(24, 14, 24))
        d.line([P(ex - .14, -.17), P(ex + .12, -.2)], fill=hd, width=max(2, int(s * .04)))
    if lens:
        d.polygon([P(-.56, -.12), P(.56, -.16), P(.54, .1), P(.08, .12), P(0, .04), P(-.08, .13), P(-.5, .12)], fill=lens)
        d.polygon([P(-.44, -.09), P(-.2, -.1), P(-.36, .09), P(-.46, .09)], fill=_mix(lens, (255, 255, 255), .6))
    d.polygon(_bez([P(-.66, .5), (P(-.7, -.2), P(-.62, -1.05), P(.02, -1.06)), (P(.66, -1.05), P(.74, -.3), P(.66, .45)), (P(.52, .1), P(.5, -.2), P(.36, -.4)), (P(.1, -.28), P(-.3, -.3), P(-.42, -.42)), (P(-.52, -.1), P(-.54, .2), P(-.66, .5))]), fill=hair)
    d.line(_bez([P(-.5, -.5), (P(-.45, -.8), P(-.2, -.96), P(.05, -.96))]), fill=hl, width=max(2, int(s * .07)))


def _ad(i):
    """세로 광고 한 장(512×1024). 상표는 모두 지어낸 이름."""
    W, H = 512, 1024; c = i % 16
    if c == 0:       # 음료
        im = _grad(W, H, (250, 246, 236), (240, 214, 190)); d = ImageDraw.Draw(im); d.ellipse([40, 230, 472, 662], fill=(230, 60, 44))
        d.rounded_rectangle([176, 220, 336, 700], 34, fill=(24, 26, 32)); d.rounded_rectangle([176, 220, 226, 700], 34, fill=(70, 76, 90)); d.ellipse([184, 206, 328, 244], fill=(190, 194, 204))
        for k in range(5): d.polygon([(176, 330 + k * 60), (336, 290 + k * 60), (336, 312 + k * 60), (176, 352 + k * 60)], fill=(250, 200, 60) if k % 2 else (230, 60, 44))
        _txt(d, (256, 104), "KOMA", 150, (24, 26, 32), maxw=440); _txt(d, (256, 800), "잠들지 않는 맛", 58, (24, 26, 32), maxw=440); _txt(d, (256, 890), "ZERO SLEEP", 40, (230, 60, 44))
    elif c == 1:
        im = _grad(W, H, (252, 206, 48), (240, 150, 30)); _portrait(im, 256, 470, 205, (244, 200, 170), (24, 20, 30), (30, 32, 44), lens=(20, 200, 196), long=False)
        d = ImageDraw.Draw(im); _txt(d, (256, 130), "VESKA", 140, (24, 20, 30), maxw=450); d.rectangle([0, 900, W, H], fill=(24, 20, 30)); _txt(d, (256, 960), "보이는 만큼 산다", 50, (252, 206, 48), maxw=450)
    elif c == 2:     # 라면
        im = _grad(W, H, (150, 24, 24), (70, 8, 16)); d = ImageDraw.Draw(im); _txt(d, (256, 170), "라면", 230, (255, 226, 170), maxw=450)
        for k in range(3): d.line(_bez([(170 + k * 80, 480), ((130 + k * 80, 420), (230 + k * 80, 380), (180 + k * 80, 310))]), fill=(255, 235, 210), width=9)
        d.ellipse([60, 500, 452, 610], fill=(255, 200, 110)); d.pieslice([60, 370, 452, 790], 0, 180, fill=(240, 236, 226)); d.rectangle([60, 552, 452, 580], fill=(240, 236, 226)); d.ellipse([84, 515, 428, 596], fill=(224, 140, 60))
        for k in range(9): d.arc([100 + k * 30, 510, 180 + k * 30, 590], 200, 340, fill=(255, 226, 150), width=7)
        d.ellipse([290, 520, 366, 572], fill=(255, 250, 240)); d.ellipse([312, 532, 346, 560], fill=(250, 170, 40)); d.line([(330, 520), (500, 330)], fill=(60, 30, 20), width=12); d.line([(356, 526), (512, 356)], fill=(60, 30, 20), width=12)
        _txt(d, (256, 880), "골목 끝 24시", 64, (255, 226, 170), maxw=450)
    elif c == 3:
        im = _grad(W, H, (96, 44, 150), (28, 12, 60), .3); _portrait(im, 256, 500, 215, (250, 206, 176), (252, 208, 70), (226, 226, 236)); d = ImageDraw.Draw(im); _txt(d, (256, 130), "MIRU", 190, (252, 208, 70), maxw=460); _txt(d, (256, 960), "새 얼굴 · 하루 완성", 46, (240, 230, 255), maxw=460)
    elif c == 4:     # 칩
        im = _grad(W, H, (10, 70, 78), (4, 20, 30)); d = ImageDraw.Draw(im)
        for k in range(9):
            y = 300 + k * 46; d.line([(0, y - 60), (90, y - 60), (150, y), (362, y), (422, y - 60), (512, y - 60)], fill=(40, 200, 190), width=5)
            d.line([(110 + k * 36, 220), (110 + k * 36, 740)], fill=(30, 140, 140), width=4)
        d.rounded_rectangle([130, 300, 382, 650], 26, fill=(18, 22, 28)); d.rounded_rectangle([160, 330, 352, 620], 16, outline=(120, 255, 236), width=6); _txt(d, (256, 475), "V9", 130, (120, 255, 236))
        _txt(d, (256, 120), "신경칩", 130, (230, 255, 250), maxw=450); _txt(d, (256, 880), "머리에 한 칸 더", 56, (230, 255, 250), maxw=450)
    elif c == 5:     # 향수
        im = _grad(W, H, (22, 18, 16), (70, 50, 26)); d = ImageDraw.Draw(im); d.rectangle([150, 380, 362, 740], fill=(214, 160, 70)); d.rectangle([150, 380, 204, 740], fill=(250, 214, 130)); d.rectangle([176, 440, 336, 700], fill=(120, 78, 26)); d.rectangle([214, 300, 298, 380], fill=(30, 26, 24)); d.rectangle([214, 300, 236, 380], fill=(90, 80, 70))
        _txt(d, (256, 570), "9", 150, (250, 220, 150)); _txt(d, (256, 150), "NOCTE", 130, (250, 220, 150), maxw=440); _txt(d, (256, 870), "밤을 입다", 66, (250, 220, 150))
    elif c == 6:     # 자동차
        im = _grad(W, H, (255, 120, 60), (120, 30, 110)); d = ImageDraw.Draw(im); d.ellipse([96, 260, 416, 580], fill=(255, 226, 120))
        for k in range(6): d.rectangle([90, 430 + k * 28, 424, 438 + k * 28 + k * 2], fill=_mix((255, 120, 60), (120, 30, 110), .45 + .03 * k))
        d.polygon(_bez([(40, 720), ((60, 650), (150, 640), (190, 630)), ((240, 560), (330, 560), (380, 632)), ((450, 640), (480, 670), (478, 720))]), fill=(20, 12, 26)); d.ellipse([92, 676, 172, 756], fill=(20, 12, 26)); d.ellipse([350, 676, 430, 756], fill=(20, 12, 26)); d.ellipse([114, 698, 150, 734], fill=(255, 200, 120)); d.ellipse([372, 698, 408, 734], fill=(255, 200, 120))
        _txt(d, (256, 140), "ORBIN", 140, (255, 244, 224), maxw=450); _txt(d, (256, 880), "땅에서 떠나라", 60, (255, 244, 224), maxw=450)
    elif c == 7:
        im = _grad(W, H, (226, 40, 44), (150, 14, 30)); _portrait(im, 262, 520, 230, (255, 220, 206), (26, 10, 16), (26, 10, 16), lens=(26, 10, 16), side=-1, lips=(226, 40, 44), long=False); d = ImageDraw.Draw(im)
        for y in range(0, H, 16): d.line([(0, y), (W, y)], fill=(150, 14, 30), width=2)
        _txt(d, (256, 140), "RAUS", 200, (255, 240, 230), maxw=460); _txt(d, (256, 970), "LIVE 23:00", 60, (255, 240, 230))
    elif c == 8:     # 이 세계의 작가
        im = Image.new("RGB", (W, H), (12, 6, 26)); A = Image.new("RGB", (W, H)); B = Image.new("RGB", (W, H)); _txt(ImageDraw.Draw(A), (240, 470), "V", 640, (255, 0, 200)); _txt(ImageDraw.Draw(B), (272, 486), "V", 640, (0, 240, 255))
        im = ImageChops.add(im, ImageChops.add(A, B)); d = ImageDraw.Draw(im); _txt(d, (256, 880), "NEON-V", 100, (250, 240, 255), maxw=440)
        for y in range(120, 800, 90): d.rectangle([0, y, W, y + 7], fill=(12, 6, 26))
    elif c == 9:     # 알약
        im = _grad(W, H, (176, 236, 216), (96, 190, 184)); d = ImageDraw.Draw(im)
        for (x, y, a, col) in ((170, 330, -30, (240, 80, 90)), (330, 470, 20, (250, 200, 70)), (190, 620, 50, (60, 90, 170))):
            p = Image.new("RGBA", (260, 110)); q = ImageDraw.Draw(p); q.rounded_rectangle([0, 0, 259, 109], 54, fill=(250, 250, 250, 255)); q.rounded_rectangle([0, 0, 150, 109], 54, fill=col + (255,)); q.rectangle([100, 0, 130, 109], fill=col + (255,)); q.rounded_rectangle([30, 16, 230, 34], 9, fill=(255, 255, 255, 130)); p = p.rotate(a, expand=True, resample=Image.BICUBIC); im.paste(p, (x - p.width // 2, y - p.height // 2), p)
        _txt(d, (256, 130), "WAKE", 170, (20, 60, 70), maxw=450); _txt(d, (256, 850), "사흘은 거뜬", 74, (20, 60, 70), maxw=450)
    elif c == 10:    # 눈
        im = _grad(W, H, (20, 24, 40), (60, 30, 70)); d = ImageDraw.Draw(im); d.polygon(_bez([(20, 480), ((150, 310), (360, 310), (492, 480)), ((360, 640), (150, 640), (20, 480))]), fill=(244, 236, 230))
        for r, col in ((130, (30, 110, 120)), (112, (60, 210, 200)), (80, (20, 70, 90)), (52, (8, 8, 14))): d.ellipse([256 - r, 476 - r, 256 + r, 476 + r], fill=col)
        for k in range(24): a = k * math.pi / 12; d.line([(256 + 84 * math.cos(a), 476 + 84 * math.sin(a)), (256 + 110 * math.cos(a), 476 + 110 * math.sin(a))], fill=(20, 90, 100), width=4)
        d.ellipse([200, 414, 236, 450], fill=(255, 255, 255)); _txt(d, (256, 150), "기계눈", 130, (244, 236, 230), maxw=450); _txt(d, (256, 850), "반값 · 오늘만", 70, (120, 255, 236), maxw=450)
    elif c == 11:    # 이세계
        im = _grad(W, H, (255, 190, 110), (90, 40, 120)); d = ImageDraw.Draw(im); d.ellipse([146, 300, 366, 520], fill=(255, 244, 210))
        for k in range(12): x = k * 44; h = 120 + (k * 73) % 210; d.rectangle([x, 800 - h, x + 40, 1024], fill=(44, 20, 66))
        d.polygon([(236, 800), (240, 660), (228, 620), (244, 560), (268, 560), (284, 620), (272, 660), (276, 800)], fill=(14, 8, 26)); d.ellipse([240, 524, 272, 562], fill=(14, 8, 26)); d.rectangle([0, 800, W, H], fill=(14, 8, 26)); _txt(d, (256, 150), "떠나자", 150, (255, 250, 236), maxw=450); _txt(d, (256, 910), "외곽행 매일 출발", 52, (255, 220, 170), maxw=450)
    elif c == 12:    # 공연
        im = Image.new("RGB", (W, H), (8, 10, 14)); d = ImageDraw.Draw(im)
        for k in range(16):
            h = int(120 + 260 * abs(math.sin(k * .9) * math.cos(k * .37))); col = tuple(int(255 * v) for v in colorsys.hsv_to_rgb(.42 + k * .02, .7, 1)); d.rounded_rectangle([20 + k * 30, 540 - h, 40 + k * 30, 540 + h], 10, fill=col)
        _txt(d, (256, 100), "PULSE", 130, (230, 255, 240), maxw=450); _txt(d, (256, 930), "지하 3층 · 새벽까지", 48, (230, 255, 240), maxw=450)
    elif c == 13:    # 잉어 은행
        im = _grad(W, H, (8, 86, 96), (4, 30, 50)); d = ImageDraw.Draw(im)
        for (oy, col, fl) in ((360, (255, 112, 50), 1), (620, (250, 246, 238), -1)):
            Q = lambda x, y: (256 + fl * x, oy + y)
            d.polygon(_bez([Q(-190, 0), (Q(-130, -90), Q(20, -90), Q(110, -10)), (Q(150, -60), Q(190, -80), Q(216, -84)), (Q(190, -20), Q(190, 20), Q(216, 84)), (Q(190, 70), Q(150, 50), Q(110, 14)), (Q(20, 90), Q(-130, 80), Q(-190, 0))]), fill=col)
            for x in (-90, -20, 50): d.ellipse([Q(x, 0)[0] - 24, oy - 36, Q(x, 0)[0] + 24, oy + 6], fill=_mix(col, (190, 30, 30), .6))
            d.ellipse([Q(-150, 0)[0] - 8, oy - 20, Q(-150, 0)[0] + 8, oy - 4], fill=(10, 10, 14))
        _txt(d, (256, 140), "KOI", 210, (255, 236, 200)); _txt(d, (256, 880), "당신의 빚, 환영", 60, (255, 236, 200), maxw=450)
    elif c == 14:    # 꼬치
        im = _grad(W, H, (30, 26, 24), (90, 40, 16)); d = ImageDraw.Draw(im)
        for q, x in enumerate((130, 256, 382)):
            d.line([(x, 270), (x, 800)], fill=(210, 170, 110), width=10)
            for k in range(4): d.rounded_rectangle([x - 50, 300 + k * 104, x + 50, 388 + k * 104], 22, fill=((196, 92, 40), (120, 170, 70), (224, 130, 50))[(k + q) % 3]); d.arc([x - 38, 308 + k * 104, x + 38, 360 + k * 104], 190, 320, fill=(255, 220, 160), width=6)
        _txt(d, (256, 140), "꼬치", 200, (255, 190, 90)); _txt(d, (256, 910), "불향 그대로", 66, (255, 226, 180), maxw=450)
    else:            # 집 광고
        im = _grad(W, H, (120, 190, 220), (236, 226, 206)); d = ImageDraw.Draw(im)
        for (x, w, h, col) in ((60, 110, 400, (90, 110, 130)), (190, 150, 560, (60, 74, 92)), (360, 100, 330, (110, 126, 140))):
            d.rectangle([x, 820 - h, x + w, 820], fill=col)
            for yy in range(820 - h + 16, 810, 26):
                for xx in range(x + 10, x + w - 12, 22): d.rectangle([xx, yy, xx + 12, yy + 14], fill=(255, 236, 170) if (xx * 7 + yy) % 5 < 2 else _mix(col, (0, 0, 0), .3))
        d.rectangle([0, 820, W, H], fill=(24, 40, 56)); _txt(d, (256, 120), "하늘집", 140, (24, 40, 56), maxw=450); _txt(d, (256, 910), "3평 · 창문 있음", 62, (255, 236, 170), maxw=450)
    return im


AD_WIDE = ["KOMA", "VESKA", "라면 24", "MIRU", "신경칩", "NOCTE", "ORBIN", "RAUS", "NEON-V", "WAKE", "기계눈", "떠나자", "PULSE", "KOI", "꼬치", "하늘집"]


def led_atlas():
    """LED 화면 모음 2048×2048(칸 배치는 nv_textures.led_uv 와 같다): 위 절반 가로 16장(512×256), 아래 절반 세로 16장(256×512)."""
    at = Image.new("RGB", (2048, 2048))
    def panel(im, w, h):        # LED 줄무늬 + 얇은 검은 틀
        a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32).copy(); a[::4] *= .72; a[:, ::4] *= .86
        q = _img(a); ImageDraw.Draw(q).rectangle([0, 0, w - 1, h - 1], outline=(0, 0, 0), width=4); return q
    for i in range(16):
        ad = _ad(i); at.paste(panel(ad, 256, 512), ((i % 8) * 256, 1024 + (i // 8) * 512))
        wd = Image.new("RGB", (1024, 512), ad.getpixel((8, 1000 if i % 2 else 8))); wd.paste(ad.crop((0, 250, 512, 762)), (0 if i % 2 else 512, 0)); d = ImageDraw.Draw(wd)
        bg = wd.getpixel((1000 if i % 2 else 8, 40)); fg = (250, 246, 236) if sum(bg) < 380 else (20, 18, 26); x = 768 if i % 2 else 256
        _txt(d, (x, 230), AD_WIDE[i], 170, fg, maxw=450); d.rectangle([x - 150, 350, x + 150, 358], fill=fg)
        at.paste(panel(wd, 512, 256), ((i % 4) * 512, (i // 4) * 256))
    return at


# ───────── 덧붙이는 그림(벽보·낙서·맨홀·얼룩). 바탕이 투명하다 ─────────
DECAL_N = 5          # 가로·세로 다섯 칸, 한 칸 256 px
DECALS = {"poster": range(0, 8), "graf": range(8, 15), "manhole": (15,), "grate": (16,), "oil": (17, 18), "paper": (19, 20), "leak": (21, 22), "arrow": (23,), "patch": (24,)}


def decal_uv(i):
    c, r = i % DECAL_N, i // DECAL_N; e = .004; return (c / DECAL_N + e, 1 - (r + 1) / DECAL_N + e, (c + 1) / DECAL_N - e, 1 - r / DECAL_N - e)


def decal_atlas(seed=91):
    rng = random.Random(seed); C = 256; im = Image.new("RGBA", (C * DECAL_N, C * DECAL_N), (0, 0, 0, 0)); R = np.random.RandomState(seed)
    def put(i, c): im.paste(c, ((i % DECAL_N) * C, (i // DECAL_N) * C))
    def rough_edge(c, amt=.5):                                       # 찢기고 바랜 가장자리
        a = np.asarray(c, np.float32).copy(); n = _noise(C, 24, .5, rng.randrange(999), wrap=False) + _noise(C, 8, .3, rng.randrange(999), wrap=False); a[..., 3] *= (n > -amt - .35); a[..., :3] *= (.80 + .2 * np.clip(n + .6, 0, 1))[..., None]; return _img4(a)
    txt = ["실종", "방 있음", "VOTE 0", "임플란트 반값", "LIVE 금요일", "구함", "NO DATA", "혁명?"]; pal = two([((196, 186, 160), (30, 26, 24)), ((172, 44, 34), (236, 224, 196)), ((28, 60, 70), (214, 190, 90)), ((210, 170, 46), (24, 20, 18)), ((36, 34, 40), (210, 60, 120)), ((186, 190, 186), (150, 30, 26))], [((150, 144, 170), (34, 20, 60)), ((112, 26, 82), (236, 214, 236)), ((30, 40, 100), (150, 190, 255)), ((132, 84, 128), (30, 10, 40)), ((30, 26, 46), (200, 60, 160)), ((146, 150, 178), (80, 30, 126))])
    for k, i in enumerate(DECALS["poster"]):
        c = Image.new("RGBA", (C, C), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
        for (x, y, w, h) in ((22 + rng.randint(-8, 8), 14, 118, 170), (128, 40 + rng.randint(-10, 20), 110, 160)) if k % 2 else ((40, 10, 170, 236),):
            bg, fg = rng.choice(pal); d.rectangle([x, y, x + w, y + h], fill=bg + (255,)); t = rng.choice(txt); f = ImageFont.truetype(F_KR, 40)
            sz = int(40 * min(2.2, (w - 14) / max(1, d.textlength(t, font=f)))); d.text((x + w / 2, y + h * .16), t, font=ImageFont.truetype(F_KR, sz), fill=fg + (255,), anchor="mm")
            cx, cy = x + w / 2, y + h * .55; q = w * .28; d.ellipse([cx - q * .62, cy - q, cx + q * .62, cy + q * .5], fill=fg + (255,)); d.pieslice([cx - q * 1.3, cy + q * .3, cx + q * 1.3, cy + q * 2.6], 180, 360, fill=fg + (255,))
            for j in range(3): d.rectangle([x + 10, y + h - 26 + j * 7, x + w - 10 - rng.randint(0, 40), y + h - 23 + j * 7], fill=fg + (230,))
        put(i, rough_edge(c))
    dull = lambda c: tuple(int(v * .52 + 14) for v in c)
    tags = ["NOVA", "V", "깨어나", "0x00", "RUN!", "신경", "ㅋㅋㅋ"]; ink = [dull(c) for c in ((220, 60, 120), (60, 200, 190), (230, 190, 60), (225, 225, 220), (230, 90, 50), (120, 200, 90), (150, 110, 220))]
    for k, i in enumerate(DECALS["graf"]):
        c = Image.new("RGBA", (C, C), (0, 0, 0, 0)); d = ImageDraw.Draw(c); w = tags[k]; f = ImageFont.truetype(F_BLACK if w.isascii() else F_KR, 100); sz = int(100 * min(1.6, 200 / max(1, d.textlength(w, font=f)))); f = ImageFont.truetype(F_BLACK if w.isascii() else F_KR, sz)
        d.text((C / 2 + 5, C / 2 + 6), w, font=f, fill=(12, 12, 14, 235), anchor="mm", stroke_width=9, stroke_fill=(12, 12, 14, 235)); d.text((C / 2, C / 2), w, font=f, fill=ink[k] + (240,), anchor="mm", stroke_width=3, stroke_fill=tuple(min(255, v + 18) for v in ink[k]) + (240,))
        for _ in range(7): x = rng.randint(40, 216); y = C // 2 + rng.randint(10, 40); d.line([(x, y), (x, y + rng.randint(20, 70))], fill=ink[k] + (190,), width=3)
        c = c.rotate(rng.uniform(-9, 9), resample=Image.BICUBIC); a = np.asarray(c, np.float32).copy(); a[..., 3] *= np.clip(_noise(C, 10, .35, k, wrap=False) + 1.0, .2, 1); put(i, _img4(a))
    c = Image.new("RGBA", (C, C), (0, 0, 0, 0)); d = ImageDraw.Draw(c); d.ellipse([8, 8, 248, 248], fill=(48, 47, 46, 255)); d.ellipse([20, 20, 236, 236], outline=(18, 18, 18, 255), width=6)
    for x in range(40, 220, 20):
        for y in range(40, 220, 20):
            if math.hypot(x - 128, y - 128) < 92: d.rectangle([x, y, x + 9, y + 9], fill=(74, 72, 70, 255))
    put(15, c)
    c = Image.new("RGBA", (C, C), (0, 0, 0, 0)); d = ImageDraw.Draw(c); d.rectangle([6, 60, 250, 196], fill=(58, 57, 55, 255))
    for x in range(16, 246, 14): d.rectangle([x, 72, x + 7, 184], fill=(6, 6, 7, 255))
    put(16, c)
    yy, xx = np.mgrid[0:C, 0:C] / C - .5
    for i, col in ((17, (10, 10, 11)), (18, (16, 13, 10)), (21, (8, 8, 9)), (22, (52, 30, 16)), (24, (28, 28, 30))):
        n = _noise(C, 40, .12, i, wrap=False) + _noise(C, 14, .05, i + 5, wrap=False)
        if i in (17, 18): al = np.clip((.36 + n - np.hypot(xx, yy)) * 5, 0, .85)
        elif i == 24: al = np.clip((.42 + n * .3 - np.maximum(abs(xx), abs(yy))) * 14, 0, .9)
        else: st_ = np.asarray(Image.fromarray(np.repeat(R.normal(0, 1, (1, 40)).astype(np.float32), 4, 0), mode="F").resize((C, C), Image.BICUBIC)); al = np.clip(st_ * .5 + .1, 0, 1) * np.clip(.5 - yy, 0, 1) ** 1.3 * np.clip((.5 - abs(xx)) * 6, 0, 1) * .85
        put(i, _img4(np.dstack([np.full((C, C), v, np.float32) for v in col] + [al * 255])))
    for i in (19, 20):
        c = Image.new("RGBA", (C, C), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
        for _ in range(9):
            x, y, a, w, h = rng.uniform(40, 216), rng.uniform(40, 216), rng.uniform(0, 3), rng.uniform(10, 26), rng.uniform(8, 18); q = [(x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a)) for u, v in ((-w, -h), (w, -h), (w, h), (-w, h))]; g = rng.randint(90, 180); d.polygon(q, fill=(g, g, int(g * .93), 255))
            if NEON:      # 가까이서 흰 조각으로 보이지 않게: 접힌 자국·제목·글줄·그림 칸(뽑는 난수는 위와 섞이지 않게 자리로 정한다)
                f = lambda u, v: (x + u * w * math.cos(a) - v * h * math.sin(a), y + u * w * math.sin(a) + v * h * math.cos(a)); ink = (int(g * .28), int(g * .26), int(g * .36), 255); k = int(x * 7 + y * 3) % 3; d.line([f(-1, .02), f(1, .02)], fill=(int(g * .78),) * 3 + (255,), width=1)
                d.polygon([f(-.8, -.82), f((-.05, .8, .3)[k], -.82), f((-.05, .8, .3)[k], -.52), f(-.8, -.52)], fill=((ink, (int(g * .62), int(g * .22), int(g * .55), 255), (int(g * .28), int(g * .36), int(g * .72), 255))[k]))
                for m in range(5): d.line([f(-.8, -.32 + m * .24), f((.78, .62, .74, .35, .70)[(m + k) % 5], -.32 + m * .24)], fill=ink, width=1)
                if k == 0: d.polygon([f(.15, -.82), f(.8, -.82), f(.8, -.42), f(.15, -.42)], fill=(int(g * .5), int(g * .5), int(g * .62), 255))
        put(i, c)
    return im


def _img4(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")
