// The Whisper City (docs/WHISPER_CITY.md): what is a whisper, where the words hang, walking, what goes to the server and when, and the picture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createWonders, WONDERS } from '../src/wonders/door.js';
import { createWord, lines } from '../src/wonders/whisper/floating.js';
import { whisperPlace } from '../src/wonders/whisper/place.js';
import { createStreet } from '../src/wonders/whisper/street.js';
import { LONG, STEP, TEXT_MOST, WORDS_MOST, ago, before, createWalk, hang, next, whisper, wordsOf } from '../src/wonders/whisper/words.js';

const word = (id, spot, more = {}) => ({ id, text: `w${id}`, name: 'Asha', at: '2026-12-30T10:00:00+00:00', spot, mine: false, answers: [], ...more });
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('a whisper is a few words of any script; what was heard is tidied; a number or a link is not one', () => {
  assert.deepEqual(whisper('  silver \u202e river. '), { text: 'silver river' }); for (const t of ['చందమామ', 'चाँद', '月', '🌙', "don't", '7']) assert.equal(whisper(t).text, t);
  for (const t of ['', null, '...', '\u200b']) assert.match(whisper(t).why, /no word/); for (const t of ['one two three four five six seven', 'x'.repeat(41)]) assert.match(whisper(t).why, /short/); for (const t of ['98765 43210', 'me@home.org', 'www.x.org']) assert.match(whisper(t).why, /phone number/);
});

test('page and server agree on how long a whisper and the street are', () => {
  const py = fs.readFileSync(new URL('../../backend/app/whispers.py', import.meta.url), 'utf8'), page = fs.readFileSync(new URL('../src/wonders/whisper/index.js', import.meta.url), 'utf8');
  assert.match(py, new RegExp(`TEXT_MOST, WORDS_MOST, NAME_MOST = ${TEXT_MOST}, ${WORDS_MOST},`)); assert.match(py, new RegExp(`LONG = ${LONG}\\.0`)); assert.equal(py.match(/A_DAY, KEEP_DAYS, HIDES = \d+, (\d+)/)[1], page.match(/DAYS = (\d+)/)[1]);
});

test('every word finds a place of its own near where it was left, and who came first keeps it', () => {
  const many = Array.from({ length: 48 }, (_, i) => word(i + 1, 30)), hung = hang(many); assert.equal(new Set(hung.map((h) => h.w.id)).size, 48);
  for (const h of hung) { assert.ok(h.s >= 1 && h.s <= LONG - 1); for (const g of hung) if (g !== h) assert.ok(Math.abs(g.s - h.s) >= (g.x === h.x ? 2 : 1) * STEP - 1e-9); } assert.ok(Math.abs(hung.find((h) => h.w.id === 1).s - 30) <= STEP / 2);
  const some = many.slice(0, 5), was = hang(some); for (const h of hang([...some, word(99, 30)])) if (h.w.id !== 99) assert.equal(h.s, was.find((x) => x.w.id === h.w.id).s); assert.deepEqual(hang([]), []);
});

test('every word can be opened, by walking and with Next word, however many were left at one place', () => {
  const py = fs.readFileSync(new URL('../../backend/app/whispers.py', import.meta.url), 'utf8'), shown = Number(py.match(/SHOWN, ANSWERS = (\d+)/)[1]);
  for (const n of [1, 2, 6, shown, shown + 12]) for (const spot of [0, 3.5, 30, LONG]) {
    const hung = hang(Array.from({ length: n }, (_, i) => word(i + 1, spot))), walked = new Set(), pressed = new Set(), w = createWalk(); w.s = 0; while (w.s < LONG) { w.tick(1 / 30, 1); const h = before(hung, w.s); if (h) walked.add(h.w.id); } assert.equal(walked.size, n, `walking: ${n} at ${spot}`);
    const u = createWalk(); let now = before(hung, u.s); for (let i = 0; i < n; i++) { const to = next(hung, now); u.to = Math.max(0, to.s - 1.5); for (let t = 0; t < 60 && u.to !== null; t += 1 / 30) u.tick(1 / 30, 0); now = before(hung, u.s); assert.equal(now, to, `Next word: ${n} at ${spot}`); pressed.add(now.w.id); } assert.equal(pressed.size, n);
  }
});

test('the word a step ahead is read, and Next word goes round all of them', () => {
  const hung = hang([word(1, 10), word(2, 20), word(3, 40)]); assert.equal(before(hung, 8.5).w.id, 1); assert.equal(before(hung, 30), null);
  let at = null; const seen = []; for (let i = 0; i < 4; i++) { at = next(hung, at); seen.push(at.w.id); } assert.deepEqual(seen, [1, 2, 3, 1]); assert.equal(next(hung, null, -1).w.id, 3); assert.equal(next([], null), null);
});

test('one walks on and back, never off the street, and comes to stand where one was sent', () => {
  const w = createWalk(), go = (s, push) => { for (let t = 0; t < s; t += 1 / 60) w.tick(1 / 60, push); }; go(3, 1); assert.ok(w.s > 6 && w.speed > 1.5); go(1, 0); assert.equal(w.speed, 0); go(10, -1); assert.equal(w.s, 0); assert.equal(w.speed, 0); go(60, 1); assert.equal(w.s, LONG); assert.equal(w.speed, 0);
  for (const to of [20, 21, 63, 2]) { w.to = to; go(40, 0); assert.equal(w.s, to); assert.equal(w.to, null); assert.equal(w.speed, 0); } w.to = 50; go(0.2, 0); go(0.2, -1); assert.equal(w.to, null, 'one\'s own step ends it'); w.to = 30; w.tick(5, 0); assert.ok(w.s <= LONG && w.s >= 0);
});

test('what the server sends is checked, and the days are counted in ours', () => {
  assert.deepEqual(wordsOf('x'), []); const [w] = wordsOf([null, { id: 'a', text: 'x' }, { id: 1, text: 'a\u202e'.repeat(40), spot: 900, answers: [{ id: 2, text: 5 }, null] }]); assert.equal(w.spot, LONG); assert.equal(w.name, 'Guest'); assert.ok(w.text.length <= TEXT_MOST); assert.equal(w.answers[0].text, '5');
  const now = new Date(2026, 11, 30, 9); assert.equal(ago(new Date(2026, 11, 30, 1).toISOString(), now), 'today'); assert.equal(ago(new Date(2026, 11, 29, 23).toISOString(), now), 'yesterday'); assert.equal(ago(new Date(2026, 11, 20).toISOString(), now), '10 days ago'); assert.equal(ago('x'), '');
});

test('the street knows a browser as the World does; only leaving sends a word, and trouble is said plainly', async () => {
  const s = store(), calls = []; let answer = { status: 200, body: { whispers: [word(1, 5), word(2, 9, { mine: true })] } }; const street = createStreet({ storage: s, name: () => 'Ravi', blocked: () => ['f'.repeat(32)], get: async (url, o) => { calls.push([url, JSON.parse(o.body), o.method]); if (!answer) throw new Error('net'); return { ok: answer.status < 300, status: answer.status, json: async () => { if (answer.body === undefined) throw new Error('empty'); return answer.body; } }; } });
  await street.look(); assert.equal(street.words.length, 2); assert.ok(street.here); assert.equal(calls[0][1].key, s.getItem('worldKey')); assert.deepEqual(calls[0][1].blocked, ['f'.repeat(32)]); assert.ok(calls.every(([url]) => !url.includes(s.getItem('worldKey'))), 'the key is in no address');
  answer = { status: 201, body: word(3, 7, { mine: true }) }; assert.equal((await street.leave('moon', 7)).word.id, 3); assert.equal(street.words[0].id, 3); assert.deepEqual(Object.keys(calls.at(-1)[1]).sort(), ['key', 'name', 'spot', 'text', 'to']);
  answer = { status: 201, body: word(4, 5, { mine: true }) }; await street.leave('yes', 7, 1); assert.deepEqual(street.words.find((w) => w.id === 1).answers.map((a) => a.id), [4]);
  answer = { status: 204 }; assert.ok((await street.takeBack(4)).ok); assert.equal(street.words.find((w) => w.id === 1).answers.length, 0); assert.ok((await street.report(1)).ok); assert.equal(street.words.length, 2);
  answer = { status: 429, body: { error: { code: 'enough', message: 'Enough.' } } }; assert.equal((await street.leave('x', 1)).why, 'Enough.'); answer = { status: 404, body: { detail: 'Not Found' } }; assert.match((await street.look()).why, /out of reach/, 'a backend from before'); assert.equal(street.here, false); answer = null; assert.match((await street.look()).why, /out of reach/); assert.equal(street.words.length, 2, 'what was there stays');
  const shut = createStreet({ storage: { getItem() { throw new Error('private'); } }, get: async (u, o) => { calls.push([u, JSON.parse(o.body)]); return { ok: true, status: 200, json: async () => ({ whispers: [] }) }; } }); await shut.look(); await shut.look(); assert.match(calls.at(-1)[1].key, /^[\w-]{16,64}$/); assert.equal(calls.at(-1)[1].key, calls.at(-2)[1].key);
});

test('a long whisper is written in two lines', () => { const m = (t) => t.length * 10; assert.deepEqual(lines('moon', m, 100), ['moon']); assert.deepEqual(lines('the rain on the roof', m, 120), ['the rain', 'on the roof']); assert.deepEqual(lines('x'.repeat(40), m, 100), ['x'.repeat(40)]); });

test('the picture: near words are written, far ones are lights, one\'s own flies and stays or goes, and nothing is left behind', () => {
  const p = whisperPlace({ calm: () => false }), scene = new THREE.Scene(); scene.add(p.group); let n = 0; p.group.traverse((o) => { if (o.geometry) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); assert.ok(n < 90000, `${n}`);
  const hung = hang(Array.from({ length: 48 }, (_, i) => word(i + 1, i * 1.3, { answers: [word(100 + i, 0), word(200 + i, 0)] }))), run = (s) => { for (let t = 0; t < s; t += 0.05) p.update(0.05); }; p.set(hung); p.walk(2); p.show(before(hung, 2)); run(3); assert.ok(p.near > 3 && p.near <= 14, `${p.near}`); p.walk(60); p.show(null); run(1); assert.ok(p.near > 0 && p.near <= 14);
  p.say('moon'); run(4); assert.ok(p.fresh.word.mesh.position.y > 2); p.end('gone'); run(3); assert.equal(p.fresh, null); p.say('star'); run(1); p.say('sun'); run(1); const h = { w: word(500, 61, { mine: true }), x: 1, y: 2, s: 61 }; p.end('left', h); p.set([...hung, h]); run(4); assert.equal(p.fresh, null); p.set([]); run(3); assert.equal(p.near, 0);
  const gone = new Set(), all = new Set(); p.group.traverse((o) => { if (o.geometry) { all.add(o.geometry); o.geometry.addEventListener('dispose', () => gone.add(o.geometry)); } }); p.dispose(); assert.equal(gone.size, all.size); assert.equal(scene.children.length, 0);
  const w = createWord('x'); w.update(9, true); w.much = 0; assert.equal(w.mesh.visible, false); w.dispose();
});

test('every wonder in the list has a picture and a way in; without a name the list is shown, but not inside one', async () => {
  const icons = fs.readFileSync(new URL('../src/ui/icons.js', import.meta.url), 'utf8'); for (const w of WONDERS) { assert.ok(w.title && w.says); assert.match(icons, new RegExp(`\\n  ${w.icon}: '`)); assert.ok(fs.existsSync(new URL(`../src/wonders/${w.id}/index.js`, import.meta.url))); }
  const was = globalThis.document; let heard; globalThis.document = { addEventListener: (_, f) => { heard = f; } }; let shown = 0, on = false; const d = createWonders({ allowed: () => null, tell() {} }, { a: async () => () => ({ get on() { return on; }, enter() { on = true; }, leave() { on = false; } }) }, () => () => { shown++; }); heard({ detail: null }); assert.equal(shown, 1); await d.open('a'); d.choose(); assert.equal(shown, 1); d.leave(); d.choose(); assert.equal(shown, 2); globalThis.document = was;
});
