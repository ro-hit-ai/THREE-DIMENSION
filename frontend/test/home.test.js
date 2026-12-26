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
function page({ walks = true, fresh = false } = {}) {
  const parts = {}, told = [], body = el(), on = [];
  for (const id of ['home', 'home-enter', 'home-clothes', 'home-place', 'me-tonight', 'nav-place', 'nav-home', 'nav-world', 'nav-character', 'world']) parts[id] = el();
  parts['nav-world'].addEventListener('click', () => { if (walks) parts.world.hidden = false; }); let picked = 0; parts['nav-character'].addEventListener('click', () => picked++);
  const doc = { body, getElementById: (id) => parts[id] ?? null, addEventListener: (t, f) => on.push(f), dispatchEvent(e) { if (e.type !== 'tonight') return; told.push(e.detail); body.classList.toggle('at-tonight', e.detail); on.forEach((f) => f(e)); } }; // the class is what dating/tonight.js does
  let moved = 0; parts['nav-place'].addEventListener('click', () => moved++);
  let closed = 0, dressed = 0; const home = initHome({ doc, closePanels: () => closed++, clothes: () => dressed++, make: () => { const now = fresh; fresh = false; return now; } });
  return { parts, told, home, body, doc, get on() { return !parts.home.hidden; }, get closed() { return closed; }, get dressed() { return dressed; }, get moved() { return moved; }, get picked() { return picked; }, get current() { return parts['nav-home'].attrs['aria-current']; } };
}

test('the first screen closes what is open and marks its button', () => {
  const p = page(); p.home.open(); p.home.open(); assert.equal(p.on, true); assert.equal(p.current, 'page'); assert.equal(p.closed, 2); assert.deepEqual(p.told, []);
  p.home.close(); assert.equal(p.on, false); assert.equal(p.current, undefined); assert.deepEqual(p.told, []);
});
test('Tonight is opened from Me; Home in the menu leads back, and going elsewhere ends it', () => {
  const p = page(); p.home.open(); p.parts['me-tonight'].click(); assert.equal(p.on, false); assert.deepEqual(p.told, [true]); assert.equal(p.current, 'page', 'still Home');
  p.parts['nav-home'].click(); assert.equal(p.on, true); assert.deepEqual(p.told, [true, false]);
  p.parts['me-tonight'].click(); p.home.close(); assert.deepEqual(p.told, [true, false, true, false]); assert.equal(p.current, undefined);
  p.parts['me-tonight'].click(); p.doc.dispatchEvent(new CustomEvent('tonight', { detail: false })); assert.equal(p.current, undefined, 'they went out');
});
test('its main button leads into the World, or first to making an avatar; the small ones to the clothes and to my place', () => {
  const p = page(); p.home.open(); p.parts['home-enter'].click(); assert.equal(p.parts.world.hidden, false); assert.equal(p.on, false);
  const q = page({ fresh: true }); q.home.open(); q.parts['home-enter'].click(); assert.equal(q.parts.world.hidden, true); q.parts['home-enter'].click(); assert.equal(q.parts.world.hidden, false, 'the second press goes');
  const r = page(); r.home.open(); r.parts['home-clothes'].click(); r.parts['home-place'].click(); assert.deepEqual([r.dressed, r.moved], [1, 1]);
});
test('into the World it goes away, and does not come over it; a body that cannot walk is led to where another one is picked', () => {
  const p = page(); p.home.open(); p.parts['nav-world'].click(); assert.equal(p.on, false); p.home.open(); assert.equal(p.on, false); assert.equal(p.picked, 0);
  const q = page({ walks: false }); q.home.open(); q.parts['nav-world'].click(); assert.equal(q.on, false); assert.equal(q.picked, 1);
});
test('the page: one large button and two small ones, four in the menu, and everything else one press away under Me', () => {
  const html = at('index.html'), part = (from, to) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from))), home = part('<section id="home"', '</section>');
  assert.deepEqual([...home.matchAll(/<button id="([\w-]+)"[^>]*>(?:<svg.*?<\/svg>)?([^<]+)</g)].map((m) => [m[1], m[2]]), [['home-enter', 'Enter the World'], ['home-clothes', 'Clothes'], ['home-place', 'My place']]); assert.equal(home.match(/class="primary"/g).length, 1); assert.doesNotMatch(home, /date/i);
  for (const [, file] of `${at('src/party.js')}${at('src/ui/home.css')}`.matchAll(/\/(ui\/square[\w-]*\.webp)/g)) assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), file);
  assert.deepEqual([...html.matchAll(/<button id="([\w-]+)" class="nav-btn"[^]*?<span>([^<]+)</g)].map((m) => [m[1], m[2]]), [['nav-home', 'Home'], ['nav-world', 'World'], ['nav-dating', 'Chats'], ['nav-me', 'Me']]);
  const me = part('id="me-panel"', '</aside>'); for (const id of ['nav-avatar', 'nav-place', 'nav-talk', 'nav-present', 'me-tonight', 'me-clothes', 'me-profile', 'me-pet', 'me-card', 'me-tour']) assert.match(me, new RegExp(`id="${id}"`));
  for (const [, id] of html.matchAll(/href="#(i-[\w-]+)"/g)) assert.ok(html.includes(`symbol id="${id}"`), id);
  const tabs = part('id="avatar-tabs"', 'id="talk-tabs"'); for (const id of ['nav-character', 'dress-toggle', 'nav-moves', 'nav-photo']) assert.match(tabs, new RegExp(`id="${id}"`));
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
