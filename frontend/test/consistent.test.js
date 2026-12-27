// One way for everything on the page: corners, half sizes of letters and the signs beside the names of places in the menu.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const sheets = globSync('src/**/*.css').filter((f) => !/dating|meshtest/.test(f));

test('corners and letters come from the short list in style.css', () => {
  assert.ok(sheets.length > 10);
  for (const f of sheets) {
    const css = readFileSync(f, 'utf8');
    for (const [all, v] of css.matchAll(/border-radius: ?([\d.]+)([a-z%]*)/g)) assert.ok(/%$/.test(all) || v === '0' || (all.endsWith('px') && +v < 8), `${f}: ${all}`);
    for (const [all, v] of css.matchAll(/font-size: ?([\d.]+)px/g)) assert.ok(Number.isInteger(+v) && (+v >= 13 || +v === 11 || +v === 0), `${f}: ${all}`);
  }
});

test('"Next" has the signs of the menu', () => {
  const next = readFileSync('src/ui/next.js', 'utf8');
  for (const [name, sign] of [['World', 'globe'], ['Friends', 'friends'], ['Conversation', 'chat'], ['Present', 'present']]) assert.ok(next.includes(`['${name}', '${sign}'`), name);
});
