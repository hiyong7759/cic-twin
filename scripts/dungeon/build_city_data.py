#!/usr/bin/env python3
"""던전 게임 필드의 걸을 수 있는 땅 자료 만들기: city_zone.glb → web/dungeon/data/city.json

존재 이유: 게임 규칙부(web/dungeon/engine)는 그림 파일을 읽지 않는다(DGE-08). 러너가 어디를 걸을 수 있고,
    어느 칸이 건물 벽·건물 안인지, 문이 어디인지를 미리 격자 한 장으로 만들어 둔다. 건물 모양은 그림(city_zone.glb)과 같다.
만드는 것: 1 m 격자(구역 800 m × 800 m). 칸 값 0 = 바깥 바닥, 1 = 벽·가구(못 지나감), 2+i = i 번 건물 안.
    거리 물건(차·노점·볼라드·행인 …)에 막히는 자리는 0.25 m 격자로 따로 담는다(FLD-08). 싸움터 문을 달 수 있는 외벽 자리(CTY-08)도 함께 고른다. 건물마다 문 칸(FLD-06 "문으로 걸어 들어가고 걸어 나온다")과 안의 가구(원거리 탄을 막는다)를 정해 넣는다.
    건물 용도(KNW-02 의 속성과 짝)는 그림에 없어서 건물 번호로 고르게 나눈다(결정 전 임시, PR 보고 「결정할 것」).
사용: python3 scripts/dungeon/build_city_data.py [--check]   (numpy 필요. 결과는 직접 고치지 않고 이 스크립트로 다시 만든다)
    도시 그림(city_zone.glb)은 다른 작업에서 계속 고쳐진다. 그림이 바뀌면 다시 돌린다. --check 는 그림과 어긋났으면 실패(검수에서 돈다).
"""
import json, struct, sys, hashlib
from collections import deque
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "scripts/dungeon_art/preview/city_zone.glb"
OUT = ROOT / "web/dungeon/data/city.json"
HALF = 400                      # 그림의 구역 반쪽 크기(m) — scripts/dungeon_art/zone_plan.py 의 HALF 와 같다
N = HALF * 2                    # 격자 한 변 칸 수(1 m 칸)
USES = ["상가", "주거", "공장", "업무", "공공", "교육"]   # KNW-02 표의 건물 용도
MIN_ROOM = 12                   # 이보다 작은 닫힌 칸 묶음은 기둥(못 지나감)으로 본다(m²) — 근거 없음(그림의 기둥·난간 크기 눈대중)
PROP_K, PROP_Z, PROP_R = 4, (0.4, 1.8), 0.4   # 거리 물건: 1 m 를 몇 칸으로, 몸에 걸리는 높이(m, 보도 턱 0.2 m 는 넘어간다), 러너 몸 반지름(m, 그림 속 어깨 폭쯤 — cbt.runner_r 보다 조금 작아 좁은 틈도 지난다)
WALK_H = 0.08                   # 보도가 길바닥보다 솟은 높이(m, 그림에서 잰 값. 두 단이면 0.16)
GATE_W, GATE_H, GATE_FRONT = 5.4, 5.0, 8   # 싸움터 문 자리: 벽 폭·높이, 앞에 트여야 하는 길이(m) — 간판 폭 5.4 m·높이 5 m(place.js)에 맞춤
SHOP_COLS, SHOP_ROWS = 4, 6      # 가게 그림 한 장의 칸 수(nv_street.py SHOP_COLS 와 같다)
DOOR_W = 3                      # 문 폭(칸 = m) — 근거 없음(러너 몸 폭 1 m 의 세 배)


def h32(*k):
    """건물 번호로 늘 같은 값을 내는 해시(그림이 같으면 문·가구·용도도 같다)."""
    return int.from_bytes(hashlib.sha256("|".join(map(str, k)).encode()).digest()[:4], "little")


def load_tris(path, walls=True, small=""):
    """walls: 건물 벽만 / walls=False: 그림에 있는 것 모두. small="body": 벽을 빼고 사람·고깔·봉투까지, small="walk": 보도와 연석만."""
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    binoff = 20 + n + 8
    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
        comp = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        cnt = {"VEC4": 4, "VEC3": 3, "SCALAR": 1}[a["type"]]; size = np.dtype(comp).itemsize
        off = binoff + v.get("byteOffset", 0) + a.get("byteOffset", 0); step = v.get("byteStride", cnt * size) // size
        q = np.frombuffer(b, comp, (a["count"] - 1) * step + cnt, off)
        q = np.lib.stride_tricks.as_strided(q, (a["count"], cnt), (step * size, size))   # 간격을 두고 저장된 좌표도 읽는다
        q = q / np.iinfo(comp).max if a.get("normalized") else q                          # 압축된 좌표는 0~1 로 풀고 아래에서 노드의 크기·자리를 곱한다
        return q if cnt > 1 else q[:, 0]
    def place(p, t, r, s):
        x, y, z, w = r; R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        return (p * np.asarray(s)) @ R.T + np.asarray(t)
    out = []
    for nd in j["nodes"]:
        name = nd.get("name", "")
        # 벽이 되는 것: 건물 겉면(fac_*), 콘크리트(conc: 원통 중심탑·띠), 뼈대 건물(skel). 먼 배경(far_*)·공중 유리 다리(fac_glass)는 뺀다
        if "mesh" not in nd or name.startswith("far") or (small == "walk" and name not in ("walk", "curb")) or (small and (name in ("conc", "skel", "decal") or name.startswith("fac_"))) or (walls and (name == "fac_glass" or not (name.startswith("fac_") or name in ("conc", "skel")))):
            continue
        for p in j["meshes"][nd["mesh"]]["primitives"]:
            pos = acc(p["attributes"]["POSITION"]).astype(np.float64)
            idx = acc(p["indices"]).astype(np.int64).reshape(-1, 3)
            pos = place(pos, nd.get("translation", (0, 0, 0)), nd.get("rotation", (0, 0, 0, 1)), nd.get("scale", (1, 1, 1)))
            many = nd.get("extensions", {}).get("EXT_mesh_gpu_instancing")                 # 같은 모양을 여러 자리에 놓은 것(노점·자판기)
            if many and not small and name.startswith(("i_man", "i_roof", "i_dish", "i_bags", "i_cone")): continue   # 사람·지붕 위·낮은 소품은 문을 가리지 않는다
            if many: A = many["attributes"]; out += [place(pos, t, r, s)[idx] for t, r, s in zip(acc(A["TRANSLATION"]), acc(A["ROTATION"]), acc(A["SCALE"]))]
            else: out.append(pos[idx])
    return np.concatenate(out)


def raster_walls(tris):
    W = np.zeros((N, N), np.uint8)
    e1 = tris[:, 1] - tris[:, 0]; e2 = tris[:, 2] - tris[:, 0]
    nrm = np.cross(e1, e2); ln = np.linalg.norm(nrm, axis=1) + 1e-12
    vert = np.abs(nrm[:, 1] / ln) < 0.2                       # 거의 세로인 면 = 벽
    low = tris[:, :, 1].min(axis=1) < 1.5                      # 땅에 닿는 벽만
    for t in tris[vert & low]:
        xz = t[:, [0, 2]]
        d = [(np.hypot(*(xz[a] - xz[b])), a, b) for a, b in ((0, 1), (1, 2), (0, 2))]
        L, a, b = max(d)
        steps = max(2, int(L / 0.25))
        for s in np.linspace(0, 1, steps):
            x, z = xz[a] + (xz[b] - xz[a]) * s
            gx, gy = int(np.floor(x + HALF)), int(np.floor(-z + HALF))   # 격자: x 동, y 북(그림의 z 는 남쪽이 +)
            if 0 <= gx < N and 0 <= gy < N:
                W[gy, gx] = 1
    return W


def overhang(tris, z0, z1):
    """높이 z0~z1 m 에 떠 있는 것(처마·차양·아케이드·광고판)을 0.5 m 격자에 찍어, 그 자리에 있는지 묻는 함수를 돌려준다. 있으면 문 간판이 가린다."""
    grid = np.zeros((N * 2, N * 2), bool)
    t = tris[(tris[:, :, 1].max(axis=1) > z0) & (tris[:, :, 1].min(axis=1) < z1) & (np.abs(tris[:, :, ::2]).max(axis=(1, 2)) < HALF)]
    k = np.ceil(np.ptp(t, axis=1).max(axis=1) / 0.45).astype(int).clip(1, 400)      # 삼각형마다 점 간격이 0.45 m 보다 촘촘하게
    k = 2 ** np.ceil(np.log2(k)).astype(int)
    for n in np.unique(k):
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1)); m = i + j <= n; w = np.stack([i[m], j[m], n - i[m] - j[m]], axis=1) / n
        q = t[k == n]
        for c in range(0, len(q), max(1, 2_000_000 // len(w))):                       # 메모리를 아끼려고 나눠 찍는다
            p = np.einsum("kj,njc->nkc", w, q[c:c + max(1, 2_000_000 // len(w))]).reshape(-1, 3); p = p[(p[:, 1] > z0) & (p[:, 1] < z1)]
            grid[((-p[:, 2] + HALF) * 2).astype(int).clip(0, N * 2 - 1), ((p[:, 0] + HALF) * 2).astype(int).clip(0, N * 2 - 1)] = True
    return lambda x, y: grid[int((y + HALF) * 2), int((x + HALF) * 2)]


def stamp(t, z0, z1):
    """삼각형들이 높이 z0~z1 m 에서 지나는 자리를 0.25 m 칸에 찍는다."""
    M = N * PROP_K; g = np.zeros((M, M), bool)
    t = t[(t[:, :, 1].max(axis=1) > z0) & (t[:, :, 1].min(axis=1) < z1)]; b = t[:, :, ::2]
    t = t[(b.max(axis=1) > -HALF).all(axis=1) & (b.min(axis=1) < HALF).all(axis=1)]
    k = 2 ** np.ceil(np.log2(np.ceil(np.ptp(t, axis=1).max(axis=1) * PROP_K / 0.9).clip(1, 4096))).astype(int)   # 점 간격을 칸보다 촘촘하게
    for n in np.unique(k):
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1)); m = i + j <= n; w = np.stack([i[m], j[m], n - i[m] - j[m]], axis=1) / n; q = t[k == n]; step = max(1, 2_000_000 // len(w))
        for c in range(0, len(q), step):
            p = np.einsum("kj,njc->nkc", w, q[c:c + step]).reshape(-1, 3); p = p[(p[:, 1] > z0) & (p[:, 1] < z1) & (np.abs(p[:, ::2]) < HALF).all(axis=1)]
            g[((HALF - p[:, 2]) * PROP_K).astype(int).clip(0, M - 1), ((p[:, 0] + HALF) * PROP_K).astype(int)] = True
    return g


def runs(g):
    """줄 단위 길이 부호화 [값, 개수, …]"""
    f = g.ravel().astype(np.int8); at = np.concatenate([[0], np.flatnonzero(np.diff(f)) + 1]); return np.stack([f[at], np.diff(np.append(at, len(f)))], axis=1).ravel().tolist()


def street_props(buildings):
    """거리 물건에 막히는 자리: 차·오토바이·노점·자판기·볼라드·벤치·행인·가게 앞 턱처럼 몸 높이에 있는 것을 0.25 m 칸에 찍고 러너 몸 반지름만큼 부풀린다.
    그래서 규칙부는 러너 가운데 한 점만 보면 된다. 건물 벽은 1 m 격자가 맡으므로 뺀다. 걸어 들어가는 건물 문 앞은 비운다."""
    g = stamp(load_tris(SRC, False, "body"), *PROP_Z); M = len(g); out = g.copy(); R = int(PROP_R * PROP_K + 0.5)
    for dy in range(-R, R + 1):
        for dx in range(-R, R + 1):
            if (dx or dy) and np.hypot(dx, dy) <= PROP_R * PROP_K + 0.25:
                out[max(0, dy):M + min(0, dy), max(0, dx):M + min(0, dx)] |= g[max(0, -dy):M + min(0, -dy), max(0, -dx):M + min(0, -dx)]
    for b in buildings:
        for x, y, nx, ny in b["doors"]:
            for f in np.arange(-3, 3.01, 0.12):
                for w in np.arange(-DOOR_W / 2, DOOR_W / 2 + 0.01, 0.12): out[int((y + ny * f + nx * w + HALF) * PROP_K), int((x + nx * f - ny * w + HALF) * PROP_K)] = False
    return runs(out)


def raised_floor():
    """보도처럼 길바닥보다 솟은 바닥: 칸 값 × WALK_H m. 화면에서 러너·발밑 표시·동네 사람을 그만큼 올려 바닥에 묻히지 않게 한다."""
    t = load_tris(SRC, False, "walk"); t = t[np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]) > 1e-5]; out = np.zeros((N * PROP_K,) * 2, np.int8)
    for v in (1, 2):
        g = np.pad(stamp(t[np.ptp(t[:, :, 1], axis=1) < 0.02], WALK_H * v - 0.03, WALK_H * v + 0.03), 1); near = sum(g[1 + a:g.shape[0] - 1 + a, 1 + b:g.shape[1] - 1 + b].astype(np.int8) for a in (-1, 0, 1) for b in (-1, 0, 1))
        out[g[1:-1, 1:-1] | (near >= 6)] = v       # 점 사이로 빠진 칸은 둘레를 보고 메운다
    return runs(out)


SHOP_KIND = ["bar", "shelf", "garage", "clinic", "arcade", "shelf", "repair", "garage", "cafe", "lobby", "shelf", "garage"]   # 가게 그림 칸의 종류(scripts/dungeon_art/nv_street.py _shop 의 순서. 자판기 = 진열대, 셔터 = 창고)
SHUT = (2, 7, 11)                # 셔터·창고 문 그림: 다른 가게가 있으면 그쪽을 먼저 쓴다


def shop_panels():
    """가게 앞면 한 칸씩: [가운데 x, y, 바깥쪽 x, y, 폭, 그림 번호]. 그림 파일의 shop 재질에서 읽는다."""
    b = SRC.read_bytes(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); out = []
    def acc(i, cnt):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; c = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]; z = np.dtype(c).itemsize; st = v.get("byteStride", cnt * z) // z
        q = np.frombuffer(b, c, (a["count"] - 1) * st + cnt, 20 + n + 8 + v.get("byteOffset", 0) + a.get("byteOffset", 0)); q = np.lib.stride_tricks.as_strided(q, (a["count"], cnt), (st * z, z)); return q / np.iinfo(c).max if a.get("normalized") else q
    for nd in j["nodes"]:
        if "mesh" not in nd or nd.get("name", "").startswith("far"): continue
        for p in j["meshes"][nd["mesh"]]["primitives"]:
            if j["materials"][p["material"]].get("name") != "shop": continue
            pos = acc(p["attributes"]["POSITION"], 3) * np.array(nd.get("scale", (1, 1, 1))) + np.array(nd.get("translation", (0, 0, 0))); uv = acc(p["attributes"]["TEXCOORD_0"], 2); idx = acc(p["indices"], 1)[:, 0].astype(int).reshape(-1, 6)
            for q in idx:
                v = pos[np.unique(q)]; t = uv[np.unique(q)].mean(axis=0); lo = v[v[:, 1] < 2]
                if len(v) != 4 or len(lo) != 2: continue
                (ax, _, az), (bx, _, bz) = lo; w = np.hypot(bx - ax, bz - az)
                if w > 1: out.append([(ax + bx) / 2, -(az + bz) / 2, (bz - az) / w, (bx - ax) / w, w, int(uv[np.unique(q)][:, 0].min() * SHOP_COLS + 0.05) + SHOP_COLS * int(uv[np.unique(q)][:, 1].min() * SHOP_ROWS + 0.05)])
    return out


def door_fronts(tris, G):
    """건물마다 문을 달 만한 자리: {건물 번호: [[점수(작을수록 좋다), x, y, 바깥쪽 x, y, 안 모습]]}. 가게 앞면이 먼저고, 없으면 넓은 벽."""
    at = lambda x, y: G[int(np.floor(y + HALF)), int(np.floor(x + HALF))] if abs(x) < HALF - 1 and abs(y) < HALF - 1 else 1
    stuff = overhang(load_tris(SRC, False, "body"), 0.5, 2.4); out = {}
    def add(x, y, nx, ny, base, look):
        if max(abs(x), abs(y)) > HALF - 6: return
        for s in (1, -1):                                              # 어느 쪽이 건물 안인지는 땅 자료로 안다
            b = next((v for v in (at(x - nx * s * f, y - ny * s * f) for f in (0.6, 1.2, 1.8, 2.4)) if v >= 2), 0)
            if b and at(x + nx * s * 2.6, y + ny * s * 2.6) == 0: nx, ny = nx * s, ny * s; break
        else: return
        wall = lambda fs: any(at(x + nx * f - ny * w, y + ny * f + nx * w) != 0 for f in fs for w in (-1, 0, 1))
        if wall((3.4, 4.2, 5)): base += 40                             # 앞이 5 m 는 트여야 들어갈 곳으로 보인다. 골목 안쪽 건물은 다른 자리가 없을 때만 좁은 쪽에 단다
        mess = sum(bool(stuff(x + nx * f - ny * w, y + ny * f + nx * w)) for f in np.arange(1, 5, 0.5) for w in (-1, -0.5, 0, 0.5, 1))   # 문 앞을 가리는 노점·기둥·차
        out.setdefault(int(b) - 2, []).append([base + mess * 0.4 + h32("front", round(x), round(y)) % 100 / 100, float(x), float(y), float(nx), float(ny), look])
    for x, y, nx, ny, w, k in shop_panels():
        if w > 3: add(x, y, nx, ny, 6 if k % 12 in SHUT else 0, SHOP_KIND[k % 12])
    e = tris[(tris[:, :, 1].min(axis=1) < 1) & (tris[:, :, 1].max(axis=1) > 3)]; P = np.stack([e[:, :, 0], -e[:, :, 2]], axis=2); d = P[:, [1, 2, 0]] - P; L = np.hypot(d[..., 0], d[..., 1]); k = L.argmax(axis=1); i = np.arange(len(P))
    for a, v, l in zip(P[i, k], d[i, k], L[i, k]):
        if l > 2.7: add(a[0] + v[0] / 2, a[1] + v[1] / 2, v[1] / l, -v[0] / l, 30 - min(l, 14), "plain")
    return out


def carve(G, ext, bid, x, y, nx, ny):
    """문 자리의 벽 칸을 문 폭만큼 뚫어 안팎을 잇는다. 이어지지 않으면 False."""
    cell = lambda f, w: (int(np.floor(y + ny * f + nx * w + HALF)), int(np.floor(x + nx * f - ny * w + HALF)))
    a = next((f for f in np.arange(0, 3.2, 0.2) if G[cell(f, 0)] == 0 and ext[cell(f, 0)]), None); b = next((f for f in np.arange(0, 3.2, 0.2) if G[cell(-f, 0)] == 2 + bid), None)
    if a is None or b is None: return False
    for f in np.arange(-b, a, 0.2):
        for w in np.arange(-DOOR_W / 2 + 0.1, DOOR_W / 2, 0.2):
            if G[cell(f, w)] == 1: G[cell(f, w)] = 2 + bid
    return True


def lit_door_spots(tris, G):
    """싸움터 문을 달 수 있는 자리(CTY-08): 카메라 쪽(남쪽)을 보는 곧은 외벽이고, 앞마당이 트여 있고, 뒤가 건물인 곳.
    문은 그림에 없는 것을 게임이 붙이므로(web/dungeon/place.js) 벽 모양을 아는 여기서 미리 골라 둔다. [x, y, 바깥쪽 x, 바깥쪽 y, 건물 번호]"""
    e1 = tris[:, 1] - tris[:, 0]; e2 = tris[:, 2] - tris[:, 0]
    n = np.cross(e1, e2); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    t = tris[(np.abs(n[:, 1]) < 0.05) & (tris[:, :, 1].min(axis=1) < 1.0) & (tris[:, :, 1].max(axis=1) > GATE_H)]
    P = np.stack([t[:, :, 0], -t[:, :, 2]], axis=2)                       # 게임 좌표(x 동, y 북)
    d = np.stack([P[:, 0] - P[:, 1], P[:, 1] - P[:, 2], P[:, 0] - P[:, 2]], axis=1); k = np.hypot(d[..., 0], d[..., 1]).argmax(axis=1)
    i = np.arange(len(P)); A = P[i, [(0, 1, 0)[q] for q in k]]; B = P[i, [(1, 2, 2)[q] for q in k]]; L = np.hypot(*(B - A).T)
    keep = L > 0.4; A, B, L = A[keep], B[keep], L[keep]; U = (B - A) / L[:, None]
    at = lambda x, y: G[int(np.floor(y + HALF)), int(np.floor(x + HALF))] if abs(x) < HALF - 1 and abs(y) < HALF - 1 else 1
    all_t = load_tris(SRC, False); over, sight, stuff = overhang(all_t, 2.8, 5.2), overhang(all_t, 3.6, 6.4), overhang(all_t, 0.5, 2.8)   # sight: 카메라(남쪽 약 20 m, 높이 7 m)에서 간판까지의 눈길 높이
    out = []
    for a, u, l in sorted(zip(A.tolist(), U.tolist(), L.tolist())):
        nx, ny = u[1], -u[0]
        if ny > 0: nx, ny = -nx, -ny
        if ny > -0.8 or l < 1.5: continue                                # 카메라에서 정면에 가깝게 보이는 벽만
        same = np.abs((A[:, 0] - a[0]) * nx + (A[:, 1] - a[1]) * ny) < 0.2
        same &= np.abs(U[:, 0] * nx + U[:, 1] * ny) < 0.05
        s0 = (A[same, 0] - a[0]) * u[0] + (A[same, 1] - a[1]) * u[1]; s1 = (B[same, 0] - a[0]) * u[0] + (B[same, 1] - a[1]) * u[1]
        lo, hi = np.minimum(s0, s1), np.maximum(s0, s1)
        for c in np.arange(0.5, l, 1.0):
            if not all(((lo <= c + w + 0.05) & (hi >= c + w - 0.05)).any() for w in np.arange(-GATE_W / 2, GATE_W / 2 + 0.1, 0.5)): continue
            x, y = a[0] + u[0] * c, a[1] + u[1] * c
            if any(at(x + nx * f + u[0] * w, y + ny * f + u[1] * w) != 0 for f in range(2, GATE_FRONT + 1) for w in (-3, -1.5, 0, 1.5, 3)): continue
            if any(sum(over(x + nx * f + u[0] * w, y + ny * f + u[1] * w) for w in np.arange(-2.6, 2.7, 0.4)) >= 3 for f in np.arange(0.9, 5, 0.4)): continue
            if any(sum(sight(x + w, y - f) for w in np.arange(-2.8, 2.9, 0.4)) >= 4 for f in np.arange(4, 14, 0.5)): continue   # 가는 기둥·전선쯤은 괜찮다
            if any(stuff(x + nx * f + u[0] * w, y + ny * f + u[1] * w) for f in np.arange(1, 5, 0.4) for w in np.arange(-1.2, 1.3, 0.4)): continue   # 문 앞에 노점·기둥·벤치
            b = next((v for v in (at(x - nx * f, y - ny * f) for f in (1, 2, 3, 4)) if v >= 2), 0)
            if not b or any(np.hypot(o[0] - x, o[1] - y) < 12 for o in out): continue
            out.append([round(x, 2), round(y, 2), round(nx, 3), round(ny, 3), int(b) - 2])
    return out


def label(mask):
    """4방향으로 이어진 칸 묶음에 번호를 매긴다."""
    lab = -np.ones(mask.shape, np.int32); k = 0
    H, Wd = mask.shape
    for y0 in range(H):
        for x0 in range(Wd):
            if mask[y0, x0] and lab[y0, x0] < 0:
                q = deque([(y0, x0)]); lab[y0, x0] = k
                while q:
                    y, x = q.popleft()
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < H and 0 <= nx < Wd and mask[ny, nx] and lab[ny, nx] < 0:
                            lab[ny, nx] = k; q.append((ny, nx))
                k += 1
    return lab, k


def main():
    tris = load_tris(SRC)
    W = raster_walls(tris)
    # 바깥: 가장자리에서 벽을 넘지 않고 닿는 칸
    ext = np.zeros((N, N), bool); q = deque()
    for i in range(N):
        for y, x in ((0, i), (N - 1, i), (i, 0), (i, N - 1)):
            if not W[y, x] and not ext[y, x]:
                ext[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < N and 0 <= nx < N and not W[ny, nx] and not ext[ny, nx]:
                ext[ny, nx] = True; q.append((ny, nx))
    inner = (~ext) & (W == 0)
    lab, k = label(inner)
    G = np.where(W == 1, 1, 0).astype(np.int32)
    sizes = np.bincount(lab[lab >= 0], minlength=k)
    rooms = [i for i in range(k) if sizes[i] >= MIN_ROOM]
    G[(lab >= 0) & np.isin(lab, [i for i in range(k) if sizes[i] < MIN_ROOM])] = 1   # 작은 닫힌 칸 = 기둥
    bmap = {old: new for new, old in enumerate(rooms)}
    for old, new in bmap.items():
        G[lab == old] = 2 + new
    buildings = []; fronts = door_fronts(tris, G)
    for old, bid in bmap.items():
        ys, xs = np.nonzero(G == 2 + bid)
        b = {"id": bid, "use": USES[h32("use", bid) % len(USES)], "area": int(len(xs)),
             "box": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
             "c": [round(float(xs.mean()) + 0.5 - HALF, 1), round(float(ys.mean()) + 0.5 - HALF, 1)], "doors": []}
        # 문: 가게 앞면 한 칸의 가운데에, 벽이 보는 방향 그대로. 가게가 없는 건물은 가장 넓고 앞이 트인 벽의 가운데(FLD-06)
        spots_ = sorted(fronts.get(bid, []), key=lambda f: f[0])
        b["look"] = spots_[0][5] if spots_ else "plain"
        for f in spots_:
            if len(b["doors"]) >= (1 if b["area"] < 900 else 2): break
            _, x, y, nx, ny, _ = f
            if any(np.hypot(x - d[0], y - d[1]) < 20 for d in b["doors"]) or not carve(G, ext, bid, x, y, nx, ny): continue
            b["doors"].append([round(x, 2), round(y, 2), round(nx, 3), round(ny, 3)])
        if not b["doors"]:                                                # 앞이 막힌 벽뿐인 건물: 안팎이 마주 보는 칸 아무 데나(전에 쓰던 방법)
            cand = [(x + dx * t, y + dy * t, dx, dy) for y, x in zip(ys, xs) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)) for t in (1, 2, 3)
                    if 0 < y + dy * (t + 1) < N and 0 < x + dx * (t + 1) < N and all(G[y + dy * k, x + dx * k] == 1 for k in range(1, t + 1)) and G[y + dy * (t + 1), x + dx * (t + 1)] == 0 and ext[y + dy * (t + 1), x + dx * (t + 1)]]
            if cand:
                x, y, dx, dy = cand[h32("door", bid, 0) % len(cand)]; x, y = float(x + 0.5 - HALF), float(y + 0.5 - HALF)
                if carve(G, ext, bid, x, y, dx, dy): b["doors"].append([x, y, dx, dy])
        # 가구·기둥: 넓은 건물 안에 몇 개(원거리 탄을 막고 숨을 곳, FLD-06). 문에서 걸어 닿는 칸이 끊기지 않을 때만 둔다
        if b["area"] >= 80:
            nf = min(12, b["area"] // 150 + 1)
            for j in range(nf):
                i0 = h32("furn", bid, j) % len(xs)
                fx, fy = int(xs[i0]), int(ys[i0])
                fw, fh = 1 + h32("fw", bid, j) % 3, 1 + h32("fh", bid, j) % 3
                cells = [(fy + a, fx + c) for a in range(fh) for c in range(fw)
                         if 0 <= fy + a < N and 0 <= fx + c < N and G[fy + a, fx + c] == 2 + bid]
                if not cells or any(abs(fx - (d[0] + HALF)) + abs(fy - (d[1] + HALF)) < 6 for d in b["doors"]):
                    continue
                for c in cells: G[c] = 1
                m = G[b["box"][1]:b["box"][3] + 1, b["box"][0]:b["box"][2] + 1] == 2 + bid
                if label(m)[1] != 1:
                    for c in cells: G[c] = 2 + bid
        b["area"] = int((G == 2 + bid).sum())
        buildings.append(b)
    with ProcessPoolExecutor(2) as ex:                      # 서로 상관없는 세 계산을 함께 돌린다
        props, floor = ex.submit(street_props, buildings), ex.submit(raised_floor); spots = lit_door_spots(tris, G)
    # 칸 값을 줄 단위 길이 부호화(값, 개수 …)
    flat = G.ravel(); rle = []
    i = 0
    while i < len(flat):
        j = i
        while j < len(flat) and flat[j] == flat[i]:
            j += 1
        rle += [int(flat[i]), j - i]; i = j
    out = json.dumps({"half": HALF, "cell": 1, "n": N, "rle": rle, "buildings": buildings, "spots": spots, "props": {"k": PROP_K, "runs": props.result(), "floor": floor.result(), "step": WALK_H},
                      "src": "scripts/dungeon_art/preview/city_zone.glb"}, ensure_ascii=False, separators=(",", ":"))
    if "--check" in sys.argv:
        same = OUT.exists() and OUT.read_text() == out
        print("city.json 일치" if same else "city.json 이 도시 그림과 어긋남: python3 scripts/dungeon/build_city_data.py")
        sys.exit(0 if same else 1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(out)
    print("건물", len(buildings), "문", sum(len(b["doors"]) for b in buildings), "싸움터 문 자리", len(spots), "크기", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
