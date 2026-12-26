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
function page({ walks = true } = {}) {
  const parts = {}, told = [], body = el(), on = [];
  for (const id of ['home', 'home-date', 'nav-home', 'nav-world', 'nav-character', 'world']) parts[id] = el();
  parts['nav-world'].addEventListener('click', () => { if (walks) parts.world.hidden = false; }); let picked = 0; parts['nav-character'].addEventListener('click', () => picked++);
  const doc = { body, getElementById: (id) => parts[id] ?? null, addEventListener: (t, f) => on.push(f), dispatchEvent(e) { told.push(e.detail); body.classList.toggle('at-tonight', e.detail); on.forEach((f) => f(e)); } }; // the class is what dating/tonight.js does
  let closed = 0; const home = initHome({ doc, closePanels: () => closed++ });
  return { parts, told, home, body, doc, get on() { return !parts.home.hidden; }, get closed() { return closed; }, get picked() { return picked; }, get current() { return parts['nav-home'].attrs['aria-current']; } };
}

test('the first screen closes what is open and marks its button', () => {
  const p = page(); p.home.open(); p.home.open(); assert.equal(p.on, true); assert.equal(p.current, 'page'); assert.equal(p.closed, 2); assert.deepEqual(p.told, []);
  p.home.close(); assert.equal(p.on, false); assert.equal(p.current, undefined); assert.deepEqual(p.told, []);
});
test('its one button opens the person of tonight; Tonight in the menu leads back, and going elsewhere ends it', () => {
  const p = page(); p.home.open(); p.parts['home-date'].click(); assert.equal(p.on, false); assert.deepEqual(p.told, [true]); assert.equal(p.current, 'page', 'still Tonight');
  p.parts['nav-home'].click(); assert.equal(p.on, true); assert.deepEqual(p.told, [true, false]);
  p.parts['home-date'].click(); p.home.close(); assert.deepEqual(p.told, [true, false, true, false]); assert.equal(p.current, undefined);
  p.parts['home-date'].click(); p.doc.dispatchEvent(new CustomEvent('tonight', { detail: false })); assert.equal(p.current, undefined, 'they went out');
});
test('into the World it goes away, and does not come over it; a body that cannot walk is led to where another one is picked', () => {
  const p = page(); p.home.open(); p.parts['nav-world'].click(); assert.equal(p.on, false); p.home.open(); assert.equal(p.on, false); assert.equal(p.picked, 0);
  const q = page({ walks: false }); q.home.open(); q.parts['nav-world'].click(); assert.equal(q.on, false); assert.equal(q.picked, 1);
});
test('the page: the line, one button, four in the menu, and everything else one press away under Me', () => {
  const html = at('index.html'), part = (from, to) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from))), home = part('<section id="home"', '</section>');
  assert.match(home, /Go on the date before you meet\./); assert.match(home, /Meet as avatars\. Take a drive, share a chai, watch the sunset\. Show your face when you’re ready\./); assert.equal(home.match(/<button/g).length, 1); assert.match(home, /Go on a date tonight/);
  for (const [, file] of home.matchAll(/\/(ui\/[\w-]+\.webp)/g)) assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), file);
  assert.deepEqual([...html.matchAll(/<button id="([\w-]+)" class="nav-btn"[^]*?<span>([^<]+)</g)].map((m) => [m[1], m[2]]), [['nav-home', 'Tonight'], ['nav-dating', 'Chats'], ['nav-place', 'My place'], ['nav-me', 'Me']]);
  const me = part('id="me-panel"', '</aside>'); for (const id of ['nav-avatar', 'nav-world', 'nav-talk', 'nav-present', 'me-clothes', 'me-profile', 'me-pet', 'me-card', 'me-tour']) assert.match(me, new RegExp(`id="${id}"`));
  for (const [, id] of html.matchAll(/href="#(i-[\w-]+)"/g)) assert.ok(html.includes(`symbol id="${id}"`), id);
  const tabs = part('id="avatar-tabs"', 'id="talk-tabs"'); for (const id of ['nav-character', 'dress-toggle', 'nav-moves', 'nav-photo']) assert.match(tabs, new RegExp(`id="${id}"`));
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

test('the stage is not drawn while the first screen or Tonight hides it, and is while the profile\'s questions show it', async () => {
  const { coversStage } = await import('../src/ui/home.js'), body = (...c) => ({ classList: { contains: (x) => c.includes(x) } });
  assert.deepEqual([body(), body('at-home'), body('at-tonight'), body('at-tonight', 'dating-full'), body('in-world')].map(coversStage), [false, true, true, false, false]);
});
