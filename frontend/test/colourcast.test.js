import test from 'node:test';
import assert from 'node:assert/strict';
import { castSkin, gainsAt, tintHex, validGains } from '../src/avatar/colourCast.js';

const lum = (hex) => {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const GAINS = [0.52, 1.3, 2.4]; // what a strongly orange photo gives (the backend normalises them so the skin does not get lighter)

test('share 0 changes nothing, share 1 applies it all, in between is in between', () => {
  assert.deepEqual(gainsAt(GAINS, 0), [1, 1, 1]);
  assert.deepEqual(gainsAt(GAINS, 1), GAINS);
  const half = gainsAt(GAINS, 0.5);
  assert.ok(half[0] < 1 && half[0] > GAINS[0] && half[2] > 1 && half[2] < GAINS[2]);
  assert.equal(castSkin('#df9164', GAINS, 0), '#df9164');
});

test('the correction makes orange skin less red and more blue', () => {
  const out = castSkin('#df9164', GAINS, 0.5), [r1, g1, b1] = [1, 3, 5].map((i) => parseInt(out.slice(i, i + 2), 16));
  assert.ok(r1 / g1 < 223 / 145 && b1 / g1 > 100 / 145);
});

test('rubbish gains or colours are left alone', () => {
  assert.equal(validGains(null), false);
  assert.equal(validGains([1, NaN, 1]), false);
  assert.deepEqual(gainsAt(null, 0.5), [1, 1, 1]);
  assert.equal(tintHex('red', GAINS), 'red');
  assert.equal(tintHex('#aabbcc', [0, 1, 1]), '#aabbcc');
});

test('mild gains that keep the skin brightness do not make it lighter at any share', () => {
  const g = [0.8, 1.12, 1.4];
  for (const hex of ['#e0a070', '#c98d66', '#8d5a3c']) for (const s of [0, 0.25, 0.5, 0.75, 1]) {
    if (lum(tintHex(hex, g)) <= lum(hex)) assert.ok(lum(castSkin(hex, g, s)) <= lum(hex) * 1.01, `${hex} at ${s}`);
  }
});
