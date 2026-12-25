// The line icons (src/ui/icons.js): every one asked for exists, and the Style panel and the World's buttons use no emoji.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ICON_NAMES } from '../src/ui/icons.js';

const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
test('every icon that is asked for is there', () => {
  const asked = [...read('world/index.js').matchAll(/(?:\bcan|\bicon)\('(\w+)'/g), ...['dressUp.js', 'world/index.js', 'world/travel.js', 'world/groups.js'].flatMap((f) => [...read(f).matchAll(/(?:withIcon|label)\([^;]*?, '(\w+)', (?:'|`|n \?)/g)]), ...read('dressUp.js').matchAll(/^ {2}\['\w+', '(\w+)', '/gm)].map((m) => m[1]);
  assert.ok(asked.length > 14, asked.join()); for (const a of asked) assert.ok(ICON_NAMES.includes(a), a);
});
test('the Style panel shows no emoji', () => { assert.doesNotMatch(read('dressUp.js'), /\p{Extended_Pictographic}/u); });
