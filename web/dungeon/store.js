// 저장 — 내 브라우저 안(IndexedDB)에만 둔다. 서버로 보내지 않는다(DGE-03, 설계 승인 「바뀌는 정보」).
// 존재 이유: 창을 닫았다 열어도 하던 판(장비·지식·스킬·균열 진행)이 그대로 이어지게 한다.
const DB = 'cic-dungeon', STORE = 'save', KEY = 'slot0';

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
export const loadSave = () => tx('readonly', (s) => s.get(KEY)).catch(() => null);
export const writeSave = (state) => tx('readwrite', (s) => s.put({ v: 1, state: { ...state, fx: [] } }, KEY)).catch(() => null);
export const clearSave = () => tx('readwrite', (s) => s.delete(KEY)).catch(() => null);
