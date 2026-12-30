// What is in the Memory Jar (docs/MEMORY_JAR.md): kept in this browser, on this device, and nowhere else. A moment: { id, at, tall, from: 'mirror' | 'avatar', picture: a JPEG, mask, depth }.
import { createKeep } from '../../keep.js';
import { H, W } from './shape.js';

export const MOST = 24;
const good = (m) => !!m && typeof m.id === 'string' && Number.isFinite(m.at) && m.tall > 0.1 && m.tall < 4 && !!m.picture && m.mask?.length === W * H && m.depth?.length === W * H;
/** store: get, all, put, remove (keep.js); a jar of its own, so that nothing kept before is touched */
export function createJar({ store = createKeep('moments', { name: 'memory-jar', stores: ['moments'] }), now = Date.now, random = Math.random } = {}) {
  return {
    /** The oldest first; what cannot be read is left out. */
    async all() { return (await store.all()).filter(good).sort((a, b) => a.at - b.at); },
    /** -> { ok, id } or { ok: false, why } */
    async add(m) {
      const have = await store.all(); if (have.length >= MOST) return { ok: false, full: true, why: `The jar holds ${MOST} moments, and it is full. Open it and let one go first.` };
      const at = now(), id = `${at.toString(36)}-${Math.floor(random() * 1e9).toString(36)}`, kept = { ...m, id, at }; if (!good(kept)) return { ok: false, why: 'This moment could not be made.' };
      return (await store.put(id, kept)) ? { ok: true, id } : { ok: false, why: 'This browser keeps nothing just now (a private window, or no room left).' };
    },
    remove: (id) => store.remove(id),
  };
}
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** 'Today, 14:20' */
export function when(at, now = Date.now(), lang = undefined) { const a = new Date(at), days = Math.round((day(new Date(now)) - day(a)) / 864e5), time = a.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }); return `${days === 0 ? 'Today' : days === 1 ? 'Yesterday' : a.toLocaleDateString(lang, { day: 'numeric', month: 'long', ...(new Date(now).getFullYear() !== a.getFullYear() && { year: 'numeric' }) })}, ${time}`; }
