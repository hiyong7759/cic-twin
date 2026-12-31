"""던전 화면 검사: 가리는 건물이 비치고 제자리로 돌아오는지, 입구·출구 표시가 뜨는지(FLD-09), 장소에 맞는 시점인지(FLD-10), 바로 입장이 되는지(CTY-09).

왜: 원래 도시 그림에서 건물 조각을 뺐다 넣는 방식이라, 되돌리지 못하면 건물이 사라진 채 남는다. 눈으로는 놓치기 쉽다.
쓰는 법: ./serve.sh 를 띄운 채 `python scripts/qa/dungeon_view_test.py [캡처 폴더]`
"""
import os, sys
from playwright.sync_api import sync_playwright
from dungeon_soft import ARGS, SOFT, lite

OUT = sys.argv[1] if len(sys.argv) > 1 else None
bad = []


def ck(name, ok, info=''):
    print(('✓ ' if ok else '✗ ') + name, info)
    if not ok:
        bad.append(name)


SUM = "()=>__dungeon.view.occ.parts.map(({o})=>{let h=0;for(const v of o.geometry.index.array)h=(h*31+v)|0;return h}).join()"
STATE = "()=>{const v=__dungeon.view,o=v.occ;return {on:[...o.on],glass:[...o.on.keys()].map(b=>o.made.get(b).mats[0].opacity),tags:(v.doorTags||[]).map(t=>t.text),inB:__dungeon.state.runner.inB}}"
# 북쪽 벽에 문이 난 건물(카메라 반대쪽이라 안 보이던 입구)과 남쪽 문 건물을 데이터에서 고른다
PICK = """()=>{const c=__dungeon.ctx.city,P=__dungeon.state.places,o=[[],[]];for(const b of c.buildings)for(const d of b.doors){if(b.area<100||P.some(p=>Math.hypot(p.x-d[0],p.y-d[1])<12))continue;const r=Math.hypot(d[0],d[1]);
  if(c.open(d[0]+d[2]*3,d[1]+d[3]*3,1)&&c.at(d[0]-d[2]*4,d[1]-d[3]*4)===b.id+2)Math.abs(d[3])>.5&&o[d[3]>0?0:1].push([r,...d,b.id]);}return o.map(l=>l.sort((a,b)=>a[0]-b[0])[0])}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    pg = b.new_page(viewport={'width': 640, 'height': 360} if SOFT else {'width': 1280, 'height': 720})
    pg.set_default_timeout(180000)
    if SOFT: pg.add_init_script(lite(10))
    err = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    pg.on('console', lambda m: err.append(m.text[:200]) if m.type == 'error' else None)
    pg.add_init_script("localStorage.setItem('dungeon.first', '1'); localStorage.getItem('dungeon.view') || localStorage.setItem('dungeon.view', 'top')")   # 먼저 위에서 보는 시점을 검사한다
    pg.goto('http://localhost:8000/dungeon/')
    pg.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden", timeout=180000)
    pg.evaluate("document.querySelector('#menu .mrow').click()")   # 첫 화면의 「새로 시작」
    pg.wait_for_selector('.fam', timeout=180000); pg.evaluate("document.querySelector('.fam').click()")   # 화면이 느리면 마우스 누르기가 「움직임이 멎을 때」를 30초 넘게 기다리다 실패한다
    pg.wait_for_function('__dungeon.state && __dungeon.view.occ', timeout=60000)

    def run(sec):   # 게임 속 시간이 sec 초 흐를 때까지. 게임은 한 장에 0.1초까지만 나아가므로, 느린 곳에서 실제 초로 기다리면 아직 덜 움직인 것을 검사하게 된다
        pg.evaluate("s=>new Promise(r=>{let t=0,q=performance.now();const f=()=>{const n=performance.now();t+=Math.min(.1,(n-q)/1000);q=n;t<s?requestAnimationFrame(f):r()};requestAnimationFrame(f)})", sec)

    def go(x, y, name=None):
        pg.evaluate(f'__dungeon.patch(s=>{{s.runner.x={x};s.runner.y={y};return s}})')
        run(1.8)
        if OUT and name:
            os.makedirs(OUT, exist_ok=True)
            pg.screenshot(path=os.path.join(OUT, name + '.png'))
        return pg.evaluate(STATE)

    def settle():   # 비친 건물을 모두 되돌린 뒤의 세모꼴 순서
        return pg.evaluate("()=>{const o=__dungeon.view.occ;for(const b of [...o.on.keys()]){o.swap(o.made.get(b),false);o.on.delete(b)}return (" + SUM + ")()}")

    base = settle()
    north, south = pg.evaluate(PICK)
    r = go(north[1] + north[3] * 3, north[2] + north[4] * 3, 'north_out')
    me = [k for k, _ in r['on']]
    ck('뒤쪽 벽 입구 앞에 서면 그 건물이 비친다', north[5] + 1 in me, me)
    ck('비친 건물이 충분히 투명하다', r['glass'] and max(r['glass']) < 0.5, r['glass'])
    ck('뒤쪽 벽 입구에 이름표가 뜬다', '입구' in r['tags'], r['tags'])
    r = go(north[1] - north[3] * 4, north[2] - north[4] * 4, 'north_in')
    ck('건물 안에서는 나가기 표시만 뜬다', r['inB'] == north[5] and set(r['tags']) == {'나가기'}, r)
    r = go(south[1] + south[3] * 3, south[2] + south[4] * 3, 'south_out')
    ck('앞쪽 벽 입구에도 이름표가 뜬다', '입구' in r['tags'], r['tags'])
    r = go(south[1] - south[3] * 4, south[2] - south[4] * 4, 'south_in')
    ck('남쪽 문 건물 안에서도 나가기 표시가 뜬다', r['inB'] == south[5] and '나가기' in r['tags'], r)
    # 건물 안: 가게 바닥·벽이 지어지고, 벽 윤곽이 땅 자료의 안쪽을 거의 다 채운다(윤곽을 못 읽으면 벽을 따라 상자가 늘어선 적이 있다)
    m = pg.evaluate("()=>{const v=__dungeon.view,r=v.roomIn,c=__dungeon.ctx.city,b=c.buildings[r.id],x0=b.box[0]-c.half-3,y0=b.box[1]-c.half-3,w=b.box[2]-b.box[0]+7,d=b.box[3]-b.box[1]+7,o=r.outline(c,v.occ,r.id,x0,y0,w,d);return {id:r.id,wall:o.wall.reduce((a,q)=>a+q,0),fill:o.mask.reduce((a,q)=>a+q,0)/25/b.area,parts:r.G.children.length}}")
    ck('들어간 건물의 안이 지어진다', m['id'] == south[5] and m['wall'] > 100 and 0.8 < m['fill'] < 2 and m['parts'] > 0, m)
    # 거리의 행인(FLD-12): 가까운·중간·먼 모형이 모두 몸집을 바꾸는 재질이고, 몸집이 고르게 섞인다
    f = pg.evaluate("async()=>{const m=await import('/dungeon/folk.js'),S=__dungeon.view.city.props.sets.filter(s=>s.man),n={};let bad=0,all=0;for(const s of S){for(const k of ['mesh','lo','hi'])if(s[k]&&s[k].material.name!=='folk')bad++;for(let i=0;i<s.n;i++){const b=m.bodyAt(s.mat[i*16+12],s.mat[i*16+14]);n[b]=(n[b]||0)+1;all++}}return {bad,all,kinds:Object.keys(m.BODIES).length,n}}")
    ck('거리의 행인은 몸집이 저마다 다르고 고르게 섞인다', f['bad'] == 0 and f['all'] > 200 and len(f['n']) == f['kinds'] and max(f['n'].values()) < f['all'] * 0.2 and min(f['n'].values()) > f['all'] * 0.03, f)
    n = pg.evaluate("()=>{const B=__dungeon.ctx.city.buildings;return [B.filter(b=>!b.doors.length).length,B.filter(b=>b.look!=='plain').length,B.length]}")
    ck('거의 모든 건물에 문이 있고, 많은 문이 가게 앞면에 있다', n[0] <= 6 and n[1] > n[2] * 0.6, n)
    px = pg.evaluate("()=>{const c=__dungeon.view.renderer.domElement;return c.width*c.height}")
    ck('한 장에 그리는 점 수가 한도 안이다(레티나에서 덜컹거리지 않게)', px <= 2.45e6, px)
    q = pg.evaluate('__dungeon.state.places[0]')
    go(q['x'], q['y'] + 9, 'place_back')
    ck('되돌린 도시 그림이 처음과 같다', settle() == base)
    # 뒤따라가는 시점: 동쪽을 보고 앞 단추를 누르면 동쪽으로 걷고, 카메라는 러너 서쪽에 있다
    pg.keyboard.press('v')
    x, y = pg.evaluate("()=>{const c=__dungeon.ctx.city;for(let r=5;r<200;r+=3)for(let a=0;a<6.3;a+=.3){const x=Math.cos(a)*r,y=Math.sin(a)*r;let ok=true;for(let d=-8;d<12&&ok;d++)ok=c.open(x+d,y,1.5);if(ok)return [x,y]}}")
    go(x, y)
    pg.evaluate('__dungeon.view.chase.yaw=0')
    run(.6)   # 방금 돌린 시점이 다 돌 때까지
    # 떨림: 서 있으면 카메라가 전혀 움직이지 않아야 한다(시점 전환 계산이 끝값에서 오르내려 화면이 떨린 적이 있다)
    for _ in range(12):   # 느린 컴퓨터에서는 방금 돌린 시점이 자리를 잡는 데 오래 걸린다. 정말 떨리면 몇 번을 재도 멈추지 않는다
        j = pg.evaluate("()=>new Promise(r=>{const v=__dungeon.view,p=v.cam.position.clone(),n={k:0,m:0};const f=()=>{n.m=Math.max(n.m,v.cam.position.distanceTo(p));p.copy(v.cam.position);if(++n.k<60)requestAnimationFrame(f);else r(n.m)};requestAnimationFrame(f)})")
        if j < 0.001: break
        run(.6)
    ck('서 있을 때 화면이 떨리지 않는다', j < 0.001, j)
    a = pg.evaluate('[__dungeon.state.runner.x,__dungeon.state.runner.y]')
    pg.keyboard.down('w')
    run(1)
    pg.keyboard.up('w')
    c = pg.evaluate('[__dungeon.state.runner.x,__dungeon.state.runner.y,__dungeon.view.cam.position.x,__dungeon.view.cam.position.y]')
    ck('보고 있는 쪽이 앞이다', c[0] - a[0] > 1.5 and abs(c[1] - a[1]) < 0.5, [a, c])
    ck('카메라가 러너 등 뒤 눈높이에 있다', 2 < c[0] - c[2] < 7 and c[3] < 4, c)
    if OUT:
        pg.screenshot(path=os.path.join(OUT, 'chase.png'))
    pg.evaluate("__dungeon.patch(s=>{const p=s.places[0];s.runner.x=p.x+p.nx;s.runner.y=p.y+p.ny;return s})")
    # 보통 건물에 들어가도 뒤따라가는 시점 그대로다: 문으로 걸어 들어가고 나오는 동안 카메라가 러너에서 2~5.5 m, 눈높이 근처에 있다
    d = south[1:5]
    pg.evaluate(f"()=>{{__dungeon.patch(s=>{{s.runner.x={d[0] + d[2] * 3};s.runner.y={d[1] + d[3] * 3};return s}});__dungeon.view.chase.yaw=Math.atan2({-d[3]},{-d[2]})}}")
    run(1.2)
    pg.evaluate("()=>{const v=__dungeon.view,c=v.cam.position,o=window.LOG=[];(function f(){const r=__dungeon.state.runner;o.push([Math.hypot(c.x-v.runner.position.x,c.z-v.runner.position.z),c.y,v.chase.on,r.inB]);window.LOG===o&&requestAnimationFrame(f)})()}")
    pg.keyboard.down('w')
    run(1.1)
    pg.keyboard.up('w')
    run(.5)
    r = pg.evaluate('[__dungeon.state.runner.inB,!!__dungeon.view.room]')
    if OUT:
        pg.screenshot(path=os.path.join(OUT, 'chase_in.png'))
    ck('뒤따라가는 채로 걸어 들어가면 안이 지어진다', r == [south[5], True], r)
    pg.evaluate('__dungeon.view.chase.yaw+=Math.PI')
    run(.5)
    pg.keyboard.down('w')
    run(1.4)
    pg.keyboard.up('w')
    L = pg.evaluate('()=>{const l=LOG;window.LOG=null;return l}')
    ck('보통 건물을 드나들어도 시점이 그대로다', pg.evaluate('__dungeon.state.runner.inB') == -1 and all(q[2] for q in L) and all(1.4 < q[0] < 6.2 and q[1] < 4.5 for q in L), [min(q[0] for q in L), max(q[0] for q in L), max(q[1] for q in L)])
    # 카메라가 따라가는 점: 러너가 한 장 만에 최고 빠르기가 되거나 멈춰도 화면은 가속하며 따라가고, 지나쳤다 돌아오지 않는다
    f = pg.evaluate("async()=>{const {Follow}=await import('./chase.js'),q=new Follow(),h=1/60;let x=0,pv=0,p=0,a=0,o=0;q.step([0,0,0],h);for(let i=0;i<120;i++){if(i<60)x+=6*h;const n=q.step([x,0,0],h)[0],v=(n-p)/h;a=Math.max(a,Math.abs(v-pv)/h);o=Math.max(o,n-x);pv=v;p=n}return [a,o,Math.abs(p-x)]}")
    ck('출발·멈춤에 화면이 튀지 않고 제자리에 선다', f[0] < 60 and f[1] < 0.001 and f[2] < 0.01, f)
    # 놀다가 그림 처리 프로그램을 새로 만들면 그때마다 화면이 멈춘다: 싸움터에 들어가 싸워도 수가 늘지 않아야 한다
    prog = pg.evaluate('__dungeon.view.renderer.info.programs.length')
    pg.keyboard.press('g')
    run(.3)
    ck('G 로 바로 입장 창이 뜬다', pg.locator('#center button[data-tier]').count() == 5)
    pg.keyboard.press('1')
    run(3)   # 카메라가 자리를 잡을 때까지
    r = pg.evaluate('[__dungeon.state.mode,__dungeon.view.chase.on,__dungeon.view.cam.position.y]')
    ck('싸움터에 들어가면 위에서 본다', r[0] == 'rift' and not r[1] and r[2] > 9, r)
    pg.mouse.move(500, 200)
    pg.mouse.down()
    run(8)
    pg.mouse.up()
    n = pg.evaluate('[__dungeon.view.renderer.info.programs.length,__dungeon.view.mobObjs.size,__dungeon.view.crowd.every(o=>o.visible)]')
    ck('싸우는 동안 새로 만드는 그림 처리 프로그램이 없다', n[0] <= prog and n[1] > 0, [prog, n])
    ck('적에게 둘러싸여도 러너가 비친다', n[2])
    ck('화면 오류 없음', not err, err[:3])
    b.close()
print('실패 ' + ', '.join(bad) if bad else '던전 화면 검사 통과')
sys.exit(1 if bad else 0)
