// What keeps the questions of a Friends profile lively (src/dating/lively.js): every reply fits a real answer and a real gesture, and says nothing about its worth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLACES, REPLY_KEYS, burst, partyAt, placeFor, replyTo } from '../src/dating/lively.js';
import { ACT_GESTURES } from '../src/avatar/acting.js';
import { GESTURES } from '../src/avatar/gestures.js';
import { MOOD_GESTURES } from '../src/avatar/moods.js';

const at = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('each reply belongs to an answer the backend has, and to a gesture the avatar can do', () => {
  const python = at('../backend/app/dating_options.py'), can = { ...GESTURES, ...MOOD_GESTURES, ...ACT_GESTURES };
  for (const key of REPLY_KEYS) {
    const [q, a] = key.split('.'), text = python.split(`_q("${q}"`)[1]?.split('_q(')[0]; assert.ok(text?.includes(`("${a}", `), key);
    const r = replyTo(q, a); assert.ok(can[r.act], `${key}: ${r.act}`); assert.ok(r.say.length <= 40, key);
  }
  for (let i = 0; i < 6; i++) assert.ok(can[replyTo('drinking', 'never', i).act]);
  assert.notEqual(replyTo('drinking', 'never', 0).say, replyTo('drinking', 'never', 1).say);
});

test('delicate questions get only a plain reply', () => {
  for (const q of ['children', 'marriage', 'drinking', 'smoking', 'diet', 'living_family', 'friends_gender', 'family_time', 'relocate', 'chores']) assert.ok(!REPLY_KEYS.some((k) => k.startsWith(`${q}.`)), q);
});

test('a small party every fifth answer, and one when it is enough', () => {
  assert.deepEqual([1, 4, 6, 19].map((n) => partyAt(n, 20)), [null, null, null, null]);
  assert.match(partyAt(5, 20).text, /15 to go/); assert.equal(partyAt(20, 20).enough, true); assert.equal(partyAt(8, 8).enough, true); assert.doesNotMatch(partyAt(25, 20).text, /to go/);
});

test('another place every five questions, each of them there', () => {
  assert.deepEqual([0, 4, 5, 10, 29, 30].map(placeFor), ['rooftop', 'rooftop', 'beach', 'cafe', 'stage', 'rooftop']);
  const party = at('src/party.js'); for (const p of PLACES) assert.match(party, new RegExp(`\\b${p}: \\{ real:`), p);
});

test('the little pictures fly all round', () => { const b = burst(9, () => 0.5); assert.equal(b.length, 9); assert.ok(b.some((p) => p.x > 40) && b.some((p) => p.x < -40) && b.some((p) => p.y < -100)); });
