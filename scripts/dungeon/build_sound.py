"""던전 게임 소리 만들기 — 녹음·제작된 CC0 소리와 직접 만든 소리를 겹쳐 효과음 한 파일과 음악 한 파일로 굽는다.

존재 이유: 브라우저가 그 자리에서 계산한 소리는 파형 몇 개라 장난감 같았다
  (사용자 2026-12-23 "사운드도 조금 이펙트에 맞게 조금 더 보강해 … 상용 게임 수준으로").
  큰 게임처럼 소리마다 첫머리(딱)·몸통(묵직함)·결(속성)·꼬리를 따로 겹치고, 같은 소리도 여러 벌 만들어 되풀이가 티 나지 않게 한다.
바뀌는 정보: web/dungeon/assets/sound/{fx.mp3, fx.json, music.mp3}. 손으로 고치지 않고 이 파일을 다시 돌린다.
보안·개인정보: 해당 없음. 받은 묶음은 자료로만 읽는다(실행하지 않음). 출처와 허락은 web/dungeon/assets/sound/README.md.

쓰는 법: python -I scripts/dungeon/build_sound.py <CC0 묶음을 푼 폴더>
  폴더 안: sci-fi_sounds/Audio, kenney_interfaceSounds/Audio, swishes/swishes, coins_-_starninjas, cyber_runer_files/Cyber_runer_files
크기 맞추기: 소리마다 「가장 큰 0.05초의 세기」를 표의 dB 로 맞춘다 — 때리는 소리는 앞에, 발소리는 뒤에 들리게.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

R = 44100
ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / "web/dungeon/assets/sound"
SRC = Path(sys.argv[1]).resolve(); rng = np.random.default_rng(20261223)
DIR = {"sci": "sci-fi_sounds/Audio", "ui": "kenney_interfaceSounds/Audio", "sw": "swishes/swishes", "coin": "coins_-_starninjas"}
used, cache = set(), {}

# ── 재료 ──
def src(kind, name, rate=1.0, at=0.0, d=None):
    p = SRC / DIR[kind] / name
    if p not in cache:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-ac", "1", "-ar", str(R), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).astype(float); x /= np.abs(x).max() + 1e-9
        cache[p] = x[max(0, np.argmax(np.abs(x) > 0.02) - 20):] if kind in ("sw", "coin") else x   # 앞의 빈 곳을 잘라 누른 순간 바로 난다
    used.add(f"{kind}/{name}"); x = cache[p][int(at * R):]
    if d: x = x[:int(d * R * rate)]
    n = int(len(x) / rate); return np.interp(np.arange(n) * rate, np.arange(len(x)), x)
def T(d): return np.arange(int(d * R)) / R
def noise(d): return rng.uniform(-1, 1, int(d * R))
def sweep(f0, f1, d, k=1.0): t = T(d) / d; return f0 * (f1 / f0) ** (t ** k)
def tone(f, d, kind="sin", det=0.0):
    f = np.broadcast_to(np.asarray(f, float), (int(d * R),)); out = 0
    for c in ([-det, det] if det else [0]):
        fr = f * 2 ** (c / 1200); ph = np.cumsum(fr) / R + rng.uniform() * (kind != "sin"); p = ph % 1; dt = fr / R
        if kind == "sin": out = out + np.sin(2 * np.pi * ph)
        elif kind == "tri": out = out + 4 * np.abs(p - 0.5) - 1
        else:   # 톱니: 모서리를 다듬어(polyBLEP) 거친 잡음이 끼지 않게
            s = 2 * p - 1; a = p < dt; s[a] -= 2 * p[a] / dt[a] - (p[a] / dt[a]) ** 2 - 1; b = p > 1 - dt; q = (p[b] - 1) / dt[b]; s[b] -= q * q + 2 * q + 1; out = out + s
    return out / (2 if det else 1)
def svf(x, fc, q=0.7, mode="lp"):   # 움직이는 거르개
    fc = np.broadcast_to(np.asarray(fc, float), x.shape); g = np.tan(np.pi * np.minimum(fc, R * 0.45) / R).tolist(); k = 1 / q; a = b = 0.0; out = [0.0] * len(x); m = {"lp": 0, "bp": 1, "hp": 2}[mode]
    for i, v in enumerate(x.tolist()):
        gi = g[i]; h = 1 / (1 + gi * (gi + k)); v3 = v - b; v1 = h * a + h * gi * v3; v2 = b + gi * v1; a = 2 * v1 - a; b = 2 * v2 - b
        out[i] = v2 if m == 0 else k * v1 if m == 1 else v - k * v1 - v2
    return np.array(out)
lp = lambda x, f, q=0.7: svf(x, f, q, "lp"); hp = lambda x, f, q=0.7: svf(x, f, q, "hp"); bp = lambda x, f, q=1.0: svf(x, f, q, "bp")
def env(x, a=0.002, d=None, k=5.0):   # a 초에 올라 끝까지 사그라든다
    n = len(x); t = np.arange(n) / R; d = d or n / R; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-k * np.maximum(0, t - a) / d) * np.linspace(1, 0, n) ** .9; return x * e   # 끝이 뚝 끊기지 않게 0 까지 내려간다
def swell(x, p=2.0): return x * np.linspace(0, 1, len(x)) ** p
def drive(x, g): return np.tanh(x * g) / np.tanh(g)
def modal(f, d, parts=((1, 1, 1), (2.76, .5, .5), (5.4, .22, .3), (8.9, .1, .18))):   # 유리·쇠: 어긋난 배음이 저마다 다른 빠르기로 사그라든다
    return sum(pad(env(tone(min(f * r, 16000), d * max(.1, l)), .001, k=5.5) * w, int(d * R)) for r, w, l in parts)
def pad(x, n): return np.concatenate([x, np.zeros((max(0, n - len(x)),) + x.shape[1:])])[:n]
def mix(*L):   # (소리, 세기, 언제) 를 겹친다. 하나라도 두 귀용이면 두 귀로
    L = [(x, g, r[0] if r else 0) for x, g, *r in L]; n = max(len(x) + int(t * R) for x, _, t in L); st = any(x.ndim == 2 for x, *_ in L); o = np.zeros((n, 2) if st else n)
    for x, v, t in L: i = int(t * R); y = np.stack([x, x], 1) if st and x.ndim == 1 else x; o[i:i + len(y)] += y * v
    return o
def wide(x, ms=11, k=.8):   # 양쪽으로 펼치기: 한쪽을 조금 늦추고 높은 데만 다르게
    i = int(ms * R / 1000); a = np.concatenate([x, np.zeros(i)]); b = np.concatenate([np.zeros(i), x]); m = (a + b) * .5; return np.stack([m * (1 - k) + a * k, m * (1 - k) + b * k], 1)
def thump(f0=150, f1=42, d=.2, g=1.6): return env(drive(tone(sweep(f0, f1, d, .45), d), g), .001, k=5)   # 몸통: 낮게 떨어지는 한 방
def snap(f=3500, d=.025): return env(hp(noise(d), f), .0004, k=6)   # 첫머리: 딱
def crack(d=.09, f=1700, g=2.2):   # 갈라지는 소리: 「딱」 하고 앞이 서고 공기가 찢긴 꼬리가 남는다. 타격마다 넣는다
    # 왜: 재 보니 타격음의 500Hz 위쪽이 1~2% 뿐이라 이불 속에서 치는 것 같았다(녹음된 쇠·폭발 소리는 이 자리가 훨씬 많다)
    lo = bp(noise(d), sweep(f * .95, f * .5, d), .8); hi = lp(hp(noise(d), f * 1.6), 9000); return 1.5 * env(drive(lo / np.abs(lo).max(), g), .0004, k=4) + .55 * env(hi, .0004, k=6)   # 앞은 높은 결, 살은 500~2500Hz(이 자리가 비면 속이 빈 소리가 난다)
B3 = 246.94; PENTA = [0, 3, 5, 7, 10]; note = lambda n: B3 * 2 ** (((n // 5) * 12 + PENTA[n % 5]) / 12)   # 나단조 다섯 음 — 음악과 같은 조라 봉인이 이어지면 가락이 된다
v = lambda k=.06: rng.uniform(1 - k, 1 + k)

# ── 속성의 결: 스킬에도 타격에도 얹는다 ──
def zap(d=.22):   # 전기: 불규칙하게 튀는 불꽃 + 웅 하는 60Hz 배음
    x = np.zeros(int(d * R)); t = 0
    while t < d - .012: y = env(hp(noise(rng.uniform(.004, .012)), rng.uniform(2200, 6000), 1.4), .0003, k=4); i = int(t * R); x[i:i + len(y)] += y[:len(x) - i] * rng.uniform(.3, 1); t += rng.exponential(.012) + .003
    return env(x + .35 * bp(tone(120 * v(), d, "saw", 14), 1800, 1.2), .001, k=3)
def water(d=.3):   # 물: 낮게 첨벙 + 올라가는 방울들
    L = [(env(bp(noise(d), sweep(900, 380, d), .8), .006, k=6), .8)]
    for _ in range(6): f = rng.uniform(380, 1100); q = rng.uniform(.03, .07); L.append((env(tone(sweep(f, f * rng.uniform(1.5, 2.3), q), q), .003, k=4), rng.uniform(.15, .4), rng.uniform(0, d * .6)))
    return mix(*L)
def fire(d=.36):   # 열: 확 붙는 불길 + 타닥
    x = noise(d); x = lp(x, sweep(2600, 420, d), .8) * (1 + .5 * lp(noise(d), 28) * 9); y = np.zeros(len(x))
    for _ in range(9): i = rng.integers(0, len(x) - 300); y[i:i + 180] += env(hp(noise(180 / R + 1e-6)[:180], 2500), .0003) * rng.uniform(.3, .9)
    return env(x, .012, k=4) + y * .5
def virus(d=.26):   # 바이러스: 깨지는 자료 — 음이 계단으로 튀고 거칠게 깎인다
    n = int(d * R); st = int(.018 * R); f = np.repeat(rng.choice([220, 311, 466, 622, 933, 1245], n // st + 1), st)[:n]; x = np.tanh(2 * np.sin(2 * np.pi * np.cumsum(f / 2) / R)) * .4 + .55 * noise(d)
    x = np.repeat(x[::7], 7)[:n]; return env(lp(pad(x, n), sweep(3800, 900, d)), .001, k=3.5)
# ── 몹의 몸: 맞은 것이 무엇으로 되어 있는지 들린다(CBT-12 의 특성 넷). 속성의 결과 겹쳐도 갈리게 서로 다른 자리(쇠 = 낮은 울림, 회로 = 끊기는 떨림, 냉각 = 높은 김, 연결 = 되돌아오는 음)를 쓴다 ──
def steel(i): return mix((metal(i, .72), .8), (modal(rng.uniform(330, 460), .5, ((1, 1, 1), (1.52, .7, .8), (2.76, .5, .5), (4.1, .3, .3))), .55), (thump(170 * v(), 70, .08), .4))
def circuit(i):   # 피복이 벗겨진 전선: 접점이 붙었다 떨어지며 지직 끊긴다
    d = .26; t = T(d); gate = lp((np.sin(2 * np.pi * rng.uniform(26, 38) * t + rng.uniform(0, 6)) + .7 * np.sin(2 * np.pi * rng.uniform(61, 83) * t) > .15).astype(float), 900); return mix((env(bp(tone(rng.uniform(210, 260), d, "saw", 9), 1500, 1.1) * gate, .001, k=3), 1), *[(snap(4200 * v(.2), .01), .5, rng.uniform(0, d * .7)) for _ in range(5)], (env(tone(sweep(1900 * v(), 900, .05), .05, "tri"), .001), .25))
def coolant(i): return mix((env(src("ui", f"glass_00{i % 4 + 1}.ogg", 1.5 * v()), .001, k=4), .55), (env(bp(noise(.4), sweep(7600, 4200, .4), 1.3), .012, k=3), .7), *[(env(bp(noise(.01), rng.uniform(3000, 7000), 4), .0005), .5, rng.uniform(.02, .24)) for _ in range(7)], (env(tone(sweep(420, 260, .1), .1, "tri"), .002), .2))
def linked(i):   # 이어진 기계: 같은 신호가 왼쪽·오른쪽에서 되돌아온다
    f = note([5, 7, 8, 10][i % 4]) * 2; L = []
    for j in range(4): x = env(lp(tone(np.repeat([f, f * 1.5], int(.022 * R)), .044, "tri") , 5200), .001, k=2.5); p = [.5, .15, .85, .3][j]; L.append((np.stack([x * p, x * (1 - p)], 1) * 1.6, .8 * .62 ** j, j * .062))
    return mix(*L, (snap(2600, .012), .35))
BODY = {"쇠 몸": steel, "드러난 회로": circuit, "냉각 약함": coolant, "연결됨": linked}
ELEM = {"전기": zap, "물": water, "열": fire, "바이러스": virus}

# ── 효과음 표: 이름 → (벌 수, 세기 dB, 만드는 법) ──
def swish(i, r=1.0): return src("sw", f"swish-{[1, 3, 4, 7, 9, 6, 8, 5][i % 8]}.wav", r * v(.05))
def crunch(i, r=1.0, d=.4): return env(src("sci", f"explosionCrunch_00{i % 4}.ogg", r * v(.04), d=d), .001, k=3)
def metal(i, r=1.0): return src("sci", f"impactMetal_00{i % 5}.ogg", r * v(.05), d=.3)
def debris(d=.42, n=16, r=1.0):   # 부서진 조각: 쇠와 유리 부스러기가 양쪽으로 흩어지며 잦아든다. 짧은 진짜 녹음을 잘게 잘라 뿌린다
    L = []
    for j in range(n):
        t = d * (j / n) ** 1.5 + rng.uniform(0, .012); q = rng.uniform(1.1, 2.6) * r; k = int(rng.integers(0, 5))
        x = env(src("ui", f"glass_00{k + 1}.ogg", q, d=rng.uniform(.03, .1)) if j % 3 else src("sci", f"impactMetal_00{k}.ogg", q * 1.2, d=rng.uniform(.03, .09)), .0006, k=4); p = rng.uniform(.15, .85); L.append((np.stack([x * p, x * (1 - p)], 1) * 1.5, (1 - .75 * j / n) * rng.uniform(.5, 1), t))
    return mix(*L)
def shimmer(d, lo=6, hi=16, n=14): return mix(*[(wide(modal(note(int(rng.integers(lo, hi))) * 2, rng.uniform(.3, .7)), rng.uniform(4, 16)), rng.uniform(.1, .3), rng.uniform(0, d) ** 1.0) for _ in range(n)])
def chord(ns, d, cut0=5500, cut1=500, a=.006): return mix(*[(wide(env(lp(tone(note(n), d, "saw", 8), sweep(cut0, cut1, d)), a, k=3.2), 6 + 3 * i), len(ns) ** -.5) for i, n in enumerate(ns)])
def low(d=.9, f0=120, f1=26): return env(drive(tone(sweep(f0, f1, d, .4), d), 1.8), .002, k=4)

FX = {
    # 기본 공격: 팔 부품 계열마다 다르다
    "shot날": (4, -21, lambda i: mix((swish(i, 1.25), .9), (env(bp(noise(.2), sweep(7000 * v(), 1800, .2), 1.8), .012, k=3.5), .6), (env(tone(sweep(2900 * v(), 2300, .16), .16), .001), .07), (thump(180, 80, .07), .35))),
    "shot충격": (4, -20, lambda i: mix((thump(190 * v(), 60, .1), .7), (metal(i, 1.5), .6), (crack(.08, 1800), .6))),
    "shot사출": (4, -21, lambda i: mix((env(src("sci", f"laserSmall_00{[0, 2, 3, 0][i]}.ogg", 1.05 * v(), d=.16), .001, k=3), .7), (thump(210, 90, .06), .4), (crack(.06, 2600), .6), (snap(5000, .012), .5))),
    "shot장치": (4, -21, lambda i: mix((env(tone(sweep(740 * v(), 360, .11), .11, "tri"), .002), .6), (env(tone(1480, .05), .001), .2), (env(src("ui", "glitch_002.ogg"), .001), .4), (thump(170, 80, .07), .4))),
    # 스킬: 모양마다 다른 큰 움직임. 속성 결은 놀 때 따로 얹는다
    # 힘 단계(SKL-16)마다 겹이 는다 — 이름 끝 1: 움직임 하나만 가볍게 · 없음: 몸통까지 · 3: 밑에서 받치는 낮은 울림, 뒤따르는 둘째 움직임, 긴 꼬리. 크기(dB)는 거의 같게 둔다
    # 왜: 크게 트는 것은 세진 것이 아니라 시끄러운 것이다(사용자 2026-12-24 "사운드가 커지는 게 아니라 … 스킬에 맞게 조금 더 강해진 느낌이 들게")
    "cast둘레1": (3, -15.5, lambda i: mix((swish(i, 1.05), 1), (env(bp(noise(.24), sweep(900, 4200, .24), 1.4), .03, k=3.4), .6), (thump(190, 80, .08), .25))),
    "cast관통1": (3, -15.5, lambda i: mix((env(src("sci", f"laserSmall_00{[0, 2, 3][i]}.ogg", .72 * v(), d=.26), .001, k=3), .9), (env(bp(noise(.22), sweep(5200, 1200, .22), 1), .003, k=3.4), .7), (thump(210, 80, .1), .35))),
    "cast장판1": (2, -17, lambda i: mix((env(src("sci", f"forceField_00{[0, 2][i]}.ogg", 1.25), .004, k=2.4), .8), (modal(note(5), .4), .3, .04), (thump(170, 80, .1), .35))),
    "cast밀침1": (3, -15, lambda i: mix((thump(200 * v(), 52, .2, 2.2), .9), (crack(.12, 1500), .7), (env(lp(noise(.24), sweep(6000, 700, .24)), .003, k=3.6), .8))),
    "cast둘레3": (3, -13.5, lambda i: mix((FX["cast둘레"][2](i), 1), (low(.75, 130, 30), .75, .02), (swish(i + 2, .5), .8, .12), (wide(env(bp(noise(.5), sweep(3200, 380, .5), 1.1), .04, k=2.6), 15), .7, .16), (debris(.5, 12, .9), .5, .14), (chord([0, 4, 7], .9, 3200, 300, .03), .2, .1))),
    "cast관통3": (3, -13.5, lambda i: mix((FX["cast관통"][2](i), 1), (low(.8, 150, 28), .85), (env(src("sci", f"laserLarge_00{(i + 1) % 3}.ogg", .58), .004, k=2.4), .55, .05), (wide(env(bp(noise(.7), sweep(4200, 260, .7), .8), .01, k=2.6), 14), .8, .1), (debris(.55, 12, .8), .45, .16), (chord([0, 4, 7], .9, 3600, 300, .02), .2, .06))),
    "cast장판3": (2, -15, lambda i: mix((FX["cast장판"][2](i), 1), (low(.9, 110, 30), .8), (wide(env(bp(noise(.8), sweep(400, 2400, .8), .9), .12, k=2.2), 13), .6), (fire(.36), .3, .08), (modal(note(0), 1.1), .25, .1), (chord([0, 5, 7], 1.0, 2600, 400, .1), .22, .06))),
    "cast밀침3": (3, -12.5, lambda i: mix((FX["cast밀침"][2](i), 1), (low(1.0, 120, 24), .9, .03), (crunch(i + 1, .65, .8), .6, .08), (wide(env(lp(noise(.8), sweep(5200, 240, .8)), .006, k=3), 15), .7, .08), (debris(.7, 16, .7), .55, .1), (chord([0, 4, 7], 1.0, 3000, 260, .01), .2, .04))),
    # 이어치기: 관통·장판이 그 자리에서 터짐
    "echo": (4, -15.5, lambda i: mix((low(.42, 180 * v(.06), 36), .9), (crunch(i, 1.2, .36), .7), (crack(.14, 1400), .8), (wide(env(lp(noise(.32), sweep(7000, 600, .32)), .001, k=3.6), 11), .7), (debris(.32, 8), .45, .02))),
    # 기본 공격 마무리 한 방: 팔 계열마다. 끝 2 = 높은 단계
    "fin날": (3, -16.5, lambda i: mix((swish(i + 1, .8), 1), (env(bp(noise(.28), sweep(6200, 900, .28), 1.4), .006, k=3), .7), (metal(i, 1.7), .25), (thump(180, 60, .14), .5))),
    "fin날2": (3, -15.5, lambda i: mix((FX["fin날"][2](i), 1), (swish(i + 3, .55), .7, .05), (low(.45, 150, 38), .6), (env(tone(sweep(2600, 1500, .3), .3, "tri"), .004, k=4), .08), (debris(.26, 7, 1.3), .3, .05))),
    "fin충격": (3, -16, lambda i: mix((thump(210 * v(.06), 44, .24, 2.6), 1), (crunch(i, 1.3, .3), .6), (metal(i, .9), .4), (crack(.13, 1300), .8))),
    "fin충격2": (3, -14.5, lambda i: mix((FX["fin충격"][2](i), 1), (low(.6, 130, 28), .9, .01), (debris(.46, 14, .8), .6, .03), (wide(env(lp(noise(.4), sweep(4200, 300, .4)), .002, k=3.4), 12), .6))),
    "fin사출": (3, -16.5, lambda i: mix(*[(env(src("sci", f"laserSmall_00{[0, 2, 3][(i + j) % 3]}.ogg", (.9 + .12 * j) * v(), d=.16), .001, k=3), .6, j * .022) for j in range(3)], (thump(200, 70, .12), .6), (crack(.1, 2000), .6))),
    "fin사출2": (3, -15.5, lambda i: mix((FX["fin사출"][2](i), 1), (env(src("sci", f"laserLarge_00{i}.ogg", 1.1), .001, k=3), .5), (low(.4, 160, 40), .6), (wide(env(hp(noise(.3), 2400), .004, k=3.4), 12), .35))),
    "fin장치": (3, -16.5, lambda i: mix((zap(.24), .9), (env(tone(sweep(900 * v(), 320, .16), .16, "tri"), .002), .4), (modal(note(8), .35), .25, .03), (thump(170, 60, .12), .5))),
    "fin장치2": (3, -15.5, lambda i: mix((FX["fin장치"][2](i), 1), (zap(.3), .7, .06), (zap(.2), .5, .13), (low(.45, 140, 38), .6), (modal(note(12), .5), .22, .08))),
    "shotUp": (4, -24, lambda i: mix((thump(150 * v(.08), 46, .13, 2.2), 1), (crack(.07, 1500), .4))),   # 3단계부터 기본 공격 밑에 받치는 낮은 몸통
    # 기본 공격이 달아오른 순간. 단계마다 한 음씩 높다(음악과 같은 조)
    "warm": (4, -16, lambda i: mix((swell(bp(noise(.22), sweep(500, 4200, .22), 1.6), 1.4), .5), (modal(note([0, 2, 4, 7][i]) * 2, .7), .5, .18), (modal(note([4, 7, 9, 12][i]) * 2, .7), .35, .25), (thump(150, 50, .2), .7, .18))),
    "cast둘레": (3, -14, lambda i: mix((wide(env(bp(noise(.42), np.concatenate([sweep(420, 3600, .16), sweep(3600, 500, .26)]), 1.3), .05, k=2.6), 14), 1), (swish(i, .62), .9), (swish(i + 3, .8), .6, .07), (swish(i + 1, 1), .8, .15), (wide(env(hp(noise(.34), sweep(1800, 5200, .34)), .09, k=2.6), 13), .5), (thump(170, 48, .26), .55), (env(tone(sweep(1500, 620, .3), .3, "tri"), .02), .07))),
    "cast관통": (3, -14, lambda i: mix((env(src("sci", f"laserLarge_00{i}.ogg", .82 * v()), .001, k=2.6), .9), (wide(env(bp(noise(.4), sweep(6800, 500, .4), .8), .004, k=2.4), 9), 1.3), (thump(180, 40, .32), .6), (crack(.2, 1600), .8))),
    "cast장판": (2, -16, lambda i: mix((src("sci", f"forceField_00{[0, 2][i]}.ogg", .9), .8), (wide(env(lp(tone(note(0) / 2, .7, "saw", 12), sweep(300, 2600, .7)), .15, k=2.2), 10), .5), (modal(note(5), .7), .25, .06), (modal(note(8), .7), .22, .15), (thump(130, 45, .24), .7))),
    "cast밀침": (3, -13, lambda i: mix((low(.6, 160, 28), 1), (crunch(i, .85, .6), .8), (crack(.26, 1000, 3), 1), (wide(env(lp(noise(.5), sweep(9000, 400, .5)), .004, k=3), 12), 1), (debris(.4, 9, .8), .4, .03), (src("sci", "forceField_004.ogg", 1.3), .3))),
    "cast한 명": (3, -16, lambda i: mix((swish(i, 1.0), .8), (metal(i, 1.2), .6), (thump(190, 55, .16), .7), (crack(.14, 1800), .8))),
    "ult": (2, -8.5, lambda i: mix((wide(swell(bp(noise(.28), sweep(300, 6500, .28), 1.6), 1.6), 12), .7), (low(1.3, 150, 24), 1.1, .26), (crunch(3, .7, 1.4), .8, .26), (src("sci", "lowFrequency_explosion_001.ogg", .9), .7, .22), (chord([0, 2, 5, 9], 1.2), .5, .26), (wide(env(lp(noise(1), sweep(8000, 180, 1)), .003, k=3.6), 13), .6, .26), (shimmer(.7), .25, .4))),
    # 가두기(SKL-17): 0.6초 동안 빛줄이 조여들며 차오른다 → 한꺼번에 터진다. 벌 셋 = 적게·여럿·많이 가둠
    "penClose": (3, -14, lambda i: mix((snap(3200, .02), .5), (wide(modal(note([3, 5, 7][i]) * 2, .6), 8), .4), (wide(swell(bp(noise(.6), sweep(420, 6200, .6), 1.7), 2.0), 13), .8), (wide(swell(lp(tone(sweep(note(0) / 2, note([3, 5, 7][i]), .6, 1.5), .6, "saw", 12), sweep(300, 4200, .6)), 1.6), 10), .55), *[(env(src("ui", "click_005.ogg"), .0005), .25 + j * .05, .56 * (1 - (1 - j / (5 + 3 * i)) ** 1.8)) for j in range(5 + 3 * i)])),
    "penBurst": (3, -9, lambda i: mix((low(.8 + .3 * i, 170, 24), 1.1), (crunch(i, .95 - .1 * i, .7 + .3 * i), .8), (crack(.28, 1000, 3), 1.1), (wide(env(lp(noise(.6 + .2 * i), sweep(9000, 260, .6 + .2 * i)), .001, k=3.2), 14), .9), (debris(.5 + .2 * i, 10 + 8 * i, .8), .55, .04), (chord([[0, 4], [0, 4, 7], [0, 4, 7, 12]][i], .8 + .3 * i, 4200, 360), .35 + .1 * i, .02), *([(src("sci", "lowFrequency_explosion_001.ogg"), .5), (shimmer(.7), .3, .15)] if i == 2 else []))),
    # 맞았을 때: 보통 / 잘 듣는 속성 / 덜 듣는 속성 / 빈틈
    "hit": (6, -18, lambda i: mix((thump(230 * v(.1), 62, .12, 2.4), .75), (metal(i, 1.35), .7), (crack(.1, 1500 * v(.15)), .8), (snap(4200, .012), .6), (debris(.14, 4, 1.2), .3, .012))),
    # 스킬이 몰린 몹에 꽂히는 순간(한 번 쓸 때 한 번). 큰 소리는 드물게, 작은 소리는 더 작게 — 그래야 큰 것이 크게 들린다(본뜬 것: 패스 오브 엑자일 2 소리 담당의 글)
    "smash": (4, -10.5, lambda i: mix((low(.55, 190 * v(.06), 32), 1.1), (thump(300 * v(.06), 60, .14, 3), .7), (crunch(i, 1.05, .5), .8), (crack(.24, 1100, 3), 1.25), (wide(env(lp(noise(.5), sweep(9000, 500, .5)), .001, k=3.4), 12), .9), (debris(.4, 12, .9), .55, .03))),
    "hitUp": (4, -13, lambda i: mix((thump(230 * v(.08), 46, .2, 2.2), .85), (crunch(i % 3, 1.5, .26), .65), (metal(i, .95), .6), (crack(.17, 1300), 1), (snap(2800, .02), .7), (debris(.24, 7), .4, .015), (modal(note(10 + i % 3), .35), .28, .012))),
    "hitDown": (4, -21, lambda i: mix((lp(metal(i, .8), 700), .9), (env(lp(noise(.08), 500), .002), .5), (env(tone(sweep(240 * v(), 190, .08), .08, "tri"), .002), .35))),
    "open": (3, -12, lambda i: mix((thump(260, 40, .28, 2.6), .9), (crunch(i, 1.15, .4), .8), (crack(.22, 1100, 3), 1.2), (debris(.32, 10), .5, .02), (env(src("ui", "glass_004.ogg", 1.1 * v()), .001, k=3), .35, .01))),
    **{f"el{k}": (8, -20, (lambda g: lambda i: g())(g)) for k, g in ELEM.items()},
    **{f"bd{k}": (4, -22, g) for k, g in BODY.items()},
    "chain": (4, -19, lambda i: mix((zap(.16), 1), (env(tone(sweep(2400 * v(.2), 700, .09), .09, "saw"), .001), .14))),
    "weak": (3, -17, lambda i: mix((env(lp(tone(sweep(620 * v(), 130, .3), .3, "saw", 16), sweep(3600, 260, .3)), .002, k=3), .6), (env(src("ui", "glass_004.ogg", .8 * v()), .001, k=3), .5), (thump(130, 50, .16), .6))),
    # 봉인: 나단조 다섯 음. 이어서 할수록 한 계단씩 올라간다
    # 몸이 부서지는 소리(break)가 앞이고 가락(seal)은 뒤에 옅게 묻는다. 전에는 봉인마다 유리 종이 울려 장난감 같았다
    "break": (6, -13.5, lambda i: mix((thump(210 * v(.12), 40, .24, 2.8), .85), (crunch(i % 3, 1.25 * v(.08), .34), .8), (metal(i, .8), .5), (crack(.16, 1500), .9), (wide(env(lp(noise(.34), sweep(8000, 700, .34)), .001, k=3.6), 11), .6), (debris(.46, 18), 1.2, .012))),
    "seal": (10, -26, lambda i: mix((wide(modal(note(3 + i), .6), 5), .8), (env(bp(noise(.12), sweep(1100, 6000, .12), 2), .01, k=3), .2))),
    "sealBig": (1, -10, lambda i: mix((low(.9), 1), (crunch(1, .8, 1.3), .6), (wide(modal(note(5), 1.4), 9), .5, .03), (wide(modal(note(8), 1.4), 13), .45, .1), (wide(modal(note(10), 1.6), 7), .45, .17), (shimmer(.6), .4, .2))),
    # 러너
    "hurt": (4, -13, lambda i: mix((thump(150 * v(), 36, .28, 2.4), .9), (crunch(i % 3, 1.1, .25), .6), (crack(.12, 900), .7), (env(lp(noise(.16), sweep(2600, 250, .16)), .002, k=4), .7), (env(src("ui", "error_007.ogg", .8), .001), .35))),
    "heart": (1, -17, lambda i: mix((thump(72, 40, .16, 1.4), 1), (thump(64, 36, .2, 1.4), .75, .21))),
    "dead": (1, -9, lambda i: mix((low(1.8, 130, 22), 1), (wide(env(lp(tone(sweep(note(0), note(0) / 6, 1.8), 1.8, "saw", 22), sweep(2600, 90, 1.8)), .004, k=2.4), 14), .7), (crunch(3, .6, 1.6), .6), (wide(env(virus(.5), .01), 9), .25, .1))),
    "roll": (3, -20, lambda i: mix((swish(i + 1, .55), 1), (env(bp(noise(.3), np.concatenate([sweep(400, 1700, .1), sweep(1700, 300, .2)]), 1.1), .04, k=3), .6), (thump(95, 48, .1), .5, .2), (env(lp(noise(.12), 900), .02), .35, .19))),
    "dodge": (2, -15, lambda i: mix((wide(env(bp(noise(.34), sweep(5200, 700, .34), 2.2), .01, k=3), 15), .8), (swish(i, .8), .7), (modal(note(10 + i * 2), .5), .3, .02))),
    "flask": (2, -18, lambda i: mix((env(src("ui", "drop_004.ogg", 1.1), .001), .5), *[(env(tone(sweep(260 + 60 * j, 560 + 90 * j, .07), .07), .006, k=3), .5, .03 + j * .06) for j in range(4)], (wide(env(tone([note(5), note(7)][i], .5), .08, k=3), 8), .3, .18), (shimmer(.25, 8, 14, 5), .35, .22))),
    # 발소리: 젖은 길 / 건물 안 바닥. 아주 작게
    "stepWet": (6, -32, lambda i: mix((thump(120 * v(.1), 62, .05), .7), (env(bp(noise(.07), 1500 * v(.2), .7), .002, k=5), .6), (env(tone(sweep(700 * v(.3), 1500, .03), .03), .002), .12, .025), (env(hp(noise(.05), 5000), .008, k=4), .25, .015))),
    "stepIn": (6, -31, lambda i: mix((thump(150 * v(.1), 75, .045), .8), (env(bp(noise(.035), 2200 * v(.2), 1), .0006, k=6), .5), (lp(metal(i, 1.7), 1800), .16))),
    # 몹: 예고(피하라) / 내지름 / 쏨 / 바닥이 터짐 / 무리가 들어옴 / 엘리트 / 보스
    "warn": (3, -18, lambda i: mix((swell(lp(tone(sweep(150 * v(), 420, .34), .34, "saw", 18), sweep(500, 2600, .34), 2), 1.3), .7), (swell(bp(noise(.34), sweep(600, 3400, .34), 2), 2), .5), (snap(3000, .012), .35, .335))),
    # 몹마다 제 목소리(CBT-14): 보지 않고도 무엇이 어디서 무엇을 하려는지 안다. 길이는 규칙의 예고 시간(겨눔 0.7초, 돌진·내려치기 1초)에 맞춘다
    "aim": (3, -24, lambda i: mix((swell(lp(tone(sweep(540 * v(), 1900, .66, 1.6) * (1 + .012 * np.sin(2 * np.pi * sweep(7, 26, .66) * T(.66))), .66, "saw", 7), sweep(900, 5200, .66)), 1.5), .5), (swell(env(bp(noise(.66), sweep(1500, 6000, .66), 3), .1, k=.5), 2), .5), (snap(5200, .012), .4, .65))),   # 원거리: 가늘게 차오르는 충전
    "rev": (2, -21, lambda i: mix((swell(drive(lp(tone(sweep(46 * v(), 118, .96, 1.5), .96, "saw", 20) * (1 + .45 * np.sin(2 * np.pi * sweep(11, 34, .96) * T(.96))), sweep(260, 1500, .96)), 2.2), .8), 1), (swell(bp(noise(.96), sweep(300, 2100, .96), 1.4), 2), .4), (lp(metal(i, .7), 1600), .5))),   # 돌진: 굵게 돌아가는 엔진
    "ram": (3, -17, lambda i: mix((low(.5, 150, 34), .9), (env(bp(noise(.42), sweep(3200, 240, .42), .9), .008, k=2.6), .9), (swish(i, .42), .8), (crunch(i, 1.2, .2), .35))),
    "slamUp": (1, -18, lambda i: mix((wide(swell(lp(tone(sweep(note(0) / 4, note(0) / 2, .97, 2), .97, "saw", 26), sweep(180, 2100, .97), 1.4), 1.2), 12), .9), (wide(swell(bp(noise(.97), sweep(200, 2600, .97), 1.4), 2.4), 14), .6), (metal(1, .45), .5))),   # 엘리트: 낮은 나팔이 올라간다
    "dive": (3, -23, lambda i: mix((env(bp(noise(.26), np.concatenate([sweep(700, 3400, .1), sweep(3400, 900, .16)]), 1.8), .05, k=2.4), .8), (swish(i + 2, .72), .7), (env(tone(sweep(980 * v(), 420, .18), .18, "tri"), .02), .16))),   # 추격: 옆에서 덮쳐 온다
    "skit": (4, -30, lambda i: mix(*[(env(bp(noise(.018), rng.uniform(1800, 4600), 3), .001, k=4), rng.uniform(.4, 1), .034 * j + rng.uniform(0, .012)) for j in range(7)], (env(tone(sweep(900 * v(.15), 1500, .2), .2, "tri"), .03), .06))),   # 무리: 자잘하게 타닥거린다
    # 공격마다 다른 소리(RSH-11): 떼를 부르는 떨림(0.9초) / 떨어지는 휘파람(1.2초) / 발에 힘을 모으는 울림(1.1초) / 할퀴는 세 줄 / 바닥을 타고 퍼지는 고리
    "call": (2, -20, lambda i: mix((wide(swell(lp(tone(sweep(note(1) / 2 * v(), note(3 + i), .9, 1.4) * (1 + .05 * np.sin(2 * np.pi * sweep(9, 30, .9) * T(.9))), .9, "saw", 22), sweep(400, 3600, .9)), 1.4), 13), .8), *[(env(bp(noise(.02), rng.uniform(1600, 4200), 3), .001, k=4), .35 + .05 * j, .09 * j ** .93) for j in range(9)], (snap(3000, .014), .4, .89))),
    "drop": (2, -22, lambda i: mix(*[(wide(env(lp(tone(sweep(2100 * v(), 620, .42), .42, "tri", 6), 4200), .05, k=1.6), 9), .6, .4 * j) for j in range(3)], (swell(bp(noise(1.2), sweep(3000, 700, 1.2), 2), 1.4), .3))),
    "stomp": (2, -18, lambda i: mix((swell(drive(tone(sweep(34, 92 * v(), 1.1, 1.6), 1.1, "saw", 16), 2) * (1 + .5 * np.sin(2 * np.pi * sweep(5, 22, 1.1) * T(1.1))), 1.4), .55), (lp(metal(i, .5), 900), .7), (lp(metal(i + 1, .5), 900), .7, .5), (swell(bp(noise(1.1), sweep(200, 1400, 1.1), 1.4), 2.4), .4))),
    "claw": (3, -16, lambda i: mix(*[(swish(i + j, 1.05 - .08 * j), .8, .045 * j) for j in range(3)], (crack(.12, 2200, 2.4), .6, .05), (env(hp(noise(.2), sweep(6000, 2400, .2)), .002, k=4), .4, .04))),
    "quake": (2, -12, lambda i: mix((low(1.0, 110, 24), 1), (crunch(i, .75, 1), .7), (wide(env(bp(noise(.8), sweep(260, 2600, .8), 1.1), .02, k=2.2), 15), .8), (debris(.8, 16, .8), .5, .08))),
    "dash": (3, -17, lambda i: mix((env(bp(noise(.3), sweep(2400, 260, .3), 1), .01, k=3), .9), (swish(i, .5), .8), (thump(140, 50, .2), .6))),
    "mshot": (3, -20, lambda i: mix((env(src("sci", f"laserRetro_00{[0, 1, 4][i]}.ogg", .7 * v(), d=.2), .001, k=3), .6), (thump(170, 70, .1), .6))),
    "boom": (3, -13, lambda i: mix((crunch(i, .9, 1.1), 1), (low(.9, 130, 30), .8), (crack(.3, 900, 3), .9), (wide(env(lp(noise(.8), sweep(8000, 300, .8)), .003, k=3.2), 12), .9), (debris(.6, 14, .7), .5, .05))),
    "pack": (3, -18, lambda i: mix((src("sci", f"doorOpen_00{i}.ogg", .55), .3), (thump(90, 38, .4), .8), (metal([1, 2, 0][i], .6), .8, .02), (env(lp(tone(58, .5, "saw", 14), sweep(700, 120, .5)), .03, k=3), .5))),
    "elite": (1, -12, lambda i: mix((low(1.2, 95, 30), 1), (wide(env(lp(tone(note(0) / 4, 1.3, "saw", 20), sweep(200, 1900, 1.3), 1.6), .3, k=2), 12), .8), (metal(1, .5), .6), (wide(env(lp(tone(note(1) / 2, 1.1, "saw", 9), 1600), .2, k=2.6), 9), .3, .1))),
    "surge": (1, -12, lambda i: mix(*[(wide(env(lp(tone(note(0) / 2 * (1 if j % 2 else 1.06), .5, "saw", 16), sweep(500, 2400, .5)), .06, k=2), 10), .55, j * .62) for j in range(3)], (wide(swell(bp(noise(1.95), sweep(160, 4200, 1.95), 1.2), 2.6), 14), .8), (wide(swell(lp(tone(sweep(41, 123, 1.95), 1.95, "saw", 18), sweep(160, 1800, 1.95)), 1.8), 11), .7), (low(1, 120, 26), 1.1, 1.97), (crunch(1, .75, .9), .7, 1.97), (crack(.25, 900, 3), .8, 1.97))),   # 사방 몰이: 경보 세 번이 차올라 2초 뒤 꽂힌다(rsh.surge_warn 과 길이가 같다)
    "boss": (1, -10, lambda i: mix((wide(swell(bp(noise(.7), sweep(180, 3200, .7), 1.2), 2), 14), .5), (low(1.6, 100, 24), 1.1, .68), (crunch(3, .6, 1.6), .6, .68), *[(wide(env(lp(tone(f, 2, "saw", 10), sweep(2200, 120, 2)), .02, k=2.4), 8 + j * 4), .4, .68) for j, f in enumerate((61.7, 92.5, 123.5))], (metal(1, .45), .6, .68))),
    # 줍기·장비
    "dropLow": (3, -25, lambda i: mix((src("ui", f"drop_00{i + 1}.ogg", v()), .8), (thump(160, 90, .05), .4))),
    "loot": (2, -17, lambda i: mix((modal(note(8), .5), .6), (modal(note(10), .7), .6, .08), (env(src("ui", "drop_002.ogg"), .001), .3), (shimmer(.2, 10, 16, 4), .35, .1))),
    "rare": (2, -12, lambda i: mix((low(.5, 110, 40), .5), *[(wide(modal(note(n), 1.1), 5 + j * 4), .55, j * .075) for j, n in enumerate(([10, 12, 13, 15] if i == 0 else [8, 10, 13, 17]))], (shimmer(.6, 12, 20, 12), .5, .25), (chord([5, 8, 10], 1, 3500, 500, .08), .25, .1))),
    "coin": (6, -19, lambda i: mix((env(src("coin", f"coin.{[1, 2, 4, 7, 8, 9][i]}.ogg", .8 * v(.04)), .0005, k=2.5), .55), (modal(note(13 + i % 2), .25), .25))),
    "pickup": (3, -18, lambda i: mix((env(src("ui", f"select_00{3 + i}.ogg", .9), .001, k=3), .5), (modal(note(8 + i), .3), .4, .03), (env(bp(noise(.09), sweep(900, 3600, .09), 2), .01), .3))),
    # 카드·성장
    "deal": (3, -18, lambda i: mix((swish(i, .8), .8), (env(src("ui", f"scratch_00{i + 1}.ogg"), .002, k=3), .2), (modal(note(5 + i * 2), .5), .4, .1))),
    "cardMove": (2, -24, lambda i: mix((env(src("ui", f"select_00{1 + i}.ogg"), .0005), .7), (swish(i + 2, 1.3), .4))),
    "pick": (1, -13, lambda i: mix((wide(swell(bp(noise(.42), sweep(350, 7000, .42), 1.5), 2), 13), .7), *[(wide(modal(note(n), .8), 6), .4, j * .05) for j, n in enumerate((5, 7, 10, 12))])),
    "grow": (1, -10, lambda i: mix((low(.9, 140, 26), 1), (crunch(1, 1, .8), .4), (chord([0, 2, 5, 7], 1.1), .7), (wide(env(lp(noise(.6), sweep(8000, 220, .6)), .003, k=3.5), 12), .5), (shimmer(.6), .35, .1))),
    "levelUp": (1, -14, lambda i: mix(*[(wide(modal(note(n), .9), 7), .5, j * .08) for j, n in enumerate((5, 8, 10))], (chord([5, 8, 10], .9, 3000, 500, .05), .35))),
    "fanfare": (1, -10, lambda i: mix((low(1, 120, 28), .8), *[(chord(c, d, 6000, 900), .7, t) for c, d, t in (([0, 2, 5], .3, 0), ([2, 5, 8], .3, .16), ([5, 7, 10, 12], 1.6, .32))], (low(1, 110, 26), .8, .32), (shimmer(1, 10, 20, 20), .5, .4))),
    "bell": (1, -9, lambda i: mix((low(1.4, 110, 24), 1), (crunch(3, .7, 1.4), .4), *[(wide(modal(note(n), 2.2), 6 + 4 * j), .6, j * .1) for j, n in enumerate((3, 5, 8, 10, 13))], (chord([0, 2, 5, 10], 2, 5000, 400), .5, .02), (shimmer(1.2, 10, 20, 18), .4, .5))),
    # 보상 상자
    "land": (1, -9, lambda i: mix((low(1.3, 110, 24), 1.1), (metal(1, .6), .9), (metal(3, .8), .5), (crunch(3, .9, 1.2), .6), (wide(env(lp(noise(.8), sweep(3000, 140, .8)), .003), 10), .5))),
    "charge": (1, -13, lambda i: mix((wide(swell(lp(tone(sweep(61.7, 493.9, .82), .82, "saw", 14), sweep(300, 6500, .82)), 1.5), 10), .7), (wide(swell(bp(noise(.82), sweep(280, 8000, .82), 1.6), 2.2), 14), .7), *[(env(src("ui", "click_005.ogg"), .0005), .3 + j * .05, .8 * (1 - (1 - j / 10) ** 1.8)) for j in range(10)])),
    "burst": (3, -7.5, lambda i: mix((low(1.5, 150, 22), 1.1), (crunch(3, .75, 1.6), .7), (src("sci", "lowFrequency_explosion_001.ogg"), .5), (snap(2200, .04), .5), (wide(env(lp(noise(1), sweep(9000, 200, 1)), .002, k=3.2), 14), .7), (chord([[0, 2, 5], [0, 2, 5, 7, 10], [0, 2, 5, 7, 10, 12, 15]][i], 1.8, 7000, 500), .8, .02), (shimmer(1.1, 8, 20, 12 + i * 10), .5, .12))),
    "slam": (1, -10, lambda i: mix((low(.7, 130, 28), 1), (metal(3, .8), .5), (chord([0, 2, 5, 10], .9, 5000, 600), .6), (snap(2500), .4))),
    "token": (4, -15, lambda i: mix((thump(170, 58, .14), .8), (env(src("coin", f"coin.{[4, 7, 8, 9][i]}.ogg", .8), .0005, k=2.5), .35), *[(modal(note(5 + i * 2 + j * 2), .4), .4, j * .045) for j in range(3)])),
    "stamp": (2, -12, lambda i: mix((thump(220, 42, .2, 2.4), 1), (metal(i, .9), .7), (snap(1800, .025), .6), (modal(note(13), .7), .3, .04))),
    "prize": (3, -9, lambda i: mix((low(1, 120, 26), 1), (chord([[5, 7, 10], [5, 7, 10, 12], [5, 8, 10, 13, 15]][i], 1.4, 6000, 800), .8), *[(wide(modal(note(n), 1.4), 6), .4, j * .07) for j, n in enumerate([[10, 12, 13], [10, 12, 13, 15], [10, 13, 15, 17, 20]][i])], (shimmer(.9, 10, 20, 8 + i * 8), .5, .2))),
    "merge": (1, -13, lambda i: mix((wide(swell(bp(noise(.3), sweep(500, 5000, .3), 2), 2), 10), .6), (metal(0, 1.1), .7, .29), (thump(190, 45, .25), .9, .29), *[(modal(note(n), .7), .4, .3 + j * .06) for j, n in enumerate((8, 10, 13))])),
    # 창·단추
    "ui": (3, -28, lambda i: mix((src("ui", f"click_00{i + 1}.ogg", d=.03), .8), (env(tone([1480, 1560, 1400][i], .03), .001), .15))),
    "ok": (1, -22, lambda i: mix((env(src("ui", "select_002.ogg"), .0005), .5), (env(tone(note(5), .1, "tri"), .002), .4), (modal(note(10), .3), .4, .05))),
    "open창": (1, -24, lambda i: mix((env(bp(noise(.14), sweep(700, 3200, .14), 1.4), .03, k=3), .8), (env(src("ui", "maximize_006.ogg", 1.8), .002), .3))),
    "close창": (1, -25, lambda i: mix((env(bp(noise(.13), sweep(2800, 600, .13), 1.4), .01, k=3), .8), (env(src("ui", "minimize_006.ogg", 1.8), .002), .3))),
    "no": (1, -20, lambda i: mix((env(src("ui", "error_004.ogg", .7), .001), .5), (env(lp(tone(150, .09, "saw", 10), 800), .002), .6), (env(lp(tone(126, .12, "saw", 10), 700), .002), .6, .1))),
    "equip": (2, -17, lambda i: mix((metal([0, 3][i], 1.4), .7), (env(src("ui", f"switch_00{[2, 4][i]}.ogg", 1.1, d=.2), .001, k=3), .5), (snap(3800, .014), .3))),
    "plug": (2, -17, lambda i: mix((env(src("ui", f"toggle_00{i + 1}.ogg"), .001), .6), (metal(4, 1.6), .5), (env(tone(sweep(420, 840, .12), .12, "tri"), .01), .3, .03))),
    "count": (1, -27, lambda i: env(src("ui", "tick_002.ogg"), .0005)),
    "tick": (2, -18, lambda i: mix((modal([note(10), note(13)][i], .22), .7), (snap(5000, .01), .3), (thump(180, 90, .05), .4))),
}
LOOP = {   # 이음매 없이 도는 배경: 끝을 머리와 겹쳐 녹인다
    "city": (18, -41), "room": (12, -43),
    "crowd": (8, -33), "grill": (5, -35), "hum": (3, -37),   # 곁의 소리: 다가가면 그쪽에서 들린다(sfx.js around)
}
def ringed(x, d, f): m, k = int(d * R), int(f * R); a = np.sin(np.linspace(0, np.pi / 2, k)).reshape(-1, *[1] * (x.ndim - 1)); y = x[:m].copy(); y[:k] = x[:k] * a + x[m:m + k] * a[::-1]; return y
def crowd(d):   # 웅성거림: 스물두 사람이 저마다 다른 높이와 빠르기로 말한다. 낱말은 들리지 않게 입 모양(거르개 둘)만 흉내 내고 멀리서처럼 높은 데를 깎는다
    n = int((d + 1) * R); o = np.zeros((n, 2)); t = np.arange(n) / R
    for q in range(22):
        f0 = rng.uniform(92, 150) if q % 2 else rng.uniform(165, 240); x = np.zeros(n); at = rng.uniform(-.6, .4)
        while at < d + 1:
            for _ in range(int(rng.integers(3, 9))):   # 한 마디 = 음절 몇 개
                q2 = rng.uniform(.09, .22); m = int(q2 * R); i = int(at * R); at += q2 * rng.uniform(.95, 1.25)
                if i < 0 or i + m >= n: continue
                s = tone(sweep(f0 * v(.12), f0 * v(.14), m / R + 1e-6)[:m], m / R + 1e-6, "saw")[:m] + .12 * rng.uniform(-1, 1, m); F = [(700, 1150), (400, 1900), (320, 900), (520, 1000), (430, 1500)][int(rng.integers(0, 5))]
                x[i:i + m] += (bp(s, F[0] * v(.1), 3) + .5 * bp(s, F[1] * v(.1), 4)) * np.hanning(m) ** .7 * rng.uniform(.5, 1)
            at += rng.exponential(.7) + .15
        p = rng.uniform(.12, .88); far = rng.uniform(.35, 1); x = lp(x, 900 + 1700 * far) * far; j = int(rng.uniform(.004, .02) * R); o[:, 0] += x * p + np.roll(x, j) * (1 - p) * .4; o[:, 1] += x * (1 - p) + np.roll(x, j) * p * .4
    return ringed(o, d, 1.0)
def grill(d):   # 노점: 지글지글 굽는 소리와 국물이 끓는 방울
    n = int((d + .8) * R); w = noise(d + .8)[:n]; h = lp(hp(w, 1500), 5200); o = np.stack([h, np.roll(h, 300)], 1) * .5 * (1 + .5 * lp(noise(d + .8)[:n], 6) * 20).clip(.3, 2)[:, None]
    for _ in range(int(d * 34)): m = int(rng.uniform(.002, .009) * R); i = int(rng.integers(0, n - m)); p = rng.uniform(.2, .8); y = np.convolve(rng.uniform(-1, 1, m), np.ones(5) / 2.4, 'same') * np.exp(-6 * np.arange(m) / m) * rng.uniform(.6, 2.6); o[i:i + m] += y[:, None] * [p, 1 - p]
    for _ in range(int(d * 9)): f = rng.uniform(240, 620); q = rng.uniform(.03, .08); y = env(tone(sweep(f, f * rng.uniform(1.4, 2), q), q), .004, k=4) * rng.uniform(.3, .9); i = int(rng.integers(0, n - len(y))); p = rng.uniform(.3, .7); o[i:i + len(y)] += y[:, None] * [p, 1 - p]
    return ringed(o, d, .8)
def hum(d):     # 자판기: 60Hz 의 배음과 냉각기의 잔떨림. 길이가 정수 초라 그대로 이어진다
    t = T(d); x = sum(np.sin(2 * np.pi * 60 * k * t + k * k) / k ** .9 for k in (1, 2, 3, 4, 6, 8, 12)) * (1 + .18 * np.sin(2 * np.pi * 7 * t)); y = noise(d + .5); y = ringed(bp(y, 2400, .8), d, .5) * .35; return np.stack([x + y, x * .92 + np.roll(y, 500)], 1)
def bed(name, d):   # 도시: 먼 찻길의 낮은 울림, 젖은 바람, 네온 웅웅, 이따금 멀리 지나가는 차 / 안: 환풍기와 기계의 낮은 웅웅
    f = 1.5; n = int((d + f) * R); w = np.fft.rfft(rng.normal(size=(2, n))); fr = np.fft.rfftfreq(n, 1 / R)
    sh = 1 / (1 + (fr / (170 if name == "city" else 110)) ** 2) + (.018 * np.exp(-((np.log2(np.maximum(fr, 1) / 1300)) ** 2) / 1.6)); x = np.fft.irfft(w * sh * (fr > 28), n).T; x /= np.abs(x).max()
    t = np.arange(n) / R; hum = sum(np.sin(2 * np.pi * 60 * k * t + k) / k ** 1.3 for k in (1, 2, 3, 5)) * .05; x += hum[:, None] * (1 if name == "city" else 1.8)
    if name == "city":
        for c, p in ((3.5, -.6), (9.2, .7), (14.4, -.2)): e = np.exp(-((t - c) / .9) ** 2); y = np.fft.irfft(np.fft.rfft(rng.normal(size=n)) * np.exp(-((np.log2(np.maximum(fr, 1) / 420)) ** 2) / 1.2), n); y /= np.abs(y).max(); g = np.clip((t - c) * .5 + p, -1, 1); x += (y * e * .5)[:, None] * np.stack([np.sqrt((1 - g) / 2), np.sqrt((1 + g) / 2)], 1)
        for c, q in ((0, 0), (4.5, 1), (9, -1), (13.5, 2)): y = pad(wide(swell(env(tone(note(q + 2) / 2, 5, "tri"), 1.6, k=1.4), .3), 13), n - int(c * R)); x[int(c * R):] += y * .06
    m, k = int(d * R), int(f * R); a = np.sin(np.linspace(0, np.pi / 2, k))[:, None]; y = x[:m].copy(); y[:k] = x[:k] * a + x[m:m + k] * a[::-1]; return y

# ── 음악의 겹 ── 바탕 음악(120 박)과 박자가 꼭 맞아 그 위에 얹힌다. 음은 바탕의 네 화음(미·레·시·도)에 모두 어울리는 시·레·미만 쓴다. 끝이 머리로 넘쳐 들어가 이음매가 없다
class Ring:
    def __init__(o, d): o.n = int(d * R); o.b = np.zeros((o.n, 2))
    def add(o, x, g, t, pan=0.0):
        x = x if x.ndim == 2 else np.stack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)], 1) * 1.414; np.add.at(o.b, (int(t * R) + np.arange(len(x))) % o.n, x * g)
    def hall(o, d, k, dark=3500):   # 울림: 도는 채로 겹쳐 꼬리도 머리로 이어진다
        h = np.zeros((o.n, 2)); m = min(o.n, int(d * R)); w = rng.normal(size=(m, 2)) * np.exp(-6 * np.arange(m) / m)[:, None]; h[:m] = w / np.sqrt((w ** 2).sum(0)); H = np.fft.rfft(h, axis=0) / (1 + (np.fft.rfftfreq(o.n, 1 / R) / dark) ** 2)[:, None]; o.b += np.fft.irfft(np.fft.rfft(o.b, axis=0) * H, o.n, axis=0) * k; return o
S16 = .125; BN = 123.47; hz = lambda n: BN * 2 ** (n / 12)   # 16분음표 길이, 낮은 시에서 반음 n 개 위
def hats():      # 30초부터: 잘게 쪼개는 심벌과 셰이커
    o = Ring(8)
    for i in range(64):
        a = [1, .35, .6, .4][i % 4] * v(.15); o.add(env(hp(noise(.045), 7200 * v(.1), .8), .0004, k=5), .5 * a, i * S16, .25)
        if i % 4 == 2: o.add(env(hp(noise(.2), 6200, .9), .001, k=3.4), .5, i * S16, -.25)
        o.add(env(bp(noise(.06), 5200, 1.2), .02, k=3), .3 * [.5, 1, .7, 1][i % 4], i * S16, -.5)
        if i % 32 in (27, 30, 31): o.add(mix((snap(1800, .05), .7), (thump(320, 160, .07), .5)), .5, i * S16, .1)
    return o.hall(.6, .25, 7000).b
def drums():     # 60초부터: 달리는 아르페지오와 북
    o = Ring(16); seq = [0, 12, 15, 12, 17, 12, 15, 24, 0, 12, 15, 17, 12, 24, 15, 12]
    for i in range(128):
        q = i / 128; cut = 700 + 3300 * (.5 - .5 * np.cos(2 * np.pi * q)); o.add(env(lp(tone(hz(seq[i % 16] + 12), .19, "saw", 9), sweep(cut * 1.7, cut * .5, .19), 1.8), .002, k=3.6), .42 * [1, .7, .85, .7][i % 4], i * S16, .5 * np.sin(i * .8))
    for bar in range(8):
        for st, f in ((0, 82), (3, 110), (6, 82), (10, 98), (12, 73), (14, 110)) + (((13, 131), (15, 98)) if bar % 4 == 3 else ()): o.add(mix((thump(f * 2.1, f, .24, 1.8), .8), (env(lp(noise(.05), 1400), .001), .3)), .5, bar * 2 + st * S16, (f - 98) / 80)
    o.add(swell(hp(noise(1.6), 3500), 2.6), .35, 14.4); return o.hall(1.1, .3, 4200).b
def dread():     # 엘리트가 있는 동안: 낮은 시가 쿵쿵 뛰고, 마디마다 어두운 나팔이 운다
    o = Ring(8)
    for i in range(32): o.add(env(drive(lp(tone(hz(-12), .23, "saw", 12), sweep(900 if i % 4 == 0 else 520, 120, .23), 1.6), 2.4), .003, k=2.6), .6 * [1, .6, .8, .6][i % 4], i * .25)
    for b, n in ((0, 0), (2, 0), (4, 3), (6, 5)): o.add(wide(env(lp(tone(hz(n), 1.7, "saw", 22), np.concatenate([sweep(260, 1500, .5), sweep(1500, 200, 1.2)]), 1.3), .22, k=1.6), 13), .5, b)
    for i in range(16): o.add(env(bp(noise(.05), 3100, 6), .0008, k=4), .4, i * .5 + .25, .6 * (-1) ** i)
    return o.hall(1.4, .3, 2600).b
def town():      # 도시: 비 갠 밤거리. 시단조로 느리게 도는 네 화음 위에 전자 피아노가 드문드문 놓인다
    o = Ring(40); CH = ([0, 7, 10, 15, 19], [-4, 3, 8, 10, 15], [3, 10, 14, 17, 19], [-2, 5, 10, 12, 17], [0, 7, 10, 15, 17], [-4, 3, 7, 10, 14], [-7, 5, 8, 12, 15], [-5, 2, 7, 11, 14])
    def ep(f, d): t = T(d); return env(np.sin(2 * np.pi * f * t + 1.5 * np.exp(-5 * t) * np.sin(2 * np.pi * f * t) + .25 * np.exp(-14 * t) * np.sin(2 * np.pi * f * 14 * t)), .003, k=3.4)
    for c, ns in enumerate(CH):
        t0 = c * 5
        for j, n in enumerate(ns[1:]): x = tone(hz(n), 6.6, "saw", 7); w = int(1.8 * R); e = np.ones(len(x)); e[:w] = np.linspace(0, 1, w) ** 1.5; e[-w:] = np.linspace(1, 0, w) ** 1.5; o.add(lp(x, 620 + 160 * np.sin(np.linspace(0, np.pi, len(x)))) * e, .085, t0 - .8, [-.7, .5, -.3, .7][j])
        o.add(env(lp(tone(hz(ns[0] - 12), 4.6, "tri"), 420), .06, k=1.8), .34, t0); o.add(env(tone(hz(ns[0] - 12), 1.6), .02, k=2.5), .2, t0 + 3.125)
    MEL = [(0, 24, 0), (.94, 22, 0), (1.56, 19, 0), (3.12, 17, 0), (5.3, 15, 0), (6.25, 19, 0), (8.1, 17, 0), (10.6, 22, 0), (11.25, 26, 0), (12.5, 24, 0), (15.6, 22, 0), (16.9, 17, 0), (20, 24, 0), (20.94, 27, 0), (22.5, 22, 0), (25.3, 19, 0), (26.25, 22, 0), (27.5, 15, 0), (30.6, 20, 0), (31.25, 24, 0), (32.8, 17, 0), (35.3, 19, 0), (36.25, 23, 0), (37.5, 26, 0)]
    for t, n, _ in MEL: o.add(ep(hz(n), 2.4) * v(.12), .26, t, .3 * np.sin(t)); o.add(ep(hz(n), 1.6), .08, t + .625, -.55)   # 메아리 한 번
    for i in range(64):
        if i % 8 in (0, 5): o.add(thump(110, 46, .2, 1.2), .2, i * .625)
        if i % 4 == 2: o.add(env(bp(noise(.12), 1900, .9), .002, k=5), .07, i * .625, .1)
        if i % 2: o.add(env(hp(noise(.03), 8000), .001), .035 * v(.4), i * .625, .4)
    return o.hall(3.2, .55, 2600).b
SCORE = {"hats": (hats, 8, -28), "drums": (drums, 16, -25), "dread": (dread, 8, -23), "town": (town, 40, -24)}
def rms(x, db): return x * 10 ** (db / 20) / np.sqrt((x ** 2).mean())   # 평균 세기를 맞춘다(음악의 겹)

def level(x, db):   # 가장 큰 0.05초의 세기를 맞추고, 넘치는 꼭대기는 부드럽게 누른다
    m = x if x.ndim == 1 else x.mean(1); m = np.diff(m, prepend=0) * .6 + m * .55; k = int(.05 * R); c = np.cumsum(np.concatenate([[0], pad(m, max(len(m), k)) ** 2])); r = np.sqrt((c[k:] - c[:-k]).max() / k); x = x * 10 ** (db / 20) / (r + 1e-9); lim = .92; return np.where(np.abs(x) > .6, np.sign(x) * (.6 + (lim - .6) * np.tanh((np.abs(x) - .6) / (lim - .6))), x)
def trim(x):   # 꼬리의 안 들리는 곳을 자르고 끝을 녹인다
    a = np.abs(x).max(1); q = np.nonzero(a > .0012)[0]; x = x[: (q[-1] + 1 if len(q) else 1)].copy(); k = min(len(x), 400); x[-k:] *= np.linspace(1, 0, k)[:, None]; return x

def main():
    OUT.mkdir(parents=True, exist_ok=True); GAP = np.zeros((int(.08 * R), 2)); mark = np.zeros((int(.2 * R), 2)); mark[int(.05 * R):int(.05 * R) + 40] = .9   # 머리의 딸깍: 브라우저마다 다른 mp3 앞 빈칸을 게임이 재서 맞춘다
    parts, at, idx = [mark, np.zeros((int(.2 * R), 2))], .4, {}
    for name, (n, db, fn) in FX.items():
        idx[name] = []
        for i in range(n): x = fn(i); x = trim(level(x if x.ndim == 2 else np.stack([x, x], 1), db)); idx[name].append([round(at, 4), round(len(x) / R, 4)]); parts += [x, GAP]; at += (len(x) + len(GAP)) / R
    loops = {}
    for name, (d, db) in LOOP.items():
        y = level({"crowd": crowd, "grill": grill, "hum": hum}[name](d) if name in ("crowd", "grill", "hum") else bed(name, d), db); k = int(.1 * R); x = np.concatenate([y[-k:], y, y[:k]]); loops[name] = [round(at + .1, 4), d]; parts += [x, GAP]; at += (len(x) + len(GAP)) / R
    p = SRC / "cyber_runer_files/Cyber_runer_files/cyber_runner.wav"; raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-ac", "2", "-ar", str(R), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    m = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float); d = 98.0; m = m[:int(d * R)]; m = m * 10 ** ((-16 - -12.6) / 20); k = int(.1 * R)   # 120 박 49 마디 = 98초. 꼭 맞아떨어져 그대로 돈다
    tail, score, at2 = [m[-k:], m, m[:k]], {"run": [.4, d]}, .4 + d + .1
    for name, (fn, q, db) in SCORE.items(): y = rms(fn(), db); y = np.clip(y, -.9, .9); tail += [np.zeros((k, 2)), y[-k:], y, y[:k]]; score[name] = [round(at2 + .2, 4), q]; at2 += q + .3
    enc(np.concatenate([mark, np.zeros((k, 2)), *tail]), OUT / "music.mp3", "128k")
    enc(np.concatenate(parts), OUT / "fx.mp3", "136k"); (OUT / "fx.json").write_text(json.dumps({"mark": .05, "fx": idx, "loop": loops, "score": score}, ensure_ascii=False, separators=(",", ":")))
    print(f"효과음 {sum(len(q) for q in idx.values())}개({len(idx)}가지), {at:.0f}초 · 쓴 재료 {len(used)}개"); print("\n".join(sorted(used)))
def enc(x, p, br): subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(R), "-ac", "2", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-abr", "1", "-b:a", br, str(p)], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True)
main()
