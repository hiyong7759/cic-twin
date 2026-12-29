"""중심탑 안에 서는 홀로그램 인물 NEON-V → assets/holo.json (키 1 로 맞춘 등고선 토막들).

왜: 네온시티의 얼굴. 예전 것은 꽃병처럼 돌려 만든 윤곽이라 사람으로 보이지 않았다. 저장소의 공개(CC0) 몸 preview/runner.glb 를
    한 손을 든 자세로 굳히고 가로로 얇게 썰어, 썬 자리의 선만 남긴다(사용자 규칙: 네온은 면이 아니라 가는 선).
실행: python build_holo.py
"""
import bpy, os, sys, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from mathutils import Matrix, Vector

N = 150
sc = reset_scene(); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, "preview", "runner.glb"))
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE"); skins = [o for o in bpy.data.objects if o.type == "MESH" and (o.vertex_groups or "hair" in o.name)]
a = next(x for x in bpy.data.actions if x.name.lower().startswith("idle")); ad = arm.animation_data_create()
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
ad.action = a; ad.action_slot = a.slots[0]; sc.frame_set(int(a.frame_range[0]) + 4); ad.action = None      # 자세만 남기고 동작은 뗀다


def turn(bone, axis, deg):
    """세계 축으로 뼈를 돌린다(뼈머리 기준)."""
    pb = arm.pose.bones[bone]; bpy.context.view_layer.update(); W = arm.matrix_world; h = W @ pb.head; R = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h); pb.matrix = W.inverted() @ R @ W @ pb.matrix; bpy.context.view_layer.update()


L = lambda b: arm.matrix_world @ arm.pose.bones[b].head
s = 1 if L("hand_l").x > 0 else -1
turn("upperarm_l", "Y", -s * 62); turn("lowerarm_l", "Y", -s * 74); turn("upperarm_r", "Y", -s * 8); turn("thigh_r", "Y", -s * 3); turn("head" if "head" in arm.pose.bones else "Head", "Z", 10)
dg = bpy.context.evaluated_depsgraph_get(); T = []; HT = []
for o in skins:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); me.calc_loop_triangles()
    for t in me.loop_triangles: (HT if "hair" in o.name else T).append([me.vertices[i].co.copy() for i in t.vertices])
zs = [p.z for t in T for p in t]; body_h = max(p.z for p in [arm.matrix_world @ b.tail for b in arm.pose.bones if b.name.lower() == "head"]); z0 = min(zs); K = body_h - z0; cx = L("pelvis").x; cy = L("pelvis").y
out = []; top = max(zs + [p.z for t in HT for p in t])
for k in range(1, int(N * (top - z0) / K)):
    z = z0 + K * k / N; seg = []
    for tris in (T, HT):
        for t in tris:
            p = []
            for i in range(3):
                q, r = t[i], t[(i + 1) % 3]
                if (q.z - z) * (r.z - z) < 0: f = (z - q.z) / (r.z - q.z); p.append(((q.x + (r.x - q.x) * f - cx) / K, (q.y + (r.y - q.y) * f - cy) / K))
            if len(p) == 2 and math.dist(*p) > .0006: seg.append([round(v, 4) for q in p for v in q])
    # 외투: 깃 → 허리 → 바닥까지 넓어지는 자락. 겹주름이 아래로 갈수록 깊다. 외투 안쪽 몸 선은 지운다
    h = k / N
    if .035 < h < .835:
        P = [(.835, .062, .060, 0), (.80, .118, .082, .01), (.74, .140, .098, .015), (.62, .112, .092, .02), (.52, .135, .112, .04), (.36, .172, .150, .07), (.18, .215, .195, .10), (.035, .275, .255, .13)]
        for (h1, a1, b1, w1), (h0, a0, b0, w0) in zip(P[:-1], P[1:]):
            if h0 <= h <= h1: f = (h1 - h) / (h1 - h0); f = f * f * (3 - 2 * f); rx, ry, wv = a1 + (a0 - a1) * f, b1 + (b0 - b1) * f, w1 + (w0 - w1) * f
        seg = [q for q in seg if not all((q[i] / (rx * 1.06)) ** 2 + (q[i + 1] / (ry * 1.06)) ** 2 < 1 for i in (0, 2)) and not (h < .60 and abs(q[0]) < rx * 1.1)]
        M = 64; sway = .05 * (1 - min(1, h / .6)) ** 1.5; ring = []
        for i in range(M):
            t = 2 * math.pi * i / M; r_ = 1 + wv * math.sin(8 * t + h * 5) + wv * .5 * math.sin(3 * t - h * 9); ring.append((rx * r_ * math.cos(t) - sway, ry * r_ * math.sin(t) + sway * .6))
        seg += [[round(v, 4) for v in (*ring[i], *ring[(i + 1) % M])] for i in range(M) if not (h > .50 and ring[i][1] < 0 and abs(ring[i][0]) < .016 + (.80 - h) * .02)]       # 앞섶은 가늘게 벌어진다
    out.append([round(k / N, 4), seg])
dst = os.path.join(HERE, "assets", "holo.json"); json.dump(out, open(dst, "w"), separators=(",", ":")); print("홀로그램 층", len(out), "토막", sum(len(q) for _, q in out), os.path.getsize(dst) // 1024, "KB")
from PIL import Image, ImageDraw
im = Image.new("RGB", (900, 700), (10, 5, 26)); d = ImageDraw.Draw(im)
for z, q in out:
    for x0, y0, x1, y1 in q: d.line([(260 + x0 * 560, 660 - z * 560), (260 + x1 * 560, 660 - z * 560)], fill=(255, 60, 220), width=1); d.line([(660 + y0 * 560, 660 - z * 560), (660 + y1 * 560, 660 - z * 560)], fill=(60, 220, 255), width=1)
im.save(os.path.join(OUT, "holo.png"))
