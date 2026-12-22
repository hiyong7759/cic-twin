"""행인 원형 만들기 → assets/crowd.json (점·면·색 이름). 도시에는 이 원형을 수백 번 복제해 세운다.

왜: 막대 인형 같던 행인을 사람 모양으로 바꾼다(사용자 2026-12-22 "아직도 많이 부족하다"). 몸은 저장소에 이미 있는 공개(CC0) 몸
    preview/runner.glb(Quaternius 'Universal Base Characters')이고, 걷는 자세로 굳힌 뒤 몸 면을 바깥으로 부풀려 겉옷·바지·신발로 만든다.
    얼굴은 만들지 않는다(모자·두건·마스크로 가리고 멀리서만 보인다).
실행: python build_crowd.py [--show]
"""
import bpy, sys, os, json, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from mathutils import Vector, noise

SRC = os.path.join(HERE, "preview", "runner.glb"); DST = os.path.join(HERE, "assets", "crowd.json")
# (이름, 동작, 장면 번호 0~1, 성별 비율, 겉옷, 바지, 머리, 덧붙임)
KINDS = [("a", "walk", .10, "m", "bomber", "pants", "cap", "bag"), ("b", "walk", .60, "f", "crop", "slim", "bob", ""), ("c", "walk", .35, "m", "coat", "pants", "hood", ""),
         ("d", "walk", .85, "f", "coat", "slim", "bob", "bag"), ("e", "idle", .2, "m", "vest", "pants", "hair", ""), ("f", "idle", .6, "f", "bomber", "slim", "cap", ""),
         ("g", "idle", .8, "m", "coat", "pants", "hat", ""), ("h", "walk", .10, "f", "hoodie", "pants", "hood", "bag"), ("i", "walk", .60, "m", "hoodie", "slim", "hair", ""), ("j", "idle", .4, "m", "bomber", "pants", "helmet", "")]
SETS = {"a": ("cl_olive", "cl_black", "cl_red"), "b": ("cl_yellow", "cl_black", "hair_p"), "c": ("cl_black", "cl_grey", "cl_black"), "d": ("cl_red", "cl_black", "hair_b"), "e": ("cl_grey", "cl_olive", "hair_k"),
        "f": ("cl_teal", "cl_black", "cl_black"), "g": ("cl_brown", "cl_black", "cl_brown"), "h": ("cl_white", "cl_grey", "cl_white"), "i": ("cl_teal", "cl_grey", "hair_k"), "j": ("cl_black", "cl_olive", "metal")}
TARGET = 1300


def region(bone):
    b = bone.lower()
    if any(k in b for k in ("foot", "ball", "toe")): return "foot"
    if "calf" in b or "shin" in b: return "calf"
    if "thigh" in b: return "thigh"
    if "pelvis" in b or "hips" in b: return "hip"
    if "spine" in b or "clavicle" in b or "shoulder" in b: return "torso"
    if "upperarm" in b or "upper_arm" in b: return "uarm"
    if "lowerarm" in b or "forearm" in b: return "farm"
    if any(k in b for k in ("hand", "thumb", "index", "middle", "ring", "pinky")): return "hand"
    if "neck" in b: return "neck"
    if "head" in b: return "head"
    return "torso"


def main():
    sc = reset_scene(); bpy.ops.import_scene.gltf(filepath=SRC)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE"); body = max((o for o in bpy.data.objects if o.type == "MESH" and o.vertex_groups), key=lambda o: len(o.data.vertices))
    names = [g.name for g in body.vertex_groups]; reg = []
    for v in body.data.vertices:
        g = max(v.groups, key=lambda g: g.weight, default=None); reg.append(region(names[g.group]) if g else "torso")
    print({r: reg.count(r) for r in set(reg)}, sorted({n for n in names})[:80])
    out = {}
    for (nm, act, ph, sex, top, bot, hd, ext) in KINDS:
        a = next(x for x in bpy.data.actions if x.name.lower().startswith(act)); ad = arm.animation_data_create()
        for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
        ad.action = a
        if a.slots: ad.action_slot = a.slots[0]
        f0, f1 = a.frame_range; sc.frame_set(int(f0 + (f1 - f0) * ph))
        dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev); me.transform(body.matrix_world)
        zs = [v.co.z for v in me.vertices]; z0, H = min(zs), max(zs) - min(zs)
        me.calc_loop_triangles(); nr = [n.vector.copy() for n in me.vertex_normals]
        cx = sum(v.co.x for v in me.vertices) / len(zs); cy = sum(v.co.y for v in me.vertices) / len(zs)
        head = [me.vertices[i].co.copy() for i, r in enumerate(reg) if r == "head"]; hc = sum(head, Vector()) / len(head); htop = max(p.z for p in head)
        cT, cB, cH = SETS[nm]; tone = "skin" + str(ord(nm) % 3)
        sleeve = top != "vest"; long = top in ("coat",)
        col = {"foot": "cl_boot", "calf": cB, "thigh": cB, "hip": cB if top == "crop" else cT, "torso": cT, "uarm": cT if sleeve else tone, "farm": cT if sleeve else tone, "hand": tone if nm not in "cgj" else "cl_black", "neck": cT if hd == "hood" else tone, "head": tone}
        puff = {"foot": .022, "calf": .030 if bot == "pants" else .012, "thigh": .026 if bot == "pants" else .010, "hip": .022, "torso": .034 if top in ("bomber", "hoodie") else .024, "uarm": .036 if sleeve else 0, "farm": .032 if sleeve else 0, "hand": .003, "neck": .03 if hd == "hood" else .0, "head": 0}
        if sex == "m": puff["torso"] += .016; puff["uarm"] += .012; puff["neck"] += .012
        bm = bmesh.new(); vs = []
        for i, v in enumerate(me.vertices):
            r = reg[i]; k = puff[r]; p = v.co + nr[i] * k
            if r in ("torso", "uarm", "farm", "calf", "thigh", "hip") and k > .011:
                p += nr[i] * noise.noise(v.co * 14 + Vector((ord(nm), 0, 0))) * .012       # 옷 주름
            if hd == "helmet" and r == "head": p = v.co + (v.co - hc).normalized() * .045
            if sex == "m":                                                   # 남자 체형: 가슴 앞을 평평하게, 허리는 굵게, 골반은 좁게
                if r == "torso": p.y = max(p.y, cy - .135)
                if r in ("hip", "thigh"): p.x = cx + (p.x - cx) * (.90 if r == "hip" else .95); p.y = cy + (p.y - cy) * .88
            elif r == "torso": p.y = max(p.y, cy - .165)
            vs.append(bm.verts.new(p))
        tags = []; cl = {c: i for i, c in enumerate(sorted(set(col.values()) | {cH, "cl_boot", "cl_black", "visor"}))}; inv = {i: c for c, i in cl.items()}
        for t in me.loop_triangles:
            try: f = bm.faces.new([vs[i] for i in t.vertices])
            except ValueError: continue
            rs = [reg[i] for i in t.vertices]; r = max(set(rs), key=rs.count); c = col[r]
            if r == "head":
                p = sum((me.vertices[i].co for i in t.vertices), Vector()) / 3; back = (p.y - hc.y) > -.01 ; up = p.z > hc.z + .035
                if hd == "helmet": c = "visor" if (not back and abs(p.z - hc.z) < .06) else cH
                elif hd in ("hair", "bob", "cap", "hat") and (up or back): c = cH
                elif hd == "hood" and (up or back): c = cT
                elif nm in "chj" and p.z < hc.z - .02: c = "cl_black"                                        # 마스크
            f.material_index = cl[c]
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0015)
        tmp = bpy.data.meshes.new("t"); bm.to_mesh(tmp); bm.free(); ob = bpy.data.objects.new("t", tmp); sc.collection.objects.link(ob)
        for i in range(len(cl)): tmp.materials.append(bpy.data.materials.new(inv[i]))
        for r, dist in ((None, .6),):
            pass
        m = ob.modifiers.new("d", "DECIMATE"); m.ratio = TARGET / max(1, len(tmp.polygons)); m.use_collapse_triangulate = True
        d2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        V = [(v.co.x - cx, v.co.y - cy, v.co.z - z0) for v in d2.vertices]; F = [(tuple(p.vertices), inv[p.material_index]) for p in d2.polygons]
        def add(pts, faces, c):
            o = len(V); V.extend(pts); F.extend([(tuple(i + o for i in f), c) for f in faces])
        def lathe(rings, c, cap=True, n=12):      # rings: (중심 x, y, z, 반경 x, 반경 y)
            pts = [(x + rx * math.cos(2 * math.pi * k / n), y + ry * math.sin(2 * math.pi * k / n), z) for x, y, z, rx, ry in rings for k in range(n)]
            fs = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(len(rings) - 1) for k in range(n)]
            if cap: fs.append(tuple((len(rings) - 1) * n + k for k in range(n)))
            add(pts, fs, c)
        hx, hy, hz, ht = hc.x - cx, hc.y - cy, hc.z - z0, htop - z0
        def avg(r):
            q = [me.vertices[i].co for i, x in enumerate(reg) if x == r]; s = sum(q, Vector()) / len(q); return (s.x - cx, s.y - cy, s.z - z0)
        px, py, pz = avg("hip")
        if long:           # 긴 외투 자락
            fl = .06 if act == "walk" else .02
            lathe([(px, py, pz + .10, .185, .145), (px, py, pz - .05, .205, .165), (px, py + fl * .5, pz - .28, .235, .20), (px, py + fl, pz - .50, .26, .235)], cT, cap=False)
            lathe([(px, py + fl, pz - .50, .25, .225), (px, py, pz - .05, .195, .155)], "cl_black", cap=False)
        if hd == "cap":
            lathe([(hx, hy + .005, hz + .035, .098, .115), (hx, hy + .005, hz + .085, .096, .112), (hx, hy + .01, ht + .018, .06, .075)], cH)
            add([(hx - .07, hy - .09, hz + .045), (hx + .07, hy - .09, hz + .045), (hx + .055, hy - .19, hz + .03), (hx - .055, hy - .19, hz + .03)], [(0, 1, 2, 3), (3, 2, 1, 0)], cH)
        elif hd == "hat":
            lathe([(hx, hy, hz + .045, .19, .20), (hx, hy, hz + .055, .19, .20), (hx, hy, hz + .06, .10, .115), (hx, hy, ht + .05, .085, .10)], cH)
        elif hd == "hood":
            lathe([(hx, hy + .03, hz - .13, .13, .13), (hx, hy + .035, hz - .02, .125, .125), (hx, hy + .035, hz + .08, .118, .12), (hx, hy + .03, ht + .03, .06, .07)], cT)
        elif hd in ("hair", "bob"):
            lo = hz - (.11 if hd == "bob" else .01)
            lathe([(hx, hy + .035, lo, .092 if hd == "hair" else .115, .085), (hx, hy + .025, hz + .03, .108, .108), (hx, hy + .012, hz + .085, .10, .112), (hx, hy + .012, ht + .022, .05, .06)], cH)
        if ext == "bag":
            tx, ty, tz = avg("torso"); w = .15
            P = [(tx + a * w, ty + .12 + b * .13, tz + c * .2) for a in (-1, 1) for b in (0, 1) for c in (-1, 1)]
            add(P, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)], "cl_black")
        s = 1.78 / ht if sex == "m" else 1.66 / ht
        if sex == "m": V[:] = [(x * 1.07, y * 1.05, z) for x, y, z in V]
        out[nm] = {"v": [[round(c * s, 3) for c in p] for p in V], "f": [[list(f), c] for f, c in F]}
        print(nm, len(V), len(F)); bpy.data.objects.remove(ob)
    os.makedirs(os.path.dirname(DST), exist_ok=True); json.dump(out, open(DST, "w"), separators=(",", ":")); print(os.path.getsize(DST) // 1024, "KB")


if __name__ == "__main__":
    main()
