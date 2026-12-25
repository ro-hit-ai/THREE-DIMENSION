// Where a hangout's panel leaves room for the avatars and the live face's sign (src/world/beside.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { taken } from '../src/world/beside.js';

const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left });

test('a panel right across a phone lies over the bottom, one at the side over that side, one in the middle over nobody', () => {
  assert.deepEqual(taken(rect(10, 362, 380, 772), rect(0, 50, 390, 782)), { left: 0, right: 0, bottom: 420 });
  assert.deepEqual(taken(rect(534, 107, 834, 380), rect(57, 46, 844, 390)), { left: 0, right: 310, bottom: 0 });
  assert.deepEqual(taken(rect(67, 107, 367, 380), rect(57, 46, 844, 390)), { left: 310, right: 0, bottom: 0 });
  assert.deepEqual(taken(rect(377, 500, 807, 740), rect(84, 56, 1100, 760)), { left: 0, right: 0, bottom: 0 });
  assert.deepEqual(taken(rect(0, 0, 0, 0), rect(0, 50, 390, 782)), { left: 0, right: 0, bottom: 0 }); // hidden
});
