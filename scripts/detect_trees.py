"""정사영상에서 실제 나무가 선 자리와 수관 크기를 찾는다 → data/raw/trees.npy.

왜: 나무를 지목·구역 안에 격자로 뿌리면 어디나 같은 간격으로 빽빽해져(떼거지) 실제 모습과 달라진다. 사진에 나무가 있는 곳에만 나무를 두기 위해
사진에서 짙은 초록 덩어리(수관)의 중심을 찾는다. 사진은 나무 위치·크기를 찾는 데만 쓰고 바닥·건물 그림에는 붙이지 않는다(사용자 결정 2026-11-25).
방법: 초록이 우세하고 어두운 픽셀 = 수관 → 가우시안 차(DoG)로 둥근 덩어리의 중심을 찾고, 중심에서 8방향으로 뻗어 수관 픽셀이 끊기는 거리를 수관 반지름으로 삼는다.
수관이 이어진 숲은 짙은 녹색이 고르게 깔려 둥근 덩어리가 안 보여 중심이 드문드문 잡히므로, 사진에서 수관이 이어진 것이 확인된 곳에 한해 수관 지름 간격으로 메운다.
출력 float32 [N, 4] = 정사영상 px x, px y, 수관 반지름(m), 반응 세기(메운 나무는 0). 쓰는 곳: paint_ground.py(Painter).
사용: python scripts/detect_trees.py   (build_all.sh 가 build_scene 앞에서 부른다)
"""
import sys
import numpy as np
from PIL import Image
import geo
from common import ROOT

Image.MAX_IMAGE_PIXELS = None
REDUCE = 2                       # 사진을 절반 크기로 줄여 찾는다: 0.48m 픽셀은 잎 하나까지 보여 수관 단위로 뭉치려면 약 1m 가 알맞다 (2026-11-25 육안 비교)
SIGMA = 2.2                      # 찾을 수관 크기(줄인 픽셀) = 반지름 약 3m. 숲에서도 수관마다 하나씩 잡히는 값 (2026-11-25 육안 비교)
RAY_MAX = 8                      # 반지름을 잴 때 뻗는 최대 거리(줄인 픽셀) = 약 7.6m. 이보다 크면 숲으로 이어진 수관이라 크기를 가리지 않는다
RAY_STOP = 0.4                   # 수관 점수가 이 값보다 낮아지는 곳을 수관 가장자리로 본다 (근거 없음: 사진에서 재 보고 정함)
DOG_MIN = 0.03                   # 이보다 약한 반응은 나무로 보지 않는다 (2026-11-25 육안으로 도로·맨땅 오탐이 사라지는 값)
FILL_MIN = 0.25                  # 둘레의 평균 수관 점수가 이만큼은 돼야 한다(잔디 위 얼룩 제거)
DENSE_MIN = 0.8                  # 둘레 약 3m 안에서 수관 픽셀이 이 비율 이상이면 수관이 이어진 숲으로 본다 (근거 없음: 사진에서 재 보고 정함)
FILL_GAP_M = 11                  # 이어진 숲은 이 간격(m)으로 메운다: 찾은 수관 지름의 중앙값(약 11.6m)과 같아 빈틈없이 덮으면서 겹치지 않는다 (2026-11-25)
NMS_R = 3                        # 줄인 픽셀 3 = 약 3m 안에 더 센 반응이 있으면 같은 나무로 본다


def box(a, r, axis):
    """한 축 방향 이동 평균(반지름 r). 가장자리는 가장자리 값으로 채운다"""
    n = a.shape[axis]
    pad = [(0, 0)] * a.ndim; pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
    return ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, range(0, n), axis=axis)) / (2 * r + 1)).astype(np.float32)


def blur(a, s):
    """이동 평균 세 번으로 가우시안 흐림(표준편차 s)을 근사한다"""
    r = max(1, int(round(s * 0.85)))
    for _ in range(3):
        a = box(box(a, r, 0), r, 1)
    return a


def local_max(a, r):
    """각 픽셀 둘레 (2r+1)² 안의 최댓값"""
    rows = a.copy()
    for d in range(1, r + 1):
        rows = np.maximum(rows, np.maximum(np.roll(a, d, 0), np.roll(a, -d, 0)))
    full = rows.copy()
    for d in range(1, r + 1):
        full = np.maximum(full, np.maximum(np.roll(rows, d, 1), np.roll(rows, -d, 1)))
    return full


def canopy_score(rgb):
    """수관다움 0~1: 초록이 우세(초록 비율 0.425 초과, 회색 도로·지붕 제외)하고 어두울수록(밝은 잔디 제외) 높다. 기준은 2026-11-25 육안 비교"""
    r, g, b = [rgb[..., i].astype(np.float32) for i in range(3)]
    lum = (r + g + b) / 3
    veg = (g - np.maximum(r, b) > 4) & (g / (r + g + b + 1) > 0.425) & (lum < 125)
    return (veg * np.clip((140 - lum) / 80, 0, 1)).astype(np.float32)


def radii(t, xs, ys, mpp):
    """각 중심에서 8방향으로 뻗어, 약하게 흐린 수관 점수가 RAY_STOP 아래로 처음 내려가는 거리의 평균(m)"""
    s = blur(t, 1.0); h, w = s.shape; out = np.zeros(len(xs), np.float32)
    for a in range(8):
        dx, dy = np.cos(a * np.pi / 4), np.sin(a * np.pi / 4)
        hit = np.full(len(xs), RAY_MAX, np.float32)
        for d in range(RAY_MAX, 0, -1):                          # 먼 곳부터 덮어써 가장 가까운 끊김이 남게 한다
            sx = np.clip(np.round(xs + dx * d).astype(int), 0, w - 1); sy = np.clip(np.round(ys + dy * d).astype(int), 0, h - 1)
            hit = np.where(s[sy, sx] < RAY_STOP, d, hit)
        out += hit
    return out / 8 * mpp


def fill_dense(t, pts, mpp):
    """수관이 이어진 곳에서, 이미 찾은 나무(pts)와 FILL_GAP_M 안 닿는 자리에 나무를 더한다. 자리는 격자 + 격자 번호로 정한 흔들림(항상 같은 결과)"""
    dense = blur((t > 0.2).astype(np.float32), 3.0) > DENSE_MIN
    gap = FILL_GAP_M / mpp; h, w = t.shape; cells = {}
    near = lambda x, y: [q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for q in cells.get((int(x // gap) + dx, int(y // gap) + dy), ())]
    for x, y in pts:
        cells.setdefault((int(x // gap), int(y // gap)), []).append((x, y))
    out = []
    for iy in range(int(h / gap) + 1):
        for ix in range(int(w / gap) + 1):
            jx = ((ix * 73856093 ^ iy * 19349663) & 0xFFFF) / 65535 - 0.5; jy = ((ix * 83492791 ^ iy * 2654435761) & 0xFFFF) / 65535 - 0.5
            x, y = (ix + 0.5 + 0.95 * jx) * gap, (iy + 0.5 + 0.95 * jy) * gap
            if not (0 <= x < w and 0 <= y < h) or not dense[int(y), int(x)]: continue
            if any((x - a) ** 2 + (y - b) ** 2 < (0.8 * gap) ** 2 for a, b in near(x, y)): continue
            cells.setdefault((int(x // gap), int(y // gap)), []).append((x, y)); out.append((x, y))
    return np.array(out, np.float32).reshape(-1, 2)


def detect(rgb, mpp):
    """줄인 사진 rgb(m/px = mpp) → [[x, y, 반지름 m, 세기]] (줄인 픽셀 좌표)"""
    t = canopy_score(rgb)
    s1 = blur(t, SIGMA); dog = s1 - blur(t, SIGMA * 1.6)
    pk = (dog == local_max(dog, NMS_R)) & (dog > DOG_MIN) & (s1 > FILL_MIN) & (t > 0)
    ys, xs = np.nonzero(pk)
    found = np.stack([xs, ys, radii(t, xs, ys, mpp), dog[ys, xs]], axis=1).astype(np.float32)
    f = fill_dense(t, found[:, :2], mpp)
    filled = np.stack([f[:, 0], f[:, 1], radii(t, f[:, 0], f[:, 1], mpp), np.zeros(len(f))], axis=1).astype(np.float32)
    print(f"둥근 수관으로 찾은 {len(found):,} + 이어진 숲을 메운 {len(filled):,}")
    return np.concatenate([found, filled])


def main():
    img = Image.open(ROOT / "data/raw/ortho.jpg").convert("RGB")
    IW, IH = img.size
    small = img.reduce(REDUCE); del img
    pts = detect(np.asarray(small), geo.RES * REDUCE)
    pts[:, 0] = (pts[:, 0] + 0.5) * REDUCE; pts[:, 1] = (pts[:, 1] + 0.5) * REDUCE     # 정사영상 원래 픽셀 좌표로
    np.save(ROOT / "data/raw/trees.npy", pts)
    area_ha = IW * IH * geo.RES ** 2 / 1e4
    q = np.percentile(pts[:, 2], [10, 25, 50, 75, 90])
    print(f"나무 {len(pts):,}그루 ({len(pts) / area_ha:.1f}/ha), 수관 반지름 m 분위수(10·25·50·75·90%): " + " ".join(f"{v:.1f}" for v in q))


if __name__ == "__main__":
    sys.exit(main())
