"""가까이서 보는 벽의 잔무늬 → preview/walls.jpg (한 장이 4 × 4 m, 되풀이). 빨강 = 높낮이, 초록 = 물때·흘러내린 자국, 파랑 = 긁힘(번들거림이 달라지는 곳).

왜: 건물 벽 그림은 한 장이 12 m 를 덮어, 코앞에서는 단색 판으로 보였다. 화면(preview/city_look.js)이 22 m 안쪽에서만 이 무늬를 겹친다.
무늬는 모두 계산으로 그린다(사진 없음). 실행: python build_walls.py
"""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); N = 1024; PM = N / 4      # 1 m = 256 화소


def noise(seed, f0, octs=5, k=.55, sx=1, sy=1):
    """이음매 없이 되풀이되는 잡음 0~1."""
    r = np.random.default_rng(seed); out = np.zeros((N, N)); a = 1.0
    for o in range(octs):
        fx, fy = max(1, int(f0 * 2 ** o * sx)), max(1, int(f0 * 2 ** o * sy))
        if max(fx, fy) > N // 2: break
        g = r.random((fy, fx)); g = np.pad(g, ((2, 2), (2, 2)), "wrap"); im = Image.fromarray((g * 65535).astype(np.uint16).astype(np.int32), "I").convert("F"); q = np.asarray(im.resize((int(N * (fx + 4) / fx), int(N * (fy + 4) / fy)), Image.BICUBIC)); y0, x0 = int(round(2 * N / fy)), int(round(2 * N / fx)); out += q[y0:y0 + N, x0:x0 + N] / 65535 * a; a *= k
    out -= out.min(); return out / out.max()


def wrap_blur(a, r):
    im = Image.fromarray(np.tile(a.astype(np.float32), (3, 3)), "F"); lo, hi = a.min(), a.max(); im = Image.fromarray(((np.asarray(im) - lo) / max(1e-6, hi - lo) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)); return (np.asarray(im, float)[N:2 * N, N:2 * N] / 255) * (hi - lo) + lo


def main():
    r = random.Random(7); H = Image.new("L", (N, N), 150); d = ImageDraw.Draw(H); m = lambda v: int(round(v * PM))
    # 판 이음매: 세로 2 m, 가로는 줄마다 어긋나게. 판마다 높이가 조금 다르다
    rows = [0, .9, 2.0, 2.6, 4.0]; cells = []
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        xs = [((q * 2 + (i % 2)) % 4) for q in range(2)]
        for x in xs:
            v = 150 + r.randint(-7, 7)
            for off in (0, -4): d.rectangle([m(x + off), m(a), m(x + 2 + off), m(b)], fill=v); 
            cells.append((x, a, x + 2, b))
    for x0, y0, x1, y1 in cells:
        for off in (0, -4):
            d.rectangle([m(x0 + off), m(y0), m(x1 + off), m(y1)], outline=60, width=3)
            for x in np.arange(x0 + .12, x1 - .05, .44):      # 못
                for y in (y0 + .08, y1 - .08): d.ellipse([m(x + off) - 4, m(y) - 4, m(x + off) + 4, m(y) + 4], fill=205)
    # 작은 덮개·환기구·전선관
    for x, y, w, h in ((.35, 1.15, .42, .34), (2.95, 2.95, .5, .7)):
        d.rectangle([m(x) - 4, m(y) - 4, m(x + w) + 4, m(y + h) + 4], fill=70); d.rectangle([m(x), m(y), m(x + w), m(y + h)], fill=178)
        for q in np.arange(y + .06, y + h - .04, .055): d.rectangle([m(x + .05), m(q), m(x + w - .05), m(q) + 6], fill=78)
    for x in (1.62, 1.70): d.rectangle([m(x), 0, m(x) + 9, N], fill=215); [d.rectangle([m(x) - 4, m(y), m(x) + 13, m(y) + 12], fill=235) for y in (.5, 1.7, 3.1)]
    h = np.asarray(H.filter(ImageFilter.GaussianBlur(1.1)), float); h = h + (noise(1, 24, 5) - .5) * 26 + (noise(2, 160, 2) - .5) * 14
    # 물때: 이음매와 덮개 아래로 흘러내린 줄
    S = np.zeros((N, N)); base = noise(3, 3, 6)
    for _ in range(120):
        x = r.randrange(N); y0 = m(r.choice(rows[:-1]) + r.uniform(0, .05)) if r.random() < .75 else m(1.5 if r.random() < .5 else 3.66); ln = int(r.uniform(.25, 1.6) * PM); w = r.choice((2, 3, 4, 6, 9)); k = r.uniform(.25, .9)
        for q in range(ln):
            xx = int(x + 2.5 * math.sin(q * .02 + x)); S[(y0 + q) % N, np.arange(xx - w, xx + w) % N] = np.maximum(S[(y0 + q) % N, np.arange(xx - w, xx + w) % N], k * (1 - q / ln) ** .7)
    S = wrap_blur(S, 2.2); g = np.clip(S * .85 + np.clip(base - .45, 0, 1) * 1.1, 0, 1)
    # 긁힘과 벗겨진 자리
    C = Image.new("L", (N, N), 0); dc = ImageDraw.Draw(C)
    for _ in range(170):
        x, y, a, l = r.randrange(N), r.randrange(N), r.gauss(0, .5) + (math.pi / 2 if r.random() < .3 else 0), r.uniform(10, 120); [dc.line([(x + ox, y + oy), (x + ox + l * math.cos(a), y + oy + l * math.sin(a))], fill=r.randint(90, 230), width=r.choice((1, 1, 2))) for ox in (0, -N) for oy in (0, -N)]
    p = np.clip((noise(9, 10, 5) - .66) * 9, 0, 1); b = np.clip(np.asarray(C.filter(ImageFilter.GaussianBlur(.6)), float) / 255 * .8 + p, 0, 1); h -= p * 16
    out = np.stack([np.clip(h, 0, 255), g * 255, b * 255], -1).astype(np.uint8); f = os.path.join(HERE, "preview", "walls.jpg"); Image.fromarray(out).save(f, quality=88, subsampling=0); print(os.path.getsize(f) // 1024, "KB")


if __name__ == "__main__":
    main()
