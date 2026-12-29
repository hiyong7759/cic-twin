"""glb 줄이기 — 법선을 빼고 좌표를 16비트로 줄인다. 그림이 없는 재질은 점도 합친다.

왜: 거리 물건·건물 턱을 넣으니 40 MB 가 됐다. 그림 없는 각진 부품은 법선이 없어도 된다(glTF 규칙: 법선이 없으면 보는 쪽이 면마다 각지게 칠한다).
    법선을 빼면 상자 하나가 점 24개 → 8개가 되고, 좌표는 KHR_mesh_quantization(three.js 가 바로 읽음)으로 12 → 8 바이트가 된다.
그대로 두는 것: 부드럽게 칠하는 선체(hull)의 법선, 게임이 벽을 읽는 fac_*·conc·skel 의 좌표(float32 여야 scripts/dungeon/build_city_data.py 가 읽는다).
실행: python pack_glb.py 들어갈.glb 나올.glb
"""
import json, struct, sys
import numpy as np

KEEP = ("fac_", "conc", "skel")
CT = {5123: np.uint16, 5125: np.uint32, 5126: np.float32, 5121: np.uint8}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def pack(src, dst, inst=(), decal=None, cell=133.0):
    b = open(src, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); B = memoryview(b)[28 + n:]
    raw = lambda i: bytes(B[j["bufferViews"][i].get("byteOffset", 0):][:j["bufferViews"][i]["byteLength"]])
    def arr(i):
        a = j["accessors"][i]; k = NC[a["type"]]
        return np.frombuffer(raw(a["bufferView"]), CT[a["componentType"]], a["count"] * k, a.get("byteOffset", 0)).reshape(-1, k)
    out, views, accs = bytearray(), [], []
    def put(data, **kw):
        while len(out) % 4: out.append(0)
        views.append({"buffer": 0, "byteOffset": len(out), "byteLength": len(data), **kw}); out.extend(data); return len(views) - 1
    def copy(i, target):
        a = dict(j["accessors"][i]); a["bufferView"] = put(arr(i).tobytes(), target=target); accs.append(a); return len(accs) - 1
    def quant(p, uniform=False):
        """좌표를 16비트로. uniform=True 면 세 축을 같은 비율로(복제 행렬에 합칠 수 있게). (accessor, 원점, 배율)"""
        v = arr(p["attributes"]["POSITION"]); lo, hi = v.min(0), v.max(0); ext = np.maximum(hi - lo, 1e-3)
        if uniform: ext = np.full(3, ext.max())
        q = np.round((v - lo) / ext * 65535).astype(np.uint16); return q, lo, ext
    def putv(a, comp, typ, stride=None, **kw):
        accs.append({"bufferView": put(a.tobytes(), target=34962, **({"byteStride": stride} if stride else {})), "componentType": comp, "count": len(a), "type": typ, **kw}); return len(accs) - 1
    protos = {}
    for nd in [n for n in j["nodes"] if n.get("name", "").startswith("p_")]:           # 복제할 원형: 법선은 남기고(부드러운 차체) 모두 정수로
        m = j["meshes"][nd["mesh"]]; allv = np.concatenate([arr(p["attributes"]["POSITION"]) for p in m["primitives"]]); lo, ext = allv.min(0), float((allv.max(0) - allv.min(0)).max())
        for p in m["primitives"]:
            at = p["attributes"]; v, nr = arr(at["POSITION"]), arr(at["NORMAL"]); q = np.zeros((len(v), 4), np.uint16); q[:, :3] = np.round((v - lo) / ext * 65535); n8 = np.zeros((len(v), 4), np.int8); n8[:, :3] = np.round(nr * 127)
            na = {"POSITION": putv(q, 5123, "VEC3", 8, normalized=True, min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist()), "NORMAL": putv(n8, 5120, "VEC3", 4, normalized=True)}
            if "TEXCOORD_0" in at: na["TEXCOORD_0"] = putv(np.round(np.clip(arr(at["TEXCOORD_0"]), 0, 1) * 65535).astype(np.uint16), 5123, "VEC2", normalized=True)
            ix = arr(p["indices"]).ravel().astype(np.uint16); accs.append({"bufferView": put(ix.tobytes(), target=34963), "componentType": 5123, "count": len(ix), "type": "SCALAR"}); p["attributes"], p["indices"] = na, len(accs) - 1
        protos[nd["name"][2:]] = (nd["mesh"], lo, ext)
    if protos:
        keep = [i for i, n in enumerate(j["nodes"]) if not n.get("name", "").startswith("p_")]; mp = {o: i for i, o in enumerate(keep)}; j["nodes"] = [j["nodes"][i] for i in keep]; sc = j["scenes"][0]; sc["nodes"] = [mp[i] for i in sc["nodes"] if i in mp]
        grp = {}
        for (nm, x, y, z, yaw, k) in inst: grp.setdefault((nm, int(x // cell), int(y // cell)), []).append((x, z, -y, yaw, k))
        for (nm, cx, cy), L in sorted(grp.items()):
            mesh, lo, ext = protos[nm]; A = np.array(L, np.float64); c, s_ = np.cos(A[:, 3]), np.sin(A[:, 3]); o = lo[None] * A[:, 4:5]
            T = np.stack([A[:, 0] + c * o[:, 0] + s_ * o[:, 2], A[:, 1] + o[:, 1], A[:, 2] - s_ * o[:, 0] + c * o[:, 2]], 1).astype(np.float32)
            Q = np.stack([np.zeros(len(A)), np.sin(A[:, 3] / 2), np.zeros(len(A)), np.cos(A[:, 3] / 2)], 1).astype(np.float32); S = np.repeat((A[:, 4:5] * ext).astype(np.float32), 3, 1)
            sc["nodes"].append(len(j["nodes"])); j["nodes"].append({"name": f"i_{nm}_{cx}_{cy}", "mesh": mesh, "extensions": {"EXT_mesh_gpu_instancing": {"attributes": {"TRANSLATION": putv(T, 5126, "VEC3"), "ROTATION": putv(Q, 5126, "VEC4"), "SCALE": putv(S, 5126, "VEC3")}}}})
    for nd in j["nodes"]:
        if "mesh" not in nd or "extensions" in nd: continue
        m = j["meshes"][nd["mesh"]]; nm = nd["name"].removeprefix("far_")
        for p in m["primitives"]:
            at = p["attributes"]
            if nm == "hull" or len(m["primitives"]) > 1:
                p["attributes"] = {k: copy(v, 34962) for k, v in at.items()}; p["indices"] = copy(p["indices"], 34963); continue
            at.pop("NORMAL", None); uv = arr(at["TEXCOORD_0"]) if "TEXCOORD_0" in at else None
            if nm.startswith(KEEP):
                p["attributes"] = {k: copy(v, 34962) for k, v in at.items()}; p["indices"] = copy(p["indices"], 34963); continue
            v, idx = arr(at["POSITION"]), arr(p["indices"]).ravel().astype(np.int64)
            lo, hi = v.min(0), v.max(0); ext = np.maximum(hi - lo, 1e-3)
            q = np.round((v - lo) / ext * 65535).astype(np.uint16)
            key = q if uv is None else np.hstack([q.astype(np.float32), np.round(uv, 5)])
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); u = q[first]; t = inv.ravel()[idx].reshape(-1, 3)
            t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
            pos = np.zeros((len(u), 4), np.uint16); pos[:, :3] = u
            accs.append({"bufferView": put(pos.tobytes(), byteStride=8, target=34962), "componentType": 5123, "normalized": True, "count": len(u), "type": "VEC3",
                         "min": u.min(0).tolist(), "max": u.max(0).tolist()}); at2 = {"POSITION": len(accs) - 1}
            if uv is not None:
                accs.append({"bufferView": put(uv[first].astype(np.float32).tobytes(), target=34962), "componentType": 5126, "count": len(u), "type": "VEC2"}); at2["TEXCOORD_0"] = len(accs) - 1
            ty, c = (np.uint16, 5123) if len(u) < 65535 else (np.uint32, 5125)
            accs.append({"bufferView": put(t.astype(ty).tobytes(), target=34963), "componentType": c, "count": int(t.size), "type": "SCALAR"})
            p["attributes"] = at2; p["indices"] = len(accs) - 1
            nd["translation"] = [float(x) for x in lo]; nd["scale"] = [float(x) for x in ext]
    for im in j.get("images", []):
        if decal and im.get("name", "").startswith("decal"):                        # 투명 그림은 PNG 그대로(JPEG 는 투명이 없다)
            im["bufferView"] = put(open(decal, "rb").read()); im["mimeType"] = "image/png"
        else:
            im["bufferView"] = put(raw(im["bufferView"]))
    for m in j["materials"]:
        if m["name"] == "decal": m["alphaMode"] = "MASK"; m["alphaCutoff"] = .4
    while len(out) % 4: out.append(0)
    j["bufferViews"], j["accessors"], j["buffers"] = views, accs, [{"byteLength": len(out)}]
    for k in ("extensionsUsed", "extensionsRequired"):
        j[k] = sorted(set(j.get(k, [])) | {"KHR_mesh_quantization"} | ({"EXT_mesh_gpu_instancing"} if protos else set()))
    js = json.dumps(j, separators=(",", ":"), ensure_ascii=False).encode(); js += b" " * (-len(js) % 4)
    with open(dst, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(out))); f.write(struct.pack("<I4s", len(js), b"JSON") + js); f.write(struct.pack("<I4s", len(out), b"BIN\0") + out)
    tri = sum(accs[p["indices"]]["count"] // 3 for m in j["meshes"] for p in m["primitives"])
    tri += 0
    print("pack", round(len(b) / 1e6, 1), "→", round((len(js) + len(out)) / 1e6, 1), "MB · 삼각형", tri)


if __name__ == "__main__":
    pack(sys.argv[1], sys.argv[2])
