// "Red hair, a leather jacket and dance": turns what the person types or says into changes. Plain rules, no model: it answers at once,
// nothing leaves the page, and it never does something it did not understand. Pure logic (no page), so the tests can talk to it.
//
//   understand('make my hair red and take off the hat', { kind, canWear, hairStyles, spec, look })
//     -> { spec: { hair_color }, look: { hat: 'none' }, mood, plays: [], commands: [], say: null, kind: null, words: ['Red hair', 'No hat'], problems: [], last }
import { COUNTERPART } from '../avatar/build.js';
import { BODY_SHAPES } from '../avatar/spec.js';
import { DEFAULT_LOOK, LOOKS, WARDROBE } from '../avatar/wardrobe.js';
import { CLOTH, HAIR, SKIN } from './choices.js';

const named = (list) => Object.fromEntries(list.map(([colour, name]) => [name.toLowerCase(), colour]));
/** Names of colours on cloth. The hair and the skin have their own version of some of them. */
const COLOURS = {
  ...named(CLOTH), gray: '#6f7683', silver: '#c9ccd4', gold: '#e0a63a', golden: '#e0a63a', yellow: '#ffcf33', orange: '#ff7a3d', green: '#3f9a52', lime: '#a4d93a', mint: '#9fdcc0', turquoise: '#12a5a0', cyan: '#2fc6e0', aqua: '#2fc6e0', 'sky blue': '#7cc0f0',
  'royal blue': '#1f4fd0', indigo: '#4334a8', violet: '#8b3ff2', lavender: '#b9a5ec', lilac: '#c8a8e0', magenta: '#d62fa0', 'hot pink': '#ff4fa3', maroon: '#6b1526', burgundy: '#6b1526', wine: '#6b1526', crimson: '#b3122e', scarlet: '#d3182b', coral: '#ff7f6a',
  peach: '#ffb48f', beige: '#dccbaa', cream: '#f4ead2', ivory: '#f6f0df', khaki: '#b3a474', emerald: '#1f8a5b', lemon: '#fff06a', 'navy blue': '#27324a', 'sea green': '#3f9f86', 'forest green': '#2a5a36', 'olive green': '#5b7a4a', 'wine red': '#6b1526', 'cherry red': '#b3122e', 'blood red': '#8a0f1c', 'baby blue': '#a9d3f2', 'baby pink': '#f4bfd0', 'off white': '#f4ead2', 'jet black': '#101114', tan: '#c39a6b', brown: '#6b4226', chocolate: '#4a2c1a', charcoal: '#363a42',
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
/** Things people ask for that are not here. They are named, so their colour does not go to something else ("blue eyes and red hair"). */
const NOT_HERE = ['dress', 'gown', 'saree', 'sari', 'lehenga', 'shorts', 'socks', 'gloves', 'belt', 'mask', 'umbrella', 'bag', 'handbag', 'backpack', 'makeup', 'lipstick', 'tattoo', 'wings', 'sandals', 'heels', 'bikini', 'swimsuit', 'space suit', 'spacesuit', 'uniform', 'eyes', 'eye', 'eyebrows', 'eyelashes', 'lips', 'nails', 'nose', 'ears', 'teeth', 'sleeves', 'collar', 'buttons'];

const THINGS = {
  hair: HAIRS, hairs: HAIRS, haircut: HAIRS, hairstyle: HAIRS, 'hair style': HAIRS, skin: SKIN_THING, 'skin tone': SKIN_THING, complexion: SKIN_THING,
  shirt: SHIRT, 't-shirt': SHIRT, 't shirt': SHIRT, tshirt: SHIRT, tee: SHIRT, top: SHIRT, blouse: SHIRT,
  trousers: TROUSERS, trouser: TROUSERS, pants: TROUSERS, jeans: { ...TROUSERS, first: '#3d5a8a', label: 'jeans' }, skirt: bottom('skirt', 'skirt'), 'long skirt': bottom('longskirt', 'long skirt'), 'short skirt': bottom('skirt', 'skirt'),
  shoes: SHOES, shoe: SHOES, sneakers: SHOES, trainers: SHOES, boots: SHOES,
  jacket: layer('jacket', 'jacket'), coat: layer('overcoat', 'overcoat'), overcoat: layer('overcoat', 'overcoat'), 'denim jacket': layer('denim', 'denim jacket'), 'jean jacket': layer('denim', 'denim jacket'), 'leather jacket': { ...layer('jacket', 'leather jacket'), first: '#1b1b1f' }, blazer: layer('blazer', 'blazer'), suit: { ...layer('blazer', 'suit'), on: { layer: 'blazer', bottom: 'trousers' }, also: 'bottomColor' }, waistcoat: layer('waistcoat', 'waistcoat'), vest: layer('waistcoat', 'waistcoat'),
  hoodie: layer('hoodie', 'hoodie'), hoody: layer('hoodie', 'hoodie'), sweatshirt: layer('hoodie', 'hoodie'), kurta: layer('kurta', 'kurta'), sherwani: layer('sherwani', 'sherwani'), anarkali: layer('anarkali', 'anarkali'), 'nehru jacket': layer('nehru', 'Nehru jacket'), sweater: layer('sweater', 'sweater'), jumper: layer('sweater', 'sweater'), 'roll neck': layer('sweater', 'sweater'), turtleneck: layer('sweater', 'sweater'), cape: layer('cape', 'cape'), cloak: layer('cape', 'cape'),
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
const STYLES = { 'side parting': 'sidepart', 'side part': 'sidepart', 'curly top': 'curlytop', curly: 'curly', curls: 'curly', wavy: 'wavy', afro: 'afro', spiky: 'spiky', spikes: 'spiky', mohawk: 'mohawk', quiff: 'quiff', bob: 'bob', ponytail: 'ponytail', 'pony tail': 'ponytail', 'top knot': 'topknot', topknot: 'topknot', bun: 'topknot', 'man bun': 'topknot', bald: 'bald', 'swept back': 'swept', slicked: 'swept', 'slicked back': 'swept', cropped: 'cropped', 'long wavy': 'longwavy', 'my own hair': 'photo', 'hair from the photo': 'photo' };
const STYLE_WORDS = { sidepart: 'a side parting', curlytop: 'a curly top', short: 'short', long: 'long', longwavy: 'long wavy', bald: 'bald', afro: 'an afro', mohawk: 'a mohawk', quiff: 'a quiff', bob: 'a bob', ponytail: 'a ponytail', topknot: 'a top knot', swept: 'swept back', photo: 'your own' };
const PATTERN = { plain: 'plain', striped: 'stripes', stripes: 'stripes', stripy: 'stripes', pinstripe: 'pinstripe', pinstriped: 'pinstripe', checked: 'check', check: 'check', checkered: 'check', plaid: 'check', dotted: 'dots', dots: 'dots', 'polka dot': 'dots', 'polka dots': 'dots', hearts: 'hearts', floral: 'floral', flowery: 'floral', flowers: 'floral', zigzag: 'zigzag', camo: 'camo', camouflage: 'camo', 'tie dye': 'tiedye', 'tie-dye': 'tiedye', rainbow: 'rainbow', galaxy: 'galaxy', sequin: 'sequins', sequins: 'sequins', sparkly: 'sequins', glitter: 'sequins', glittery: 'sequins' };
const MOODS = { smile: 'happy', smiling: 'happy', happy: 'happy', cheerful: 'happy', angry: 'angry', mad: 'angry', furious: 'angry', surprised: 'surprised', shocked: 'surprised', thoughtful: 'thinking', thinking: 'thinking', neutral: null, serious: null, calm: null, 'stop smiling': null };
const PLAYS = { wave: 'wave', waving: 'wave', 'say hi': 'wave', 'say hello': 'wave', nod: 'nod', 'nod your head': 'nod', think: 'think', cheer: 'success', celebrate: 'success', 'hands up': 'success', dance: 'dance', dancing: 'dance', disco: 'disco', 'disco dance': 'disco', 'dance disco': 'disco', robot: 'robot', 'robot dance': 'robot', 'do the robot': 'robot', 'dance like a robot': 'robot', bow: 'bow', laugh: 'laugh', laughing: 'laugh' };
const PLAY_WORDS = { wave: 'Waving', nod: 'Nodding', think: 'Thinking', success: 'Cheering', dance: 'Dancing', disco: 'Disco', robot: 'Robot dance', bow: 'Taking a bow', laugh: 'Laughing' };
const PLACES = { studio: 'studio', 'plain background': 'studio', sunset: 'sunset', beach: 'beach', sea: 'beach', seaside: 'beach', cafe: 'cafe', 'café': 'cafe', 'coffee shop': 'cafe', 'coffee house': 'cafe', stage: 'stage', concert: 'stage', 'concert stage': 'stage', 'rock concert': 'stage', rooftop: 'rooftop', 'roof top': 'rooftop', roof: 'rooftop', 'roof terrace': 'rooftop', 'disco background': 'disco', 'disco backdrop': 'disco', 'disco lights': 'disco', nightclub: 'disco', club: 'disco', space: 'space', forest: 'forest', woods: 'forest', candy: 'candy', 'candy land': 'candy', festival: 'festival' };
const LOOK_WORDS = {
  'something for a party': 'Party', 'something for the party': 'Party', 'party clothes': 'Party', 'something formal': 'Boss', 'something smart': 'Boss', 'something for the office': 'Boss', 'something warm': 'Winter', 'warm clothes': 'Winter', 'something for the beach': 'Beach', 'beach clothes': 'Beach', 'something traditional': 'Festive', 'something festive': 'Festive',
  rockstar: 'Rockstar', 'rock star': 'Rockstar', royal: 'Royal', king: 'Royal', prince: 'Royal', festive: 'Festive', 'beach look': 'Beach', 'beach outfit': 'Beach', 'party look': 'Party', 'party outfit': 'Party', boss: 'Boss', business: 'Boss', 'office look': 'Boss', formal: 'Boss', superhero: 'Hero', 'super hero': 'Hero', hero: 'Hero', 'hip hop': 'Hip-hop', 'hip-hop': 'Hip-hop', rapper: 'Hip-hop', winter: 'Winter', cowboy: 'Cowboy', hippie: 'Hippie', hippy: 'Hippie', diwali: 'Diwali', holi: 'Holi', 'pop star': 'Pop star', popstar: 'Pop star', birthday: 'Birthday', graduate: 'Graduate', graduation: 'Graduate' };
const COMMANDS = {
  undo: 'undo', 'make a card': 'card', 'share card': 'card', 'make a share card': 'card', 'make a sticker': 'card', 'share my avatar': 'card', 'go back': 'undo', 'undo that': 'undo', redo: 'redo', 'surprise me': 'surprise', surprise: 'surprise', random: 'surprise', confetti: 'confetti', 'take a photo': 'photo', 'take a picture': 'photo', 'take a snapshot': 'photo', 'take my picture': 'photo', 'take my photo': 'photo',
  'show my face': 'face', 'show the face': 'face', 'face view': 'face', closer: 'face', 'zoom in': 'face', 'close up': 'face', 'full body': 'body', 'whole body': 'body', 'zoom out': 'body', 'further away': 'body', 'turn around': 'turn', spin: 'turn', rotate: 'turn', 'stop turning': 'still', 'stop spinning': 'still', 'stop rotating': 'still',
  reset: 'reset', 'start over': 'reset', 'back to normal': 'reset', 'original clothes': 'reset', 'take everything off': 'reset', 'remove everything': 'reset', stop: 'stop', 'stop dancing': 'stop', 'be quiet': 'stop',
  stylized: 'stylized', stylised: 'stylized', cartoon: 'stylized', realistic: 'realistic', // how the avatar is drawn (avatar/drawing.js), not another body
};
const COMMAND_WORDS = { card: 'Your card', undo: 'Undone', redo: 'Done again', surprise: 'Surprise!', confetti: 'Confetti!', photo: 'Picture saved', face: 'Closer', body: 'Full body', turn: 'Turning around', still: 'Standing still', stylized: 'Stylized look', realistic: 'Realistic look', reset: 'Back to the start', stop: 'Stopped' };
const KINDS = { man: 'male', male: 'male', boy: 'male', guy: 'male', woman: 'female', female: 'female', girl: 'female', lady: 'female' };
const OTHER_DRAWING = { stylized: 'realistic', realistic: 'stylized' };
const KIND_WORDS = { male: 'The man', female: 'The woman' };
const SHADES = { dark: -0.32, deep: -0.32, light: 0.38, pastel: 0.5, pale: 0.5, bright: 0.12 };

// one list of everything it knows: the longest words first, so "cowboy hat" is not the cowboy look
const KNOWN = new Map();
const learn = (type, list) => { for (const [word, value] of Object.entries(list)) if (!KNOWN.has(word)) KNOWN.set(word, { type, value, word }); };
learn('command', COMMANDS); learn('thing', THINGS); learn('thing', Object.fromEntries(NOT_HERE.map((w) => [w, { none: true, label: w }]))); learn('style', STYLES); learn('play', PLAYS); learn('place', PLACES); learn('look', LOOK_WORDS); learn('mood', MOODS); learn('kind', KINDS);
for (const word of ['rose gold', 'blond', 'light brown', 'dark brown', ...Object.keys(COLOURS), ...Object.keys(HAIR_COLOURS), 'porcelain', 'warm beige', 'caramel', 'deep brown', 'fair']) if (!KNOWN.has(word)) KNOWN.set(word, { type: 'colour', value: word, word });
learn('pattern', PATTERN); learn('shade', SHADES);
learn('no', Object.fromEntries(['no', 'remove', 'without', 'take off', 'lose', 'drop', 'hide', 'delete', "don't", 'dont', 'not', 'stop'].map((w) => [w, true])));
learn('yes', Object.fromEntries(['add', 'put on', 'put', 'wear', 'wearing', 'give', 'make', 'change', 'turn', 'try', 'get', 'have', 'be'].map((w) => [w, true])));
learn('a', { a: true, an: true });
learn('length', { long: 'long', longer: 'long', short: 'short', shorter: 'short' });
learn('taller', { taller: 0.04, tall: 0.04 }); learn('shape', { slim: 'slim', slimmer: 'slim', slender: 'slim', thinner: 'slim', skinny: 'slim', lean: 'slim', athletic: 'athletic', sporty: 'athletic', toned: 'athletic', strong: 'strong', stronger: 'strong', muscular: 'strong', buff: 'strong', curvy: 'curvy', curvier: 'curvy', plump: 'full', chubby: 'full', chubbier: 'full', heavier: 'full' }); learn('size', { bigger: 0.04, larger: 0.04, smaller: -0.04 });
learn('tone', { darker: -0.18, lighter: 0.2, brighter: 0.14 });
learn('it', { it: true, that: true, them: true, this: true });
learn('backdrop', { background: true, backdrop: true, scene: true });
learn('outfit', { look: true, outfit: true, clothes: true, costume: true });
learn('break', { and: true, then: true, with: true, plus: true, also: true, but: true, ',': true });
const LONGEST = Math.max(...[...KNOWN.keys()].map((w) => w.split(' ').length));
/** Words that mean nothing here, so they are not taken for a wrongly typed colour or piece of clothing. */
const PLAIN = new Set('the my your his her our me you i we he she they to of in on at for please can could would want like some into from now is are so very really just little bit colour color coloured colored style dress show go let lets us face head body avatar new nice cool beautiful pretty all everything one ones thing things there here will should do does what who how why when where hello hey hi okay thanks thank great good more less than as set use pick choose need love tell about think am be been being was take back off hand hands same today myself yourself itself wanna gonna got its another other also too again last yes yeah ok sir much many only still maybe actually look looks looking'.split(' '));
/** Real words that are one letter away from something here: "chair" is not a chain, "write" is not white. */
const REAL = new Set(`beans bears beats bench bends bland blank blaze blend blind blink block blood blown board boats bolts books boost booth bring caddy carton chair chance changed charge cheek chick chuck clock close closed closet clothed clown cloth
  crowd crows cures curry dancer earning flora flower format greed greet hears heats hooks howdy linger loner marry merry neural paint parts paste peace pears pints place plain plant plants price print prints quiet quite remote removed scare scars scary scent shaded shakes shapes shares sheet shift shoot shops shore shots shout shows sliced slower solver sorter space spade spare speck speed spend spent spice spicy spies spite sport starts store story strip strips strikes
  stubs study stumble talker thick thirsty trailer trailers violent watch waiting waving weaving while whine whole winner witch women words worse write writer wrong`.split(/\s+/).filter((w) => !KNOWN.has(w)));
const short4 = [...KNOWN.keys()].filter((w) => w.length === 4 && !w.includes(' '));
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

/** What a word with a typing mistake was to be. In a short word only two letters in the wrong order, or one that is missing, count: too much looks alike there. */
function meant(word) {
  if (word.length > 4) return single.find((w) => w[0] === word[0] && near(word, w));
  if (word.length < 4) return undefined;
  const letters = [...word].sort().join('');
  return short4.find((w) => w[0] === word[0] && [...w].sort().join('') === letters && near(word, w)) ?? (word === 'blak' ? 'black' : word === 'shrt' ? 'shirt' : undefined);
}

const either = (words) => [...words].sort((a, b) => b.length - a.length).join('|');
const TINT = `(?:(?:${either(Object.keys(SHADES))})\\s+)?(?:${either([...Object.keys(COLOURS), ...Object.keys(HAIR_COLOURS)])})`;
const NOT_OFF = '(?!(?:and|then|with|put|take|wear|add|off|on|but|remove|make)\\b)[\\w\'-]+\\s+';
/** The same wish in the words the rules know: "take the hat off" is "remove the hat", "from red to blue" is "blue". Order matters. */
const SAME = [
  [/\b(?:to|into|in|inside|at) (?:a|the) disco\b(?! (?:dance|move|song|music))/g, ' nightclub '], // the place; "disco" alone is the dance
  [/\b(?:do not|does not|did not|doesn't|doesnt|didn't|didnt|never|dont|don t)\b/g, "don't"],
  [/\b(?:why don't (?:you|we|i)|why not|how about|what about)\b/g, ' '],
  [/\b(?:i )?(?:hate|dislike)\b|\b(?:i )?don't (?:want|like|need)(?: to (?:have|wear))?\b|\bget rid of\b|\b(?:take|throw) away\b|\b(?:stop|don't|not) wear(?:ing)?\b|\bno (?:more|longer)\b/g, ' remove '],
  [/\bhappy (?:birthday|diwali|holi|new year)\b|\bhappy with\b/g, ' '],
  [/\b(hey|hi|hello|thanks|thank you|okay|ok|yo|oh|come on|good) (?:man|boy|girl|guy|lady|woman)\b/g, '$1'],
  [/\bdress (?=(?:me|him|her|you|it|up|like|as|the)\b)/g, 'show '],
  [/\bshave (?:my |the |his |your )?head\b/g, 'bald'], [/\b(?:clean[ -]shaven|shaved?(?: off)?(?: (?:my|the|his|your))?(?: (?:beard|moustache|mustache|stubble|face))?)\b/g, 'remove beard'],
  [/\bsun glasses\b/g, 'sunglasses'],
  [/\bgo back to (?!normal)/g, 'to '],
  [/\bswitch (?:back )?(?=to (?:the )?(?:styli[sz]ed|realistic)\b)/g, ''],
  [/\b((?:me|him|her|you|avatar)(?: look)?(?: a (?:little )?bit| a little)?) shorter\b(?! (?:hair|skirt))/g, '$1 smaller'],
  [new RegExp(`\\b(?:take|get|put|pull|want|keep)\\s+((?:${NOT_OFF}){1,4})off\\b`, 'g'), 'remove $1'],
  [new RegExp(`(^|,\\s*|\\b(?:and|then)\\s+)((?:${NOT_OFF}){1,3})off\\b(?! white)`, 'g'), '$1remove $2'],
  [/\b(?:instead of|rather than)\s+(?:(?!and\b|then\b)[\w'-]+\s*)+/g, ' '],
  [new RegExp(`\\bfrom ${TINT} (?:in)?to\\b`, 'g'), ' '],
  [new RegExp(`\\b(?:the|my|his|her) ${TINT} ((?:[\\w'-]+ ){1,2})(?:in)?to (?=(?:a )?${TINT}\\b(?! \\w))`, 'g'), '$1'],
  [/\b(?:replace|swap|exchange)\s+((?:(?!and\b|then\b)[\w'-]+\s+){1,4}?)(?:with|for|by)\s+/g, 'remove $1, add '],
  [/\bchange\s+((?:(?!and\b|then\b|to\b|into\b)[\w'-]+\s+){1,4}?)(?:in)?to\s+(?=an? )/g, 'remove $1, add '],
];

function read(text) {
  const words = text.replace(/[.!?;:]+/g, ' , ').replace(/,/g, ' , ').replace(/[^\p{L}\p{N}#',\s-]/gu, ' ').split(/\s+/).filter(Boolean), out = [], missed = [];
  for (let i = 0; i < words.length;) {
    let n = Math.min(LONGEST, words.length - i), hit = null;
    for (; n > 0 && !(hit = KNOWN.get(words.slice(i, i + n).join(' '))); n--);
    if (!hit && /^#[0-9a-f]{6}$/.test(words[i])) hit = { type: 'colour', value: words[i], word: words[i] };
    if (!hit && !PLAIN.has(words[i]) && !REAL.has(words[i])) { const guess = meant(words[i]); if (guess) hit = KNOWN.get(guess); }
    if (hit) out.push({ ...hit, to: /^(to|in|at|into|on|like)$/.test(words[i - 1]) || (/^(the|a|an)$/.test(words[i - 1]) && /^(to|in|at|into|on|like)$/.test(words[i - 2])) });
    else if (!PLAIN.has(words[i])) { missed.push(words[i]); out.push({ type: 'unknown', word: words[i] }); }
    i += Math.max(1, n);
  }
  return { tokens: out, missed };
}

const hex = (v) => `#${v.map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, '0')).join('')}`;
/** A colour lighter (by > 0) or darker. */
export function shade(colour, by) { return hex([1, 3, 5].map((i) => { const c = parseInt(colour.slice(i, i + 2), 16); return by < 0 ? c * (1 + by) : c + (255 - c) * by; })); }
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const QUESTION = /^\s*(?:(?:and|so|but|hey|hi|hello|ok|okay)[\s,]+)*(?:(?:what|who|whose|whom|which|when|where|how|why)\b(?!\s+(?:about|not|don'?t)\b)|what's|who's|where's|how's|i (?:went|was|saw|had|did)\b|(?:is|are|was|were|does|did|has)\s|(?:do|have|am|should|may|can|could) (?:you (?:see|hear|tell|know|have|like|think|understand|speak|feel)\b|i\b(?! have| get| wear)|we|they\b))/i;

/**
 * @param now { kind, canWear, hairStyles: [[value, name]], spec, look, last }: last: what "it" is, from the answer before
 */
export function understand(text, now) {
  const out = { spec: {}, look: {}, mood: undefined, plays: [], commands: [], say: null, kind: null, words: [], problems: [], missed: [], parts: new Set(), last: now.last ?? null };
  text = String(text ?? '').trim().replace(/[’`]/g, "'");
  // a question is not a wish: "is my shirt red?" must not make it red
  if (QUESTION.test(text)) { out.missed = text.toLowerCase().split(/\s+/); return out; }
  // words to speak or to print are taken as they are; everything before them is still a wish
  const speak = /(?:^|\b(?:and|then)\s+|[,.]\s*)(?:please\s+)?(?:(?:can|could|will|would) you\s+(?:please\s+)?|i want you to\s+|(?:make|let) (?:him|her|it|me|the avatar)\s+)?say(?:\s*:|\s+)\s*(?!(?:hi|hello)(?:[\s.!]*$|\s+(?:and|then)\b))(.+)$/is.exec(text);
  if (speak) { out.say = speak[1].trim().replace(/^["“'](.*)["”']$/s, '$1'); text = text.slice(0, speak.index); }
  const print = /\b(?:write|print)\s+["“']?(.+?)["”']?\s+on\s+(?:my|the|his|her|your)\s+(?:t-?\s?shirt|shirt|chest|top|tee)\b/i.exec(text);
  if (print) { out.look.print = print[1]; out.parts.add('top'); out.words.push(`“${print[1]}” on the shirt`); out.last = SHIRT; text = `${text.slice(0, print.index)} , ${text.slice(print.index + print[0].length)}`; }

  text = text.toLowerCase(); for (const [from, to] of SAME) text = text.replace(from, to);
  text = text.replace(/\b(?:remove|delete|without|no|clear)\s+(?:the |my |any )?(?:text|writing|words|letters|print)\b(?:\s+(?:from|on|off)\s+(?:the |my |his |her )?(?:t-?\s?shirt|shirt|chest|top|tee)\b)?/, () => { out.look.print = ''; out.parts.add('top'); out.words.push('Nothing on the shirt'); return ' , '; });

  const { tokens, missed } = read(text);
  out.missed = missed;
  const styles = new Map(now.hairStyles ?? []);
  const canDress = () => now.canWear || ['male', 'female'].includes(out.kind);

  // ---- into pieces: each has at most one thing, with the colours and patterns that belong to it ----
  // no: this is not wanted. first: its colour was named before it ("red hair", not "hair red"). back: it belongs to what was named before ("a jacket with dots")
  const fresh = () => ({ colours: [], patterns: [], shade: null, length: null, style: null, tone: null, thing: null, no: null, it: false, size: false, first: false, back: false, bare: true });
  const pieces = []; let p = fresh(), no = null, back = false; // no: the word that said so
  const described = (q) => q.colours.length || q.patterns.length || q.length || q.shade !== null || q.tone !== null;
  const flush = () => { if (described(p) || p.thing || p.style || p.it) { p.back = back; pieces.push(p); back = false; } p = fresh(); };
  const has = (type) => tokens.some((t) => t.type === type);
  const ABOUT = ['colour', 'shade', 'pattern', 'length', 'tone'];
  /** The place of the thing that the describing words from i on stand before, or -1. */
  const ahead = (i) => { while (ABOUT.includes(tokens[i]?.type)) i++; return tokens[i]?.type === 'thing' || tokens[i]?.type === 'style' ? i : -1; };
  /** Without commas ("red hair blue shirt"): whether the describing word i is about the next thing and not about the one before it. */
  const nextOne = (i) => {
    if (!p.thing && !p.style) return false;
    if (p.no) return true;
    const j = ahead(i);
    if (j < 0) return false;
    if (tokens[j].value.hair && !p.thing) return false; // "curly red hair"
    if (described(p)) return p.first || !ABOUT.includes(tokens[i - 1]?.type);
    return !(p.thing?.bare || ABOUT.includes(tokens[j + 1]?.type)); // "hat black shirt white"
  };
  const instead = () => { const say = 'Tell me what you want instead.'; if (!out.problems.includes(say)) out.problems.push(say); no = null; };
  for (const [i, t] of tokens.entries()) {
    const next = tokens[i + 1];
    if (ABOUT.includes(t.type)) {
      if (nextOne(i)) { if (p.no) no = null; flush(); }
      else if (no && !p.no && pieces.at(-1)?.no && t.type === 'colour') no = null; // "remove the hat, red shirt"
      if (no) p.no = no;
    }
    if (t.type === 'break') { if (p.no && !p.thing && !p.style && !p.it) no = null; flush(); if (t.word === 'with') back = true; if (t.word === 'with' || t.word === 'then' || t.word === 'but') no = null; }
    else if (t.type === 'no') { flush(); no = t.word; }
    else if (t.type === 'yes') { if (no && (no === 'no' || tokens[i - 1].type !== 'no')) { flush(); no = null; } } // "don't make it red" is still a no; "no, make it red" is not
    else if (t.type === 'a') { if (p.thing || p.style) { if (p.no) no = null; flush(); } }
    else if (t.type === 'colour') { p.colours.push({ name: t.value, shade: p.shade }); p.shade = null; }
    else if (t.type === 'shade') p.shade = t.value;
    else if (t.type === 'pattern') p.patterns.push(t.value);
    else if (t.type === 'length') p.length = t.value;
    else if (t.type === 'tone') p.tone = t.value;
    else if (t.type === 'it') { p.it = true; p.no = no; }
    else if (t.type === 'unknown') { if (p.colours.length && !p.thing && !p.style && !p.it && ahead(i + 1) < 0 && next?.type !== 'unknown' && !(i && tokens[i - 1].type === 'unknown')) { p.thing = { none: true, label: t.word }; flush(); } }
    else if (t.type === 'style' || t.type === 'thing') {
      if (p.thing || (p.style && (t.type === 'thing' ? !t.value.hair : !(p.length || t.value === 'wavy')))) flush();
      if (!p.style) p.first = !!described(p);
      if (t.type === 'style') p.style = t.value; else p.thing = t.value;
      p.no = no;
    } else if (t.type === 'mood') { const m = no ? null : t.value; out.mood = m; out.words.push(m === null ? 'No mood' : cap(m)); }
    else if (t.type === 'play') {
      if (no) { out.commands.push('stop'); out.words.push(COMMAND_WORDS.stop); }
      else if (t.value === 'disco' && next?.type === 'backdrop') { out.look.backdrop = 'disco'; out.words.push('Disco backdrop'); }
      else { out.plays.push(t.value); out.words.push(PLAY_WORDS[t.value]); }
    } else if ((t.type === 'place' || t.type === 'look') && !t.to && next?.type === 'thing') continue; // "a winter jacket" is a jacket, not the whole winter look
    else if (t.type === 'place') { const v = no ? 'studio' : t.value; out.look.backdrop = v; out.last = null; out.words.push(v === 'studio' ? 'Plain studio' : cap(WARDROBE.backdrop.find(([w]) => w === v)[1])); }
    else if (t.type === 'look') {
      if (no) { instead(); continue; }
      const l = LOOKS.find((x) => x.name === t.value); out.look = { ...DEFAULT_LOOK, ...l.look, ...out.look }; if (l.hair) for (const [k, v] of Object.entries(l.hair)) if (k !== 'hair_style' || styles.has(v)) out.spec[k] = v; out.words.push(`${l.name} look`); out.parts.add('all'); out.last = null;
    } else if (t.type === 'command' && OTHER_DRAWING[t.value]) {
      if (p.it && !described(p)) p = fresh(); // "make it stylized": the avatar, not the hat named before
      const v = no ? OTHER_DRAWING[t.value] : t.value; no = null; out.commands.push(v); out.words.push(COMMAND_WORDS[v]);
    } else if (t.type === 'command') {
      if (no) { if (t.value === 'turn') { out.commands.push('still'); out.words.push(COMMAND_WORDS.still); } no = null; continue; } // "don't stop"
      // "reset the hair", "undo the red hat": there is only one step back and one start, and that is not what was asked
      if (['undo', 'redo', 'reset'].includes(t.value) && next && (OTHER_DRAWING[next.value] || !['break', 'command', 'unknown', 'yes', 'it'].includes(next.type))) { out.problems.push(t.value === 'reset' ? 'I can only put everything back: say "reset". Or name what you want, for example "brown hair".' : `Say only "${t.value}" for the last change, or name what you want.`); while (tokens[i + 1] && tokens[i + 1].type !== 'break') tokens.splice(i + 1, 1); continue; }
      out.commands.push(t.value); out.words.push(COMMAND_WORDS[t.value]);
    } else if (t.type === 'kind') { if (no) { instead(); continue; } out.kind = t.value; out.last = null; out.words.push(KIND_WORDS[t.value]); }
    else if (t.type === 'size' && (p.thing || p.style || p.it || ahead(i + 1) >= 0)) { p.size = true; if (!p.thing && !p.style && !p.it) p.length = null; }
    else if (t.type === 'shape' && !p.thing) {
      const own = BODY_SHAPES[out.kind ?? now.kind]; if (!own) { out.problems.push('This body has one build.'); continue; }
      const v = no ? 'standard' : own.includes(t.value) ? t.value : COUNTERPART[t.value]; no = null; out.spec.body_shape = v; out.words.push(v === 'standard' ? 'Standard build' : `${cap(v)} build`); out.parts.add('all');
    }
    else if ((t.type === 'taller' || t.type === 'size') && !p.thing) { if (no) { instead(); continue; } out.spec.height = (out.spec.height ?? now.spec.height) + t.value; out.words.push(t.value > 0 ? 'Taller' : 'Smaller'); out.parts.add('all'); }
    else if (t.type === 'backdrop') {
      const after = i + 1; let coloured = p.colours.length > 0;
      while (tokens[after] && ['colour', 'shade'].includes(tokens[after].type) && ahead(after) < 0) { tokens.splice(after, 1); coloured = true; } // "background red"
      if (coloured) { out.problems.push('The background is a place: the beach, a café, a stage, a rooftop, space, a forest, a sunset, a festival or the studio.'); p = fresh(); } else if (no) { out.look.backdrop = 'studio'; out.words.push('Plain studio'); }
    } else if (t.type === 'outfit' && no) { if (['look', 'costume'].includes(t.word)) continue; out.commands.push('reset'); out.words.push(COMMAND_WORDS.reset); }
  }
  flush();

  // ---- what is not wanted: "not a red shirt, a blue one", "no stripes", "don't make it red" ----
  for (const [i, q] of pieces.entries()) {
    if (!q.no) continue;
    const after = pieces[i + 1], own = q.thing || q.style;
    if (own && after && !after.no && !after.thing && !after.style && !after.it && (after.colours.length || after.patterns.length)) { after.thing = q.thing; after.style = q.style; q.gone = true; } // "a blue one"
    else if (!own && q.patterns.length && !q.colours.length) { q.no = null; q.patterns = ['plain']; q.back = true; }
    else if (!own && !q.it && described(q)) { q.gone = true; if (!pieces.some((x) => x !== q && !x.no && described(x))) instead(); }
    else if (q.it && (described(q) || /^(no|not|don't)$/.test(q.no))) { q.gone = true; instead(); }
    else if ((q.thing?.hair || q.thing?.skin || (q.thing?.bare && !q.style)) && described(q)) { q.gone = true; instead(); } // "no red hair" does not mean no hair
  }

  // ---- colours find their thing: "hair and shoes red", "black shirt and trousers", "red and white striped shirt", "make it blue" ----
  const isHair = (q) => q.style || q.thing?.hair;
  for (let i = 0; i < pieces.length; i++) {
    const q = pieces[i], own = q.thing || q.style, before = pieces.slice(0, i).reverse().find((x) => !x.gone && !x.no && !x.thing?.none), after = pieces[i + 1];
    if (q.gone || own || q.it) continue;
    const goesBack = before && (q.back || (before.colours.length && !before.first && (before.thing || before.style))); // "shirt red and blue and a hat"
    if (!goesBack && !(q.length && !q.colours.length) && after && !after.gone && !after.no && (after.thing || after.style)) { after.colours.unshift(...q.colours); after.patterns.unshift(...q.patterns); after.length ??= q.length; after.first = true; q.gone = true; continue; }
    if (before) { before.colours.push(...q.colours); before.patterns.push(...q.patterns); before.tone ??= q.tone; before.length ??= q.length; q.gone = true; }
  }
  const once = (say) => { if (!out.problems.includes(say)) out.problems.push(say); };
  let metal = null; // the first one that was named
  const put = {}; // what this sentence has put on already, by place: { hat: words }
  const alive = pieces.filter((q) => !q.gone), empty = (q) => q.thing?.bare && !q.style && !q.length && !q.colours.length && !q.patterns.length && q.tone === null && !q.no && !q.size;
  for (let i = 1; i < alive.length; i++) if (empty(alive[i]) && alive[i - 1].colours.length) alive[i].colours.push(alive[i - 1].colours[0]);
  for (let i = alive.length - 2; i >= 0; i--) if (empty(alive[i]) && alive[i + 1].colours.length) alive[i].colours.push(alive[i + 1].colours[0]);

  const paint = (c, table) => { const base = table[c.name] ?? COLOURS[c.name] ?? HAIR_COLOURS[c.name] ?? SKINS[c.name] ?? (c.name.startsWith('#') ? c.name : null); return base && c.shade ? shade(base, c.shade) : base; };
  const say = (c) => `${c.shade ? `${Object.keys(SHADES).find((k) => SHADES[k] === c.shade)} ` : ''}${c.name}`;
  for (const q of alive) {
    let t = q.thing;
    if (t?.none) { once(`“${cap(t.label)}” cannot be changed here.`); continue; }
    if (q.it && !t && !q.style) {
      if (!out.last) { if (q.no || described(q) || q.size) once('What do you mean by “it”? Name it, for example "the jacket".'); continue; }
      if (!q.no && !described(q) && !q.size && (!out.last.on || Object.entries(out.last.on).every(([k, v]) => ({ ...now.look, ...out.look })[k] === v))) continue; // "I like that"
    }
    if (q.shade !== null && !q.colours.length) q.tone ??= q.shade / 2; // "dark hair"
    if (q.size) { once(`I cannot change the size of the ${(t ?? (q.style ? HAIRS : out.last)).label}.`); if (!described(q)) continue; }
    if (!t && !q.style && (q.it || q.length && q.back || q.colours.length || q.tone !== null || q.patterns.length)) t = out.last;
    if (!t && !q.style) {
      if (q.length) { if (!has('taller')) { q.style = null; t = q.length === 'long' ? HAIRS : null; } if (!t) { out.problems.push('Short what? Say "short hair" or "smaller".'); continue; } }
      else if (q.colours.length || q.patterns.length || q.tone !== null) { { const what = q.colours[0] ? say(q.colours[0]) : q.patterns[0] ? Object.keys(PATTERN).find((k) => PATTERN[k] === q.patterns[0]) : q.tone > 0 ? 'lighter' : 'darker'; once(`${cap(what)} what? Say for example "${what} shirt".`); } continue; } else continue;
    }
    if (isHair(q) || t?.hair) {
      const style = q.length === 'long' && q.style === 'wavy' ? 'longwavy' : q.style ?? q.length, colour = q.colours[0] && paint(q.colours[0], HAIR_COLOURS);
      if (q.no) { if (q.style && q.style !== 'bald') out.spec.hair_style = 'short'; else out.spec.hair_style = q.style === 'bald' ? 'short' : 'bald'; if (styles.has(out.spec.hair_style)) out.words.push(out.spec.hair_style === 'bald' ? 'No hair' : 'Short hair'); }
      else if (style) out.spec.hair_style = style;
      if (out.spec.hair_style && !styles.has(out.spec.hair_style) && (!out.kind || out.kind === now.kind)) { out.problems.push(out.spec.hair_style === 'bald' ? 'This body cannot be bald.' : `This body cannot have ${STYLE_WORDS[out.spec.hair_style] ?? out.spec.hair_style}${/^an? /.test(STYLE_WORDS[out.spec.hair_style] ?? '') ? '' : ' hair'}.`); delete out.spec.hair_style; if (colour) out.words.push(`${cap(say(q.colours[0]))} hair`); }
      else if (style && !q.no) out.words.push(cap(`${colour ? `${cap(say(q.colours[0]))}, ` : ''}${style === 'bald' ? (colour ? 'bald' : 'Bald') : /^an? /.test(STYLE_WORDS[style] ?? '') ? STYLE_WORDS[style].replace(/^an? /, '') : `${STYLE_WORDS[style] ?? style} hair`}`));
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
      if ((out.kind ?? now.kind) !== 'male') { if (!q.no) once('Only the man can have a beard.'); continue; }
      if (q.no && out.spec.facial_hair) continue; // "a moustache, not a beard"
      out.spec.facial_hair = q.no ? 'none' : t.face; out.words.push(q.no ? 'Clean shaven' : cap(t.label)); out.parts.add('face'); out.last = t;
      if (q.colours.length || q.tone !== null) once('A beard has the colour of the hair.');
      continue;
    }
    // clothes and extras
    if (q.no) {
      if (!t.off) { out.problems.push(`The ${t.label} ${t.spec === 'shirt_color' ? 'stays' : 'stay'} on.`); continue; }
      Object.assign(out.look, t.off); for (const k of Object.keys(t.off)) delete put[k]; out.words.push(`No ${t.on.hat ? 'hat' : t.label}`); if (t.part) out.parts.add(t.part); out.last = t; continue;
    }
    if (!canDress()) { // the stylised figure has its own two colours
      if (t.spec && q.colours[0]) { out.spec[t.spec] = paint(q.colours[0], COLOURS); out.words.push(`${cap(say(q.colours[0]))} ${t.label}`); out.last = t; } else once(`This figure cannot wear ${/s$/.test(t.label) ? '' : 'a '}${t.label}. Try the man or the woman.`);
      continue;
    }
    if (t.on.bottom === 'skirt' && q.length === 'long') t = THINGS['long skirt'];
    else if (t.on.bottom === 'longskirt' && q.length === 'short') t = THINGS.skirt;
    else if (q.length && !/skirt/.test(t.label)) { once(`The ${t.label} ${/s$/.test(t.label) ? 'have' : 'has'} only one length.`); if (q.it || (!q.colours.length && !q.patterns.length && t.bare)) continue; }
    const wearing = { ...now.look, ...out.look }, known = q.it && !q.thing && Object.entries(t.on).every(([k, v]) => wearing[k] === v); // "make it blue": the thing is there already
    const place = Object.keys(t.on)[0];
    if (place && put[place] && put[place].label !== t.label) { once(`Only one fits: the ${t.label}, not the ${put[place].label}.`); out.words = out.words.filter((w) => w !== put[place].said); }
    if (!known) Object.assign(out.look, t.on);
    if (t.jewel) { const c = q.colours[0]; if (c) { if (METALS[c.name]) { if (out.look.metal && metal && metal !== c.name) { once(`All jewellery has the same metal: ${metal}.`); q.colours = []; } else { out.look.metal = METALS[c.name]; metal = c.name; } } else out.look.gemColor = paint(c, COLOURS); } }
    else {
      const first = q.colours[0] ? paint(q.colours[0], COLOURS) : t.first;
      if (first && !known || q.colours[0]) { out.look[t.colour] = first; if (t.also) out.look[t.also] = first; }
      if (q.colours[1] && t.colour2) out.look[t.colour2] = paint(q.colours[1], COLOURS);
      if (q.patterns[0] && t.pattern) out.look[t.pattern] = q.patterns[0]; else if (q.colours.length && t.pattern && ['rainbow', 'galaxy'].includes(now.look?.[t.pattern])) out.look[t.pattern] = 'plain'; // the colour would not be seen
      if (q.tone !== null) { const from = out.look[t.colour] ?? now.look?.[t.colour]; if (from) { out.look[t.colour] = shade(from, q.tone); } else { out.problems.push(`Give the ${t.label} a colour first.`); continue; } }
      if (empty(q) && !t.first && !(t.on.bottom && now.look?.bottom !== 'trousers')) { out.problems.push(`What about the ${t.label}? Name a colour, for example "red ${t.label}".`); continue; }
    }
    const tint = q.colours.map(say).join(' and '), pat = q.patterns[0] ? Object.keys(PATTERN).find((k) => PATTERN[k] === q.patterns[0]) : '', tone = q.tone === null ? '' : q.tone > 0 ? 'lighter' : 'darker';
    const said = cap([tone, tint, pat, t.label].filter(Boolean).join(' ')); out.words.push(said); if (place) put[place] = { label: t.label, said };
    if (t.part) out.parts.add(t.part); out.last = t;
  }
  if (Number.isFinite(out.spec.height)) out.spec.height = Math.max(0.85, Math.min(1.15, out.spec.height));
  if (out.say) out.words.push(`“${out.say.length > 40 ? `${out.say.slice(0, 38)}…` : out.say}”`);
  return out;
}

/** Whether there is anything to do. */
export const understood = (r) => !!(Object.keys(r.spec).length || Object.keys(r.look).length || r.mood !== undefined || r.plays.length || r.commands.length || r.say || r.kind);
