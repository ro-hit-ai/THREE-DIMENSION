// The section buttons of the Character and Dress up panels (src/ui/jump.js) and what the two panels promise a first-time visitor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readingAt } from '../src/ui/jump.js';
import { CLOTH_COLOURS } from '../src/dressUp.js';
import { WARDROBE } from '../src/avatar/wardrobe.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the button of the heading being read is marked: the first at the top, the last at the end', () => {
  const tops = [0, 300, 700, 900];
  assert.equal(readingAt(tops, 0), 0);
  assert.equal(readingAt(tops, 290), 1, 'a heading counts just before it reaches the top');
  assert.equal(readingAt(tops, 650), 1);
  assert.equal(readingAt(tops, 720, { atEnd: true }), 3, 'the last section is too short to reach the top');
  assert.equal(readingAt([], 0), -1);
});

test('nothing for the face is folded away, and the photo button always leads somewhere', () => {
  const html = read('index.html');
  assert.match(html, /<details id="fine-tune" open/);
  assert.doesNotMatch(html.match(/<button id="photo-face"[^>]*>/)[0], /disabled/);
});

test('every pattern has its piece of cloth, and the colours are colours', () => {
  const css = read('src/dressUp.css');
  for (const [v] of WARDROBE.pattern) if (v !== 'plain') assert.ok(css.includes(`.cloth-${v}`), v);
  assert.equal(new Set(CLOTH_COLOURS).size, CLOTH_COLOURS.length);
  assert.ok(CLOTH_COLOURS.every((c) => /^#[0-9a-f]{6}$/.test(c)));
});
