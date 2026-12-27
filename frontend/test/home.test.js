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
  const parts = {}, told = [], shown = [], spoke = [], body = el(), on = [];
  for (const id of ['home', 'home-title', 'home-text', 'tonight-open', 'nav-home', 'nav-world', 'nav-character', 'stage', 'speech-speak', 'world']) parts[id] = el();
  parts['nav-world'].addEventListener('click', () => { if (walks) parts.world.hidden = false; }); parts['speech-speak'].addEventListener('click', () => spoke.push(1));
  let picked = 0; parts['nav-character'].addEventListener('click', () => picked++);
  const doc = { body, getElementById: (id) => parts[id] ?? null, dispatchEvent(e) { if (e.type !== 'tonight') return; told.push(e.detail); body.classList.toggle('at-tonight', e.detail); } }; // the class is what dating/tonight.js does
  const storage = { getItem: (k) => kept[k] ?? null, setItem(k, v) { kept[k] = v; } };
  let closed = 0; const home = initHome({ doc, storage, friends, show(id) { shown.push(id); home.close(); }, closePanels: () => closed++ });
  const press = (go) => parts.home.fire('click', { target: { closest: () => ({ dataset: { go } }) } });
  return { parts, told, shown, spoke, home, press, get on() { return !parts.home.hidden; }, get closed() { return closed; }, get picked() { return picked; }, get current() { return parts['nav-home'].attrs['aria-current']; } };
}

test('the first screen closes what is open and marks its button', () => {
  const p = page(); p.home.open(); p.home.open(); assert.equal(p.on, true); assert.equal(p.current, 'page'); assert.equal(p.closed, 2); assert.deepEqual(p.told, []);
  p.home.close(); assert.equal(p.on, false); assert.equal(p.current, undefined); assert.deepEqual(p.told, []);
});
test('someone who was here before is greeted so, but not during the first visit', () => {
  const kept = {}, first = page({ kept }); first.home.open(); first.home.close(); first.home.open(); assert.equal(first.parts['home-title'].textContent, '');
  const p = page({ kept }); p.home.open(); assert.equal(p.parts['home-title'].textContent, 'Welcome back');
});
test('each picture goes where it says, and home is gone', () => {
  for (const [go, id] of [['avatar', 'spec-panel'], ['friends', 'dating-panel'], ['talk', 'chat-panel']]) { const p = page(); p.home.open(); p.press(go); assert.deepEqual(p.shown, [id]); assert.equal(p.on, false); }
  const f = page({ friends: true }); f.home.open(); f.press('talk'); assert.deepEqual(f.shown, ['speech-panel']); assert.equal(f.spoke.length, 1, 'invited friends have no AI chat: the avatar speaks');
  const w = page(); w.home.open(); w.press('world'); assert.equal(w.parts.world.hidden, false); assert.equal(w.on, false); w.home.open(); assert.equal(w.on, false, 'not over the World');
  const none = page(); none.home.open(); none.parts.home.fire('click', { target: { closest: () => null } }); assert.equal(none.on, true);
});
test('a body that cannot walk is led to where another one is picked', () => { const p = page({ walks: false }); p.home.open(); p.press('world'); assert.equal(p.on, false); assert.equal(p.picked, 1); });
test('touching the avatar ends it', () => { const p = page(); p.home.open(); p.parts.stage.fire('pointerdown'); assert.equal(p.on, false); });
test('Tonight is opened from Friends; Home in the menu leads back, and going elsewhere ends it', () => {
  const p = page(); p.parts['tonight-open'].click(); assert.equal(p.closed, 1); assert.deepEqual(p.told, [true]); assert.equal(p.home.on, true);
  p.parts['nav-home'].click(); assert.equal(p.on, true); assert.deepEqual(p.told, [true, false]);
  p.parts['tonight-open'].click(); assert.equal(p.on, false); p.parts['nav-world'].click(); assert.deepEqual(p.told, [true, false, true, false]);
});
test('the page: five pictures, six in the menu, and nothing of what was under Me is lost', () => {
  const html = at('index.html'), part = (from, to) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from))), home = part('<section id="home"', '</section>');
  assert.deepEqual([...home.matchAll(/data-go="(\w+)"/g)].map((m) => m[1]), ['avatar', 'world', 'friends', 'talk', 'place']); assert.match(home, /id="nav-place"/);
  for (const [, file] of home.matchAll(/src="\/(ui\/[\w-]+\.webp)/g)) assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), file);
  assert.deepEqual([...html.matchAll(/<button id="([\w-]+)" class="nav-btn"[^]*?<span>([^<]+)</g)].map((m) => [m[1], m[2]]), [['nav-home', 'Home'], ['nav-avatar', 'My avatar'], ['nav-world', 'World'], ['nav-dating', 'Friends'], ['nav-talk', 'Talk'], ['nav-present', 'Present']]);
  for (const id of ['tonight-open', 'card-open', 'welcome-open']) assert.match(html, new RegExp(`id="${id}"`));
  for (const [, id] of html.matchAll(/href="#(i-[\w-]+)"/g)) assert.ok(html.includes(`symbol id="${id}"`), id);
  const tabs = part('id="avatar-tabs"', 'id="talk-tabs"'); for (const id of ['nav-character', 'dress-toggle', 'nav-moves', 'nav-pet', 'nav-photo']) assert.match(tabs, new RegExp(`id="${id}"`));
});

test('somebody new finds the way on under the editor', () => {
  const html = at('index.html'), drawer = html.slice(html.indexOf('<div id="drawer">')); assert.match(drawer, /<button id="drawer-on" class="primary" type="button" hidden>Enter the World</);
  assert.match(at('src/ui/shell.js'), /\$\('drawer-on'\)\.hidden = !\(own && made && !went\)/);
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
