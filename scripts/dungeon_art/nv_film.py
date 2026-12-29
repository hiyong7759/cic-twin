"""렌더 찍는 법 — 빛이 퍼지는 진짜 안개, 가로등 아래 빛 웅덩이, 색 보정.

왜: 2077 밤거리의 인상은 물건보다 공기에서 나온다. 광고판과 가로등 빛이 안개에 번져 앞뒤가 겹쳐 보이고, 그림자는 청록으로 깊고 밝은 곳은 따뜻하다.
    거리만큼 색을 섞는 가짜 안개(예전)로는 빛 둘레가 번지지 않아 밋밋했다. 여기서는 공기 상자(부피 산란)를 두고 Cycles 가 계산한다.
값은 모두 렌더를 보고 맞춤(근거 없음).
"""
import math
import os
import bpy
import numpy as np
from scipy.ndimage import uniform_filter, median_filter, zoom
from PIL import Image, ImageFilter
from city_theme import NEON, two
from nv_common import setup_cycles, sky_world, boost_emission, camera, srgb2lin


def _em(name, k):
    m = bpy.data.materials.get(name)
    if m: m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = k


def haze(dens, color, top, aniso=.5, size=1700):
    """낮게 깔린 공기 상자."""
    v = bpy.data.materials.new("haze"); v.use_nodes = True; nt = v.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); s = nt.nodes.new("ShaderNodeVolumeScatter")
    s.inputs["Color"].default_value = (*color, 1); s.inputs["Density"].default_value = dens; s.inputs["Anisotropy"].default_value = aniso
    nt.links.new(s.outputs[0], o.inputs["Volume"])
    me = bpy.data.meshes.new("haze"); h = size / 2
    me.from_pydata([(x, y, z) for z in (-1, top) for x, y in ((-h, -h), (h, -h), (h, h), (-h, h))], [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    me.materials.append(v); ob = bpy.data.objects.new("haze", me); ob["dens"] = dens; bpy.context.scene.collection.objects.link(ob)


def lamp_spots(cam, reach, watt, names=("lamp",), fwd=None):
    """카메라 앞쪽 가까운 막대 등 아래에 원뿔 빛을 단다(막대 메시만으로는 길이 어둡고 빛줄기가 안 보인다)."""
    me = bpy.data.objects["lamp"].data; seen = {}
    for p in me.polygons:
        if p.normal.z < -.9 and p.area > .5: seen[tuple(round(c) for c in p.center)] = p.center.copy()
    n = 0; k = bpy.data.lights.new("lampspot", "SPOT"); k.energy = watt; k.color = two((.86, 1.0, .93), (.84, .86, 1.0)); k.spot_size = math.radians(118); k.spot_blend = .55; k.shadow_soft_size = .35
    for c in seen.values():
        d = c - cam
        if d.length < reach and (fwd is None or d.normalized().dot(fwd) > -.2):
            o = bpy.data.objects.new("lampspot", k); o.location = (c.x, c.y, c.z - .15); bpy.context.scene.collection.objects.link(o); n += 1
    return n


def stall_lights(cam, reach, watt):
    """노점 천막 밑의 따뜻한 전구 빛. 손님 얼굴과 물건이 드러난다."""
    k = bpy.data.lights.new("lampspot_stall", "POINT"); k.energy = watt; k.color = two((1, .62, .30), (1, .52, .78)); k.shadow_soft_size = .25; n = 0
    for o in list(bpy.data.objects):
        if o.name.startswith("i_stall") and (o.location - cam).length < reach:
            y = o.rotation_euler.z
            for d in (-.8, .8): s = bpy.data.objects.new("lampspot_stall", k); s.location = (o.location.x + .75 * math.cos(y) - d * math.sin(y), o.location.y + .75 * math.sin(y) + d * math.cos(y), o.location.z + 1.95); bpy.context.scene.collection.objects.link(s); n += 1
    return n


def headlights(cam, reach, watt):
    """켜진 차의 앞등 빛."""
    k = bpy.data.lights.new("headspot", "SPOT"); k.energy = watt; k.color = two((1, .93, .80), (.88, .90, 1)); k.spot_size = math.radians(56); k.spot_blend = .7; k.shadow_soft_size = .08; n = 0
    for o in list(bpy.data.objects):
        if o.name.startswith("i_car_") and (o.location - cam).length < reach:
            y = o.rotation_euler.z; s = bpy.data.objects.new("headspot", k); s.location = (o.location.x + 2.9 * math.cos(y), o.location.y + 2.9 * math.sin(y), o.location.z + .75)
            s.rotation_euler = (math.radians(84), 0, y - math.pi / 2); bpy.context.scene.collection.objects.link(s); n += 1
    return n


def weather():
    """단색 부품(차·난간·턱·쇠)에 때와 얼룩, 천에는 결을 얹는다. 렌더에서만(실시간 화면은 city_look.js 가 같은 일을 한다)."""
    for m in bpy.data.materials:
        if not m.use_nodes or not m.name.startswith(("kit", "trim", "metal", "curb", "car_", "awn", "hull")): continue
        nt = m.node_tree; b = nt.nodes.get("Principled BSDF")
        if not b: continue
        tc = nt.nodes.new("ShaderNodeNewGeometry"); n1 = nt.nodes.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 1.7; n1.inputs["Detail"].default_value = 9; n1.inputs["Roughness"].default_value = .68; nt.links.new(tc.outputs["Position"], n1.inputs["Vector"])
        rp = nt.nodes.new("ShaderNodeMapRange"); rp.inputs["From Min"].default_value = .32; rp.inputs["From Max"].default_value = .68; rp.inputs["To Min"].default_value = .42; rp.inputs["To Max"].default_value = 1.08; nt.links.new(n1.outputs["Fac"], rp.inputs["Value"])
        bc = b.inputs["Base Color"]; mx = nt.nodes.new("ShaderNodeVectorMath"); mx.operation = "SCALE"
        if bc.is_linked: nt.links.new(bc.links[0].from_socket, mx.inputs[0])
        else: mx.inputs[0].default_value = tuple(bc.default_value)[:3]
        nt.links.new(rp.outputs["Result"], mx.inputs["Scale"]); nt.links.new(mx.outputs["Vector"], bc)
        r = b.inputs["Roughness"]; ad = nt.nodes.new("ShaderNodeMath"); ad.operation = "ADD"; ad.use_clamp = True
        if r.is_linked: nt.links.new(r.links[0].from_socket, ad.inputs[0])
        else: ad.inputs[0].default_value = r.default_value
        r2 = nt.nodes.new("ShaderNodeMapRange"); r2.inputs["From Min"].default_value = .4; r2.inputs["From Max"].default_value = .7; r2.inputs["To Min"].default_value = .30; r2.inputs["To Max"].default_value = -.02; nt.links.new(n1.outputs["Fac"], r2.inputs["Value"]); nt.links.new(r2.outputs["Result"], ad.inputs[1]); nt.links.new(ad.outputs[0], r)
        n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 26; n2.inputs["Detail"].default_value = 4; nt.links.new(tc.outputs["Position"], n2.inputs["Vector"]); bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .10; bp.inputs["Distance"].default_value = .02; nt.links.new(n2.outputs["Fac"], bp.inputs["Height"]); bv = nt.nodes.new("ShaderNodeBevel"); bv.samples = 4; bv.inputs["Radius"].default_value = .014; nt.links.new(bv.outputs["Normal"], bp.inputs["Normal"])      # 각진 부품의 모서리가 둥글게 깎인 것처럼 빛이 걸린다
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])


def wear():
    """네온시티 렌더: 길에는 갈라진 금·땜질·기름 얼룩, 차와 쇠붙이에는 모서리 벗겨짐과 아래쪽 흙때. 매끈한 장난감처럼 보이지 않게 한다."""
    def link(nt, n, i, v):
        if hasattr(v, "links"): nt.links.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    def math_(nt, op, a, b=0.0, c=None):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = op; link(nt, n, 0, a); link(nt, n, 1, b)
        if c is not None: link(nt, n, 2, c)
        return n.outputs[0]
    def ramp(nt, v, a, b, c, d):
        n = nt.nodes.new("ShaderNodeMapRange"); link(nt, n, 0, v)
        for i, q in zip((1, 2, 3, 4), (a, b, c, d)): n.inputs[i].default_value = q
        return n.outputs["Result"]
    def noise(nt, p, s, d=5, r=.6): n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = s; n.inputs["Detail"].default_value = d; n.inputs["Roughness"].default_value = r; nt.links.new(p, n.inputs["Vector"]); return n.outputs["Fac"]
    def mixc(nt, f, a, col): n = nt.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"; link(nt, n, 0, f); nt.links.new(a, n.inputs[6]); n.inputs[7].default_value = (*col, 1); return n.outputs[2]
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        nt = m.node_tree; b = nt.nodes.get("Principled BSDF"); road = m.name in ("ground", "walk", "mark_w", "mark_y")
        if not b or not (road or m.name.startswith(("kit", "metal", "trim", "curb", "hull"))): continue
        g = nt.nodes.new("ShaderNodeNewGeometry"); P = g.outputs["Position"]; bc, r = b.inputs["Base Color"], b.inputs["Roughness"]
        if bc.is_linked: col = bc.links[0].from_socket
        else: q = nt.nodes.new("ShaderNodeRGB"); q.outputs[0].default_value = bc.default_value; col = q.outputs[0]
        rough = r.links[0].from_socket if r.is_linked else r.default_value
        if road:
            wp = nt.nodes.new("ShaderNodeVectorMath"); wp.operation = "ADD"; sc_ = nt.nodes.new("ShaderNodeTexNoise"); sc_.inputs["Scale"].default_value = .8; sc_.inputs["Detail"].default_value = 6; nt.links.new(P, sc_.inputs["Vector"]); nt.links.new(P, wp.inputs[0]); nt.links.new(sc_.outputs["Color"], wp.inputs[1])
            v = nt.nodes.new("ShaderNodeTexVoronoi"); v.feature = "DISTANCE_TO_EDGE"; v.inputs["Scale"].default_value = .30; nt.links.new(wp.outputs[0], v.inputs["Vector"])
            crack = math_(nt, "MULTIPLY", ramp(nt, v.outputs["Distance"], .004, .016, 1, 0), ramp(nt, noise(nt, P, .11, 2), .47, .56, 0, 1))
            stain = ramp(nt, noise(nt, P, .22, 8, .7), .50, .72, 0, .62); grit = ramp(nt, noise(nt, P, 6, 8, .75), .35, .70, .25, 0)
            col = mixc(nt, math_(nt, "MAXIMUM", stain, grit), col, (.012, .012, .015)); col = mixc(nt, math_(nt, "MULTIPLY", crack, .9), col, (.003, .003, .004))
            rough = math_(nt, "ADD", rough, math_(nt, "MULTIPLY", crack, .5)); rough = math_(nt, "ADD", rough, ramp(nt, noise(nt, P, 1.9, 7, .7), .35, .65, .14, -.10)); n = rough.node; n.use_clamp = True
        else:
            bv = nt.nodes.new("ShaderNodeBevel"); bv.samples = 4; bv.inputs["Radius"].default_value = .02; dt = nt.nodes.new("ShaderNodeVectorMath"); dt.operation = "DOT_PRODUCT"; nt.links.new(bv.outputs[0], dt.inputs[0]); nt.links.new(g.outputs["Normal"], dt.inputs[1])
            edge = math_(nt, "MULTIPLY", ramp(nt, dt.outputs["Value"], .90, .995, 1, 0), ramp(nt, noise(nt, P, 7, 5, .7), .44, .58, 0, .75)); xyz = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(P, xyz.inputs[0])
            mud = math_(nt, "MULTIPLY", ramp(nt, xyz.outputs[2], .15, .85, 1, 0), ramp(nt, noise(nt, P, 3.2, 8, .72), .34, .60, .15, .85))
            col = mixc(nt, edge, col, (.24, .24, .26)); col = mixc(nt, mud, col, (.030, .027, .028)); rough = math_(nt, "ADD", rough, math_(nt, "MULTIPLY", mud, .55)); rough.node.use_clamp = True
        nt.links.new(col, bc); nt.links.new(rough, r)


def grade(path, day=False, seed=5):
    """색 보정: 그림자는 청록·밝은 곳은 따뜻하게, 대비, 가장자리 어둡게, 빛 번짐, 렌즈 색 어긋남, 필름 알갱이."""
    im = Image.open(path).convert("RGB"); W, H = im.size; a = np.asarray(im, np.float32) / 255
    if NEON and not day: a = np.clip((a - .035) / .965, 0, 1)      # 바닥 빛을 걷어 어두운 곳을 까맣게(기준 사진의 그림자 깊이)
    lum = a.max(-1, keepdims=True); hot = a * np.clip((lum - .70) / .3, 0, 1)
    def bl(r): return np.asarray(Image.fromarray((np.clip(hot, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * W / 1600)), np.float32) / 255
    k = .16 if day else .34; a = 1 - (1 - a) * (1 - k * bl(10)) * (1 - k * .9 * bl(42)) * (1 - k * .6 * bl(120))
    L = a.mean(-1, keepdims=True)
    if day: sh, hi, c, sat = np.array(two([.975, 1.0, 1.02], [.97, .96, 1.08])), np.array(two([1.035, 1.005, .94], [1.03, .99, .99])), 1.10, 1.04
    else: sh, hi, c, sat = np.array(two([.82, 1.02, 1.03], [.94, .95, 1.10])), np.array(two([1.08, 1.0, .89], [1.03, .985, 1.02])), two(1.42, 1.50), two(1.26, 1.16)
    t = np.clip(L * 1.5, 0, 1); a = a * (sh * (1 - t) + hi * t)
    L = a.mean(-1, keepdims=True); a = L + (a - L) * sat; p = .36 if not day else .45; a = np.clip(a, 0, 1.2); a = np.where(a < p, p * (a / p) ** c, 1 - (1 - p) * np.clip((1 - a) / (1 - p), 0, 1) ** c)
    if not day: a = a + np.array(two([.004, .012, .013], [.002, .003, .009])) * (1 - np.clip(L * 3, 0, 1))
    yy, xx = np.mgrid[0:H, 0:W]; rr = ((xx / W - .5) ** 2 + ((yy / H - .5) * .8) ** 2)[..., None]; a = a * (1 - (.55 if not day else .30) * rr * 1.6)
    out = a.copy(); sx = max(1, round(W / 1600))
    e = np.clip(rr * 5, 0, 1); out[..., 0:1] = a[..., 0:1] * (1 - e) + np.roll(a, sx, 1)[..., 0:1] * e; out[..., 2:3] = a[..., 2:3] * (1 - e) + np.roll(a, -sx, 1)[..., 2:3] * e
    out += np.random.RandomState(seed).normal(0, .011 if not day else .007, (H, W, 1))
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(path)


def film(sc, V, w, h, spp, day, out, gpu=False):
    from mathutils import Vector
    cam = Vector(V["loc"]); fwd = (Vector(V["tgt"]) - cam).normalized(); high = cam.z > 60
    setup_cycles(sc, w, h, spp, gpu=gpu); cy = sc.cycles
    cy.use_adaptive_sampling = False      # 켜 두면 어두운 점이 일찍 멈춰 길에 검은 점이 남는다
    cy.volume_bounces = 0; cy.max_bounces = 6; cy.glossy_bounces = 3; cy.diffuse_bounces = 2; cy.transparent_max_bounces = 12; cy.use_light_tree = True; cy.sample_clamp_indirect = 3.0
    weather()
    if NEON: wear()
    if day:
        sky_world(sc, zenith=two((.30, .52, .72), (.34, .42, .76)), horizon=two((.90, .84, .72), (.90, .76, .82)) if not high else two((.64, .60, .53), (.62, .52, .62)), strength=1.35 if not high else .85)
        boost_emission(0.0); _em("led", 1.8)
        sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 11.0; sun.angle = .012; sun.color = two((1.0, .82, .58), (1.0, .78, .68))
        so = bpy.data.objects.new("sun", sun); so.rotation_euler = (math.radians(50), 0, math.atan2(-.6213, 1) + math.radians(-90 + 28)); sc.collection.objects.link(so)
        haze(.00026 if high else .0007, two((1.0, .93, .80), (1.0, .86, .93)), 1500 if high else 420, .6, 40000 if high else 12000)      # 높은 시점은 두껍고 옅게(얇고 짙으면 지평선에 흰 띠가 생긴다)
    else:
        sky_world(sc, zenith=two((.020, .050, .062), (.010, .016, .055)), horizon=two((.10, .17, .17), (.055, .075, .19)), strength=.30 if not high else .75)
        boost_emission(4.0)
        for n, k in (("lamp", 40), ("lamp_w", 18), ("led", two(3.0, 2.2)), ("shop", 3.6), ("signs", 5), ("blade", 7), ("kit", 9)): _em(n, k)
        for t in bpy.data.materials:
            if t.name.startswith("fac_"): _em(t.name, 2.4 if not high else 8.0)
            if t.name.startswith("neon_"): _em(t.name, 5.5)
        haze(two(.0021, .0012) if high else two(.0060, .0034), two((.70, .95, .93), (.66, .78, 1.0)), 260 if high else 120, .45)
        n1 = lamp_spots(cam, 330 if not high else 700, 2900 if not high else 3200, fwd=fwd); n2 = headlights(cam, 140, 260)
        if high:                                              # 구름에 비친 도시 빛: 높은 시점에서 건물 윤곽이 새까맣게 묻히지 않게
            sg = bpy.data.lights.new("sunglow", "SUN"); sg.energy = two(.55, .22); sg.angle = 2.4; sg.color = two((.45, .85, .88), (.36, .50, 1.0)); so = bpy.data.objects.new("sunglow", sg); so.rotation_euler = (math.radians(38), 0, math.radians(-35)); bpy.context.scene.collection.objects.link(so)
        if high and cam.z > 150 and cam.z < 220:             # 옥상 시점: 발밑이 새까맣지 않게 중심탑 쪽 빛을 조금
            ld = bpy.data.lights.new("lampspot_roof", "AREA"); ld.energy = 900; ld.size = 14; ld.color = two((.62, .82, 1.0), (.50, .62, 1.0)); lo = bpy.data.objects.new("lampspot_roof", ld); lo.location = cam + fwd * 6 + Vector((0, 0, 9)); bpy.context.scene.collection.objects.link(lo)
        for n in two(("neon_mag", "neon_vio"), ("neon_mag", "neon_vio", "neon_cya", "neon_blu")): _em(n, two(2.6, 7.5 if high else 6.0))
        if NEON:      # 도시를 물들이는 두 빛: 한쪽은 분홍, 한쪽은 파랑. 벽 옆면이 서로 다른 색으로 물들어 덩어리가 살아난다
            for nm, col, az in (("sunmag", (1.0, .16, .74), 118), ("suncya", (.16, .52, 1.0), -62)):
                q = bpy.data.lights.new(nm, "SUN"); q.energy = .14 if not high else .22; q.angle = 1.1; q.color = col; qo = bpy.data.objects.new(nm, q); qo.rotation_euler = (math.radians(66), 0, math.radians(az)); bpy.context.scene.collection.objects.link(qo)
        print("등", n1, n2, stall_lights(cam, 90, 75))
    sc.view_settings.exposure = (.55 if not high else .75) if day else (.60 if not high else 1.0)
    sc.camera = camera("film", V["loc"], V["tgt"], V["lens"]); sc.render.film_transparent = False; sc.compositing_node_group = None
    if day and high:                 # 낮 높은 시점: 등이 없어 잡음이 없다. 나눠 찍으면 먼 하늘의 안개 빛이 빠져 까맣게 나와(원인 모름) 한 번에 찍는다
        sc.render.image_settings.file_format = "PNG"; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
    else: layered(sc, w, h, spp, out)
    grade(out, day)


def _shot(sc, w, h, spp, path, denoise=True):
    """한 장을 선형 EXR 로 찍어 배열로 돌려준다(위가 첫 줄)."""
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.cycles.samples = spp; sc.cycles.use_denoising = denoise
    f = sc.render.image_settings; f.file_format = "OPEN_EXR"; f.color_depth = "32"; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path, check_existing=False); a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1, :, :3].copy()


def _only_air(sc):
    """카메라에는 물체·하늘이 새까맣게 보이고(빛은 그대로 냄) 공기가 흩뜨린 빛만 남게 한다."""
    for m in bpy.data.materials:
        if not m.use_nodes or m.name in ("haze", "T"): continue
        nt = m.node_tree; o = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if not o or not o.inputs["Surface"].is_linked: continue
        src = o.inputs["Surface"].links[0].from_socket; lp = nt.nodes.new("ShaderNodeLightPath"); bk = nt.nodes.new("ShaderNodeEmission"); bk.inputs["Strength"].default_value = 0; mx = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0]); nt.links.new(src, mx.inputs[1]); nt.links.new(bk.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs["Surface"])
    nt = sc.world.node_tree; o = next(n for n in nt.nodes if n.type == "OUTPUT_WORLD"); src = o.inputs["Surface"].links[0].from_socket; lp = nt.nodes.new("ShaderNodeLightPath"); bk = nt.nodes.new("ShaderNodeBackground"); bk.inputs["Strength"].default_value = 0; mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0]); nt.links.new(src, mx.inputs[1]); nt.links.new(bk.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs["Surface"])


def _sky_T(sc, w, h, hz):
    """하늘 쪽 화소에서 빛이 공기 상자를 빠져나가며 남는 비율(상자 끝까지 거리로 계산)."""
    c = sc.camera; M = np.array(c.matrix_world.to_3x3()); p = np.array(c.matrix_world.translation); f = c.data.lens / c.data.sensor_width * 2
    xx, yy = np.meshgrid((np.arange(w) + .5) / w * 2 - 1, (1 - (np.arange(h) + .5) / h * 2) * h / w); d = np.stack([xx / f, yy / f, -np.ones_like(xx)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True); d = d @ M.T
    v = np.array([q.co for q in hz.data.vertices]); lo, hi = v.min(0), v.max(0); t = np.where(d > 0, (hi - p) / np.where(abs(d) < 1e-6, 1e-6, d), (lo - p) / np.where(abs(d) < 1e-6, -1e-6, d)).min(-1)
    return np.exp(-hz["dens"] * np.clip(t, 0, None))[..., None].astype(np.float32)


def layered(sc, w, h, spp, out):
    """장면과 안개를 따로 찍어 합친다. 한 번에 찍으면 안개 속 등 수백 개의 잡음이 길과 하늘에 검은 점으로 남는다.
    장면 A(안개 없음, 또렷) × 투과율 T(거리만큼 남는 빛) + 안개 빛 V(작게 따로 찍어 T 의 윤곽을 따라 매끈하게 다듬음)."""
    hz = bpy.data.objects["haze"]; dens = hz["dens"]; tmp = out[:-4]; Q = 4; W2, H2 = w // Q, h // Q
    hz.hide_render = True; A = _shot(sc, w, h, spp, tmp + "_a.exr")
    m = bpy.data.materials.new("T"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); cd = nt.nodes.new("ShaderNodeCameraData")
    mu = nt.nodes.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; mu.inputs[1].default_value = -dens; ex = nt.nodes.new("ShaderNodeMath"); ex.operation = "EXPONENT"
    nt.links.new(cd.outputs["View Distance"], mu.inputs[0]); nt.links.new(mu.outputs[0], ex.inputs[0]); nt.links.new(ex.outputs[0], e.inputs["Strength"]); nt.links.new(e.outputs[0], o.inputs["Surface"])
    vl = sc.view_layers[0]; vl.material_override = m; bg = [n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND"][0]; k = bg.inputs["Strength"].default_value; bg.inputs["Strength"].default_value = 0
    T = _shot(sc, w, h, 8, tmp + "_t.exr", False)[..., :1]; vl.material_override = None; bg.inputs["Strength"].default_value = k
    T = np.where(T < 1e-7, _sky_T(sc, w, h, hz), T); T2 = T[:H2 * Q, :W2 * Q].reshape(H2, Q, W2, Q, 1).mean((1, 3))
    _only_air(sc); hz.hide_render = False; V = _shot(sc, W2, H2, max(220, spp * 6), tmp + "_v.exr", False)
    md = np.stack([median_filter(V[..., c], 7, mode="nearest") for c in range(3)], -1); V = np.clip(V, md * .45, md * 1.9 + .01)      # 튀는 화소만 눌러 준다
    R_ = max(7, w // 145) | 1; bx = lambda a: uniform_filter(a, (R_, R_, 0), mode="nearest"); mg, mv = bx(T2), bx(V); ca = (bx(T2 * V) - mg * mv) / (bx(T2 * T2) - mg * mg + 1.2e-3); cb = mv - ca * mg; ca, cb = bx(ca), bx(cb)
    up = lambda a: zoom(a, (h / a.shape[0], w / a.shape[1], 1), order=1, mode="nearest", grid_mode=True)[:h, :w]
    C = A * T + np.clip(up(ca) * T + up(cb), 0, None)
    im = bpy.data.images.new("film", w, h, float_buffer=True); buf = np.ones((h, w, 4), np.float32); buf[..., :3] = C[::-1]; im.pixels.foreach_set(buf.ravel()); f = sc.render.image_settings; f.file_format = "PNG"; f.color_depth = "8"; im.save_render(out, scene=sc)
    for q in ("_a", "_t", "_v"): os.remove(tmp + q + ".exr")
