// The menu's panels (src/ui/panels.js): one open at a time, whoever opens it; and the page still has every part the code looks up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPanels } from '../src/ui/panels.js';

/** Stand-ins for a panel and its button; the watcher is told at once. */
function part(name, own) {
  const seen = [], clicks = [];
  let hidden = true;
  const root = { name, seen, get hidden() { return hidden; }, set hidden(v) { if (v === hidden) return; hidden = v; for (const fn of seen) fn(); } };
  const button = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(_, fn) { clicks.push(fn); }, click() { for (const fn of clicks) fn(); } };
  if (own) button.addEventListener('click', () => { root.hidden = !root.hidden; }); // the feature's own code
  return { root, button, own };
}
const watch = (root, fn) => root.seen.push(fn);

test('one panel at a time, for panels opened here and by their own code', () => {
  const [a, b, c] = [part('a', false), part('b', true), part('c', true)], said = [];
  const panels = createPanels([a, b, c], { watch, onChange: (r) => said.push(r?.name ?? null) });
  const open = () => [a, b, c].filter((p) => !p.root.hidden).map((p) => p.root.name).join();
  a.button.click(); assert.equal(open(), 'a'); assert.equal(a.button.attrs['aria-expanded'], 'true');
  b.button.click(); assert.equal(open(), 'b'); assert.equal(a.button.attrs['aria-expanded'], 'false');
  c.root.hidden = false; assert.equal(open(), 'c', 'opened from code, not by its button');
  let from = null; b.button.addEventListener('click', () => { from = panels.pressing; });
  panels.show(b.root); assert.equal(from, true, 'pressed by the page'); c.root.hidden = false; b.button.click(); assert.equal(from, false, 'pressed by a person');
  c.root.hidden = false; c.button.click(); assert.equal(open(), ''); assert.equal(panels.open, null); assert.equal(said.at(-1), null);
  panels.show(a.root); panels.show(a.root); assert.equal(open(), 'a');
  assert.equal(panels.close(), a.button); assert.equal(open(), ''); assert.equal(panels.close(), null);
});

test('every part of the page the code looks up by its id is in index.html, once', () => {
  const at = (p) => new URL(`../${p}`, import.meta.url), html = fs.readFileSync(at('index.html'), 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'an id is used twice');
  const wanted = [];
  for (const [file, re] of [['src/main.js', /getElementById\('([\w-]+)'\)/g], ['src/speech/panel.js', /\$\('#([\w-]+)'\)/g], ['src/upload.js', /\$\('#([\w-]+)'\)/g], ['src/specEditor.js', /\$\('#([\w-]+)'\)/g]])
    for (const m of fs.readFileSync(at(file), 'utf8').matchAll(re)) wanted.push([file, m[1]]);
  assert.ok(wanted.length > 40, `${wanted.length} found`);
  assert.deepEqual(wanted.filter(([, id]) => !ids.includes(id)), []);
});
