// One's future self (docs/FUTURE_GATE.md): the same body, face and photo, with silver in the hair and the clothes of 2090. The face itself is left as it is.
import { normalizeLook } from '../../avatar/wardrobe.js';
import { normalizeSpec } from '../../avatar/spec.js';

const SILVER = [203, 207, 214], rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A hair colour, turned silver; a little of the old one stays in it. */
export const silver = (hex, k = 0.86) => `#${rgb(hex).map((v, i) => Math.round(v + (SILVER[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
/** me: { kind, spec, look } -> the same for the one one will be. */
export function olderOf(me) {
  const spec = normalizeSpec(me.spec), look = normalizeLook(me.look);
  return { kind: ['male', 'female', 'styled', 'mannequin'].includes(me.kind) ? me.kind : 'male', spec: { ...spec, hair_color: silver(spec.hair_color) },
    look: { ...look, topColor: '#e8ecf2', topPattern: 'plain', print: '', bottom: 'trousers', bottomColor: '#2a3146', bottomPattern: 'plain', shoeColor: '#dfe5ee', layer: 'overcoat', layerColor: '#aab8d0', layerColor2: '#5fd6e8', layerPattern: 'plain', neckwear: 'none', hat: 'none', wrist: 'cuff', metal: 'silver', hairFx: 'none' } };
}
/** Builds them. me also: photo { texture, options } | null. build: rooms/remote.js buildBody, or a test's. */
export async function meetOlder(me, renderer, build = null) {
  build ??= (await import('../../rooms/remote.js')).buildBody; const o = olderOf(me), a = await build(o.kind, o.spec, renderer); a.applySpec?.(o.spec); if (a.canWear) a.wear(o.look);
  if (me.photo?.texture) try { a.setPhotoFace?.({ ...me.photo.options, texture: me.photo.texture }); } catch (e) { console.warn('future: the photo face', e); a.setPhotoFace?.(null); }
  return a;
}
