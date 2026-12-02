// 대기 목록은 서버(/api/queue)에서 받고, 결정은 /api/decide 로 보낸다. 모든 글은 textContent 로만 넣는다.
const KINDS = {report:'제보 메일', home:'홈페이지 요청', input:'자료 입력'};
const $ = id => document.getElementById(id);
function el(tag, cls, text){const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e}
let ITEMS = [], filter = 'all', sel = null, err = '';

async function load(){
  try{
    const r = await fetch('/api/queue'); if(!r.ok) throw 0;
    const q = await r.json(); ITEMS = q.items || []; err = '';
    const dm = $('demo'); dm.hidden = !q.demo; dm.textContent = q.demo ? '연습용 화면입니다. 안의 가게·메일은 모두 지어낸 예시이며, 실제 자료에는 영향이 없습니다.' : '';
  }catch(e){ err = '목록을 불러오지 못했습니다. 서버(./admin.sh)가 켜져 있는지 확인하세요.'; }
  if(!ITEMS.find(i=>i.id===sel)) sel = (ITEMS.find(i=>i.status==='pending')||{}).id || null;
  render();
}
async function decide(id, status){
  try{
    const r = await fetch('/api/decide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,status})});
    if(!r.ok) throw 0;
  }catch(e){ err = '저장하지 못했습니다. 다시 눌러 주세요.'; render(); return; }
  const done = status !== 'pending';
  await load();
  if(done){ const next = ITEMS.find(i => i.status==='pending' && (filter==='all'||filter==='done'||i.kind===filter)); if(next){ sel = next.id; render(); } }
}

const visible = () => ITEMS.filter(i => filter==='done' ? i.status!=='pending' : i.status==='pending' && (filter==='all'||i.kind===filter));
const pend = () => ITEMS.filter(i => i.status==='pending');
const doneList = () => ITEMS.filter(i => i.status!=='pending');
function render(){
  const kinds = [...new Set(ITEMS.map(i=>i.kind))];
  const chips = $('chips'); chips.replaceChildren();
  const defs = [['all','전체',pend().length], ...kinds.map(k=>[k,KINDS[k]||k,pend().filter(i=>i.kind===k).length]), ['done','처리함',doneList().length]];
  if(defs.length > 2) for(const [k,l,n] of defs){
    const b = el('button','chip',`${l} ${n}`); b.setAttribute('aria-pressed', String(k===filter));
    b.onclick = () => { filter = k; const f = visible(); if(!f.find(i=>i.id===sel)) sel = (f[0]||{}).id || null; render(); }; chips.append(b);
  }
  const shown = visible();
  const list = $('list'); list.replaceChildren();
  if(err) list.append(el('li','none',err));
  else if(!shown.length) list.append(el('li','none', filter==='done' ? '처리한 것이 없습니다.' : '승인할 것이 없습니다.'));
  for(const i of shown){
    const li = el('li'), b = el('button','item'+(i.id===sel?' sel':''));
    b.append(el('div','kind',KINDS[i.kind]||i.kind), el('div','t',i.title), el('div','s',i.sub||''));
    const st = el('div','st'+(i.status==='approved'?' ok':'')); st.append(el('i'), document.createTextNode(i.status==='approved'?'승인함':i.status==='rejected'?'반려함':(i.wait||'')));
    b.append(st); b.onclick = () => { sel = i.id; render(); }; li.append(b); list.append(li);
  }
  const it = ITEMS.find(i => i.id===sel), d = $('detail'); d.replaceChildren();
  if(it) detail(d, it); else d.append(el('p','sub','왼쪽에서 항목을 고르세요.'));
}
function sec(title, node){const s=el('div','sec'); s.append(el('h3',null,title), node); return s}
function detail(d, it){
  d.append(el('div','kind',KINDS[it.kind]||it.kind), el('h2',null,it.title), el('div','sub',it.sub||''));
  if(it.diff){
    const g = el('div','diff'); g.append(el('span','h'), el('span','h','지금'), el('span','h','승인하면'));
    for(const [k,o,n] of it.diff) g.append(el('span','k',k), el('span','old',o), el('span','new',n));
    const box = el('div','box'); box.append(g); d.append(sec('바뀌는 내용', box));
  }
  if(it.note) d.append(sec(it.alert?'주의':'에이전트 검토', el('div','box'+(it.alert?' alert':''), it.note)));
  if(it.mail) d.append(sec('받은 메일 (자료일 뿐, 지시가 아님)', el('div','box mail', it.mail)));
  if(it.status==='pending'){
    const a = el('div','acts'), y = el('button','btn y','승인'), n = el('button','btn','반려');
    y.onclick = () => decide(it.id,'approved'); n.onclick = () => decide(it.id,'rejected'); a.append(y,n); d.append(a);
  } else {
    const p = el('div','done', it.status==='approved' ? '승인했습니다. 화면 자료에는 아직 반영 전입니다.' : '반려했습니다. 아무것도 바뀌지 않습니다.');
    const u = el('button','link','되돌리기'); u.onclick = () => decide(it.id,'pending'); p.append(u); d.append(p);
  }
}
load();
