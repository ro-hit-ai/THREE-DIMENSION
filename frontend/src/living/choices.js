// What the quick choices of each part are, and what they do. No page needed, so the tests can press them.
import { startOf } from '../avatar/faces.js';
import { WARDROBE } from '../avatar/wardrobe.js';

export const SKIN = [['#f6dcc8', 'Porcelain'], ['#eec4a2', 'Light'], ['#dba981', 'Warm beige'], ['#c68e62', 'Tan'], ['#a66e45', 'Caramel'], ['#85532f', 'Brown'], ['#643c22', 'Deep brown'], ['#452a1b', 'Dark']];
export const HAIR = [['#17120f', 'Black'], ['#3b2417', 'Dark brown'], ['#6b4226', 'Brown'], ['#9a7550', 'Light brown'], ['#d6b370', 'Blond'], ['#a8431f', 'Red'], ['#9c9c9c', 'Grey'], ['#ececec', 'White'], ['#ff4fa3', 'Pink'], ['#8b3ff2', 'Purple'], ['#2f7de0', 'Blue']];
export const CLOTH = [['#f4f1ea', 'White'], ['#1b1d22', 'Black'], ['#6f7683', 'Grey'], ['#27324a', 'Navy'], ['#3f6fb5', 'Blue'], ['#2f7d6b', 'Teal'], ['#5b7a4a', 'Olive'], ['#e0a63a', 'Mustard'], ['#c4593a', 'Rust'], ['#a4243b', 'Red'], ['#e58fb1', 'Pink'], ['#6d4bc3', 'Purple']];
const BEARDS = [['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['beard', 'Full beard']];

/**
 * @param from { kind, canWear, hairStyles: [[value, name]], spec(), look(), hairImage(style), wearImage(what, value) }
 * @param to { spec(patch), look(patch) }: makes the change
 * @returns groups for fan.js, or [] when this body has no such choices
 */
export function choicesOf(part, from, to) {
  const same = (a, b) => (a ?? '').toLowerCase() === b;
  const colours = (label, list, now, pick) => ({ label, colours: true, items: list.map(([colour, name]) => ({ label: name, colour, on: () => same(now(), colour), pick: () => pick(colour) })) });
  const tiles = (label, list, now, pick, image = () => null) => ({ label, items: list.map(([value, name]) => ({ label: name, image: image(value), on: () => now() === value, pick: () => pick(value) })) });
  const ofSpec = (key) => [() => from.spec()[key], (v) => to.spec({ [key]: v })], ofLook = (key) => [() => from.look()[key], (v) => to.look({ [key]: v })];
  const skin = () => colours('Skin colour', SKIN, ...ofSpec('skin_tone'));
  if (part === 'hair') return [tiles('Hairstyle', from.hairStyles.map(([v, l]) => [v, v === 'photo' ? 'My own' : l]), ...ofSpec('hair_style'), from.hairImage), colours('Hair colour', HAIR, ...ofSpec('hair_color'))];
  if (part === 'skin') return [skin()];
  if (part === 'face') return [...(from.faces?.length ? [tiles('Ready face', from.faces, () => from.spec().ready_face, (v) => to.spec({ ready_face: v, ...startOf(from.kind, v) }), from.faceImage)] : []), ...(from.kind === 'male' ? [tiles('Facial hair', BEARDS, ...ofSpec('facial_hair'), (v) => `/ui/beard-${v}.webp?v=11`)] : []), skin()];
  if (!from.canWear) return [];
  if (part === 'top') return [tiles('Over the shirt', WARDROBE.layer.map(([v, l]) => [v, v === 'none' ? 'Just the shirt' : l]), ...ofLook('layer'), (v) => from.wearImage('layer', v)), colours(from.look().layer === 'none' ? 'Shirt colour' : 'Colour', CLOTH, () => from.look()[from.look().layer === 'none' ? 'topColor' : 'layerColor'], (v) => to.look({ [from.look().layer === 'none' ? 'topColor' : 'layerColor']: v }))];
  if (part === 'bottom') return [tiles('Trousers or a skirt', WARDROBE.bottom, ...ofLook('bottom'), (v) => from.wearImage('bottom', v)), colours('Colour', CLOTH, ...ofLook('bottomColor'))];
  if (part === 'shoes') return [colours('Shoe colour', CLOTH, ...ofLook('shoeColor'))];
  return [];
}
