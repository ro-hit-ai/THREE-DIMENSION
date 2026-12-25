// The host of a group hangout (docs/GAMES.md): who decides, when it speaks, and what it never says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFER, QUIET, TIRED, createHost, fits, promptFor } from '../src/games/host.js';
import { AFTER, GAME_NAMES, HELLOS, ICE, INVITES, JOINS } from '../src/games/hostWords.js';

const wait = () => new Promise((r) => setImmediate(r));
function group(ids, { write = null, can = () => true } = {}) {
  const line = [], started = [], said = [], state = { boss: 'a', playing: false, here: ids }, pages = {};
  const page = (id) => createHost({ send: (d) => { line.push([id, JSON.parse(JSON.stringify(d))]); if (d.host.say) said.push(d.host.say); }, me: () => id, leads: () => state.boss === id, boss: () => state.boss, others: () => (state.here.includes(id) ? state.here.filter((x) => x !== id) : []), name: (x) => x.toUpperCase(),
    able: (x) => x !== 'muted', playing: () => state.playing, can, start: (g) => { started.push([id, g]); state.playing = true; }, write: id === 'a' ? write : null, random: () => 0 });
  for (const id of ids) pages[id] = page(id);
  const run = () => { while (line.length) { const [from, d] = line.shift(); for (const id of state.here) if (id !== from) pages[id]?.take(from, d); } };
  return { pages, state, said, started, run, line, add(id) { pages[id] = page(id); state.here = [...state.here, id]; }, go(s) { for (let t = 0; t < s; t += 0.5) { for (const id of state.here) pages[id].tick(0.5); run(); } } };
}
test('the host greets, breaks the ice when it is quiet, offers a game, and gives up when nobody answers', () => {
  const g = group(['a', 'b']); g.go(5); assert.equal(g.said.length, 1); assert.ok(HELLOS.includes(g.said[0].text)); assert.deepEqual(g.pages.b.shown.text, g.said[0].text);
  g.go(QUIET - 5); assert.equal(g.said.length, 1); g.go(6); assert.equal(g.said.length, 2); assert.ok(ICE.includes(g.said[1].text)); g.go(QUIET + 1); assert.equal(g.said[2].game, 'quiz'); assert.ok(g.pages.b.left > 0);
  g.go(600); assert.equal(g.said.length, 1 + TIRED, 'nobody answers: it is left alone'); for (const p of Object.values(g.pages)) p.heard(); g.go(QUIET + 1); assert.equal(g.said.length, 2 + TIRED);
});
test('as long as someone talks the host says nothing, and alone neither', () => {
  const g = group(['a', 'b']); g.go(5); for (let i = 0; i < 20; i++) { g.pages.a.heard(); g.go(20); } assert.equal(g.said.length, 1); const h = group(['a']); h.go(300); assert.equal(h.said.length, 0);
});
test('one yes starts the game on the page of whoever runs the hangout; after it comes the next one', () => {
  const g = group(['a', 'b', 'c']); g.go(5); g.go(2 * QUIET + 3); assert.equal(g.pages.c.shown.game, 'quiz'); g.pages.b.hide(); assert.equal(g.pages.b.shown, null); g.pages.c.yes(); g.pages.b.yes(); g.run(); assert.deepEqual(g.started, [['a', 'quiz']]); assert.equal(g.pages.c.shown, null);
  const n = g.said.length; g.go(300); assert.equal(g.said.length, n, 'quiet during a game'); g.state.playing = false; g.go(16); const s = g.said.at(-1); assert.equal(g.said.length, n + 1); assert.ok(s.game && s.game !== 'quiz'); assert.ok(AFTER.some((a) => s.text.startsWith(a.trim())));
  g.go(OFFER + 1); assert.equal(g.pages.c.shown, null); g.pages.c.yes(); g.run(); assert.equal(g.started.length, 1, 'too late');
});
test('whoever comes later is greeted by name, once, also when someone else runs it then', () => {
  const g = group(['a', 'b']); g.go(6); g.go(10); g.add('c'); g.go(5); assert.match(g.said.at(-1).text, /\bC\b/); const n = g.said.length; g.pages.a.heard(); g.state.boss = 'b'; g.state.here = ['b', 'c']; g.pages.b.heard(); g.go(20); assert.equal(g.said.length, n); g.go(QUIET); assert.equal(g.said.length, n + 1, 'the host goes on');
});
test('off is off for everyone and for those who come later; only whoever runs it can', () => {
  const g = group(['a', 'b']); g.pages.b.set(false); g.run(); assert.equal(g.pages.b.on, true); g.pages.a.set(false); g.run(); assert.equal(g.pages.b.on, false); g.go(200); assert.equal(g.said.length, 0); g.add('c'); g.go(2); assert.equal(g.pages.c.on, false); g.pages.b.ask(); g.run(); assert.equal(g.said.length, 0);
  g.pages.a.set(true); g.run(); g.go(QUIET + 2); assert.ok(g.said.length > 0); assert.equal(g.pages.c.on, true);
});
test('anyone may ask for a question, not again and again, and not someone muted', () => {
  const g = group(['a', 'b', 'muted']); g.go(5); g.go(12); const n = g.said.length; g.pages.muted.ask(); g.run(); assert.equal(g.said.length, n); g.pages.b.ask(); g.pages.b.ask(); g.run(); assert.equal(g.said.length, n + 1);
});
test('what is not from whoever runs it, or is not a message, does nothing', () => {
  const g = group(['a', 'b']), b = g.pages.b; for (const m of [null, 1, [], { say: null }, { say: { n: 'x', text: 'hi' } }, { say: { n: 1, text: '' } }]) b.take('a', { host: m }); assert.equal(b.shown, null); b.take('c', { host: { say: { n: 1, text: 'Hello there' } } }); assert.equal(b.shown, null); b.take('c', { host: { on: false } }); assert.equal(b.on, true);
  b.take('a', { host: { say: { n: 1, text: 'x'.repeat(999), game: 'poker' } } }); assert.equal(b.shown.text.length, 180); assert.equal(b.shown.game, null);
});
test('the AI writes ahead, is used when it fits, and never hears who is there', async () => {
  const asked = [], g = group(['a', 'b'], { write: async (p) => { asked.push(p); return p.includes('Ask the whole') ? 'If soup could sing, which soup would win?' : 'Come on, everyone, it is time for quiz night!'; } });
  for (let i = 0; i < 4; i++) { g.go(4.5); await wait(); } g.go(2 * QUIET + 8); assert.ok(g.said.some((s) => s.text === 'If soup could sing, which soup would win?')); assert.ok(g.said.some((s) => s.game === 'quiz' && s.text === 'Come on, everyone, it is time for quiz night!')); assert.ok(asked.length < 6); assert.doesNotMatch(asked.join(), /\b[AB]\b/);
});
test('an AI that fails is asked three times, and the host goes on without it', async () => {
  let n = 0; const g = group(['a', 'b'], { write: async () => { n++; throw new Error('no'); } }); for (let i = 0; i < 20; i++) { g.go(5); await wait(); } assert.equal(n, 3); assert.ok(g.said.length >= 2);
});
test('what fits people who just met', () => {
  assert.equal(fits(' "Which dance move is yours?" '), 'Which dance move is yours?'); for (const t of ['', null, 'Short?', 'No question here at all.', 'One? And another one?', 'Who here is single and ready?', 'What is your phone number, friends?', 'Who would you like to kiss today?', 'As an AI, may I ask you something?', 'Are you all ready for the beach?', `${'long '.repeat(50)}?`]) assert.equal(fits(t), '', String(t));
  assert.equal(fits('Let us all play a game now!', 'quiz'), ''); assert.ok(fits('Let us all play Beach Ball now!', 'ball')); assert.match(promptFor({ kind: 'invite', game: 'draw', about: 'music', place: 'the beach' }), /draw and guess/);
  for (const t of ICE) assert.equal(fits(t), t, t); assert.deepEqual(Object.keys(INVITES), Object.keys(GAME_NAMES)); for (const list of [HELLOS, JOINS, ...Object.values(INVITES)]) for (const t of list) assert.ok(t.length < 120);
});
test('an AI that takes far too long is not asked again', async () => {
  let n = 0, done; const g = group(['a', 'b'], { write: () => { n++; return new Promise((r) => { done = r; }); } }); g.go(100); assert.equal(n, 1); done(''); await wait(); g.go(100); assert.equal(n, 1);
});
test('the host never makes anyone look bad', () => {
  for (const t of ["Who's the worst singer in our group?", 'Who here is the ugliest dancer?', 'What is the most stupid thing a friend did?', 'Who is bad at cooking here?', 'Who is the laziest of you all?', 'Which song do you hate the most?', 'Who is the least popular here?']) assert.equal(fits(t), '', t);
  for (const t of ['Which song always makes you dance?', 'Who is the best cook among your friends?', 'What is the last film that made you laugh?', 'Which father and son film do you like?', 'What flowers smell best to you?']) assert.equal(fits(t), t, t);
  for (const list of [HELLOS, JOINS, ...Object.values(INVITES)]) for (const t of list) assert.doesNotMatch(t, /worst|ugly|stupid|hate/i);
});
