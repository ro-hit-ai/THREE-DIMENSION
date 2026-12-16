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

import { containRect, cropSquare } from '../src/photoview.js';

test('containRect: the whole photo fits inside the box, centred, never cropped', () => {
  const wide = containRect(4000, 3000, 300, 300);
  assert.deepEqual(wide, { left: 0, top: 37.5, width: 300, height: 225 });
  const tall = containRect(1200, 1600, 300, 300);
  assert.equal(tall.height, 300); assert.equal(tall.width, 225); assert.equal(tall.left, 37.5); assert.equal(tall.top, 0);
  const same = containRect(300, 300, 300, 300);
  assert.deepEqual(same, { left: 0, top: 0, width: 300, height: 300 });
  const small = containRect(100, 50, 300, 300); // small photos are enlarged to fit
  assert.equal(small.width, 300); assert.equal(small.height, 150);
  assert.deepEqual(containRect(0, 10, 10, 10), { left: 0, top: 0, width: 0, height: 0 });
});

test('a face box lines up with the photo through containRect + boxToPercent, for any photo shape', () => {
  for (const [iw, ih] of [[4000, 3000], [1200, 1600], [640, 480], [200, 200]]) {
    const box = [iw * 0.3, ih * 0.2, iw * 0.3, ih * 0.4];
    const r = containRect(iw, ih, 320, 300);
    const p = boxToPercent(box, { width: iw, height: ih });
    // box position on screen = overlay origin + percentage of the overlay size
    const left = r.left + (p.left / 100) * r.width, top = r.top + (p.top / 100) * r.height;
    const k = r.width / iw;
    assert.ok(Math.abs(left - (r.left + box[0] * k)) < 1e-9 && Math.abs(top - (r.top + box[1] * k)) < 1e-9, `${iw}x${ih}`);
    assert.ok(Math.abs((p.width / 100) * r.width - box[2] * k) < 1e-9);
  }
});

test('cropSquare centres on the face, stays inside the photo and shrinks for small photos', () => {
  const image = { width: 1000, height: 800 };
  const c = cropSquare([400, 300, 100, 120], image, 1.5);
  assert.deepEqual(c, { sx: 450 - 90, sy: 360 - 90, sw: 180, sh: 180 });
  const edge = cropSquare([0, 0, 100, 100], image, 2);
  assert.equal(edge.sx, 0); assert.equal(edge.sy, 0); assert.equal(edge.sw, 200);
  const corner = cropSquare([950, 750, 50, 50], image, 3);
  assert.ok(corner.sx + corner.sw <= 1000 && corner.sy + corner.sh <= 800);
  const tiny = cropSquare([10, 10, 150, 150], { width: 200, height: 160 }, 3);
  assert.equal(tiny.sw, 160, 'never larger than the photo');
});

test('checkView knows warnings', () => {
  assert.equal(checkView({ status: 'warn', label: 'x', message: 'm' }).word, 'Warning');
  assert.equal(checkView({ status: 'warn', label: 'x', message: 'm' }).icon, '!');
});
