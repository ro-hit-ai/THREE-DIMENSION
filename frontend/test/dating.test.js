// Dating profiles (src/dating/profile.js, docs/DATING_PROFILES.md): the draft, the checks the page makes before saving (the backend has the
// last word, backend/tests/test_dating.py), and the draft turned into what the API takes and back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ageOn, checkDraft, countAnswered, dropDraft, emptyDraft, forgetMe, fromProfile, keepDraft, keptDraft, loadMe, saveMe, setAnswer, toBody, toggle } from '../src/dating/profile.js';

const q = (id, ...answers) => ({ id, text: `${id}?`, answers: answers.map((a) => ({ id: a, label: a })) });
const QUESTIONS = Array.from({ length: 22 }, (_, i) => q(`q${i}`, 'a', 'b', 'c'));
const OPTIONS = {
  genders: [{ id: 'woman' }, { id: 'man' }, { id: 'nonbinary' }], intents: [{ id: 'serious' }, { id: 'casual' }, { id: 'friends_first' }],
  importance: ['not_at_all', 'a_little', 'somewhat', 'very', 'dealbreaker'].map((id) => ({ id, label: id })),
  questions: QUESTIONS, sensitive: [q('religion', 'x', 'y'), q('politics', 'l', 'r')],
  limits: { min_age: 18, max_age: 99, min_answers: 20, max_answers: 22, max_interests: 15, max_languages: 8, max_travel_km: 1000 },
};
const TODAY = new Date(2026, 11, 24);

function filled() {
  const d = emptyDraft();
  Object.assign(d, { display_name: ' Asha ', birth_date: '2000-05-01', gender: 'woman', city: 'Hyderabad', languages: ['en'], consent: true,
    wants_genders: ['man'], age_min: 22, age_max: 32, travel_km: 30, intent: 'serious' });
  for (const qq of QUESTIONS.slice(0, 20)) setAnswer(d.answers, qq, 'a');
  return d;
}
function memory() { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }

test('age in whole years, birthday or not', () => {
  assert.equal(ageOn('2008-12-24', TODAY), 18);
  assert.equal(ageOn('2008-12-25', TODAY), 17);
  assert.equal(ageOn('2000-01-01', TODAY), 26);
  assert.equal(ageOn('', TODAY), null);
  assert.equal(ageOn('24/12/2008', TODAY), null);
});

test('a filled draft passes; each missing part is named, under 18 is refused', () => {
  assert.deepEqual(checkDraft(filled(), OPTIONS, { today: TODAY }), {});
  const empty = checkDraft(emptyDraft(), OPTIONS, { today: TODAY });
  for (const f of ['display_name', 'birth_date', 'gender', 'city', 'languages', 'consent', 'wants_genders', 'answers']) assert.ok(empty[f], f);
  assert.match(checkDraft({ ...filled(), birth_date: '2008-12-25' }, OPTIONS, { today: TODAY }).birth_date, /18 or older/);
  assert.equal(checkDraft({ ...filled(), birth_date: '2008-12-24' }, OPTIONS, { today: TODAY }).birth_date, undefined);
  assert.ok(checkDraft({ ...filled(), age_min: 40, age_max: 30 }, OPTIONS, { today: TODAY }).age_range);
  assert.ok(checkDraft({ ...filled(), travel_km: 0 }, OPTIONS, { today: TODAY }).travel_km);
  assert.equal(checkDraft({ ...filled(), consent: false }, OPTIONS, { today: TODAY, signingUp: false }).consent, undefined, 'an existing profile was agreed to already');
});

test('20 answers are needed, and an answered question needs an accepted answer', () => {
  const d = filled();
  setAnswer(d.answers, QUESTIONS[0], '');
  assert.equal(countAnswered(d), 19);
  assert.match(checkDraft(d, OPTIONS, { today: TODAY }).answers, /19 so far/);
  setAnswer(d.answers, QUESTIONS[21], 'b');
  assert.equal(checkDraft(d, OPTIONS, { today: TODAY }).answers, undefined);
  d.answers.q21.accepted = [];
  assert.match(checkDraft(d, OPTIONS, { today: TODAY }).answers, /accept/);
});

test('a first answer accepts everything at "somewhat"; changing it keeps what the person chose', () => {
  const entries = {};
  const e = setAnswer(entries, QUESTIONS[0], 'b');
  assert.deepEqual(e, { accepted: ['a', 'b', 'c'], importance: 'somewhat', answer: 'b' });
  e.accepted = ['b']; e.importance = 'dealbreaker';
  setAnswer(entries, QUESTIONS[0], 'c');
  assert.deepEqual(entries.q0, { accepted: ['b'], importance: 'dealbreaker', answer: 'c' });
  assert.equal(setAnswer(entries, QUESTIONS[0], ''), null);
  assert.deepEqual(entries, {});
});

test('picking from a list stops at its limit', () => {
  const list = [];
  for (const id of ['a', 'b', 'c']) toggle(list, id, true, 2);
  assert.deepEqual(list, ['a', 'b']);
  assert.equal(toggle(list, 'a', false), false);
  assert.equal(toggle(list, 'c', true, 2), true);
  assert.deepEqual(list, ['b', 'c']);
});

test('the body has the answers in question order, private fields only when on, and the avatar only when linked', () => {
  const d = filled();
  d.answers.q3.accepted = ['c', 'a']; // order as clicked
  d.sensitive.religion = { on: true, answer: 'x', accepted: ['y', 'x'], importance: 'very' };
  d.sensitive.politics = { on: false, answer: 'l', accepted: ['l'], importance: 'very' };
  const b = toBody(d, OPTIONS, { currentAvatar: 'f'.repeat(32) });
  assert.equal(b.display_name, 'Asha');
  assert.deepEqual(b.answers.map((a) => a.question_id), QUESTIONS.slice(0, 20).map((x) => x.id));
  assert.deepEqual([b.answers[3].accepted, b.answers[3].importance], [['a', 'b', 'c'], 'somewhat'], 'one tap: nothing else is asked');
  assert.deepEqual(b.sensitive, [{ question_id: 'religion', answer: 'x', accepted: ['x', 'y'], importance: 'very' }]);
  assert.equal(b.avatar_id, 'f'.repeat(32));
  assert.equal(b.consent, true);
  const look = { kind: 'male', wear: {} };
  assert.deepEqual([b.avatar_look, toBody({ ...d, look }, OPTIONS).avatar_look, toBody({ ...d, look, show_look: false }, OPTIONS).avatar_look], [null, look, null]);
  assert.equal(toBody({ ...d, link_avatar: false }, OPTIONS, { currentAvatar: 'f'.repeat(32) }).avatar_id, null);
  assert.equal(toBody({ ...d, avatar_id: 'e'.repeat(32) }, OPTIONS).avatar_id, 'e'.repeat(32), 'keeps the one linked before');
  assert.equal('consent' in toBody(d, OPTIONS, { signingUp: false }), false);
  const keys = Object.keys(b).sort();
  assert.deepEqual(keys, ['age_max', 'age_min', 'answers', 'avatar_id', 'avatar_look', 'birth_date', 'city', 'consent', 'display_name', 'gender', 'intent', 'interests', 'intro', 'intro_voice',
    'languages', 'sensitive', 'travel_km', 'wants_genders']);
});

test('a saved profile comes back as the same draft', () => {
  const d = filled();
  d.sensitive.religion = { on: true, answer: 'x', accepted: ['x'], importance: 'very' };
  const sent = toBody(d, OPTIONS, { currentAvatar: 'a'.repeat(32) });
  const saved = { id: 'b'.repeat(32), age: 26, ...sent };
  const back = fromProfile(saved);
  assert.deepEqual(toBody(back, OPTIONS), sent);
  assert.equal(back.link_avatar, true);
  assert.equal(fromProfile({ ...saved, avatar_id: null }).link_avatar, false);
});

test('the key is kept in this browser, and anything odd there is ignored', () => {
  const s = memory();
  assert.equal(loadMe(s), null);
  saveMe(s, { id: 'c'.repeat(32), key: 'k', extra: 1 });
  assert.deepEqual(loadMe(s), { id: 'c'.repeat(32), key: 'k' });
  forgetMe(s);
  assert.equal(loadMe(s), null);
  for (const bad of ['{', '"x"', JSON.stringify({ id: '../x', key: 'k' }), JSON.stringify({ id: 'c'.repeat(32), key: '' })]) {
    s.setItem('datingProfile', bad);
    assert.equal(loadMe(s), null, bad);
  }
});

test('the page has the menu button, the panel is put in the drawer, and nothing on it asks about looks', () => {
  const at = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(at('index.html'), /id="nav-dating"[^>]*aria-controls="dating-panel"/);
  assert.match(at('src/ui/shell.js'), /\['dating-panel', 'nav-dating'\]/);
  const panel = at('src/dating/panel.js').toLowerCase();
  for (const w of ['attractive', 'beauty', 'height', 'weight', 'body type']) assert.ok(!panel.includes(w), w);
});

test('an unfinished sign-up is kept for a reload, and nothing broken comes back', () => {
  const s = memory();
  assert.equal(keptDraft(s), null);
  const d = filled(); d.age_min = ''; keepDraft(s, d, 'city');
  assert.deepEqual(keptDraft(s), { draft: d, at: 'city' });
  dropDraft(s); assert.equal(keptDraft(s), null);
  for (const bad of ['x', '{}', '{"draft":{"languages":"en"}}', JSON.stringify({ draft: { ...filled(), answers: [] } })]) { s.setItem('datingDraft', bad); assert.equal(keptDraft(s), null, bad); }
  s.setItem('datingDraft', JSON.stringify({ draft: filled(), at: 99 })); assert.equal(keptDraft(s).at, null);
});

test('answers to questions that are no longer asked are saved again as they were, and such a profile can always be saved', () => {
  const older = { kids: { answer: 'no', accepted: ['no', 'maybe'], importance: 'very' }, money: { answer: 'saver', accepted: ['saver'], importance: 'a_little' }, pets: { answer: 'have', accepted: ['have'], importance: 'somewhat' } };
  const few = { ...OPTIONS, limits: { ...OPTIONS.limits, min_answers: 3 } }, d = { ...filled(), answers: {} };
  assert.match(checkDraft(d, few, { today: TODAY }).answers, /at least 3/); assert.deepEqual(checkDraft({ ...d, older }, few, { today: TODAY }), {});
  assert.deepEqual(toBody({ ...d, older }, few).answers, Object.entries(older).map(([question_id, e]) => ({ question_id, ...e }))); assert.equal(countAnswered({ ...d, older }), 0, 'not counted as one of those asked now');
  const panel = fs.readFileSync(new URL('../src/dating/panel.js', import.meta.url), 'utf8'); assert.match(panel, /d\.older\[id\] = d\.answers\[id\]; delete d\.answers\[id\]/);
});
