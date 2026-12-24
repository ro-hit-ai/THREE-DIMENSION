// "Red hair, a leather jacket and dance": turns what the person types or says into changes. Plain rules, no model: it answers at once,
// nothing leaves the page, and it never does something it did not understand. Pure logic (no page), so the tests can talk to it.
//
//   understand('make my hair red and take off the hat', { kind, canWear, hairStyles, spec, look })
//     -> { spec: { hair_color }, look: { hat: 'none' }, mood, plays: [], commands: [], say: null, kind: null, words: ['Red hair', 'No hat'], problems: [], last }
import { DEFAULT_LOOK, LOOKS, WARDROBE } from '../avatar/wardrobe.js';
import { CLOTH, HAIR, SKIN } from './choices.js';

const named = (list) => Object.fromEntries(list.map(([colour, name]) => [name.toLowerCase(), colour]));
/** Names of colours on cloth. The hair and the skin have their own version of some of them. */
const COLOURS = {
  ...named(CLOTH), gray: '#6f7683', silver: '#c9ccd4', gold: '#e0a63a', golden: '#e0a63a', yellow: '#ffcf33', orange: '#ff7a3d', green: '#3f9a52', lime: '#a4d93a', mint: '#9fdcc0', turquoise: '#12a5a0', cyan: '#2fc6e0', aqua: '#2fc6e0', 'sky blue': '#7cc0f0',
  'royal blue': '#1f4fd0', indigo: '#4334a8', violet: '#8b3ff2', lavender: '#b9a5ec', lilac: '#c8a8e0', magenta: '#d62fa0', 'hot pink': '#ff4fa3', maroon: '#6b1526', burgundy: '#6b1526', wine: '#6b1526', crimson: '#b3122e', scarlet: '#d3182b', coral: '#ff7f6a',
  peach: '#ffb48f', beige: '#dccbaa', cream: '#f4ead2', ivory: '#f6f0df', khaki: '#b3a474', tan: '#c39a6b', brown: '#6b4226', chocolate: '#4a2c1a', charcoal: '#363a42',
};
const HAIR_COLOURS = { ...named(HAIR), gray: '#9c9c9c', silver: '#c4c7cc', blonde: '#d6b370', golden: '#d6a84e', gold: '#d6a84e', ginger: '#b9562a', brunette: '#3b2417', platinum: '#ece2c8' };
const SKINS = { ...named(SKIN), pale: '#f6dcc8', fair: '#eec4a2', white: '#f6dcc8', black: '#452a1b', olive: '#c9a074' };
const METALS = { gold: 'gold', golden: 'gold', silver: 'silver', 'rose gold': 'rose', black: 'black' };

// ---- what can be named ----
// a thing: on (what putting it on changes), off, colour / colour2 / pattern (the keys those go to), part (what the camera shows)
const worn = (key, value, label, part, more = {}) => ({ on: { [key]: value }, off: { [key]: DEFAULT_LOOK[key] === 'photo' ? 'none' : DEFAULT_LOOK[key] }, label, part, ...more });
const layer = (v, label) => worn('layer', v, label, 'top', { colour: 'layerColor', colour2: 'layerColor2', pattern: 'layerPattern' });
const neck = (v, label) => worn('neckwear', v, label, 'top', { colour: 'neckColor', colour2: 'neckColor2', pattern: 'neckPattern' });
const hat = (v, label) => worn('hat', v, label, 'hair', { colour: 'hatColor' });
const glasses = (v, label) => worn('eyewear', v, label, 'face', { colour: 'eyeColor' });
const jewel = (key, v, label, part) => worn(key, v, label, part, { jewel: true });
const bottom = (v, label) => worn('bottom', v, label, 'bottom', { colour: 'bottomColor', colour2: 'bottomColor2', pattern: 'bottomPattern', offer: v !== 'trousers' });
const SHIRT = { on: {}, off: null, label: 'shirt', part: 'top', colour: 'topColor', colour2: 'topColor2', pattern: 'topPattern', bare: true, spec: 'shirt_color' };
const TROUSERS = { ...bottom('trousers', 'trousers'), off: null, bare: true, spec: 'trouser_color' };
const SHOES = { on: {}, off: null, label: 'shoes', part: 'shoes', colour: 'shoeColor', bare: true };
const HAIRS = { hair: true, label: 'hair', part: 'hair', bare: true };
const SKIN_THING = { skin: true, label: 'skin', part: 'face', bare: true };
const EYEBROW = null;

const THINGS = {
  hair: HAIRS, hairs: HAIRS, haircut: HAIRS, hairstyle: HAIRS, 'hair style': HAIRS, skin: SKIN_THING, 'skin tone': SKIN_THING, complexion: SKIN_THING,
  shirt: SHIRT, 't-shirt': SHIRT, 't shirt': SHIRT, tshirt: SHIRT, tee: SHIRT, top: SHIRT, blouse: SHIRT,
  trousers: TROUSERS, trouser: TROUSERS, pants: TROUSERS, jeans: { ...TROUSERS, first: '#3d5a8a', label: 'jeans' }, skirt: bottom('skirt', 'skirt'), 'long skirt': bottom('longskirt', 'long skirt'), 'short skirt': bottom('skirt', 'skirt'),
  shoes: SHOES, shoe: SHOES, sneakers: SHOES, trainers: SHOES, boots: SHOES,
  jacket: layer('jacket', 'jacket'), coat: layer('jacket', 'jacket'), 'leather jacket': { ...layer('jacket', 'leather jacket'), first: '#1b1b1f' }, blazer: layer('blazer', 'blazer'), suit: { ...layer('blazer', 'suit'), on: { layer: 'blazer', bottom: 'trousers' }, also: 'bottomColor' }, waistcoat: layer('waistcoat', 'waistcoat'), vest: layer('waistcoat', 'waistcoat'),
  hoodie: layer('hoodie', 'hoodie'), hoody: layer('hoodie', 'hoodie'), sweatshirt: layer('hoodie', 'hoodie'), kurta: layer('kurta', 'kurta'), sherwani: layer('sherwani', 'sherwani'), cape: layer('cape', 'cape'), cloak: layer('cape', 'cape'),
  tie: neck('tie', 'tie'), necktie: neck('tie', 'tie'), 'bow tie': neck('bowtie', 'bow tie'), bowtie: neck('bowtie', 'bow tie'), scarf: neck('scarf', 'scarf'),
  hat: hat('cap', 'cap'), cap: hat('cap', 'cap'), 'baseball cap': hat('cap', 'cap'), beanie: hat('beanie', 'beanie'), 'woolly hat': hat('beanie', 'beanie'), 'top hat': hat('tophat', 'top hat'), 'cowboy hat': hat('cowboy', 'cowboy hat'), turban: hat('turban', 'turban'), 'graduation cap': hat('graduate', 'graduation cap'), 'graduation hat': hat('graduate', 'graduation cap'), 'party hat': hat('party', 'party hat'), 'birthday hat': hat('party', 'party hat'),
  crown: hat('crown', 'crown'), tiara: hat('crown', 'crown'), 'flower crown': hat('flowers', 'flower crown'), 'flowers in my hair': hat('flowers', 'flower crown'), headphones: hat('headphones', 'headphones'), 'cat ears': hat('cat', 'cat ears'), 'bunny ears': hat('bunny', 'bunny ears'), halo: hat('halo', 'halo'),
  glasses: glasses('square', 'glasses'), spectacles: glasses('square', 'glasses'), specs: glasses('square', 'glasses'), sunglasses: glasses('aviator', 'sunglasses'), shades: glasses('aviator', 'sunglasses'), aviators: glasses('aviator', 'aviators'), 'aviator glasses': glasses('aviator', 'aviators'), 'round glasses': glasses('round', 'round glasses'), 'square glasses': glasses('square', 'square glasses'), 'cat eye glasses': glasses('cateye', 'cat-eye glasses'), 'cat-eye glasses': glasses('cateye', 'cat-eye glasses'), 'heart glasses': glasses('heart', 'heart glasses'), 'star glasses': glasses('star', 'star glasses'),
  necklace: jewel('necklace', 'pendant', 'necklace', 'top'), pendant: jewel('necklace', 'pendant', 'pendant', 'top'), chain: jewel('necklace', 'chain', 'chain', 'top'), pearls: jewel('necklace', 'pearls', 'pearls', 'top'), 'pearl necklace': jewel('necklace', 'pearls', 'pearls', 'top'), beads: jewel('necklace', 'beads', 'beads', 'top'), bling: jewel('necklace', 'bling', 'big bling', 'top'),
  earrings: jewel('earrings', 'studs', 'earrings', 'face'), earring: jewel('earrings', 'studs', 'earrings', 'face'), studs: jewel('earrings', 'studs', 'studs', 'face'), hoops: jewel('earrings', 'hoops', 'hoops', 'face'), 'hoop earrings': jewel('earrings', 'hoops', 'hoops', 'face'), jhumka: jewel('earrings', 'jhumka', 'jhumka', 'face'), jhumkas: jewel('earrings', 'jhumka', 'jhumka', 'face'),
  watch: jewel('wrist', 'watch', 'watch', null), bangles: jewel('wrist', 'bangles', 'bangles', null), bracelet: jewel('wrist', 'cuff', 'bracelet', null), rings: jewel('rings', 'many', 'rings', null), ring: jewel('rings', 'gem', 'ring', null),
  'nose pin': jewel('nosepin', 'stud', 'nose pin', 'face'), 'nose stud': jewel('nosepin', 'stud', 'nose pin', 'face'), 'nose ring': jewel('nosepin', 'ring', 'nose ring', 'face'),
  beard: { face: 'beard', label: 'beard', part: 'face' }, 'full beard': { face: 'beard', label: 'beard', part: 'face' }, moustache: { face: 'moustache', label: 'moustache', part: 'face' }, mustache: { face: 'moustache', label: 'moustache', part: 'face' }, stubble: { face: 'stubble', label: 'stubble', part: 'face' }, 'facial hair': { face: 'beard', label: 'beard', part: 'face' },
};
const STYLES = { curly: 'curly', curls: 'curly', wavy: 'wavy', afro: 'afro', spiky: 'spiky', spikes: 'spiky', mohawk: 'mohawk', quiff: 'quiff', bob: 'bob', ponytail: 'ponytail', 'pony tail': 'ponytail', 'top knot': 'topknot', topknot: 'topknot', bun: 'topknot', 'man bun': 'topknot', bald: 'bald', 'swept back': 'swept', slicked: 'swept', 'slicked back': 'swept', cropped: 'cropped', 'long wavy': 'longwavy', 'my own hair': 'photo', 'hair from the photo': 'photo' };
const STYLE_WORDS = { short: 'short', long: 'long', longwavy: 'long wavy', bald: 'bald', afro: 'an afro', mohawk: 'a mohawk', quiff: 'a quiff', bob: 'a bob', ponytail: 'a ponytail', topknot: 'a top knot', swept: 'swept back', photo: 'your own' };
const PATTERN = { plain: 'plain', striped: 'stripes', stripes: 'stripes', stripy: 'stripes', pinstripe: 'pinstripe', pinstriped: 'pinstripe', checked: 'check', check: 'check', checkered: 'check', plaid: 'check', dotted: 'dots', dots: 'dots', 'polka dot': 'dots', 'polka dots': 'dots', hearts: 'hearts', floral: 'floral', flowery: 'floral', flowers: 'floral', zigzag: 'zigzag', camo: 'camo', camouflage: 'camo', 'tie dye': 'tiedye', 'tie-dye': 'tiedye', rainbow: 'rainbow', galaxy: 'galaxy', sequin: 'sequins', sequins: 'sequins', sparkly: 'sequins', glitter: 'sequins', glittery: 'sequins' };
const MOODS = { smile: 'happy', smiling: 'happy', happy: 'happy', cheerful: 'happy', angry: 'angry', mad: 'angry', furious: 'angry', surprised: 'surprised', shocked: 'surprised', thoughtful: 'thinking', thinking: 'thinking', neutral: null, serious: null, calm: null, 'stop smiling': null };
const PLAYS = { wave: 'wave', waving: 'wave', 'say hi': 'wave', 'say hello': 'wave', nod: 'nod', 'nod your head': 'nod', think: 'think', cheer: 'success', celebrate: 'success', 'hands up': 'success', dance: 'dance', dancing: 'dance', disco: 'disco', 'disco dance': 'disco', 'dance disco': 'disco', robot: 'robot', 'robot dance': 'robot', 'do the robot': 'robot', 'dance like a robot': 'robot', bow: 'bow', laugh: 'laugh', laughing: 'laugh' };
const PLAY_WORDS = { wave: 'Waving', nod: 'Nodding', think: 'Thinking', success: 'Cheering', dance: 'Dancing', disco: 'Disco', robot: 'Robot dance', bow: 'Taking a bow', laugh: 'Laughing' };
const PLACES = { studio: 'studio', 'plain background': 'studio', sunset: 'sunset', beach: 'beach', sea: 'beach', seaside: 'beach', 'disco background': 'disco', 'disco backdrop': 'disco', 'disco lights': 'disco', nightclub: 'disco', club: 'disco', space: 'space', forest: 'forest', woods: 'forest', candy: 'candy', 'candy land': 'candy', festival: 'festival' };
const LOOK_WORDS = { rockstar: 'Rockstar', 'rock star': 'Rockstar', royal: 'Royal', king: 'Royal', prince: 'Royal', festive: 'Festive', 'beach look': 'Beach', 'beach outfit': 'Beach', 'party look': 'Party', 'party outfit': 'Party', boss: 'Boss', business: 'Boss', 'office look': 'Boss', formal: 'Boss', superhero: 'Hero', 'super hero': 'Hero', hero: 'Hero', 'hip hop': 'Hip-hop', 'hip-hop': 'Hip-hop', rapper: 'Hip-hop', winter: 'Winter', cowboy: 'Cowboy', hippie: 'Hippie', hippy: 'Hippie', diwali: 'Diwali', holi: 'Holi', 'pop star': 'Pop star', popstar: 'Pop star', birthday: 'Birthday', graduate: 'Graduate', graduation: 'Graduate' };
const COMMANDS = {
  undo: 'undo', 'go back': 'undo', 'undo that': 'undo', redo: 'redo', 'surprise me': 'surprise', surprise: 'surprise', random: 'surprise', confetti: 'confetti', 'take a photo': 'photo', 'take a picture': 'photo', 'take a snapshot': 'photo', 'take my picture': 'photo', 'take my photo': 'photo',
  'show my face': 'face', 'show the face': 'face', 'face view': 'face', closer: 'face', 'zoom in': 'face', 'close up': 'face', 'full body': 'body', 'whole body': 'body', 'zoom out': 'body', 'further away': 'body', 'turn around': 'turn', spin: 'turn', rotate: 'turn', 'stop turning': 'still', 'stop spinning': 'still', 'stop rotating': 'still',
  reset: 'reset', 'start over': 'reset', 'back to normal': 'reset', 'original clothes': 'reset', 'take everything off': 'reset', 'remove everything': 'reset', stop: 'stop', 'stop dancing': 'stop', 'be quiet': 'stop',
};
const COMMAND_WORDS = { undo: 'Undone', redo: 'Done again', surprise: 'Surprise!', confetti: 'Confetti!', photo: 'Picture saved', face: 'Closer', body: 'Full body', turn: 'Turning around', still: 'Standing still', reset: 'Back to the start', stop: 'Stopped' };
const KINDS = { man: 'male', male: 'male', boy: 'male', guy: 'male', woman: 'female', female: 'female', girl: 'female', lady: 'female', stylised: 'styled', stylized: 'styled', cartoon: 'styled', mannequin: 'mannequin' };
const KIND_WORDS = { male: 'The man', female: 'The woman', styled: 'The stylised figure', mannequin: 'The mannequin' };
const SHADES = { dark: -0.32, deep: -0.32, light: 0.38, pastel: 0.5, pale: 0.5, bright: 0.12 };

// one list of everything it knows: the longest words first, so "cowboy hat" is not the cowboy look
const KNOWN = new Map();
const learn = (type, list) => { for (const [word, value] of Object.entries(list)) if (!KNOWN.has(word)) KNOWN.set(word, { type, value, word }); };
learn('command', COMMANDS); learn('thing', THINGS); learn('style', STYLES); learn('play', PLAYS); learn('place', PLACES); learn('look', LOOK_WORDS); learn('mood', MOODS); learn('kind', KINDS);
for (const word of ['rose gold', 'blond', 'light brown', 'dark brown', ...Object.keys(COLOURS), ...Object.keys(HAIR_COLOURS), 'porcelain', 'warm beige', 'caramel', 'deep brown', 'fair']) if (!KNOWN.has(word)) KNOWN.set(word, { type: 'colour', value: word, word });
learn('pattern', PATTERN); learn('shade', SHADES);
learn('no', Object.fromEntries(['no', 'remove', 'without', 'take off', 'lose', 'drop', 'hide', 'delete', "don't", 'dont', 'not', 'stop'].map((w) => [w, true])));
learn('yes', Object.fromEntries(['add', 'put on', 'put', 'wear', 'wearing', 'give', 'make', 'change', 'turn', 'try', 'a', 'an', 'get', 'have', 'be'].map((w) => [w, true])));
learn('length', { long: 'long', longer: 'long', short: 'short', shorter: 'short' });
learn('taller', { taller: 0.04, tall: 0.04, bigger: 0.04, smaller: -0.04 });
learn('tone', { darker: -0.18, lighter: 0.2, brighter: 0.14 });
learn('it', { it: true, that: true, them: true, this: true });
learn('backdrop', { background: true, backdrop: true, scene: true });
learn('outfit', { look: true, outfit: true, clothes: true, costume: true });
learn('break', { and: true, then: true, with: true, plus: true, also: true, but: true, ',': true });
const LONGEST = Math.max(...[...KNOWN.keys()].map((w) => w.split(' ').length));
/** Words that mean nothing here, so they are not taken for a wrongly typed colour or piece of clothing. */
const PLAIN = new Set('the my your his her our me you i we he she they to of in on at for please can could would want like some into from now is are so very really just little bit colour color coloured colored style dress show go let lets us face head body avatar new nice cool beautiful pretty all everything one ones thing things there here will should do does what who how why when where hello hey hi okay thanks thank great good more less than as set use pick choose need love tell about think'.split(' '));
const single = [...KNOWN.keys()].filter((w) => w.length > 4 && !w.includes(' '));

/** One letter wrong, missing, too many or swapped. */
export function near(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

function read(text) {
  const words = text.toLowerCase().replace(/[’`]/g, "'").replace(/[.!?;:]+/g, ' , ').replace(/,/g, ' , ').replace(/[^\p{L}\p{N}#',\s-]/gu, ' ').split(/\s+/).filter(Boolean), out = [], missed = [];
  for (let i = 0; i < words.length;) {
    let n = Math.min(LONGEST, words.length - i), hit = null;
    for (; n > 0 && !(hit = KNOWN.get(words.slice(i, i + n).join(' '))); n--);
    if (!hit && /^#[0-9a-f]{6}$/.test(words[i])) hit = { type: 'colour', value: words[i], word: words[i] };
    if (!hit && !PLAIN.has(words[i]) && words[i].length > 4) { const guess = single.find((w) => w[0] === words[i][0] && near(words[i], w)); if (guess) hit = KNOWN.get(guess); }
    if (hit) out.push(hit); else if (!PLAIN.has(words[i])) missed.push(words[i]);
    i += Math.max(1, n);
  }
  return { tokens: out, missed };
}

const hex = (v) => `#${v.map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, '0')).join('')}`;
/** A colour lighter (by > 0) or darker. */
export function shade(colour, by) { return hex([1, 3, 5].map((i) => { const c = parseInt(colour.slice(i, i + 2), 16); return by < 0 ? c * (1 + by) : c + (255 - c) * by; })); }
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * @param now { kind, canWear, hairStyles: [[value, name]], spec, look, last }: last: what "it" is, from the answer before
 */
export function understand(text, now) {
  const out = { spec: {}, look: {}, mood: undefined, plays: [], commands: [], say: null, kind: null, words: [], problems: [], missed: [], parts: new Set(), last: now.last ?? null };
  text = String(text ?? '').trim();
  // words to speak or to print are taken as they are; everything before them is still a wish
  const speak = /(?:^|\b(?:and|then)\s+|[,.]\s*)(?:please\s+)?say(?:\s*:|\s+)\s*(?!hi$|hello$)(.+)$/is.exec(text);
  if (speak) { out.say = speak[1].trim().replace(/^["“'](.*)["”']$/s, '$1'); text = text.slice(0, speak.index); }
  const print = /\b(?:write|print)\s+["“']?(.+?)["”']?\s+on\s+(?:my|the|his|her|your)\s+(?:t-?\s?shirt|shirt|chest|top|tee)\b/i.exec(text);
  if (print) { out.look.print = print[1]; out.parts.add('top'); out.words.push(`“${print[1]}” on the shirt`); text = `${text.slice(0, print.index)} , ${text.slice(print.index + print[0].length)}`; }

  const { tokens, missed } = read(text);
  out.missed = missed;
  const styles = new Map(now.hairStyles ?? []);
  const canDress = () => now.canWear || ['male', 'female'].includes(out.kind);

  // ---- into pieces: each has at most one thing, with the colours and patterns that belong to it ----
  const fresh = () => ({ colours: [], patterns: [], shade: null, length: null, style: null, tone: null, thing: null, no: null, it: false, bare: true });
  const pieces = []; let p = fresh(), no = false;
  const flush = () => { if (p.colours.length || p.patterns.length || p.thing || p.style || p.length || p.tone || p.it) pieces.push(p); p = fresh(); };
  const has = (type) => tokens.some((t) => t.type === type);
  for (const [i, t] of tokens.entries()) {
    const next = tokens[i + 1];
    if (t.type === 'break') { flush(); if (t.word === 'with' || t.word === 'then' || t.word === 'but') no = false; }
    else if (t.type === 'no') { flush(); no = true; }
    else if (t.type === 'yes') { if (no) flush(); no = false; }
    else if (t.type === 'colour') { if (no) no = false; p.colours.push({ name: t.value, shade: p.shade }); p.shade = null; }
    else if (t.type === 'shade') p.shade = t.value;
    else if (t.type === 'pattern') p.patterns.push(t.value);
    else if (t.type === 'length') p.length = t.value;
    else if (t.type === 'tone') p.tone = t.value;
    else if (t.type === 'it') p.it = true;
    else if (t.type === 'style' || t.type === 'thing') {
      if (p.thing || (p.style && t.type === 'style' && !(p.length || t.value === 'wavy'))) flush();
      if (t.type === 'style') { p.style = t.value; if (!p.thing) p.thing = null; } else p.thing = t.value;
      p.no = no;
    } else if (t.type === 'mood') { const m = no ? null : t.value; out.mood = m; out.words.push(m === null ? 'No mood' : cap(m)); }
    else if (t.type === 'play') {
      if (no) { out.commands.push('stop'); out.words.push(COMMAND_WORDS.stop); }
      else if (t.value === 'disco' && next?.type === 'backdrop') { out.look.backdrop = 'disco'; out.words.push('Disco backdrop'); }
      else { out.plays.push(t.value); out.words.push(PLAY_WORDS[t.value]); }
    } else if (t.type === 'place') { const v = no ? 'studio' : t.value; out.look.backdrop = v; out.words.push(v === 'studio' ? 'Plain studio' : cap(WARDROBE.backdrop.find(([w]) => w === v)[1])); }
    else if (t.type === 'look') { const l = LOOKS.find((x) => x.name === t.value); out.look = { ...DEFAULT_LOOK, ...l.look, ...out.look }; if (l.hair) for (const [k, v] of Object.entries(l.hair)) if (k !== 'hair_style' || styles.has(v)) out.spec[k] = v; out.words.push(`${l.name} look`); out.parts.add('all'); }
    else if (t.type === 'command') { out.commands.push(t.value); out.words.push(COMMAND_WORDS[t.value]); }
    else if (t.type === 'kind') { out.kind = t.value; out.words.push(KIND_WORDS[t.value]); }
    else if (t.type === 'taller' && !p.thing) { out.spec.height = (out.spec.height ?? now.spec.height) + t.value; out.words.push(t.value > 0 ? 'Taller' : 'Smaller'); out.parts.add('all'); }
    else if (t.type === 'backdrop' && no) { out.look.backdrop = 'studio'; out.words.push('Plain studio'); }
    else if (t.type === 'outfit' && no) { out.commands.push('reset'); out.words.push(COMMAND_WORDS.reset); }
  }
  flush();

  // ---- colours find their thing: "hair and shoes red", "black shirt and trousers", "red and white striped shirt", "make it blue" ----
  const isHair = (q) => q.style || q.thing?.hair;
  for (let i = 0; i < pieces.length; i++) {
    const q = pieces[i], after = pieces[i + 1], own = q.thing || q.style;
    if (!own && !(q.length && !q.colours.length) && after && (after.thing || after.style) && !q.it) { after.colours.unshift(...q.colours); after.patterns.unshift(...q.patterns); after.length ??= q.length; q.gone = true; continue; }
    if (!own && !q.it && i > 0) { const b = pieces.slice(0, i).reverse().find((x) => !x.gone); if (b) { b.colours.push(...q.colours); b.patterns.push(...q.patterns); b.tone ??= q.tone; b.length ??= q.length; q.gone = true; } }
  }
  const alive = pieces.filter((q) => !q.gone), empty = (q) => q.thing?.bare && !q.style && !q.length && !q.colours.length && !q.patterns.length && q.tone === null && !q.no;
  for (let i = 1; i < alive.length; i++) if (empty(alive[i]) && alive[i - 1].colours.length) alive[i].colours.push(alive[i - 1].colours[0]);
  for (let i = alive.length - 2; i >= 0; i--) if (empty(alive[i]) && alive[i + 1].colours.length) alive[i].colours.push(alive[i + 1].colours[0]);

  const paint = (c, table) => { const base = table[c.name] ?? COLOURS[c.name] ?? HAIR_COLOURS[c.name] ?? SKINS[c.name] ?? (c.name.startsWith('#') ? c.name : null); return base && c.shade ? shade(base, c.shade) : base; };
  const say = (c) => `${c.shade ? `${Object.keys(SHADES).find((k) => SHADES[k] === c.shade)} ` : ''}${c.name}`;
  for (const q of alive) {
    let t = q.thing;
    if (!t && !q.style && (q.it || q.colours.length || q.tone !== null || q.patterns.length)) t = out.last;
    if (!t && !q.style) {
      if (q.length) { if (!has('taller')) { q.style = null; t = q.length === 'long' ? HAIRS : null; } if (!t) { out.problems.push('Short what? Say "short hair" or "smaller".'); continue; } }
      else if (q.colours.length || q.patterns.length || q.tone !== null) { out.problems.push(`${cap(q.colours[0] ? say(q.colours[0]) : 'That')} what? Say for example "${q.colours[0] ? say(q.colours[0]) : 'striped'} shirt".`); continue; } else continue;
    }
    if (isHair(q) || t?.hair) {
      const style = q.length === 'long' && q.style === 'wavy' ? 'longwavy' : q.style ?? q.length, colour = q.colours[0] && paint(q.colours[0], HAIR_COLOURS);
      if (q.no) { if (q.style && q.style !== 'bald') out.spec.hair_style = 'short'; else out.spec.hair_style = q.style === 'bald' ? 'short' : 'bald'; if (styles.has(out.spec.hair_style)) out.words.push(out.spec.hair_style === 'bald' ? 'No hair' : 'Short hair'); }
      else if (style) out.spec.hair_style = style;
      if (out.spec.hair_style && !styles.has(out.spec.hair_style) && !out.kind) { out.problems.push(`This body cannot have ${STYLE_WORDS[out.spec.hair_style] ?? out.spec.hair_style}${/^an? |bald/.test(STYLE_WORDS[out.spec.hair_style] ?? '') ? '' : ' hair'}.`); delete out.spec.hair_style; }
      else if (style && !q.no) out.words.push(`${colour ? `${cap(say(q.colours[0]))}, ` : ''}${style === 'bald' ? 'bald' : /^an? /.test(STYLE_WORDS[style] ?? '') ? STYLE_WORDS[style].replace(/^an? /, '') : `${STYLE_WORDS[style] ?? style} hair`}`);
      else if (colour) out.words.push(`${cap(say(q.colours[0]))} hair`);
      if (q.patterns.includes('rainbow')) { out.look.hairFx = 'rainbow'; out.words.push('Rainbow hair'); }
      if (colour) { out.spec.hair_color = colour; if (now.look?.hairFx === 'rainbow') out.look.hairFx = 'none'; }
      if (q.tone !== null) { out.spec.hair_color = shade(out.spec.hair_color ?? now.spec.hair_color, q.tone); out.words.push(q.tone > 0 ? 'Lighter hair' : 'Darker hair'); }
      out.parts.add('hair'); out.last = HAIRS; continue;
    }
    if (t.skin) {
      if (q.colours[0]) { out.spec.skin_tone = paint(q.colours[0], SKINS); out.words.push(`${cap(say(q.colours[0]))} skin`); }
      else if (q.tone !== null || q.shade !== null) { const by = q.tone ?? q.shade / 2; out.spec.skin_tone = shade(now.spec.skin_tone, by); out.words.push(by > 0 ? 'Lighter skin' : 'Darker skin'); }
      out.parts.add('face'); out.last = t; continue;
    }
    if (t.face) {
      if ((out.kind ?? now.kind) !== 'male') { if (!q.no) out.problems.push('Only the man can have a beard.'); continue; }
      out.spec.facial_hair = q.no ? 'none' : t.face; out.words.push(q.no ? 'Clean shaven' : cap(t.label)); out.parts.add('face'); continue;
    }
    // clothes and extras
    if (q.no) {
      if (!t.off) { out.problems.push(`The ${t.label} ${t === SHIRT ? 'stays' : 'stay'} on.`); continue; }
      Object.assign(out.look, t.off); out.words.push(`No ${t.on.hat ? 'hat' : t.label}`); if (t.part) out.parts.add(t.part); continue;
    }
    if (!canDress()) { // the stylised figure has its own two colours
      if (t.spec && q.colours[0]) { out.spec[t.spec] = paint(q.colours[0], COLOURS); out.words.push(`${cap(say(q.colours[0]))} ${t.label}`); out.last = t; } else out.problems.push(`This figure cannot wear a ${t.label}. Try the man or the woman.`);
      continue;
    }
    if (t.on.bottom === 'skirt' && q.length === 'long') t = THINGS['long skirt'];
    const known = q.it && !q.thing; // "make it blue": the thing is there already
    if (!known) Object.assign(out.look, t.on);
    if (t.jewel) { const c = q.colours[0]; if (c) { if (METALS[c.name]) out.look.metal = METALS[c.name]; else out.look.gemColor = paint(c, COLOURS); } }
    else {
      const first = q.colours[0] ? paint(q.colours[0], COLOURS) : t.first;
      if (first && !known || q.colours[0]) { out.look[t.colour] = first; if (t.also) out.look[t.also] = first; }
      if (q.colours[1] && t.colour2) out.look[t.colour2] = paint(q.colours[1], COLOURS);
      if (q.patterns[0] && t.pattern) out.look[t.pattern] = q.patterns[0]; else if (q.colours.length && t.pattern && ['rainbow', 'galaxy'].includes(now.look?.[t.pattern])) out.look[t.pattern] = 'plain'; // the colour would not be seen
      if (q.tone !== null) { const from = out.look[t.colour] ?? now.look?.[t.colour]; if (from) { out.look[t.colour] = shade(from, q.tone); } else { out.problems.push(`Give the ${t.label} a colour first.`); continue; } }
      if (empty(q) && !t.first && !(t.on.bottom && now.look?.bottom !== 'trousers')) { out.problems.push(`What about the ${t.label}? Name a colour, for example "red ${t.label}".`); continue; }
    }
    const tint = q.colours.map(say).join(' and '), pat = q.patterns[0] ? Object.keys(PATTERN).find((k) => PATTERN[k] === q.patterns[0]) : '', tone = q.tone === null ? '' : q.tone > 0 ? 'lighter' : 'darker';
    out.words.push(cap([tone, tint, pat, t.label].filter(Boolean).join(' '))); if (t.part) out.parts.add(t.part); out.last = t;
  }
  if (Number.isFinite(out.spec.height)) out.spec.height = Math.max(0.85, Math.min(1.15, out.spec.height));
  if (out.say) out.words.push(`“${out.say.length > 40 ? `${out.say.slice(0, 38)}…` : out.say}”`);
  return out;
}

/** Whether there is anything to do. */
export const understood = (r) => !!(Object.keys(r.spec).length || Object.keys(r.look).length || r.mood !== undefined || r.plays.length || r.commands.length || r.say || r.kind);
