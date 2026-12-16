#!/usr/bin/env python3
"""던전 게임 필드의 걸을 수 있는 땅 자료 만들기: city_zone.glb → web/dungeon/data/city.json

존재 이유: 게임 규칙부(web/dungeon/engine)는 그림 파일을 읽지 않는다(DGE-08). 러너가 어디를 걸을 수 있고,
    어느 칸이 건물 벽·건물 안인지, 문이 어디인지를 미리 격자 한 장으로 만들어 둔다. 건물 모양은 그림(city_zone.glb)과 같다.
만드는 것: 1 m 격자(구역 800 m × 800 m). 칸 값 0 = 바깥 바닥, 1 = 벽·가구(못 지나감), 2+i = i 번 건물 안.
    건물마다 문 칸(FLD-06 "문으로 걸어 들어가고 걸어 나온다")과 안의 가구(원거리 탄을 막는다)를 정해 넣는다.
    건물 용도(KNW-02 의 속성과 짝)는 그림에 없어서 건물 번호로 고르게 나눈다(결정 전 임시, PR 보고 「결정할 것」).
사용: python3 scripts/dungeon/build_city_data.py [--check]   (numpy 필요. 결과는 직접 고치지 않고 이 스크립트로 다시 만든다)
    도시 그림(city_zone.glb)은 다른 작업에서 계속 고쳐진다. 그림이 바뀌면 다시 돌린다. --check 는 그림과 어긋났으면 실패(검수에서 돈다).
"""
import json, struct, sys, hashlib
from collections import deque
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "scripts/dungeon_art/preview/city_zone.glb"
OUT = ROOT / "web/dungeon/data/city.json"
HALF = 400                      # 그림의 구역 반쪽 크기(m) — scripts/dungeon_art/zone_plan.py 의 HALF 와 같다
N = HALF * 2                    # 격자 한 변 칸 수(1 m 칸)
USES = ["상가", "주거", "공장", "업무", "공공", "교육"]   # KNW-02 표의 건물 용도
MIN_ROOM = 12                   # 이보다 작은 닫힌 칸 묶음은 기둥(못 지나감)으로 본다(m²) — 근거 없음(그림의 기둥·난간 크기 눈대중)
DOOR_W = 3                      # 문 폭(칸 = m) — 근거 없음(러너 몸 폭 1 m 의 세 배)


def h32(*k):
    """건물 번호로 늘 같은 값을 내는 해시(그림이 같으면 문·가구·용도도 같다)."""
    return int.from_bytes(hashlib.sha256("|".join(map(str, k)).encode()).digest()[:4], "little")


def load_tris(path):
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    binoff = 20 + n + 8
    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
        comp = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        cnt = {"VEC3": 3, "SCALAR": 1}[a["type"]]
        off = binoff + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(b, comp, a["count"] * cnt, off).reshape(-1, cnt) if cnt > 1 else np.frombuffer(b, comp, a["count"], off)
    out = []
    for nd in j["nodes"]:
        name = nd.get("name", "")
        # 벽이 되는 것: 건물 겉면(fac_*), 콘크리트(conc: 원통 중심탑·띠), 뼈대 건물(skel). 먼 배경(far_*)·공중 유리 다리(fac_glass)는 뺀다
        if not (name.startswith("fac_") or name in ("conc", "skel")) or name == "fac_glass" or "mesh" not in nd:
            continue
        for p in j["meshes"][nd["mesh"]]["primitives"]:
            pos = acc(p["attributes"]["POSITION"]).astype(np.float64)
            idx = acc(p["indices"]).astype(np.int64).reshape(-1, 3)
            out.append(pos[idx])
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
    buildings = []
    for old, bid in bmap.items():
        ys, xs = np.nonzero(G == 2 + bid)
        b = {"id": bid, "use": USES[h32("use", bid) % len(USES)], "area": int(len(xs)),
             "box": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
             "c": [round(float(xs.mean()) + 0.5 - HALF, 1), round(float(ys.mean()) + 0.5 - HALF, 1)], "doors": []}
        # 문: 벽 한 겹(두께 1~3칸)을 사이에 두고 안과 바깥이 마주 보는 곳. 건물 번호로 골라 늘 같은 자리
        cand = []
        for y, x in zip(ys, xs):
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                for t in (1, 2, 3):
                    wy, wx = y + dy * t, x + dx * t
                    oy, ox = wy + dy, wx + dx
                    if not (0 <= oy < N and 0 <= ox < N) or G[wy, wx] != 1:
                        break
                    if G[oy, ox] == 0 and ext[oy, ox]:
                        cand.append((y, x, dy, dx, t)); break
        if not cand:
            buildings.append(b); continue
        nd = 1 if b["area"] < 900 else 2
        picks = []
        for j in range(nd):
            c = cand[h32("door", bid, j) % len(cand)]
            if all(abs(c[0] - p[0]) + abs(c[1] - p[1]) > 20 for p in picks):
                picks.append(c)
        for (y, x, dy, dx, t) in picks:
            px, py = (abs(dy), abs(dx))        # 문 폭 방향(벽을 따라)
            for w in range(-(DOOR_W // 2), DOOR_W // 2 + 1):
                for s in range(1, t + 1):
                    wy, wx = y + dy * s + py * w, x + dx * s + px * w
                    if 0 <= wy < N and 0 <= wx < N and G[wy, wx] == 1:
                        G[wy, wx] = 2 + bid
            b["doors"].append([round(x + dx * (t + 1) * 0.5 + 0.5 - HALF, 1), round(y + dy * (t + 1) * 0.5 + 0.5 - HALF, 1), dx, dy])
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
    # 칸 값을 줄 단위 길이 부호화(값, 개수 …)
    flat = G.ravel(); rle = []
    i = 0
    while i < len(flat):
        j = i
        while j < len(flat) and flat[j] == flat[i]:
            j += 1
        rle += [int(flat[i]), j - i]; i = j
    out = json.dumps({"half": HALF, "cell": 1, "n": N, "rle": rle, "buildings": buildings,
                      "src": "scripts/dungeon_art/preview/city_zone.glb"}, ensure_ascii=False, separators=(",", ":"))
    if "--check" in sys.argv:
        same = OUT.exists() and OUT.read_text() == out
        print("city.json 일치" if same else "city.json 이 도시 그림과 어긋남: python3 scripts/dungeon/build_city_data.py")
        sys.exit(0 if same else 1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(out)
    print("건물", len(buildings), "문", sum(len(b["doors"]) for b in buildings), "크기", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
