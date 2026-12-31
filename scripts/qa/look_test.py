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
        # 아파트 동 번호는 이름에 번호가 있는 동에만, 그 숫자 개수만큼 붙는다. 겨울에는 가지만 남은 나무를 쓰고 다른 계절로 바꾸면 잎이 돌아온다
        dn, dw = pg.evaluate("()=>[__v.B.reduce((a,o)=>a+(o?.kind==='apt'&&o.b.h>=15&&/\\d{3,4}동$/.test(o.b.name)?1:0),0), (()=>{let n=0;__v.tiles.all.forEach(T=>{if(T.data===2)for(const g of [T.bg,T.bgL])g.group.traverse(m=>{n+=m.userData.dong||0})});return n})()]")
        print(gfx, "번호가 있는 동", dn, "붙은 숫자", dw)
        if not dn or dw < dn * 3: FAILS.append(f"{gfx} 동 번호 {dw}자 / {dn}동")
        tri = pg.evaluate("()=>{const e=document.getElementById('season'),f=()=>{let n=0;__v.forest.group.children.forEach(m=>{if(m.geometry.attributes.color&&!m.geometry.index)n++});return n},o=e.value,r=[];for(const s of ['summer','winter']){e.value=s;e.dispatchEvent(new Event('change'));r.push(f())}e.value=o;e.dispatchEvent(new Event('change'));return r}")
        print(gfx, "가지만 남은 나무 묶음(여름, 겨울)", tri)
        if tri[0] or not tri[1]: FAILS.append(f"{gfx} 계절 나무 {tri}")
        # 보이는 핀끼리는 겹치지 않는다(고른 건물이 없을 때)
        ov = pg.evaluate("()=>{const r=[...document.querySelectorAll('.pin,.lbl')].filter(e=>e.style.display!=='none'&&e.offsetWidth).map(e=>e.getBoundingClientRect());let n=0;r.forEach((a,i)=>r.slice(0,i).forEach(b=>{if(a.left<b.right-3&&a.right>b.left+3&&a.top<b.bottom-3&&a.bottom>b.top+3)n++}));return [r.length,n]}")
        print(gfx, "보이는 핀·이름표", ov[0], "겹친 쌍", ov[1])
        if not ov[0] or ov[1]: FAILS.append(f"{gfx} 겹친 핀 {ov[1]}쌍")
        if bad: FAILS.append(f"{gfx} 자료에 없는 간판 {len(bad)}")
        if errs: FAILS.append(f"{gfx} 화면 오류 {errs[:2]}")
        pg.close()
    b.close()
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
