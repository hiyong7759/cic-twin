"""되풀이해 놓는 물건의 원형 — 자동차 · 행인 · 거리 잡동사니. 색은 모두 작은 색판 그림(kit) 한 장에서 뽑는다.

왜: 상자 자동차와 막대 사람이 2077 거리와 가장 다르게 보인 부분이었다. 원형 하나를 공들여 만들고 여러 곳에 복제하면(glb 는 EXT_mesh_gpu_instancing)
    모양은 좋아지고 파일은 작아진다. 재질이 하나라 그리는 횟수도 적다.
자동차는 지어낸 모양이다(실제·게임 차종을 베끼지 않음). 실내는 비워 밖 빛이 지나가고, 유리는 거의 투명하다.
"""
import json, math, os
import bpy, bmesh
import numpy as np
from PIL import Image
from mathutils import Vector
from city_theme import NEON

HERE = os.path.dirname(os.path.abspath(__file__))
# 이름: (색 sRGB 0~255, 거칠기, 금속, 빛 sRGB)
P = {}
def _p(n, c, r=.8, m=0., e=None): P[n] = (c, r, m, e or (0, 0, 0))
for n, c in dict(paint_blk=(14, 15, 18), paint_gold=(150, 98, 28), paint_red=(112, 16, 16), paint_grey=(70, 74, 78), paint_wht=(168, 166, 158), paint_teal=(20, 74, 78), paint_yel=(176, 122, 18), paint_olive=(62, 66, 44)).items(): _p(n, c, .22, .45)
_p("black", (10, 10, 11), .6); _p("rubber", (18, 18, 19), .85); _p("chrome", (150, 152, 158), .18, 1); _p("rim", (92, 94, 100), .3, .9); _p("dkmetal", (38, 40, 44), .45, .7); _p("steel", (108, 110, 112), .5, .7)
_p("seat", (52, 34, 24), .7); _p("plastic", (30, 31, 34), .55); _p("plate", (180, 176, 150), .5)
_p("head", (240, 240, 235), .3, 0, (255, 244, 222)); _p("tail", (120, 8, 8), .3, 0, (255, 28, 14)); _p("tail_off", (70, 8, 8), .25); _p("head_off", (150, 154, 158), .12, .3); _p("amber", (160, 90, 10), .3, 0, (255, 150, 30)); _p("dash", (12, 40, 44), .4, 0, (12, 60, 66))
for n, c in dict(cl_black=(20, 20, 23), cl_grey=(74, 74, 78), cl_olive=(68, 70, 46), cl_red=(108, 26, 24), cl_yellow=(168, 122, 28), cl_teal=(22, 82, 86), cl_brown=(80, 56, 36), cl_white=(158, 154, 146), cl_boot=(26, 23, 21), hair_k=(18, 15, 14), hair_p=(150, 40, 96), hair_b=(66, 120, 150)).items(): _p(n, c, .85)
_p("skin0", (176, 126, 98), .6); _p("skin1", (122, 80, 56), .6); _p("skin2", (206, 160, 132), .6); _p("metal", (120, 122, 128), .35, .8); _p("visor", (8, 10, 14), .1, .2)
_p("card", (138, 104, 66), .9); _p("trash", (22, 22, 25), .35); _p("bin_g", (34, 70, 56), .6); _p("bin_b", (30, 54, 88), .6); _p("rust", (112, 62, 34), .85, .2); _p("cream", (170, 158, 130), .8); _p("orange", (186, 76, 18), .7); _p("white", (190, 190, 186), .7); _p("conc", (104, 102, 98), .9); _p("wood", (92, 66, 42), .85)
_p("glow_w", (240, 220, 190), .5, 0, (255, 196, 120)); _p("glow_c", (190, 230, 235), .5, 0, (150, 236, 255)); _p("glow_r", (160, 20, 20), .5, 0, (255, 40, 30)); _p("glow_g", (30, 150, 90), .5, 0, (60, 255, 160))
if NEON:      # 차는 어두운 남보라 계열, 행인 옷은 무채색으로 어둡게(러너·동네 사람이 도드라지게). 빨강·노랑·주황은 비운다(city_theme.py)
    for n, c in dict(paint_blk=(14, 13, 22), paint_gold=(66, 40, 92), paint_red=(96, 22, 66), paint_grey=(58, 60, 78), paint_wht=(134, 132, 150), paint_teal=(22, 48, 104), paint_yel=(104, 62, 104), paint_olive=(42, 40, 70),
                     cl_black=(17, 17, 21), cl_grey=(52, 52, 60), cl_olive=(42, 41, 50), cl_red=(56, 38, 52), cl_yellow=(74, 70, 82), cl_teal=(36, 42, 58), cl_brown=(46, 41, 46), cl_white=(98, 96, 106), hair_p=(74, 44, 72), hair_b=(48, 58, 84),
                     card=(92, 78, 82), bin_g=(38, 42, 74), rust=(74, 52, 66), cream=(136, 128, 146), orange=(110, 52, 88), dash=(20, 16, 60), wood=(56, 50, 62), seat=(38, 34, 44), skin0=(138, 112, 108), skin1=(92, 72, 68), skin2=(164, 138, 134)).items(): P[n] = (c, *P[n][1:])
    for n, e in dict(head=(226, 232, 255), tail=(255, 40, 120), amber=(190, 110, 255), dash=(60, 40, 150), glow_w=(255, 176, 226), glow_c=(120, 190, 255), glow_r=(255, 44, 150), glow_g=(150, 110, 255)).items(): P[n] = (*P[n][:3], e)
NAMES = list(P); COLS = 16; SW = 16


def uv(n):
    i = NAMES.index(n); return ((i % COLS + .5) / COLS, 1 - (i // COLS + .5) / 8)


def palette(tex_dir):
    """색판 세 장(바탕·금속거칠기·빛)."""
    b, m, e = (np.zeros((8 * SW, COLS * SW, 3), np.uint8) for _ in range(3))
    for i, n in enumerate(NAMES):
        c, r, mt, em = P[n]; y, x = i // COLS * SW, i % COLS * SW; b[y:y + SW, x:x + SW] = c; m[y:y + SW, x:x + SW] = (255, int(r * 255), int(mt * 255)); e[y:y + SW, x:x + SW] = em
    out = [f"{tex_dir}/kit_{k}.png" for k in "bme"]
    for a, f in zip((b, m, e), out): Image.fromarray(a).save(f)
    return out


class Shape:
    """점·면을 모으는 그릇. 면마다 색 이름을 적는다."""
    def __init__(s): s.v, s.f = [], []

    def add(s, pts, faces, c):
        o = len(s.v); s.v += [tuple(p) for p in pts]; s.f += [([i + o for i in f], c) for f in faces]

    def box(s, c, ctr, size, col=None, taper=1.0, rot=0.0, bottom=True):
        x, y, z = ctr; a, b, h = (q / 2 for q in size); cs, sn = math.cos(rot), math.sin(rot); P_ = []
        for k, t in ((-h, 1), (h, taper)):
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): u, w = i * a * t, j * b * t; P_.append((x + u * cs - w * sn, y + u * sn + w * cs, z + k))
        s.add(P_, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)] + ([(3, 2, 1, 0)] if bottom else []), c)

    def tube(s, c, a, b, r, n=6, r2=None):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); r2 = r if r2 is None else r2
        q = [p + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * rr for p, rr in ((a, r), (b, r2)) for k in range(n)]
        s.add(q, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [tuple(reversed(range(n))), tuple(range(n, 2 * n))], c)

    def grid(s, rows, c, closed=False, flip=False):
        n = len(rows[0]); fs = []
        for i in range(len(rows) - 1):
            for k in range(n if closed else n - 1):
                q = (i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k); fs.append(q[::-1] if flip else q)
        if callable(c):
            o = len(s.v); s.v += [tuple(p) for r in rows for p in r]
            for q in fs: s.f.append(([i + o for i in q], c(q[0] // n if not flip else q[3] // n, min(j % n for j in q))))
        else: s.add([p for r in rows for p in r], fs, c)

    def mesh(s, name, mats, smooth=32):
        """재질: 유리('glass')만 따로, 나머지는 kit."""
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], [f for f, _ in s.f]); me.materials.append(mats["kit"]); g = any(c == "glass" for _, c in s.f)
        if g: me.materials.append(mats["glass"])
        l = me.uv_layers.new(name="UVMap")
        for p, (_, c) in zip(me.polygons, s.f):
            p.material_index = 1 if c == "glass" else 0; u = (0, 0) if c == "glass" else uv(c)
            for i in p.loop_indices: l.data[i].uv = u
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth)); return me


# ───────── 자동차 ─────────
# L 길이, W 반폭, belt 창 아래 높이, hood/deck 앞뒤 덮개 높이, cowl/tail 앞유리·뒷유리 밑 위치, rf/rr 지붕 앞뒤 끝, roof 지붕 높이, wb 앞뒤 바퀴 위치, R 바퀴 반경
CARS = {
    "sedan": dict(L=5.3, W=.99, belt=.94, hood=.93, deck=.93, nose=.80, cowl=.95, tail=-1.75, rf=.35, rr=-1.05, roof=1.45, wb=(1.62, -1.62), R=.36, lamp="twin", grille=1),
    "coupe": dict(L=4.9, W=.98, belt=.88, hood=.86, deck=.90, nose=.64, cowl=.75, tail=-1.85, rf=.02, rr=-.80, roof=1.26, wb=(1.48, -1.42), R=.37, lamp="bar", grille=0, spoiler=1),
    "hatch": dict(L=3.9, W=.88, belt=.98, hood=.96, deck=1.0, nose=.84, cowl=.98, tail=-1.72, rf=.52, rr=-1.45, roof=1.58, wb=(1.28, -1.25), R=.32, lamp="twin", grille=0),
    "van": dict(L=5.2, W=1.0, belt=1.16, hood=1.12, deck=1.16, nose=.98, cowl=1.70, tail=-2.50, rf=1.05, rr=-2.42, roof=2.12, wb=(1.68, -1.62), R=.36, lamp="twin", grille=1, van=1),
    "pickup": dict(L=5.6, W=1.04, belt=1.10, hood=1.09, deck=1.02, nose=1.0, cowl=.98, tail=-.72, rf=.50, rr=-.55, roof=1.80, wb=(1.78, -1.78), R=.43, lamp="bar", grille=1, bed=1, lift=.10),
}


def car(kind, paint, lit=True):
    """차 한 대. 앞 = +x, 바닥 z = 0. 차체 단면을 앞뒤로 이어 바퀴집을 파고, 유리방(지붕·기둥·투명 유리)·좌석·등·범퍼·그릴·거울·바퀴살을 붙인다."""
    q = CARS[kind]; s = Shape(); L, W, R = q["L"] / 2, q["W"], q["R"]; zb = .24 + q.get("lift", 0); wb = q["wb"]; RA = R + .07; van = q.get("van")
    xs = {-L, -L + .05, -L + .16, -L + .4, L - .4, L - .16, L - .05, L, q["cowl"], q["cowl"] + .02, q["tail"], q["tail"] - .02, (q["cowl"] + q["tail"]) / 2}
    for w in wb:
        for k in range(11): xs.add(round(w + RA * math.cos(math.pi * k / 10), 4))
    xs = sorted(xs); xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > .012]
    lerp = lambda a, b, t: a + (b - a) * max(0, min(1, t)); rows = []
    cab = lambda x: q["tail"] - .001 < x < q["cowl"] + .001
    for x in xs:
        e = min(L - x, x + L); w = W * (1 - .16 * max(0, 1 - e / .55) ** 2); zt = q["belt"]
        if x > q["cowl"]: t = (x - q["cowl"]) / (L - q["cowl"]); zt = lerp(q["hood"], q["nose"], t ** 1.7)
        elif x < q["tail"]: t = (q["tail"] - x) / max(.01, L + q["tail"]); zt = lerp(q["deck"], q["deck"] - .07, t ** 2)
        if e < .16: zt -= (.16 - e) * .55
        b = zb + (.16 * max(0, 1 - e / .35)); arch = 0
        for c in wb:
            if abs(x - c) < RA: arch = max(arch, R + math.sqrt(max(0, RA * RA - (x - c) ** 2)))
        lo = max(b, arch); sh = max(zt - .10, lo + .03); inn = cab(x)
        flare = .025 if arch > 0 else 0; mid = max(lo + .02, lerp(lo, sh, .45))
        top_y, top_z = (.86 * w, .40) if inn else (.62 * w, zt + .005); bed = q.get("bed") and x < q["tail"] - .02 and e > .1
        if bed: top_y, top_z = .88 * w, .62
        half = [(0, b), (.70 * w, b), (.70 * w, max(b, lo - .02)), (.95 * w + flare, lo), (w + flare, mid), (w - .004, sh - .03), (.965 * w, sh + .035), (.90 * w, zt), (top_y, top_z), (0, top_z + (.02 if not inn and not bed else 0))]
        rows.append([(x, y, z) for y, z in half] + [(x, -y, z) for y, z in half[-2:0:-1]])
    n = len(rows[0]); body = lambda i, k: "black" if (min(k, n - 1 - k) in (0, 1, 2)) else ("plastic" if (cab((xs[i] + xs[i + 1]) / 2) or (q.get("bed") and xs[i + 1] < q["tail"])) and min(k, n - 1 - k) >= 7 else paint)
    s.grid(rows, body, closed=True); s.add(rows[0], [tuple(range(n))], paint); s.add(rows[-1], [tuple(reversed(range(n)))], paint)
    # 유리방
    zr, bw, rw = q["roof"], .90 * W, .74 * W if not van else .84 * W; zc, zt = q["belt"], q["belt"]
    A = lambda x, y, z: (x, y, z); up = zr - .07
    for sg in (-1, 1):
        F0, F1, R0, R1 = A(q["cowl"], sg * bw * .97, zc), A(q["rf"], sg * rw, up), A(q["tail"], sg * bw * .97, zt), A(q["rr"], sg * rw, up)
        s.tube(paint, F0, F1, .038, 5); s.tube(paint, R0, R1, .055 if not van else .04, 5); ms = [.0] if not van else [.55, -.9]
        if kind in ("sedan", "hatch"): ms = [-.42]
        if kind == "pickup": ms = []
        if kind == "coupe": ms = [-.62]
        cut = [F0] + [A(m, sg * bw * .98, zc) for m in ms] + [R0]; tp = [F1] + [A(m, sg * rw, up) for m in ms] + [R1]
        for i, m in enumerate(ms): s.tube("black", cut[i + 1], tp[i + 1], .04, 4)
        for i in range(len(cut) - 1):
            solid = van and i > 0; f = [cut[i], cut[i + 1], tp[i + 1], tp[i]]; s.add(f, [(0, 1, 2, 3)], paint if solid else "glass")
            if solid: s.add([(x, y - sg * .03, z) for x, y, z in f], [(3, 2, 1, 0)], "plastic")
        s.tube(paint, F1, R1, .04, 5); s.tube("black" if not q["grille"] else "chrome", F0, R0, .014, 4)
    s.add([A(q["cowl"], -bw * .95, zc), A(q["cowl"], bw * .95, zc), A(q["rf"], rw, up), A(q["rf"], -rw, up)], [(0, 1, 2, 3)], "glass")
    s.add([A(q["tail"], bw * .95, zt), A(q["tail"], -bw * .95, zt), A(q["rr"], -rw, up), A(q["rr"], rw, up)], [(0, 1, 2, 3)], "glass" if not van else paint)
    xr = [q["rf"] + .02, lerp(q["rf"], q["rr"], .12), lerp(q["rf"], q["rr"], .5), lerp(q["rf"], q["rr"], .88), q["rr"] - .02]
    for dz, fl in ((0, 0), (-.05, 1)): s.grid([[(x, rw * y * 1.03, up + .02 + dz + (zr - up - .02) * (1 - y ** 4) * (1 if 0 < i < 4 else .45)) for y in (-1, -.8, -.4, 0, .4, .8, 1)] for i, x in enumerate(xr)], paint if not fl else "plastic", flip=bool(fl))
    # 실내: 좌석·계기판·운전대
    for x in ((.05, -.95) if kind in ("sedan", "hatch") else (.75,) if van else (-.15,)):
        for y in (-.40, .40): s.box("seat", (x, y, .55), (.5, .48, .16)); s.box("seat", (x - .27, y, .84), (.13, .46, .56), taper=.85); s.box("seat", (x - .30, y, 1.17), (.09, .24, .16))
    cx = q["cowl"] - .18; s.box("plastic", (cx, 0, zc - .10), (.34, 1.6 * W, .18)); s.box("dash" if lit else "black", (cx - .175, .38, zc - .07), (.01, .34, .08)); s.box("dash" if lit else "black", (cx - .175, 0, zc - .09), (.01, .22, .12))
    s.grid([[(cx - .34 + .05 * math.sin(a) * .5 + dx, .40 + r * math.cos(a), zc - .08 + r * math.sin(a)) for dx, r in ((0, .17), (.02, .19), (0, .20), (-.02, .19), (0, .17))] for a in [2 * math.pi * k / 10 for k in range(11)]], "black")
    # 앞: 범퍼·그릴·등
    hz = q["nose"] - .16; hl, tl = ("head", "tail") if lit else ("head_off", "tail_off")
    s.box("plastic", (L - .02, 0, zb + .17), (.16, 1.74 * W, .17), taper=.96); s.box("black", (L + .02, 0, zb + .30), (.05, 1.2 * W, .06))
    if q["grille"]:
        s.box("black", (L - .015, 0, hz - .02), (.07, .92 * W, .24))
        for k in range(7): s.box("chrome", (L + .025, (k - 3) * .13 * W, hz - .02), (.02, .022, .22))
        s.box("chrome", (L + .02, 0, hz + .11), (.03, .98 * W, .025)); s.box("chrome", (L + .02, 0, hz - .15), (.03, .98 * W, .025))
    if q["lamp"] == "bar":
        s.box("black", (L - .03, 0, hz + .02), (.08, 1.62 * W, .13)); s.box(hl, (L + .015, 0, hz + .055), (.02, 1.5 * W, .022))
        for sg in (-1, 1): s.box(hl, (L + .012, sg * .62 * W, hz - .005), (.02, .30, .06))
    else:
        for sg in (-1, 1): s.box("black", (L - .035, sg * .68 * W, hz), (.10, .40, .17)); s.box(hl, (L + .018, sg * .68 * W, hz + .03), (.02, .34, .05)); s.box(hl, (L + .018, sg * .68 * W, hz - .035), (.02, .34, .03)); s.box("amber" if lit else "tail_off", (L - .06, sg * .885 * W, hz), (.10, .03, .08))
    # 뒤: 등·범퍼·번호판·배기구
    dz = q["deck"] - .20
    s.box("black", (-L + .015, 0, dz), (.07, 1.62 * W, .17)); s.box(tl, (-L - .025, 0, dz + .045), (.02, 1.5 * W, .02))
    for sg in (-1, 1):
        for k in range(3): s.box(tl, (-L - .022, sg * (.70 - .02) * W, dz + .01 - k * .032), (.02, .40, .017))
    s.box("plastic", (-L + .02, 0, zb + .19), (.17, 1.76 * W, .19), taper=.96); s.box("plate", (-L - .07, 0, zb + .22), (.012, .42, .11)); s.box("chrome", (-L + .0, 0, dz - .12), (.05, 1.3 * W, .02))
    for sg in (-1, 1): s.tube("chrome", (-L + .1, sg * .6 * W, zb + .05), (-L - .06, sg * .6 * W, zb + .05), .035, 8)
    # 옆: 문 틈·손잡이·거울·문턱
    for sg in (-1, 1):
        y = sg * (W + .004); s.box("plastic", (0, sg * (W - .01), zb + .06), (wb[0] - wb[1] - 2 * RA - .04, .06, .10))
        for x in {"sedan": (.82, -.42, -1.15), "hatch": (.8, -.42), "coupe": (.68, -.66), "van": (1.45, .5, -1.0), "pickup": (.85, -.55)}[kind]: s.box("black", (x, y - sg * .012, (zb + q["belt"]) / 2 + .02), (.012, .03, q["belt"] - zb - .22))
        for x in {"sedan": (-.25, -.98), "hatch": (-.22,), "coupe": (-.42,), "van": (.68, -.8), "pickup": (-.38,)}[kind]: s.box("chrome" if q["grille"] else "black", (x, y, q["belt"] - .16), (.17, .035, .028))
        s.box(paint, (q["cowl"] - .22, sg * (W + .11), q["belt"] + .08), (.11, .20, .13), taper=.85); s.box("chrome", (q["cowl"] - .28, sg * (W + .11), q["belt"] + .08), (.01, .16, .10))
        for x in wb: wheel(s, x, sg * (W - .10), R, sg)
        s.box("black", (wb[0], sg * W * .45, R), (2 * RA, .02, .3)); s.box("black", (wb[1], sg * W * .45, R), (2 * RA, .02, .3))
    if q.get("spoiler"):
        s.box("black", (-L + .22, 0, q["deck"] + .20), (.26, 1.72 * W, .03)); [s.box("black", (-L + .24, sg * .6 * W, q["deck"] + .09), (.12, .03, .2)) for sg in (-1, 1)]; s.box("black", (1.55, 0, q["hood"] + .01), (.6, .5, .06), taper=.8)
        for k in range(4): s.box("black", (-1.25 - k * .13, 0, q["deck"] + .10 - k * .012), (.05, 1.2, .02))
    if van: [s.box("dkmetal", (0, sg * .7, zr + .05), (3.0, .04, .04)) for sg in (-1, 1)]; [s.box("dkmetal", (x, 0, zr + .06), (.04, 1.5, .03)) for x in (-1.2, 0, 1.0)]; s.box("steel", (-1.4, 0, zr + .18), (.9, .8, .22)); s.tube("dkmetal", (.6, .6, zr), (.5, .6, zr + .9), .012, 4)
    if kind == "pickup": [s.tube("dkmetal", (-.80, sg * .8, 1.05), (-.80, sg * .74, 1.78), .035, 6) for sg in (-1, 1)]; s.tube("dkmetal", (-.80, -.74, 1.78), (-.80, .74, 1.78), .035, 6); s.box("rust", (-1.6, .2, .82), (.8, .7, .4)); s.box("card", (-2.2, -.3, .78), (.5, .5, .34)); [s.box("head" if lit else "head_off", (-.75, y, 1.86), (.06, .16, .08)) for y in (-.45, -.15, .15, .45)]
    return s


def wheel(s, x, y, R, sg, n=20):
    """바퀴: 둥근 타이어 + 오목한 휠 + 바퀴살 다섯."""
    prof = [(-.11, .70), (-.12, .92), (-.08, 1.0), (.08, 1.0), (.12, .92), (.11, .70), (.05, .66)]
    s.grid([[(x + R * r * math.cos(a), y + sg * d, R + R * r * math.sin(a)) for d, r in prof] for a in [2 * math.pi * k / n for k in range(n + 1)]], "rubber", flip=sg < 0)
    s.add([(x + R * .68 * math.cos(2 * math.pi * k / n), y + sg * .03, R + R * .68 * math.sin(2 * math.pi * k / n)) for k in range(n)], [tuple(range(n))], "black")
    for k in range(5):
        a = 2 * math.pi * k / 5; c, d = math.cos(a), math.sin(a); px, pz = -d, c; f = lambda r, w, o: (x + R * (r * c + w * px), y + sg * o, R + R * (r * d + w * pz))
        s.add([f(.10, -.09, .10), f(.10, .09, .10), f(.70, .06, .085), f(.70, -.06, .085)], [(0, 1, 2, 3)], "rim")
    s.grid([[(x + R * r * math.cos(a), y + sg * o, R + R * r * math.sin(a)) for r, o in ((.72, .06), (.70, .115), (.63, .10))] for a in [2 * math.pi * k / n for k in range(n + 1)]], "rim", flip=sg < 0)
    s.add([(x + R * .13 * math.cos(2 * math.pi * k / 8), y + sg * .115, R + R * .13 * math.sin(2 * math.pi * k / 8)) for k in range(8)], [tuple(range(8))], "chrome")


def people(path=None):
    out = {}
    if path and path.endswith(".npz"):
        z = np.load(path)
        for k in sorted({q[:-2] for q in z.files}):
            s = Shape(); s.v = [(-y, x, h) for x, y, h in z[k + "_v"].tolist()]; nm = z[k + "_n"].tolist(); s.f = [(f, nm[c]) for f, c in zip(z[k + "_f"].tolist(), z[k + "_c"].tolist())]; out["man_" + k] = s
        return out
    d = json.load(open(os.path.join(HERE, "assets", "crowd.json")))
    for n, m in d.items():
        s = Shape(); s.v = [(-y, x, z) for x, y, z in m["v"]]; s.f = [(f, c) for f, c in m["f"]]; out["man_" + n] = s       # 원본은 앞이 -y → +x 로 돌린다
    return out


FLEET = [("sedan", "paint_gold"), ("sedan", "paint_blk"), ("sedan", "paint_grey"), ("coupe", "paint_blk"), ("coupe", "paint_red"), ("coupe", "paint_teal"), ("hatch", "paint_yel"), ("hatch", "paint_wht"), ("van", "paint_wht"), ("van", "paint_olive"), ("pickup", "paint_red"), ("pickup", "paint_blk")]


# ───────── 거리 잡동사니 ─────────
def moto():
    """세워 둔 오토바이(지어낸 모양). 앞 = +x."""
    s = Shape(); R = .33
    for x in (.72, -.70):
        s.grid([[(x + R * r * math.cos(a), d, R + R * r * math.sin(a)) for d, r in ((-.07, .72), (-.08, .92), (-.03, 1), (.03, 1), (.08, .92), (.07, .72))] for a in [2 * math.pi * k / 16 for k in range(17)]], "rubber")
        for sg in (-1, 1): s.add([(x + R * .74 * math.cos(2 * math.pi * k / 16), sg * .05, R + R * .74 * math.sin(2 * math.pi * k / 16)) for k in range(16)], [tuple(range(16))], "rim")
    s.box("paint_red", (.10, 0, .78), (.62, .30, .26), taper=.7); s.box("black", (-.42, 0, .80), (.62, .26, .12), taper=.85); s.box("paint_red", (-.78, 0, .86), (.26, .20, .12), taper=.6); s.box("dkmetal", (0, 0, .46), (.56, .30, .34)); s.box("paint_red", (.62, 0, .86), (.30, .28, .34), taper=.55); s.box("glass", (.70, 0, 1.10), (.05, .24, .22)); s.box("head", (.80, 0, .86), (.02, .16, .06)); s.box("tail", (-.93, 0, .88), (.02, .18, .04))
    for sg in (-1, 1): s.tube("chrome", (.72, sg * .10, .33), (.52, sg * .10, .98), .025); s.tube("black", (.52, 0, 1.0), (.44, sg * .36, 1.04), .02); s.tube("dkmetal", (-.70, sg * .11, .33), (-.18, sg * .11, .50), .03)
    s.tube("chrome", (.05, -.18, .32), (-.72, -.20, .40), .05, 8); s.tube("dkmetal", (-.05, .15, .30), (-.10, .36, 0), .015); return s


def bags(seed):
    """쓰레기 봉투 더미 + 상자."""
    import random; r = random.Random(seed); s = Shape()
    for _ in range(4):
        x, y, q = r.uniform(-.6, .6), r.uniform(-.35, .35), r.uniform(.26, .40); n = 9
        rows = [[(x + q * w * (1 + .16 * math.sin(3 * a + j + seed)) * math.cos(a), y + q * w * (1 + .16 * math.cos(2 * a + j)) * math.sin(a), h * q * 1.7) for a in [2 * math.pi * k / n for k in range(n)]] for j, (w, h) in enumerate(((.8, 0), (1.05, .25), (.9, .6), (.35, .9), (.12, 1.0), (.18, 1.12)))]
        s.grid(rows, r.choice(("trash", "trash", "cl_grey", "bin_b")), closed=True)
    for _ in range(2): h = r.uniform(.25, .5); s.box("card", (r.uniform(-.8, .8), r.uniform(-.4, .4), h / 2), (r.uniform(.3, .6), r.uniform(.3, .5), h), rot=r.uniform(0, 3))
    return s


def dumpster():
    s = Shape(); s.box("bin_g", (0, 0, .72), (1.2, 2.0, 1.0)); s.box("black", (-.12, 0, 1.28), (1.0, 2.02, .08)); s.box("bin_g", (.45, 0, 1.20), (.3, 2.0, .12)); s.box("rust", (.605, 0, .5), (.02, 1.9, .14))
    for y in (-.6, 0, .6): s.box("bin_g", (.62, y, .72), (.05, .08, .95))
    for x in (-.45, .45):
        for y in (-.8, .8): s.tube("rubber", (x, y - .04, .1), (x, y + .04, .1), .1, 10)
    return s


def barrier():
    """공사 울타리: 주황·흰 띠 콘크리트 턱 + 경고등."""
    s = Shape(); s.grid([[(-1.2 + 2.4 * i, y, z) for y, z in ((-.30, 0), (-.28, .16), (-.12, .34), (-.09, .82), (.09, .82), (.12, .34), (.28, .16), (.30, 0))] for i in (0, 1)], "conc"); s.add([(-1.2, y, z) for y, z in ((-.30, 0), (-.28, .16), (-.12, .34), (-.09, .82), (.09, .82), (.12, .34), (.28, .16), (.30, 0))], [tuple(range(8))], "conc"); s.add([(1.2, y, z) for y, z in ((-.30, 0), (-.28, .16), (-.12, .34), (-.09, .82), (.09, .82), (.12, .34), (.28, .16), (.30, 0))], [tuple(reversed(range(8)))], "conc")
    for sg in (-1, 1):
        for k in range(5): s.box("orange" if k % 2 else "white", (-.96 + k * .48, sg * .105, .62), (.46, .02, .20))
    s.tube("dkmetal", (.9, 0, .82), (.9, 0, 1.0), .03); s.box("amber", (.9, 0, 1.06), (.12, .08, .12)); return s


def cone():
    s = Shape(); s.box("orange", (0, 0, .02), (.38, .38, .04)); s.grid([[(r * math.cos(a), r * math.sin(a), z) for a in [2 * math.pi * k / 10 for k in range(10)]] for r, z in ((.15, .04), (.11, .28), (.085, .42), (.03, .72))], lambda i, k: "white" if i == 1 else "orange", closed=True); return s


def kiosk():
    """거리 단말기: 비스듬한 화면 + 머리 등."""
    s = Shape(); s.box("dkmetal", (0, 0, .55), (.55, .75, 1.1)); s.box("plastic", (.05, 0, 1.55), (.42, .85, 1.0)); s.box("dash", (.268, 0, 1.6), (.01, .66, .62)); s.box("glow_c", (.272, 0, 1.78), (.006, .5, .05)); s.box("glow_r", (.272, -.1, 1.45), (.006, .3, .05)); s.box("rust", (0, 0, 2.12), (.7, .95, .14)); s.box("glow_c", (.30, 0, 2.12), (.12, .8, .05)); s.box("black", (.30, 0, 1.08), (.2, .6, .06)); s.tube("steel", (-.1, .3, 2.2), (-.1, .3, 2.9), .02); return s


def vending():
    s = Shape(); s.box("paint_red", (0, 0, .98), (.8, 1.15, 1.92)); s.box("black", (.405, -.12, 1.2), (.01, .82, 1.3))
    import random; r = random.Random(4)
    for j in range(5):
        s.box("glow_w", (.414, -.12, .66 + j * .26), (.01, .78, .018))
        for k in range(6): s.box(r.choice(("glow_c", "glow_r", "glow_g", "amber", "white")), (.415, -.44 + k * .128, .76 + j * .26), (.012, .07, .14))
    s.box("glow_c", (.408, .44, 1.35), (.01, .16, .22)); s.box("black", (.41, -.12, .32), (.01, .8, .2)); s.box("glow_w", (.405, 0, 1.86), (.012, 1.0, .10)); return s


def hydrant():
    s = Shape(); s.tube("rust", (0, 0, 0), (0, 0, .62), .11, 10); s.tube("rust", (0, 0, .62), (0, 0, .76), .13, 10, .05); s.tube("rust", (0, -.22, .46), (0, .22, .46), .06, 8); s.tube("steel", (0, 0, 0), (0, 0, .05), .18, 10); return s


def bench():
    s = Shape()
    for x in (-.15, 0, .15): s.box("wood", (x, 0, .45), (.11, 1.9, .04))
    for z in (.62, .78): s.box("wood", (-.24, 0, z), (.04, 1.9, .11))
    for y in (-.8, .8): s.box("dkmetal", (0, y, .22), (.45, .06, .44)); s.box("dkmetal", (-.27, y, .62), (.05, .06, .5))
    return s


def powerbox():
    s = Shape(); s.box("olive" if "olive" in P else "bin_g", (0, 0, .75), (.6, 1.3, 1.5)); s.box("black", (.305, 0, .8), (.01, .02, 1.3)); s.box("dkmetal", (.31, .1, .85), (.03, .04, .18)); s.box("amber", (.306, -.35, 1.2), (.008, .22, .22)); s.box("dkmetal", (0, 0, 1.53), (.7, 1.4, .06))
    for k in range(5): s.box("black", (.306, .36, .35 + k * .06), (.008, .4, .025))
    s.tube("dkmetal", (0, -.72, 0), (0, -.72, 3.2), .05); s.tube("dkmetal", (0, -.80, 0), (0, -.80, 3.2), .03); return s


def bollard():
    s = Shape(); s.tube("dkmetal", (0, 0, 0), (0, 0, .82), .085, 10); s.tube("paint_yel", (0, 0, .62), (0, 0, .72), .09, 10); s.tube("dkmetal", (0, 0, .82), (0, 0, .88), .085, 10, .05); return s


def post():
    """가로등·신호등 기둥의 아래 3 m: 받침 통과 관. 위쪽은 도시에 붙은 막대가 잇는다(네온시티만)."""
    s = Shape(); s.tube("dkmetal", (0, 0, 0), (0, 0, 1.10), .175, 8); s.tube("dkmetal", (0, 0, 1.10), (0, 0, 3.1), .128, 8); return s


def acunit():
    """벽 실외기. 벽 = -x 쪽."""
    s = Shape(); s.box("cream", (.32, 0, .35), (.42, .92, .62)); n = 14
    s.add([(.535, .26 * math.cos(2 * math.pi * k / n) - .12, .36 + .26 * math.sin(2 * math.pi * k / n)) for k in range(n)], [tuple(range(n))], "black")
    for k in range(3): s.box("steel", (.54, -.12, .20 + k * .16), (.01, .52, .018))
    for y in (-.35, .35): s.box("dkmetal", (.28, y, .02), (.56, .05, .05)); s.tube("dkmetal", (.5, y, .02), (0, y, -.35), .02, 4)
    return s


def escape():
    """비상계단 한 층(높이 2.8 m). 벽 = -x 쪽, 폭 4.6 m."""
    s = Shape(); w, d = 2.3, 1.15; s.box("dkmetal", (d / 2, 0, -.03), (d, 2 * w, .06))
    for y in (-w, w): s.box("dkmetal", (d / 2, y, 1.0), (d, .035, .035)); s.box("dkmetal", (d / 2, y, .5), (d, .025, .025))
    s.box("dkmetal", (d, 0, 1.0), (.035, 2 * w, .035)); s.box("dkmetal", (d, 0, .5), (.025, 2 * w, .025))
    for k in range(9): s.box("dkmetal", (d, -w + k * w / 4, .5), (.022, .022, 1.0), bottom=False)
    for x in (.30, .85): s.tube("dkmetal", (x, -1.6, 0), (x, 1.5, 2.8), .035, 4)
    for k in range(1, 12): s.box("dkmetal", (.575, -1.6 + 3.1 * k / 12, 2.8 * k / 12), (.55, .20, .025), bottom=False)
    return s


def rooftank():
    s = Shape()
    for a in range(4): x, y = .9 * (1 if a % 2 else -1), .9 * (1 if a > 1 else -1); s.tube("dkmetal", (x, y, 0), (x * .85, y * .85, 1.8), .06, 5)
    s.tube("wood", (0, 0, 1.8), (0, 0, 4.4), 1.35, 16); s.tube("rust", (0, 0, 4.4), (0, 0, 5.3), 1.45, 16, .1)
    for z in (2.1, 3.0, 3.9): s.tube("dkmetal", (0, 0, z), (0, 0, z + .06), 1.38, 16)
    return s


def roofac():
    s = Shape(); s.box("steel", (0, 0, .85), (2.2, 3.0, 1.4)); s.box("dkmetal", (0, 0, .08), (2.0, 2.8, .16)); n = 16
    for y in (-.72, .72):
        s.tube("dkmetal", (0, y, 1.55), (0, y, 1.72), .62, n); s.add([(.55 * math.cos(2 * math.pi * k / n), y + .55 * math.sin(2 * math.pi * k / n), 1.725) for k in range(n)], [tuple(range(n))], "black")
        for k in range(3): s.box("steel", (0, y, 1.73), (1.1, .07, .012), rot=k * math.pi / 3)
    for k in range(7): s.box("black", (1.105, 0, .4 + k * .15), (.01, 2.7, .07))
    return s


def dish():
    s = Shape(); s.tube("dkmetal", (0, 0, 0), (0, 0, 1.3), .06); n = 14
    s.grid([[(.25 + .30 * r * r + r * .25 * math.sin(a), r * .9 * math.cos(a), 1.6 + r * .85 * math.sin(a)) for a in [2 * math.pi * k / n for k in range(n)]] for r in (.02, .5, 1.0)], "cream", closed=True); s.tube("dkmetal", (.3, 0, 1.6), (1.0, 0, 1.75), .025); s.box("steel", (1.0, 0, 1.75), (.14, .14, .14)); return s


def _ball(s, c, x, y, z, r, n=7):
    s.grid([[(x + r * math.sin(t) * math.cos(2 * math.pi * k / n), y + r * math.sin(t) * math.sin(2 * math.pi * k / n), z + r * math.cos(t)) for k in range(n)] for t in (.15, .8, 1.57, 2.4, 3.0)], c, closed=True)


def stall(kind):
    """노점 하나. 손님 쪽 = +x, 폭 3.4 m. food = 국물 솥·꼬치·과일 / parts = 부품·화면 / wear = 걸린 옷·가방."""
    import random; r = random.Random(kind); s = Shape(); W = 1.7; tarp = {"food": "cl_red", "parts": "cl_teal", "wear": "cl_yellow"}[kind]
    for x, h in ((-1.1, 2.75), (.95, 2.35)):
        for y in (-W, W): s.tube("dkmetal", (x, y, 0), (x, y, h), .03, 6)
        s.tube("dkmetal", (x, -W, h), (x, W, h), .025, 6)
    for y in (-W, W): s.tube("dkmetal", (-1.1, y, 2.75), (.95, y, 2.35), .025, 6); s.tube("dkmetal", (-1.1, y, 1.0), (.95, y, 1.0), .02, 5)
    rows = [[(-1.25 + 2.75 * u, -W - .12 + (2 * W + .24) * v, 2.80 - .46 * u - .05 * math.sin(math.pi * v * 3) ** 2 * (.4 + u)) for v in [k / 12 for k in range(13)]] for u in (0, .33, .66, 1)]       # 처진 천막
    s.grid(rows, lambda i, k: tarp if (k // 2) % 2 else "cream"); s.grid([[(x, y, z - .02) for x, y, z in q] for q in rows], tarp, flip=True)
    s.grid([[(1.5, -W - .12 + (2 * W + .24) * k / 12, 2.34 - .30 * j - (.07 if j and k % 2 else 0)) for k in range(13)] for j in (0, 1)], lambda i, k: tarp if (k // 2) % 2 else "cream")
    s.box("wood", (.35, 0, .48), (.75, 3.2, .92)); s.box("dkmetal", (.38, 0, .965), (.9, 3.36, .05)); [s.box("wood", (.735, y, .5), (.02, .06, .8)) for y in (-1.4, -.7, 0, .7, 1.4)]
    s.box("plastic", (-1.02, 0, 1.15), (.32, 3.1, .04)); s.box("plastic", (-1.02, 0, 1.62), (.32, 3.1, .04)); s.box("trash", (-1.2, 0, 1.4), (.02, 3.3, 2.4))
    for k in range(9): s.box(r.choice(("card", "bin_b", "cream", "rust", "steel")), (-1.02, -1.4 + k * .35, 1.30), (.24, .26, r.uniform(.14, .28))); s.box(r.choice(("cl_red", "bin_g", "orange", "white")), (-1.02, -1.4 + k * .35, 1.76), (.2, .22, r.uniform(.14, .26)))
    for y in (-1.15, -.4, .4, 1.15): s.tube("black", (.35, y, 2.45), (.35, y, 2.0), .008, 4); s.tube("glow_w", (.35, y, 2.0), (.35, y, 1.86), .055, 8, .085)
    s.box("black", (1.52, 0, 2.62), (.07, 2.5, .42)); s.box("glow_r" if kind == "food" else "glow_c" if kind == "parts" else "amber", (1.56, 0, 2.62), (.012, 2.3, .02)); [s.box("glow_w", (1.562, -.9 + k * .45, 2.62 + .09 * (k % 2)), (.012, .26, .14)) for k in range(5)]
    if kind == "food":
        for y in (-1.1, -.45): s.tube("steel", (.35, y, .99), (.35, y, 1.27), .26, 14); s.tube("amber", (.35, y, 1.262), (.35, y, 1.27), .235, 14)
        s.box("dkmetal", (.40, .45, 1.03), (.5, .8, .09)); [s.tube("wood", (.18, .12 + k * .085, 1.10), (.72, .12 + k * .085, 1.13), .008, 4) for k in range(8)]
        for k in range(8): [_ball(s, ("rust", "orange", "cl_red")[(k + j) % 3], .30 + j * .13, .12 + k * .085, 1.12, .036, 6) for j in range(3)]
        for a in range(3):
            for b in range(4): [_ball(s, r.choice(("orange", "cl_red", "bin_g")), .15 + a * .13, 1.08 + b * .13, 1.05 + c * .09, .062, 6) for c in range(2 if a < 2 else 1)]
        for y in (-1.2, -.6, 0, .6, 1.2): s.tube("cl_red", (1.35, y, .42), (1.35, y, .48), .17, 10); s.tube("dkmetal", (1.35, y, 0), (1.35, y, .42), .03, 6)
    elif kind == "parts":
        for k in range(16): s.box(r.choice(("dkmetal", "steel", "black", "chrome", "rust")), (r.uniform(.08, .62), -1.45 + k * .19, 1.02), (r.uniform(.1, .22), r.uniform(.08, .16), r.uniform(.05, .16)), rot=r.uniform(-.5, .5))
        for y in (-1.1, .1, 1.0): s.box("black", (.0, y, 1.28), (.06, .52, .36)); s.box(r.choice(("dash", "glow_g", "glow_c")), (.034, y, 1.28), (.008, .46, .30))
        for k in range(7): s.tube("black", (-.86, -1.3 + k * .43, 2.4), (-.86 + r.uniform(-.1, .1), -1.3 + k * .43, r.uniform(1.8, 2.1)), .02, 5); s.box("skin1" if k % 3 else "chrome", (-.86, -1.3 + k * .43, 1.85), (.09, .09, .42))       # 매달린 의수
    else:
        for x in (.95, -.35):
            for k in range(12):
                y = -1.5 + k * .27; c = r.choice(("cl_black", "cl_red", "cl_olive", "cl_teal", "cl_white", "cl_brown", "cl_yellow")); h = r.uniform(.62, .85); s.box(c, (x, y, 2.2 - h / 2), (.46, .07, h), taper=.82); s.tube("dkmetal", (x, y, 2.2), (x, y, 2.32), .008, 4)
        for k in range(8): s.box(r.choice(("cl_brown", "cl_black", "cl_red")), (.38, -1.4 + k * .4, 1.12), (.34, .26, .26), taper=.8)
    for (x, y) in ((1.1, -W - .3), (-.4, W + .4), (1.0, W + .35)): h = r.uniform(.3, .5); s.box(r.choice(("bin_b", "card", "cl_red")), (x, y, h / 2), (.5, .42, h)); s.box(r.choice(("card", "bin_g")), (x + .04, y, h + .17), (.42, .4, .32), rot=.2)
    return s


def props():
    d = {"stall_food": stall("food"), "stall_parts": stall("parts"), "stall_wear": stall("wear"), "moto": moto(), "bags1": bags(1), "bags2": bags(2), "bags3": bags(5), "dumpster": dumpster(), "barrier": barrier(), "cone": cone(), "kiosk": kiosk(), "vending": vending(), "hydrant": hydrant(), "bench": bench(), "powerbox": powerbox(), "bollard": bollard(), "acunit": acunit(), "escape": escape(), "rooftank": rooftank(), "roofac": roofac(), "dish": dish()}
    if NEON: d["post"] = post()
    d.update(people())
    for k, p in FLEET: d[f"car_{k}_{p[6:]}"] = car(k, p)
    for k, p in FLEET[::3]: d[f"off_{k}_{p[6:]}"] = car(k, p, lit=False)      # 세워 둔 차(등 끔)
    return d
