// Keeps things too large for localStorage (pictures, saved avatars) in this browser, on this computer (IndexedDB). Nothing is sent anywhere.
// In a private window, or when the browser refuses, get() finds nothing and put() answers false.
let opening = null;
const open = () => (opening ??= new Promise((resolve, reject) => {
  const r = indexedDB.open('avatar-studio', 1);
  r.onupgradeneeded = () => { for (const name of ['pictures', 'avatars']) if (!r.result.objectStoreNames.contains(name)) r.result.createObjectStore(name); };
  r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
}).catch((e) => { opening = null; throw e; }));
async function ask(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => { const t = db.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => resolve(r?.result); t.onerror = t.onabort = () => reject(t.error); });
}
export const createKeep = (store) => ({
  get: (key) => ask(store, 'readonly', (s) => s.get(key)).catch(() => undefined),
  all: () => ask(store, 'readonly', (s) => s.getAll()).catch(() => []),
  put: (key, value) => ask(store, 'readwrite', (s) => s.put(value, key)).then(() => true, (e) => { console.warn('not kept', e); return false; }),
  remove: (key) => ask(store, 'readwrite', (s) => s.delete(key)).then(() => true, () => false),
});
