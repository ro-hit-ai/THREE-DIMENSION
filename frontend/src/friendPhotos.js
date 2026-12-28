// A photo on the page for invited friends (docs/FRIENDS_ONLINE.md). The usual backend stores a photo and measures it step by step; there the photo is sent once,
// measured in memory and not kept, and one answer holds all of it. This browser keeps that answer (never the photo itself), so these functions give what the
// usual addresses give (api.js) without asking anyone again.
import { createKeep } from './keep.js';

export const MAX_SIDE = 2200, MOST_BYTES = 3.9 * 1024 * 1024, NOW = 'photo-avatar';
const key = (id) => `face:${id}`, good = (body) => ({ ok: true, status: 200, body }), gone = () => ({ ok: false, status: 404, body: { error: { message: 'This photo face is not in this browser any more.' } } });

/** The photo as it is sent: upright, not larger than needed, and drawn anew, so where and when it was taken is not in it. null: not a picture this browser can open. */
export async function smaller(file, { doc = document, open = (f) => createImageBitmap(f, { imageOrientation: 'from-image' }) } = {}) {
  const img = await open(file).catch(() => null);
  if (!img?.width) return null;
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height)), c = Object.assign(doc.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); img.close?.();
  for (const q of [0.92, 0.8, 0.6]) { const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (b && b.size <= MOST_BYTES) return b; }
  return null;
}

/** post (blob) -> { ok, status, body }, the answer of /api/photo-avatar; keep: createKeep's; storage: localStorage. */
export function createFriendPhotos({ post, keep = createKeep('pictures'), storage = globalThis.localStorage, shrink = smaller, newId = () => crypto.randomUUID().replaceAll('-', '') }) {
  const here = new Map(); // also when the browser keeps nothing (a private window)
  const read = async (id) => { if (!here.has(id)) { const r = await keep.get(key(id)); if (r?.face?.picture) here.set(id, r); } return here.get(id) ?? null; };
  const write = (r) => { here.set(r.id, r); return keep.put(key(r.id), r); };
  const now = () => { try { return storage.getItem(NOW); } catch { return null; } };
  const listed = () => { try { return JSON.parse(storage.getItem(`${NOW}s`)) ?? []; } catch { return []; } };
  const set = (k, v) => { try { if (v) storage.setItem(k, v); else storage.removeItem(k); } catch { /* not kept */ } };
  const info = (r) => ({ id: r.id, photo_url: r.face.picture, image: { width: r.face.size, height: r.face.size }, faces: [], checks: r.checks ?? [] }); // the face is what is left of the photo

  return {
    async send(file) {
      const blob = await shrink(file);
      if (!blob) return { ok: false, status: 415, body: { error: { message: 'This photo could not be opened. Try another one, or take a new one.' } } };
      const r = await post(blob);
      if (!r.ok || !r.body?.face) return r.ok ? { ok: false, status: 500, body: null } : r;
      const { image, faces, checks, spec, notes, measurements, face } = r.body, id = newId();
      await write({ id, checks, spec, notes, measurements, face, kept: null });
      set(`${NOW}s`, JSON.stringify([...listed(), id]));
      return { ok: true, status: 201, body: { id, image, faces, checks } };
    },
    async info(id) { const r = await read(id); return r ? good(info(r)) : gone(); },
    /** As it was measured. */
    async spec(id) { const r = await read(id); return r ? good({ spec: r.spec, notes: r.notes, measurements: r.measurements }) : gone(); },
    async face(id) { const r = await read(id); return r ? good({ ...r.face, url: r.face.picture }) : gone(); },
    async remove(id) { here.delete(id); if (now() === id) set(NOW, null); set(`${NOW}s`, JSON.stringify(listed().filter((x) => x !== id))); return (await keep.remove(key(id))) ? { ok: true, status: 204, body: null } : { ok: false, status: 0, body: null }; },
    /** The avatar on the stage: put there again next time. id null: it is from no photo any more. */
    onStage(id) { set(NOW, id); },
    /** What the person changed on it: { kind, spec, on }. */
    async change(id, kept) { const r = await read(id); if (r) await write({ ...r, kept }); },
    /** The one that was on the stage last time, or null. */
    async last() { const id = now(); return id ? read(id) : null; },
    /** Faces no avatar needs any more go. */
    async tidy(needed) { for (const id of listed()) if (!needed.has(id)) await this.remove(id); },
  };
}
