// Keeps things too large for localStorage (pictures, saved avatars) in this browser, on this computer (IndexedDB). Nothing is sent anywhere.
// In a private window, or when the browser refuses, get() finds nothing and put() answers false.
const OURS = { name: 'avatar-studio', stores: ['pictures', 'avatars'] }, opening = {};
const open = ({ name, stores }) => (opening[name] ??= new Promise((resolve, reject) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { for (const s of stores) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
}).catch((e) => { delete opening[name]; throw e; }));
async function ask(where, store, mode, fn) {
  const db = await open(where);
  return new Promise((resolve, reject) => { const t = db.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => resolve(r?.result); t.onerror = t.onabort = () => reject(t.error); });
}
/** db: { name, stores }, for what is kept apart from the rest (wonders/jar/keep.js) */
export const createKeep = (store, db = OURS) => ({
  get: (key) => ask(db, store, 'readonly', (s) => s.get(key)).catch(() => undefined),
  all: () => ask(db, store, 'readonly', (s) => s.getAll()).catch(() => []),
  put: (key, value) => ask(db, store, 'readwrite', (s) => s.put(value, key)).then(() => true, (e) => { console.warn('not kept', e); return false; }),
  remove: (key) => ask(db, store, 'readwrite', (s) => s.delete(key)).then(() => true, () => false),
});
