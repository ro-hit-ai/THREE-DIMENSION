// The link that opens a person of backend/scripts/dating_pair.py (friends-test.html).
import test from 'node:test';
import assert from 'node:assert/strict';
import { testPerson } from '../src/dating/testPerson.js';
import { loadMe } from '../src/dating/profile.js';

test('a whole link opens the person, anything else nobody', () => {
  const id = '0123456789abcdef0123456789abcdef', key = 'A-b_c'.repeat(9);
  assert.deepEqual(testPerson(`#${id}.${key}`), { id, key });
  assert.deepEqual(loadMe({ getItem: () => JSON.stringify(testPerson(`#${id}.${key}`)) }), { id, key }, 'as the app reads it');
  for (const s of ['', undefined, '#', `#${id}`, `#${id}.short`, `#${id}.${key}<b>`, `#${id.slice(1)}.${key}`]) assert.equal(testPerson(s), null, String(s));
});
