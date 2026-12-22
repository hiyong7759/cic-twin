"""glb 안의 그림을 WebP 로 바꾸고 pack_web.mjs 로 모양 자료를 압축한다. 왜·언제 쓰는지는 pack_web.mjs 머리말.
실행: python pack_web.py 들어갈.glb 나올.glb
"""
import gzip, io, json, os, struct, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))


def webp(src, dst):
    b = open(src, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; im = {i["bufferView"]: i for i in j["images"]}; out = bytearray(); k0 = k1 = 0
    for i, v in enumerate(j["bufferViews"]):
        d = B[v.get("byteOffset", 0):][:v["byteLength"]]
        if i in im:
            p = Image.open(io.BytesIO(d)); p = p if p.mode in ("RGB", "RGBA") else p.convert("RGBA" if "A" in p.mode or "transparency" in p.info else "RGB"); f = io.BytesIO(); nm = im[i].get("name", "")
            p.save(f, "WEBP", quality=88 if nm.endswith("_n") else 82, method=6, exact=True); k0 += len(d)
            if f.tell() < len(d): d = f.getvalue(); im[i]["mimeType"] = "image/webp"
            k1 += len(d)
        while len(out) % 4: out.append(0)
        v["byteOffset"] = len(out); v["byteLength"] = len(d); out += d
    for t in j["textures"]:
        if j["images"][t["source"]]["mimeType"] == "image/webp": t["extensions"] = {"EXT_texture_webp": {"source": t.pop("source")}}
    for k in ("extensionsUsed", "extensionsRequired"): j[k] = sorted(set(j.get(k, [])) | {"EXT_texture_webp"})
    while len(out) % 4: out.append(0)
    j["buffers"] = [{"byteLength": len(out)}]; js = json.dumps(j, separators=(",", ":"), ensure_ascii=False).encode(); js += b" " * (-len(js) % 4)
    open(dst, "wb").write(b"glTF" + struct.pack("<II", 2, 28 + len(js) + len(out)) + struct.pack("<I", len(js)) + b"JSON" + js + struct.pack("<I", len(out)) + b"BIN\0" + out); print("그림", k0 // 1024, "→", k1 // 1024, "KB")


if __name__ == "__main__":
    s, d = sys.argv[1:3]; t = d + ".tmp"; webp(s, t); subprocess.run(["node", os.path.join(HERE, "pack_web.mjs"), t, d], check=True); os.remove(t)
    if d.endswith(".glb.gz"): b = open(d, "rb").read(); open(d, "wb").write(gzip.compress(b, 9, mtime=0)); print("gzip", len(b) // 1024, "→", os.path.getsize(d) // 1024, "KB")      # 나올 이름이 .glb.gz 면 한 번 더 줄인다(화면이 푼다)
