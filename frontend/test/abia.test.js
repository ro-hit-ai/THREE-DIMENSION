// What ABIA learns and suggests, and what it must never keep (src/abia, docs/ABIA.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { ACTIVITIES, DIMENSIONS, EVENTS, PLACES, clean, isKey } from '../src/abia/events.js';
import { DAY, NEUTRAL, RATE, changes, confidence, evidence, fade, learn, step } from '../src/abia/learn.js';
import { CURIOUS, WEIGHTS, suggest } from '../src/abia/suggest.js';
import { KEEP_DAYS, MOST, createAbia } from '../src/abia/index.js';

const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`);
const T0 = 1.8e12;
function setup(mode = 'on', owner = 'me') {
  const kept = new Map(), clock = { t: T0 };
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const abia = createAbia({ storage, owner, now: () => clock.t }); if (mode) abia.setMode(mode);
  return { abia, kept, clock, storage, days: (n) => { clock.t += n * DAY; } };
}
const all = Object.keys(ACTIVITIES).map((id) => ({ id }));
const value = (abia, key) => abia.learned().find((l) => l.key === key);

test('only what is on the list is taken: one field too many, a wrong value or a missing one and the event is refused', () => {
  assert.deepEqual(clean({ name: 'game_completed', activity: 'quiz', people: 3 }), { name: 'game_completed', activity: 'quiz', people: 3 });
  const bad = [null, [], 'game_completed', {}, { name: 'message_sent' }, { name: '__proto__' }, { name: 'constructor' }, { name: 'game_completed' }, { name: 'game_completed', activity: 'hangout' },
    { name: 'game_completed', activity: 'toString' }, { name: 'game_completed', activity: 'quiz', people: 2.5 }, { name: 'place_visited', place: 'rohan' }, { name: 'feedback_given', activity: 'quiz', liked: 0.7 }];
  for (const e of bad) assert.equal(clean(e), null, JSON.stringify(e));
  for (const field of ['text', 'message', 'audio', 'photo', 'face', 'mood', 'hair', 'skin', 'body', 'look', 'settings', 'with', 'partner', 'peer', 'userId', 'nickname', 'minutes', 'constructor']) {
    for (const name of Object.keys(EVENTS)) assert.equal(clean({ name, activity: 'quiz', place: 'beach', people: 2, liked: 1, [field]: 'x' }), null, `${name}.${field}`);
    assert.equal(clean({ name: 'avatar_customised', [field]: 'x' }), null);
  }
});

test('the list itself: places are those of the app, and events speak only of things that can be learned', () => {
  const src = fs.readFileSync(new URL('../src/places/index.js', import.meta.url), 'utf8');
  for (const id of Object.keys(ACTIVITIES)) { assert.ok(!Object.hasOwn(DIMENSIONS, id), id); assert.ok(ACTIVITIES[id].learns.every((d) => Object.hasOwn(DIMENSIONS, d)), id); }
  for (const p of PLACES) assert.match(src, new RegExp(`\\b${p}\\b`));
  for (const [name, d] of Object.entries(EVENTS)) for (const [k, v, q] of d.says({ name, activity: 'draw', place: 'beach', people: 3, liked: 1, started: true }, { fresh: true })) assert.ok(isKey(k) && v >= 0 && v <= 1 && q > 0 && q <= 1, `${name} ${k}`);
});

test('nothing in it can send anything, or reach the camera or the AI; only the panel has to do with the page', () => {
  const dir = new URL('../src/abia/', import.meta.url);
  for (const f of fs.readdirSync(dir)) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    if (f.endsWith('.css')) { assert.doesNotMatch(src, /url\(|@import/, f); continue; }
    assert.doesNotMatch(f === 'panel.js' ? src.replace('doc = document', '') : src, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|EventSource|document|window|globalThis|navigator|indexedDB)\b|import\(|https?:|\/api/, f);
    assert.doesNotMatch(src, /innerHTML|insertAdjacent|outerHTML/, f);
    for (const [, from] of src.matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\/\w+\.js$/, f);
  }
});

test('the sums: a clear choice moves an estimate by 0.15 of the way, half is forgotten in 30 days, ten observations make half sure', () => {
  near(step(0.5, 1, 1), 0.575); near(step(0.5, 0, 1), 0.425); near(step(0.5, 1, 0.5), 0.5 + 0.5 * RATE / 2); near(step(0.5, 1, 0), 0.5);
  near(fade(30), 0.5); near(fade(0), 1); near(fade(-3), 1); near(confidence(10), 0.5); near(confidence(0), 0);
  const one = [{ key: 'quiz', value: 1, quality: 1, at: T0, session: 1 }];
  const fresh = learn(one, T0).quiz, old = learn(one, T0 + 30 * DAY).quiz;
  near(fresh.estimate, 0.575); near(fresh.confidence, 1 / 11); near(old.estimate, 0.5375); near(old.confidence, 0.5 / 10.5);
});

test('what was never seen stays unknown, and a choice for one size is no verdict on the other', () => {
  const { abia } = setup(); abia.record({ name: 'game_completed', activity: 'quiz' });
  assert.equal(value(abia, 'ball').value, null); assert.equal(value(abia, 'ball').confidence, 0); assert.ok(value(abia, 'quiz').value > 0.5);
  for (let i = 0; i < 20; i++) { abia.record({ name: 'hangout_joined', people: 4 }); abia.record({ name: 'walk_completed' }); }
  assert.ok(value(abia, 'group').value > 0.6); assert.ok(value(abia, 'pair').value > 0.6);
});

test('being taken along counts less than choosing', () => {
  const by = (chosen) => learn(evidence([{ name: 'walk_completed', chosen, at: T0, session: 1 }]), T0).walk.estimate;
  assert.ok(by(true) > by(false) && by(false) > NEUTRAL);
});

test('off at first: nothing is kept; paused: nothing more is learned', () => {
  const { abia, kept } = setup(null);
  assert.equal(abia.mode, 'off'); assert.equal(abia.record({ name: 'walk_completed' }), false); assert.equal(abia.correct('quiz', 1), false); assert.equal(kept.size, 0);
  assert.equal(abia.suggestions(all, { people: 2 }).length, 3);
  abia.setMode('on'); assert.equal(abia.record({ name: 'walk_completed' }), true);
  abia.setMode('paused'); assert.equal(abia.record({ name: 'walk_completed' }), false); assert.equal(abia.history().length, 1); assert.equal(abia.setMode('spy'), false);
});

test('avatars and pets count once in a visit, a place once for each place', () => {
  const { abia, clock } = setup(), av = { name: 'avatar_customised' };
  assert.equal(abia.record(av), true); assert.equal(abia.record(av), false);
  assert.equal(abia.record({ name: 'place_visited', place: 'beach' }), true); assert.equal(abia.record({ name: 'place_visited', place: 'beach' }), false); assert.equal(abia.record({ name: 'place_visited', place: 'disco' }), true);
  clock.t += 31 * 60e3; assert.equal(abia.record(av), true);
});

test('someone who finishes quizzes is offered the quiz first, and told why', () => {
  const { abia, days } = setup();
  for (let i = 0; i < 12; i++) { abia.record({ name: 'game_completed', activity: 'quiz', people: 3 }); abia.record({ name: 'game_abandoned', activity: 'ball' }); days(1); }
  days(20);
  const s = abia.suggestions([{ id: 'ball' }, { id: 'quiz' }], { people: 3 });
  assert.deepEqual(s.map((x) => x.id), ['quiz', 'ball']); assert.equal(s[0].why, 'You often choose this');
});

test('the score is the plain weighted sum; the weights make one', () => {
  near(Object.values(WEIGHTS).reduce((a, b) => a + b), 1);
  const [s] = suggest([{ id: 'quiz', context: 1, friends: 1 }], { people: 2, now: T0 }); near(s.score, 0.4 * 0.5 + 0.2 + 0.15 + 0.15 + 0.1 * 0.5 + CURIOUS);
  const [odd] = suggest([{ id: 'quiz', context: NaN, friends: 99 }], { people: 2, now: T0 }); assert.ok(Number.isFinite(odd.score));
});

test('only what can be done with those who are here, each once, and never something unknown', () => {
  const ids = (people) => suggest([...all, ...all, { id: 'constructor' }, { id: 'casino' }], { people, now: T0, most: 99 }).map((s) => s.id).sort();
  assert.deepEqual(ids(1), ['dressup', 'newplace', 'pet']); assert.ok(!ids(4).includes('tictactoe') && ids(4).includes('quiz')); assert.equal(new Set(ids(2)).size, ids(2).length);
});

test('dismissed: away for a week, then two; doing it again brings it back, being taken along does not', () => {
  const { abia, days } = setup(), there = () => abia.suggestions([{ id: 'quiz' }], { people: 3 }).length === 1, no = { name: 'suggestion_dismissed', activity: 'quiz' };
  abia.record(no); assert.equal(there(), false); days(6.9); assert.equal(there(), false); days(0.2); assert.equal(there(), true);
  abia.record(no); days(8); assert.equal(there(), false);
  abia.record({ name: 'game_completed', activity: 'quiz', chosen: false }); assert.equal(there(), false);
  abia.record({ name: 'game_completed', activity: 'quiz' }); assert.equal(there(), true);
});

test('what they say themselves stands above what was seen; "never" is never offered; null learns again', () => {
  const { abia } = setup(); for (let i = 0; i < 10; i++) abia.record({ name: 'game_completed', activity: 'quiz' });
  assert.equal(abia.correct('quiz', 0), true); assert.equal(value(abia, 'quiz').value, 0); assert.equal(value(abia, 'quiz').said, true); assert.equal(abia.suggestions([{ id: 'quiz' }], { people: 2 }).length, 0);
  abia.correct('quiz', null); assert.ok(value(abia, 'quiz').value > 0.6); for (const v of [2, -1, NaN, '1']) assert.equal(abia.correct('quiz', v), false); assert.equal(abia.correct('income', 1), false);
  abia.record({ name: 'feedback_given', activity: 'quiz', liked: 0 }); assert.equal(abia.suggestions([{ id: 'quiz' }], { people: 2 }).length, 1);
});

/** A month of group games, then a week without finishing any. */
function changed() {
  const s = setup();
  for (let i = 0; i < 8; i++) { s.abia.record({ name: 'game_completed', activity: 'quiz' }); s.days(3); }
  s.days(5); for (let i = 0; i < 6; i++) { s.abia.record({ name: 'game_abandoned', activity: 'quiz' }); s.days(1); }
  return s;
}
test('a change is asked about when there is enough to see it, and only then', () => {
  const { abia } = changed(), c = abia.changes(); assert.deepEqual(c.map((x) => x.key).sort(), ['game', 'quiz']); near(c[0].before, 1); near(c[0].recent, 0);
  const few = setup(); few.abia.record({ name: 'game_completed', activity: 'quiz' }); few.days(10); few.abia.record({ name: 'game_abandoned', activity: 'quiz' }); assert.deepEqual(few.abia.changes(), []);
  const at = (days, session, v) => ({ key: 'quiz', value: v, quality: 1, at: T0 - days * DAY, session });
  const oneVisit = [...Array(6)].flatMap(() => [at(10, 1, 1), at(1, 2, 0)]); assert.deepEqual(changes(oneVisit, T0), []);
  assert.deepEqual(changes([0, 1, 2, 3, 4, 5].flatMap((i) => [{ ...at(10 + i, i, 1), key: 'creative' }, { ...at(i, 10 + i, 0), key: 'creative' }]), T0), []);
});

test('the answer to a change: no leaves everything and does not ask again; yes lets go of what was before', () => {
  const a = changed(), was = value(a.abia, 'quiz').value; a.abia.answerChange('quiz', false); assert.deepEqual(a.abia.changes().map((c) => c.key), ['game']); near(value(a.abia, 'quiz').value, was);
  const b = changed(); b.abia.answerChange('quiz', true); assert.ok(value(b.abia, 'quiz').value < was); assert.deepEqual(b.abia.changes().map((c) => c.key), ['game']); assert.equal(b.abia.answerChange('quiz', 'maybe'), false);
});

test('reset of one thing, of all, and delete', () => {
  const { abia, kept, clock } = setup(); abia.record({ name: 'game_completed', activity: 'quiz' }); abia.record({ name: 'walk_completed' }); abia.correct('quiz', 1);
  abia.reset('quiz'); assert.equal(value(abia, 'quiz').value, null); assert.ok(value(abia, 'walk').value > 0.5);
  clock.t += 5; abia.record({ name: 'game_completed', activity: 'quiz' }); near(value(abia, 'quiz').value, 0.575);
  abia.reset(); assert.equal(abia.mode, 'on'); assert.deepEqual(abia.history(), []); assert.ok(abia.learned().every((l) => l.value === null));
  abia.record({ name: 'walk_completed' }); abia.forget(); assert.equal(kept.size, 0); assert.equal(abia.mode, 'off');
});

test('events go after 90 days, and there are never more than fit', () => {
  const { abia, kept, days } = setup(); abia.record({ name: 'walk_completed' }); days(KEEP_DAYS + 1); assert.deepEqual(abia.history(), []); assert.ok(abia.learned().every((l) => l.value === null));
  for (let i = 0; i < MOST + 30; i++) abia.record({ name: 'walk_completed' }); assert.equal(abia.history().length, MOST); assert.ok([...kept.values()][0].length < 100e3);
});

test('two people at one computer do not learn from each other; two tabs of one person do', () => {
  const { abia, storage, clock } = setup(), now = () => clock.t, other = createAbia({ storage, owner: 'you', now }), tab = createAbia({ storage, owner: 'me', now });
  abia.record({ name: 'walk_completed' }); tab.record({ name: 'ride_completed' }); assert.equal(abia.history().length, 2); assert.equal(other.mode, 'off'); assert.deepEqual(other.history(), []);
});

test('a broken, foreign or refused storage never breaks the page', () => {
  const event = { name: 'walk_completed' };
  for (const text of ['{', 'null', '[]', '7', '{"v":9}', '{"v":1,"mode":"on","events":7,"said":3}', '{"v":1,"mode":"on","events":[null,3,{"name":"walk_completed","text":"hello","at":1,"session":1}],"said":{"quiz":7,"x":1}}']) {
    const { abia, kept } = setup(null); kept.set('abia:me', text); assert.deepEqual(abia.history(), []); assert.equal(abia.learned().every((l) => l.value === null), true); abia.setMode('on'); assert.equal(abia.record(event), true); assert.ok(!kept.get('abia:me').includes('hello'));
  }
  const no = () => { throw new Error('blocked'); }, abia = createAbia({ storage: { getItem: no, setItem: no, removeItem: no } });
  assert.equal(abia.setMode('on'), false); assert.equal(abia.record(event), false); assert.equal(abia.forget(), false); assert.equal(abia.suggestions(all, { people: 2 }).length, 3); assert.deepEqual(abia.suggestions(null), []);
  const none = createAbia({}); assert.equal(none.record(event), false); assert.equal(none.mode, 'off');
});
