import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSchema, EXPECTED_API_SCHEMA } from '../src/apiSchema.js';

test('a backend with the same API version is fine', () => {
  assert.deepEqual(checkSchema({ status: 'ok', schema: EXPECTED_API_SCHEMA }), { ok: true });
});

test('a backend that does not report a version is out of date, and the message says what to do', () => {
  const r = checkSchema({ status: 'ok', version: '0.1.0' });
  assert.equal(r.ok, false);
  assert.match(r.message, /backend is out of date/);
  assert.match(r.message, /no API version/);
  assert.match(r.message, /uvicorn/);
});

test('an older number is out of date, a newer one means the page is old', () => {
  assert.match(checkSchema({ schema: EXPECTED_API_SCHEMA - 1 }).message, new RegExp(`backend is out of date.*version ${EXPECTED_API_SCHEMA - 1}`));
  const newer = checkSchema({ schema: EXPECTED_API_SCHEMA + 1 });
  assert.equal(newer.ok, false);
  assert.match(newer.message, /page is out of date/);
});

test('rubbish answers are treated as out of date, never as fine', () => {
  for (const h of [null, undefined, {}, { schema: '1' }, { schema: 1.5 }]) assert.equal(checkSchema(h).ok, false);
});
