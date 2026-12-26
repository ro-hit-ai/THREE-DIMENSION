// The made-up people of backend/app/demo.py wear only what the page knows, and start as their ready face does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { faceOf } from '../src/avatar/faces.js';
import { normalizeLook } from '../src/avatar/wardrobe.js';
import { FEMALE_HAIR_STYLES, MALE_HAIR_STYLES } from '../src/avatar/spec.js';

const code = readFileSync(new URL('../../backend/app/demo.py', import.meta.url), 'utf8');

test('their faces start as in faces.js', () => {
  const rows = [...code.split('STARTS = {')[1].split('\n}')[0].matchAll(/"(\w+)": (\{.*?\}),/g)];
  assert.equal(rows.length, 10);
  for (const [, id, json] of rows) {
    const kind = faceOf('male', id) ? 'male' : 'female', start = JSON.parse(json);
    assert.deepEqual(start, faceOf(kind, id).start, id);
    assert.ok((kind === 'male' ? MALE_HAIR_STYLES : FEMALE_HAIR_STYLES).includes(start.hair_style));
  }
});
test('their clothes are all in the wardrobe', () => {
  const worn = [...code.matchAll(/\{("(?:layer|topColor)":.*?)\}/g)].map((m) => JSON.parse(`{${m[1]}}`));
  assert.equal(worn.length, 10);
  for (const w of worn) { const kept = normalizeLook(w); for (const [k, v] of Object.entries(w)) assert.equal(kept[k], v, `${k}: ${v}`); }
});
