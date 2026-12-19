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
def _font(*paths):
    """리눅스(클라우드)와 Mac 어느 쪽에서 돌려도 있는 글꼴을 고른다."""
    import os
    return next((p for p in paths if os.path.exists(p)), paths[-1])


FONT_LAT = _font("/usr/share/fonts/opentype/inter/Inter-Light.otf", "/System/Library/Fonts/Avenir Next.ttc")
FONT_MONO = _font("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf")
FONT_KR = _font("/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/System/Library/Fonts/AppleSDGothicNeo.ttc")   # 한글 간판 글꼴(일본어 간판은 쓰지 않는다 — 사용자 2026-12-19 "한국인인데 기분 나쁘다. 전부 한국어로, 영어까지는 괜찮다")

# 한 장 = 창 8×8칸. 창 한 칸 가로 2.6 m, 세로 3.2 m 로 입힌다(건물 쪽 UV 가 이 값을 쓴다).
TILE_PX = 512
CELLS = 8
WIN_W, WIN_H = 1.9, 2.8
TILE_W, TILE_H = WIN_W * CELLS, WIN_H * CELLS      # 20.8 m × 25.6 m

# 테마: (켜진 창 비율, 색 가중치 {색:가중}, 세로띠 확률, 가로띠, 벽 기본색)
THEMES = {
    # wall = 벽 바탕색(2026-12-13 "건물의 색감을 조금 입히고": 어두운 남보라 한 가지에서 여러 톤의 칙칙한 색으로), glassc = 유리 반사색
    "mag":   dict(lit=.30, cols={MAG: 5, ORA: 1, WHT: .4}, strip=.18, band=MAG, wall=(98, 56, 84), glassc=(130, 85, 130)),
    "cya":   dict(lit=.28, cols={CYA: 5, WHT: .6, (60, 120, 255): 2}, strip=.18, band=CYA, wall=(38, 84, 96), glassc=(60, 120, 140)),
    "mix":   dict(lit=.34, cols={MAG: 3, CYA: 3, WHT: .4, ORA: 1}, strip=.22, band=CYA, wall=(62, 64, 92), glassc=(80, 100, 140)),
    "dark":  dict(lit=.10, cols={ORA: 3, MAG: 1, WHT: 1}, strip=.04, band=ORA, wall=(60, 54, 58), glassc=(70, 70, 85)),
    "glass": dict(lit=.0, cols={CYA: 1}, strip=.0, band=CYA, wall=(30, 56, 88), glassc=(90, 135, 175), glass=True),
    "blu":   dict(lit=.34, cols={BLU: 5, CYA: 2, VIO: 2, WHT: .5}, strip=.2, band=BLU, wall=(46, 62, 108), glassc=(70, 95, 150)),
    "vio":   dict(lit=.32, cols={VIO: 5, MAG: 2, BLU: 2, WHT: .4}, strip=.18, band=VIO, wall=(70, 54, 112), glassc=(95, 80, 150)),
    "ora":   dict(lit=.26, cols={ORA: 4, WHT: 2, MAG: 1}, strip=.10, band=MAG, wall=(102, 74, 58), glassc=(120, 100, 80)),
    "sand":  dict(lit=.26, cols={ORA: 3, WHT: 3, CYA: 1}, strip=.06, band=ORA, wall=(110, 101, 86), glassc=(110, 125, 140)),
    "rust":  dict(lit=.24, cols={ORA: 3, WHT: 2, CYA: 1}, strip=.06, band=ORA, wall=(100, 60, 48), glassc=(110, 90, 80)),
    "mint":  dict(lit=.28, cols={CYA: 3, WHT: 2, BLU: 1}, strip=.10, band=CYA, wall=(54, 96, 88), glassc=(70, 120, 110)),
    "slate": dict(lit=.30, cols={BLU: 2, WHT: 3, CYA: 2}, strip=.10, band=BLU, wall=(68, 76, 96), glassc=(90, 105, 130)),
}


def _pick(rng, cols):
    ks = list(cols); return rng.choices(ks, [cols[k] for k in ks])[0]


def facade_tile(theme, seed=1):
    """창 질감 한 장 → (바탕색 그림, 빛 그림, 금속·거칠기 그림). 모두 RGB, TILE_PX 정사각.
    금속·거칠기 그림: G=거칠기, B=금속(glTF 규약). 벽은 거칠고, 창은 유리처럼 매끈하게 반사한다."""
    th = THEMES[theme]; rng = random.Random(seed)
    cp = TILE_PX // CELLS
    base = Image.new("RGB", (TILE_PX, TILE_PX), th["wall"]); bd = ImageDraw.Draw(base)
    emi = Image.new("RGB", (TILE_PX, TILE_PX), (0, 0, 0)); ed = ImageDraw.Draw(emi)
    mr = Image.new("RGB", (TILE_PX, TILE_PX), (255, 168, 30)); md = ImageDraw.Draw(mr)      # 벽: 거칠기 .66, 금속 .12
    GL = (255, 22, 230)                                                                      # 유리: 거칠기 .09, 금속 .9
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
                bd.rectangle([x0 - 7, y0 - 7, x1 + 7, y1 + 5], fill=th["glassc"]); md.rectangle([x0 - 7, y0 - 7, x1 + 7, y1 + 5], fill=GL)
                continue
            bd.rectangle([x0, y0, x1, y1], fill=th["glassc"]); md.rectangle([x0, y0, x1, y1], fill=GL)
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
    return base, emi, mr


# ───────── 간판 모음: 512×256 칸 4열×8행 = 2048×2048 ─────────
SIGN_CW, SIGN_CH = 512, 256
SIGN_COLS, SIGN_ROWS = 4, 8
SIGN_WORDS = ["NEON-V", "시냅스", "RIFT", "BIO MOD", "CHIP", "24H", "라면", "DATA BAR", "ARCADE", "HOLO", "네온", "CYBER",
              "NOODLE", "SYNC", "해킹", "V-09", "MOD SHOP", "LINK", "야시장", "OPEN"]


def _text(d, xy, word, size, fill, maxw=440, mono=False):
    """글자 쓰기: 영어가 아닌 글자(한글)는 한글 고딕으로, 칸을 넘으면 글자 크기를 줄인다."""
    path = (FONT_MONO if mono else FONT_LAT) if word.isascii() else FONT_KR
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
    elif kind == 1:   # 한글 + 영어 두 줄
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


# ───────── 옥상 바닥 ─────────
ROOF_M = 20.0       # 옥상 그림 한 장이 덮는 땅 크기(m). 판 한 장 2.5 m(8×8) — 눈으로 맞춘 값(근거 없음)


def roof_tile(px=1024, seed=21):
    """옥상 바닥 그림 → (바탕색, 금속·거칠기). 히어로 옥상처럼 가까이서 볼 때 밋밋한 회색 판으로 보이지 않게,
    판 이음매 · 물 고였던 얼룩 · 녹물 줄 · 땜질 판을 그린다. 거칠기도 판마다·얼룩마다 다르게 해 도시 빛이 군데군데만 비친다.
    네온은 넣지 않는다(바닥에는 네온 금지, 사용자 2026-12-13). 이어 붙여도 이음이 안 보이게 가장자리를 감싼다."""
    rng = np.random.RandomState(seed)
    def blob(n, k):          # 이어 붙는 얼룩 소음: 작은 소음을 감싼 채 키운다
        z = rng.rand(n, n).astype(np.float32)
        z = np.tile(z, (3, 3))
        im = Image.fromarray((z * 255).astype(np.uint8)).resize((px * 3, px * 3), Image.BICUBIC).filter(ImageFilter.GaussianBlur(k))
        return np.asarray(im, np.float32)[px:2 * px, px:2 * px] / 255
    big, mid, fine = blob(6, 30), blob(18, 8), blob(96, 1)
    wall = np.array((58, 56, 70), np.float32)              # 칙칙한 보랏빛 회색 콘크리트(벽 팔레트와 맞춤)
    b = np.ones((px, px, 3), np.float32) * wall
    b *= (0.72 + 0.5 * big[..., None] + 0.12 * (mid[..., None] - .5) + 0.12 * (fine[..., None] - .5))
    rough = 0.62 + 0.22 * (mid - .5) + 0.1 * (fine - .5)
    # 판(8×8): 판마다 밝기·거칠기가 조금씩 다르고 몇 장은 새로 땜질한 판
    n = 8; cp = px // n
    for r in range(n):
        for c in range(n):
            k = rng.uniform(.9, 1.08)
            sl = (slice(r * cp, (r + 1) * cp), slice(c * cp, (c + 1) * cp))
            b[sl] *= k
            if rng.rand() < .08:
                b[sl] = b[sl] * .6 + np.array((70, 72, 84)) * .4; rough[sl] -= .12
    # 물 고였던 얼룩: 어둡고 매끈하다(그래서 빛이 비친다)
    wet = np.clip((big - .55) * 5, 0, 1) * np.clip((mid - .3) * 3, 0, 1)
    b *= (1 - .45 * wet[..., None]); rough = rough * (1 - .7 * wet) + .12 * wet
    # 녹물 줄: 이음매에서 아래로 흐른 갈색 자국
    st = Image.new("L", (px, px), 0); sd = ImageDraw.Draw(st)
    for _ in range(40):
        x = rng.randint(0, n) * cp + rng.randint(-3, 4); y = rng.randint(0, px)
        sd.line([(x, y), (x + rng.randint(-6, 7), y + rng.randint(20, 120))], fill=int(rng.randint(60, 160)), width=int(rng.randint(2, 6)))
    st = np.asarray(st.filter(ImageFilter.GaussianBlur(3)), np.float32)[..., None] / 255
    b = b * (1 - st * .5) + np.array((70, 44, 30), np.float32) * st * .5
    # 판 이음매: 어두운 줄 + 옆의 밝은 모서리
    seam = Image.new("L", (px, px), 0); md = ImageDraw.Draw(seam)
    for k in range(n + 1):
        md.line([(k * cp, 0), (k * cp, px)], fill=255, width=3); md.line([(0, k * cp), (px, k * cp)], fill=255, width=3)
    seam = np.asarray(seam, np.float32) / 255
    b *= (1 - .3 * seam[..., None]); rough = np.maximum(rough, .85 * seam)
    base = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8))
    mr = np.zeros((px, px, 3), np.uint8)
    mr[..., 1] = np.clip(rough * 255, 0, 255).astype(np.uint8)        # G = 거칠기
    mr[..., 2] = 8                                                     # B = 금속(거의 0)
    return base, Image.fromarray(mr)


# ───────── LED 화면: 이미지처럼 보이는 그림을 낮은 해상도로 그린 뒤 점(LED) 격자로 보이게 한다 ─────────
LED_COLS, LED_ROWS, LED_W, LED_H = 4, 4, 512, 256      # 2048×1024 모음, 한 칸 512×256 (낮은 해상도 64×32 의 8배)


def _led_scene(i, rng):
    """64×32 화면 하나. 사진 대신 코드로 그린 장면(노을·바다·인물 윤곽·행성 등). 색은 분홍·파랑에 묶지 않는다."""
    W, H = 64, 32
    im = Image.new("RGB", (W, H), (0, 0, 0)); d = ImageDraw.Draw(im)
    def grad(c0, c1, y0=0, y1=H):
        for y in range(y0, y1):
            t = (y - y0) / max(1, y1 - y0 - 1)
            d.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(c0, c1)))
    k = i % 16
    if k == 0:      # 노을과 산
        grad((255, 150, 40), (120, 30, 90), 0, 22); d.ellipse([24, 8, 40, 24], fill=(255, 235, 150))
        d.polygon([(0, 32), (0, 22), (14, 14), (28, 24), (44, 12), (64, 22), (64, 32)], fill=(25, 20, 40))
    elif k == 1:    # 바다와 물결
        grad((20, 80, 160), (5, 30, 80))
        for y in range(6, 32, 4):
            for x in range(0, 64, 2):
                d.point((x, y + int(1.5 * math.sin(x / 4 + y))), fill=(190, 230, 255))
    elif k == 2:    # 인물 윤곽(이목구비 없음)
        grad((40, 90, 80), (15, 30, 40)); d.ellipse([22, 5, 42, 24], fill=(225, 170, 130))
        d.pieslice([20, 2, 44, 20], 180, 360, fill=(40, 25, 20)); d.polygon([(8, 32), (16, 25), (48, 25), (56, 32)], fill=(200, 60, 50))
    elif k == 3:    # 무지개 세로띠
        for x in range(W):
            h = int(255 * x / W)
            r, g, b = [int(255 * v) for v in __import__("colorsys").hsv_to_rgb(h / 255, .9, 1)]
            d.line([(x, 0), (x, H)], fill=(r, g, b))
        for y in range(0, H, 6):
            d.line([(0, y), (W, y)], fill=(0, 0, 0))
    elif k == 4:    # 행성과 고리
        grad((5, 5, 25), (20, 10, 50))
        for _ in range(40): d.point((rng.randrange(W), rng.randrange(H)), fill=(255, 255, 220))
        d.ellipse([22, 6, 42, 26], fill=(230, 160, 70)); d.arc([10, 12, 54, 20], 0, 360, fill=(250, 230, 180))
    elif k == 5:    # 소나무 산
        grad((120, 190, 240), (220, 240, 255), 0, 20); d.polygon([(0, 32), (0, 18), (16, 6), (30, 20), (46, 8), (64, 18), (64, 32)], fill=(250, 250, 255))
        d.rectangle([0, 24, 64, 32], fill=(30, 100, 60))
    elif k == 6:    # 잉어
        grad((10, 60, 110), (5, 30, 70)); d.ellipse([14, 10, 46, 22], fill=(255, 120, 40)); d.polygon([(46, 16), (60, 8), (60, 24)], fill=(255, 180, 70)); d.ellipse([20, 13, 24, 17], fill=(255, 255, 255))
    elif k == 7:    # 막대 그래프(이퀄라이저)
        for x in range(2, 62, 4):
            h = rng.randint(4, 28); col = [(60, 220, 120), (240, 220, 60), (240, 90, 50)][0 if h < 14 else (1 if h < 22 else 2)]
            d.rectangle([x, 31 - h, x + 2, 31], fill=col)
    elif k == 8:    # 도시 실루엣과 달
        grad((20, 30, 70), (90, 60, 110)); d.ellipse([46, 4, 56, 14], fill=(250, 245, 210))
        x = 0
        while x < 64:
            w = rng.randint(4, 9); h = rng.randint(8, 24); d.rectangle([x, 32 - h, x + w, 32], fill=(12, 12, 24)); x += w + 1
    elif k == 9:    # 꽃
        grad((30, 110, 70), (15, 60, 40))
        for a in range(8):
            ang = a * math.pi / 4; d.ellipse([32 + 8 * math.cos(ang) - 5, 16 + 8 * math.sin(ang) - 5, 32 + 8 * math.cos(ang) + 5, 16 + 8 * math.sin(ang) + 5], fill=(250, 220, 80))
        d.ellipse([27, 11, 37, 21], fill=(200, 80, 40))
    elif k == 10:   # 글리치 블록
        for _ in range(60):
            x, y = rng.randrange(W), rng.randrange(H); d.rectangle([x, y, x + rng.randint(2, 14), y + rng.randint(0, 2)], fill=tuple(rng.choice((0, 255)) for _ in range(3)))
    elif k == 11:   # 도로와 차 윤곽
        grad((255, 190, 90), (240, 120, 60), 0, 16); d.rectangle([0, 16, 64, 32], fill=(40, 40, 50)); d.rectangle([14, 14, 46, 24], fill=(210, 40, 40)); d.rectangle([22, 10, 38, 15], fill=(255, 220, 200))
    elif k == 12:   # 눈(홍채) 클로즈업
        grad((15, 15, 20), (15, 15, 20)); d.ellipse([10, 4, 54, 28], fill=(235, 235, 230))
        for r, c in ((11, (50, 140, 90)), (7, (20, 70, 50)), (4, (0, 0, 0))): d.ellipse([32 - r, 16 - r, 32 + r, 16 + r], fill=c)
    elif k == 13:   # 하트
        grad((60, 20, 30), (20, 5, 10)); d.polygon([(32, 28), (14, 14), (20, 6), (32, 12), (44, 6), (50, 14)], fill=(255, 70, 80))
    elif k == 14:   # 파형
        for x in range(W):
            y = 16 + int(9 * math.sin(x / 5.0) * math.sin(x / 17.0)); d.line([(x, y - 1), (x, y + 1)], fill=(120, 255, 150))
    else:           # 오로라
        grad((5, 10, 30), (10, 30, 50))
        for x in range(W):
            y = 14 + int(6 * math.sin(x / 8.0)); d.line([(x, y), (x, y + 10)], fill=(60 + (x * 2) % 120, 255, 160))
    return im


def _poster(i, rng):
    """세로 LED 포스터 한 장(64×128 점). 기준 사진처럼 건물 벽면을 덮는 큰 컬러 이미지: 인물 일러스트·그래픽·풍경. 글자는 넣지 않는다."""
    W, H = 64, 128
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    def grad(c0, c1):
        for y in range(H):
            t = y / (H - 1); d.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(c0, c1)))
    k = i % 16
    if k < 8:       # 인물 일러스트 8종: 배경·피부·머리색·선글라스·머리 모양만 바꾼다
        bgs = [((120, 40, 160), (40, 10, 70)), ((250, 160, 40), (200, 60, 50)), ((30, 120, 140), (10, 40, 60)), ((230, 60, 120), (90, 20, 80)),
               ((250, 220, 90), (230, 120, 50)), ((60, 60, 150), (15, 15, 50)), ((40, 160, 110), (10, 60, 50)), ((200, 50, 50), (60, 10, 30))]
        skins = [(240, 190, 150), (200, 140, 100), (250, 210, 180), (170, 110, 80)]
        hairs = [(250, 210, 60), (30, 20, 30), (230, 80, 160), (60, 200, 220), (240, 240, 240), (200, 60, 40), (90, 220, 120), (30, 30, 60)]
        grad(*bgs[k]); sk = skins[k % 4]; hr = hairs[k]
        long_ = k % 3 != 1
        if long_:
            d.rectangle([14, 30, 50, 100], fill=hr)                                    # 긴 머리
        d.polygon([(2, 128), (10, 92), (54, 92), (62, 128)], fill=tuple(max(0, v - 40) for v in hairs[(k + 3) % 8]))   # 어깨·옷
        d.rectangle([27, 78, 37, 94], fill=sk)                                         # 목
        d.ellipse([18, 26, 46, 84], fill=sk)                                           # 얼굴
        d.pieslice([14, 16, 50, 62], 180, 360, fill=hr)                                # 앞머리
        if k % 2 == 0:
            d.rectangle([18, 48, 46, 58], fill=(20, 20, 30)); d.rectangle([20, 50, 31, 56], fill=(120, 230, 250))   # 선글라스
        else:
            d.ellipse([23, 50, 29, 55], fill=(30, 20, 20)); d.ellipse([35, 50, 41, 55], fill=(30, 20, 20))
        d.line([(27, 72), (37, 72)], fill=(190, 50, 60), width=2)                      # 입
    elif k == 8:    # 초록·보라 글리치 띠(기준 사진 왼쪽 벽)
        for x in range(W):
            d.line([(x, 0), (x, H)], fill=(40 + (x * 5) % 160, 200 - (x * 3) % 140, 120 + (x * 7) % 100))
        for _ in range(30):
            y = rng.randrange(H); d.rectangle([0, y, W, y + rng.randint(1, 4)], fill=(rng.randint(0, 255), rng.randint(0, 255), rng.randint(0, 255)))
    elif k == 9:    # 큰 원 기하
        grad((250, 240, 200), (240, 150, 70))
        for r, c in ((46, (220, 60, 50)), (34, (250, 200, 60)), (22, (40, 90, 160)), (10, (250, 250, 240))): d.ellipse([32 - r, 64 - r, 32 + r, 64 + r], fill=c)
    elif k == 10:   # 무지개 파도
        for y in range(H):
            h = (y * 3 + 40 * math.sin(y / 9.0)) % 255
            r, g, b = [int(255 * v) for v in __import__("colorsys").hsv_to_rgb(h / 255, .85, 1)]
            d.line([(0, y), (W, y)], fill=(r, g, b))
    elif k == 11:   # 노을 속 서 있는 사람 윤곽
        grad((255, 190, 60), (180, 50, 90)); d.ellipse([14, 24, 50, 60], fill=(255, 240, 170))
        d.rectangle([28, 60, 36, 100], fill=(20, 15, 25)); d.ellipse([27, 54, 37, 64], fill=(20, 15, 25)); d.polygon([(0, 128), (0, 104), (64, 104), (64, 128)], fill=(30, 20, 40))
    elif k == 12:   # 행성과 별
        grad((10, 10, 40), (60, 20, 90))
        for _ in range(60): d.point((rng.randrange(W), rng.randrange(H)), fill=(255, 255, 230))
        d.ellipse([8, 38, 56, 86], fill=(80, 190, 200)); d.arc([-6, 56, 70, 72], 0, 360, fill=(250, 240, 200))
    elif k == 13:   # 잉어 두 마리
        grad((10, 70, 120), (5, 30, 70))
        for cy, c in ((40, (255, 130, 50)), (90, (250, 250, 250))):
            d.ellipse([10, cy - 8, 48, cy + 8], fill=c); d.polygon([(48, cy), (62, cy - 12), (62, cy + 12)], fill=c)
    elif k == 14:   # 도시 실루엣
        grad((60, 120, 200), (240, 190, 150))
        x = 0
        while x < W:
            w = rng.randint(6, 12); h = rng.randint(30, 100); d.rectangle([x, H - h, x + w, H], fill=(20, 25, 50)); x += w + 1
    else:           # 로봇 머리
        grad((40, 40, 50), (10, 10, 20)); d.rectangle([14, 26, 50, 90], fill=(170, 175, 185)); d.rectangle([20, 44, 44, 56], fill=(250, 80, 40)); d.rectangle([22, 70, 42, 78], fill=(60, 60, 70))
    return im


def led_atlas(seed=9):
    """LED 화면 모음 2048×2048. 위 절반 = 가로 화면 16장(512×256), 아래 절반 = 세로 포스터 16장(256×512).
    작은 그림을 키워 점(LED) 격자로 보이게 하고 가장자리에 검은 틀을 둔다."""
    rng = random.Random(seed)
    atlas = Image.new("RGB", (2048, 2048))
    def dots(small, w, h, pitch):
        yy, xx = np.mgrid[0:pitch, 0:pitch]
        dot = np.clip(1.25 - (np.hypot(xx - (pitch - 1) / 2, yy - (pitch - 1) / 2) / (pitch * .41)) ** 2, 0, 1)[..., None]
        mask = np.tile(dot, (h // pitch, w // pitch, 1))
        big = np.asarray(small.resize((w, h), Image.NEAREST), np.float32) * mask
        cell = Image.fromarray(np.clip(big, 0, 255).astype(np.uint8))
        ImageDraw.Draw(cell).rectangle([0, 0, w - 1, h - 1], outline=(0, 0, 0), width=4)
        return cell
    for i in range(16):
        small = _led_scene(i, rng).resize((LED_W // 8, LED_H // 8), Image.NEAREST)
        atlas.paste(dots(small, LED_W, LED_H, 8), ((i % 4) * LED_W, (i // 4) * LED_H))
    for i in range(16):
        small = _poster(i, rng).resize((64, 128), Image.NEAREST)
        atlas.paste(dots(small, 256, 512, 4), ((i % 8) * 256, 1024 + (i // 8) * 512))
    return atlas


def led_uv(idx):
    """idx 0~15 = 가로 화면, 16~31 = 세로 포스터. (u0, v0, u1, v1)"""
    if idx < 16:
        c, r = idx % 4, idx // 4
        return (c / 4 + .003, 1 - (r + 1) * 256 / 2048 + .003, (c + 1) / 4 - .003, 1 - r * 256 / 2048 - .003)
    p = idx - 16; c, r = p % 8, p // 8
    return (c / 8 + .003, 1 - (1024 + (r + 1) * 512) / 2048 + .003, (c + 1) / 8 - .003, 1 - (1024 + r * 512) / 2048 - .003)
