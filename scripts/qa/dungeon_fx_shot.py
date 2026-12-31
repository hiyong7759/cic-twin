"""던전 싸움 효과·몹 공격을 한 장에 모아 찍는다(판정은 하지 않고 사람이 본다).
존재 이유: 효과는 0.1~0.5초 만에 지나가 게임을 켜 두고는 견줄 수 없다. 같은 장면을 같은 순간에 멈춰 찍어 나란히 놓으면 무엇이 단순하고 무엇이 비슷한지 보인다.
  게임 시계를 세우고 규칙부를 한 틱(0.05초)씩 직접 넘기므로, 느린 컴퓨터에서도 늘 같은 순간이 찍힌다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_fx_shot.py [hand|skill|mob|boss ...] [--url http://localhost:8000] [--out /tmp/cic-qa/fx]
"""
import argparse, base64, io, json, time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from dungeon_soft import ARGS

ap = argparse.ArgumentParser(); ap.add_argument("what", nargs="*"); ap.add_argument("--url", default="http://localhost:8000"); ap.add_argument("--out", default="/tmp/cic-qa/fx"); ap.add_argument("--only", default=""); A = ap.parse_args()
WHAT = A.what or ["hand", "skill", "mob"]; OUT = Path(A.out); OUT.mkdir(parents=True, exist_ok=True)

SETUP = """async () => {
  window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 300));
  const G = await import('/dungeon/engine/game.js'), M = await import('/dungeon/engine/moves.js'), D = window.__dungeon, { view, ctx } = D, post = view.post, real = post.render.bind(post), cv = document.querySelector('#view');
  document.querySelectorAll('#menu,#msg,#hud').forEach((e) => (e.hidden = true)); view.chase.on = false;
  const sk = (l) => ({ level: l, xp: 0, xpBy: {}, embodied: false, branch: null });
  const X = window.X = { moves: M.MOVES, skills: ctx.coef?.tables?.skills || Object.keys(ctx.skills),
    begin({ fam = '날', skill = null, st = 1, tier = 1, foes = [], hp = 1e6 }) {
      let s = structuredClone(G.step(G.newGame('fx', ctx), { t: 'pickArm', family: fam }, ctx)); s = structuredClone(G.step(s, { t: 'quick', tier }, ctx));
      s.run.due = -1e9; s.run.time = 850; s.pen = { n: 0, on: [], walk: -1e9 }; s.runner.hp = 1e6; if (skill) { s.skills = { [skill]: sk(0) }; s.equipped = [skill]; s.run.grown = { [skill]: { 세게: st - 1 } }; } else s.run.grown = { '기본 공격': { 세게: st - 1 } };
      s.cb.mobs = foes.map(([type, x, y, more = {}], i) => Object.assign(G.makeMob(s, ctx, type === '엘리트' ? '추격' : type, tier, '드러난 회로', x, y, { elite: type === '엘리트' }), { mode: 'chase', pack: 0, nth: i, away: 0, hp, max: hp, cd: 0, ...more }));
      X.s = s; X.prev = new Map(); view.fxv.t += 30; view.fxv.areas([], ctx); view.flashes = []; view.riftKey = undefined; for (let i = 0; i < 12; i++) X.draw(0.1, false); return s.cb.mobs.length; },
    draw(dt, show = true) { post.render = show ? real : () => {}; view.render(X.s, null, ctx, 1, dt); },
    tick(inp = {}, show = false) { X.s = G.advance(X.s, [{ x: 0, y: 0, ax: 9, ay: 0, cast: null, ...inp }], ctx); view.pushFx(X.s.fx, ctx, X.s); X.draw(ctx.dt, false); return X.s.fx.map((f) => f.k); },
    snap(W, H, k) { X.draw(0, true); const c = document.createElement('canvas'); c.width = W; c.height = H; const w = cv.width / k, h = w * H / W; const g = c.getContext('2d'); g.drawImage(cv, (cv.width - w) / 2, (cv.height - h) / 2, w, h, 0, 0, W, H); return c.toDataURL('image/jpeg', 0.9); },
    // 몹 하나가 정해진 공격을 하게 하고 예고 끝·때리는 순간·그 뒤를 찍는다
    foe(type, k, x, n, tier) { const act = M.MOVES[type][k], pos = Array.from({ length: n }, (_, i) => [type, act === '조여들기' ? Math.cos(i * 6.283 / n) * 5 : -x, act === '조여들기' ? Math.sin(i * 6.283 / n) * 5 : (i - (n - 1) / 2) * 1.1]); X.begin({ foes: pos, tier }); X.s.runner.x = act === '튕겨 달리기' ? 13 : 0; X.s.cb.mobs.forEach((m) => { m.x += X.s.runner.x; }); X.act = act; X.type = type; X.k = k; X.wasOn = 0; return act; },
    foeTick() { const s = X.s; s.runner.cds = { '기본 공격': 99 }; s.runner.hp = 1e6; for (const m of s.cb.mobs) if (m.mode === 'chase') { if (X.type !== '무리') m.did = X.k - m.nth + 9; else m.pack = ((X.k - Math.floor(Math.floor((s.run.time * ctx.dt + m.pack * 0.37) / 0.85) / 3)) % 3 + 3) % 3; } if (s.run.time >= 980) s.run.time = 850;
      const fx = X.tick(); const m = X.s.cb.mobs[0]; return { fx, on: X.s.cb.mobs.some((m) => m.act === X.act && m.mode !== 'chase'), mode: m.mode, timer: m.timer, tele: X.s.cb.tele.map((t) => t.t), shots: X.s.cb.shots.length }; } };
  X.boss = (kind, act) => { X.s = structuredClone(G.step(structuredClone(G.step(G.newGame('fx', ctx), { t: 'pickArm', family: '날' }, ctx)), { t: 'quick', tier: 3, boss: kind }, ctx)); X.act = act; view.fxv.t += 30; const m = X.s.cb.mobs.find((q) => q.boss); m.x = -4; m.y = 2; m.mode = 'chase'; X.s.run.phase = 'fight'; Object.assign(X.s.runner, { x: 3, y: -2 }); for (let i = 0; i < 12; i++) X.draw(0.1, false); X.first = true; };
  X.bossTick = () => { const s = X.s, m = s.cb.mobs.find((q) => q.boss); s.runner.hp = 1e6; s.runner.cds = { '기본 공격': 99 }; if (X.first && m.left !== undefined && m.mode === 'chase') { X.first = false; m.act = X.act; m.n = 0; m.wait = 1; } return X.tick(); };
  return Object.keys(ctx.skills);
}"""
W, H = 400, 300
font = ImageFont.load_default(size=15)
for f in ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/nanum/NanumGothic.ttf"):
    if Path(f).exists(): font = ImageFont.truetype(f, 15); break
def img(u): return Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGB")
def sheet(name, rows):
    n = max(len(r) for _, r in rows); S = Image.new("RGB", (n * W, len(rows) * (H + 22)), (18, 18, 24)); d = ImageDraw.Draw(S)
    for j, (t, r) in enumerate(rows):
        d.text((6, j * (H + 22) + 2), t, fill=(255, 255, 255), font=font)
        for i, q in enumerate(r): S.paste(q, (i * W, j * (H + 22) + 22))
    S.save(OUT / f"{name}.jpg", quality=88); print("찍음", OUT / f"{name}.jpg", S.size, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); page = b.new_page(viewport={"width": 1000, "height": 640}); errors = []
    page.on("console", lambda m: m.type == "error" and errors.append(m.text)); page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("localStorage.setItem('dungeon.first', '1')"); t0 = time.time()
    page.goto(A.url + "/dungeon/", timeout=180000); page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden", timeout=240000, polling=500)
    skills = page.evaluate(SETUP); print("준비", round(time.time() - t0), "초", flush=True); ev = page.evaluate
    snap = lambda k=1.5: img(ev("([w, h, k]) => X.snap(w, h, k)", [W, H, k])); tick = lambda n=1, inp={}: [ev("(i) => X.tick(i)", inp) for _ in range(n)]
    ring = [["추격", 4.5, 0], ["추격", 3, 2.6], ["추격", 6.5, 0.8], ["추격", -3, 1.5], ["추격", 0.5, -3], ["추격", 6.5, -1.6]]
    if "hand" in WHAT:   # 기본 공격: 계열마다, 약할 때와 다 키웠을 때, 보통 한 발과 마무리
        rows = []
        for fam in ["날", "충격", "사출", "장치"]:
            for st in (1, 5):
                ev("(o) => X.begin(o)", {"fam": fam, "st": st, "foes": ring}); r = []; seen = False
                for i in range(60):
                    fx = tick(1, {"auto": True})[0]
                    if "skill" in fx and (st == 1 or "fin" in fx): seen = True; r.append(snap(2)); tick(); r.append(snap(2)); tick(); r.append(snap(2)); tick(2); r.append(snap(2)); break
                rows.append((f"{fam} {st}단계" + (" 마무리" if st > 1 else ""), r))
        sheet("hand", rows)
    if "skill" in WHAT:
        rows = []
        for id in skills:
            if id == "기본 공격" or (A.only and A.only not in id): continue
            for st in (1, 4):
                ev("(o) => X.begin(o)", {"skill": id, "st": st, "foes": ring}); fx = tick(1, {"cast": id}); r = [snap()]
                for n in (1, 2, 4): tick(n); r.append(snap())
                rows.append((f"{id} {st}단계", r))
        for i in range(0, len(rows), 8): sheet(f"skill{i // 8 + 1}", rows[i:i + 8])
    if "mob" in WHAT:
        rows = []
        for t, (x, n) in {"무리": (8, 5), "추격": (6, 1), "원거리": (8, 1), "돌진": (8, 1), "엘리트": (5, 1)}.items():
            if A.only and A.only not in t: continue
            for k in range(ev("(t) => X.moves[t].length", t)):
                act = ev("(a) => X.foe(...a)", [t, k, x, n, 3]); r = []; on = 0; was = None; more = 0
                for i in range(260):
                    q = ev("X.foeTick()")
                    if q["on"]: on += 1
                    if on == 4 or on == 13: r.append(snap(1.25)); on += 0
                    if on and ("boom" in q["fx"] or (was in ("aim", "windup") and q["mode"] not in ("aim", "windup"))) and more < 2: more += 1; tick(1); r.append(snap(1.25)); tick(3); r.append(snap(1.25))
                    was = q["mode"]
                    if len(r) >= 6: break
                rows.append((f"{t} - {act}", r[:6]))
        for i in range(0, len(rows), 6): sheet(f"mob{i // 6 + 1}", rows[i:i + 6])
    if "boss" in WHAT:   # 보스: 두 보스의 공격마다 예고 중간·때린 순간·그 뒤
        rows = []
        for boss, acts in {"dragon": ["내려찍기", "휩쓸기", "번개 바닥", "전기탄", "돌진"], "furnace": ["쇳물 비", "불줄기"]}.items():
            for act in acts:
                if A.only and A.only not in act: continue
                ev("(a) => X.boss(...a)", [boss, act]); r = []; hit = 0
                for i in range(120):
                    fx = ev("X.bossTick()")
                    if i in (8, 14): r.append(snap(1.0))
                    if ("boom" in fx or (act == "돌진" and i == 34)) and hit < 2: hit += 1; tick(1); r.append(snap(1.0)); tick(3); r.append(snap(1.0))
                    if len(r) >= 6: break
                rows.append((f"{boss} - {act}", r[:6]))
        sheet("boss", rows)
    b.close(); print("콘솔 오류:", errors[:5] or "없음")
