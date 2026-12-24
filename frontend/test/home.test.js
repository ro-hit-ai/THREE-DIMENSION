// The home screen (ui/home.js) and the menu around it, with stand-ins for the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { initHome } from '../src/ui/home.js';
import { STEPS, placeCard } from '../src/ui/welcome.js';

globalThis.CustomEvent ??= class { constructor(type, o) { this.type = type; this.detail = o?.detail; } };
const at = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
function el() {
  const on = {}, attrs = {}, classes = new Set();
  return { hidden: true, textContent: '', attrs, classList: { toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c), add: (c) => classes.add(c) }, setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; },
    addEventListener(t, f) { (on[t] ??= []).push(f); }, fire(t, e = {}) { for (const f of on[t] ?? []) f(e); }, click() { this.fire('click'); } };
}
function page({ kept = {}, walks = true, friends = false } = {}) {
  const parts = {}, told = [], shown = [], spoke = [];
  for (const id of ['home', 'home-title', 'home-text', 'nav-home', 'nav-world', 'stage', 'world', 'speech-speak']) parts[id] = el();
  parts['nav-world'].addEventListener('click', () => { if (walks) parts.world.hidden = false; }); parts['speech-speak'].addEventListener('click', () => spoke.push(1));
  const doc = { body: el(), getElementById: (id) => parts[id] ?? null, dispatchEvent: (e) => told.push(e.detail) }, storage = { getItem: (k) => kept[k] ?? null, setItem(k, v) { kept[k] = v; } };
  let closed = 0; const home = initHome({ doc, storage, friends, show(id) { shown.push(id); home.close(); }, closePanels: () => closed++ });
  const press = (go) => parts.home.fire('click', { target: { closest: () => ({ dataset: { go } }) } });
  return { parts, told, shown, spoke, home, press, kept, get on() { return !parts.home.hidden; }, get closed() { return closed; } };
}

test('home closes what is open, marks its button and tells the stage; once', () => {
  const p = page(); p.home.open(); p.home.open();
  assert.equal(p.on, true); assert.deepEqual(p.told, [true]); assert.equal(p.parts['nav-home'].attrs['aria-current'], 'page'); assert.equal(p.closed, 2);
  p.home.close(); assert.deepEqual(p.told, [true, false]); assert.equal(p.parts['nav-home'].attrs['aria-current'], undefined);
});
test('someone who was here before is greeted so', () => {
  const kept = {}, first = page({ kept }); first.home.open(); first.home.close(); first.home.open(); assert.equal(first.parts['home-title'].textContent, '', 'the tour opens home again: still the first visit'); const p = page({ kept }); assert.equal(p.parts['home-title'].textContent, ''); p.home.open(); assert.equal(p.parts['home-title'].textContent, 'Welcome back');
});
test('each picture goes where it says, and home is gone', () => {
  for (const [go, id] of [['avatar', 'spec-panel'], ['friends', 'dating-panel'], ['talk', 'chat-panel']]) { const p = page(); p.home.open(); p.press(go); assert.deepEqual(p.shown, [id]); assert.equal(p.on, false); }
  const f = page({ friends: true }); f.home.open(); f.press('talk'); assert.deepEqual(f.shown, ['speech-panel']); assert.equal(f.spoke.length, 1, 'invited friends have no AI chat: the avatar speaks');
  const w = page(); w.home.open(); w.press('world'); assert.equal(w.on, false); assert.deepEqual(w.shown, []);
  w.home.open(); assert.equal(w.on, false, 'not over the avatar world');
});
test('a body that cannot walk: to where another one is picked', () => { const p = page({ walks: false }); p.home.open(); p.press('world'); assert.deepEqual(p.shown, ['spec-panel']); });
test('touching the avatar ends it', () => { const p = page(); p.home.open(); p.parts.stage.fire('pointerdown'); assert.equal(p.on, false); });
test('the page: every picture is there, and the menu has its panels', () => {
  const html = at('index.html');
  for (const k of ['avatar', 'world', 'friends', 'talk']) { assert.match(html, new RegExp(`data-go="${k}"`)); assert.ok(existsSync(new URL(`../public/ui/home-${k}.webp`, import.meta.url))); }
  assert.deepEqual([...html.matchAll(/<button id="([\w-]+)" class="nav-btn"/g)].map((m) => m[1]), ['nav-home', 'nav-avatar', 'nav-talk', 'nav-present', 'nav-dating', 'nav-world']);
  const tabs = html.slice(html.indexOf('id="avatar-tabs"'), html.indexOf('id="talk-tabs"')); for (const id of ['nav-character', 'dress-toggle', 'nav-moves', 'nav-photo']) assert.match(tabs, new RegExp(`id="${id}"`));
});

test('the tour: every step has its button in the menu, and the card stays on the screen', () => {
  const html = at('index.html'); assert.equal(STEPS.length, 4); for (const [id, title, text] of STEPS) { assert.match(html, new RegExp(`id="${id}" class="nav-btn"`)); assert.ok(title && text); }
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }), card = { width: 330, height: 170 };
  const side = placeCard(rect(8, 60, 68, 62), card, { width: 1366, height: 768 }); assert.deepEqual(side, { side: 'right', left: 92, top: 12, point: 79 });
  for (const x of [0, 150, 300]) { const p = placeCard(rect(x, 680, 60, 58), card, { width: 360, height: 740, bottomMenu: true }); assert.equal(p.side, 'top'); assert.ok(p.left >= 12 && p.left + 330 <= 348.1); assert.ok(p.point > 10 && p.point < 330); assert.ok(p.top + 170 < 680); }
  const low = placeCard(rect(4, 310, 50, 46), card, { width: 740, height: 360 }); assert.ok(low.top + 170 <= 348);
});

test('two characters to pick: Male and Female', () => { assert.deepEqual([...at('index.html').matchAll(/id="kind-(\w+)"/g)].map((m) => m[1]), ['male', 'female']); });
test('Talk: icons that are used are there, and World can be entered from Present', () => {
  const html = at('index.html'), used = ['src/chat/panel.js', 'index.html'].flatMap((f) => [...at(f).matchAll(/href="#(i-[\w-]+)"/g)].map((m) => m[1]));
  assert.ok(used.includes('i-mic') && used.includes('i-send')); for (const id of used) assert.ok(html.includes(`symbol id="${id}"`), id);
  assert.match(at('src/main.js'), /presenter\?\.leave\(\)/);
});
