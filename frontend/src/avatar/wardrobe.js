// What the avatar can wear: the catalogue, the checks and the ready-made looks. Data and pure functions only (drawn by outfit.js, chosen in dressUp.js).
// A look is kept in this browser (localStorage), not on the backend: nothing about it comes from the photo.

/** Every choice as [value, label, icon]. The first one is what the avatar has without dressing up. */
export const WARDROBE = {
  pattern: [['plain', 'Plain', '⬜'], ['stripes', 'Stripes', '🦓'], ['pinstripe', 'Pinstripe', '📏'], ['check', 'Check', '🏁'], ['dots', 'Dots', '⚪'], ['hearts', 'Hearts', '💗'], ['floral', 'Floral', '🌺'],
    ['zigzag', 'Zigzag', '⚡'], ['camo', 'Camo', '🪖'], ['tiedye', 'Tie-dye', '🌀'], ['rainbow', 'Rainbow', '🌈'], ['galaxy', 'Galaxy', '🌌'], ['sequins', 'Sequins', '✨']],
  bottom: [['trousers', 'Trousers', '👖'], ['skirt', 'Skirt', '🩳'], ['longskirt', 'Long skirt', '👗']],
  legs: [['bare', 'Bare legs', '🦵'], ['leggings', 'Leggings', '🧦'], ['trousers', 'Trousers', '👖']], // under a skirt
  layer: [['none', 'None', '🚫'], ['jacket', 'Jacket', '🧥'], ['blazer', 'Blazer', '🤵'], ['waistcoat', 'Waistcoat', '🦺'], ['hoodie', 'Hoodie', '🐻'], ['kurta', 'Kurta', '🪔'], ['sherwani', 'Sherwani', '👑'], ['cape', 'Cape', '🦸']],
  neckwear: [['none', 'None', '🚫'], ['tie', 'Tie', '👔'], ['bowtie', 'Bow tie', '🎀'], ['scarf', 'Scarf', '🧣']],
  hat: [['none', 'None', '🚫'], ['cap', 'Cap', '🧢'], ['beanie', 'Beanie', '🧶'], ['tophat', 'Top hat', '🎩'], ['cowboy', 'Cowboy', '🤠'], ['turban', 'Turban', '👳'], ['graduate', 'Graduate', '🎓'], ['party', 'Party', '🥳'],
    ['crown', 'Crown', '👑'], ['flowers', 'Flowers', '🌸'], ['headphones', 'Headphones', '🎧'], ['cat', 'Cat ears', '🐱'], ['bunny', 'Bunny', '🐰'], ['halo', 'Halo', '😇']],
  eyewear: [['photo', 'My own', '🙂'], ['none', 'None', '🚫'], ['round', 'Round', '🕶️'], ['aviator', 'Aviator', '✈️'], ['square', 'Square', '😎'], ['cateye', 'Cat-eye', '😼'], ['heart', 'Hearts', '😍'], ['star', 'Stars', '🤩']],
  necklace: [['none', 'None', '🚫'], ['chain', 'Chain', '⛓️'], ['pendant', 'Pendant', '💎'], ['pearls', 'Pearls', '🦪'], ['beads', 'Beads', '📿'], ['bling', 'Big bling', '🤑']],
  earrings: [['none', 'None', '🚫'], ['studs', 'Studs', '💠'], ['hoops', 'Hoops', '⭕'], ['drops', 'Drops', '💧'], ['jhumka', 'Jhumka', '🔔']],
  wrist: [['none', 'None', '🚫'], ['watch', 'Watch', '⌚'], ['bangles', 'Bangles', '⭕'], ['beads', 'Beads', '📿'], ['cuff', 'Cuff', '🔗']],
  rings: [['none', 'None', '🚫'], ['band', 'Band', '💍'], ['gem', 'Gem', '💎'], ['many', 'Many', '🖐️']],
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

/** Ready-made looks. hair: { hair_style, hair_color } for the character panel; left out: the hair stays as it is. */
export const LOOKS = [
  { name: 'Me', icon: '🙂', look: {} },
  { name: 'Rockstar', icon: '🎸', hair: { hair_style: 'spiky' }, look: { topColor: '#17181c', topColor2: '#c9ccd4', print: '⚡', bottomColor: '#1c1d22', shoeColor: '#7a1420', layer: 'jacket', layerColor: '#1b1b1f', layerColor2: '#c9ccd4', eyewear: 'aviator', necklace: 'chain', earrings: 'hoops', rings: 'many', wrist: 'cuff', metal: 'silver', hairFx: 'streaks', hairFxColor: '#e0203c', backdrop: 'disco' } },
  { name: 'Royal', icon: '👑', look: { topColor: '#f1e6cf', bottomColor: '#f1e6cf', shoeColor: '#b8862d', layer: 'sherwani', layerColor: '#7c1230', layerColor2: '#e8c46a', layerPattern: 'floral', hat: 'turban', hatColor: '#c8342f', necklace: 'pearls', rings: 'gem', backdrop: 'festival' } },
  { name: 'Festive', icon: '🪔', look: { topColor: '#ffffff', bottomColor: '#fbf4e4', shoeColor: '#8a5a2b', layer: 'kurta', layerColor: '#f0a020', layerColor2: '#c2185b', necklace: 'beads', wrist: 'watch', backdrop: 'festival' } },
  { name: 'Beach', icon: '🏝️', hair: { hair_style: 'curly' }, look: { topColor: '#12a5a0', topColor2: '#ffd23f', topPattern: 'floral', bottomColor: '#f3e3c0', shoeColor: '#ffffff', eyewear: 'round', eyeColor: '#ff7a3d', necklace: 'beads', backdrop: 'beach' } },
  { name: 'Party', icon: '🥳', hair: { hair_style: 'afro' }, look: { topColor: '#ff3d9a', topColor2: '#ffe45c', topPattern: 'sequins', bottomColor: '#5a2bd6', shoeColor: '#ffffff', hat: 'party', hatColor: '#ffcf33', eyewear: 'star', eyeColor: '#ffcf33', necklace: 'bling', backdrop: 'disco' } },
  { name: 'Boss', icon: '💼', hair: { hair_style: 'quiff' }, look: { topColor: '#ffffff', bottomColor: '#20283a', shoeColor: '#5b2f18', layer: 'blazer', layerColor: '#20283a', layerColor2: '#151b29', neckwear: 'tie', neckColor: '#a3172e', neckColor2: '#f2d58a', neckPattern: 'stripes', wrist: 'watch' } },
  { name: 'Hero', icon: '🦸', look: { topColor: '#1746c7', print: '⭐', bottomColor: '#1746c7', shoeColor: '#d3182b', layer: 'cape', layerColor: '#d3182b', backdrop: 'space' } },
  { name: 'Hip-hop', icon: '🎤', look: { topColor: '#ffffff', bottomColor: '#38405a', shoeColor: '#ffffff', layer: 'hoodie', layerColor: '#7b3ff2', layerColor2: '#ffd23f', print: '🔥', hat: 'cap', hatColor: '#111216', necklace: 'bling', wrist: 'watch', rings: 'many', backdrop: 'candy' } },
  { name: 'Winter', icon: '⛄', look: { topColor: '#e9eef5', bottomColor: '#2b3550', shoeColor: '#6d4527', layer: 'jacket', layerColor: '#1f6f54', layerColor2: '#e9eef5', neckwear: 'scarf', neckColor: '#c62333', neckColor2: '#ffffff', neckPattern: 'check', hat: 'beanie', hatColor: '#c62333', backdrop: 'forest' } },
  { name: 'Cowboy', icon: '🤠', look: { topColor: '#b3352c', topColor2: '#24180f', topPattern: 'check', bottomColor: '#3d5a8a', shoeColor: '#6b3d1c', layer: 'waistcoat', layerColor: '#7a4a23', layerColor2: '#4f2e14', hat: 'cowboy', hatColor: '#8a5a2b', backdrop: 'sunset' } },
  { name: 'Hippie', icon: '✌️', hair: { hair_style: 'bob' }, look: { topColor: '#ff8a3d', topColor2: '#7b3ff2', topPattern: 'tiedye', bottomColor: '#5b7fae', shoeColor: '#a9743f', hat: 'flowers', eyewear: 'round', eyeColor: '#c04fd8', necklace: 'beads', wrist: 'beads', backdrop: 'sunset' } },
  { name: 'Diwali', icon: '✨', hair: { hair_style: 'quiff' }, look: { topColor: '#f6ecd6', bottomColor: '#f6ecd6', shoeColor: '#8a4a1f', layer: 'sherwani', layerColor: '#123a6b', layerColor2: '#f0c45a', layerPattern: 'dots', neckwear: 'scarf', neckColor: '#c2185b', neckColor2: '#f0c45a', neckPattern: 'floral', wrist: 'cuff', rings: 'many', earrings: 'studs', gemColor: '#1fa37a', backdrop: 'festival' } },
  { name: 'Holi', icon: '🎨', hair: { hair_style: 'curly' }, look: { topColor: '#ffffff', bottomColor: '#ffffff', shoeColor: '#ffffff', layer: 'kurta', layerColor: '#ff5fa8', layerColor2: '#ffd23f', layerPattern: 'tiedye', eyewear: 'aviator', eyeColor: '#2f7de0', necklace: 'beads', gemColor: '#ff8a1f', wrist: 'beads', hairFx: 'streaks', hairFxColor: '#ff4fa3', backdrop: 'candy' } },
  { name: 'Pop star', icon: '💃', hair: { hair_style: 'bob', hair_color: '#ff4fa3' }, look: { topColor: '#17181c', topColor2: '#ff4fa3', topPattern: 'sequins', bottom: 'skirt', bottomColor: '#ff4fa3', bottomColor2: '#ffffff', bottomPattern: 'dots', legs: 'leggings', legColor: '#17181c', shoeColor: '#ffffff', eyewear: 'heart', eyeColor: '#ff4fa3', earrings: 'hoops', necklace: 'pendant', wrist: 'bangles', metal: 'silver', gemColor: '#ff4fa3', backdrop: 'disco' } },
  { name: 'Birthday', icon: '🎂', hair: { hair_style: 'wavy' }, look: { topColor: '#ffffff', topColor2: '#ff7a3d', topPattern: 'rainbow', print: '🎂', bottomColor: '#3d5a8a', shoeColor: '#ffcf33', neckwear: 'bowtie', neckColor: '#7b3ff2', hat: 'party', hatColor: '#ff4fa3', eyewear: 'star', eyeColor: '#ffcf33', backdrop: 'candy' } },
  { name: 'Graduate', icon: '🎓', hair: { hair_style: 'short' }, look: { topColor: '#ffffff', bottomColor: '#20283a', shoeColor: '#17181c', layer: 'blazer', layerColor: '#17181c', layerColor2: '#2b2d35', neckwear: 'tie', neckColor: '#2f5fc0', neckColor2: '#e8c46a', neckPattern: 'stripes', hat: 'graduate', hatColor: '#17181c', wrist: 'watch', backdrop: 'forest' } },
];

const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
const BRIGHT = ['#e0483e', '#ff7a3d', '#ffcf33', '#4cc46a', '#12a5a0', '#2f7de0', '#5a2bd6', '#c04fd8', '#ff4fa3', '#ffffff', '#17181c', '#7a4a23'];
/** A random look that still goes together: three colours for everything, and not every extra at once. rand() gives 0..1. */
export function surpriseLook(rand = Math.random) {
  const [a, b, c] = [pick(BRIGHT, rand), pick(BRIGHT, rand), pick(BRIGHT, rand)], some = (key, chance) => (rand() < chance ? pick(WARDROBE[key].slice(1), rand)[0] : WARDROBE[key][0][0]);
  const eyewear = rand() < 0.45 ? pick(WARDROBE.eyewear.slice(2), rand)[0] : 'photo';
  return normalizeLook({
    topColor: a, topColor2: b, topPattern: some('pattern', 0.6), print: rand() < 0.25 ? pick(['⭐', '🔥', '😎', '🎵', '💖', '🚀'], rand) : '',
    bottom: some('bottom', 0.12), bottomColor: rand() < 0.6 ? pick(['#20283a', '#3d5a8a', '#17181c', '#f3e3c0'], rand) : c, bottomColor2: a, bottomPattern: some('pattern', 0.2), legs: some('legs', 0.5), legColor: b, shoeColor: rand() < 0.5 ? '#ffffff' : c,
    layer: some('layer', 0.5), layerColor: c, layerColor2: b, layerPattern: some('pattern', 0.25), neckwear: some('neckwear', 0.25), neckColor: b, neckColor2: a, neckPattern: some('pattern', 0.5),
    hat: some('hat', 0.5), hatColor: b, eyewear, eyeColor: pick(BRIGHT, rand),
    necklace: some('necklace', 0.4), earrings: some('earrings', 0.35), wrist: some('wrist', 0.45), rings: some('rings', 0.35), nosepin: some('nosepin', 0.12), metal: pick(WARDROBE.metal, rand)[0], gemColor: pick(BRIGHT, rand),
    hairFx: some('hairFx', 0.3), hairFxColor: pick(BRIGHT, rand), backdrop: pick(WARDROBE.backdrop, rand)[0],
  });
}
