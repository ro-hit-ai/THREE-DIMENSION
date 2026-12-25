// "Photo to avatar" on the stage (ui/maker.js), with stand-ins for the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) });
const { FIRST, LOOKS, initMaker } = await import('../src/ui/maker.js');

function el() {
  const on = {}, attrs = {}, names = new Set();
  return { kids: [], attrs, style: { setProperty() {} }, classList: { toggle: (n, v) => (v ? names.add(n) : names.delete(n)), has: (n) => names.has(n) }, focus() { this.focused = true; }, append(...k) { this.kids.push(...k); },
    setAttribute(k, v) { attrs[k] = v; }, addEventListener(t, f) { (on[t] ??= []).push(f); }, fire(t, e = {}) { for (const f of on[t] ?? []) f(e); } };
}
function page({ kept = {}, friends = false } = {}) {
  const went = [], timers = new Map(); let id = 0;
  const m = initMaker({ go: { photo: () => went.push('photo'), self: () => went.push('self') }, friends, doc: { body: el(), createElement: el },
    storage: { getItem: (k) => kept[k] ?? null, setItem(k, v) { kept[k] = v; } }, later: (f, ms) => { timers.set(++id, [f, ms]); return id; }, never: (t) => timers.delete(t) });
  return { ...m, went, kept, timers, come() { const [[k, [f, ms]]] = timers; assert.equal(ms, FIRST); timers.delete(k); f(); } };
}

test('the button is there at once, the card a moment later', () => { const p = page(); assert.ok(!p.box.hidden); assert.equal(p.card.hidden, true); p.come(); assert.equal(p.card.hidden, false); assert.deepEqual(p.kept, {}); });
test('two ways to begin, and after one the card does not come by itself', () => {
  for (const [i, to] of [[0, 'photo'], [1, 'self']]) { const p = page(); p.come(); p.ways[i].fire('click'); assert.deepEqual(p.went, [to]); assert.equal(p.card.hidden, true); assert.equal(page({ kept: p.kept }).timers.size, 0); }
});
test('closed, the button stays and goes straight to the photo', () => { const p = page(); p.come(); p.shut.fire('click'); assert.equal(p.card.hidden, true); assert.ok(p.pill.focused); assert.deepEqual(p.went, []); const q = page({ kept: p.kept }); q.pill.fire('click'); assert.deepEqual(q.went, ['photo']); assert.equal(q.card.hidden, true); });
test('Escape closes the card only when it is open', () => { const p = page(); let stopped = 0; const e = { key: 'Escape', preventDefault: () => { stopped++; } }; p.box.fire('keydown', e); assert.equal(stopped, 0); p.come(); p.box.fire('keydown', e); assert.equal(stopped, 1); assert.equal(p.card.hidden, true); });
test('pressing the button before the card came: the card does not come after', () => { const p = page(); p.pill.fire('click'); assert.equal(p.card.hidden, true); assert.equal(p.timers.size, 0); });
test('an invited friend is not sent to photos: one way, and the button goes straight there', () => { const p = page({ friends: true }); assert.equal(p.ways.length, 1); p.pill.fire('click'); assert.deepEqual(p.went, ['self']); });
test('every face is there', () => { for (const l of LOOKS) assert.ok(existsSync(new URL(`../public/ui/${l}.webp`, import.meta.url)), l); });
