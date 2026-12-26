// The Friends profile on the whole screen (src/dating/screens.js, docs/DATING_PROFILES.md): which screens there are, what is missing, and what others see.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { agesAround, checkDraft, emptyDraft, setAnswer, toBody } from '../src/dating/profile.js';
import { PARTS, birthFrom, daysIn, goOnAt, preview, progress, screenOf, screens, wrongOn } from '../src/dating/screens.js';

const at = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const python = at('../backend/app/dating_options.py'); // the real questions
const ASKED = [...python.split('\nASKED = (')[1].split(')')[0].matchAll(/"(\w+)"/g)].map((m) => m[1]);
const QUESTIONS = ASKED.map((id) => [...python.split('QUESTIONS = [')[1].split('\n]')[0].concat('\n').matchAll(/_q\("(\w+)", "([^"]+)",([\s\S]*?)\),?\n(?=    _q|$)/g)].map(([, id, text, rest]) => ({ id, text, answers: [...rest.matchAll(/\("(\w+)", "([^"]+)"\)/g)].map(([, a, label]) => ({ id: a, label })) })).find((q) => q.id === id));
const pairs = (name) => [...python.split(`\n${name} = {`)[1].split('}')[0].matchAll(/"(\w+)": "([^"]+)"/g)].map(([, id, label]) => ({ id, label }));
const OPTIONS = { genders: pairs('GENDERS'), intents: pairs('INTENTS'), interests: pairs('INTERESTS'), languages: pairs('LANGUAGES'), importance: pairs('IMPORTANCE'), cities: ['Hyderabad'], questions: QUESTIONS, sensitive: [],
  limits: { min_age: 18, max_age: 99, min_answers: Number(/MIN_ANSWERS = (\d+)/.exec(python)[1]), max_answers: 5, max_interests: 15, max_languages: 8, max_travel_km: 1000 } };
const list = screens(OPTIONS), today = new Date(2026, 11, 24), problems = (d) => checkDraft(d, OPTIONS, { today });
function filled() {
  const d = Object.assign(emptyDraft(), { display_name: 'Asha', birth_date: '1998-04-12', gender: 'woman', city: 'Hyderabad', languages: ['te'], consent: true, wants_genders: ['man'], intent: 'casual', interests: ['music'] });
  for (const q of QUESTIONS.slice(0, OPTIONS.limits.min_answers)) setAnswer(d.answers, q, q.answers[0].id);
  return d;
}

test('five questions, one screen each, and signing up asks only what it needs', () => {
  assert.deepEqual(list.filter((s) => s.question).map((s) => s.question.id), ['weekend', 'social', 'humour', 'sleep', 'planning']);
  const first = screens(OPTIONS, { signingUp: true, privately: false }).map((s) => s.id);
  assert.deepEqual(first, ['name', 'birth', 'gender', 'city', 'languages', 'wants', 'q:weekend', 'q:social', 'q:humour', 'q:sleep', 'q:planning', 'interests', 'card', 'done']);
  assert.ok(!screens(OPTIONS, { privately: false }).some((s) => s.id === 'private')); assert.deepEqual([...new Set(list.map((s) => s.part))], PARTS.map((_, i) => i));
  const d = emptyDraft(); d.birth_date = '1998-04-12'; assert.deepEqual(['intent', 'age_range', 'travel_km', 'intro', 'sensitive'].filter((f) => problems(d)[f]), [], 'what is not asked has a sensible answer');
  agesAround(d, OPTIONS.limits); assert.ok(d.age_min === 18 && d.age_max > 40 && d.age_max < 50);
});

test('all that the backend asks for is asked on some screen', () => {
  const fields = new Set(list.flatMap((s) => s.fields));
  for (const f of Object.keys(checkDraft({ ...emptyDraft(), age_min: 90, age_max: 20, travel_km: 0 }, OPTIONS, { today }))) assert.ok(fields.has(f), f);
  const alias = { age_min: 'age_range', age_max: 'age_range' };
  for (const f of Object.keys(toBody(filled(), OPTIONS))) assert.ok(fields.has(alias[f] ?? f), f);
});

test('a field leads to its screen, an answer to the first question still open', () => {
  const d = filled();
  assert.equal(list[screenOf(list, 'age_range', d)].id, 'range'); assert.equal(list[screenOf(list, 'consent', d)].id, 'done'); assert.equal(list[screenOf(list, 'who_knows', d)].id, 'done');
  const open = list[screenOf(list, 'answers.3', d)]; assert.ok(open.question && !d.answers[open.question.id]);
});

test('one goes on where something is missing; a question may be left out', () => {
  const d = emptyDraft();
  assert.equal(list[goOnAt(list, d, problems(d))].id, 'name');
  d.display_name = 'Asha'; assert.equal(list[goOnAt(list, d, problems(d))].id, 'birth');
  assert.match(wrongOn(list[1], problems(d)), /birth date/); assert.equal(wrongOn(list.find((s) => s.question), problems(d)), null);
  assert.equal(list[goOnAt(list, filled(), problems(filled()))].id, 'done');
});

test('the bar: empty at the start, full at the end, questions by the number needed', () => {
  const none = emptyDraft(), d = filled(), P = (x, i) => progress(list, x, problems(x), i, OPTIONS.limits);
  assert.deepEqual(P(none, 0), [0, 0, 0, 0, 0]);
  assert.deepEqual(P(d, list.length), [1, 1, 1, 1, 1]);
  delete d.answers[QUESTIONS[0].id]; assert.equal(P(d, 0)[2], 2 / 3);
});

test('a birth date from three lists is always a real day', () => {
  assert.equal(birthFrom({ year: 1998, month: 4, day: 12 }), '1998-04-12'); assert.equal(birthFrom({ year: 1998, month: 0, day: 12 }), '');
  assert.equal(birthFrom({ year: 1999, month: 2, day: 31 }), '1999-02-28'); assert.equal(daysIn(2000, 2), 29); assert.equal(daysIn(0, 0), 31);
});

test('the card shows what others see, and no answer or private field', () => {
  const d = filled(); d.sensitive = { religion: { on: true, answer: 'hindu', accepted: ['hindu'], importance: 'very' } };
  assert.deepEqual(preview(d, OPTIONS, today), { name: 'Asha', age: 28, city: 'Hyderabad', tags: ['Music', 'Telugu'] });
  assert.equal(preview({ ...d, birth_date: '2015-01-01' }, OPTIONS, today).age, null);
});

test('nothing in it speaks of dating to the person, and the avatar can stand aside', () => {
  const said = [...list.flatMap((s) => [typeof s.title === 'function' ? s.title(filled()) : s.title, typeof s.note === 'function' ? '' : s.note, s.say])].join(' ');
  assert.doesNotMatch(said, /\bdat(e|ing)\b(?! to myself)|\bmatch/i);
  assert.match(at('src/stage.js'), /setViewOffset\(w, h, shift\.x \* w/);
});
