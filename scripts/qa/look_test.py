"""겉모습 검사: 컴퓨터·휴대폰 화질에서 셰이더 오류가 없는지, 간판에 적힌 상호가 그 건물 업장 자료에 그 층으로 있는 것뿐인지.
왜: 셰이더가 깨지면 pageerror 가 아니라 콘솔에만 찍혀 다른 검사가 못 잡고, 없는 간판을 지어내지 않는다는 약속(사용자 2026-12-22)을 지키는지 봐야 한다.
도로판(roadsheet.js)이 둘레 길의 폭을 바닥 그림에서 재서 그렸는지도 본다: 못 재면 조용히 흐린 원래 그림으로 돌아가 화면만 봐서는 모른다.
자동차(cars.js)는 화면에 드는 차만 담으므로, 시내를 보는데 한 대도 없으면 시야 계산이 틀린 것이다."""
import sys
from playwright.sync_api import sync_playwright
FAILS = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for gfx, size in (("high", (900, 600)), ("lite", (390, 700))):
        pg = b.new_page(viewport={"width": size[0], "height": size[1]}); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text[:300]) if m.type == "error" and "Failed to load resource" not in m.text else None)   # 실시간 자료는 키가 없으면 503
        pg.goto(f"http://localhost:8000/?gfx={gfx}"); pg.wait_for_function("window.__ready===true", timeout=120000)
        pg.evaluate("()=>{const {camera,controls}=__v;controls.target.set(276,60,38);camera.position.set(150,95,150);controls.update();__v.setSun(21)}")
        pg.wait_for_function("__v.signs.shown.length>0", timeout=60000); pg.wait_for_timeout(2000)
        n, bad = pg.evaluate("""()=>{const by=new Map(__v.B.filter(Boolean).map(o=>[o.b.id,o.b.biz||[]]));const s=__v.signs.shown;
          return [s.length, s.filter(([id,nm,f])=>!by.get(id)?.some(z=>z.n===nm&&z.f===f&&z.l?.open!==false))]}""")
        print(gfx, "간판", n, "자료에 없는 것", bad[:3], "오류", errs[:2])
        pg.wait_for_function("__v.roadSheet.state.roads>0", timeout=60000)
        rn, ok = pg.evaluate("()=>{const l=__v.roadSheet.list().filter(r=>r.m!==null);return [l.length,l.filter(r=>r.m).length]}")       # m: null = 바닥 그림이 아직 없음
        print(gfx, "도로판: 길", rn, "폭을 잰 길", ok)
        if not rn or ok < rn * 0.8: FAILS.append(f"{gfx} 도로판이 폭을 잰 길 {ok}/{rn}")
        cn, cb = pg.evaluate("()=>{const l=__v.cars.meshes;return [l.reduce((a,m)=>a+m.count,0), l.filter(m=>{const p=m.geometry.attributes.position.array;return p.some(x=>!isFinite(x))||m.count>m.instanceMatrix.count}).length]}")
        print(gfx, "화면에 그린 차", cn, "모양이 깨진 묶음", cb)
        if not cn or cb: FAILS.append(f"{gfx} 자동차 {cn}대, 깨진 묶음 {cb}")
        pn, pb = pg.evaluate("()=>{const c=__v.camera.position.clone();c.set(212,45,141);__v.people.update(0,c);const l=__v.people.meshes;return [l.reduce((a,m)=>a+m.count,0), l.filter(m=>{const a=m.instanceMatrix.array;for(let i=0;i<m.count*16;i++)if(!isFinite(a[i]))return true;return !m.geometry.index.count}).length]}")
        print(gfx, "도심에 있는 행인", pn, "모양이 깨진 묶음", pb)
        if not pn or pb: FAILS.append(f"{gfx} 행인 {pn}명, 깨진 묶음 {pb}")
        if bad: FAILS.append(f"{gfx} 자료에 없는 간판 {len(bad)}")
        if errs: FAILS.append(f"{gfx} 화면 오류 {errs[:2]}")
        pg.close()
    b.close()
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
