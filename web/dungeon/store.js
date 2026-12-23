// 저장 — 내 브라우저 안(IndexedDB)에만 둔다. 서버로 보내지 않는다(DGE-03, 설계 승인 「바뀌는 정보」).
// 존재 이유: 창을 닫았다 열어도 하던 판(장비·지식·스킬·균열 진행)이 그대로 이어지게 한다.
//   칸이 셋이라 새로 시작해도 하던 것이 남고, 파일로 내보내 두면 브라우저 자료를 지우거나 컴퓨터를 바꿔도 잃지 않는다(DGE-10).
// 바뀌는 정보: 저장 칸 셋, 지금 쓰는 칸 번호(localStorage). 보안·개인정보: 이름·연락처는 담지 않는다. 불러온 파일은 남이 만든 것일 수 있어 checkFile 로 거른 뒤에만 쓴다.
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
  });
}
export const loadSave = (i = slot) => tx('readonly', (s) => s.get('slot' + i)).catch(() => null);
export const writeSave = (state, i = slot) => tx('readwrite', (s) => s.put({ v: 1, at: Date.now(), state: { ...state, fx: [] } }, 'slot' + i)).catch(() => null);
export const clearSave = (i = slot) => tx('readwrite', (s) => s.delete('slot' + i)).catch(() => null);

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
