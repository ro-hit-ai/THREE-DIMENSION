// "My preferences" (src/abia/panel.js, docs/ABIA.md), on stand-ins for the page.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIVITIES, DIMENSIONS, EVENTS, PLACES } from '../src/abia/events.js';
import { createAbia } from '../src/abia/index.js';
import { createPreferences, didWhat, howOften } from '../src/abia/panel.js';

const doc = { active: null, createElement: (tag) => new Stand(tag) };
class Stand {
  constructor(tag) { this.tag = tag; this.kids = []; this.on = {}; this.attrs = {}; this.classList = { add: (c) => { this.className = c; } }; }
  append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; }
  setAttribute(k, v) { this.attrs[k] = v; } addEventListener(n, fn) { this.on[n] = fn; } focus() { doc.active = this; }
  get all() { return [this, ...this.kids.flatMap((k) => k.all)]; } get text() { return this.all.map((e) => e.textContent ?? '').join(' | '); }
}
function setup(blocked = false) {
  const kept = new Map(), clock = { t: 1.8e12 }, no = () => { throw new Error('blocked'); };
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: blocked ? no : (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const abia = createAbia({ storage, owner: 'me', now: () => clock.t }), root = new Stand('div'), panel = createPreferences({ root, abia, doc });
  const button = (t) => root.all.find((e) => e.tag === 'button' && (e.textContent === t || e.attrs['aria-label'] === t));
  const press = (t) => { assert.ok(button(t), `no button ${t}`); button(t).on.click(); };
  const pick = (key, v) => { const s = root.all.find((e) => e.id === `abia-${key}`); s.value = v; s.on.change(); };
  return { abia, kept, clock, root, panel, button, press, pick, row: (key) => root.all.find((e) => e.tag === 'li' && e.all.some((k) => k.id === `abia-${key}`)) };
}

test('it is off at first and says what it does, where that stays and what it never keeps, before anyone turns it on', () => {
  const s = setup(); assert.equal(s.abia.mode, 'off'); assert.equal(s.kept.size, 0);
  assert.match(s.root.text, /stays in this browser.*not sent to anyone.*Anyone who uses this browser could read it/); assert.match(s.root.text, /never keeps what you write or say, your camera, your photos/);
  assert.equal(s.button('Delete everything and turn it off'), undefined);
  s.press('Turn it on'); assert.equal(s.abia.mode, 'on'); assert.equal(doc.active.textContent, 'On'); assert.equal(doc.active.attrs['aria-pressed'], 'true');
});

test('on, paused and off; what was learned stays and says so', () => {
  const s = setup(); s.press('Turn it on'); s.abia.record({ name: 'walk_completed' });
  s.press('Paused'); assert.equal(s.abia.mode, 'paused'); s.press('Off'); assert.equal(s.abia.mode, 'off'); assert.match(s.root.text, /still here/); assert.match(s.root.text, /Went for a walk/); assert.ok(s.button('Delete everything and turn it off'));
});

test('everything that can be learned is there with a name, and can be set and given back', () => {
  const s = setup(); s.press('Turn it on');
  for (const key of [...Object.keys(DIMENSIONS), ...Object.keys(ACTIVITIES)]) assert.match(s.row(key).text, /Nothing learned yet/);
  s.pick('quiz', '0'); assert.equal(s.abia.learned().find((l) => l.key === 'quiz').value, 0); assert.match(s.row('quiz').text, /You set this yourself/); assert.equal(doc.active.id, 'abia-quiz'); assert.equal(doc.active.value, '0');
  s.pick('quiz', ''); assert.equal(s.abia.learned().find((l) => l.key === 'quiz').said, false);
});

test('what is unfolded stays unfolded when something changes', () => {
  const s = setup(); s.press('Turn it on'); const fold = () => s.root.all.find((e) => e.tag === 'details' && e.text.includes('Beach ball')); assert.equal(fold().open, false);
  fold().open = true; s.pick('ball', '1'); assert.equal(fold().open, true);
});

test('forget one thing', () => {
  const s = setup(); s.press('Turn it on'); s.abia.record({ name: 'game_completed', activity: 'quiz' }); s.panel.refresh();
  assert.match(s.row('quiz').text, /Still learning/); s.press('Forget what was learned about: Quiz night'); assert.match(s.row('quiz').text, /Nothing learned yet/); assert.match(s.row('game').text, /Still learning/);
});

test('deleting asks once more, and the safe answer has the keyboard', () => {
  const s = setup(); s.press('Turn it on'); s.abia.record({ name: 'walk_completed' }); s.panel.refresh();
  s.press('Delete everything and turn it off'); assert.equal(s.abia.history().length, 1); assert.equal(doc.active.textContent, 'Keep it'); s.press('Keep it'); assert.equal(s.abia.history().length, 1);
  s.press('Start learning from zero'); s.press('Start from zero'); assert.equal(s.abia.history().length, 0); assert.equal(s.abia.mode, 'on');
  s.press('Delete everything and turn it off'); s.press('Delete everything'); assert.equal(s.kept.size, 0); assert.match(s.root.text, /Everything is deleted, and it is off/);
  const again = setup(); again.press('Turn it on'); again.press('Delete everything and turn it off'); again.panel.refresh(); assert.equal(again.button('Delete everything'), undefined);
});

test('a change is a question with two answers', () => {
  const s = setup(); s.press('Turn it on');
  for (let i = 0; i < 8; i++) { s.abia.record({ name: 'game_completed', activity: 'quiz' }); s.clock.t += 3 * 864e5; } s.clock.t += 5 * 864e5; for (let i = 0; i < 6; i++) { s.abia.record({ name: 'game_abandoned', activity: 'quiz' }); s.clock.t += 864e5; }
  s.panel.refresh(); assert.match(s.root.text, /Lately you choose this less than before: Quiz night/); const n = s.abia.changes().length; s.press('No, keep it'); s.press('Yes, it changed'); assert.equal(s.abia.changes().length, n - 2);
});

test('the list of what it noted is complete and in words', () => {
  const s = setup(); s.press('Turn it on'); for (let i = 0; i < 12; i++) s.abia.record({ name: 'walk_completed' }); s.panel.refresh();
  const lines = () => s.root.all.filter((e) => e.textContent === 'Went for a walk').length; assert.equal(lines(), 10); s.press('Show all 12'); assert.equal(lines(), 12); assert.match(doc.active.textContent, /What it noted/);
  for (const name of Object.keys(EVENTS)) for (const place of PLACES) for (const liked of [0, 0.5, 1]) assert.doesNotMatch(didWhat({ name, place, activity: 'quiz', people: 3, liked, chosen: false }), /undefined|null/);
  assert.equal(howOften({ sure: true, value: 0.8, seen: 9 }), 'You often choose this'); assert.equal(howOften({ sure: true, value: 0.2, seen: 9 }), 'You seldom choose this'); assert.equal(howOften({ sure: false, value: 0.9, seen: 1 }), 'Still learning');
});

test('when the browser saves nothing it says so and does not pretend to be on', () => {
  const s = setup(true); s.press('Turn it on'); assert.match(s.root.text, /did not let the page save/); assert.ok(s.button('Turn it on'));
});
