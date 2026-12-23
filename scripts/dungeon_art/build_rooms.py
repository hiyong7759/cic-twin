"""가게 유리 안쪽 아홉 곳을 3D 로 지어 그림(색)과 깊이로 굽는다 → preview/rooms.webp · rooms_z.webp (네온시티).

왜: 가게 안이 흐린 그림 한 장이라 코앞에서 가장 티가 났다. 화면(preview/city_look.js)이 깊이를 읽어 보는 각도에 따라 안쪽을 따로 움직이므로 실제 공간처럼 보인다.
칸 순서는 nv_street._shop 의 가게 종류와 짝이 맞는다: 술집·편의점·의원·오락실·자판기 방·수리점·찻집·로비·옷가게. 셔터와 창고는 그대로 둔다.
방 크기 = 유리 5.58 × 3.30 m, 깊이 6.2 m. 보는 자리(유리 앞 4.5 m, 높이 1.6 m)를 바꾸면 city_look.js 의 ROOM 값도 같이 바꾼다.
실행: NV_THEME=neon python build_rooms.py [--only 0,3] [--spp 160] [--depth] [--big] [--back]
"""
import argparse, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from PIL import Image, ImageFilter
from mathutils import Matrix, Vector
from nv_common import *
import nv_props as NP
import nv_props_near as PN
from build_crowd import KINDS
from build_walk import rig, pose_at
from nv_folk import Folk

ap = argparse.ArgumentParser(); ap.add_argument("--only", default=""); ap.add_argument("--spp", type=int, default=128); ap.add_argument("--pack", action="store_true", help="다시 그리지 않고 모으기만"); ap.add_argument("--depth", action="store_true", help="색은 두고 깊이·두께만 다시 잰다"); ap.add_argument("--big", action="store_true"); ap.add_argument("--back", action="store_true", help="가운데 물건을 치운 뒷그림(rooms_b.webp)만 굽는다"); args = ap.parse_args()
RW, RH, RD_, EYE, EH = 5.58, 3.30, 6.2, 4.5, 1.6      # 방 폭·높이·깊이, 보는 자리까지 거리·높이
BIG = "--big" in sys.argv; BACK = "--back" in sys.argv; CW, CH = (1360, 804) if BIG else (510, 302) if BACK else (680, 402)      # --big = PC 용 두 배 그림(rooms_2x·rooms_z_2x). 휴대폰은 작은 것을 받는다
THICK = 1.5      # 두께 칸의 가장 큰 값(m). city_look.js 의 ROOM 과 같아야 한다
TMP = os.path.join(HERE, "out", "rooms_2x" if BIG else "rooms_b" if BACK else "rooms"); os.makedirs(TMP, exist_ok=True)
sc = reset_scene(); A = PN.paint(); IM = [os.path.join(TMP, f"a_{k}.png") for k in "bem"]; [im.save(f) for im, f in zip(A.pack(), IM)]
MATS = {}


def prop_mat():
    m = bpy.data.materials.new("props"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    def tex(f, raw=False):
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f); t.image.colorspace_settings.name = "Non-Color" if raw else "sRGB"; return t
    nt.links.new(tex(IM[0]).outputs[0], b.inputs["Base Color"]); nt.links.new(tex(IM[1]).outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 1.6; s = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(tex(IM[2], True).outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs["Roughness"]); nt.links.new(s.outputs[2], b.inputs["Metallic"]); return m


def flat(name, c, rough=.8, metal=0.0, emit=0.0, tile=0.0, bump=0.0):
    """단색(0~255) 재질. tile = 타일 줄눈 간격(m)."""
    k = (name, c, emit)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; rgb = [(v / 255) ** 2.2 for v in c]; b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit: b.inputs["Emission Color"].default_value = (*rgb, 1); b.inputs["Emission Strength"].default_value = emit
    if tile or bump:
        g = nt.nodes.new("ShaderNodeNewGeometry"); n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 3.0; n.inputs["Detail"].default_value = 6; nt.links.new(g.outputs["Position"], n.inputs["Vector"]); r = nt.nodes.new("ShaderNodeMapRange"); r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = .3, .75, 1.12, .55; nt.links.new(n.outputs[0], r.inputs[0])
        x = nt.nodes.new("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = "MULTIPLY"; x.inputs[0].default_value = 1; x.inputs[6].default_value = (*rgb, 1); nt.links.new(r.outputs[0], x.inputs[7]); out = x.outputs[2]
        if tile:
            w = nt.nodes.new("ShaderNodeTexBrick"); w.offset = 0; w.inputs["Scale"].default_value = 1; w.inputs["Mortar Size"].default_value = .008; w.inputs["Brick Width"].default_value = tile; w.inputs["Row Height"].default_value = tile; w.inputs["Color1"].default_value = w.inputs["Color2"].default_value = (1, 1, 1, 1); w.inputs["Mortar"].default_value = (.25, .25, .25, 1); mp = nt.nodes.new("ShaderNodeVectorMath"); mp.operation = "ADD"; mp.inputs[1].default_value = (.013, .013, .013); nt.links.new(g.outputs["Position"], mp.inputs[0]); nt.links.new(mp.outputs[0], w.inputs["Vector"])
            y = nt.nodes.new("ShaderNodeMix"); y.data_type = "RGBA"; y.blend_type = "MULTIPLY"; y.inputs[0].default_value = 1; nt.links.new(out, y.inputs[6]); nt.links.new(w.outputs[0], y.inputs[7]); out = y.outputs[2]
        nt.links.new(out, b.inputs["Base Color"])
    MATS[k] = m; return m


class Room:
    """x = 유리를 따라 0~5.58, y = 안쪽 0~6.2, z = 위."""
    def __init__(s, wall, floor, ceil, seed, depth=RD_, tile=.6, wainscot=None):
        s.ob = []; s.free = []; s.edge = .45; s.lf = []; s.r = random.Random(seed); s.g = PN.G(A); s.d = depth; f = flat("floor", floor, .35, tile=tile); w = flat("wall", wall, .85, bump=1); c = flat("ceil", ceil, .9, bump=1)
        s.slab(f, (0, 0, -.05), (RW, depth, 0)); s.slab(c, (0, 0, RH), (RW, depth, RH + .05)); s.slab(w, (0, depth, 0), (RW, depth + .05, RH)); s.slab(w, (-.05, 0, 0), (0, depth, RH)); s.slab(w, (RW, 0, 0), (RW + .05, depth, RH))
        if wainscot: m = flat("wains", wainscot, .6); s.slab(m, (0, depth - .03, 0), (RW, depth, 1.0)); s.slab(m, (0, 0, 0), (.03, depth, 1.0)); s.slab(m, (RW - .03, 0, 0), (RW, depth, 1.0))

    def loose(s, x, y, z=0.0): return s.edge < x < RW - s.edge and y < s.d - .95 and z < 3.0      # 벽에 붙지 않은 것(탁자·의자·사람·계산대·매달린 등). 뒷그림을 구울 때 치운다

    def slab(s, m, a, b, bev=0.0):
        me = bpy.data.meshes.new("s"); x0, y0, z0 = a; x1, y1, z1 = b; me.from_pydata([(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); o = s.obj(me, m)
        if bev: md = o.modifiers.new("b", "BEVEL"); md.width = bev; md.segments = 2
        if s.loose((x0 + x1) / 2, (y0 + y1) / 2, z0) and x1 - x0 < 5 and m.name not in ("strip", "case"): s.free.append(o)
        return o

    def obj(s, me, m, M=None):
        me.materials.append(m); o = bpy.data.objects.new("r", me); sc.collection.objects.link(o); s.ob.append(o)
        if M: o.matrix_world = M
        return o

    def light(s, c, k, loc, size, rot=(0, 0, 0)):
        l = bpy.data.lights.new("l", "AREA"); l.energy = k; l.color = [(v / 255) ** 2.2 for v in c]; l.shape = "RECTANGLE"; l.size, l.size_y = size; o = bpy.data.objects.new("l", l); o.location = loc; o.rotation_euler = rot; sc.collection.objects.link(o); s.ob.append(o); o.visible_camera = False      # 빛 판은 그림에 찍히지 않게

    def strips(s, c, xs, k=60, y0=.5, n=3, ln=1.2, gap=.6):      # 천장 막대 등
        for x in xs:
            for i in range(n): y = y0 + i * (ln + gap); s.slab(flat("strip", c, .5, emit=5), (x - .09, y, RH - .05), (x + .09, y + ln, RH - .02)); s.slab(flat("case", (60, 60, 72), .5), (x - .12, y - .03, RH - .03), (x + .12, y + ln + .03, RH)); s.light(c, k, (x, y + ln / 2, RH - .08), (.2, ln))

    def put(s, fn, loc, rot=0.0, sc_=1.0):
        """nv_props_near 의 물건을 옮겨 놓는다(앞 +x). fn 은 G 를 채우는 함수나 완성된 G."""
        g = fn if isinstance(fn, PN.G) else PN.G(A)
        if g is not fn: fn(g)
        o = len(s.g.v); c, d = math.cos(rot), math.sin(rot); s.g.v += [(loc[0] + (x * c - y * d) * sc_, loc[1] + (x * d + y * c) * sc_, loc[2] + z * sc_) for x, y, z in g.v]; s.g.f += [([i + o for i in q], u) for q, u in g.f]; s.lf += [s.loose(*loc[:2], min([v[2] for v in g.v] or [0]) + loc[2])] * len(g.f)

    def goods(s, x0, x1, y, z, d=.3, face=-math.pi / 2, dense=.5, kinds="cbj"):
        """선반 한 칸을 물건으로 채운다. face = 물건이 보는 쪽. x0~x1 은 선반을 따라 잰 길이."""
        r = s.r; t = x0 + .05; along = (-math.sin(face), math.cos(face)); out = (math.cos(face), math.sin(face)); sg = 1 if along[0] + along[1] > 0 else -1; along = (along[0] * sg, along[1] * sg)
        while t < x1 - .08:
            P = lambda q, o: (y[0] + along[0] * q + out[0] * o, y[1] + along[1] * q + out[1] * o)
            k = r.choice(kinds); w = .1
            if k == "c":
                c = f"can{r.randrange(6)}"; n = r.randint(2, 4); h = r.choice((.12, .12, .19))
                for q in range(n):
                    for b in (.06, -.03): s.put(lambda g: g.lathe(c, (0, 0, 0), [(.028, 0), (.033, .01), (.033, h * .85), (.02, h)], 10), (*P(t + q * .072, b), z), face)
                w = n * .072 + .02
            elif k == "b": w = r.uniform(.12, .26); h = r.uniform(.10, .26); c = r.choice(("carton0", "carton1", "crate", "plum", "navy", "cream")); s.put(lambda g: g.box(c, (0, 0, h / 2), (d * .7, w - .02, h), .006), (*P(t + w / 2, 0), z), face + r.uniform(-.06, .06))
            elif k == "j": w = .15; c = r.choice(("fruit0", "fruit1", "fruit2", "chrome")); s.put(lambda g: (g.lathe(c, (0, 0, 0), [(.05, 0), (.06, .02), (.06, .14), (.04, .165)], 12), g.lathe("dark", (0, 0, .165), [(.044, 0), (.044, .025)], 10)), (*P(t + .07, .02), z), face)
            elif k == "l": h = r.uniform(.22, .32); c = r.choice(("fruit0", "fruit1", "fruit2", "can2", "can1")); s.put(lambda g: g.lathe(c, (0, 0, 0), [(.036, 0), (.038, .01), (.038, h * .6), (.013, h * .78), (.013, h)], 10), (*P(t + .03, r.uniform(-.05, .05)), z), face); w = .085
            else: w = .26; [s.put(lambda g: g.box(f"knit{r.randrange(4)}", (0, 0, .022), (d * .8, .23, .042), .014), (*P(t + .12, 0), z + q * .046), face) for q in range(r.randint(2, 5))]
            t += w + r.uniform(0, .05) / dense * .5

    def rack(s, x0, x1, y, zs, face=-math.pi / 2, d=.34, kinds="cbj", top=None, tag=True):
        """벽 선반: 옆판·선반널·앞 값표 띠."""
        sg = 1 if abs(math.sin(face)) > .5 else 0; L = x1 - x0; m = flat("shelf", (72, 72, 88), .45, .5)
        def at(q, o): return (q, y - o * 1) if sg else (y + (o if math.cos(face) > 0 else -o), q)
        for z in zs:
            a, b = at(x0, -d / 2), at(x1, d / 2); s.slab(m, (min(a[0], b[0]), min(a[1], b[1]), z - .025), (max(a[0], b[0]), max(a[1], b[1]), z)); a, b = at(x0, d / 2), at(x1, d / 2 + .012)
            if tag: s.slab(flat("tag", (150, 150, 176), .6), (min(a[0], b[0]), min(a[1], b[1]), z - .04), (max(a[0], b[0]), max(a[1], b[1]), z + .005))
            s.goods(x0, x1, (0, y) if sg else (y, 0), z, d, face, kinds=kinds) if sg else s.goods(x0, x1, (y, 0), z, d, face, kinds=kinds)
        for q in (x0, x1): a, b = at(q - .012, -d / 2), at(q + .012, d / 2); s.slab(m, (min(a[0], b[0]), min(a[1], b[1]), 0), (max(a[0], b[0]), max(a[1], b[1]), top or zs[-1] + .4))

    def folk(s, nm, loc, rot):      # rot = 보는 쪽(+x 기준 각)
        for V, T, c in FOLKS(nm):
            me = bpy.data.meshes.new("p"); me.from_pydata(V.tolist(), [], T.tolist()); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(62)); s.free.append(s.obj(me, flat("k_" + c, NP.P[c][0], NP.P[c][1]), Matrix.Translation((*loc, 0)) @ Matrix.Rotation(rot + math.pi / 2, 4, "Z")))

    def done(s, i):
        k, c = FRONT[i]; s.light(c, k, (RW / 2, .06, 2.7), (5.2, .5), (math.radians(62), 0, 0)); sc.view_settings.exposure = EXPO[i]      # 유리 쪽에서 드는 약한 빛: 앞면이 검게 묻히지 않게
        if BACK: s.g.f = [f for f, k in zip(s.g.f, s.lf) if not k]; s.ob = [o for o in s.ob if o not in s.free]; [bpy.data.objects.remove(o) for o in s.free]
        me = bpy.data.meshes.new("g"); me.from_pydata(s.g.v, [], [f for f, _ in s.g.f]); l = me.uv_layers.new(name="u"); l.data.foreach_set("uv", [c for _, u in s.g.f for q in u for c in (q[0], 1 - q[1])]); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(40)); s.obj(me, PROP)
        cam = bpy.data.cameras.new("c"); cam.sensor_width = 36; cam.lens = 36 * EYE / RW; cam.shift_y = (RH / 2 - EH) / RW; cam.clip_start = EYE - .02; co = bpy.data.objects.new("c", cam); co.location = (RW / 2, -EYE, EH); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co; s.ob.append(co)
        f = os.path.join(TMP, f"r{i}"); sc.render.filepath = f + ".png"; args.depth or bpy.ops.render.render(write_still=True)
        # 깊이: 같은 시점에서 유리면 뒤로 몇 m 인지 광선으로 잰다. 두께: 그 물건을 뚫고 나가는 데까지 몇 m 인지(화면이 물건 뒤로 지나가는 눈길을 가른다)
        [setattr(o, "hide_viewport", True) for o in HID]; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); w, h = CW, CH; Z = np.zeros((h, w, 3), np.float32); e = Vector((RW / 2, -EYE, EH))
        for y in range(h):
            for x in range(w):
                q = Vector(((x + .5) / w * RW, 0, RH - (y + .5) / h * RH)); d = (q - e).normalized(); ok, p, n, *_ = sc.ray_cast(dg, q + d * .001, d)
                if not ok: Z[y, x] = 1; continue
                z0 = end = p.y; deep = int(n.dot(d) < 0)
                for _k in range(24):
                    ok, p, n, *_ = sc.ray_cast(dg, p + d * .0015, d)
                    if not ok or p.y - end > ((THICK if n.dot(d) > 0 else .45) if deep else .10): break      # 들어간 뒤 나오는 면까지는 속(속에 박힌 쇠관을 먼저 만나는 것도 45 cm 까지), 그 밖에 10 cm 넘게 비면 다른 물건
                    end = p.y; deep = max(0, deep + (1 if n.dot(d) < 0 else -1))      # 겹쳐 박힌 것(등받이 속 쇠관)을 빠져나와도 바깥 것의 속이면 끝이 아니다
                Z[y, x, 0] = min(1, max(0, z0 / RD_)); Z[y, x, 1] = min(1, math.ceil(math.sqrt(min(1, (end - z0) / THICK)) * 21) / 21)      # 제곱근으로 21단계: 의자 다리는 mm, 큰 가구는 10 cm 단위(85단계로 늘려도 화면은 같았다)
        G = np.stack([np.roll(np.roll(Z[..., 1], u, 0), v, 1) for u in (-2, -1, 0, 1, 2) for v in (-2, -1, 0, 1, 2)]); near = np.stack([np.abs(np.roll(np.roll(Z[..., 0], u, 0), v, 1) - Z[..., 0]) * RD_ < .08 for u in (-2, -1, 0, 1, 2) for v in (-2, -1, 0, 1, 2)])      # 같은 깊이의 이웃 스물다섯 점의 가운데값: 겹친 면에서 생긴 점박이를 없앤다(가장자리가 톱니가 되고 파일도 커진다)
        with np.errstate(all="ignore"): Z[..., 1] = np.nanmedian(np.where(near, G, np.nan), 0)
        [setattr(o, "hide_viewport", False) for o in HID]; fine = np.floor(np.clip(Z[..., 0], 0, 1) * 255 * 8).astype(int).clip(0, 2047); Image.fromarray(np.dstack([fine >> 3, np.round(Z[..., 1] * 255), fine & 7]).astype(np.uint8)).save(f + "_z.png"); print("방", i, "삼각형", len(s.g.f), "두께 가운데값", round(float(np.median(Z[..., 1])) * THICK, 3), flush=True)
        for o in s.ob: bpy.data.objects.remove(o)


FRONT = [(150, (255, 150, 220)), (70, (220, 226, 255)), (60, (200, 224, 255)), (90, (190, 150, 255)), (80, (255, 210, 240)), (110, (210, 196, 255)), (120, (255, 200, 226)), (60, (236, 230, 255)), (80, (226, 220, 255))]
EXPO = [1.5, .35, .35, 1.0, .7, .9, 1.1, .3, .4]
_rig = rig(); [setattr(o, "hide_render", True) or setattr(o, "hide_viewport", False) for o in bpy.data.objects]; _fk = {}; HID = list(bpy.data.objects)      # 사람을 지을 때 쓰는 기본 몸: 깊이를 잴 때 원점에 서 있는 채로 찍히지 않게 감춘다
def FOLKS(nm):
    if nm not in _fk:
        k = next(q for q in KINDS if q[0] == nm); arm, body, names, W, head = _rig; org = pose_at(sc, arm, body, names, head, *(("idle",) + k[2:4] if k[1] == "walk" else k[1:4]))[4]; me = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(body.matrix_world); _fk[nm] = Folk(arm, body, me, W, names, org).dress(nm, "idle", *k[3:])
    return _fk[nm]


PROP = prop_mat()
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = args.spp; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_indirect = 3; sc.render.resolution_x, sc.render.resolution_y = CW, CH; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; w_ = bpy.data.worlds.new("w"); sc.world = w_; w_.use_nodes = True; w_.node_tree.nodes["Background"].inputs[1].default_value = 0
try: sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
except Exception as ex: print("잡티 지우기 없음", ex); sc.cycles.use_denoising = False
UP, DN, L_, R_ = math.pi / 2, -math.pi / 2, math.pi, 0.0


def stool(g, h=.72): g.lathe("plum", (0, 0, h), [(.165, 0), (.175, .015), (.175, .05), (.15, .066)], 20); g.lathe("chrome", (0, 0, h - .02), [(.172, 0), (.172, .02)], 20); g.tube("steel", [(0, 0, .02), (0, 0, h)], .022, 10); g.lathe("dark", (0, 0, 0), [(.17, 0), (.15, .018), (.03, .03)], 18); g.tube("chrome", [(.13 * math.cos(a), .13 * math.sin(a), .28) for a in np.linspace(0, 6.28, 17)], .009, 6)
def pendant(g, z=2.1, c="glow"): g.tube("black", [(0, 0, RH), (0, 0, z + .18)], .006, 5, False); g.lathe("dark", (0, 0, z), [(.13, 0), (.09, .10), (.04, .16), (.02, .2)], 18, (False, True)); g.lathe("cream", (0, 0, z + .001), [(.02, .16), (.085, .096), (.125, 0)], 18, (False, False)); g.ball(c, (0, 0, z + .03), .05, 12)
def monitor(g, k=0): g.box("black", (0, 0, .32), (.05, .56, .40), .014); g.quad(f"scr{k}", (.0262, 0, .325), (0, .255, 0), (0, 0, .175)); g.tube("dark", [(0, 0, 0), (0, 0, .13)], .02, 8); g.box("dark", (0, 0, .008), (.18, .24, .014), .004)
def table(g): g.lathe("cream", (0, 0, .72), [(.38, 0), (.39, .012), (.39, .03), (.37, .035)], 28); g.tube("dark", [(0, 0, .02), (0, 0, .72)], .03, 10); g.lathe("dark", (0, 0, 0), [(.24, 0), (.22, .02), (.04, .035)], 20)
def chair(g): g.box("leather", (0, 0, .46), (.42, .42, .07), .025); g.box("leather", (-.20, 0, .78), (.06, .40, .46), .025, tilt=-.12); [g.tube("chrome", [(x, y, .0), (x * .85, y * .85, .44)], .013, 6) for x in (-.18, .18) for y in (-.18, .18)]; [g.tube("chrome", [(-.17, y, .44), (-.21, y, .98)], .012, 6) for y in (-.16, .16)]
def cup(g): g.lathe("cream", (0, 0, 0), [(.022, 0), (.036, .01), (.038, .075), (.034, .076)], 12, (True, False)); g.lathe("soup", (0, 0, .066), [(.035, 0), (.034, .001)], 12, (False, True))


def bar():
    s = Room((96, 28, 82), (46, 40, 52), (40, 26, 46), 1, 5.0, .4, (52, 24, 48)); c = (255, 96, 196)
    s.slab(flat("ctr", (72, 46, 62), .4, bump=1), (.5, 2.5, 0), (5.1, 2.95, 1.02), .02); s.slab(flat("top", (120, 92, 112), .18, bump=1), (.42, 2.36, 1.02), (5.18, 3.02, 1.07), .012); s.slab(flat("led", (255, 80, 190), .5, emit=6), (.5, 2.485, .96), (5.1, 2.495, .985)); s.light(c, 26, (2.8, 2.42, .9), (4.4, .06), (math.pi, 0, 0))
    s.rack(.6, 5.0, 4.80, (1.2, 1.62, 2.04, 2.46), kinds="lllj", d=.3); [s.slab(flat("ledw", (255, 190, 236), .5, emit=4), (.62, 4.94, z + .32), (4.98, 4.955, z + .34)) for z in (1.2, 1.62, 2.04)]; s.light((255, 150, 220), 50, (2.8, 4.6, 2.95), (4.2, .3))
    for i, x in enumerate((.95, 1.85, 2.75, 3.65, 4.55)): s.put(lambda g: stool(g), (x, 1.95, 0)); s.put(lambda g: pendant(g, 2.15), (x, 2.7, 0)); s.light((255, 176, 220), 16, (x, 2.7, 2.12), (.2, .2))
    [s.put(cup, (x, 2.62, 1.07)) for x in (1.1, 1.9, 3.8)]; [s.put(lambda g: g.lathe("fruit1", (0, 0, 0), [(.036, 0), (.038, .01), (.038, .15), (.013, .2), (.013, .26)], 10), (x, 2.8, 1.07)) for x in (1.3, 3.5, 4.7)]
    s.folk("e", (2.95, 3.45), DN); s.folk("a", (1.0, 1.62), UP + .15); s.folk("f", (3.9, 1.55), UP - .2); s.light((255, 120, 210), 40, (2.8, .9, 3.2), (3, .4)); return s


def store():
    s = Room((120, 124, 150), (104, 104, 116), (120, 122, 136), 2, 6.0, .5); s.strips((226, 232, 255), (1.2, 2.8, 4.4), 62)
    s.rack(.25, 5.3, 5.78, (.25, .68, 1.1, 1.52, 1.94), kinds="ccbl"); s.rack(.4, 5.6, .19, (.25, .68, 1.1, 1.52, 1.94), 0.0, kinds="cbbj"); s.rack(.4, 5.6, RW - .19, (.25, .68, 1.1, 1.52, 1.94), math.pi, kinds="cbjl")
    for y in (1.75, 3.6): s.rack(1.55, 4.05, y, (.18, .55, .92), kinds="cbj", top=1.1, d=.4); s.rack(1.55, 4.05, y + .42, (.18, .55, .92), UP, kinds="cbj", top=1.1, d=.4)
    s.put(lambda g: (g.box("dark", (0, 0, 2.55), (.06, 3.4, .34), .02), g.quad("vtop", (.032, 0, 2.55), (0, 1.6, 0), (0, 0, .14))), (2.8, 5.55, 0), DN); s.folk("i", (1.0, 2.7), UP + .3); s.folk("b", (4.6, 1.2), L_); s.folk("e", (3.0, 5.0), DN); return s


def clinic():
    s = Room((92, 122, 158), (112, 124, 142), (128, 138, 158), 3, 5.4, .3, (112, 140, 170)); s.strips((206, 230, 255), (1.4, 4.2), 60, n=3)
    for x in (1.5, 4.0):
        s.put(lambda g: (g.box("cream", (0, 0, .62), (1.9, .66, .12), .04), g.box("navy", (.62, 0, .74), (.6, .62, .12), .04, tilt=-.35), g.box("steel", (0, 0, .30), (.3, .3, .5), .03), g.box("dark", (0, 0, .03), (.9, .56, .06), .02)), (x, 2.7, 0), .5 * (1 if x < 3 else -1))
        s.put(lambda g: (g.tube("cream", [(0, 0, RH), (0, 0, 2.9), (.45, 0, 2.55), (.15, 0, 2.15)], .035, 10), g.lathe("cream", (.15, 0, 2.02), [(.26, 0), (.25, .06), (.08, .13)], 24), g.lathe("glow_c", (.15, 0, 2.012), [(.23, 0), (.228, .006)], 24)), (x, 2.8, 0), 0.4); s.light((200, 226, 255), 40, (x + .1, 2.8, 1.98), (.4, .4))
        s.put(lambda g: (monitor(g, 0 if x < 3 else 1), ), (x + .85, 3.5, 1.05), DN - .3); s.put(lambda g: (g.box("cream", (0, 0, .52), (.5, .6, 1.02), .02), [g.box("steel", (.252, 0, .2 + q * .24), (.006, .5, .2), .004) for q in range(4)], [g.box("dark", (.262, 0, .24 + q * .24), (.014, .16, .016), .004) for q in range(4)]), (x + .85, 3.5, 0), DN - .3)
    s.slab(flat("sign", (226, 238, 255), .5, emit=2.6), (2.35, 5.36, 1.85), (3.25, 5.39, 2.75), .03); m = flat("cross", (40, 70, 190), .5, emit=1.2); s.slab(m, (2.70, 5.34, 2.0), (2.90, 5.36, 2.6)); s.slab(m, (2.5, 5.34, 2.2), (3.1, 5.36, 2.4))
    s.rack(.3, 1.9, 5.22, (1.2, 1.6, 2.0), kinds="jjbl", d=.28); s.rack(3.7, 5.3, 5.22, (1.2, 1.6, 2.0), kinds="jjbl", d=.28); s.folk("h", (2.85, 3.6), DN + .2); s.light((150, 200, 255), 40, (2.8, .8, 3.2), (3, .4)); return s


def arcade():
    s = Room((58, 26, 92), (40, 30, 60), (26, 18, 44), 4, 6.0, .5); s.edge = .55; r = s.r
    def cab(g, k): g.box(("plum", "navy")[k % 2], (0, 0, .5), (.62, .66, 1.0), .02); g.box("dark", (-.12, 0, 1.42), (.38, .66, .86), .02); g.box("dark", (.20, 0, 1.0), (.34, .66, .07), .015, tilt=.18); g.quad(f"scr{k % 3}", (.076, 0, 1.42), (0, .27, 0), (0, 0, .26)); g.box(("glow_p", "glow_c", "glow")[k % 3], (.09, 0, 1.80), (.03, .60, .12), .01); [g.lathe(("glow_p", "glow_c")[q % 2], (.24, -.16 + q * .09, 1.02), [(.02, 0), (.018, .014)], 8) for q in range(4)]; g.tube("chrome", [(.2, .2, 1.03), (.2, .21, 1.12)], .008, 6); g.ball("fruit0", (.2, .212, 1.13), .02, 8); [g.box("glow_p", (.311, sg * .285, .5), (.006, .012, .84), .001) for sg in (-1, 1)]
    for i in range(5):
        y = .72 + i * 1.08      # 입구 쪽으로 비스듬히: 똑바로 마주 세우면 앞면이 그림에 거의 안 찍혀 옆에서 볼 때 늘어난다
        for x, a in ((.48, -.62), (RW - .48, L_ + .62)): k = r.randrange(6); s.put(lambda g: cab(g, k), (x, y, 0), a); s.light([(255, 90, 180), (110, 170, 255), (220, 190, 255)][k % 3], 9, (x + (.5 if x < 1 else -.5), y, 1.4), (.5, .5), (0, (UP if x < 1 else DN) * -1, 0))
    for i in range(3): s.put(lambda g: cab(g, i + 1), (1.6 + i * 1.15, 5.6, 0), DN)
    for a, b in (((1.0, 5.975, 2.4), (4.6, 5.995, 2.44)), ((1.0, 5.975, 2.96), (4.6, 5.995, 3.0)), ((1.0, 5.975, 2.4), (1.04, 5.995, 3.0)), ((4.56, 5.975, 2.4), (4.6, 5.995, 3.0))): s.slab(flat("neon", (255, 80, 200), .5, emit=9), a, b)
    [s.slab(flat("neon2", (110, 150, 255), .5, emit=7), (x, .3, RH - .05), (x + .035, 5.9, RH - .02)) for x in (1.35, 4.2)]; s.light((255, 90, 210), 60, (2.8, 5.6, 2.7), (3.4, .4), (-UP, 0, 0)); s.light((130, 120, 255), 70, (2.8, 2.6, 3.2), (2.6, 4)); s.folk("i", (1.35, 2.6), L_); s.folk("d", (3.3, 3.7), UP); s.folk("c", (4.3, 1.6), 0.1); return s


def vend():
    s = Room((130, 92, 126), (96, 84, 100), (110, 90, 116), 5, 5.2, .4); s.strips((255, 206, 240), (1.4, 4.2), 40, n=2)
    for i in range(4): s.put(PN.vending(A), (.75 + i * 1.32, 4.75, 0), DN); s.light((255, 190, 240), 14, (.75 + i * 1.32, 4.2, 1.3), (.8, 1.2), (UP, 0, 0))
    for y in (1.3, 2.6, 3.8): s.put(PN.vending(A), (.45, y, 0), 0.0); s.light((230, 190, 255), 12, (.95, y, 1.3), (1.2, .8), (0, -UP, 0))
    for y in (1.4, 3.0): s.put(lambda g: table(g), (4.4, y, 0)); s.put(chair, (4.0, y + .5, 0), DN + .5); s.put(chair, (4.9, y - .35, 0), 2.4); s.put(cup, (4.35, y + .1, .755))
    s.folk("f", (1.35, 2.4), L_); s.folk("j", (3.3, 3.75), UP); return s


def repair():
    s = Room((72, 62, 110), (66, 60, 78), (70, 62, 96), 6, 5.0, .5); s.strips((214, 196, 255), (1.4, 4.2), 52, n=2)
    s.slab(flat("bench", (92, 78, 98), .6, bump=1), (.5, 2.3, .92), (5.1, 3.0, .98), .01); [s.slab(flat("leg", (44, 44, 58), .5, .5), (x, 2.36, 0), (x + .06, 2.94, .92)) for x in (.56, 2.76, 4.98)]; s.slab(flat("panel", (52, 46, 74), .7), (.56, 2.34, .1), (5.04, 2.36, .9)); s.put(lambda g: [g.quad(f"bill{q}", (0, -1.4 + q * 1.3, .5), (0, .16, .01), (0, 0, .2)) for q in range(3)], (2.8, 2.33, 0), DN)
    for i, x in enumerate((1.0, 2.35, 4.4)): s.put(lambda g: monitor(g, i), (x, 2.8, .98), DN)
    r = s.r
    for k in range(18):
        x, y = .7 + k * .24, r.uniform(2.42, 2.6); q = r.random()
        if q < .4: s.put(lambda g: (g.box("pcb", (0, 0, .008), (.15, .18, .012), 0), g.box("black", (.01, 0, .022), (.05, .05, .02), .003)), (x, y, .98), r.uniform(0, 6))
        elif q < .7: s.put(lambda g: (g.box(r.choice(("dark", "steel", "navy")), (0, 0, .05), (.12, .17, .1), .012), g.lathe("chrome", (0, 0, .1), [(.03, 0), (.03, .014)], 12)), (x, y, .98), r.uniform(0, 6))
        else: s.put(lambda g: g.tube("black", [(.05 * math.cos(a), .05 * math.sin(a), .01 + a * .002) for a in np.linspace(0, 18, 40)], .008, 5), (x, y, .98))
    s.rack(.3, 5.3, 4.80, (.9, 1.3, 1.7, 2.1), kinds="bbjb", d=.34); s.rack(.4, 4.5, .19, (.4, .85, 1.3, 1.75, 2.2), 0.0, kinds="bbj")
    for k in range(8):      # 천장 줄에 매단 의수
        x = .9 + k * .55; c = "skin" if k % 3 else "steel"; s.put(lambda g: (g.tube("black", [(0, 0, 3.3), (0, 0, 2.6)], .004, 4, False), g.lathe("dark", (0, 0, 2.52), [(.045, 0), (.05, .05), (.045, .07)], 12), g.lathe(c, (0, 0, 2.24), [(.030, 0), (.034, .06), (.043, .18), (.046, .28)], 14), g.box(c, (0, 0, 2.175), (.034, .078, .09), .012), [g.tube(c, [(0, -.03 + j * .02, 2.13), (.015, -.032 + j * .021, 2.05)], [.0095, .007], 6) for j in range(4)]), (x, 3.3, 0), DN + r.uniform(-.4, .4))
    s.put(lambda g: (g.tube("dark", [(0, 0, 0), (0, 0, .3), (.25, 0, .5)], .012, 6), g.lathe("dark", (.25, 0, .44), [(.09, 0), (.05, .08)], 14, (False, True)), g.ball("glow", (.25, 0, .45), .035, 8)), (3.3, 2.75, .98), DN - .4); s.light((255, 214, 246), 14, (3.2, 2.5, 1.4), (.16, .16)); s.folk("e", (3.3, 3.55), DN); s.light((170, 150, 255), 34, (2.8, .8, 3.2), (3, .4)); return s


def cafe():
    s = Room((150, 104, 128), (88, 66, 82), (120, 92, 112), 7, 5.6, .3, (92, 58, 84))
    s.slab(flat("ctr", (104, 74, 92), .5, bump=1), (1.4, 3.9, 0), (5.3, 4.45, 1.0), .02); s.edge = .3; s.slab(flat("top", (176, 160, 176), .2), (1.32, 3.82, 1.0), (5.38, 4.5, 1.045), .01); s.rack(1.5, 5.3, 5.40, (1.25, 1.7, 2.15), kinds="jlcj", d=.28)
    s.put(lambda g: (g.box("chrome", (0, 0, .25), (.5, .8, .42), .04), g.box("dark", (.2, 0, .10), (.3, .7, .05), .01), [g.tube("dark", [(.27, y, .22), (.36, y, .17)], .018, 8) for y in (-.2, .2)], [g.lathe("cream", (-.05, -.28 + q * .11, .46), [(.03, 0), (.04, .07)], 10) for q in range(6)]), (4.4, 4.15, 1.045), DN); s.put(lambda g: g.box("dark", (0, 0, 0), (.03, 2.9, .62), .01), (3.3, 5.24, 2.78), DN); s.put(lambda g: [g.quad(f"tag{q}", (.02, -1.15 + q * .46, 0), (0, .2, 0), (0, 0, .2)) for q in range(6)], (3.3, 5.24, 2.78), DN)
    for x, y in ((1.1, 1.3), (2.9, 1.9), (4.6, 1.25)): s.put(table, (x, y, 0)); s.put(chair, (x - .62, y + .1, 0), 0.0); s.put(chair, (x + .60, y, 0), L_); s.put(cup, (x - .1, y + .12, .755)); s.put(cup, (x + .12, y - .1, .755)); s.put(lambda g: pendant(g, 1.95), (x, y, 0)); s.light((255, 196, 224), 26, (x, y, 1.92), (.24, .24))
    for x in (2.0, 3.0, 4.0, 5.0): s.put(lambda g: pendant(g, 2.2), (x, 4.1, 0)); s.light((255, 200, 226), 15, (x, 4.1, 2.16), (.2, .2))
    s.put(lambda g: (g.lathe("plum", (0, 0, 0), [(.16, 0), (.2, .36), (.18, .38)], 18, (True, False)), [g.sheet("fruit1", lambda u, v: (math.cos(a) * (.05 + .42 * v) - math.sin(a) * (u - .5) * .16 * math.sin(math.pi * min(1, v + .08)), math.sin(a) * (.05 + .42 * v) + math.cos(a) * (u - .5) * .16 * math.sin(math.pi * min(1, v + .08)), .36 + (.75 + .12 * (q % 3)) * v - .55 * v * v), 3, 8, "fruit1", .004) for q, a in enumerate(np.linspace(0, 6.0, 11))]), (.5, 4.9, 0)); s.folk("b", (3.0, 4.85), DN); s.folk("g", (4.9, 3.2), UP - .3); s.light((255, 180, 214), 60, (2.8, 2.6, 3.2), (4, 3)); return s


def lobby():
    s = Room((146, 142, 160), (128, 126, 142), (150, 146, 164), 8, 6.2, .8); s.strips((240, 234, 255), (1.5, 4.1), 62)
    for y in (1.2, 3.1, 5.0):
        for x in (.42, RW - .42): s.slab(flat("col", (168, 162, 180), .35, bump=1), (x - .2, y - .2, 0), (x + .2, y + .2, RH), .03); s.slab(flat("colled", (190, 150, 255), .5, emit=5), (x + (.205 if x < 2 else -.215), y - .015, .1), (x + (.215 if x < 2 else -.205), y + .015, 3.2))
    s.slab(flat("desk", (112, 78, 130), .3, bump=1), (1.7, 4.5, 0), (3.9, 5.0, 1.05), .03); s.slab(flat("dtop", (196, 190, 208), .15), (1.62, 4.42, 1.05), (3.98, 5.06, 1.10), .012); s.slab(flat("dled", (230, 170, 255), .5, emit=6), (1.7, 4.485, .12), (3.9, 4.495, .15)); s.put(lambda g: monitor(g, 1), (3.3, 4.8, 1.10), UP); s.put(lambda g: (g.box("dark", (0, 0, 0), (.05, 2.0, 1.1), .02), g.quad("scr0", (.027, 0, 0), (0, .95, 0), (0, 0, .5))), (2.8, 6.14, 2.2), DN)
    for x, a in ((1.35, .25), (4.25, L_ - .25)): s.put(lambda g: (g.box("knit2", (0, 0, .26), (.8, 1.5, .30), .06), g.box("knit2", (-.36, 0, .56), (.18, 1.5, .5), .06), [g.box("knit2", (0, sg * .74, .42), (.8, .16, .42), .05) for sg in (-1, 1)], [g.box("knit3", (.05, y, .45), (.62, .64, .12), .05) for y in (-.33, .33)]), (x, 2.2, 0), a)
    s.put(lambda g: (g.box("chrome", (0, 0, .20), (.5, .9, .03), .008), [g.tube("chrome", [(x, y, 0), (x, y, .2)], .014, 6) for x in (-.2, .2) for y in (-.4, .4)], g.box("bill2", (0, .1, .222), (.2, .28, .008), 0)), (2.8, 2.1, 0)); s.folk("f", (2.75, 5.35), DN); s.folk("g", (3.6, 3.3), UP + .3); return s


def clothes():
    s = Room((104, 98, 126), (92, 88, 104), (100, 96, 122), 9, 5.6, .5); s.strips((226, 220, 255), (1.4, 2.8, 4.2), 50); r = s.r
    for z in (1.05, 2.15):
        s.put(lambda g: g.tube("chrome", [(0, -2.45, 0), (0, 2.45, 0)], .016, 8), (2.8, 5.25, z + .1), DN)
        for k in range(26): s.put(lambda g: g.cloth(r.choice(("knit0", "knit1", "knit2", "knit3", "denim", "leather")), (0, 0, 0), .44, r.uniform(.62, .84), k * 3 + int(z * 10), r.random() < .6), (.45 + k * .185, 5.25, z), DN + r.uniform(-.1, .1))
    for y0 in (1.3, 3.2):
        for x, n in ((1.25, 9), (4.3, 9)):
            s.put(lambda g: (g.tube("chrome", [(0, -.75, 0), (0, -.75, 1.45), (0, .75, 1.45), (0, .75, 0)], .018, 8), [g.tube("chrome", [(-.25, y, .02), (.25, y, .02)], .018, 8) for y in (-.75, .75)]), (x, y0, 0))
            for k in range(n): s.put(lambda g: g.cloth(r.choice(("knit0", "knit1", "knit2", "knit3", "denim", "leather")), (0, 0, 0), .44, r.uniform(.6, .85), k + int(x * 9 + y0 * 5), r.random() < .6), (x, y0 - .6 + k * .15, 1.36))
    s.slab(flat("tbl", (150, 142, 162), .4, bump=1), (2.2, 2.2, .66), (3.4, 3.1, .72), .012); [s.slab(flat("tleg", (50, 50, 62), .4, .6), (x, y, 0), (x + .05, y + .05, .66)) for x in (2.24, 3.31) for y in (2.24, 3.01)]
    for x in (2.42, 2.8, 3.18):
        for y in (2.4, 2.85): [s.put(lambda g: g.box(f"knit{r.randrange(4)}", (0, 0, .022), (.32, .26, .042), .014), (x, y, .72 + q * .046), DN) for q in range(r.randint(2, 5))]
    s.slab(flat("mir", (200, 204, 220), .03, 1.0), (.02, 2.0, .3), (.035, 2.7, 2.1)); s.folk("d", (2.0, 1.5), UP - .4); s.folk("i", (3.7, 4.3), DN); return s


def level(im, mean, ref=None):
    """방마다 밝기를 고른다: 빛 번짐이 켜진 밤거리에서 환한 가게가 하얗게 뜨지 않게 평균 밝기(선형)를 맞춘다."""
    a = (np.asarray(im, np.float32) / 255) ** 2.2; a = a ** 1.22; a *= mean / max(1e-4, (a if ref is None else ((np.asarray(ref, np.float32) / 255) ** 2.2) ** 1.22).mean());      # ref = 밝기를 맞출 원래 그림(뒷그림이 앞그림과 같은 밝기가 되게)
    m = a.max(-1, keepdims=True); a *= np.where(m > .7, (.7 + .3 * (1 - np.exp(-(m - .7) / .3))) / np.maximum(m, 1e-6), 1); return Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))


GAIN = [.060, .088, .074, .058, .066, .062, .062, .080, .072]
ROOMS = [bar, store, clinic, arcade, vend, repair, cafe, lobby, clothes]
if __name__ == "__main__":
    for i in [] if args.pack else [int(v) for v in args.only.split(",")] if args.only else range(9): ROOMS[i]().done(i)
    if BACK:      # 위 절반 = 색, 아래 절반 = 깊이(6.2 m 를 255 단계). 화면은 물건에 가려 앞그림에 없는 곳만 여기서 읽는다
        C = Image.new("RGB", (CW * 3, CH * 6))
        for i in range(9): f = os.path.join(TMP, f"r{i}"); C.paste(level(Image.open(f + ".png").convert("RGB"), GAIN[i], Image.open(os.path.join(HERE, "out", "rooms", f"r{i}.png")).convert("RGB")), (i % 3 * CW, i // 3 * CH)); C.paste(Image.open(f + "_z.png").convert("RGB").getchannel(0).convert("RGB"), (i % 3 * CW, (i // 3 + 3) * CH))
        C.save(os.path.join(HERE, "preview", "rooms_b.webp"), quality=76, method=6); print(os.path.getsize(os.path.join(HERE, "preview", "rooms_b.webp")) // 1024, "KB"); sys.exit()
    C, Z = Image.new("RGB", (CW * 3, CH * 3)), Image.new("RGB", (CW * 3, CH * 3))
    for i in range(9):
        f = os.path.join(TMP, f"r{i}")
        if os.path.exists(f + ".png"): C.paste(level(Image.open(f + ".png").convert("RGB"), GAIN[i]), (i % 3 * CW, i // 3 * CH))
        if os.path.exists(f + "_z.png"): z = np.asarray(Image.open(f + "_z.png").convert("RGB")).copy(); near = np.asarray(Image.fromarray(z[..., 0]).filter(ImageFilter.MinFilter(13 if BIG else 7))); z[..., 2] = (near & 248) | (z[..., 2] & 7); Z.paste(Image.fromarray(z), (i % 3 * CW, i // 3 * CH))      # 셋째 칸: 위 5비트 = 둘레 3칸 안에서 가장 앞에 있는 깊이(가는 물건 곁만 촘촘히 훑는 데 쓴다), 아래 3비트 = 깊이의 잔눈금(2.4 cm → 3 mm)
    args.depth or C.save(os.path.join(HERE, "preview", "rooms_2x.webp" if BIG else "rooms.webp"), quality=80 if BIG else 84, method=6); Z.save(os.path.join(HERE, "preview", "rooms_z_2x.webp" if BIG else "rooms_z.webp"), lossless=True, method=6); print(*(os.path.getsize(os.path.join(HERE, "preview", f)) // 1024 for f in ("rooms.webp", "rooms_z.webp")), "KB")
