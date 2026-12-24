import test from 'node:test';
import assert from 'node:assert/strict';
import { replyTo, splitWishes } from '../src/chat/wishes.js';
import { createChatSession } from '../src/chat/session.js';
import { DEFAULT_SPEC, MALE_HAIR_STYLES } from '../src/avatar/spec.js';
import { DEFAULT_LOOK } from '../src/avatar/wardrobe.js';

const now = { kind: 'male', canWear: true, hairStyles: MALE_HAIR_STYLES.map((s) => [s, s]), spec: DEFAULT_SPEC, look: DEFAULT_LOOK };
const split = (t) => { const r = splitWishes(t, now); return [r.wishes.flatMap((w) => w.words).join(' + '), r.rest]; };

test('orders are done by the page, the rest goes to the model', () => {
  assert.deepEqual(split('put on a red hat and tell me a joke'), ['Red cap', 'tell me a joke']);
  assert.deepEqual(split('Put on something for a party and tell me a joke.'), ['Party look', 'tell me a joke.']);
  assert.deepEqual(split('make your hair pink. How old are you?'), ['Pink hair', 'How old are you?']);
  assert.deepEqual(split('Can you dance and then explain gravity?'), ['Dancing', 'explain gravity?']);
  assert.deepEqual(split('can you please dance?')[0], 'Dancing');
  assert.deepEqual(split('switch to stylized and tell me a joke'), ['Stylized look', 'tell me a joke']);
  for (const t of ['make the story realistic', 'switch to French', 'is that realistic?']) assert.deepEqual(split(t), ['', t], t);
});

test('one order may go on: the colour is for all of them', () => {
  assert.deepEqual(split('wear a black shirt, trousers and shoes'), ['Black shirt + Black trousers + Black shoes', '']);
  assert.deepEqual(split('take off the hat and put on a crown, please')[0], 'No hat + Crown');
});

test('talk about clothes and moods changes nothing', () => {
  for (const t of ['I like your red shirt', 'do you like dancing?', 'I am so happy today, my dog came back', 'What should I wear to a wedding? A blue suit?', 'smile is important', 'make me laugh', 'make the story short', 'change the subject', 'give me a recipe for a cake', 'add two and three', 'hello', ''])
    assert.deepEqual(split(t), ['', t], t);
  assert.deepEqual(split('wear a hat and I like red'), ['Cap', 'I like red']);
});

test('a move speaks for itself, a new look gets a word', () => {
  assert.equal(replyTo(splitWishes('dance', now).wishes, 0), ''); assert.ok(replyTo(splitWishes('wear a red hat', now).wishes, 7).length > 3);
});

test('the conversation shows the whole sentence, the model gets its part', async () => {
  let sent = null; const said = [], chat = createChatSession({ send: async (m) => { sent = m; return { ok: true, body: { text: 'Ha.', mood: null, reaction: null } }; }, speak: async (t) => { said.push(t); return true; } });
  assert.equal((await chat.note('wear a hat', 'Cap', 'Done!')).ok, true); assert.deepEqual(said, ['Done!']); assert.equal(chat.busy, false);
  await chat.ask('tell me a joke', { shown: 'wear a tie and tell me a joke', did: 'Tie' });
  assert.deepEqual(sent.map((m) => m.content), ['wear a hat', 'Done!', 'tell me a joke']); assert.ok(sent.every((m) => Object.keys(m).length === 2), 'nothing else is sent');
  assert.equal(chat.messages[2].shown, 'wear a tie and tell me a joke'); assert.equal(chat.messages[2].did, 'Tie');
});
