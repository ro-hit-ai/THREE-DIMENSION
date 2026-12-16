import test from 'node:test';
import assert from 'node:assert/strict';
import { boxToPercent, pointToPercent, checkView, precheckFile, errorMessage } from '../src/photoview.js';

test('boxToPercent maps image pixels to percentages', () => {
  assert.deepEqual(boxToPercent([100, 50, 200, 100], { width: 400, height: 200 }),
    { left: 25, top: 25, width: 50, height: 50 });
  assert.deepEqual(pointToPercent([200, 100], { width: 400, height: 200 }), { left: 50, top: 50 });
});

test('checkView gives a word and icon, not only a colour', () => {
  assert.equal(checkView({ status: 'fail', label: 'x', message: 'm' }).word, 'Fail');
  assert.equal(checkView({ status: 'pass', label: 'x', message: 'm' }).icon, '✓');
  assert.equal(checkView({ status: 'skip', label: 'x', message: 'm' }).word, 'Skipped');
});

test('precheckFile rejects wrong type and big files', () => {
  assert.match(precheckFile({ type: 'image/gif', size: 1 }), /JPG, PNG or WebP/);
  assert.match(precheckFile({ type: 'image/png', size: 11 * 1024 * 1024 }), /larger than 10 MB/);
  assert.equal(precheckFile({ type: 'image/webp', size: 1000 }), null);
});

test('errorMessage prefers the server message', () => {
  assert.equal(errorMessage({ error: { message: 'No face' } }, 422), 'No face');
  assert.match(errorMessage(null, 500), /HTTP 500/);
});
