"""NEON-V 풍 질감 그림을 코드로 그린다(건물 창 · 간판 모음 · 바닥).

왜: 사용자가 보여 준 NEON-V 미디어 아트의 느낌(어두운 남보라 벽 + 마젠타·시안 창/네온 + 홀로그램 간판)을
    사진·남의 그림 없이 순수 코드로 낸다. 외부 이미지를 쓰지 않으므로 공개 저장소에 둬도 된다.
    건물은 창 질감을 되풀이(repeat)해 입히므로 그림은 칸 단위로 이어 붙을 수 있게 그린다.
팔레트: media-art-writer 의 NEON-V 설정 #FF00FF #00FFFF #1A0033 #FF6B35.
"""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

MAG, CYA, IND, ORA = (255, 0, 255), (0, 255, 255), (26, 0, 51), (255, 107, 53)
BLU, VIO = (70, 120, 255), (150, 70, 255)     # 새 기준 그림(2026-12-13)이 파랑·보라가 중심이라 더했다
WHT = (235, 240, 255)
FONT_LAT = "/usr/share/fonts/opentype/inter/Inter-Light.otf"
FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_JP = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"

# 한 장 = 창 8×8칸. 창 한 칸 가로 2.6 m, 세로 3.2 m 로 입힌다(건물 쪽 UV 가 이 값을 쓴다).
TILE_PX = 512
CELLS = 8
WIN_W, WIN_H = 1.9, 2.8
TILE_W, TILE_H = WIN_W * CELLS, WIN_H * CELLS      # 20.8 m × 25.6 m

# 테마: (켜진 창 비율, 색 가중치 {색:가중}, 세로띠 확률, 가로띠, 벽 기본색)
THEMES = {
    "mag":   dict(lit=.30, cols={MAG: 5, ORA: 1, WHT: .4}, strip=.18, band=MAG, wall=(24, 14, 46)),
    "cya":   dict(lit=.28, cols={CYA: 5, WHT: .6, (60, 120, 255): 2}, strip=.18, band=CYA, wall=(14, 20, 48)),
    "mix":   dict(lit=.34, cols={MAG: 3, CYA: 3, WHT: .4, ORA: 1}, strip=.22, band=CYA, wall=(20, 16, 46)),
    "dark":  dict(lit=.10, cols={ORA: 3, MAG: 1, WHT: 1}, strip=.04, band=ORA, wall=(16, 12, 30)),
    "glass": dict(lit=.0, cols={CYA: 1}, strip=.0, band=CYA, wall=(10, 14, 40), glass=True),
    "blu":   dict(lit=.34, cols={BLU: 5, CYA: 2, VIO: 2, WHT: .5}, strip=.2, band=BLU, wall=(12, 14, 40)),
    "vio":   dict(lit=.32, cols={VIO: 5, MAG: 2, BLU: 2, WHT: .4}, strip=.18, band=VIO, wall=(18, 12, 44)),
    "ora":   dict(lit=.26, cols={ORA: 4, WHT: 2, MAG: 1}, strip=.10, band=MAG, wall=(24, 14, 36)),
}


def _pick(rng, cols):
    ks = list(cols); return rng.choices(ks, [cols[k] for k in ks])[0]


def facade_tile(theme, seed=1):
    """창 질감 한 장 → (바탕색 그림, 빛 그림). 둘 다 RGB, TILE_PX 정사각."""
    th = THEMES[theme]; rng = random.Random(seed)
    cp = TILE_PX // CELLS
    base = Image.new("RGB", (TILE_PX, TILE_PX), th["wall"]); bd = ImageDraw.Draw(base)
    emi = Image.new("RGB", (TILE_PX, TILE_PX), (0, 0, 0)); ed = ImageDraw.Draw(emi)
    glass = th.get("glass")
    # 판 이음선(바탕만 살짝 밝게)
    for c in range(CELLS + 1):
        bd.line([(c * cp, 0), (c * cp, TILE_PX)], fill=tuple(min(255, v + 10) for v in th["wall"]), width=2)
    for r in range(CELLS + 1):
        bd.line([(0, r * cp), (TILE_PX, r * cp)], fill=tuple(min(255, v + 14) for v in th["wall"]), width=2)
    strip_cols = [c for c in range(CELLS) if rng.random() < th["strip"]]
    rowk = [rng.choice((.4, .8, 1.3, 1.7)) for _ in range(CELLS)]     # 층마다 켜진 정도가 다르다
    for r in range(CELLS):
        for c in range(CELLS):
            x0, y0 = c * cp + 9, r * cp + 11
            x1, y1 = (c + 1) * cp - 9, (r + 1) * cp - 8
            if glass:
                bd.rectangle([x0 - 9, y0 - 9, x1 + 9, y1 + 7], fill=(8, 12, 34))
                continue
            bd.rectangle([x0, y0, x1, y1], fill=(6, 5, 16))
            if c in strip_cols:
                continue
            if rng.random() < min(.9, th["lit"] * 1.35) * rowk[r]:
                col = _pick(rng, th["cols"]); k = rng.uniform(.5, 1.0)
                c2 = tuple(int(v * k) for v in col)
                st = rng.random()
                # 네온은 면이 아니라 가는 선으로: 가로 줄 하나 / 두 줄 / 가는 테두리
                if st < .45:
                    ed.line([(x0, (y0 + y1) // 2), (x1, (y0 + y1) // 2)], fill=c2, width=2)
                elif st < .75:
                    ed.line([(x0, y0 + 8), (x1, y0 + 8)], fill=c2, width=1); ed.line([(x0, y1 - 8), (x1, y1 - 8)], fill=c2, width=1)
                else:
                    ed.rectangle([x0, y0, x1, y1], outline=c2, width=1)
    if glass:   # 유리 커튼월: 층마다 가로 빛줄 + 몇 개 세로 빛줄
        for r in range(CELLS):
            y = r * cp + cp - 6
            ed.line([(0, y), (TILE_PX, y)], fill=tuple(int(v * .6) for v in th["band"]), width=1)
        for c in range(CELLS):
            if c % 2 == 0:
                ed.line([(c * cp, 0), (c * cp, TILE_PX)], fill=(0, 80, 100), width=1)
        for _ in range(14):
            c, r = rng.randrange(CELLS), rng.randrange(CELLS)
            ed.line([(c * cp + 8, r * cp + 28), ((c + 1) * cp - 8, r * cp + 28)], fill=(90, 160, 255), width=2)
    for c in strip_cols:     # 세로 빛띠(네온 관)
        col = _pick(rng, th["cols"])
        ed.line([(c * cp + cp // 2, 0), (c * cp + cp // 2, TILE_PX)], fill=col, width=2)
    # 한 층에 한 줄: 층 경계의 가는 빛줄(가끔)
    if not glass and rng.random() < .8:
        r = rng.randrange(CELLS)
        ed.line([(0, r * cp), (TILE_PX, r * cp)], fill=tuple(int(v * .8) for v in th["band"]), width=1)
    # 번짐 느낌: 빛 그림만 살짝 흐리게 하고 원본과 섞는다. 가장자리가 이어지도록 3×3 으로 붙여 흐린 뒤 가운데를 자른다.
    big = Image.new("RGB", (TILE_PX * 3, TILE_PX * 3))
    for i in range(3):
        for j in range(3):
            big.paste(emi, (i * TILE_PX, j * TILE_PX))
    blur = big.filter(ImageFilter.GaussianBlur(3)).crop((TILE_PX, TILE_PX, TILE_PX * 2, TILE_PX * 2))
    emi = Image.fromarray(np.clip(np.asarray(emi, np.float32) + np.asarray(blur, np.float32) * .5, 0, 255).astype(np.uint8))
    # 바탕 거칠기(얼룩)
    a = np.asarray(base, np.float32)
    nz = np.random.RandomState(seed).normal(0, 3.0, a.shape[:2])[..., None]
    base = Image.fromarray(np.clip(a + nz, 0, 255).astype(np.uint8))
    return base, emi


# ───────── 간판 모음: 512×256 칸 4열×8행 = 2048×2048 ─────────
SIGN_CW, SIGN_CH = 512, 256
SIGN_COLS, SIGN_ROWS = 4, 8
SIGN_WORDS = ["NEON-V", "シナプス", "RIFT", "BIO MOD", "CHIP", "24H", "ラーメン", "DATA BAR", "ARCADE", "HOLO", "ネオン", "CYBER",
              "NOODLE", "SYNC", "ハック", "V-09", "MOD SHOP", "LINK", "夜市", "OPEN"]


def _text(d, xy, word, size, fill, maxw=440, mono=False):
    """글자 쓰기: 한글자 폰트가 없는 가나는 일본어 고딕으로, 칸을 넘으면 글자 크기를 줄인다."""
    path = (FONT_MONO if mono else FONT_LAT) if word.isascii() else FONT_JP
    f = ImageFont.truetype(path, size)
    while f.getlength(word) > maxw and size > 20:
        size -= 6; f = ImageFont.truetype(path, size)
    d.text(xy, word, font=f, fill=fill, anchor="mm")


def _glow(img, r=6, k=.9):
    b = img.filter(ImageFilter.GaussianBlur(r))
    return Image.fromarray(np.clip(np.asarray(img, np.float32) + np.asarray(b, np.float32) * k * 1.6, 0, 255).astype(np.uint8))


def _sign_cell(idx, rng):
    W, H = SIGN_CW, SIGN_CH
    im = Image.new("RGB", (W, H), (0, 0, 0)); d = ImageDraw.Draw(im)
    a, b = [(VIO, CYA), (CYA, MAG), (BLU, MAG), (MAG, CYA), (BLU, CYA), (ORA, MAG)][idx % 6]
    bg = tuple(int(v * .03) for v in a)
    d.rectangle([0, 0, W, H], fill=bg)
    d.rectangle([6, 6, W - 7, H - 7], outline=a, width=2)
    d.rectangle([14, 14, W - 15, H - 15], outline=tuple(int(v * .5) for v in a), width=1)
    kind = idx % 8
    if kind == 0:     # 큰 글자 한 줄
        _text(d, (W // 2, H // 2), SIGN_WORDS[idx % len(SIGN_WORDS)], 100, b)
    elif kind == 1:   # 가타카나 두 줄 + 막대
        _text(d, (W // 2, H * .32), SIGN_WORDS[(idx * 3) % len(SIGN_WORDS)], 78, b)
        _text(d, (W // 2, H * .72), SIGN_WORDS[(idx * 5 + 1) % len(SIGN_WORDS)], 60, a, mono=True)
    elif kind == 2:   # 화살표 줄무늬(그림 속 바닥 표지 같은)
        for i in range(5):
            x = 40 + i * 90
            d.line([(x, 50), (x + 60, H // 2), (x, H - 50)], fill=a if i % 2 else b, width=3)
    elif kind == 3:   # 동심원 + 십자
        c = (W // 2, H // 2)
        for i, r in enumerate((100, 76, 52, 28)):
            d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], outline=(a, b)[i % 2], width=2)
        d.line([(c[0] - 118, c[1]), (c[0] + 118, c[1])], fill=WHT, width=1); d.line([(c[0], 10), (c[0], H - 10)], fill=WHT, width=1)
    elif kind == 4:   # 막대 그래프 + 눈금
        for i in range(14):
            h = rng.randint(30, H - 70); x = 30 + i * 32
            d.rectangle([x, H - 40 - h, x + 20, H - 40], outline=(a, b)[i % 2], width=2)
        d.line([(24, H - 36), (W - 24, H - 36)], fill=WHT, width=1)
    elif kind == 5:   # 육각 무늬
        for r in range(4):
            for c in range(9):
                cx = 40 + c * 52 + (26 if r % 2 else 0); cy = 40 + r * 46
                pts = [(cx + 22 * math.cos(math.pi / 3 * k), cy + 22 * math.sin(math.pi / 3 * k)) for k in range(6)]
                d.polygon(pts, outline=(a, b)[(r + c) % 2], width=1)
    elif kind == 6:   # 바코드 + 숫자
        x = 40
        while x < W - 40:
            w = rng.choice((1, 2, 3)); d.rectangle([x, 40, x + w, H - 90], fill=b); x += w + rng.choice((5, 8))
        d.text((W // 2, H - 48), "%d%d-%04d" % (rng.randint(1, 9), rng.randint(1, 9), rng.randint(0, 9999)), font=ImageFont.truetype(FONT_MONO, 44), fill=a, anchor="mm")
    else:             # 얼굴 아이콘(홀로그램 사람 머리 윤곽) + 데이터 줄
        c = (W // 3, H // 2)
        d.ellipse([c[0] - 62, c[1] - 78, c[0] + 62, c[1] + 70], outline=b, width=2)
        d.line([(c[0] - 46, c[1] - 4), (c[0] + 46, c[1] - 4)], fill=a, width=2)
        for i in range(5):
            d.line([(W // 2 + 30, 58 + i * 36), (W // 2 + 30 + rng.randint(60, 180), 58 + i * 36)], fill=(a, b)[i % 2], width=2)
    return _glow(im, 7)


def sign_atlas(seed=3):
    rng = random.Random(seed)
    atlas = Image.new("RGB", (SIGN_CW * SIGN_COLS, SIGN_CH * SIGN_ROWS))
    for i in range(SIGN_COLS * SIGN_ROWS):
        atlas.paste(_sign_cell(i, rng), ((i % SIGN_COLS) * SIGN_CW, (i // SIGN_COLS) * SIGN_CH))
    return atlas


def sign_uv(idx):
    """간판 칸 번호 → (u0,v0,u1,v1). v 는 아래가 0(글TF 규약은 빌더가 처리)."""
    c, r = idx % SIGN_COLS, idx // SIGN_COLS
    u0, u1 = c / SIGN_COLS, (c + 1) / SIGN_COLS
    v1 = 1 - r / SIGN_ROWS; v0 = 1 - (r + 1) / SIGN_ROWS
    return u0 + .004, v0 + .004, u1 - .004, v1 - .004


# ───────── 바닥 ─────────
def ground_textures(plan, px=4096, seed=5):
    """구역 계획(zone_plan.json) → (바탕색, 빛) 바닥 그림. 길·공원은 벡터로 칠한다(CLAUDE.md: 항공사진 쓰지 않음).
    길 가장자리에 마젠타/시안 연석 네온, 큰 길 가운데에 점선, 공원은 이세계 뼈대 격자."""
    half = plan["half"]; s = px / (2 * half)
    T = lambda pts: [((x + half) * s, (half - y) * s) for x, y in pts]
    base = Image.new("RGB", (px, px), (12, 8, 26)); bd = ImageDraw.Draw(base)
    emi = Image.new("RGB", (px, px), (0, 0, 0)); ed = ImageDraw.Draw(emi)
    # 구역 바탕(건물 아래 땅): 어두운 남보라 + 미세 격자
    step = 10 * s
    k = 0.0
    while k < px:
        bd.line([(k, 0), (k, px)], fill=(17, 11, 34), width=1); bd.line([(0, k), (px, k)], fill=(17, 11, 34), width=1); k += step
    for p in plan["parks"]:
        bd.polygon(T(p["ext"]), fill=(10, 14, 34))
    for r in plan["roads"]:
        bd.polygon(T(r["ext"]), fill=(20, 14, 40))
        for h in r["holes"]:
            bd.polygon(T(h), fill=(12, 8, 26))
    # 공원: 이세계 뼈대 격자(어두운 시안 선)
    pm = Image.new("L", (px, px), 0); pd = ImageDraw.Draw(pm)
    for p in plan["parks"]:
        pd.polygon(T(p["ext"]), fill=255)
    grid = Image.new("L", (px, px), 0); gd = ImageDraw.Draw(grid)
    k = 0.0
    while k < px:
        gd.line([(k, 0), (k, px)], fill=255, width=1); gd.line([(0, k), (px, k)], fill=255, width=1); k += 5 * s
    # 바닥에는 네온을 쓰지 않는다(네온사인은 건물에만, 사용자 지시 2026-12-13). 공원 격자는 어두운 바탕 선으로만.
    g = np.minimum(np.asarray(pm), np.asarray(grid)).astype(np.float32) / 255
    # 빛 웅덩이: 네온 선 주변으로 번지는 빛을 바탕색에도 섞는다(바닥 반사 느낌)
    small = emi.resize((px // 4, px // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(5)).resize((px, px), Image.BILINEAR)
    wide = emi.resize((px // 8, px // 8), Image.BILINEAR).filter(ImageFilter.GaussianBlur(7)).resize((px, px), Image.BILINEAR)
    b = np.asarray(base, np.float32) + np.asarray(small, np.float32) * .35 + np.asarray(wide, np.float32) * .35
    e2 = np.asarray(emi, np.float32) + np.asarray(small, np.float32) * .30 + np.asarray(wide, np.float32) * .25
    nz = np.random.RandomState(seed).normal(0, 2.0, (px // 8, px // 8))
    nz = np.asarray(Image.fromarray(nz.astype(np.float32), mode="F").resize((px, px), Image.BICUBIC))[..., None]
    base = Image.fromarray(np.clip(b + nz, 0, 255).astype(np.uint8))
    emi = Image.fromarray(np.clip(e2, 0, 255).astype(np.uint8))
    return base, emi
