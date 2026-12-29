"""가게 앞면과 그 위 간판의 업종을 맞춘다 — 수리점 진열대 위에 '골목라면'이 걸리지 않게(사용자 2026-12-22 "입구랑 안에랑 너무 다르고").
간판 그림은 32칸 한 장(nv_street.SHOP_NAMES)이라, 간판 네모마다 가리키는 칸만 바꾼다. 모양·자리·파일 크기는 그대로다.
간판 바로 아래(옆으로 4 m 안) 같은 벽에 가게 앞면이 있을 때만 바꾸고, 가까운 데 같은 상호가 겹치지 않게 고른다. 여러 번 돌려도 결과가 같다.
사용: python scripts/dungeon_art/match_signs.py [glb]   — 네온시티는 repack_web.mjs 로 풀어서 고치고 다시 싼다
    (build_city.py 로 도시를 새로 만든 뒤, build_city_data.py 를 돌리기 전에)"""
import json, pathlib, struct, sys, zlib

import numpy as np

SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).parent / "preview/city_zone.glb"
COLS, ROWS = 4, 6                           # 가게 그림판의 칸 수(nv_street.SHOP_COLS·SHOP_ROWS)
# 가게 그림 12칸의 종류(nv_street._shop 순서)와 어울리는 상호 번호(nv_street.SHOP_NAMES 순서)
KIND = ["bar", "shelf", "shut", "clinic", "arcade", "vend", "repair", "shut", "cafe", "lobby", "shelf", "garage"]
NAMES = {"bar": [0, 6, 9, 13, 31], "shelf": [3, 4, 10, 21, 25], "vend": [10, 3, 4], "clinic": [5, 7, 11], "arcade": [19, 22], "repair": [1, 8, 14, 20, 23, 24], "cafe": [15, 26], "lobby": [2, 12, 17, 28, 29], "garage": [16, 18, 27, 30]}
NAMES["shut"] = [i for i in range(32)]      # 셔터를 내린 가게는 어떤 상호든 어색하지 않다


def main():
    b = bytearray(SRC.read_bytes()); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); off = 20 + n + 8
    def acc(i, cnt):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; c = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]; z = np.dtype(c).itemsize; s = v.get("byteStride", cnt * z)
        q = np.ndarray((a["count"], cnt), c, b, off + v.get("byteOffset", 0) + a.get("byteOffset", 0), (s, z)); return q, (np.iinfo(c).max if a.get("normalized") else 1)
    class UV:                                 # 그림 좌표. 줄여 둔 파일은 0~1 을 2바이트 정수로 적는다
        def __init__(self, i): self.q, self.k = acc(i, 2)
        def __getitem__(self, i): return self.q[i] / self.k if self.k != 1 else self.q[i]
        def __setitem__(self, i, v): self.q[i] = np.clip(np.rint(v * self.k), 0, self.k) if self.k != 1 else v
    def quads(mat):
        for nd in j["nodes"]:
            if "mesh" not in nd or nd.get("name", "").startswith("far"): continue
            for p in j["meshes"][nd["mesh"]]["primitives"]:
                if j["materials"][p["material"]].get("name") != mat: continue
                P, k = acc(p["attributes"]["POSITION"], 3); P = P / k * np.array(nd.get("scale", (1, 1, 1))) + np.array(nd.get("translation", (0, 0, 0))); uv = UV(p["attributes"]["TEXCOORD_0"])
                for q in acc(p["indices"], 1)[0][:, 0].astype(int).reshape(-1, 6): yield P, uv, np.unique(q)
    shops = []
    for P, uv, i in quads("shop"):
        v = P[i]; t = uv[i]; e = v[:, ::2] - v[:, ::2].mean(axis=0); d = e[np.hypot(*e.T).argmax()]; w = 2 * np.hypot(*d)
        shops.append((*v[:, ::2].mean(axis=0), *(d / (w / 2)), w, KIND[(int(t[:, 0].min() * COLS + .05) + COLS * int(t[:, 1].min() * ROWS + .05)) % 12]))
    S = np.array([s[:5] for s in shops]); used = []; done = same = far = 0
    for P, uv, i in quads("signs"):
        v = P[i]; c = v[:, ::2].mean(axis=0); e = v[:, ::2] - c; d = e[np.hypot(*e.T).argmax()]; d = d / (np.hypot(*d) or 1)
        r = S[:, :2] - c; along = np.abs(r @ d); out = np.abs(r @ np.array([-d[1], d[0]])); ok = (np.abs(S[:, 2] * d[0] + S[:, 3] * d[1]) > .95) & (out < 3.6) & (along < 4)
        if not ok.any() or v[:, 1].min() > 7: far += 1; continue
        k = shops[np.where(ok, along + out * .2, 1e9).argmin()][5]; t = uv[i]; cu, cv = int(np.floor(t[:, 0].min() * 4 + .02)), int(np.floor(t[:, 1].min() * 8 + .02)); old = cv * 4 + cu
        near = {m for x, m in used if np.hypot(*(x - c)) < 45}; pool = NAMES[k]
        if old in pool and old not in near: new = old
        else: new = sorted(pool, key=lambda m: (m in near, zlib.crc32(f"{c[0]:.0f},{c[1]:.0f},{m}".encode())))[0]
        used.append((c, new)); same += new == old; done += 1
        if new != old: uv[i] = t + np.array([(new % 4 - cu) / 4, (new // 4 - cv) / 8], np.float32)
    SRC.write_bytes(bytes(b)); print(f"가게 {len(shops)}칸 · 간판 {done + far}장: 맞춤 {done}(그대로 {same}), 아래 가게가 없는 간판 {far}")


if __name__ == "__main__":
    main()
