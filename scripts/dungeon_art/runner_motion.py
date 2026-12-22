"""러너 동작 12개(서 있기·걷기·달리기 + 싸움 9개). 뼈 이름은 언리얼 마네킹 식, 기본 자세는 시트의 서 있는 자세.
게임이 언제 무엇을 부르는지는 README 「러너 동작」 표, 재생은 web/dungeon/runner_anim.js.
축 약속(러너는 -Y 를 본다): X 축 음수 회전 = 매달린 팔다리를 앞으로, 몸통은 X 축 양수 = 앞으로 숙임."""
import math
import bpy
from mathutils import Vector, Matrix, Quaternion

SIDES = (("l", 1), ("r", -1))
FINGERS = ("index", "middle", "ring", "pinky", "thumb")
UPPER = ("spine_01", "spine_02", "spine_03", "neck_01", "Head") + tuple(
    f"{b}_{x}" for x in "lr" for b in ("clavicle", "upperarm", "lowerarm", "hand") + tuple(f"{g}_0{k}" for g in FINGERS for k in (1, 2, 3)))
UPPER_ONLY = ("shot", "wave", "trap", "guard", "hurt", "drink")        # 윗몸 뼈만 쓰는 동작(걸으면서 겹쳐 재생)
H = math.pi / 2


def ss(t):
    t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)


def pk(t, a, b):                                                       # a 에서 오르기 시작해 b 에서 정점, 1 에서 0
    return ss((t - a) / (b - a)) if t < b else 1 - ss((t - b) / (1 - b))


def make_actions(RIG, soles):
    """soles: {'l': [발바닥 점(미터, 기본 자세)…], 'r': …} — 디딘 발이 땅에 붙게 몸 높이를 맞추는 데 쓴다"""
    P = RIG.pose.bones; B = RIG.data.bones
    R0 = {b.name: b.matrix_local.to_3x3() for b in B}
    for pb in P: pb.rotation_mode = "QUATERNION"
    RIG.animation_data_create()

    def lq(name, q):                                                   # 기본 자세 기준 세계 축 회전 → 뼈 안의 회전
        return (R0[name].inverted() @ q.to_matrix() @ R0[name]).to_quaternion()

    def ax(axis, ang):
        return Quaternion({"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[axis] if isinstance(axis, str) else axis, ang)

    def rot(name, axis, ang):
        P[name].rotation_quaternion = lq(name, ax(axis, ang)) @ P[name].rotation_quaternion

    def move(name, v):
        P[name].location = R0[name].inverted() @ Vector(v)

    def clear():
        for pb in P: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

    TQ = {}                                                            # 기본 자세의 팔을 옆으로 곧게(T자) 펴는 회전
    for s, g in SIDES:
        d = (B["upperarm_" + s].tail_local - B["upperarm_" + s].head_local).normalized()
        TQ[s] = d.rotation_difference(Vector((g, 0, 0)))

    def set_arm(s, k, yaw, elev, bend, twist=0.0):
        """팔을 기본 자세에서 목표로 k(0~1)만큼. yaw=앞으로 돌린 각(π/2 정면), elev=음수 위/양수 아래, bend=팔꿈치 굽힘"""
        g = 1 if s == "l" else -1; k = max(0.0, min(1.0, k)); I = Quaternion()
        t = ax("X", elev) @ ax("Z", -g * yaw) @ ax("X", twist) @ TQ[s]
        P["upperarm_" + s].rotation_quaternion = I.slerp(lq("upperarm_" + s, t), k)
        hinge = TQ[s].inverted() @ Vector((0, 0, 1))
        P["lowerarm_" + s].rotation_quaternion = I.slerp(lq("lowerarm_" + s, ax(hinge, -g * bend)), k)

    def fist(s, k):                                                    # 손가락 말기
        g = 1 if s == "l" else -1
        for f in FINGERS[:4]:
            for j in (1, 2, 3): rot(f"{f}_0{j}_{s}", "Y", g * k * (.75 if j == 1 else .95))
        rot(f"thumb_02_{s}", "Y", g * k * .3)

    def ground(lift=0.0):                                              # 더 낮은 발바닥이 땅(0)에 닿게 골반을 올리고 내림
        bpy.context.view_layer.update()
        lo = min((P["foot_" + s].matrix @ B["foot_" + s].matrix_local.inverted() @ p).z for s in "lr" for p in soles[s])
        P["pelvis"].location = P["pelvis"].location + R0["pelvis"].inverted() @ Vector((0, 0, -lo + lift))

    def action(name, fn, n, only=None, loop=True):
        act = bpy.data.actions.new(name); act.use_fake_user = True; RIG.animation_data.action = act
        for f in range(n + 1):
            clear(); fn(2 * math.pi * (f % n) / n if loop else f / n)
            for pb in P:
                if only is None or pb.name in only:
                    pb.keyframe_insert("location", frame=f + 1); pb.keyframe_insert("rotation_quaternion", frame=f + 1)
        return act

    def straight(k=1.0):                                               # 시트 자세(왼다리를 옆으로 벌림)를 걷기용으로 모은다
        rot("thigh_l", "Y", .19 * k); rot("calf_l", "Y", .03 * k); rot("foot_l", "Y", -.2 * k)
        rot("thigh_r", "Y", -.03 * k); rot("foot_r", "Y", .03 * k)

    # ── 반복 동작 ──
    def idle(ph):
        b = math.sin(ph)
        rot("spine_02", "X", .012 * b); rot("spine_03", "X", .018 * b); rot("Head", "X", -.02 * b); rot("Head", "Z", .05 * math.sin(ph + .8))
        for s, g in SIDES:
            rot("upperarm_" + s, "Y", -g * .02 * b); rot("lowerarm_" + s, "X", -.05 - .02 * b)
        move("pelvis", (0, 0, -.002 + .002 * b))

    def gait(ph, leg, arm, knee, bend, lean, lift, twist):
        straight()
        for s, o in (("l", 0.0), ("r", math.pi)):
            g = 1 if s == "l" else -1; q = ph + o; f = math.sin(q); up = max(0.0, math.cos(q))      # f>0 앞, up>0 뒤→앞으로 옮기는 중
            rot("thigh_" + s, "X", -leg * f - .12 * knee * up + lean * .3)
            rot("calf_" + s, "X", knee * up ** 1.3 + .10 + .12 * knee * max(0, -f))
            rot("foot_" + s, "X", -.22 * f + .35 * leg * max(0, -f) + .25 * knee * up)
            rot("upperarm_" + s, "X", arm * f + .06); rot("upperarm_" + s, "Y", g * .10)
            rot("lowerarm_" + s, "X", -bend - .3 * arm * max(0, -f))
            if bend > .8: fist(s, .75)
        rot("pelvis", "X", lean); rot("pelvis", "Z", -twist * math.sin(ph)); rot("spine_02", "Z", twist * 1.2 * math.sin(ph)); rot("spine_03", "Z", twist * .9 * math.sin(ph))
        rot("Head", "Z", -twist * 1.0 * math.sin(ph)); rot("Head", "X", -lean * .7)
        ground(lift * abs(math.cos(ph)))

    # ── 한 번 재생하는 싸움 동작(0~1) ──
    def shot(t):                                                       # 기본 공격: 오른팔을 앞으로 뻗어 쏘고 반동
        k = ss(t / .22) * (1 - ss((t - .6) / .4)); rc = pk(t, .22, .34) if t > .22 else 0
        set_arm("r", k, H * 1.02, -.02 - .3 * rc, .08 + .25 * rc)
        rot("spine_03", "Z", .28 * k); rot("spine_02", "Z", .12 * k); rot("Head", "Z", -.3 * k); rot("spine_03", "X", -.05 * rc)

    def wave(t):                                                       # 파동: 두 손을 가슴에 모았다가 앞으로 밀어냄
        pull = ss(t / .3) * (1 - ss((t - .3) / .15)); push = ss((t - .3) / .15) * (1 - ss((t - .68) / .32)); k = min(1, pull + push)
        for s in "lr": set_arm(s, k, H * (.75 + .22 * push), .25 * pull - .05 * push, 1.9 * pull + .12)
        rot("spine_02", "X", -.12 * pull + .2 * push); rot("spine_03", "X", -.05 * pull + .1 * push); rot("Head", "X", -.18 * push)

    def trap(t):                                                       # 잔상: 한 손을 번쩍 들었다 바닥으로 내리침
        up = ss(t / .3) * (1 - ss((t - .34) / .14)); dn = ss((t - .34) / .14) * (1 - ss((t - .68) / .32))
        set_arm("r", min(1, up + dn), H * .95, -1.35 * up + .55 * dn, .35)
        rot("spine_01", "X", -.08 * up + .38 * dn); rot("spine_02", "X", -.08 * up + .3 * dn); rot("spine_03", "X", .15 * dn); rot("Head", "X", -.25 * dn)
        fist("r", .3 * dn)

    def guard(t):                                                      # 반격막: 두 팔을 가슴 앞에 엇갈려 막음
        k = ss(t / .2) * (1 - ss((t - .74) / .26))
        set_arm("l", k, H * .8, -.05, 1.75); set_arm("r", k, H * .72, -.3, 1.75)
        for s in "lr": fist(s, .8 * k)
        rot("spine_02", "X", .12 * k); rot("Head", "X", .1 * k)

    def hurt(t):                                                       # 맞기: 윗몸이 뒤로 젖혔다 돌아옴
        k = pk(t, 0, .28)
        rot("spine_01", "X", -.14 * k); rot("spine_02", "X", -.16 * k); rot("spine_03", "X", -.1 * k); rot("Head", "X", .22 * k); rot("spine_03", "Z", .15 * k)
        for s, g in SIDES: rot("upperarm_" + s, "Y", -g * .35 * k); rot("upperarm_" + s, "X", -.35 * k); rot("lowerarm_" + s, "X", -.5 * k)

    def drink(t):                                                      # 물약: 오른손을 입으로, 고개를 젖힘
        k = ss(t / .28) * (1 - ss((t - .74) / .26))
        set_arm("r", k, H * .72, .35, 2.25); fist("r", .6 * k); rot("Head", "X", -.26 * k); rot("spine_03", "X", -.05 * k)

    def sweep(t):                                                      # 휩쓸기: 팔을 벌리고 한 바퀴
        k = ss(t / .16) * (1 - ss((t - .84) / .16)); straight(.4 * k)
        for s, g in SIDES:
            rot("upperarm_" + s, "Y", -g * 1.15 * k); rot("lowerarm_" + s, "X", -.15 * k)
            rot("thigh_" + s, "X", -.45 * k); rot("calf_" + s, "X", .85 * k); rot("foot_" + s, "X", -.4 * k)
        rot("spine_02", "X", .15 * k); rot("pelvis", "Z", 2 * math.pi * ss((t - .06) / .84)); ground()

    def roll(t):                                                       # 구르기: 몸을 말아 앞으로 한 바퀴
        k = ss(t / .22) * (1 - ss((t - .8) / .2)); straight(k)
        for s, g in SIDES:
            rot("thigh_" + s, "X", -2.0 * k); rot("calf_" + s, "X", 2.2 * k)
            rot("upperarm_" + s, "X", -1.1 * k); rot("lowerarm_" + s, "X", -1.3 * k)
        rot("spine_01", "X", .3 * k); rot("spine_02", "X", .4 * k); rot("spine_03", "X", .35 * k); rot("Head", "X", .4 * k)
        rot("pelvis", "X", 2 * math.pi * ss((t - .04) / .88)); move("pelvis", (0, 0, -.52 * k))

    def down(t):                                                       # 쓰러짐: 무릎이 꺾이며 뒤로 눕는다(끝 자세 유지)
        a = ss(t / .45); b = ss((t - .25) / .6)
        for s, g in SIDES:
            rot("thigh_" + s, "X", -.75 * a * (1 - .75 * b)); rot("calf_" + s, "X", 1.2 * a * (1 - .7 * b)); rot("foot_" + s, "X", .35 * b)
            rot("upperarm_" + s, "Y", -g * .75 * b); rot("lowerarm_" + s, "X", -.3 * a)
        rot("spine_02", "X", .15 * a * (1 - b)); rot("Head", "X", .1 * a * (1 - b)); rot("Head", "Z", .35 * b)
        rot("pelvis", "X", -H * .985 * b); move("pelvis", (0, .12 * b, -.25 * a * (1 - b) - .86 * b))

    acts = [action("idle", idle, 48),
            action("walk", lambda p: gait(p, .42, .38, .75, .22, .03, 0, .07), 26),
            action("run", lambda p: gait(p, .82, .75, 1.45, 1.25, .2, .05, .12), 17)]
    for n, fn, k in (("shot", shot, 13), ("wave", wave, 19), ("trap", trap, 19), ("guard", guard, 19), ("hurt", hurt, 10), ("drink", drink, 31)):
        acts.append(action(n, fn, k, UPPER, False))
    for n, fn, k in (("sweep", sweep, 17), ("roll", roll, 15), ("down", down, 25)):
        acts.append(action(n, fn, k, None, False))
    clear()
    return {a.name: a for a in acts}


def strip_lower(path):
    """내보내기는 모든 동작에 모든 뼈를 싣는다 → 윗몸 동작에서 아랫몸 채널을 뺀다(안 빼면 걷는 다리를 덮는다)"""
    import json, struct
    raw = open(path, "rb").read(); n = struct.unpack("<I", raw[12:16])[0]; js = json.loads(raw[20:20 + n]); rest = raw[20 + n:]
    for a in js["animations"]:
        if a["name"] in UPPER_ONLY:
            a["channels"] = [c for c in a["channels"] if js["nodes"][c["target"]["node"]]["name"] in UPPER]
    b = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode(); b += b" " * (-len(b) % 4)
    open(path, "wb").write(raw[:8] + struct.pack("<I", 20 + len(b) + len(rest)) + struct.pack("<I", len(b)) + b"JSON" + b + rest)
