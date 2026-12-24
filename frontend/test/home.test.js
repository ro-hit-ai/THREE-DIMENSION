// The home screen (src/ui/home.js, features.js): every feature leads somewhere, nothing in the menu is missing from it, and the first steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FEATURES, NEXT, featureOf } from '../src/ui/features.js';
import { LOOKS, WARDROBE } from '../src/avatar/wardrobe.js';

const at = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const html = at('index.html'), shell = at('src/ui/shell.js'), home = at('src/ui/home.js'), dressUp = at('src/dressUp.js');
const made = ['rooms-toggle']; // buttons their own code makes

test('every feature leads to something that is there, with a picture', () => {
  assert.equal(new Set(FEATURES.map((f) => f.id)).size, FEATURES.length);
  for (const f of FEATURES) {
    const { press, dress, card, unfold, at: part } = f.go;
    assert.equal([press, dress, card].filter(Boolean).length, 1, f.id);
    if (press) assert.ok(made.includes(press) || html.includes(`id="${press}"`), `${f.id}: ${press}`);
    if (dress) assert.ok(dressUp.includes(`['${dress}', `), `${f.id}: ${dress}`);
    if (unfold) assert.ok(html.includes(`<details id="${unfold.slice(1)}"`), unfold);
    if (part && part !== '#mirror-toggle') assert.ok(html.includes(`id="${part.slice(1).split(' ')[0]}"`), part);
    if (!['character', 'head'].includes(f.picture)) assert.ok(fs.existsSync(new URL(`../public/ui/home-${f.picture}.webp`, import.meta.url)), f.picture);
  }
  assert.ok(WARDROBE.backdrop.length > 5, 'Places has places');
});

test('no feature is only in the menu: every button there is on the home screen', () => {
  const menu = [...html.matchAll(/id="([\w-]+)" class="nav-btn/g)].map((m) => m[1]).concat(made), pressed = new Set(FEATURES.map((f) => f.go.press));
  assert.ok(menu.length >= 12);
  assert.deepEqual(menu.filter((id) => id !== 'nav-home' && id !== 'dress-toggle' && !pressed.has(id)), []);
  assert.ok(FEATURES.some((f) => f.go.dress === 'looks'), 'Dress up');
});

test('what is offered next exists, and every panel but Home offers something', () => {
  const panels = [...shell.matchAll(/^ {2}(\[.*\]),$/gm)].flatMap((m) => [...m[1].matchAll(/\['([\w-]+)', '[\w-]+'(?:, true)?\]/g)]).map((m) => m[1]);
  assert.ok(panels.length >= 11, String(panels));
  assert.deepEqual(panels.filter((id) => id !== 'home-panel' && !NEXT[id]), []);
  for (const ids of Object.values(NEXT)) for (const id of ids) assert.ok(featureOf(id), id);
});

test('the looks of the first steps are ready-made ones', () => {
  const names = [...home.match(/const LOOKS = (.*);/)[1].matchAll(/\['([^']+)'/g)].map((m) => m[1]);
  assert.equal(names.length, 5);
  for (const n of names) assert.ok(LOOKS.some((l) => l.name === n), n);
});

test('the first steps: shown until they are done or skipped, and again when asked', async () => {
  const { createPath, STEPS } = await import('../src/ui/path.js');
  const store = () => { const kept = {}; return { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; }, s = store();
  const p = createPath(s);
  assert.equal(p.over, false); assert.equal(p.at, 0);
  p.did(0); p.go(1); assert.ok(p.isDone(0) && !p.isDone(1)); assert.equal(createPath(s).over, false, 'left half way: shown next time');
  p.go(STEPS.length); assert.ok(p.arrived); assert.equal(p.over, false, 'it still says where to go'); assert.equal(createPath(s).over, true, 'not at the next visit');
  p.finish(); assert.equal(p.over, true);
  p.again(); assert.equal(p.over, false); assert.equal(p.at, 0); assert.equal(p.isDone(0), false);
  const skipped = store(); createPath(skipped).finish(); assert.equal(createPath(skipped).over, true);
  const shut = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }, q = createPath(shut); // a private window
  assert.equal(q.over, false); q.go(9); q.finish(); assert.equal(q.over, true);
});
