// The small alert when the page opens (ui/hello.js), with stand-ins for the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) });
const { AFTER, STAYS, helloWords, initHello } = await import('../src/ui/hello.js');

function el() {
  const on = {}, attrs = {};
  return { kids: [], attrs, append(...k) { this.kids.push(...k); }, setAttribute(k, v) { attrs[k] = v; }, addEventListener(t, f) { (on[t] ??= []).push(f); }, fire(t, e = {}) { for (const f of on[t] ?? []) f(e); } };
}
function page({ kept = {}, me = false, friends = false } = {}) {
  const went = [], timers = new Map(); let id = 0;
  const doc = Object.assign(el(), { body: el(), createElement: el });
  const hello = initHello({ go: { friends: () => went.push('friends'), tour: () => went.push('tour') }, me: () => me, friends, doc,
    storage: { getItem: (k) => kept[k] ?? null, setItem(k, v) { kept[k] = v; } }, later: (f, ms) => { timers.set(++id, [f, ms]); return id; }, never: (t) => timers.delete(t) });
  const [open, shut] = hello?.box.kids ?? [];
  return { hello, doc, open, shut, went, kept, timers, /** Lets the one timer end; it must be so long. */ pass(ms) { const [[k, [f, long]]] = timers; assert.equal(long, ms); timers.delete(k); f(); } };
}

test('it comes a moment after the page, says one thing, and goes by itself', () => {
  const p = page(); assert.equal(p.hello.box.hidden, true); p.pass(AFTER); assert.equal(p.hello.box.hidden, false); assert.equal(p.hello.box.attrs.role, 'status');
  p.pass(STAYS); assert.equal(p.hello.box.hidden, true); assert.deepEqual(p.kept, {}, 'going by itself is not a no'); assert.deepEqual(p.went, []);
});
test('it leads to the tour, or to Friends', () => {
  for (const [o, to] of [[{}, 'tour'], [{ kept: { studioWelcomed: 'yes' } }, 'friends'], [{ me: true }, 'friends'], [{ friends: true }, 'friends']]) { const p = page(o); p.pass(AFTER); p.open.fire('click'); assert.deepEqual(p.went, [to]); assert.equal(p.hello.box.hidden, true); assert.equal(p.timers.size, 0); }
});
test('closed with its cross it never comes again', () => { const p = page(); p.pass(AFTER); p.shut.fire('click'); assert.equal(p.hello.box.hidden, true); assert.deepEqual(p.went, []); assert.equal(page({ kept: p.kept }).hello, null); });
test('it waits while somebody is on it', () => { const p = page(); p.pass(AFTER); p.hello.box.fire('pointerenter'); assert.equal(p.timers.size, 0); p.hello.box.fire('pointerleave'); p.pass(STAYS); assert.equal(p.hello.box.hidden, true); });
test('an invited friend without a profile keeps it until they choose', () => { const p = page({ friends: true }); p.pass(AFTER); assert.equal(p.timers.size, 0); assert.equal(p.hello.box.hidden, false); assert.equal(helloWords({ friends: true, me: true }).stays, STAYS); });
test('who uses the menu does not need it, also before it came', () => {
  const p = page(); p.doc.fire('click', { target: { closest: () => null } }); assert.equal(p.timers.size, 1); p.doc.fire('click', { target: { closest: () => ({}) } }); assert.equal(p.timers.size, 0); assert.equal(p.hello.box.hidden, true);
});
test('only a first visit and the friends\' page start at home; nothing else opens by itself', () => {
  const shell = readFileSync(new URL('../src/ui/shell.js', import.meta.url), 'utf8'), forFriends = /^if \(FRIENDS \|\| home\.first\) home\.open\(\);.*$/m;
  assert.match(shell, forFriends); assert.doesNotMatch(shell.replace(forFriends, ''), /^(?:if .*|else )?(?:home\.open|show)\(/m); assert.match(shell, /^initHello\(/m);
});
