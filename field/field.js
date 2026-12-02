// 현장 층 확인. 목록은 /api/state, 결과는 /api/apply·/api/undo 로 보낸다. 모든 글은 textContent 로만 넣는다.
const $app = document.getElementById('app');
const fl = f => f < 0 ? `B${-f}` : `${f}F`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let S = null, view = 'login', cur = null, q = '', sort = 'many', err = '';
const pick = {};                                   // 업장 열쇠 → 고른 층(숫자) 또는 'none' (아직 [적용] 전)
const short = a => a.replace(/^(진천군|음성군) /, '');
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // KST 날짜
const left = b => b.shops.filter(s => s.done == null).length;

async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (r.status === 401 && path !== '/api/login') { view = 'login'; S = null; render(); throw new Error('login'); }
  return r;
}
async function load() {
  try {
    const r = await api('/api/state'); if (!r.ok) throw 0;
    S = await r.json(); err = '';
    if (view === 'login') { const id = decodeURIComponent((location.hash.match(/#b=([^&]+)/) || [])[1] || ''); cur = id; view = id ? 'bldg' : 'list'; }
    if (view === 'bldg' && !S.buildings.find(b => b.id === cur)) view = 'list';
  } catch (e) { if (e.message !== 'login') err = '목록을 불러오지 못했습니다. 서버(./field.sh)가 켜져 있는지, 같은 VPN인지 확인하세요.'; }
  render();
}
async function send(path, body) {
  try { const r = await api(path, body); if (!r.ok) throw 0; err = ''; }
  catch (e) { if (e.message !== 'login') { err = '저장하지 못했습니다. 다시 눌러 주세요.'; render(); } return false; }
  const y = scrollY; await load(); scrollTo(0, y); return true;
}

function loginView() {
  const d = el('div', 'login'); d.append(el('h1', null, '현장 층 확인'), el('p', 'sub', '청주 트윈 운영자만 엽니다. 비밀번호는 맥에서 ./field.sh 를 처음 켤 때 정한 것입니다.'));
  const i = el('input'); i.type = 'password'; i.placeholder = '비밀번호'; i.autocomplete = 'current-password';
  const b = el('button', 'apply', '열기');
  const go = async () => {
    const r = await api('/api/login', { password: i.value }).catch(() => null);
    if (!r) { err = '서버에 연결하지 못했습니다.'; return render(); }
    if (r.ok) { err = ''; return load(); }
    const j = await r.json().catch(() => ({}));
    err = r.status === 429 ? `틀린 횟수가 많아 ${Math.ceil((j.wait || 300) / 60)}분 뒤에 다시 시도하세요.` : '비밀번호가 맞지 않습니다.'; render();
  };
  b.onclick = go; i.onkeydown = e => { if (e.key === 'Enter') go(); };
  d.append(i, b, el('p', 'sub', '한 번 열면 이 휴대폰에서는 12시간 동안 다시 묻지 않습니다.'));
  if (err) d.append(el('div', 'err', err));
  return d;
}

function listView() {
  const t = el('div', 'top'); t.append(el('h1', null, '현장 층 확인'));
  const nToday = S.buildings.flatMap(b => b.shops).filter(s => s.at && s.at.slice(0, 10) === today()).length;
  t.append(el('div', 'sub', `층 모르는 가게 ${S.total.toLocaleString()}곳 · ${S.buildings.length}개 건물 · 확인함 ${S.done}곳 (오늘 ${nToday})`));
  const bar = el('div', 'bar'), bi = el('i'); bi.style.width = (S.total ? S.done / S.total * 100 : 0) + '%'; bar.append(bi); t.append(bar);
  const frag = document.createDocumentFragment(); frag.append(t);
  if (S.demo) frag.append(el('div', 'demo', '연습 화면입니다. 눌러도 지도에는 반영되지 않습니다.'));
  if (err) frag.append(el('div', 'err', err));
  const p = el('div', 'pad'), s = el('input', 'search'); s.placeholder = '주소·건물·가게 이름'; s.value = q; s.type = 'search';
  const ul = el('ul', 'bl');
  const fill = () => {
    ul.replaceChildren();
    let L = S.buildings.filter(b => !q || (b.addr + b.name + b.shops.map(z => z.n).join('\n')).includes(q));
    L = [...L].sort(sort === 'many' ? (a, b) => left(b) - left(a) || a.addr.localeCompare(b.addr) : (a, b) => a.addr.localeCompare(b.addr));
    if (!L.length) ul.append(el('li', 'none', q ? '찾는 건물이 없습니다.' : '확인할 가게가 없습니다.'));
    for (const b of L.slice(0, 200)) {
      const n = left(b), li = el('li'), bt = el('button'), d = el('div');
      d.append(el('b', null, short(b.addr || b.id)), el('span', 'sub', (b.name ? b.name + ' · ' : '') + `${b.floors}층${b.under ? `·지하${b.under}층` : ''} 건물`));
      bt.append(d, el('span', 'cnt' + (n ? '' : ' done'), n ? `층 모름 ${n}` : '다 확인함'));
      bt.onclick = () => { cur = b.id; view = 'bldg'; location.hash = `b=${encodeURIComponent(b.id)}`; render(); scrollTo(0, 0); };
      li.append(bt); ul.append(li);
    }
    if (L.length > 200) ul.append(el('li', 'none', `… ${L.length - 200}개 더. 검색으로 좁히세요.`));
  };
  s.oninput = () => { q = s.value; fill(); };
  const seg = el('div', 'seg');
  for (const [k, l] of [['many', '층 모름 많은 순'], ['addr', '주소 순']]) { const b = el('button', null, l); b.setAttribute('aria-pressed', String(k === sort)); b.onclick = () => { sort = k; render(); }; seg.append(b); }
  fill(); p.append(s, seg, ul); frag.append(p); return frag;
}

function bldgView() {
  const b = S.buildings.find(x => x.id === cur), frag = document.createDocumentFragment();
  const t = el('div', 'top'), bk = el('button', 'back', '‹ 건물 목록'); bk.onclick = () => { view = 'list'; history.replaceState(null, '', location.pathname); render(); };
  t.append(bk, el('h1', null, short(b.addr || b.id)), el('div', 'sub', (b.name ? b.name + ' · ' : '') + `${b.floors}층${b.under ? `·지하${b.under}층` : ''} 건물 · 층 모름 ${left(b)}곳`));
  frag.append(t);
  if (S.demo) frag.append(el('div', 'demo', '연습 화면입니다. 눌러도 지도에는 반영되지 않습니다.'));
  if (err) frag.append(el('div', 'err', err));
  const floors = []; for (let f = b.under; f >= 1; f--) floors.push(-f); for (let f = 1; f <= Math.max(1, b.floors); f++) floors.push(f);
  for (const z of b.shops) {
    const s = el('div', 'shop'); s.append(el('h3', null, z.n), el('div', 'sub', `${z.g}${z.c ? ' · ' + z.c : ''}`));
    if (z.done != null) {
      const o = el('div', 'ok' + (z.done === 'none' ? ' gone' : ''), z.done === 'none' ? '없음으로 적용함 · 지도에서 빠집니다' : `${fl(z.done)}로 적용함`);
      const u = el('button', null, '되돌리기'); u.onclick = () => send('/api/undo', { k: z.k }); o.append(u); s.append(o); frag.append(s); continue;
    }
    const v = pick[z.k], row = el('div', 'fl');
    for (const f of floors) { const bt = el('button', null, fl(f)); bt.setAttribute('aria-pressed', String(v === f)); bt.onclick = () => { pick[z.k] = f; render(); }; row.append(bt); }
    const inp = el('input'); inp.placeholder = '그 외'; inp.setAttribute('aria-label', '목록에 없는 층 (예: 3, B2)'); inp.value = typeof v === 'number' && !floors.includes(v) ? fl(v) : '';
    inp.onchange = () => { const m = inp.value.trim().toUpperCase().match(/^(B)?(\d{1,2})F?$/); if (m && +m[2] > 0) { pick[z.k] = m[1] ? -m[2] : +m[2]; render(); } };
    const no = el('button', 'no', '없음'); no.setAttribute('aria-pressed', String(v === 'none')); no.onclick = () => { pick[z.k] = 'none'; render(); };
    row.append(inp, no); s.append(row);
    if (typeof v === 'number' && (v > b.floors || -v > b.under)) s.append(el('div', 'hint', `지도 자료로는 ${b.floors}층${b.under ? `·지하${b.under}층` : ''} 건물이라 이 층이 없습니다. 맞으면 그대로 적용하세요.`));
    const ap = el('button', 'apply', v == null ? '층을 고르세요' : v === 'none' ? '없음으로 적용' : `${fl(v)}로 적용`); ap.disabled = v == null;
    ap.onclick = async () => { ap.disabled = true; if (await send('/api/apply', v === 'none' ? { k: z.k, gone: true } : { k: z.k, floor: v })) delete pick[z.k]; else ap.disabled = false; };
    s.append(ap); frag.append(s);
  }
  if (b.known) frag.append(el('div', 'known', `층을 이미 아는 가게 ${b.known}곳은 여기 나오지 않습니다.`));
  return frag;
}

function render() {
  $app.replaceChildren(view === 'login' || !S ? loginView() : view === 'bldg' ? bldgView() : listView());
}
load();
