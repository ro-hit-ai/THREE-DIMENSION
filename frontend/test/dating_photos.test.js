// The photos of a match, step by step (src/dating/photos.js, docs/DATING_PHOTOS.md): what is offered when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP_NAMES, photoOffer } from '../src/dating/photos.js';

const at = (more) => ({ step: 0, mine: 0, steps: 3, my_photo: true, their_photo: true, ...more });

test('one step after the other, until the photo', () => {
  assert.equal(STEP_NAMES.length, 4);
  for (const step of [0, 1, 2]) { const o = photoOffer(at({ step, mine: step }), 'Ravi'); assert.equal(o.act, 'ask'); assert.equal(o.next, step + 1); assert.ok(o.what); }
  assert.equal(photoOffer(at({ step: 3, mine: 3 }), 'Ravi').act, null);
});

test('waiting says that the other is not told', () => {
  const o = photoOffer(at({ mine: 1 }), 'Ravi');
  assert.equal(o.act, 'wait'); assert.match(o.text, /finds out only by saying yes too/);
});

test('without a photo there is nothing to ask', () => {
  assert.equal(photoOffer(at({ my_photo: false }), 'Ravi').act, 'link');
  assert.equal(photoOffer(at({ their_photo: false }), 'Ravi').act, null);
});
