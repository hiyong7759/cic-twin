"""렌더 찍는 법 — 빛이 퍼지는 진짜 안개, 가로등 아래 빛 웅덩이, 색 보정.

왜: 2077 밤거리의 인상은 물건보다 공기에서 나온다. 광고판과 가로등 빛이 안개에 번져 앞뒤가 겹쳐 보이고, 그림자는 청록으로 깊고 밝은 곳은 따뜻하다.
    거리만큼 색을 섞는 가짜 안개(예전)로는 빛 둘레가 번지지 않아 밋밋했다. 여기서는 공기 상자(부피 산란)를 두고 Cycles 가 계산한다.
값은 모두 렌더를 보고 맞춤(근거 없음).
"""
import math
import bpy
import numpy as np
from PIL import Image, ImageFilter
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
    me.materials.append(v); ob = bpy.data.objects.new("haze", me); bpy.context.scene.collection.objects.link(ob)


def lamp_spots(cam, reach, watt, names=("lamp",), fwd=None):
    """카메라 앞쪽 가까운 막대 등 아래에 원뿔 빛을 단다(막대 메시만으로는 길이 어둡고 빛줄기가 안 보인다)."""
    me = bpy.data.objects["lamp"].data; seen = {}
    for p in me.polygons:
        if p.normal.z < -.9 and p.area > .5: seen[tuple(round(c) for c in p.center)] = p.center.copy()
    n = 0; k = bpy.data.lights.new("lampspot", "SPOT"); k.energy = watt; k.color = (.86, 1.0, .93); k.spot_size = math.radians(118); k.spot_blend = .55; k.shadow_soft_size = .35
    for c in seen.values():
        d = c - cam
        if d.length < reach and (fwd is None or d.normalized().dot(fwd) > -.2):
            o = bpy.data.objects.new("lampspot", k); o.location = (c.x, c.y, c.z - .15); bpy.context.scene.collection.objects.link(o); n += 1
    return n


def headlights(cam, reach, watt):
    """켜진 차의 앞등 빛."""
    k = bpy.data.lights.new("headspot", "SPOT"); k.energy = watt; k.color = (1, .93, .80); k.spot_size = math.radians(56); k.spot_blend = .7; k.shadow_soft_size = .08; n = 0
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
        n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 26; n2.inputs["Detail"].default_value = 4; nt.links.new(tc.outputs["Position"], n2.inputs["Vector"]); bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .10; bp.inputs["Distance"].default_value = .02; nt.links.new(n2.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])


def grade(path, day=False, seed=5):
    """색 보정: 그림자는 청록·밝은 곳은 따뜻하게, 대비, 가장자리 어둡게, 빛 번짐, 렌즈 색 어긋남, 필름 알갱이."""
    im = Image.open(path).convert("RGB"); W, H = im.size; a = np.asarray(im, np.float32) / 255
    lum = a.max(-1, keepdims=True); hot = a * np.clip((lum - .70) / .3, 0, 1)
    def bl(r): return np.asarray(Image.fromarray((np.clip(hot, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * W / 1600)), np.float32) / 255
    k = .16 if day else .34; a = 1 - (1 - a) * (1 - k * bl(10)) * (1 - k * .9 * bl(42)) * (1 - k * .6 * bl(120))
    L = a.mean(-1, keepdims=True)
    if day: sh, hi, c, sat = np.array([.975, 1.0, 1.02]), np.array([1.035, 1.005, .94]), 1.10, 1.04
    else: sh, hi, c, sat = np.array([.82, 1.02, 1.03]), np.array([1.08, 1.0, .89]), 1.42, 1.26
    t = np.clip(L * 1.5, 0, 1); a = a * (sh * (1 - t) + hi * t)
    L = a.mean(-1, keepdims=True); a = L + (a - L) * sat; p = .36 if not day else .45; a = np.clip(a, 0, 1.2); a = np.where(a < p, p * (a / p) ** c, 1 - (1 - p) * np.clip((1 - a) / (1 - p), 0, 1) ** c)
    if not day: a = a + np.array([.004, .012, .013]) * (1 - np.clip(L * 3, 0, 1))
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
    if day:
        sky_world(sc, zenith=(.30, .52, .72), horizon=(.90, .84, .72) if not high else (.64, .60, .53), strength=1.35 if not high else .85)
        boost_emission(0.0); _em("led", 1.8)
        sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 11.0; sun.angle = .012; sun.color = (1.0, .82, .58)
        so = bpy.data.objects.new("sun", sun); so.rotation_euler = (math.radians(50), 0, math.atan2(-.6213, 1) + math.radians(-90 + 28)); sc.collection.objects.link(so)
        haze(.00026 if high else .0007, (1.0, .93, .80), 1500 if high else 420, .6, 40000 if high else 12000)      # 높은 시점은 두껍고 옅게(얇고 짙으면 지평선에 흰 띠가 생긴다)
    else:
        sky_world(sc, zenith=(.020, .050, .062), horizon=(.10, .17, .17), strength=.30 if not high else .75)
        boost_emission(4.0)
        for n, k in (("lamp", 40), ("lamp_w", 18), ("led", 3.0), ("shop", 3.6), ("signs", 5), ("blade", 7), ("kit", 9)): _em(n, k)
        for t in bpy.data.materials:
            if t.name.startswith("fac_"): _em(t.name, 2.4 if not high else 8.0)
            if t.name.startswith("neon_"): _em(t.name, 5.5)
        haze(.0021 if high else 0.0046, (.70, .95, .93), 260 if high else 120, .45)
        n1 = lamp_spots(cam, 330 if not high else 700, 2900 if not high else 3200, fwd=fwd); n2 = headlights(cam, 140, 260)
        if high:                                              # 구름에 비친 도시 빛: 높은 시점에서 건물 윤곽이 새까맣게 묻히지 않게
            sg = bpy.data.lights.new("sunglow", "SUN"); sg.energy = .55; sg.angle = 2.4; sg.color = (.45, .85, .88); so = bpy.data.objects.new("sunglow", sg); so.rotation_euler = (math.radians(38), 0, math.radians(-35)); bpy.context.scene.collection.objects.link(so)
        if high and cam.z > 150 and cam.z < 220:             # 옥상 시점: 발밑이 새까맣지 않게 중심탑 쪽 빛을 조금
            ld = bpy.data.lights.new("lampspot_roof", "AREA"); ld.energy = 900; ld.size = 14; ld.color = (.62, .82, 1.0); lo = bpy.data.objects.new("lampspot_roof", ld); lo.location = cam + fwd * 6 + Vector((0, 0, 9)); bpy.context.scene.collection.objects.link(lo)
        for n in ("neon_mag", "neon_vio"): _em(n, 2.6)
        print("등", n1, n2)
    sc.view_settings.exposure = (.55 if not high else .75) if day else (.60 if not high else 1.0)
    sc.camera = camera("film", V["loc"], V["tgt"], V["lens"]); sc.render.film_transparent = False; sc.compositing_node_group = None
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); grade(out, day)
