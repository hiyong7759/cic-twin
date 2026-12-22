"""가까이서 보는 행인을 옷 한 겹씩 입혀 만든다(살 → 속옷 → 바지 → 겉옷 → 신발 → 머리). build_near.py 가 쓴다.

왜: 전에는 몸 한 겹에 옷 색만 나눠 칠해서 옷깃·소매·머리 경계가 톱니처럼 갈라지고 눈이 비어 있었다(코앞에서 보면 드러남).
방법: 굳힌 자세의 공개(CC0) 몸에서 겹마다 몸을 조금씩 부풀리고, 뼈 자리에서 잰 거리값이 0 인 곳을 따라 삼각형을 잘라 옷단을 만든다. 잘린 끝은 안쪽으로 접어 두께를 준다.
색은 도시 색판(nv_props)의 이름만 쓴다. 멀리서 보는 가벼운 원형(assets/crowd.json)과 자세·키·옷 종류가 같다.
"""
import math
import bpy, bmesh
import numpy as np
import scipy.sparse as sp
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree
from build_crowd import SETS, SHIRT

EYE = (.0345, 1.6546)      # 쉬는 자세에서 눈 가운데(x, z). 몸 앞모습을 그려 잰 값
SKINS = ("skin0", "skin1", "skin2")


class Folk:
    def __init__(s, arm, body, me, W, names, org):
        s.P = np.array([v.co for v in me.vertices]) - org; me.calc_loop_triangles(); s.T = np.array([t.vertices for t in me.loop_triangles], np.int64); s.W = W; s.names = names; s.org = org
        ae = arm.evaluated_get(bpy.context.evaluated_depsgraph_get()); s.J = {b.name: np.array(ae.matrix_world @ b.head) - org for b in ae.pose.bones}
        s.JR = {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}; s.M = lambda b: np.array(ae.matrix_world @ ae.pose.bones[b].matrix @ (arm.matrix_world @ arm.data.bones[b].matrix_local).inverted())
        s.head = np.array(ae.matrix_world @ ae.pose.bones["Head"].matrix @ (arm.matrix_world @ arm.data.bones["Head"].matrix_local).inverted()); s.H = s.P[:, 2].max()
        s.rest = body; s.parts = []      # (점, 삼각형, 색, (따라갈 점, 그 점의 뼈 무게))
        # 몸을 한 번 잘게 나눈다(옷 주름과 매끈한 옷단). 무게도 같이 나눈다
        s.P2, s.T2, s.W2 = s.split(s.P, s.T, s.W); e = np.vstack([s.T2[:, [0, 1]], s.T2[:, [1, 2]], s.T2[:, [2, 0]]]); n = len(s.P2)
        # 그림 이음매에서 점이 겹쳐 있어 같은 자리 점을 하나로 본다
        _, s.uni = np.unique(np.round(s.P2, 5), axis=0, return_inverse=True); s.uni = s.uni.ravel(); m = s.uni.max() + 1; e = s.uni[e]; A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (m, m)).tocsr(); A.data[:] = 1; s.A = sp.diags(1 / np.maximum(A.sum(1).A1 if hasattr(A.sum(1), "A1") else np.asarray(A.sum(1)).ravel(), 1)) @ A
        s.first = np.zeros(m, np.int64); s.first[s.uni[::-1]] = np.arange(n)[::-1]
        w = lambda *k: s.W2[:, [i for i, b in enumerate(names) if any(q in b.lower() for q in k)]].sum(1)
        s.arm = {d: s.W2[:, [i for i, b in enumerate(names) if b.lower().endswith("_" + d) and any(q in b.lower() for q in ("lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))]].sum(1) for d in "lr"}
        s.leg = {d: s.W2[:, [i for i, b in enumerate(names) if b.lower().endswith("_" + d) and any(q in b.lower() for q in ("calf", "foot", "ball"))]].sum(1) for d in "lr"}
        s.up = {d: s.W2[:, [i for i, b in enumerate(names) if b.lower().endswith("_" + d) and any(q in b.lower() for q in ("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))]].sum(1) for d in "lr"}
        s.Q = s.P2; s.hd = w("head"); s.hw = w("head", "neck"); s.tor = w("spine", "clavicle", "pelvis")

    @staticmethod
    def split(P, T, W):
        E = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); U, ix = np.unique(E, axis=0, return_inverse=True); ix = ix.ravel(); k = len(T); n = len(P); a, b, c = ix[:k] + n, ix[k:2 * k] + n, ix[2 * k:] + n
        return np.vstack([P, P[U].mean(1)]), np.vstack([np.c_[T[:, 0], a, c], np.c_[a, T[:, 1], b], np.c_[c, b, T[:, 2]], np.c_[a, b, c]]), np.vstack([W, W[U].mean(1)])

    def smooth(s, x, k):
        y = x[s.first].astype(float)
        for _ in range(k): y = y * .4 + (s.A @ y) * .6
        return y[s.uni]

    def normals(s, P):
        q = P[s.first]; T = s.uni[s.T2]; n = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); N = np.zeros_like(q); [np.add.at(N, T[:, k], n) for k in range(3)]; return (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9))[s.uni]

    def bone(s, n): w = np.zeros(len(s.names), np.float32); w[s.names.index(n)] = 1; return w

    def stick(s, V, T, col, w): s.parts.append((V, T, col, (V, np.broadcast_to(w, (len(V), len(s.names))) if np.ndim(w) == 1 else w)))

    # ── 거리값(m). 0 보다 큰 쪽이 남는다 ──
    def along(s, a, b, at=0.0):
        d = s.J[b] - s.J[a]; d = d / np.linalg.norm(d); return (s.Q - s.J[b]) @ d - at

    def wrist(s, at=0.0):      # 양수 = 손 쪽
        return np.max([np.where(s.arm[d] > .5, np.clip(s.along("lowerarm_" + d, "hand_" + d, at), -.3, .3), -.3) for d in "lr"], 0)

    def ankle(s, at=0.0):      # 양수 = 발 쪽
        return np.max([np.where(s.leg[d] > .5, np.clip(s.along("calf_" + d, "foot_" + d, at), -.3, .3), -.3) for d in "lr"], 0)

    def neck(s, at=0.0, r=.105, tilt=.35):      # 양수 = 목·머리 쪽. 앞이 낮은 목둘레
        j = s.J["neck_01"]; q = s.Q - j; h = q[:, 2] - q[:, 1] * tilt - at; ax = np.hypot(q[:, 0], q[:, 1] + .02); return np.where((s.hd > .5) | (s.P2[:, 2] > s.J["Head"][2] + .03), .3, np.minimum(h, r - ax))

    def cut(s, P, f, col, rim=.010, budget=0, only=None, ref=None):
        """f>0 인 쪽만 남기고 0 인 선을 따라 자른다. rim = 잘린 끝을 안으로 접는 깊이."""
        T = s.T2 if only is None else s.T2[only[s.T2].any(1)]; g = f[T]; pos = g > 0; k = pos.sum(1); out = [T[k == 3]]; V = [P]; n = len(P); new = {}; pts = []
        def mid(a, b):
            q = (a, b) if a < b else (b, a)
            if q not in new: t = f[q[0]] / (f[q[0]] - f[q[1]]); new[q] = n + len(pts); pts.append(P[q[0]] + (P[q[1]] - P[q[0]]) * t)
            return new[q]
        tri = []
        for t, p in zip(T[(k == 1) | (k == 2)].tolist(), pos[(k == 1) | (k == 2)].tolist()):
            one = sum(p) == 1; i = p.index(one); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; x, y = mid(a, b), mid(a, c)
            if one: tri.append((a, x, y))
            else: tri += [(x, b, c), (x, c, y)]
        if pts: V.append(np.array(pts)); out.append(np.array(tri, np.int64))
        k = f > -.03; s.add(np.vstack(V), np.vstack(out), col, rim, budget, ref or (P[k], s.W2[k]))

    def add(s, V, T, col, rim, budget, ref):
        me = bpy.data.meshes.new("l"); u = np.unique(T); re = np.full(len(V), -1); re[u] = np.arange(len(u)); me.from_pydata(V[u].tolist(), [], re[T].tolist()); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.0004); bmesh.ops.triangulate(bm, faces=bm.faces)
        # 떨어진 부스러기는 버린다
        seen = set(); drop = []
        for v in bm.verts:
            if v in seen: continue
            st, isl = [v], {v}
            while st:
                for e in st.pop().link_edges:
                    o = e.verts[0] if e.verts[1] in isl else e.verts[1]
                    for o in e.verts:
                        if o not in isl: isl.add(o); st.append(o)
            seen |= isl
            if len(isl) < 24: drop += isl
        bmesh.ops.delete(bm, geom=drop, context="VERTS"); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new("l", me); bpy.context.scene.collection.objects.link(ob)
        if budget and len(me.polygons) > budget: m = ob.modifiers.new("d", "DECIMATE"); m.ratio = budget / len(me.polygons); m.use_collapse_triangulate = True; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        if rim:
            bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); be = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=be)["geom"]; src = {}
            for v in [g for g in r if isinstance(g, bmesh.types.BMVert)]:
                o = next((e.other_vert(v) for e in v.link_edges if e.other_vert(v).co == v.co), None); src[v] = o.normal.copy() if o else v.normal.copy()
            for v, nn in src.items(): v.co -= nn * rim
            bmesh.ops.triangulate(bm, faces=bm.faces); me = bpy.data.meshes.new("r"); bm.to_mesh(me); bm.free()
        me.calc_loop_triangles(); s.parts.append((np.array([v.co for v in me.vertices]), np.array([t.vertices for t in me.loop_triangles], np.int64), col, ref)); bpy.data.objects.remove(ob)

    def tube(s, rings, col, n=24, keep=None, wob=None, rim=.008, cap=False, lin=None, bw=None):
        """고리를 이어 만든 통. rings: (x, y, z, 반지름 x, 반지름 y). keep(각도, 높이 0~1) 가 양수인 곳만 매끈하게 남긴다."""
        R = np.array(rings, float); m = max(2, len(R)); fine = np.linspace(0, len(R) - 1, (len(R) - 1) * 3 + 1); R = np.stack([np.interp(fine, range(m), R[:, k]) for k in range(5)], 1); a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = []; f = []
        for i, (x, y, z, rx, ry) in enumerate(R):
            h = i / (len(R) - 1); w = wob(a, h) if wob else 0 * a; V.append(np.stack([x + (rx + w) * np.cos(a), y + (ry + w) * np.sin(a), np.full(n, z)], 1)); f.append(keep(a, h) if keep else np.ones(n))
        V = np.vstack(V); f = np.concatenate(f); T = np.array([t for i in range(len(R) - 1) for k in range(n) for t in ((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n), (i * n + k, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))]); T = T[:, ::-1] if R[-1][2] < R[0][2] else T
        if cap: V = np.vstack([V, [[R[-1][0], R[-1][1], R[-1][2] + .012]]]); f = np.r_[f, 1.0]; b = (len(R) - 1) * n; T = np.vstack([T, [(b + k, b + (k + 1) % n, len(V) - 1) for k in range(n)]])
        if bw is None: q = (s.hw + s.tor > .7) & (s.P2[:, 2] > V[:, 2].min() - .1) & (s.hd < .5); ref = (s.P2[q], s.W2[q])
        else: ref = (V, bw(V) if callable(bw) else np.broadcast_to(bw, (len(V), len(s.names))))
        keepT, s.T2 = s.T2, T
        try:
            s.cut(V, f, col, rim, ref=ref)
            if lin: s.T2 = T[:, ::-1]; c = V.copy(); ce = np.array([np.interp(V[:, 2], R[::-1 if R[-1][2] < R[0][2] else 1, 2], R[::-1 if R[-1][2] < R[0][2] else 1, k]) for k in (0, 1)]).T; c[:, :2] = ce + (V[:, :2] - ce) * .965; s.cut(c, f, lin, 0, ref=ref)
        finally: s.T2 = keepT

    # ── 얼굴 ──
    def face(s, eye, brow, female):
        hb = s.bone("Head"); M = s.head; rw = np.array([s.rest.matrix_world @ v.co for v in s.rest.data.vertices]); s.rest.data.calc_loop_triangles(); T = [tuple(t.vertices) for t in s.rest.data.loop_triangles]; bvh = BVHTree.FromPolygons([Vector(p) for p in rw], T)
        put = lambda V: (np.c_[V, np.ones(len(V))] @ M.T)[:, :3] - s.org
        def hit(x, z):
            h = bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0))); return h[0].y if h[0] else -.08
        for sx in (-1, 1):
            ex, ez = EYE[0] * sx, EYE[1]; lid = max(hit(ex, ez + .012), hit(ex, ez - .010)); n = 14; yc = lid + .0125
            V, C = [], []
            for i in range(6):      # 앞쪽 반구만
                th = i / 5 * 1.35
                for k in range(n): a = 2 * math.pi * k / n; V.append((ex + .0180 * math.sin(th) * math.cos(a), yc - .0125 * math.cos(th), ez + .0150 * math.sin(th) * math.sin(a)))
            V = np.array(V); T_ = np.array([t for i in range(5) for k in range(n) for t in ((i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n), (i * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n))]); s.stick(put(V), T_, "cl_white", hb)
            for r, col, off in ((.0062, eye, .0006), (.0030, "cl_black", .0010)):
                P = np.array([(ex, yc - .0125 - off, ez)] + [(ex + r * math.cos(2 * math.pi * k / 12), yc - .0125 * math.sqrt(max(0, 1 - (r / .0170) ** 2)) - off, ez + r * math.sin(2 * math.pi * k / 12)) for k in range(12)]); s.stick(put(P), np.array([(0, k + 1, (k + 1) % 12 + 1) for k in range(12)]), col, hb)
            th = .0032 if female else .0046; xs = np.linspace(.013, .054, 9); mid = 1.6735 + .0050 * np.sin((xs - .013) / .041 * 2.3); w = th * np.sin(np.linspace(.35, 2.95, 9)) ** .6
            V = np.array([(sx * x, hit(sx * x, z + d) - .0014, z + d) for x, z, ww in zip(xs, mid, w) for d in (-ww / 2, ww / 2)]); s.stick(put(V), np.array([t for i in range(8) for t in ((2 * i, 2 * i + 2, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 1))])[:, ::sx], brow, hb)
            xs = np.linspace(.0165, .0535, 9); u = np.linspace(-1, 1, 9); z = EYE[1] + .0062 * np.sqrt(np.maximum(0, 1 - u * u * .92)) - .001      # 윗눈꺼풀 선
            V = np.array([(sx * x, min(hit(sx * x, q + .0022), hit(sx * x, q + .004)) - .0012, q + d) for x, q in zip(xs, z) for d in (0, .0022)]); s.stick(put(V), np.array([t for i in range(8) for t in ((2 * i, 2 * i + 2, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 1))])[:, ::sx], "cl_black", hb)

    def dress(s, nm, act, sex, top, bot, hd, ext):
        cT, cB, cH = SETS[nm]; skin = SKINS[ord(nm) % 3]; male = sex == "m"; P0 = s.P2; H = s.H; J = s.J; z = P0[:, 2]; x = P0[:, 0]; seed = ord(nm) * 7.3; long = top == "coat"
        base = np.stack([s.smooth(P0[:, k], 7) for k in range(3)], 1); N = s.normals(base); front = N[:, 1] < 0; ns = np.array([noise.noise(Vector(p * 8) + Vector((seed, 0, 0))) for p in base])
        torso = s.smooth((s.tor > .5).astype(float), 6); armw = s.smooth(np.maximum(s.up["l"], s.up["r"]), 4)
        # 관절에서 접히는 주름
        fold = np.zeros(len(P0))
        for a, b in [(f"upperarm_{d}", f"lowerarm_{d}") for d in "lr"] + [(f"lowerarm_{d}", f"hand_{d}") for d in "lr"] + [(f"thigh_{d}", f"calf_{d}") for d in "lr"] + [(f"calf_{d}", f"foot_{d}") for d in "lr"]:
            d = J[b] - J[a]; d /= np.linalg.norm(d); q = P0 - J[b]; t = q @ d; r = np.linalg.norm(q - np.outer(t, d), axis=1); fold += .0055 * np.exp(-(t / .11) ** 2) * (r < .13) * np.sin(t / .030 * 2 * np.pi * .75 + ns * 5)
        fold += .004 * torso * np.exp(-((z - H * .60) / .08) ** 2) * np.sin(z / .034 * 2 * np.pi * .7 + ns * 6)
        soft = np.stack([s.smooth(base[:, k], 34) for k in range(3)], 1); tw = s.smooth(((torso > .5) & (z > H * .48) & (z < H * .82)).astype(float), 8)[:, None] * (.85 if male else .6); base = base + (soft - base) * tw; N = s.normals(base); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); base = base + N * tw * .010; s.Q = base
        def body(q):      # 남자 체형: 가슴 앞을 평평하게, 골반은 좁게
            if not male: return q
            q = q.copy(); t = torso; lim = -.128; over = np.maximum(lim - q[:, 1], 0); q[:, 1] += over * .85 * t; h = s.smooth(((z < H * .56) & (z > H * .30)).astype(float), 8); q[:, 0] *= 1 - .07 * h + .13 * np.exp(-((z - H * .615) / .085) ** 2) * t; q[:, 1] *= 1 - .10 * h; return q
        bx = body(base); x, z = bx[:, 0], base[:, 2]
        shell = lambda k, f=1.0: body(base + N * (np.asarray(k) + fold * f + ns * .006 * f)[:, None])
        neck, wr, an = s.neck(-.012), s.wrist(-.012), s.ankle(-.03)
        # 살: 머리·목, 손(소매가 없으면 팔까지)
        s.cut(P0, s.neck(-.07, .13), skin, 0, 3600, only=s.hw > .02)
        glove = nm in "cgj"; s.cut(P0 + (s.normals(P0) * .0018 if glove else 0), s.wrist(-.06) if top != "vest" else np.where(armw > .3, .1, -.1), "cl_black" if glove else skin, 0, 1300)
        s.face({"skin0": "cl_teal", "skin1": "cl_brown", "skin2": "cl_brown"}.get(skin, "cl_brown"), cH if cH.startswith("hair") else "hair_k", not male)
        # 바지
        wide = bot == "pants"; k = np.where(wide, .021, .009) + .010 * wide * np.clip(1 - np.abs(z - H * .15) / (H * .15), 0, 1); waist = H * (.585 if top != "crop" else .60)
        pf = np.minimum(np.minimum(waist - z, -s.ankle(-.045 if wide else -.075)), .08 - armw * .3); s.cut(shell(k), pf if not long else np.minimum(pf, H * .33 - z), cB, .008, 1700 if not long else 900, only=(armw < .25))
        if long: s.cut(shell(k), np.minimum(pf, z - H * .32), "cl_black", 0, 800, only=(armw < .25))      # 외투에 가리는 허벅지는 안감과 같은 검정(걸을 때 살짝 비쳐도 티가 나지 않게)
        if nm in "aej":      # 무릎 덧댐
            f = np.max([.075 - np.linalg.norm((P0 - J["calf_" + d]) * [1.1, 1, .8], axis=1) for d in "lr"], 0); s.cut(shell(k + .005), np.where(front, f, -.05), "cl_black", .006, 260)
        # 신발과 밑창
        sm = np.stack([s.smooth(P0[:, q], 14) for q in range(3)], 1); sn = s.normals(sm); shoe = sm + sn * .013; shoe[:, 2] = np.maximum(shoe[:, 2], np.minimum(P0[:, 2], .012)); s.cut(shoe, s.ankle(-.10 if wide else -.13), "cl_boot", .008, 700)
        rw = np.array([s.rest.matrix_world @ v.co for v in s.rest.data.vertices])
        for d in "lr":      # 밑창: 쉬는 자세의 발 둘레를 두께 3 cm 판으로 세우고, 발목·발가락 뼈를 따라 굽힌다
            sx = 1 if s.JR["foot_" + d][0] > 0 else -1; q = rw[(rw[:, 2] < .05) & (rw[:, 0] * sx > .02)]; c = np.r_[(q[:, :2].min(0) + q[:, :2].max(0)) / 2]; h = (q[:, :2].max(0) - q[:, :2].min(0)) / 2; a = np.linspace(0, 2 * np.pi, 28, endpoint=False); se = lambda t, e: np.sign(t) * np.abs(t) ** e
            ox = c[0] + (h[0] + .017) * se(np.cos(a), .75) * (1 - .16 * np.clip(np.sin(a), 0, 1)); oy = c[1] + (h[1] + .021) * se(np.sin(a), .85); V = np.vstack([np.c_[ox, oy, np.full(28, zz)] * [1, 1, 1] for zz in (-.018, .008, .022)]); V[56:, :2] = c + (V[56:, :2] - c) * .97; V = np.vstack([V, [[*c, -.018], [*c, .022]]])
            T = [t for i in (0, 1) for k in range(28) for t in ((i * 28 + k, i * 28 + (k + 1) % 28, i * 28 + 28 + (k + 1) % 28), (i * 28 + k, i * 28 + 28 + (k + 1) % 28, i * 28 + 28 + k))] + [(84, (k + 1) % 28, k) for k in range(28)] + [(85, 56 + k, 56 + (k + 1) % 28) for k in range(28)]
            Vh = np.c_[V, np.ones(len(V))]; w = np.clip((s.JR["ball_" + d][1] - V[:, 1]) / .03 + .5, 0, 1)[:, None]; s.stick((Vh @ s.M("foot_" + d).T * (1 - w) + Vh @ s.M("ball_" + d).T * w)[:, :3] - s.org, np.array(T), "cl_white" if nm in "bei" else "cl_black", (s.bone("foot_" + d) * (1 - w) + s.bone("ball_" + d) * w).astype(np.float32))
        # 속옷
        s.cut(shell(.010, .5), np.minimum.reduce([-s.neck(-.004), z - H * .54, .12 - armw * .3]), SHIRT[nm], .008, 420, only=armw < .4)
        # 겉옷
        puff = {"bomber": .034, "hoodie": .030, "coat": .024, "vest": .026, "crop": .016}[top] + (.008 if male else 0); hem = H * {"bomber": .535, "hoodie": .505, "coat": .50, "vest": .53, "crop": .585}[top]
        kj = s.smooth(np.where(armw > .5, puff * .85, puff), 4) + (.010 * np.exp(-((z - hem - .055) / .04) ** 2) if top in ("bomber", "hoodie") else 0); f = np.minimum(-s.neck(-.006, .112), z - hem)
        f = np.minimum(f, -wr - .002) if top != "vest" else np.minimum(f, np.min([.055 - np.clip((P0 - J["upperarm_" + d]) @ ((J["lowerarm_" + d] - J["upperarm_" + d]) / np.linalg.norm(J["lowerarm_" + d] - J["upperarm_" + d])), -.3, .3) * (s.up[d] > .3) for d in "lr"], 0))
        opened = top in ("bomber", "coat", "vest"); gap = None
        if opened: gap = np.where(front & (armw < .4), np.abs(x) - (.022 + .050 * np.clip((z - H * .60) / (H * .22), 0, 1) + (.02 * np.clip((H * .60 - z) / .1, 0, 1) if long else 0)), .2); f = np.minimum(f, gap)
        jac = shell(kj); s.cut(jac, f, cT, .014, 2000)
        if opened: s.cut(shell(kj + .004), np.minimum(f, .011 - gap), "cl_black", .008, 0)      # 앞섶 단
        if top != "vest": s.cut(shell(kj * .72 + .006, .3), np.minimum(-wr + .012, wr + .042), "cl_black" if top != "coat" else cT, .008, 420)      # 소매 단
        if top in ("bomber", "hoodie", "crop"): s.cut(shell(puff * .8 + .004, .2), np.minimum.reduce([z - hem + .028, hem + .024 - z, .1 - armw * .3] + ([gap] if opened else [])), "cl_black" if top != "crop" else cT, .008, 420, only=armw < .3)      # 허리 단
        if top == "bomber":      # 팔 띠
            t = np.max([np.where(s.up[d] > .5, .022 - np.abs((P0 - J["upperarm_" + d]) @ ((J["lowerarm_" + d] - J["upperarm_" + d]) / np.linalg.norm(J["lowerarm_" + d] - J["upperarm_" + d])) - .13), -.1) for d in "lr"], 0); s.cut(shell(kj + .004), t, "cl_white", .006, 0)
        # 옷깃
        nj = J["neck_01"]; hj = J["Head"]; c = (nj + hj) / 2
        if hd != "hood": s.tube([(nj[0], nj[1] - .018, nj[2] - .035, .100, .098), (c[0], c[1] - .012, nj[2] + .022, .082, .086), (c[0], c[1] - .010, nj[2] + .046, .080, .085)], "cl_black" if top != "coat" else cT, 28, keep=lambda a, h: np.where(np.sin(a) < 0, np.abs(np.cos(a)) - (.30 + .25 * h if opened else -.1), 1.0))
        if long:      # 외투 자락: 앞이 트이고 아래로 갈수록 주름이 깊다
            fl = .06 if act == "walk" else .02; n = 44; an = np.linspace(0, 2 * np.pi, n, endpoint=False); top_z = hem + .045; pant = shell(k); up_ = jac[(np.abs(z - top_z) < .035) & (armw < .2)]; cc = (up_[:, :2].min(0) + up_[:, :2].max(0)) / 2; lg = pant[(armw < .1) & (z < top_z)]
            def rad(pts, wide):      # 각도마다 가장 바깥 점까지의 거리
                d = pts[:, :2] - cc; r_ = np.hypot(*d.T); a_ = np.arctan2(d[:, 1], d[:, 0]); return np.array([max([0.0] + r_[np.abs((a_ - t + np.pi) % (2 * np.pi) - np.pi) < wide].tolist()) for t in an])
            rnd = lambda v, m: v if m == 0 else rnd((np.roll(v, 1) + v * 2 + np.roll(v, -1)) / 4, m - 1); r0 = rnd(rad(up_, .12), 2); rows = []
            for i in range(10):
                h = i / 9; zz = top_z - .56 * h; near_ = lg[np.abs(lg[:, 2] - zz) < .045]; r_ = r0 + .006 + .070 * h ** 1.2 + h * (.014 * np.sin(an * 7 + seed) + .007 * np.sin(an * 12 + seed * 2)); r_ = r_ + np.maximum(0, np.sin(an)) * fl * h
                if len(near_): r_ = np.maximum(r_, rnd(np.maximum(rad(near_, .16) + .014, r_), 2))
                rows.append(r_)
            for i in range(1, 10): rows[i] = np.maximum(rows[i], rows[i - 1] - .012)
            def sway(V):      # 자락은 골반에 매달려 두 허벅지를 절반쯤 따라간다(한쪽 다리에 붙으면 찢어진다)
                t = np.clip((top_z - V[:, 2]) / .56, 0, 1)[:, None] ** .45 * .70; q = np.clip((V[:, 0] - cc[0]) / .24 + .5, 0, 1)[:, None]; q = q * q * (3 - 2 * q); lr = ("l", "r") if J["thigh_l"][0] > J["thigh_r"][0] else ("r", "l"); return (s.bone("pelvis") * (1 - t) + s.bone("thigh_" + lr[0]) * t * q + s.bone("thigh_" + lr[1]) * t * (1 - q)).astype(np.float32)
            rw_ = np.array(rows); s.tube([(cc[0], cc[1], top_z - .56 * i / 9, 0, 0) for i in range(10)], cT, n, keep=lambda a, h: np.where(np.sin(a) < 0, np.abs(np.cos(a)) - (.13 + .22 * h), 1.0), wob=lambda a, h: np.array([np.interp(h * 9, range(10), rw_[:, q]) for q in range(n)]), rim=.010, lin="cl_black", bw=sway)
            s.cut(shell(kj + .011), np.minimum.reduce([.020 - np.abs(z - top_z - .004), .1 - armw * .3, gap]), "cl_black", .010, 0, only=armw < .3)      # 허리끈
        # 머리
        M = s.head; loc = (np.c_[P0 + s.org, np.ones(len(P0))] @ np.linalg.inv(M).T)[:, :3]; lx, ly, lz = loc.T; hn = s.normals(P0); hs = np.stack([s.smooth(P0[:, q], 10) for q in range(3)], 1); Li = np.linalg.inv(M); hl = (np.c_[hs + s.org, np.ones(len(hs))] @ Li.T)[:, :3]; lim_ = np.where((hl[:, 2] > 1.56) & (hl[:, 1] > -.06), .076 * np.sqrt(np.maximum(.15, 1 - np.minimum(1, ((hl[:, 1] - .010) / .118) ** 2))) + .002, 9); hl[:, 0] = np.clip(hl[:, 0], -lim_, lim_); hs = (np.c_[hl, np.ones(len(hl))] @ M.T)[:, :3] - s.org; hs = np.stack([s.smooth(hs[:, q], 5) for q in range(3)], 1); hsn = s.normals(hs); hl = (np.c_[hs + s.org, np.ones(len(hs))] @ Li.T)[:, :3]; lx, ly, lz = hl.T; only = s.hw > .4; top_ = 1.766
        at = lambda q: (np.array([*q, 1.0]) @ M.T)[:3] - s.org
        def ring(zz, y, rx, ry): o = at((0, y, zz)); return (o[0], o[1], o[2], rx, ry)
        strand = .0035 * np.sin(np.arctan2(lx, ly + .02) * 46 + np.array([noise.noise(Vector((a * 30, b * 30, seed))) for a, b in zip(lx, ly)]) * 5)
        if hd in ("hair", "bob", "cap"):      # 머리칼: 이마 선과 귀 앞을 따라 자른 껍질
            line = np.maximum(lz - (1.706 - .006 * np.cos(lx * 90)), np.minimum(ly - (-.012 if hd != "hair" else .004) - .10 * np.maximum(0, 1.66 - lz), lz - (1.585 if hd != "hair" else 1.60)))
            s.cut(hs + hsn * (.0125 + strand + (.010 * np.clip((lz - 1.68) / .06, 0, 1) if hd != "cap" else 0))[:, None], line, cH if hd != "cap" else "hair_k", .012, 1500, only=only)
        if hd == "bob":
            s.tube([ring(1.700, .012, .098, .112), ring(1.650, .016, .106, .112), ring(1.590, .020, .112, .108), ring(1.545, .022, .106, .100)], cH, 56, lin="cl_black", keep=lambda a, h: np.where(np.sin(a) < 0, np.abs(np.cos(a)) - (.80 - .10 * h), 1.0), wob=lambda a, h: .0035 * np.sin(a * 23 + seed) + .002 * np.sin(a * 41), rim=.012, bw=s.bone("Head"))
            s.tube([ring(1.708, -.002, .090, .114), ring(1.690, -.002, .092, .118), ring(1.676, -.002, .092, .119)], cH, 72, keep=lambda a, h: -np.sin(a) - .28 + (-.5 * max(0, h - .7) * (np.sin(a * 31) > .2)), wob=lambda a, h: .002 * np.sin(a * 37), rim=.008, bw=s.bone("Head"))      # 앞머리
        if hd == "cap":
            s.cut(hs + hsn * .021, lz - 1.692, cH, .010, 700, only=only); s.tube([ring(1.700, .010, .101, .122), ring(1.688, .010, .102, .123)], "cl_black", 32, rim=.006, bw=s.bone("Head"))
            a = np.linspace(-1.15, 1.15, 13); V = np.array([(np.sin(t) * r * (.088 if q == 0 else .080), -.098 * np.cos(t) - (.070 * np.cos(t) if q else 0) + .012, 1.697 - (.014 * np.cos(t) if q else 0) - .012 * np.sin(t) ** 2 * q) for q, r in ((0, 1.0), (1, 1.08)) for t in a]); V = np.vstack([V, V - [0, 0, .005]]); n = 13
            f = [t for i in range(n - 1) for t in ((i, i + 1, n + i + 1), (i, n + i + 1, n + i), (2 * n + i, 3 * n + i + 1, 2 * n + i + 1), (2 * n + i, 3 * n + i, 3 * n + i + 1), (n + i, n + i + 1, 3 * n + i + 1), (n + i, 3 * n + i + 1, 3 * n + i))]; s.stick((np.c_[V, np.ones(len(V))] @ M.T)[:, :3] - s.org, np.array(f), cH, s.bone("Head"))
        elif hd == "hat":
            s.cut(hs + hsn * .010, np.maximum(lz - 1.70, np.minimum(ly - .004, lz - 1.60)), "hair_k", .010, 600, only=only)
            s.tube([ring(1.700, .008, .098, .118), ring(1.694, .008, .150, .170), ring(1.700, .008, .186, .206), ring(1.704, .008, .186, .206), ring(1.704, .008, .100, .120)], cH, 36, rim=0, bw=s.bone("Head")); s.tube([ring(1.700, .008, .100, .121), ring(1.728, .008, .100, .121)], "cl_black", 36, rim=0, bw=s.bone("Head")); s.tube([ring(1.700, .008, .098, .119), ring(1.760, .008, .092, .112), ring(1.800, .008, .086, .106)], cH, 36, rim=0, cap=True, bw=s.bone("Head"))
        elif hd == "helmet":
            c_ = np.array([0, .008, 1.652]); d_ = np.c_[lx, ly, lz] - c_; e_ = c_ + d_ / np.linalg.norm(d_ / [.080, .104, .112], axis=1, keepdims=True); hv = np.where((s.hw > .4)[:, None], (np.c_[e_, np.ones(len(e_))] @ M.T)[:, :3] - s.org, P0); vn = s.normals(hv)      # 헬멧은 얼굴 굴곡 없는 달걀꼴
            lx, ly, lz = (np.c_[hv + s.org, np.ones(len(hv))] @ Li.T)[:, :3].T; s.cut(hv + vn * .036, np.minimum(lz - 1.555, s.hd - .3), cH, .016, 1300, only=only); s.cut(hv + vn * .0385, np.minimum.reduce([lz - 1.618, 1.688 - lz, -ly - .020]), "visor", .005, 0, only=only); s.cut(hv + vn * .040, np.minimum.reduce([lz - 1.575, 1.592 - lz, -ly - .045]), "cl_black", .005, 0, only=only)
        if nm in "ch": s.cut(hs + hsn * .0075, np.minimum(np.minimum(1.633 - lz - .10 * np.maximum(0, ly + .05), lz - 1.50), .055 - ly), "cl_black", .006, 700, only=only)      # 마스크
        if hd == "hood":
            open_ = np.where(ly < .02, np.hypot(lx / .070, (lz - 1.640) / .092) - 1, .5) * .07; s.cut(hs + hsn * (.026 + .012 * np.clip((ly) / .08, 0, 1))[:, None], np.minimum(open_, lz - 1.515), cT, .016, 1700, only=s.hw > .15)
            s.tube([(nj[0], nj[1] - .012, nj[2] - .040, .128, .118), (c[0], c[1] - .006, nj[2] + .015, .112, .112), (c[0], c[1] - .004, nj[2] + .055, .100, .104)], cT, 32, wob=lambda a, h: .006 * np.sin(a * 5 + seed) * (1 - h), rim=.012)
        if ext == "bag":      # 등가방: 모서리를 접은 상자와 어깨끈
            t = (J["spine_03"] + J["spine_02"]) / 2; yb = np.max(jac[(np.abs(x) < .08) & (np.abs(z - t[2]) < .1), 1]); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); [setattr(v, "co", Vector((v.co.x * .27, v.co.y * .13, v.co.z * .38))) for v in bm.verts]; bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.03, segments=2, affect="EDGES"); bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update()
            s.stick(np.array([v.co for v in bm.verts]) + [0, yb + .055, t[2]], np.array([[v.index for v in f.verts] for f in bm.faces]), "cl_black", s.bone("spine_03")); bm.free()
            s.cut(shell(kj + .009), np.minimum.reduce([.016 - np.abs(np.abs(x) - .095), z - t[2] + .12, np.where(armw < .5, .1, -.1), -s.neck(-.006, .112)]), "cl_black", .006, 0)
        sc = (1.78 if male else 1.66) / H; k = np.array([1.07, 1.05, 1.0] if male else [1.0, 1.0, 1.0]) * sc
        s.k = k; return [(V * k, T, c) for V, T, c, _ in s.parts]
