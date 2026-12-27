// A date for two on two pages, with a delay between them (world/evening.js), and the invitation to it in the chat (dating/talk.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGAIN, EVENINGS, ROUND, STAY, STEPS, createEvening, eveningWords } from '../src/world/evening.js';
import { GOALS } from '../src/world/goals.js';
import { THINGS } from '../src/world/doing.js';
import { askedFor, askedNow, dateNow, datePlan, dayText, invitedHome, invitedTo, planWords } from '../src/dating/talk.js';

function two(delay = 0.2) {
  let t = 0, line = []; const post = (to) => (d) => line.push([t + delay, to, JSON.parse(JSON.stringify(d))]), steps = { a: [], b: [] };
  const a = createEvening({ send: post('b'), first: true, place: 'beach', onStep: (s) => steps.a.push(s) }), b = createEvening({ send: post('a'), first: false, onStep: (s) => steps.b.push(s) });
  return { a, b, steps, run(s, how = {}) { for (let i = 0; i < s * 10; i++) { t += 0.1; const due = line.filter(([at]) => at <= t); line = line.filter(([at]) => at > t); for (const [, to, d] of due) ({ a, b })[to].take(d); a.tick(0.1, { here: true, ...how }); b.tick(0.1, { here: true, ...how }); } } };
}
test('the evening goes on by itself, the same on both pages, and never back', () => {
  const w = two(); assert.equal(w.a.step, 'pickup'); w.a.met(); w.b.met(); w.run(1); assert.equal(w.b.place, 'beach', 'the place of whoever asked'); w.run(ROUND + 1);
  assert.deepEqual([w.a.step, w.b.step], ['way', 'way']); w.a.arrived(); w.run(1); assert.equal(w.b.step, 'there'); w.run(STAY + 5, { busy: true }); assert.equal(w.a.step, 'there', 'not in the middle of a cup'); w.run(1); assert.equal(w.a.step, 'quiet');
  w.run(4000); assert.equal(w.b.step, 'quiet', 'nobody is sent home'); w.b.goodbye(); w.run(1); assert.equal(w.a.step, 'goodbye'); w.a.head(); w.a.met(); w.a.take({ evening: { step: 1, place: 'cafe', rev: 9 } }); w.run(5); assert.equal(w.a.step, 'goodbye');
  assert.deepEqual(w.steps.a, STEPS.slice(1)); assert.deepEqual(w.steps.b, STEPS.slice(1));
});
test('either may change where it goes, both at once too, but not when they are there', () => {
  const w = two(); w.a.met(); w.b.met(); w.run(1); w.b.change('rooftop'); w.run(1); assert.equal(w.a.place, 'rooftop'); w.a.change('cafe'); w.b.change('beach'); w.run(AGAIN + 1); assert.deepEqual([w.a.place, w.b.place], ['cafe', 'cafe']);
  w.a.head(); w.a.arrived(); w.run(1); w.b.change('beach'); w.run(4); assert.deepEqual([w.a.place, w.b.place], ['cafe', 'cafe']);
  for (const bad of [null, 5, { step: 99 }, { step: 'x', place: 'moon', rev: 50 }, { place: 'beach', rev: -1 }]) w.a.take({ evening: bad }); assert.equal(w.a.place, 'cafe'); assert.equal(w.a.step, 'there');
});
test('that the two are together is told once, so that old answers are put aside, and not for an evening that never began', () => {
  let n = 0; const make = () => createEvening({ send() {}, first: true, onBegin: () => n++ });
  const e = make(); assert.equal(n, 0, 'waiting is not together'); e.met(); assert.equal(n, 1); e.head(); e.arrived(); e.quiet(); e.goodbye(); assert.equal(n, 1);
  make().goodbye(); assert.equal(n, 1); make().take({ evening: { step: 2, place: 'cafe', rev: 0 } }); assert.equal(n, 2, 'heard from the other page');
  assert.match(readFileSync(new URL('../src/world/index.js', import.meta.url), 'utf8'), /onBegin: \(\) => go\.begun\?\.\(\)/, 'the World passes it on');
});
test('every place can be driven to, and there is something to do for two', () => { for (const e of Object.values(EVENINGS)) assert.ok(THINGS[GOALS[e.goal].scene], e.goal); });
test('the panel says where one is, and never offers more than three things', () => {
  const w = two(), more = { mine: true, here: true, met: true }, words = (m = {}) => eveningWords(w.a, 'Mei', { ...more, ...m });
  assert.match(words({ here: false, met: false, room: true }).title, /Waiting for Mei/); assert.match(eveningWords(w.b, 'Mei', { here: false, met: false, over: true }).title, /over/);
  w.a.met(); assert.match(words().says, /the sunset at the beach/); assert.equal(words({ choosing: true }).does.length, 3);
  for (const go of ['head', 'arrived', 'quiet', 'goodbye']) { w.a[go](); const d = words(); assert.ok(d.title && d.does.length <= 3, go); }
  assert.match(words().title, /see Mei again/); assert.doesNotMatch(words({ again: 'yes' }).title + words({ again: 'no' }).title, /both/); assert.match(words({ here: false }).title, /again/, 'also when the other one has gone');
});
test('an invitation for now and one for later are read back from the chat, for the same moment everywhere', () => {
  for (const k of Object.keys(EVENINGS)) { assert.deepEqual(askedNow(dateNow('K7P2QX', k)), { code: 'K7P2QX', place: k }); const at = new Date('2026-12-31T18:30:00Z'); for (const o of [330, 0, -480]) { const t = datePlan(at, k, o), r = askedFor(t); assert.equal(+r.at, +at, t); assert.equal(r.place, k); assert.equal(askedNow(t), null); } }
  assert.match(datePlan(new Date('2026-12-31T18:30:00Z'), 'cafe', 330), /on 1 Jan 2027 at 00:00 \(UTC\+05:30\)/);
  const t = dateNow('K7P2QX', 'cafe'); assert.equal(invitedTo(t), null); assert.equal(invitedHome(t), null); assert.equal(askedFor(t), null); for (const x of ['', null, 'Would you go on a date with me?', t.replace('chai', 'beer'), `${t} Or not.`]) assert.equal(askedNow(x), null);
  const now = new Date(2026, 11, 26, 18, 0); assert.match(dayText(new Date(2026, 11, 26, 20, 0), now), /^today at/); assert.match(dayText(new Date(2026, 11, 27, 20, 0), now), /^tomorrow at/); assert.match(planWords({ at: new Date(2026, 11, 26, 20, 0), place: 'cafe' }, now), /today at .*chai at the café/);
});
