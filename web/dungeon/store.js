// 저장 — 내 브라우저 안(IndexedDB)에만 둔다. 서버로 보내지 않는다(DGE-03, 설계 승인 「바뀌는 정보」).
// 존재 이유: 창을 닫았다 열어도 하던 판(장비·지식·스킬·균열 진행)이 그대로 이어지게 한다.
//   칸이 셋이라 새로 시작해도 하던 것이 남고, 파일로 내보내 두면 브라우저 자료를 지우거나 컴퓨터를 바꿔도 잃지 않는다(DGE-10).
// 바뀌는 정보: 저장 칸 셋(칸마다 이어하기 때의 한 벌 b, 지우거나 덮어쓰기 전의 한 벌 x), 지금 쓰는 칸 번호(localStorage). 보안·개인정보: 이름·연락처는 담지 않는다. 불러온 파일은 남이 만든 것일 수 있어 checkFile 로 거른 뒤에만 쓴다.
const DB = 'cic-dungeon', STORE = 'save';
export const SLOTS = 3;
let slot = 0; try { slot = Math.min(SLOTS - 1, Math.max(0, parseInt(localStorage.getItem('dungeon.slot') || '0', 10) || 0)); } catch { /* 첫 칸 */ }
export const slotNow = () => slot;
export function useSlot(i) { slot = i; try { localStorage.setItem('dungeon.slot', String(i)); } catch { /* 이번에만 */ } }

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(q && q.result); };
    t.onerror = () => { db.close(); rej(t.error); };
    t.onabort = () => { db.close(); rej(t.error || new Error('저장이 취소됨')); };   // 공간이 모자라면 확정할 때 이것만 온다. 듣지 않으면 저장을 기다리던 「첫 화면으로」가 영영 멈췄다
  });
}
export const loadSave = (i = slot) => tx('readonly', (s) => s.get('slot' + i)).catch(() => null);
const pack = (state) => ({ v: 1, at: Date.now(), state: { ...state, fx: [] } });
let onFail = () => {}; export const saveFailed = (fn) => { onFail = fn; };   // 저장이 안 되면 조용히 넘기지 않고 알린다(저장 공간이 찼거나 막힌 때)
export const writeSave = (state, i = slot) => tx('readwrite', (s) => s.put(pack(state), 'slot' + i)).then(() => true, () => { onFail(); return null; });
// 창이 닫히는 순간의 진행은 따로 한 벌, 그 자리에서 끝나는 방법(localStorage)으로 적는다. 왜: 보통 저장은 조금 걸려서, 느린 컴퓨터에서 새로 고치면 끝나기 전에 새 화면이 앞의 것을 읽었다
const LAST = 'dungeon.last';
export function lastSave(state, i = slot) { try { localStorage.setItem(LAST + i, JSON.stringify(pack(state))); } catch { /* 보통 저장만으로 */ } }
const dropLast = (i) => { try { localStorage.removeItem(LAST + i); } catch { /* 없음 */ } };
export async function catchUp() {   // 다음에 열 때 보통 저장보다 나중 것이면 옮겨 담고 지운다. 저장이 없는 칸(지운 칸)은 되살리지 않는다
  for (let i = 0; i < SLOTS; i++) { let q = null; try { q = JSON.parse(localStorage.getItem(LAST + i)); } catch { /* 깨졌으면 버린다 */ } if (!q) continue; const was = await loadSave(i); if (q.v === 1 && q.state && was && q.at > was.at) await tx('readwrite', (s) => s.put(q, 'slot' + i)).catch(() => null); dropLast(i); }
}
// 지우거나 덮어쓰기 전의 진행을 칸마다 하나씩 남겨 둔다(DGE-10). 왜: 셋 중 엉뚱한 칸을 지우면 몇 시간이 한 번에 사라졌다
export const putSave = (state, old, i) => (dropLast(i), tx('readwrite', (s) => { if (old) s.put(pack(old), 'slot' + i + 'x'); if (!state) { s.delete('slot' + i + 'b'); return s.delete('slot' + i); } s.put(pack(state), 'slot' + i + 'b'); return s.put(pack(state), 'slot' + i); })).then(() => true, () => { onFail(); return null; });
export const loadOld = (i) => tx('readonly', (s) => s.get('slot' + i + 'x')).catch(() => null);
export const dropOld = (i) => tx('readwrite', (s) => s.delete('slot' + i + 'x')).catch(() => null);
// 이어하기를 누를 때마다 그때의 진행을 한 벌 더 둔다. 저장이 깨져 읽을 수 없으면 그것으로 잇는다
export const keepCopy = (state, i = slot) => tx('readwrite', (s) => s.put(pack(state), 'slot' + i + 'b')).catch(() => null);
export const loadCopy = (i = slot) => tx('readonly', (s) => s.get('slot' + i + 'b')).catch(() => null);

// ───────── 창을 둘 열었을 때 ─────────
// 같은 칸을 두 창에서 하면 서로 덮어써 한쪽 진행이 사라진다. 나중에 이어 한 창이 이어받고, 앞의 창은 마지막으로 저장한 뒤 멈춘다.
let waitOk = null; const ME = Math.random().toString(36).slice(2), bus = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cic-dungeon') : null;
const tell = (m) => bus?.postMessage({ me: ME, ...m });
export function claim(i) { if (!bus) return Promise.resolve(); return new Promise((r) => { waitOk = r; tell({ play: i }); setTimeout(r, 250); }); }   // 앞의 창이 「저장했다」고 답하거나 0.25초가 지나면 읽는다
export function onTaken(playing, fn) { if (bus) bus.onmessage = async ({ data: m }) => { if (!m || m.me === ME) return; if (m.done === ME) waitOk?.(); else if (m.play === slot && playing()) { await writeSave(playing()); fn(); tell({ done: m.me }); } }; }

// ───────── 저장 파일 ─────────
const MARK = 'cic-dungeon-save', MAX = 20e6;
export const toFile = (state) => new Blob([JSON.stringify({ kind: MARK, v: 1, state: { ...state, fx: [] } })], { type: 'application/json' });
// 불러온 파일 거르기: 크기·표시·값의 종류를 보고, 화면에 코드로 끼어들 수 있는 글자가 하나라도 있으면 통째로 받지 않는다
export async function checkFile(file) {
  if (!file || file.size > MAX) throw new Error('저장 파일이 아니거나 너무 크다');
  let j; try { j = JSON.parse(await file.text()); } catch { throw new Error('읽을 수 없는 파일이다'); }
  if (j?.kind !== MARK || j.v !== 1 || !j.state || typeof j.state !== 'object') throw new Error('이 게임의 저장 파일이 아니다');
  let n = 0; const bad = () => { throw new Error('저장 파일의 내용이 바르지 않다'); };
  const word = (t) => { if (t.length > 200 || /[<>"'`&\\]/.test(t) || t === '__proto__' || t === 'constructor' || t === 'prototype') bad(); };
  const walk = (v, deep) => {
    if (++n > 2e6 || deep > 14) bad();
    if (typeof v === 'string') word(v); else if (typeof v === 'number') { if (!Number.isFinite(v)) bad(); } else if (Array.isArray(v)) for (const x of v) walk(x, deep + 1); else if (v && typeof v === 'object') for (const k of Object.keys(v)) { word(k); walk(v[k], deep + 1); } else if (v !== null && typeof v !== 'boolean') bad();
  };
  walk(j.state, 0); return j.state;
}
