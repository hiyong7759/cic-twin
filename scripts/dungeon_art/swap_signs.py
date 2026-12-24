"""완성된 도시 모델(glb) 안의 간판 그림만 nv_textures.py 의 새 글자로 바꿔 넣는다.

왜: 간판 글자(SIGN_WORDS)만 바꿨는데 도시 전체를 Blender 로 다시 만들면(수 분·bpy 필요) 낭비다.
    간판 칸 배치(sign_uv)는 그대로이므로 그림 한 장만 갈아 끼우면 된다(사용자 2026-12-19 "일본어 간판 전부 한국어로").
쓰기: python3 swap_signs.py ../../web/dungeon/assets/city_zone.glb   (glb 가 심볼릭 링크면 가리키는 원본을 고친다)
"""
import io, json, os, struct, sys
import nv_textures as T

path = os.path.realpath(sys.argv[1])
raw = open(path, "rb").read()
jl = struct.unpack("<I", raw[12:16])[0]
j = json.loads(raw[20:20 + jl])
bl = struct.unpack("<I", raw[20 + jl:24 + jl])[0]
binc = bytearray(raw[28 + jl:28 + jl + bl])
idx = next(i for i, im in enumerate(j["images"]) if im["name"] == "signs")
bv = j["images"][idx]["bufferView"]
buf = io.BytesIO(); T.sign_atlas().save(buf, "JPEG", quality=90)
new = buf.getvalue()
v = j["bufferViews"][bv]
old_off, old_len = v["byteOffset"], v["byteLength"]
pad = (-len(new)) % 4
chunk = new + b"\0" * pad
delta = len(chunk) - (old_len + (-old_len) % 4)
binc[old_off:old_off + old_len + (-old_len) % 4] = chunk
for w in j["bufferViews"]:
    if w["byteOffset"] > old_off: w["byteOffset"] += delta
v["byteLength"] = len(new)
j["buffers"][0]["byteLength"] = len(binc)
js = json.dumps(j, separators=(",", ":")).encode(); js += b" " * ((-len(js)) % 4)
out = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(js) + 8 + len(binc)) + struct.pack("<I", len(js)) + b"JSON" + js + struct.pack("<I", len(binc)) + b"BIN\0" + bytes(binc)
open(path, "wb").write(out)
print("간판 그림을 바꿔 넣음:", path, len(raw), "→", len(out))
