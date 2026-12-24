// What people type or say to the avatar, and what must come of it (src/living/understand.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_LOOK } from '../src/avatar/wardrobe.js';
import { near, understand, understood } from '../src/living/understand.js';

const styles = (names) => names.split(' ').map((n) => [n, n]);
const MAN = { kind: 'male', canWear: true, hairStyles: styles('short cropped swept quiff curly wavy bob long longwavy ponytail topknot afro spiky mohawk bald'), spec: { hair_color: '#3b2417', skin_tone: '#c68e62', height: 1 }, look: { ...DEFAULT_LOOK }, last: null };
const WOMAN = { ...MAN, kind: 'female', hairStyles: styles('ponytail bob long longwavy') };
const STYLED = { ...MAN, kind: 'styled', canWear: false, hairStyles: styles('short long bald') };
/** Says the sentences one after the other, like a person would, and gives the last answer. */
function tell(who, ...sentences) {
  let now = who, r;
  for (const s of sentences) { r = understand(s, now); now = { ...now, spec: { ...now.spec, ...r.spec }, look: { ...now.look, ...r.look }, last: r.last }; }
  return r;
}
const said = (who, ...s) => tell(who, ...s).words.join(' · ');
const all = (who, pairs) => { for (const [sentence, words] of pairs) assert.equal(said(who, ...[sentence].flat()), words, [sentence].flat().join(' >> ')); };
const nothing = (who, sentences) => { for (const s of sentences) assert.equal(understood(understand(s, who)), false, s); };

test('several wishes at once, with and without commas, as speech gives them', () => {
  all(MAN, [
    ['red hair and a black jacket', 'Red hair · Black jacket'],
    ['red hair blue shirt', 'Red hair · Blue shirt'],
    ['white shoes red hat', 'White shoes · Red cap'],
    ['shirt black trousers white shoes red', 'Black shirt · White trousers · Red shoes'],
    ['curly red hair blue shirt black trousers', 'Red, curly hair · Blue shirt · Black trousers'],
    ['black suit white shirt red tie brown shoes gold watch', 'Black suit · White shirt · Red tie · Brown shoes · Gold watch'],
    ['ponytail red shirt', 'Ponytail · Red shirt'],
    ['red hair short skirt', 'Red hair · Skirt'],
    ['okay so can you give me like a blue shirt and black pants', 'Blue shirt · Black trousers'],
    ['i want red hair a black leather jacket and dance please', 'Dancing · Red hair · Black leather jacket'],
  ]);
});

test('colours and patterns go to the thing they belong to', () => {
  all(MAN, [
    ['black shirt and trousers', 'Black shirt · Black trousers'],
    ['a red and blue striped shirt', 'Red and blue striped shirt'],
    ['shirt red and blue and a hat', 'Red and blue shirt · Cap'],
    ['a jacket with dots and a hat', 'Dotted jacket · Cap'],
    ['blue tie with white dots', 'Blue and white dotted tie'],
    ['red shirt with white trousers', 'Red shirt · White trousers'],
    ['navy blue shirt', 'Navy blue shirt'],
    ['sea green shirt', 'Sea green shirt'],
  ]);
  const r = tell(MAN, 'blue eyes and red hair'); // the blue is not for the hair
  assert.deepEqual(r.words, ['Red hair']); assert.match(r.problems[0], /Eyes/);
  assert.deepEqual(tell(MAN, 'red balloon and black hair').words, ['Black hair']);
  assert.deepEqual(tell(MAN, 'blue background and red hair').words, ['Red hair']);
});

test('taking off and saying no never puts something on', () => {
  for (const s of ['take the hat off', 'take off the hat', 'i want the hat off', 'hat off', 'remove the red hat', 'i hate this hat', "i don't want a hat", 'stop wearing the hat', 'get rid of the hat', 'without a hat']) assert.deepEqual(tell(MAN, s).look, { hat: 'none' }, s);
  all(MAN, [
    ['remove the hat, jacket and tie', 'No hat · No jacket · No tie'],
    ['black hair no glasses and a red tie', 'Black hair · No glasses · Red tie'],
    ['take my jacket off and wear a blue shirt', 'No jacket · Blue shirt'],
    ['remove the jacket put on a hoodie', 'No jacket · Hoodie'],
    ['i want a moustache but no beard', 'Moustache'],
    ['shave my beard', 'Clean shaven'],
    ["don't turn around", 'Standing still'],
    ["don't dance", 'Stopped'],
    ['no, make my hair green', 'Green hair'],
  ]);
  nothing(MAN, ["don't make it red", 'no red hair', 'no long hair', 'i hate red', 'no rockstar look', 'the shirt is not red', "don't say anything", "don't stop", 'remove my shirt']);
});

test('one instead of the other', () => {
  for (const s of ['change the red shirt to blue', 'change shirt from red to blue', 'not a red shirt a blue one', "i don't want the red shirt i want the blue one", 'blue shirt instead of red']) assert.deepEqual(tell(MAN, s).words, ['Blue shirt'], s);
  for (const s of ['a hoodie instead of a jacket', 'replace the jacket with a hoodie', 'change the jacket to a hoodie']) assert.equal(tell(MAN, s).look.layer, 'hoodie', s);
  const hats = tell(MAN, 'a hat and headphones');
  assert.deepEqual(hats.words, ['Headphones']); assert.match(hats.problems[0], /Only one fits/);
  const metal = tell(MAN, 'gold necklace and a silver ring');
  assert.equal(metal.look.metal, 'gold'); assert.match(metal.problems[0], /same metal/);
});

test('"it" is what was named last', () => {
  all(MAN, [
    [['a jacket', 'make it blue'], 'Blue jacket'],
    [['red jacket', 'darker'], 'Darker jacket'],
    [['red jacket', 'remove it'], 'No jacket'],
    [['red jacket', 'take it off', 'put it back'], 'Jacket'],
    [['beard', 'remove it'], 'Clean shaven'],
    [['long skirt', 'make it shorter'], 'Skirt'],
    [['red shirt black hair', 'change it to white'], 'White hair'],
    ['print BOSS on the shirt and make it black', '“BOSS” on the shirt · Black shirt'],
  ]);
  assert.equal(tell(MAN, 'red jacket', 'take me to the beach', 'remove it').look.layer, undefined);
  assert.equal(understood(tell(MAN, 'red jacket', 'i like that')), false);
  nothing(MAN, ['make it blue', 'remove it', 'turn it off']);
});

test('questions and small talk change nothing', () => {
  nothing(MAN, ['is my shirt red', 'do you like red', 'do you have a beard', 'what color is my hair', 'who is the king of england', 'are you happy', 'how are you', 'what is the weather today', 'tell me a joke', 'happy birthday', 'i am happy with this', 'i went to the beach yesterday', 'thanks', 'yes', 'no', '', '👍', 'hair', 'make it']);
  all(MAN, [['what about a red hat', 'Red cap'], ['why not a red hat', 'Red cap'], ['can you change the hair colour to blonde', 'Blonde hair'], ['hey man wave', 'Waving']]);
});

test('typing mistakes are understood, other words are not bent into clothes', () => {
  all(MAN, [['red hiar', 'Red hair'], ['blak jaket', 'Black jacket'], ['jackit red', 'Red jacket'], ['sun glasses', 'Sunglasses']]);
  nothing(MAN, ['chair', 'clown', 'write', 'while', 'bench', 'board', 'books', 'being', 'sport', 'block']);
  assert.ok(near('jaket', 'jacket') && near('hiar', 'hair') && !near('hat', 'shirt'));
});

test('undo and reset are not taken for more than they are', () => {
  assert.deepEqual(tell(MAN, 'undo the last change').commands, ['undo']);
  assert.deepEqual(tell(MAN, 'take everything off').commands, ['reset']);
  nothing(MAN, ['reset the hair', 'undo the red hat']);
  const r = tell(MAN, 'go back to brown hair');
  assert.deepEqual([r.words, r.commands], [['Brown hair'], []]);
});

test('sizes, lengths and things that are not here are said, not guessed', () => {
  assert.equal(tell(MAN, 'make me shorter').spec.height, 0.96);
  assert.equal(tell(MAN, 'make me taller').spec.height, 1.04);
  nothing(MAN, ['bigger glasses', 'make the hat bigger', 'red dress', 'blue shorts', 'space suit', 'background red']);
  assert.deepEqual(tell(MAN, 'winter jacket').look, { layer: 'jacket' }); // not the whole winter look
  assert.match(tell(MAN, 'red beard').problems[0], /colour of the hair/);
});

test('words to say and to print', () => {
  assert.equal(tell(MAN, 'smile and say Welcome to my channel').say, 'Welcome to my channel');
  assert.equal(tell(MAN, 'can you say good morning').say, 'good morning');
  assert.deepEqual(tell(MAN, 'say hello and dance').plays, ['wave', 'dance']);
  assert.equal(tell(MAN, 'write Hello on my shirt').look.print, 'Hello');
  assert.equal(tell(MAN, 'remove the text from the shirt').look.print, '');
});

test('stylized and realistic change how the avatar is drawn, not the body', () => {
  for (const s of ['stylized', 'Stylised', 'make it stylized', 'make me stylized', 'switch to the stylized look', 'stylized look please', 'not realistic', "don't make it realistic"]) { const r = tell(MAN, 'a red hat', s); assert.deepEqual([r.commands, r.kind, r.words, r.problems, r.look], [['stylized'], null, ['Stylized look'], [], {}], s); }
  for (const s of ['realistic', 'make it realistic', 'back to realistic', 'remove the stylized look', 'not stylized', 'no stylized look']) { const r = tell(MAN, s); assert.deepEqual([r.commands, r.kind, r.problems], [['realistic'], null, []], s); }
  assert.deepEqual(tell(STYLED, 'stylized').commands, ['stylized']);
  all(MAN, [['stylized with red hair and wave', 'Stylized look · Waving · Red hair'], ['a stylized woman', 'Stylized look · The woman'], ['cartoon', 'Stylized look']]);
  assert.deepEqual(tell(MAN, 'undo the stylized look').commands, []);
  nothing(MAN, ['is it stylized?', 'a stylish day']);
});

test('the woman, and a body that cannot wear everything', () => {
  all(WOMAN, [['long red hair green shirt black skirt', 'Red, long hair · Green shirt · Black skirt'], ['a man with a beard', 'The man · Beard']]);
  for (const [s, why] of [['beard', /Only the man/], ['bald', /cannot be bald/], ['short hair', /cannot have short hair/], ['the woman with a mohawk', /cannot have a mohawk/]]) { const r = tell(WOMAN, s); assert.match(r.problems[0], why); assert.deepEqual(r.spec, {}); }
  all(STYLED, [['red hair green shirt black trousers', 'Red hair · Green shirt · Black trousers'], ['woman with a hat', 'The woman · Cap']]);
  assert.match(tell(STYLED, 'glasses').problems[0], /cannot wear glasses/);
});
