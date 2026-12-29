"""길바닥의 닳은 흔적 한 장(이어 붙여도 솔기가 없는 512 px) → preview/wear.jpg. 빨강 = 갈라진 금, 초록 = 기름·땜질 얼룩, 파랑 = 잔 때.

왜: 고화질 렌더의 nv_film.wear 와 같은 흔적을 실시간 화면(preview/city_look.js)에서 그림 한 번 읽는 값으로 낸다. 셰이더에서 잡음을 계산하면 휴대폰에서 느리다.
실행: python build_wear.py
"""
import os
import numpy as np
from PIL import Image

N = 512; rng = np.random.RandomState(7); HERE = os.path.dirname(os.path.abspath(__file__)); yy, xx = np.mgrid[0:N, 0:N] / N


def noise(cells, octaves=5, gain=.55):
    """이어지는 격자 잡음 0~1."""
    out = np.zeros((N, N)); amp = 1; tot = 0
    for o in range(octaves):
        c = cells * 2 ** o
        if c > N // 2: break
        g = rng.rand(c, c); u, v = xx * c, yy * c; i, j = u.astype(int), v.astype(int); f, h = u - i, v - j; f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h); a, b = (i + 1) % c, (j + 1) % c
        out += amp * ((g[j, i] * (1 - f) + g[j, a] * f) * (1 - h) + (g[b, i] * (1 - f) + g[b, a] * f) * h); tot += amp; amp *= gain
    return out / tot


def cracks(cells):
    """이어지는 보로노이 칸의 경계까지 거리(칸 단위). 좌표를 잡음으로 흔들어 삐뚤빼뚤하게."""
    p = rng.rand(cells, cells, 2); u, v = (xx + (noise(6) - .5) * .10) * cells, (yy + (noise(6) - .5) * .10) * cells; d = np.full((2, N, N), 9.0); iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    for a in range(-2, 3):
        for b in range(-2, 3):
            q = p[(iv + b) % cells, (iu + a) % cells]; r = np.hypot(iu + a + q[..., 0] - u, iv + b + q[..., 1] - v); m = r < d[0]; d[1] = np.where(m, d[0], np.minimum(d[1], r)); d[0] = np.where(m, r, d[0])
    return d[1] - d[0]


ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
crack = (1 - ss(.003, .020, cracks(5))) * ss(.50, .60, noise(3, 3)); stain = ss(.52, .74, noise(4, 7, .65)); grit = ss(.40, .75, noise(32, 4, .8))
f = os.path.join(HERE, "preview", "wear.jpg"); Image.fromarray((np.stack([crack, stain, grit], -1) * 255).astype(np.uint8)).save(f, quality=86, subsampling=0); print(f, os.path.getsize(f) // 1024, "KB")
