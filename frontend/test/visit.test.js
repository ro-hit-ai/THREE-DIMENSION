// Visiting each other: only with a yes, the guest gets exactly the host's flat, nothing is kept there, a gift stays with the host.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstPlan, readPlan, writePlan } from '../src/home/plan.js';
import fs from 'node:fs';
import { GIFTS } from '../src/home/gifts.js';
import { PIECES } from '../src/home/pieces.js';
import { createVisit, visitWords } from '../src/world/visit.js';

const soon = () => new Promise((r) => setTimeout(r, 0));
function two({ gifts = ['round'], ...more } = {}) {
  const line = [], kept = [], steps = []; let a, b; const mine = { ...firstPlan(), wall: 3, light: 'day' };
  a = createVisit({ send: (d) => { line.push(d); assert.ok(JSON.stringify(d).length <= 4000); b.take(JSON.parse(JSON.stringify(d))); }, own: () => mine, keep: (p) => kept.push(p), gifts: () => gifts, onStep: (...s) => steps.push(s[0]), ...more });
  b = createVisit({ send: (d) => { line.push(d); a.take(JSON.parse(JSON.stringify(d))); }, first: () => false, own: firstPlan, keep: () => assert.fail('a guest keeps nothing'), gifts: () => gifts }); return { a, b, line, kept, steps, mine };
}
test('to my place: nothing is sent before the yes, then the guest stands in the same flat', async () => {
  const { a, b, line, steps, mine } = two(); a.ask('mine'); assert.deepEqual(line, [{ visit: { ask: 'mine' } }]); assert.match(visitWords(b.state, 'Asha').says, /invites you/); b.answer(true); await soon();
  assert.deepEqual([a.state.phase, b.state.phase, a.state.host, b.state.host], ['on', 'on', 'me', 'them']); assert.equal(writePlan(b.state.plan), writePlan(readPlan(mine))); assert.deepEqual(steps, ['on']); b.stop(); assert.equal(a.state.plan, null); assert.equal(b.state.plan, null); assert.equal(steps.at(-1), 'end');
});
test('to yours; not now; both at once', async () => {
  const { a, b, line } = two(); b.ask('yours'); assert.equal(a.state.host, 'me'); a.answer(false); assert.equal(b.can, false); assert.ok(!line.some((d) => 'part' in d.visit)); b.tick(21); assert.ok(b.can); b.ask('yours'); a.answer(true); await soon(); assert.equal(b.state.host, 'them'); assert.equal(b.state.phase, 'on');
  const said = [[], []], c = createVisit({ send: (d) => said[0].push(d), own: firstPlan }), d = createVisit({ send: (x) => said[1].push(x), first: () => false, own: firstPlan }); c.ask('mine'); d.ask('mine'); c.take(said[1][0]); d.take(said[0][0]); assert.deepEqual([c.state.phase, d.state.phase, d.state.host], ['asked', 'asks', 'them'], 'the first one’s invitation counts');
});
test('a gift stays with the host, and only one', async () => {
  const { a, b, kept } = two(); a.ask('mine'); b.answer(true); await soon(); const n = a.state.plan.pieces.length; a.give('round'); assert.equal(kept.length, 0, 'not to oneself'); b.give('sofa'); assert.equal(kept.length, 0, 'only what is a gift'); b.give('round'); b.give('round');
  assert.equal(kept.length, 1); assert.equal(kept[0].pieces.length, n + 1); assert.equal(b.state.plan.pieces.length, n + 1); assert.equal(writePlan(a.state.plan), writePlan(b.state.plan)); assert.equal(b.state.gift, 'round');
});
test('what makes no sense is ignored, and a plan that never comes ends it', async () => {
  const out = [], v = createVisit({ send: (d) => out.push(d), own: firstPlan, gifts: () => ['round'] }), take = (visit) => v.take({ visit }); for (const d of [null, 5, {}, { yes: true }, { ready: true }, { gift: 'round' }, { part: 0, room: {}, pieces: [] }, { ask: 'theirs' }, { put: {} }]) take(d); v.take(null); assert.equal(v.state.phase, 'none');
  v.ask('yours'); take({ yes: true }); take({ part: 0, room: { wall: 99, light: 'x' }, pieces: [{ kind: 'constructor' }, 7, null] }); assert.equal(v.state.plan, null); take({ part: 1, room: {}, pieces: Array(500).fill({ kind: 'sofa', x: 1e9 }) }); assert.deepEqual([v.state.plan.pieces.length, v.state.plan.wall], [0, 0]); take({ put: { kind: 'round' } }); await soon(); v.tick(21); assert.equal(v.state.phase, 'none'); assert.deepEqual(out.at(-1), { visit: { stop: true } });
});
test('the real gifts: all four find the same place in both flats, and the demo people know them', async () => {
  const kinds = Object.values(GIFTS).map((g) => g.kind), py = fs.readFileSync(new URL('../../backend/app/demo.py', import.meta.url), 'utf8'); assert.deepEqual([...py.match(/^GIFTS = \(([^)]+)\)/m)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]), kinds);
  for (const kind of kinds) { assert.ok(Object.hasOwn(PIECES, kind)); const { a, b, kept } = two({ gifts: kinds }); a.ask('mine'); b.answer(true); await soon(); b.give(kind); assert.equal(kept.length, 1, kind); assert.equal(writePlan(a.state.plan), writePlan(b.state.plan), kind); }
});
test('with an invitation from the chat: the door is open, the guest knocks and is in; gone, and back again with the same one', async () => {
  const { a, b, line, kept, steps, mine } = two(); b.come(); b.tick(0.1); assert.deepEqual(line, [{ visit: { come: true } }], 'nobody opens who did not invite'); b.tick(0.1); assert.equal(line.length, 1, 'not in every picture');
  a.host(); assert.deepEqual([a.state.phase, a.state.host], ['open', 'me']); assert.equal(writePlan(a.state.plan), writePlan(readPlan(mine))); assert.equal(line.length, 1, 'nothing is sent before they come'); b.tick(60); await soon();
  assert.deepEqual([a.state.phase, b.state.phase, b.state.host], ['on', 'on', 'them']); assert.deepEqual(steps, ['on']); assert.equal(writePlan(b.state.plan), writePlan(a.state.plan)); b.give('round'); assert.equal(kept.length, 1);
  b.end(); a.alone(); assert.deepEqual([a.state.phase, a.state.gift], ['open', null]); assert.equal(a.state.plan.pieces.length, mine.pieces.length + 1, 'the gift stands there'); b.come(); b.tick(0.1); await soon(); assert.deepEqual([a.state.phase, b.state.phase], ['on', 'on']); assert.equal(writePlan(b.state.plan), writePlan(a.state.plan));
  b.stop(); assert.equal(a.state.phase, 'open'); a.end(); assert.equal(a.state.phase, 'none'); b.come(); b.tick(3); await soon(); assert.equal(b.state.plan, null, 'the door is shut');
});
test('from the car nobody can walk in by knocking', async () => { const { a, b, line } = two(); a.ask('mine'); a.take({ visit: { come: true } }); assert.ok(!line.some((d) => 'part' in d.visit)); b.answer(true); await soon(); const n = line.length; a.take({ visit: { come: true } }); assert.equal(line.length, n); });
