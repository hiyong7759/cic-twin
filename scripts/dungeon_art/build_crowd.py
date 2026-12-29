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
HI = "--hi" in sys.argv                  # 렌더용 고해상도(out/crowd_hi.json, 저장소에 안 올림)
if HI: DST = os.path.join(OUT, "crowd_hi.npz")
TARGET = 1300


SHIRT = dict(zip("abcdefghij", ("cl_white", "cl_black", "cl_grey", "cl_white", "cl_white", "cl_yellow", "cl_white", "cl_teal", "cl_red", "cl_red")))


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
    REG0 = reg
    print({r: reg.count(r) for r in set(reg)}, sorted({n for n in names})[:80])
    out = {}
    for (nm, act, ph, sex, top, bot, hd, ext) in KINDS:
        a = next(x for x in bpy.data.actions if x.name.lower().startswith(act)); ad = arm.animation_data_create()
        for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
        ad.action = a
        if a.slots: ad.action_slot = a.slots[0]
        f0, f1 = a.frame_range; sc.frame_set(int(f0 + (f1 - f0) * ph))
        dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev); me.transform(body.matrix_world)
        if HI:           # 잘게 나누고, 옷 경계가 될 자리를 평면으로 곧게 자른다. 새 점의 부위는 가장 가까운 원래 점을 따른다
            from mathutils.kdtree import KDTree
            kd = KDTree(len(me.vertices)); [kd.insert(v.co, i) for i, v in enumerate(me.vertices)]; kd.balance(); zz = [v.co.z for v in me.vertices]; a0, hh_ = min(zz), max(zz) - min(zz); xc = sum(v.co.x for v in me.vertices) / len(zz)
            b_ = bmesh.new(); b_.from_mesh(me); bmesh.ops.triangulate(b_, faces=b_.faces); fb = [e for e in b_.edges if e.calc_length() > .012]; bmesh.ops.subdivide_edges(b_, edges=fb, cuts=1, use_grid_fill=True, smooth=.0); bmesh.ops.triangulate(b_, faces=b_.faces)
            for q in (.018, .27, .32, .40, .47, .555, .582, .60, .74, .765): bmesh.ops.bisect_plane(b_, geom=b_.verts[:] + b_.edges[:] + b_.faces[:], plane_co=(0, 0, a0 + hh_ * q), plane_no=(0, 0, 1), dist=.0004)
            for q in (-.048, -.034, .034, .048): bmesh.ops.bisect_plane(b_, geom=b_.verts[:] + b_.edges[:] + b_.faces[:], plane_co=(xc + q, 0, 0), plane_no=(1, 0, 0), dist=.0004)
            bmesh.ops.triangulate(b_, faces=b_.faces); me = bpy.data.meshes.new("hi"); b_.to_mesh(me); b_.free(); reg = [REG0[kd.find(v.co)[1]] for v in me.vertices]
        else: reg = REG0
        zs = [v.co.z for v in me.vertices]; z0, H = min(zs), max(zs) - min(zs)
        me.calc_loop_triangles(); nr = [n.vector.copy() for n in me.vertex_normals]
        cx = sum(v.co.x for v in me.vertices) / len(zs); cy = sum(v.co.y for v in me.vertices) / len(zs)
        head = [me.vertices[i].co.copy() for i, r in enumerate(reg) if r == "head"]; hc = sum(head, Vector()) / len(head); htop = max(p.z for p in head)
        cT, cB, cH = SETS[nm]; tone = "skin" + str(ord(nm) % 3)
        sleeve = top != "vest"; long = top in ("coat",)
        col = {"foot": "cl_boot", "calf": cB, "thigh": cB, "hip": cB if top == "crop" else cT, "torso": cT, "uarm": cT if sleeve else tone, "farm": cT if sleeve else tone, "hand": tone if nm not in "cgj" else "cl_black", "neck": cT if hd == "hood" else tone, "head": tone}
        puff = {"foot": .022, "calf": .030 if bot == "pants" else .012, "thigh": .026 if bot == "pants" else .010, "hip": .022, "torso": .034 if top in ("bomber", "hoodie") else .024, "uarm": .036 if sleeve else 0, "farm": .032 if sleeve else 0, "hand": .003, "neck": .03 if hd == "hood" else .0, "head": 0}
        if sex == "m": puff["torso"] += .016; puff["uarm"] += .012; puff["neck"] += .012
        hands = [i for i, r in enumerate(reg) if r == "hand"]
        bm = bmesh.new(); vs = []
        for i, v in enumerate(me.vertices):
            r = reg[i]; k = puff[r]; p = v.co + nr[i] * k
            if r in ("torso", "uarm", "farm", "calf", "thigh", "hip") and k > .011:
                q3 = v.co + Vector((ord(nm), 0, 0)); p += nr[i] * (noise.noise(q3 * 9) * .016 + noise.noise(Vector((q3.x * 16, q3.y * 16, q3.z * 34))) * .009)       # 옷 주름
            if hd == "helmet" and r == "head": p = v.co + (v.co - hc).normalized() * .045
            if sex == "m":                                                   # 남자 체형: 가슴 앞을 평평하게, 허리는 굵게, 골반은 좁게
                if r == "torso": p.y = max(p.y, cy - .135)
                if r in ("hip", "thigh"): p.x = cx + (p.x - cx) * (.90 if r == "hip" else .95); p.y = cy + (p.y - cy) * .88
            elif r == "torso": p.y = max(p.y, cy - .165)
            vs.append(bm.verts.new(p))
        tags = []; cl = {c: i for i, c in enumerate(sorted(set(col.values()) | {cH, "cl_boot", "cl_black", "cl_white", SHIRT[nm], "visor"}))}; inv = {i: c for c, i in cl.items()}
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
            if not HI: f.material_index = cl[c]; continue                      # 저해상도(실시간 화면)는 옷 경계를 잘게 나누지 않는다
            m3 = sum((me.vertices[i].co for i in t.vertices), Vector()) / 3; hh = (m3.z - z0) / H; dx = abs(m3.x - cx); front = m3.y < cy - .02
            if r in ("torso", "hip") and top in ("bomber", "hoodie", "coat", "vest"):                       # 열린 앞섶으로 속옷이 보이고 지퍼 줄이 선다
                if front and dx < .034 and hh > .60 and top != "hoodie": c = SHIRT[nm]
                elif front and dx < .048 and hh > .60: c = "cl_black"
            if r in ("torso", "hip") and top != "coat" and .555 < hh < .582: c = "cl_black"                    # 허리띠
            if r == "farm" and sleeve:                                                                          # 소매 끝 단
                q = sum((nr[i].length for i in t.vertices)); w = min((m3 - me.vertices[i].co).length for i in hands[::37])
                if w < .05: c = "cl_black"
            if r == "uarm" and top == "bomber" and .74 < hh < .765: c = "cl_white"                             # 팔 띠
            if r in ("thigh", "calf") and bot == "pants" and nm in "aej":                                       # 옆 주머니·무릎 덧댐
                if .40 < hh < .47 and dx > .13: c = "cl_black"
                if front and .27 < hh < .32: c = "cl_black"
            if r == "foot" and hh < .018: c = "cl_white"                                                         # 밑창
            f.material_index = cl[c]
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0015)
        tmp = bpy.data.meshes.new("t"); bm.to_mesh(tmp); bm.free(); ob = bpy.data.objects.new("t", tmp); sc.collection.objects.link(ob)
        for i in range(len(cl)): tmp.materials.append(bpy.data.materials.new(inv[i]))
        for r, dist in ((None, .6),):
            pass
        if not HI: m = ob.modifiers.new("d", "DECIMATE"); m.ratio = TARGET / max(1, len(tmp.polygons)); m.use_collapse_triangulate = True
        d2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        V = [(v.co.x - cx, v.co.y - cy, v.co.z - z0) for v in d2.vertices]; F = [(tuple(p.vertices), inv[p.material_index]) for p in d2.polygons]
        def add(pts, faces, c):
            o = len(V); V.extend(pts); F.extend([(tuple(i + o for i in f), c) for f in faces])
        def lathe(rings, c, cap=True, n=12, face=None):      # face = 이 높이 아래에서는 얼굴 쪽(-y)을 비운다. rings: (중심 x, y, z, 반경 x, 반경 y)
            pts = [(x + rx * math.cos(2 * math.pi * k / n), y + ry * math.sin(2 * math.pi * k / n), z) for x, y, z, rx, ry in rings for k in range(n)]
            fs = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(len(rings) - 1) for k in range(n)]
            if face is not None: fs = [f_ for f_ in fs if not (min(pts[q][2] for q in f_) < face and sum(math.sin(2 * math.pi * (q % n) / n) for q in f_) / 4 < -.42)]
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
            lathe([(hx, hy + .005, hz + .035, .098, .115), (hx, hy + .005, hz + .085, .096, .112), (hx, hy + .01, ht + .018, .06, .075)], cH, n=20)
            add([(hx - .07, hy - .09, hz + .045), (hx + .07, hy - .09, hz + .045), (hx + .055, hy - .19, hz + .03), (hx - .055, hy - .19, hz + .03)], [(0, 1, 2, 3), (3, 2, 1, 0)], cH)
        elif hd == "hat":
            lathe([(hx, hy, hz + .045, .19, .20), (hx, hy, hz + .055, .19, .20), (hx, hy, hz + .06, .10, .115), (hx, hy, ht + .05, .085, .10)], cH)
        elif hd == "hood":
            lathe([(hx, hy + .03, hz - .13, .13, .13), (hx, hy + .035, hz - .02, .125, .125), (hx, hy + .035, hz + .08, .118, .12), (hx, hy + .03, ht + .03, .06, .07)], cT, n=24, face=hz + .04)
        elif hd in ("hair", "bob"):
            lo = hz - (.11 if hd == "bob" else .01)
            lathe([(hx, hy + .035, lo, .092 if hd == "hair" else .115, .085), (hx, hy + .025, hz + .03, .108, .108), (hx, hy + .012, hz + .085, .10, .112), (hx, hy + .012, ht + .022, .05, .06)], cH, n=24, face=hz + .045)
        if ext == "bag":
            tx, ty, tz = avg("torso"); w = .15
            P = [(tx + a * w, ty + .12 + b * .13, tz + c * .2) for a in (-1, 1) for b in (0, 1) for c in (-1, 1)]
            add(P, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)], "cl_black")
        s = 1.78 / ht if sex == "m" else 1.66 / ht
        if sex == "m": V[:] = [(x * 1.07, y * 1.05, z) for x, y, z in V]
        out[nm] = {"v": [[round(c * s, 3) for c in p] for p in V], "f": [[list(f), c] for f, c in F]}
        print(nm, len(V), len(F)); bpy.data.objects.remove(ob)
    if HI:
        import numpy as np
        D = {}
        for k, m in out.items():
            nm_ = sorted({c for _, c in m["f"]}); F3 = [(t, nm_.index(c)) for f, c in m["f"] for t in ([f] if len(f) == 3 else [[f[0], f[i], f[i + 1]] for i in range(1, len(f) - 1)])]
            D[k + "_v"] = np.array(m["v"], np.float32); D[k + "_f"] = np.array([t for t, _ in F3], np.int32); D[k + "_c"] = np.array([c for _, c in F3], np.int16); D[k + "_n"] = np.array(nm_)
        np.savez_compressed(DST, **D); print(os.path.getsize(DST) // 1024, "KB"); return
    os.makedirs(os.path.dirname(DST), exist_ok=True); json.dump(out, open(DST, "w"), separators=(",", ":")); print(os.path.getsize(DST) // 1024, "KB")


if __name__ == "__main__":
    main()
