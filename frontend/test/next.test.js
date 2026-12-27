// "Next" at the foot of the drawer (ui/next.js), with stand-ins for the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES, NEXT, initNext } from '../src/ui/next.js';
import { ICON_NAMES } from '../src/ui/icons.js';

const at = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = at('index.html'), shell = at('src/ui/shell.js');
const panels = [...shell.slice(shell.indexOf('const list = ['), shell.indexOf('].map(')).matchAll(/\['([\w-]+)', '[\w-]+'/g)].map((m) => m[1]);
function node() { const on = {}; return { kids: [], setAttribute() {}, append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; }, addEventListener(t, f) { on[t] = f; }, click() { on.click(); } }; }

test('every feature has a name, an icon and a way there', () => {
  for (const [name, sign, { panel, press }] of Object.values(FEATURES)) { assert.ok(name); assert.ok(ICON_NAMES.includes(sign), sign); assert.ok(panel ? panels.includes(panel) : html.includes(`id="${press}"`), name); }
});
test('every panel but Me and Chats leads on to two others, never to itself', () => {
  assert.deepEqual(panels.filter((p) => !NEXT[p]).sort(), ['dating-panel', 'me-panel']);
  for (const [p, ids] of Object.entries(NEXT)) { assert.ok(panels.includes(p), p); assert.equal(new Set(ids).size, 2); for (const id of ids) { assert.ok(FEATURES[id], id); assert.notEqual(FEATURES[id][2].panel, p); } }
});
test('what the friends\' page leaves out is not offered: photos and the AI chat', () => { for (const [, , { panel }] of Object.values(FEATURES)) assert.ok(!['upload-panel', 'chat-panel'].includes(panel)); });
test('a press opens the panel or presses its button; without a panel the row is gone', () => {
  const shown = [], pressed = [], went = [], drawer = node(); globalThis.document = { createElementNS: node };
  const next = initNext({ drawer, show: (id) => shown.push(id), went: () => went.push(1), doc: { createElement: node, getElementById: (id) => ({ click: () => pressed.push(id) }) } });
  assert.equal(drawer.kids[0], next.row); assert.equal(next.row.hidden, true);
  next.set('spec-panel'); assert.equal(next.row.hidden, false); next.row.kids[1].click(); next.row.kids[2].click(); assert.deepEqual(shown, ['dress-panel']); assert.deepEqual(pressed, ['nav-world']); assert.equal(went.length, 2);
  next.set('me-panel'); assert.equal(next.row.hidden, true); next.set(null); assert.equal(next.row.hidden, true); delete globalThis.document;
});
