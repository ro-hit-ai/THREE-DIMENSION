// The rest of what one can do (ui/more.js): found from the home screen, and one feature leads to the next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES, MORE, NEXT, featureButtons } from '../src/ui/more.js';
import { ICON_NAMES } from '../src/ui/icons.js';

const at = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = at('index.html'), home = at('src/ui/home.js'), shell = at('src/ui/shell.js');
const panels = [...shell.slice(shell.indexOf('const list = ['), shell.indexOf('].map(')).matchAll(/\['([\w-]+)', '[\w-]+'/g)].map((m) => m[1]);
const node = () => ({ dataset: {}, kids: [], setAttribute() {}, append(...k) { this.kids.push(...k); } });

test('every feature has a name, an icon and a way there', () => {
  assert.ok(panels.length >= 11);
  for (const [id, [name, sign, panel]] of Object.entries(FEATURES)) { assert.ok(name); assert.ok(ICON_NAMES.includes(sign), sign); if (panel) assert.ok(panels.includes(panel), panel); else assert.match(home, new RegExp(`^    ${id}(?:\\(\\)|:)`, 'm'), id); }
});
test('every panel is reached from the home screen with one press', () => {
  const pictures = [...html.matchAll(/data-go="(\w+)"/g)].map((m) => m[1]), reached = [...pictures, ...MORE].map((id) => FEATURES[id][2]);
  assert.deepEqual(panels.filter((p) => !reached.includes(p)), []);
  assert.deepEqual(MORE.filter((id) => pictures.includes(id)), [], 'nothing twice');
});
test('every panel leads on, to something else', () => {
  for (const p of panels) { assert.equal(NEXT[p]?.length, 2, p); for (const id of NEXT[p]) { assert.ok(FEATURES[id], id); assert.notEqual(FEATURES[id][2], p); } }
});
test('invited friends are not led to photos or the AI chat', () => {
  globalThis.document = { createElementNS: node }; const doc = { createElement: node };
  const ids = (friends) => featureButtons(['style', 'photo', 'talk'], { friends, doc }).map((b) => b.dataset.go);
  assert.deepEqual(ids(false), ['style', 'photo', 'talk']); assert.deepEqual(ids(true), ['style']); delete globalThis.document;
});
