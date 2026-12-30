// The story mode (docs/STORY.md): the rules, the first story from end to end, and flying.
import assert from 'node:assert/strict';
import test from 'node:test';
import { AGAIN, LONE, PAUSE, SLOW, TALK, createTale, needs, those, waysThrough } from '../src/story/tale.js';
import { LAST_CIRCUS } from '../src/story/lastCircus.js';
import { GAP, HIGH, LEAN, SPEED, WIDE, createFlight, sparkAt } from '../src/story/flight.js';

const PLACES = ['terrace', 'skyroad', 'circus', 'oldcity'];
/** Reads all, does all, and wants what `want` says. */
function play(t, want) { for (let i = 0; i < 9 && t.now.step === 'read'; i++) t.next(); const n = t.now; if (n.step === 'do') { for (const id of LAST_CIRCUS.scenes[t.scene].task.ids) t.find(id); } if (t.now.step === 'choose') t.vote(want[LAST_CIRCUS.scenes[t.scene].choice.id]); }

test('every way through the first story comes to an end, and every end can be reached', () => {
  const ways = waysThrough(LAST_CIRCUS); assert.equal(ways.length, 12);
  assert.deepEqual([...new Set(ways.map((w) => w.end))].sort(), Object.keys(LAST_CIRCUS.ends).sort());
  assert.deepEqual([...new Set(ways.flatMap((w) => w.path))].sort(), Object.keys(LAST_CIRCUS.scenes).sort());
  for (const w of ways) { // each really played, alone
    const t = createTale({ story: LAST_CIRCUS }), path = [t.scene];
    for (let i = 0; i < 40 && !t.end; i++) { play(t, w.picks); const was = t.scene; t.tick(PAUSE); if (t.scene !== was) path.push(t.scene); }
    assert.deepEqual([path, t.end, t.picks], [w.path, w.end, w.picks]);
  }
});

test('its words are short enough for a phone, and every scene has a place and something to read', () => {
  for (const [name, s] of Object.entries(LAST_CIRCUS.scenes)) {
    assert.ok(PLACES.includes(s.place), name); const h = s.heard, said = h ? [h.shy, ...h.here, h.still, h.short, h.blow, h.noears, ...Object.values(h.lost), h.seen] : s.says; assert.ok(said.length >= 2, name);
    for (const l of said) assert.ok((l.text ?? l).length <= 130, `${name}: ${l.text ?? l}`);
    for (const o of s.choice?.options ?? []) assert.ok(o.words.length <= 34, o.words);
    if (s.found) assert.deepEqual(Object.keys(s.found), s.task.ids);
    for (const w of waysThrough(LAST_CIRCUS)) assert.ok(needs(s.task, w.picks) <= (s.task?.ids.length ?? 0));
  }
  assert.equal(those(LAST_CIRCUS.scenes.noor.choice.options, { take: 'lamp' }).length, 3);
});

/** Two pages; lose: how many of the messages get lost. */
function pair(lose = 0) {
  const lines = [[], []]; let n = 0; const said = [];
  const make = (i) => createTale({ story: LAST_CIRCUS, two: true, leader: i === 0, random: () => 0.9, send: (d) => { if (n++ % 10 >= lose) lines[1 - i].push(JSON.parse(JSON.stringify(d))); }, onPick: (c, o, how) => said.push([i, c, o, how]) });
  const two = [make(0), make(1)];
  return { two, said, run(s) { for (let t = 0; t < s; t += 0.5) { for (const p of two) p.tick(0.5); for (const i of [0, 1]) for (const d of lines[i].splice(0)) two[i].take(d); } } };
}

test('two go through it together, even when half of the messages get lost', () => {
  const { two, run } = pair(5);
  for (let i = 0; i < 60 && !(two[0].end && two[1].end); i++) { for (const t of two) play(t, { take: 'whistle', way: 'storm', fate: 'call' }); run(4); }
  assert.deepEqual(two.map((t) => t.end), ['answer', 'answer']); assert.deepEqual(two[0].picks, two[1].picks);
});

test('when they want different things they have time to talk, then a coin decides', () => {
  const { two: [a, b], run, said } = pair();
  for (const t of [a, b]) while (t.now.step === 'read') t.next();
  a.vote('lamp'); run(1); assert.equal(b.now.them, 'lamp'); b.vote('whistle'); run(1);
  assert.equal(a.now.split, true); assert.equal(b.now.split, true); assert.ok(b.now.left <= TALK && b.now.left > TALK - 5);
  run(TALK - 10); assert.equal(a.now.step, 'choose'); run(12); assert.deepEqual([a.picks.take, b.picks.take, said[0][3]], ['whistle', 'whistle', 'coin']);
  assert.equal(a.scene, 'crossing');
});

test('a changed mind counts, one voice is enough after a while, and one can go on alone', () => {
  const { two: [a, b], run } = pair(); for (const t of [a, b]) while (t.now.step === 'read') t.next();
  a.vote('lamp'); b.vote('whistle'); run(2); b.vote('lamp'); run(PAUSE + AGAIN + 1); assert.equal(b.scene, 'crossing');
  while (b.now.step === 'read') b.next(); while (a.now.step === 'read') a.next(); b.vote('storm'); run(LONE - 5); assert.equal(a.scene, 'crossing'); run(10); assert.deepEqual([a.scene, b.scene], ['flight', 'flight']);
  b.left(); play(b, {}); b.tick(PAUSE); assert.equal(b.scene, 'ring');
});

test('what the other page sends is checked', () => {
  const t = createTale({ story: LAST_CIRCUS, two: true, leader: false });
  for (const tale of [null, 5, { n: 1.5, found: [] }, { n: 1, name: 'constructor', found: [], picks: {} }, { n: 0, name: 'call', found: ['x'], picks: { take: '<b>', __proto__: 1 }, vote: 'bomb' }]) t.take({ tale });
  assert.deepEqual([t.scene, t.picks, t.votes.them], ['call', {}, null]);
});

test('every spark can be reached in time, and all are caught, calm or in a storm', () => {
  for (let k = 0; k < 200; k++) { const p = sparkAt(k), q = sparkAt(k + 1); assert.ok(Math.abs(p.x) < WIDE && Math.abs(p.y) < HIGH); assert.ok(Math.abs(q.x - p.x) < (GAP / SPEED) * LEAN * 0.6, `${k}`); }
  for (const rough of [false, true]) {
    const ids = LAST_CIRCUS.scenes.flight.task.ids, found = [], f = createFlight({ ids, found: () => found, onCatch: (id) => found.push(id), rough }); let t = 0;
    for (; t < 120 && found.length < ids.length; t += 1 / 30) { const p = f.ahead[0]; f.lean((p.x - f.at.x) * 1.2, (p.y - f.at.y) * 1.2); f.tick(1 / 30); }
    assert.ok(t < 40, `${rough}: ${t} s`); assert.deepEqual(f.ahead, []);
  }
});

test('two lean together, and both see the car at the same place', () => {
  const found = [], q = [[], []], make = (i) => createFlight({ ids: ['a'], found: () => found, onCatch() {}, leader: !i, two: true, send: (d) => q[1 - i].push(d) }), [a, b] = [make(0), make(1)];
  a.lean(0.5, 0); b.lean(0.5, 0); for (let i = 0; i < 90; i++) for (const [n, f] of [a, b].entries()) { f.tick(1 / 30); for (const d of q[n].splice(0)) f.take(d); }
  assert.equal(a.at.x, WIDE); assert.ok(Math.abs(a.at.x - b.at.x) < 0.3 && Math.abs(a.at.s - b.at.s) < 2.5);
  b.take({ flight: [NaN, 1, 2, 3] }); b.take({ flight: 'x' }); assert.ok(Number.isFinite(b.at.s));
});

test('the invitation to a story carries its code, and only that sentence does', async () => {
  const { homeInvitation, invitedHome, invitedTo, invitedToStory, storyInvitation } = await import('../src/dating/talk.js');
  const t = storyInvitation('k7p 2qx', LAST_CIRCUS.title); assert.equal(invitedToStory(t), 'K7P2QX'); assert.equal(invitedTo(t), null); assert.equal(invitedHome(t), null);
  assert.equal(invitedToStory(homeInvitation('K7P2QX')), null); assert.equal(invitedToStory('play a story with me, <b>? The code is K7P 2QX.'), null);
});

test('Noor walks up to his spot and no further, faces where he runs, and the phone follows who speaks', async () => {
  const { pathOf, phoneFor, stepTo } = await import('../src/story/cast.js');
  let p = [0.9, -12], n = 0, s; do { s = stepTo(p, [0.4, -2.7], 0.02); p = s.at; } while (!s.there && ++n < 2000); assert.deepEqual(p, [0.4, -2.7]); assert.ok(n > 400 && n < 520);
const run = pathOf([[0, 0, -2], [0, 1, -8], [4, 3, -16], [-3, 9, -40]]), a = run.at(0), z = run.at(run.long + 5); assert.ok(run.long > 38 && run.long < 60); assert.deepEqual(a.at, [0, 0, -2]); assert.ok(Math.abs(z.at[2] + 40) < 1e-6, 'it ends at the last point'); assert.ok(Math.cos(a.yaw) < -0.9, 'away from us'); assert.ok(run.at(20).pitch < 0, 'upwards');
  assert.equal(phoneFor({ step: 'read', by: 'Zoya' }, false), 'open'); assert.equal(phoneFor({ step: 'read', by: 'Zoya' }, true), 'close'); assert.equal(phoneFor({ step: 'read', cue: 'ring' }, false), 'ring'); assert.equal(phoneFor({ step: 'choose' }, false), 'close');
});
test('every cue of the story is waited for by somebody', async () => {
  const { readFile } = await import('node:fs/promises'), code = await readFile(new URL('../src/story/cast.js', import.meta.url), 'utf8');
  for (const s of Object.values(LAST_CIRCUS.scenes)) for (const l of s.says) if (l.cue) assert.ok(code.includes(`'${l.cue}'`), l.cue);
});

test('every scene has music, of sounds that are known, never too many at once, and the same for both', async () => {
  const { BEATS, musicFor, notesOf } = await import('../src/story/sound.js'), { KINDS } = await import('../src/world/tones.js');
  for (const s of Object.keys(LAST_CIRCUS.scenes)) assert.ok(BEATS[musicFor(s, { way: 'storm' })], s);
  for (const name of Object.keys(BEATS)) { let some = 0; for (let b = 0; b < 96; b++) { const n = notesOf(name, b); some += n.length; assert.deepEqual(n, notesOf(name, b)); assert.ok(n.length <= 5, name); for (const x of n) { assert.ok(KINDS[x.kind], x.kind); assert.ok(x.long > 0); for (const k of x.notes ?? []) assert.ok(k >= 28 && k <= 96, `${name} ${k}`); } } assert.ok(some > 20, name); }
});

test('the next scene waits for a slow reader, whoever leads, and says so; nobody waits for ever', () => {
  const story = { id: 'x', first: 'a', scenes: { a: { place: 'p', says: ['1', '2', '3'], next: 'b' }, b: { place: 'p', says: ['4'], next: 'c' }, c: { place: 'p', says: ['5'], end: 'z' } }, ends: { z: {} } };
  const make = () => { const lines = [[], []], two = [0, 1].map((i) => createTale({ story, two: true, leader: i === 0, send: (d) => lines[1 - i].push(JSON.parse(JSON.stringify(d))) })); return { two, run(s, still = [false, false]) { for (let t = 0; t < s; t += 0.5) { two.forEach((p, i) => p.tick(0.5, { still: still[i] })); for (const i of [0, 1]) for (const d of lines[i].splice(0)) two[i].take(d); } } }; };
  for (const fast of [0, 1]) {
    const { two, run } = make(), slow = two[1 - fast]; for (let i = 0; i < 3; i++) two[fast].next(); slow.next(); slow.next(); run(20);
    assert.deepEqual([two[0].scene, two[1].scene, slow.now.text], ['a', 'a', '3'], 'the last line is still there'); if (!fast) assert.equal(two[0].now.slow, true);
    slow.next(); run(4); assert.deepEqual([two[0].scene, two[1].scene], ['b', 'b']);
  }
  const shown = make(); for (const p of shown.two) for (let i = 0; i < 3; i++) p.next(); shown.run(20, [false, true]); assert.equal(shown.two[0].scene, 'a', 'what was found is still being read'); shown.run(4); assert.equal(shown.two[1].scene, 'b');
  const away = make(); for (let i = 0; i < 3; i++) away.two[0].next(); away.run(SLOW - 5); assert.equal(away.two[0].scene, 'a'); away.run(10); assert.equal(away.two[1].scene, 'b', 'then it goes on');
  const old = createTale({ story, two: true }); for (let i = 0; i < 3; i++) old.next(); old.take({ tale: { n: 0, found: [], vote: null } }); old.tick(PAUSE); assert.equal(old.scene, 'b', 'a page from before does not say how far it is');
  const gone = createTale({ story, two: true }); for (let i = 0; i < 3; i++) gone.next(); gone.tick(PAUSE); assert.equal(gone.scene, 'a'); gone.left(); gone.tick(0.1); assert.equal(gone.scene, 'b', 'whoever is alone waits for nobody');
});
