// In a file of its own: here no garment has been fetched yet, whatever the other tests put on.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { clothesHere } from '../src/avatar/outfit.js';
import { tailoredHere } from '../src/avatar/tailored.js';

test('a picture that is taken once waits for the sewn clothes, but not for ever', async () => {
  const fetched = [], was = globalThis.fetch, warn = console.warn; console.warn = () => {};
  try {
    globalThis.fetch = (u) => { fetched.push(String(u)); return new Promise(() => {}); };
    for (const [kind, layer] of [['male', 'none'], ['styled', 'hoodie'], ['male', 'cape']]) assert.equal(await clothesHere(kind, { layer }), true, `${kind} ${layer}`);
    assert.deepEqual(fetched, [], 'nothing to wait for');
    assert.equal(await clothesHere('female', { layer: 'hoodie' }, 30), false, 'it does not come: go on without it'); assert.ok(fetched.length > 0 && fetched.every((u) => u.includes('hoodie-her')), 'it was asked for');
    assert.ok(tailoredHere('hoodie-her') === null); // not equal(): when that fails it writes out the whole garment, and that took all the memory of the computer
    globalThis.fetch = async () => { throw new Error('no connection'); };
    assert.equal(await clothesHere('male', { layer: 'hoodie' }), false, 'no connection');
  } finally { globalThis.fetch = was; console.warn = warn; }
});

test('the picture on a card and the avatar that comes alive there both wait, and a picture without the clothes is not kept', () => {
  const text = readFileSync(new URL('../src/dating/portrait.js', import.meta.url), 'utf8');
  assert.equal(text.match(/clothesHere\(a\.kind, a\.wear\)/g).length, 2); assert.match(text, /if \(!whole\) kept\.delete\(key\)/);
});
