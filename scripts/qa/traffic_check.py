"""차량·보행자 위치가 바닥 그림(조각 web/data/tiles/g_*_0.jpg)의 아스팔트/보도 위에 있는 비율 측정."""
import json, sys
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[1]))
from common import ROOT
import geo
T = ROOT / "web/data/tiles"
d = json.load(open(T / "index.json")); geo.set_size(d["iw"], d["ih"])
tiles = d["tiles"]; imgs = {}
def at(x, z):
    """로컬 좌표(x 동, z 남) → 그 자리의 바닥 그림 색 (조각 바닥 그림). 어느 조각에도 없으면 None"""
    px, py = x / geo.RES + geo.CX - geo.OX, z / geo.RES + geo.CY - geo.OY
    for t in tiles:
        X0, Y0, X1, Y1 = t["win"]
        if X0 <= px < X1 and Y0 <= py < Y1:
            k = (t["tx"], t["ty"])
            if k not in imgs: imgs[k] = np.asarray(Image.open(T / f"g_{k[0]}_{k[1]}_0.jpg").convert("RGB"), dtype=np.int16)
            a = imgs[k]; return a[min(int((py - Y0) * a.shape[0] / (Y1 - Y0)), a.shape[0] - 1), min(int((px - X0) * a.shape[1] / (X1 - X0)), a.shape[1] - 1)]
    return None
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(); pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=120000)
    pg.wait_for_timeout(2000)   # 화면 밖 차도 재려고 시야 없이 한 번 담는다. 숨겨진(거리 LOD, 크기 0) 인스턴스는 제외하고 측정
    pos = pg.evaluate("""()=>{const {cars,people,camera}=window.__v; cars.update(0,camera.position); people.update(0,camera.position); const f=(m,n)=>{const a=m.instanceMatrix.array,o=[];for(let i=0;i<n;i++){if(Math.abs(a[i*16])+Math.abs(a[i*16+2])+Math.abs(a[i*16+5])<1e-6)continue;o.push([a[i*16+12],a[i*16+14]]);}return o};
      return {cars:cars.meshes.flatMap(m=>f(m,m.count)), people:people.meshes.flatMap(m=>f(m,m.count))}}""")
    # 90초 흘린 뒤 서로 겹친 차·사람, 오래 막힌 차를 센다. 시각을 옮기면 사람 수가 달라지는지도 본다
    flow = pg.evaluate("""()=>{const {cars,people,camera}=window.__v,c=camera.position; for(let i=0;i<900;i++){cars.update(.1,c);people.update(.1,c)}
      const C=cars.list.filter(c=>!c.off&&!c.far), W=people.list.filter(p=>p.seen), ax=(c)=>[-1,0,1].map(k=>[c.X+k*Math.cos(c.yaw)*(c.L/2-.9),c.Z-k*Math.sin(c.yaw)*(c.L/2-.9)]), A=C.map(ax);
      let hit=0; for(let i=0;i<C.length;i++)for(let j=0;j<i;j++)if((C[i].X-C[j].X)**2+(C[i].Z-C[j].Z)**2<150&&A[i].some(u=>A[j].some(v=>Math.hypot(u[0]-v[0],u[1]-v[1])<1.7)))hit++;
      const n=(h)=>{window.__v.setSun(h);people.update(0,c);return people.list.filter(p=>!p.off).length};
      return {cars:C.length,hit,jam:cars.list.filter(c=>!c.off&&c.still>75&&!c.seen).length,noon:n(12),night:n(3)}}""")
    # 시내로 내려가 3분 흘린다: 횡단보도를 건너는 사람과 정류장에 선 버스가 있는지, 건너는 사람을 달리는 차가 지나가지 않는지
    pg.evaluate("()=>{const {camera,controls,groundAt}=__v,y=groundAt(-600,850);controls.target.set(-600,y,850);camera.position.set(-540,y+70,940);controls.update();__v.setSun(14)}")
    pg.wait_for_function("__v.roadSheet.zebras.length>0", timeout=60000); pg.wait_for_timeout(3000)
    walk = pg.evaluate("""()=>{const {cars,people,camera}=__v,c=camera.position,W=new Set(),D=new Set();let hit=0;
      for(let i=0;i<1800;i++){cars.update(.1,c);people.update(.1,c);for(const o of cars.list)if(o.dwell&&!o.off)D.add(o);
        for(const p of people.list)if(p.cx?.i===1&&p.cx.go){W.add(p);for(const o of cars.list)if(!o.off&&!o.far&&o.v>1.5){const x=p.X-o.X,z=p.Z-o.Z,f=x*Math.cos(o.yaw)-z*Math.sin(o.yaw),s=x*Math.sin(o.yaw)+z*Math.cos(o.yaw);if(Math.abs(f)<o.L/2+.3&&Math.abs(s)<1.1)hit++}}}
      return {zebra:__v.roadSheet.zebras.length,crossed:W.size,bus:D.size,hit}}""")
    b.close()
def cls(x, z):
    c = at(x, z)
    if c is None: return "out"
    r, gg, bb = c
    if c.max() - c.min() > 24: return "other"                                       # 풀·논·흙·노란선 (질감 얼룩·입자 때문에 채널이 조금씩 흔들리니 허용폭을 둔다)
    if r < 125: return "asphalt"                                                     # 차도색 (88,90,94)
    if r < 210: return "sidewalk"                                                    # 보도색 (180,176,170) · 연한 땅. 흰 노면 표시(226)는 other
    return "other"
for k, v in pos.items():
    print(k, "보이는 개체", len(v))
    if not v: sys.exit(f"실패: 보이는 {k} 없음")
    c = [cls(x, z) for x, z in v]
    print(k, "조각 바닥 그림 밖 개체", c.count("out")); c = [t for t in c if t != "out"]
    print(k, {t: round(c.count(t) / len(c) * 100) for t in ("asphalt", "sidewalk", "other")}, "%")
print("90초 뒤", flow)
if flow["hit"] > flow["cars"] * .02: sys.exit(f"실패: 겹친 차 {flow['hit']}쌍 / {flow['cars']}대")
if flow["jam"] > 5: sys.exit(f"실패: 오래 막힌 차 {flow['jam']}대")
if not flow["night"] < flow["noon"]: sys.exit("실패: 새벽에 사람이 줄지 않음")
print("횡단보도·정류장", walk)
if not walk["crossed"] or not walk["bus"] or walk["hit"]: sys.exit(f"실패: 횡단보도·정류장 {walk}")
