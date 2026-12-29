"""Blender(bpy) 공통 도구 — 재질 만들기 · 메시 모으기 · glb 내보내기 · 렌더 설정.

왜: 도시 구역(build_city.py)과 러너(build_runner.py)가 같은 팔레트·같은 재질 규칙을 쓰게 하려고 한 곳에 모았다.
    재질은 glb(three.js 게임 화면)와 Blender 렌더가 같은 모양이 되도록 '바탕색 + 빛(emission)' 두 가지만 쓴다.
    같은 재질의 조각은 한 메시로 합쳐(draw call 적게) 모바일에서 가볍게 한다.
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix, geometry

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("NV_OUT") or os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
TEX = os.path.join(OUT, "tex"); os.makedirs(TEX, exist_ok=True)

# media-art-writer data/artists.json 의 NEON-V 팔레트(#FF00FF #00FFFF #1A0033 #FF6B35)
MAG, CYA, IND, ORA, WHT = (1, 0, 1), (0, 1, 1), (0.102, 0, 0.2), (1, 0.42, 0.21), (0.9, 0.93, 1.0)
BLU, VIO, RED = (0.27, 0.47, 1.0), (0.59, 0.27, 1.0), (1.0, 0.08, 0.08)


def srgb2lin(c):
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    return sc


# ───────── 재질 ─────────
_IMG = {}


def load_img(path, srgb=True):
    if path in _IMG:
        return _IMG[path]
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    im.pack()
    _IMG[path] = im
    return im


def make_mat(name, base=(0.02, 0.015, 0.05), emit=None, emit_strength=1.0, base_tex=None, emit_tex=None,
             rough=0.6, metal=0.0, double=False, alpha=None, mr_tex=None, nm_tex=None, nm_k=1.0, cut=False):
    """재질 하나. base/emit 은 sRGB 0~1. 그림이 있으면 그림이 색을 대신한다."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if base_tex:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = load_img(base_tex, True)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*srgb2lin(base), 1)
    if base_tex and cut:     # 바탕이 투명한 그림(벽보·낙서)
        nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
    if nm_tex:      # 굴곡 그림
        t2 = nt.nodes.new("ShaderNodeTexImage"); t2.image = load_img(nm_tex, False); nn = nt.nodes.new("ShaderNodeNormalMap"); nn.inputs["Strength"].default_value = nm_k
        nt.links.new(t2.outputs["Color"], nn.inputs["Color"]); nt.links.new(nn.outputs["Normal"], bsdf.inputs["Normal"])
    if mr_tex:      # 금속·거칠기 그림(G=거칠기, B=금속): 벽은 거칠고 창은 유리처럼 반사
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = load_img(mr_tex, False)
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(t.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    if emit_tex:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = load_img(emit_tex, True)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emit_strength
        m["nv_emit"] = emit_strength
    elif emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*srgb2lin(emit), 1)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
        m["nv_emit"] = emit_strength
    if double:
        m.use_backface_culling = False
    return m


def boost_emission(k):
    """렌더 때만 빛을 키운다(glb 는 1.0 기준 그대로 내보낸다)."""
    for m in bpy.data.materials:
        if "nv_emit" in m and m.use_nodes:
            b = m.node_tree.nodes.get("Principled BSDF")
            if b:
                b.inputs["Emission Strength"].default_value = float(m["nv_emit"]) * k * float(m.get("nv_rb", 1.0))


# ───────── 메시 모으기 ─────────
class MB:
    """재질 이름별로 면을 모았다가 한 번에 메시 오브젝트로 만든다."""

    def __init__(self, prefix=""):
        self.prefix = prefix
        self.bm = {}
        self.mats = {}
        self.tile = {}       # 재질 이름 → 그림 한 장이 덮는 크기(m). 적어 두면 quad 가 실제 길이로 그림을 되풀이한다

    def _b(self, mat):
        if mat not in self.bm:
            b = bmesh.new(); b.loops.layers.uv.new("UVMap"); self.bm[mat] = b
        return self.bm[mat]

    def quad(self, mat, p, uv=None):
        b = self._b(mat); uvl = b.loops.layers.uv.active
        vs = [b.verts.new(Vector(q)) for q in p]
        try:
            f = b.faces.new(vs)
        except ValueError:
            return None
        if uv is None and mat in self.tile:
            t = self.tile[mat]; u, v = (vs[1].co - vs[0].co).length / t, (vs[3].co - vs[0].co).length / t
            uv = [(0, 0), (u, 0), (u, v), (0, v)]
        uv = uv or [(0, 0), (1, 0), (1, 1), (0, 1)]
        for l, t in zip(f.loops, uv):
            l[uvl].uv = t
        return f

    def poly(self, mat, pts, up=True, uv_scale=None):
        """볼록하지 않아도 되는 평평한 다각형(지붕 등). up=True 면 위를 향하게."""
        if len(pts) < 3:
            return
        b = self._b(mat); uvl = b.loops.layers.uv.active
        vs3 = [Vector(p) for p in pts]
        tris = geometry.tessellate_polygon([vs3])
        vs = [b.verts.new(v) for v in vs3]
        for t in tris:
            try:
                f = b.faces.new([vs[i] for i in t])
            except ValueError:
                continue
            f.normal_update()
            if (f.normal.z < 0) == up:
                f.normal_flip()
            for l in f.loops:      # uv_scale(m) 를 주면 그림이 그 크기마다 되풀이(감싸지 않고 이어지게 나눗셈만)
                l[uvl].uv = (l.vert.co.x / uv_scale, l.vert.co.y / uv_scale) if uv_scale else ((l.vert.co.x * 0.05) % 1.0, (l.vert.co.y * 0.05) % 1.0)

    def box(self, mat, c, size, yaw=0.0, bottom=False):
        """상자. c=가운데(바닥 높이가 아니라 몸통 가운데), size=(가로,세로,높이). 옆·위(+옵션 아래)."""
        sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
        cs, sn = math.cos(yaw), math.sin(yaw)
        def P(x, y, z):
            return (c[0] + x * cs - y * sn, c[1] + x * sn + y * cs, c[2] + z)
        v = {(i, j, k): P(i * sx, j * sy, k * sz) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)}
        self.quad(mat, [v[-1, -1, -1], v[1, -1, -1], v[1, -1, 1], v[-1, -1, 1]])     # -y
        self.quad(mat, [v[1, -1, -1], v[1, 1, -1], v[1, 1, 1], v[1, -1, 1]])         # +x
        self.quad(mat, [v[1, 1, -1], v[-1, 1, -1], v[-1, 1, 1], v[1, 1, 1]])         # +y
        self.quad(mat, [v[-1, 1, -1], v[-1, -1, -1], v[-1, -1, 1], v[-1, 1, 1]])     # -x
        self.quad(mat, [v[-1, -1, 1], v[1, -1, 1], v[1, 1, 1], v[-1, 1, 1]])         # 위
        if bottom:
            self.quad(mat, [v[-1, 1, -1], v[1, 1, -1], v[1, -1, -1], v[-1, -1, -1]])

    def sphere(self, mat, c, r, segs=12, rings=8):
        """구(빛 공 · 머리 등). 위도 rings × 경도 segs 사각형."""
        pts = [[(c[0] + r * math.sin(math.pi * j / rings) * math.cos(2 * math.pi * i / segs),
                 c[1] + r * math.sin(math.pi * j / rings) * math.sin(2 * math.pi * i / segs),
                 c[2] + r * math.cos(math.pi * j / rings)) for i in range(segs)] for j in range(rings + 1)]
        for j in range(rings):
            for i in range(segs):
                i2 = (i + 1) % segs
                self.quad(mat, [pts[j][i], pts[j][i2], pts[j + 1][i2], pts[j + 1][i]])

    def ring(self, mat, c, z, r, h, n=24, w=None):
        """수평 고리 띠(원통 옆면): 가운데 c, 높이 z~z+h, 반지름 r."""
        for s in range(n):
            a0, a1 = 2 * math.pi * s / n, 2 * math.pi * (s + 1) / n
            self.quad(mat, [(c[0] + r * math.cos(a0), c[1] + r * math.sin(a0), z), (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1), z),
                            (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1), z + h), (c[0] + r * math.cos(a0), c[1] + r * math.sin(a0), z + h)])

    def beam(self, mat, a, b, w=0.4):
        """두 점 사이 가는 막대(축은 가까운 쪽으로 눕힘 — 골격·난간용)."""
        a, b = Vector(a), Vector(b); d = b - a; L = d.length
        if L < 1e-3:
            return
        mid = (a + b) / 2
        d.normalize()
        up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
        s = d.cross(up).normalized() * (w / 2); u = d.cross(s).normalized() * (w / 2)
        ends = (a, b)
        ring = [(-s - u), (s - u), (s + u), (-s + u)]
        for i in range(4):
            j = (i + 1) % 4
            self.quad(mat, [a + ring[i], b + ring[i], b + ring[j], a + ring[j]])

    def loft(self, mat, secs, cap=True):
        """단면(같은 점 수의 닫힌 고리)들을 차례로 이어 매끈한 몸통을 만든다(차량 선체·추진기 통).
        점을 함께 쓰므로 부드럽게 칠할 수 있고, 면 방향은 바깥을 보게 맞춘다."""
        b = self._b(mat); uvl = b.loops.layers.uv.active
        vs = [[b.verts.new(Vector(p)) for p in s] for s in secs]
        faces = []
        n = len(secs[0])
        for i in range(len(vs) - 1):
            for j in range(n):
                k = (j + 1) % n
                try:
                    faces.append(b.faces.new([vs[i][j], vs[i][k], vs[i + 1][k], vs[i + 1][j]]))
                except ValueError:
                    pass
        if cap:
            for ring in (vs[0], vs[-1]):
                try:
                    faces.append(b.faces.new(ring))
                except ValueError:
                    pass
        T = self.tile.get(mat)
        if T:                       # 둘레·길이를 따라 그림을 되풀이(고가 기둥에 콘크리트 결이 보이게)
            per = [0.0]
            for j in range(n): per.append(per[-1] + (vs[0][(j + 1) % n].co - vs[0][j].co).length)
            run = [0.0]
            for i in range(len(vs) - 1): run.append(run[-1] + (vs[i + 1][0].co - vs[i][0].co).length)
            for q, f in enumerate(faces[:(len(vs) - 1) * n]):
                i, j = divmod(q, n)
                for l, (a_, b_) in zip(f.loops, ((per[j], run[i]), (per[j + 1], run[i]), (per[j + 1], run[i + 1]), (per[j], run[i + 1]))):
                    l[uvl].uv = (a_ / T, b_ / T)
        else:
            for f in faces:
                for l in f.loops:
                    l[uvl].uv = (0.5, 0.5)
        bmesh.ops.recalc_face_normals(b, faces=faces)
        return faces

    def build(self, mats, collection=None):
        objs = []
        for name, b in self.bm.items():
            if not b.faces:
                continue
            me = bpy.data.meshes.new(self.prefix + name)
            b.to_mesh(me); b.free()
            me.materials.append(mats[name])
            if not any(n.type == "TEX_IMAGE" for n in mats[name].node_tree.nodes):      # 그림 없는 재질은 UV 를 버려 glb 를 줄인다
                while me.uv_layers:
                    me.uv_layers.remove(me.uv_layers[0])
            ob = bpy.data.objects.new(self.prefix + name, me)
            (collection or bpy.context.scene.collection).objects.link(ob)
            objs.append(ob)
        self.bm = {}
        return objs


# ───────── 내보내기 · 렌더 ─────────
def export_glb(path, objs=None, selected_only=True, anim=False, jpeg_q=82, extras=False):
    bpy.ops.object.select_all(action="DESELECT")
    if objs:
        for o in objs:
            o.select_set(True)
    kw = dict(filepath=path, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=jpeg_q,
              use_selection=bool(objs and selected_only), export_apply=True, export_yup=True,
              export_cameras=False, export_lights=False, export_animations=anim,
              export_materials="EXPORT", export_extras=extras)      # extras=True 면 nv_slot 같은 사용자 속성을 glb 에 싣는다(미리 보기가 칸을 나눌 때 쓴다)
    if anim:
        kw.update(export_animation_mode="ACTIONS", export_force_sampling=True, export_optimize_animation_size=False)
    bpy.ops.export_scene.gltf(**kw)
    print("glb", path, round(os.path.getsize(path) / 1e6, 2), "MB")


def setup_cycles(sc, w, h, samples=64, gpu=False):
    """gpu=True: Mac 의 Metal(또는 다른 GPU)이 있으면 쓴다. 없으면 CPU 로 그린다."""
    sc.render.engine = "CYCLES"
    cy = sc.cycles
    cy.device = "CPU"; cy.samples = samples
    if gpu:
        try:
            pr = bpy.context.preferences.addons["cycles"].preferences
            for kind in ("METAL", "OPTIX", "CUDA", "HIP"):
                try:
                    pr.compute_device_type = kind
                except TypeError:
                    continue
                pr.get_devices()
                devs = [d for d in pr.devices if d.type == kind]
                if devs:
                    for d in pr.devices:
                        d.use = d.type == kind
                    cy.device = "GPU"; print("렌더 장치", kind, [d.name for d in devs]); break
        except Exception as e:
            print("GPU 못 씀, CPU 로", e)
    cy.use_denoising = True
    try:
        cy.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 4; cy.transmission_bounces = 2
    cy.sample_clamp_indirect = 8.0
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    looks = [i.identifier for i in sc.view_settings.bl_rna.properties["look"].enum_items]
    try:
        sc.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        sc.view_settings.look = "None"


def sky_world(sc, zenith=(0.02, 0.0, 0.06), horizon=(0.55, 0.08, 0.45), strength=1.0):
    """하늘: 위는 짙은 남보라, 지평선 쪽은 분홍 안개색. 노드로 세로 그라데이션."""
    w = bpy.data.worlds.new("NV"); sc.world = w; w.use_nodes = True
    nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld"); bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mp = nt.nodes.new("ShaderNodeMapRange"); ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    # Generated 의 z 는 구 위쪽이 1, 아래쪽이 0. 지평선(0.5)을 아래로 두고 조금만 올라가도 어둡게
    nt.links.new(sep.outputs["Z"], mp.inputs["Value"])
    mp.inputs["From Min"].default_value = 0.0; mp.inputs["From Max"].default_value = 0.6
    nt.links.new(mp.outputs["Result"], ramp.inputs["Fac"])
    ramp.color_ramp.elements[0].color = (*srgb2lin(horizon), 1)
    ramp.color_ramp.elements[1].color = (*srgb2lin(zenith), 1)
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"]); bg.inputs["Strength"].default_value = strength
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def _sock(node, ident):
    for i in node.inputs:
        if i.identifier == ident:
            return i
    raise KeyError(ident)


def compositor_glow(sc, fog_color=(0.75, 0.15, 0.6), fog_mist=0.35, bloom=0.6, threshold=0.9, size=0.6, keep_sky=False):
    """렌더 뒤처리: 거리 안개(Mist) + 빛 번짐(Bloom).
    EEVEE 가 서버에 없어 Cycles 로 그리므로, 번짐·안개는 합성 단계에서 만든다(Blender 5.x 합성 노드).
    keep_sky=True: 안개는 건물·땅에만 씌우고 하늘은 원래 그라데이션을 둔다(하늘까지 안개색 한 가지로 덮이지 않게)."""
    sc.view_layers[0].use_pass_mist = True
    if keep_sky:
        sc.render.film_transparent = True
        sc.view_layers[0].use_pass_environment = True
    ng = bpy.data.node_groups.new("NVComp", "CompositorNodeTree"); sc.compositing_node_group = ng
    sc.render.compositor_device = "CPU"      # GPU 합성은 EGL 이 필요한데 이 서버에는 없다
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    N = ng.nodes
    rl = N.new("CompositorNodeRLayers")
    fogc = N.new("CompositorNodeRGB"); fogc.outputs[0].default_value = (*srgb2lin(fog_color), 1)
    mul = N.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = fog_mist
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MIX"
    gl = N.new("CompositorNodeGlare")
    gl.inputs["Type"].default_value = "Bloom"
    gl.inputs["Threshold"].default_value = threshold
    gl.inputs["Strength"].default_value = bloom
    gl.inputs["Size"].default_value = size
    out = N.new("NodeGroupOutput")
    L = ng.links.new
    R_ = lambda n: n.outputs["Result_Color"] if "Result_Color" in n.outputs else n.outputs[2]
    def rgbmix(fac, A, B, blend="MIX"):
        m_ = N.new("ShaderNodeMix"); m_.data_type = "RGBA"; m_.blend_type = blend
        for sock, v in (("Factor_Float", fac), ("A_Color", A), ("B_Color", B)):
            if isinstance(v, (int, float)):
                _sock(m_, sock).default_value = v
            elif isinstance(v, tuple):
                _sock(m_, sock).default_value = v
            else:
                L(v, _sock(m_, sock))
        return R_(m_)
    if not keep_sky:
        L(rl.outputs["Mist"], mul.inputs[0])
        L(mul.outputs[0], _sock(mix, "Factor_Float"))
        L(rl.outputs["Image"], _sock(mix, "A_Color"))
        L(fogc.outputs[0], _sock(mix, "B_Color"))
        res = R_(mix)
    else:
        # 하늘(투명한 곳) = 환경 그림, 건물·땅(불투명) = 안개 씌운 그림. 그림은 투명도가 곱해진(premultiplied) 값이라
        # 가장자리 한 줄이 어두워지지 않게 안개 세기를 투명도로 나누고, 안개색에도 투명도를 곱한 뒤 하늘(환경 그림)을 더한다.
        al = rl.outputs["Alpha"]
        mx = N.new("ShaderNodeMath"); mx.operation = "MAXIMUM"; L(al, mx.inputs[0]); mx.inputs[1].default_value = 0.001
        dv = N.new("ShaderNodeMath"); dv.operation = "DIVIDE"; dv.use_clamp = True; L(rl.outputs["Mist"], dv.inputs[0]); L(mx.outputs[0], dv.inputs[1])
        L(dv.outputs[0], mul.inputs[0])
        fog_a = rgbmix(al, (0, 0, 0, 1), fogc.outputs[0])                                  # 안개색 × 투명도
        geo = rgbmix(mul.outputs[0], rl.outputs["Image"], fog_a)                          # 건물·땅 + 안개
        env = rl.outputs["Environment"] if "Environment" in rl.outputs else rl.outputs["Env"]
        res = rgbmix(1.0, geo, env, "ADD")                                               # 환경 그림은 이미 하늘이 보이는 만큼만 담겨 있다
    L(res, gl.inputs["Image"])
    L(gl.outputs["Image"], out.inputs[0])
    return gl


def camera(name, loc, target, lens=28, roll=0.0):
    cam = bpy.data.cameras.new(name); cam.lens = lens; cam.clip_end = 6000
    ob = bpy.data.objects.new(name, cam); bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob


def set_mist(sc, start, depth, falloff="QUADRATIC"):
    """거리 안개 범위: start m 부터 start+depth m 까지 0→1. LINEAR 는 가까운 거리부터 고르게 흐려진다."""
    sc.world.mist_settings.start = start
    sc.world.mist_settings.depth = depth
    sc.world.mist_settings.falloff = falloff
