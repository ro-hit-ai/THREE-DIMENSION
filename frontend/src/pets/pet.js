// A pet (docs/PETS.md): which animal, its coat, its name. No DOM and no three.js: the tests run it in node, and what another page sends is checked here.
import { cleanName } from '../rooms/group.js';

/** cry: what it says; high: metres to the top of its back; low: how far one bends to stroke it, 0..1. */
export const ANIMALS = {
  dog: { label: 'Dog', icon: '🐶', cry: 'Woof!', low: 0.25, coat: '#cf9350', second: '#fff4e2', pattern: 'socks', collar: '#d3182b', name: 'Bruno' },
  cat: { label: 'Cat', icon: '🐱', cry: 'Meow!', low: 0.8, coat: '#d98a3d', second: '#a85a1f', pattern: 'stripes', collar: '#2f7de0', name: 'Milo' },
  rabbit: { label: 'Rabbit', icon: '🐰', cry: 'Hop!', low: 1, coat: '#f4efe8', second: '#8f7763', pattern: 'patches', collar: '#ff4fa3', name: 'Coco' },
  // made of light (light/): no coat and no collar, but a colour of its light; high: where its name stands; hand: where it stands to be stroked (follow.js); tricks: those that suit it, in its own words
  lion: { label: 'Lion', icon: '🦁', cry: 'Rrroar!', low: 0.12, light: 'gold', name: 'Suri', high: 0.72, hand: { side: -1, gap: 0.68, ahead: 0.52 }, tricks: { sit: 'Sit', paw: 'Give paw', spin: 'Turn round', jump: 'Jump', speak: 'Roar', sleep: 'Sleep' } },
  elephant: { label: 'Elephant', icon: '🐘', cry: 'Prrooo!', low: 0.05, light: 'ivory', name: 'Moti', high: 0.8, hand: { side: -1, gap: 0.72, ahead: 0.55 }, tricks: { sit: 'Sit', paw: 'Raise trunk', spin: 'Turn round', speak: 'Trumpet', sleep: 'Sleep' } },
  whale: { label: 'Whale', icon: '🐋', cry: 'Oooooh', low: 0, light: 'blue', name: 'Nila', high: 1.62, hand: { side: -1, gap: 0.6, ahead: 0.5 }, tricks: { paw: 'Wave a fin', jump: 'Leap', spin: 'Swim round', roll: 'Roll over', speak: 'Sing', sleep: 'Rest' } },
};
export const ANIMAL_NAMES = Object.keys(ANIMALS);
export const isLight = (animal) => Object.hasOwn(ANIMALS, animal) && !!ANIMALS[animal].light;
export const FURRED = ANIMAL_NAMES.filter((a) => !isLight(a)), OF_LIGHT = ANIMAL_NAMES.filter(isLight);
/** The colours of light, quiet ones. core: where one looks straight at it, edge: along its rim. */
export const LIGHT_COLOURS = { gold: { label: 'Warm gold', core: '#f07a08', edge: '#ffbe4a' }, ivory: { label: 'Ivory', core: '#b8966a', edge: '#fff0d8' }, blue: { label: 'Blue', core: '#4a78b8', edge: '#cfe0f6' }, rose: { label: 'Rose', core: '#b85c70', edge: '#ffd8d2' } };
/** In this order in the shader of the coat (coat.js). */
export const PATTERNS = { plain: 'Plain', socks: 'Socks', patches: 'Patches', spots: 'Spots', stripes: 'Stripes', mask: 'Dark mask' };
export const PATTERN_NAMES = Object.keys(PATTERNS);
export const COATS = [['#f4efe8', 'White'], ['#ead2a8', 'Cream'], ['#cf9350', 'Golden'], ['#d98a3d', 'Ginger'], ['#a85a1f', 'Red'], ['#6a4329', 'Chocolate'], ['#8f7763', 'Fawn'], ['#8a8f98', 'Grey'], ['#4a4d55', 'Slate'], ['#25211f', 'Black']];
export const COLLARS = [['#d3182b', 'Red'], ['#ff7a3d', 'Orange'], ['#ffcf33', 'Yellow'], ['#4cc46a', 'Green'], ['#12a5a0', 'Teal'], ['#2f7de0', 'Blue'], ['#7b3ff2', 'Violet'], ['#ff4fa3', 'Pink']];
export const NAME_LENGTH = 16;
/** What a pet can be told to do, and how it is shown. 'love' is being stroked: anyone near may do that, the rest only its owner. */
export const TRICKS = { sit: ['🪑', 'Sit'], paw: ['🐾', 'Give paw'], spin: ['🌀', 'Spin'], jump: ['⬆️', 'Jump'], beg: ['🙏', 'Beg'], roll: ['🔄', 'Roll over'], speak: ['💬', 'Speak'], sleep: ['💤', 'Sleep'] };
export const LOVE = 'love';
/** [name, label] of what this animal can do. */
export const tricksOf = (animal) => (ANIMALS[animal]?.tricks ? Object.entries(ANIMALS[animal].tricks) : Object.entries(TRICKS).map(([k, [, label]]) => [k, label]));
/** What a pet does when its owner's avatar does this (avatar.gesture, or a sign on the square). */
export const REACTIONS = { wave: 'paw', hello: 'paw', laugh: 'jump', success: 'jump', dance: 'spin', disco: 'spin', robot: 'beg', bow: 'sit', heart: 'happy', smile: 'happy', mood_happy: 'happy', mood_surprised: 'happy' };

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v, or) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : or);
/** The standard pet of an animal. */
export const standardPet = (animal) => { if (isLight(animal)) return { animal, light: ANIMALS[animal].light, name: ANIMALS[animal].name }; const { coat, second, pattern, collar, name } = ANIMALS[animal]; return { animal, coat, second, pattern, collar, name }; };
/** Any input -> a pet that can be drawn, or null: no pet. */
export function normalizePet(p) {
  if (!p || typeof p !== 'object' || !Object.hasOwn(ANIMALS, p.animal)) return null;
  const own = standardPet(p.animal);
  const name = [...cleanName(p.name)].slice(0, NAME_LENGTH).join('').trim() || own.name; if (own.light) return { animal: p.animal, light: Object.hasOwn(LIGHT_COLOURS, p.light) ? p.light : own.light, name };
  return { animal: p.animal, coat: hex(p.coat, own.coat), second: hex(p.second, own.second), pattern: Object.hasOwn(PATTERNS, p.pattern) ? p.pattern : own.pattern, collar: hex(p.collar, own.collar), name };
}

const KEY = 'avatar-studio-pet';
/** { on, now: the animal, pets: { dog: {...}, ... } }: every animal keeps its own name and coat, so trying another one loses nothing. */
export function keptPets(storage) {
  let k = null; try { k = JSON.parse(storage.getItem(KEY)); } catch { /* not kept, or not readable */ }
  const pets = {}; for (const a of ANIMAL_NAMES) pets[a] = normalizePet({ ...k?.pets?.[a], animal: a });
  return { on: k?.on === true, now: Object.hasOwn(ANIMALS, k?.now) ? k.now : 'dog', pets };
}
export function keepPets(storage, k) { try { storage.setItem(KEY, JSON.stringify(k)); } catch { /* a private window: it just is not kept */ } }
