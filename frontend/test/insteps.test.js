// A body built a piece at a time, and people one after the other (avatar/inSteps.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildInSteps, createQueue, inSteps } from '../src/avatar/inSteps.js';
const spec = { hair_style: 'bob', facial_hair: 'beard', ready_face: 'meera', skin_tone: '#aabbcc' };
test('body, face, hair: the last step is the whole look, and none changes the look it was given', async () => {
  const kept = structuredClone(spec), worn = []; const a = await buildInSteps((s) => { worn.push(s); return { applySpec: (n) => worn.push(n) }; }, spec);
  assert.ok(a.applySpec); assert.equal(worn.length, inSteps(spec).length); assert.equal(worn.at(-1), spec); assert.equal(worn[0].hair_style, 'bald'); assert.equal(worn[0].ready_face, ''); assert.equal(worn[1].ready_face, 'meera'); assert.deepEqual(spec, kept);
});
test('one after the other; one that fails does not stop the next', async () => {
  const queue = createQueue(), log = []; let now = 0; const make = (n, bad) => async () => { assert.equal(++now, 1); await new Promise((r) => setTimeout(r, 3)); now--; log.push(n); if (bad) throw new Error('no'); return n; };
  const all = await Promise.allSettled([queue(make(1)), queue(make(2, true)), queue(make(3))]); assert.deepEqual(log, [1, 2, 3]); assert.deepEqual(all.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']); assert.equal(all[2].value, 3);
});
