// The Photo panel (upload.js) with stand-ins for the page and the backend: one step, and nothing sent without the tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initUploadPanel } from '../src/upload.js';

globalThis.ResizeObserver = class { observe() {} };
URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
function el() {
  const on = {};
  return { hidden: false, disabled: false, checked: false, dataset: {}, style: {}, files: [], classList: { toggle() {}, add() {}, remove() {} }, complete: true, naturalWidth: 0, addEventListener(t, f) { (on[t] ??= []).push(f); }, fire(t, e = {}) { return Promise.all((on[t] ?? []).map((f) => f(e))); },
    append() {}, appendChild() {}, replaceChildren() {}, removeAttribute() {}, decode: () => new Promise(() => {}) };
}
globalThis.document = { createElement: el, createTextNode: () => ({}) };
const photo = () => new File([new Uint8Array(2000)], 'me.jpg', { type: 'image/jpeg' });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const taken = (id = 'a1') => json(201, { id, photo_url: '/p', checks: [] });

function page(...answers) {
  const parts = {}, sent = [], specs = [], $ = (s) => (parts[s] ??= el());
  globalThis.fetch = async (url, o = {}) => { sent.push([o.method ?? 'GET', String(url), o.body?.get?.('consent')]); const a = answers.shift(); if (a instanceof Error) throw a; return typeof a === 'function' ? a() : a; };
  initUploadPanel({ querySelector: $ }, { onSpec: (s) => specs.push(s.id) });
  return { $, sent, specs, pick: (f = photo()) => { $('#photo-input').files = [f]; return $('#photo-input').fire('change'); }, tick(v = true) { $('#consent').checked = v; return $('#consent').fire('change'); }, says: () => $('#upload-status').textContent };
}

test('a photo and then the tick: checked, stored and built without another press', async () => {
  const p = page(taken(), json(200, { spec: {} })); await p.pick(); assert.equal(p.sent.length, 0, 'nothing leaves before the tick'); assert.match(p.says(), /Tick the box/);
  await p.tick(); assert.deepEqual(p.sent.map((s) => s[0]), ['POST', 'POST']); assert.equal(p.sent[0][2], 'true'); assert.deepEqual(p.specs, ['a1']); assert.match(p.says(), /is ready/); assert.equal(p.$('#photo-input').disabled, false);
});
test('the tick first works too; ticking alone sends nothing', async () => { const p = page(taken(), json(200, {})); await p.tick(); assert.equal(p.sent.length, 0); await p.pick(); assert.deepEqual(p.specs, ['a1']); });
test('the next photo needs its own tick once one was stored', async () => { const p = page(taken(), json(200, {}), taken('a2'), json(200, {})); await p.tick(); await p.pick(); await p.pick(); assert.equal(p.sent.length, 2); assert.equal(p.$('#consent').checked, false); await p.tick(); assert.deepEqual(p.specs, ['a1', 'a2']); });
test('a refused photo is not built, and trying the same one again is not offered', async () => { const p = page(json(422, { error: { message: 'No face' }, checks: [{ name: 'face', status: 'fail', message: 'x' }] })); await p.tick(); await p.pick(); assert.equal(p.sent.length, 1); assert.deepEqual(p.specs, []); assert.equal(p.$('#upload-submit').hidden, true); assert.equal(p.$('#checks-box').open, true); assert.equal(p.$('#photo-input').disabled, false); });
test('no backend: Try again sends the same photo', async () => { const p = page(new Error('down'), taken(), json(200, {})); await p.tick(); await p.pick(); assert.equal(p.$('#upload-submit').hidden, false); assert.equal(p.$('#upload-submit').disabled, false); await p.$('#upload-submit').fire('click'); assert.deepEqual(p.specs, ['a1']); });
test('stored but not built: it says so, and Build again builds it', async () => { const p = page(taken(), json(500, { error: { message: 'oops' } }), json(200, {})); await p.tick(); await p.pick(); assert.match(p.says(), /stored, but/); assert.equal(p.$('#build-avatar').hidden, false); assert.equal(p.$('#build-avatar').disabled, false); await p.$('#build-avatar').fire('click'); assert.deepEqual(p.specs, ['a1']); });
test('while it works nothing else is taken', async () => { let go; const p = page(() => new Promise((r) => { go = () => r(taken()); }), json(200, {})); await p.tick(); const first = p.pick(); await Promise.resolve(); assert.equal(p.$('#delete-avatar').disabled, true); assert.equal(p.$('#photo-input').disabled, true); await p.pick(); assert.equal(p.sent.length, 1); go(); await first; assert.deepEqual(p.specs, ['a1']); });
