import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, DESIGNS, SIZES, contrast, fit, inkOn, sizeOf, wearing } from '../src/card/designs.js';
import { POSES, cutOut, filled, posed } from '../src/card/shot.js';
import { createStyledAvatar } from '../src/avatar/index.js';
import { DEFAULT_SPEC } from '../src/avatar/spec.js';

test('cutting out: what is the same on black and white is solid, what differs is see-through, and colours come back', () => {
  const over = (c, a, back) => c.map((v) => Math.round(v * a + back * (1 - a)));
  const pixels = [[[200, 40, 10], 1], [[200, 40, 10], 0.5], [[90, 90, 90], 0]], on = (back) => Uint8ClampedArray.from(pixels.flatMap(([c, a]) => [...over(c, a, back), 255]));
  const out = cutOut(on(0), on(255));
  assert.deepEqual([...out.slice(0, 4)], [200, 40, 10, 255]);
  assert.ok(Math.abs(out[7] - 128) <= 1 && Math.abs(out[4] - 200) <= 2 && Math.abs(out[5] - 40) <= 2, [...out.slice(4, 8)].join());
  assert.deepEqual([...out.slice(8, 12)], [0, 0, 0, 0]);
});

test('where the avatar is in the picture', () => {
  const d = new Uint8ClampedArray(6 * 5 * 4); for (const [x, y] of [[2, 1], [4, 3]]) d[(y * 6 + x) * 4 + 3] = 255;
  assert.deepEqual(filled(d, 6, 5), { left: 2, top: 1, right: 5, bottom: 4 }); assert.equal(filled(new Uint8ClampedArray(16), 2, 2), null);
});

test('every pose exists, and the avatar stands as before afterwards, with the mood it had', () => {
  const a = createStyledAvatar(DEFAULT_SPEC), rest = a.joints.shoulder_r.rotation.z;
  for (const pose of POSES) {
    let during = null; posed(a, pose, () => { during = [a.mood, a.joints.shoulder_r.rotation.z, a.joints.shoulder_l.rotation.z]; });
    assert.equal(during[0], pose.calm ? null : 'happy'); assert.equal(a.mood, null);
    if (pose.id === 'cheer') assert.ok(Math.abs(during[1] - rest) > 1.5);
    assert.ok(Math.abs(a.joints.shoulder_r.rotation.z - rest) < 0.15, pose.id);
  }
  a.setMood('angry'); posed(a, POSES[1], () => assert.equal(a.mood, 'angry')); assert.equal(a.mood, 'angry');
  assert.throws(() => posed(a, POSES[0], () => { throw new Error('x'); })); assert.equal(a.mood, 'angry');
});

test('sizes, readable letters, long names and what is worn', () => {
  for (const d of DESIGNS) for (const s of Object.keys(SIZES)) assert.ok(sizeOf(d.id, s).width >= 1000);
  assert.deepEqual(sizeOf('sticker', 'story'), { width: 1024, height: 1024 });
  for (const c of COLOURS) assert.ok(contrast(c, inkOn(c)) >= 2.8, `${c} ${contrast(c, inkOn(c)).toFixed(1)}`);
  const g = { font: '', measureText(t) { return { width: t.length * Number(/(\d+)px/.exec(this.font)[1]) * 0.6 }; } };
  assert.equal(fit(g, 'Jo', (v) => `${v}px x`, 900, 300), 300); const s = fit(g, 'Christopher-James', (v) => `${v}px x`, 900, 300); assert.ok(17 * s * 0.6 <= 900 && s > 80);
  assert.deepEqual(wearing({ hat: 'crown', layer: 'blazer', eyewear: 'round', neckwear: 'tie' }), ['Crown', 'Blazer', 'Round glasses']); assert.deepEqual(wearing({ hat: 'none', eyewear: 'photo' }), []); assert.deepEqual(wearing(), []);
});
