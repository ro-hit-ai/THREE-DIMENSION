// What the avatar can wear: the catalogue, the checks and the ready-made looks. Data and pure functions only (drawn by outfit.js, chosen in dressUp.js).
// A look is kept in this browser (localStorage), not on the backend: nothing about it comes from the photo.

import { CATALOG } from '../tryon/items.js';

/** Magic Mirror's own pieces (tryon/items.js), worn on the avatar too: [id, label, icon]. Drawn by avatar/mirrorWear.js. */
const mirror = (list) => list.map((i) => [i.id, i.lens === 'sun' ? i.name : `${i.name} ${i.stone ?? i.dial ?? i.metal}`, '🪞']);
export const FROM_MIRROR = Object.freeze({ eyewear: mirror(CATALOG.glasses), earrings: mirror(CATALOG.earrings), necklace: mirror(CATALOG.necklaces), wrist: mirror(CATALOG.watches), rings: mirror(CATALOG.rings) });
/** Whether a value is one of Magic Mirror's pieces. */
export const fromMirror = (v) => Object.values(FROM_MIRROR).some((l) => l.some(([id]) => id === v));

/** Every choice as [value, label, icon]. The first one is what the avatar has without dressing up. */
export const WARDROBE = {
  pattern: [['plain', 'Plain', '⬜'], ['stripes', 'Stripes', '🦓'], ['pinstripe', 'Pinstripe', '📏'], ['check', 'Check', '🏁'], ['dots', 'Dots', '⚪'], ['hearts', 'Hearts', '💗'], ['floral', 'Floral', '🌺'],
    ['zigzag', 'Zigzag', '⚡'], ['camo', 'Camo', '🪖'], ['tiedye', 'Tie-dye', '🌀'], ['rainbow', 'Rainbow', '🌈'], ['galaxy', 'Galaxy', '🌌'], ['sequins', 'Sequins', '✨']],
  bottom: [['trousers', 'Trousers', '👖'], ['skirt', 'Skirt', '🩳'], ['longskirt', 'Long skirt', '👗']],
  legs: [['bare', 'Bare legs', '🦵'], ['leggings', 'Leggings', '🧦'], ['trousers', 'Trousers', '👖']], // under a skirt
  layer: [['none', 'None', '🚫'], ['jacket', 'Jacket', '🧥'], ['blazer', 'Blazer', '🤵'], ['overcoat', 'Overcoat', '🧥'], ['denim', 'Denim', '👖'], ['waistcoat', 'Waistcoat', '🦺'], ['nehru', 'Nehru jacket', '🦺'], ['sweater', 'Sweater', '🧶'], ['hoodie', 'Hoodie', '🐻'], ['kurta', 'Kurta', '🪔'], ['sherwani', 'Sherwani', '👑'], ['anarkali', 'Anarkali', '💃'], ['cape', 'Cape', '🦸']],
  neckwear: [['none', 'None', '🚫'], ['tie', 'Tie', '👔'], ['bowtie', 'Bow tie', '🎀'], ['scarf', 'Scarf', '🧣']],
  hat: [['none', 'None', '🚫'], ['cap', 'Cap', '🧢'], ['beanie', 'Beanie', '🧶'], ['tophat', 'Top hat', '🎩'], ['cowboy', 'Cowboy', '🤠'], ['turban', 'Turban', '👳'], ['graduate', 'Graduate', '🎓'], ['party', 'Party', '🥳'],
    ['crown', 'Crown', '👑'], ['flowers', 'Flowers', '🌸'], ['headphones', 'Headphones', '🎧'], ['cat', 'Cat ears', '🐱'], ['bunny', 'Bunny', '🐰'], ['halo', 'Halo', '😇']],
  eyewear: [['photo', 'My own', '🙂'], ['none', 'None', '🚫'], ['round', 'Round', '🕶️'], ['aviator', 'Aviator', '✈️'], ['square', 'Square', '😎'], ['cateye', 'Cat-eye', '😼'], ['heart', 'Hearts', '😍'], ['star', 'Stars', '🤩'], ...FROM_MIRROR.eyewear],
  necklace: [['none', 'None', '🚫'], ['chain', 'Chain', '⛓️'], ['pendant', 'Pendant', '💎'], ['pearls', 'Pearls', '🦪'], ['beads', 'Beads', '📿'], ['bling', 'Big bling', '🤑'], ...FROM_MIRROR.necklace],
  earrings: [['none', 'None', '🚫'], ['studs', 'Studs', '💠'], ['hoops', 'Hoops', '⭕'], ['drops', 'Drops', '💧'], ['jhumka', 'Jhumka', '🔔'], ...FROM_MIRROR.earrings],
  wrist: [['none', 'None', '🚫'], ['watch', 'Watch', '⌚'], ['bangles', 'Bangles', '⭕'], ['beads', 'Beads', '📿'], ['cuff', 'Cuff', '🔗'], ...FROM_MIRROR.wrist],
  rings: [['none', 'None', '🚫'], ['band', 'Band', '💍'], ['gem', 'Gem', '💎'], ['many', 'Many', '🖐️'], ...FROM_MIRROR.rings],
  nosepin: [['none', 'None', '🚫'], ['stud', 'Stud', '✨'], ['ring', 'Ring', '⭕']],
  metal: [['gold', 'Gold', '🥇'], ['silver', 'Silver', '🥈'], ['rose', 'Rose gold', '🌹'], ['black', 'Black', '🖤']],
  hairFx: [['none', 'Natural', '💇'], ['tips', 'Dipped tips', '🖌️'], ['streaks', 'Streaks', '🎨'], ['rainbow', 'Rainbow', '🌈']],
  backdrop: [['studio', 'Studio', '⬜'], ['sunset', 'Sunset', '🌇'], ['beach', 'Beach', '🏖️'], ['cafe', 'Café', '☕'], ['stage', 'Stage', '🎤'], ['rooftop', 'Rooftop', '🌃'], ['disco', 'Disco', '🪩'], ['space', 'Space', '🚀'], ['forest', 'Forest', '🌲'], ['candy', 'Candy', '🍭'], ['festival', 'Festival', '🪔']],
};
export const PATTERNS = WARDROBE.pattern.map(([v]) => v);
export const METALS = { gold: '#e0a63a', silver: '#d5dae1', rose: '#dc9a86', black: '#2a2c31' };

/** null as a colour: the clothes as the body came with them. */
export const DEFAULT_LOOK = Object.freeze({
  topColor: null, topColor2: '#ffffff', topPattern: 'plain', print: '',
  bottom: 'trousers', bottomColor: null, bottomColor2: '#ffffff', bottomPattern: 'plain', legs: 'bare', legColor: '#1d1f26', shoeColor: null,
  layer: 'none', layerColor: '#27324a', layerColor2: '#e8c46a', layerPattern: 'plain',
  neckwear: 'none', neckColor: '#c0263c', neckColor2: '#ffffff', neckPattern: 'plain',
  hat: 'none', hatColor: '#e0483e', eyewear: 'photo', eyeColor: '#16181d',
  necklace: 'none', earrings: 'none', wrist: 'none', rings: 'none', nosepin: 'none', metal: 'gold', gemColor: '#d81f4a',
  hairFx: 'none', hairFxColor: '#ff4fa3', backdrop: 'studio',
});
/** What somebody new starts in, on each body: dressed for the evening. Whoever was here before keeps their own (dressUp.js, startLook). */
export const START_LOOKS = Object.freeze({
  male: Object.freeze({ topColor: '#5a1f2b', bottomColor: '#1b1e25', shoeColor: '#2a1a12', layer: 'blazer', layerColor: '#1f2a44', layerColor2: '#151d30', wrist: 'watch', metal: 'gold' }),
  female: Object.freeze({ topColor: '#14564c', bottom: 'skirt', bottomColor: '#17181d', legs: 'bare', shoeColor: '#14110f', necklace: 'pendant', earrings: 'hoops', wrist: 'cuff', metal: 'gold', gemColor: '#1f8a6a' }),
});
const HEX = /^#[0-9a-f]{6}$/i;
const LISTS = { topPattern: 'pattern', bottomPattern: 'pattern', layerPattern: 'pattern', neckPattern: 'pattern' };
export const PRINT_LENGTH = 10; // characters on the chest

/** Missing or odd values become the default ones. Never throws. */
export function normalizeLook(look) {
  const out = { ...DEFAULT_LOOK };
  if (!look || typeof look !== 'object') return out;
  for (const k of Object.keys(DEFAULT_LOOK)) {
    const v = look[k];
    if (k === 'print') { if (typeof v === 'string') out.print = [...v.replace(/\s+/g, ' ').trim()].slice(0, PRINT_LENGTH).join(''); }
    else if (/Color2?$/.test(k)) { if (typeof v === 'string' && HEX.test(v)) out[k] = v.toLowerCase(); }
    else if (WARDROBE[LISTS[k] ?? k].some(([name]) => name === v)) out[k] = v;
  }
  return out;
}

/** The groups of ready-made looks, in the order they are shown. The last one stays folded. */
export const LOOK_GROUPS = ['Everyday', 'Work and evening', 'Celebrations', 'Costumes and fun'];
/** Ready-made looks. hair: { hair_style, hair_color } for the character panel; left out: the hair stays as it is. */
export const LOOKS = [
  { name: 'Me', group: 'Everyday', icon: '🙂', look: {} },
  { name: 'Weekend', group: 'Everyday', icon: '👕', look: { topColor: '#e9e6df', bottomColor: '#2f3a48', shoeColor: '#e6e3dc', layer: 'hoodie', layerColor: '#4a4e52', layerColor2: '#23262a' } },
  { name: 'Smart casual', group: 'Everyday', icon: '👔', look: { topColor: '#e8e4da', bottomColor: '#2b2f36', shoeColor: '#4a3222', layer: 'blazer', layerColor: '#7a6650', layerColor2: '#5e4d3b', wrist: 'watch', metal: 'silver' } },
  { name: 'Leather', group: 'Everyday', icon: '🧥', look: { topColor: '#d9d6cf', bottomColor: '#2c3644', shoeColor: '#2a211c', layer: 'jacket', layerColor: '#241f1d', layerColor2: '#8d8a84' } },
  { name: 'Linen', group: 'Everyday', icon: '☀️', look: { topColor: '#d8cdb8', bottomColor: '#8b7d68', shoeColor: '#6b4a32', wrist: 'watch' } },
  { name: 'Autumn', group: 'Everyday', icon: '🍂', look: { topColor: '#e4ddcf', bottomColor: '#2d3138', shoeColor: '#4a3222', layer: 'jacket', layerColor: '#46523f', layerColor2: '#2e372a' } },
  { name: 'Denim', group: 'Everyday', icon: '👖', look: { topColor: '#e9e6df', bottomColor: '#23262c', shoeColor: '#6b4a32', layer: 'denim', layerColor: '#3f5f86', layerColor2: '#c98f4a', wrist: 'watch', metal: 'silver' } },
  { name: 'Roll neck', group: 'Everyday', icon: '🧶', look: { topColor: '#e2d8c3', bottomColor: '#39404c', shoeColor: '#4a3222', layer: 'sweater', layerColor: '#e2d8c3', layerColor2: '#a9833f', wrist: 'watch' } },
  { name: 'Overcoat', group: 'Work and evening', icon: '🧥', look: { topColor: '#e8e4da', bottomColor: '#23262c', shoeColor: '#2a1f1a', layer: 'overcoat', layerColor: '#b08a5c', layerColor2: '#5e4d3b', wrist: 'watch' } },
  { name: 'Office', group: 'Work and evening', icon: '💼', look: { topColor: '#cdd8e3', bottomColor: '#3a3f47', shoeColor: '#2a1f1a', layer: 'blazer', layerColor: '#3a3f47', layerColor2: '#2a2e34', neckwear: 'tie', neckColor: '#26354d', wrist: 'watch', metal: 'silver' } },
  { name: 'Boss', group: 'Work and evening', icon: '💼', look: { topColor: '#ffffff', bottomColor: '#20283a', shoeColor: '#5b2f18', layer: 'blazer', layerColor: '#20283a', layerColor2: '#151b29', neckwear: 'tie', neckColor: '#6a1f2c', wrist: 'watch' } },
  { name: 'Dinner', group: 'Work and evening', icon: '🍷', look: { topColor: '#2a2d33', bottomColor: '#15171b', shoeColor: '#14110f', layer: 'blazer', layerColor: '#17191d', layerColor2: '#0d0e10', wrist: 'watch', metal: 'silver' } },
  { name: 'Evening', group: 'Work and evening', icon: '🌙', look: { topColor: '#5a1f2b', bottomColor: '#17181c', shoeColor: '#14110f', layer: 'waistcoat', layerColor: '#26282d', layerColor2: '#17181c', wrist: 'watch' } },
  { name: 'Black tie', group: 'Work and evening', icon: '🎩', look: { topColor: '#f4f2ed', bottomColor: '#121316', shoeColor: '#0f0f10', layer: 'blazer', layerColor: '#141518', layerColor2: '#0a0a0c', neckwear: 'bowtie', neckColor: '#121316' } },
  { name: 'Kurta', group: 'Celebrations', icon: '🪔', look: { topColor: '#efe8da', bottomColor: '#efe8da', shoeColor: '#6b4a2f', layer: 'kurta', layerColor: '#e6dcc6', layerColor2: '#a9833f', wrist: 'watch' } },
  { name: 'Sherwani', group: 'Celebrations', icon: '👑', look: { topColor: '#efe6d2', bottomColor: '#efe6d2', shoeColor: '#7a5631', layer: 'sherwani', layerColor: '#d9ccb0', layerColor2: '#a9833f', rings: 'band' } },
  { name: 'Bandhgala', group: 'Celebrations', icon: '✨', look: { topColor: '#1c2738', bottomColor: '#1c2738', shoeColor: '#2a1f1a', layer: 'sherwani', layerColor: '#1c2738', layerColor2: '#b39a63', wrist: 'watch' } },
  { name: 'Nehru jacket', group: 'Celebrations', icon: '✨', look: { topColor: '#efe8da', bottomColor: '#efe8da', shoeColor: '#6b4a2f', layer: 'nehru', layerColor: '#6a1f2c', layerColor2: '#c09a52', wrist: 'watch' } },
  { name: 'Anarkali', group: 'Celebrations', icon: '💃', look: { topColor: '#efe8da', bottomColor: '#0f4546', shoeColor: '#b8934f', layer: 'anarkali', layerColor: '#14595a', layerColor2: '#d0a04e', earrings: 'jhumka', wrist: 'bangles' } },
  { name: 'Festive', group: 'Celebrations', icon: '🪔', look: { topColor: '#f3ecdd', bottomColor: '#f3ecdd', shoeColor: '#6b4a2f', layer: 'kurta', layerColor: '#b9822f', layerColor2: '#6a1f2c', wrist: 'watch' } },
  { name: 'Diwali', group: 'Celebrations', icon: '✨', look: { topColor: '#f0e7d3', bottomColor: '#f0e7d3', shoeColor: '#7a5631', layer: 'sherwani', layerColor: '#1f4038', layerColor2: '#b8934f', wrist: 'watch' } },
  { name: 'Royal', group: 'Celebrations', icon: '👑', look: { topColor: '#f1e6cf', bottomColor: '#f1e6cf', shoeColor: '#8a6a35', layer: 'sherwani', layerColor: '#5c1626', layerColor2: '#c09a52', hat: 'turban', hatColor: '#c8b48c', necklace: 'pearls', rings: 'gem' } },
  { name: 'Holi', group: 'Costumes and fun', icon: '🎨', hair: { hair_style: 'curly' }, look: { topColor: '#ffffff', bottomColor: '#ffffff', shoeColor: '#ffffff', layer: 'kurta', layerColor: '#ff5fa8', layerColor2: '#ffd23f', layerPattern: 'tiedye', eyewear: 'aviator', eyeColor: '#2f7de0', necklace: 'beads', gemColor: '#ff8a1f', wrist: 'beads', hairFx: 'streaks', hairFxColor: '#ff4fa3', backdrop: 'candy' } },
  { name: 'Winter', group: 'Costumes and fun', icon: '⛄', look: { topColor: '#e9eef5', bottomColor: '#2b3550', shoeColor: '#6d4527', layer: 'jacket', layerColor: '#1f6f54', layerColor2: '#e9eef5', neckwear: 'scarf', neckColor: '#c62333', neckColor2: '#ffffff', neckPattern: 'check', hat: 'beanie', hatColor: '#c62333', backdrop: 'forest' } },
  { name: 'Beach', group: 'Costumes and fun', icon: '🏝️', hair: { hair_style: 'curly' }, look: { topColor: '#12a5a0', topColor2: '#ffd23f', topPattern: 'floral', bottomColor: '#f3e3c0', shoeColor: '#ffffff', eyewear: 'round', eyeColor: '#ff7a3d', necklace: 'beads', backdrop: 'beach' } },
  { name: 'Rockstar', group: 'Costumes and fun', icon: '🎸', hair: { hair_style: 'spiky' }, look: { topColor: '#17181c', topColor2: '#c9ccd4', print: '⚡', bottomColor: '#1c1d22', shoeColor: '#7a1420', layer: 'jacket', layerColor: '#1b1b1f', layerColor2: '#c9ccd4', eyewear: 'aviator', necklace: 'chain', earrings: 'hoops', rings: 'many', wrist: 'cuff', metal: 'silver', hairFx: 'streaks', hairFxColor: '#e0203c', backdrop: 'disco' } },
  { name: 'Hip-hop', group: 'Costumes and fun', icon: '🎤', look: { topColor: '#ffffff', bottomColor: '#38405a', shoeColor: '#ffffff', layer: 'hoodie', layerColor: '#7b3ff2', layerColor2: '#ffd23f', print: '🔥', hat: 'cap', hatColor: '#111216', necklace: 'bling', wrist: 'watch', rings: 'many', backdrop: 'candy' } },
  { name: 'Cowboy', group: 'Costumes and fun', icon: '🤠', look: { topColor: '#b3352c', topColor2: '#24180f', topPattern: 'check', bottomColor: '#3d5a8a', shoeColor: '#6b3d1c', layer: 'waistcoat', layerColor: '#7a4a23', layerColor2: '#4f2e14', hat: 'cowboy', hatColor: '#8a5a2b', backdrop: 'sunset' } },
  { name: 'Hippie', group: 'Costumes and fun', icon: '✌️', hair: { hair_style: 'bob' }, look: { topColor: '#ff8a3d', topColor2: '#7b3ff2', topPattern: 'tiedye', bottomColor: '#5b7fae', shoeColor: '#a9743f', hat: 'flowers', eyewear: 'round', eyeColor: '#c04fd8', necklace: 'beads', wrist: 'beads', backdrop: 'sunset' } },
  { name: 'Party', group: 'Costumes and fun', icon: '🥳', hair: { hair_style: 'afro' }, look: { topColor: '#ff3d9a', topColor2: '#ffe45c', topPattern: 'sequins', bottomColor: '#5a2bd6', shoeColor: '#ffffff', hat: 'party', hatColor: '#ffcf33', eyewear: 'star', eyeColor: '#ffcf33', necklace: 'bling', backdrop: 'disco' } },
  { name: 'Pop star', group: 'Costumes and fun', icon: '💃', hair: { hair_style: 'bob', hair_color: '#ff4fa3' }, look: { topColor: '#17181c', topColor2: '#ff4fa3', topPattern: 'sequins', bottom: 'skirt', bottomColor: '#ff4fa3', bottomColor2: '#ffffff', bottomPattern: 'dots', legs: 'leggings', legColor: '#17181c', shoeColor: '#17181c', eyewear: 'heart', eyeColor: '#ff4fa3', earrings: 'hoops', necklace: 'pendant', wrist: 'bangles', metal: 'silver', gemColor: '#ff4fa3', backdrop: 'disco' } },
  { name: 'Birthday', group: 'Costumes and fun', icon: '🎂', hair: { hair_style: 'wavy' }, look: { topColor: '#ffffff', topColor2: '#ff7a3d', topPattern: 'rainbow', print: '🎂', bottomColor: '#3d5a8a', shoeColor: '#ffcf33', neckwear: 'bowtie', neckColor: '#7b3ff2', hat: 'party', hatColor: '#ff4fa3', eyewear: 'star', eyeColor: '#ffcf33', backdrop: 'candy' } },
  { name: 'Graduate', group: 'Costumes and fun', icon: '🎓', hair: { hair_style: 'short' }, look: { topColor: '#ffffff', bottomColor: '#20283a', shoeColor: '#17181c', layer: 'blazer', layerColor: '#17181c', layerColor2: '#2b2d35', neckwear: 'tie', neckColor: '#2f5fc0', neckColor2: '#e8c46a', neckPattern: 'stripes', hat: 'graduate', hatColor: '#17181c', wrist: 'watch', backdrop: 'forest' } },
  { name: 'Hero', group: 'Costumes and fun', icon: '🦸', look: { topColor: '#1746c7', print: '⭐', bottomColor: '#1746c7', shoeColor: '#d3182b', layer: 'cape', layerColor: '#d3182b', backdrop: 'space' } },
];

const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
/** Clothes that go together: [shirt, over it, trim, trousers, shoes, scarf or tie]. */
const TOGETHER = [
  ['#e9e6df', '#27324a', '#1b2436', '#3a3f47', '#4a3222', '#6a1f2c'], ['#d9d6cf', '#241f1d', '#8d8a84', '#2c3644', '#2a211c', '#4a4742'], ['#e4ddcf', '#7d5f3e', '#4f3b27', '#2d3138', '#4a3222', '#2f4a40'],
  ['#cdd8e3', '#3a3f47', '#2a2e34', '#20283a', '#2a1f1a', '#26354d'], ['#f4f1ea', '#2f4a40', '#b08d4f', '#d8c9ae', '#6b4a2f', '#b08d4f'], ['#2a2d33', '#5a1f2b', '#17181c', '#17181c', '#14110f', '#8a8377'],
  ['#d8cdb8', '#6b7268', '#3f463d', '#4a4036', '#6b4a32', '#a65a3a'], ['#efe8da', '#5b6f86', '#d8c9ae', '#efe8da', '#7a5631', '#6a1f2c'],
];
/** A random outfit one could go out in: colours that go together, at most one thing over the shirt, and few extras. rand() gives 0..1. */
export function surpriseLook(rand = Math.random) {
  const [top, over, trim, bottom, shoes, neck] = pick(TOGETHER, rand), layer = pick(['none', 'jacket', 'blazer', 'overcoat', 'denim', 'waistcoat', 'hoodie', 'sweater', 'kurta', 'nehru'], rand), smart = ['blazer', 'waistcoat'].includes(layer);
  return normalizeLook({
    topColor: top, bottomColor: bottom, shoeColor: shoes, layer, layerColor: over, layerColor2: trim, topPattern: layer === 'none' && rand() < 0.3 ? 'pinstripe' : 'plain', topColor2: over,
    neckwear: smart && rand() < 0.4 ? 'tie' : 'none', neckColor: neck, neckColor2: trim,
    eyewear: rand() < 0.15 ? pick(['round', 'aviator', 'square'], rand) : 'photo', wrist: rand() < 0.5 ? 'watch' : 'none', metal: pick(['gold', 'silver'], rand),
  });
}
