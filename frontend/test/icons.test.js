// The line icons (src/ui/icons.js): every one asked for exists, and the Style panel and the World's buttons use no emoji.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ICON_NAMES, iconWords } from '../src/ui/icons.js';

const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
test('every icon that is asked for is there', () => {
  const asked = [...read('world/index.js').matchAll(/(?:\bcan|\bicon)\('(\w+)'/g), ...['dressUp.js', 'world/index.js', 'world/travel.js', 'world/groups.js'].flatMap((f) => [...read(f).matchAll(/(?:withIcon|label)\([^;]*?, '(\w+)', (?:'|`|n \?)/g)]), ...read('dressUp.js').matchAll(/^ {2}\['\w+', '(\w+)', '/gm)].map((m) => m[1]);
  assert.ok(asked.length > 14, asked.join()); for (const a of asked) assert.ok(ICON_NAMES.includes(a), a);
});
test('the Style panel shows no emoji', () => { assert.doesNotMatch(read('dressUp.js'), /\p{Extended_Pictographic}/u); });

const files = fs.readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js'));
test('emoji only where people send or wear them: signs, stickers, a pet\u2019s heart, and the names in the wardrobe\u2019s data', () => {
  const may = ['world/lobby.js', 'world/together.js', 'pets/companion.js', 'pets/pet.js', 'avatar/wardrobe.js'];
  for (const f of files) if (!may.includes(f)) assert.doesNotMatch(read(f), /\p{Emoji_Presentation}|\u{FE0F}/u, f);
  assert.doesNotMatch(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /\p{Emoji_Presentation}|\u{FE0F}/u);
});
test('every [name] before words is an icon', () => {
  let n = 0; for (const f of files) for (const [, name] of read(f).matchAll(/['`]\[([a-z]+)\] [A-Z$]/g)) { n++; assert.ok(ICON_NAMES.includes(name), `${f}: ${name}`); } assert.ok(n > 20, String(n));
});
test('words without an icon, or with one that is not there, stay plain words', () => {
  const b = { dataset: {} }; assert.equal(iconWords(b, 'Close').textContent, 'Close'); assert.equal(iconWords(b, '[nothing] Close').textContent, '[nothing] Close'); assert.equal(iconWords(b, '<b>x</b>').textContent, '<b>x</b>');
});
