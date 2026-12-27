// The coffee on the stage: both at the table, each their own cup, the cups touch at the same moment, and all is put away afterwards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HOLD_MOVES } from '../src/avatar/hold.js';
import { tapAvatar } from '../src/rooms/tap.js';
import { createDoing } from '../src/world/doing.js';
import { createDoingStage } from '../src/world/doingStage.js';

const person = () => ({ did: [], cup: null, lean: null, holding: 'rest', get toTouch() { return this.holding === 'up' ? 0.4 : 1.56; }, setHold(c, o) { this.cup = c; this.meet = o?.meet; }, setLean(v) { this.lean = v; }, play(n, o) { this.did.push(n); this.how = o; this.holding = n === 'raise' ? 'up' : 'rest'; return Promise.resolve(); } });
function set(scene, more = {}) {
  const place = new THREE.Group(), all = { me: person(), them: person() }, sits = [], suns = []; let stage; const doing = createDoing({ send() {}, onStep: (w, who) => (w === 'lower' ? stage.lower(who) : stage.step(w, who)), onChange: () => stage.draw(scene) });
  stage = createDoingStage({ doing, ground: () => place, avatars: () => all, first: () => true, sit: (p, n) => sits.push([p && p.seats.length, n]), sunset: (k) => suns.push(k), ...more }); doing.at(scene); return { place, all, sits, suns, doing, stage };
}
test('a coffee: the table when both choose, a cup in each hand, and cheers', () => {
  const { place, all, sits, doing, stage } = set('cafe'), them = (d) => doing.take({ doing: { is: 'coffee', ...d } }); doing.ask(); assert.equal(place.children.length, 0); them({ yes: true }); assert.equal(place.children.length, 1); assert.deepEqual(sits, [[2, 0]]); assert.ok(stage.on && !all.me.cup);
  doing.choose('chai'); them({ choice: 'iced' }); assert.ok(all.me.cup && all.them.cup && all.me.cup !== all.them.cup); assert.deepEqual(all.me.meet.toArray(), all.them.meet.toArray());
  doing.sip(); assert.deepEqual(all.me.did, ['sip']); doing.cheers(); doing.tick(7); assert.deepEqual(all.me.did, ['sip', 'raise', 'lower']); doing.cheers(); them({ cheers: true }); assert.equal(all.me.did.at(-1), 'toast'); assert.equal(all.them.did.at(-1), 'toast'); assert.ok(all.me.how.touch === all.them.how.touch && all.me.how.touch >= 0.4, 'both touch at the same moment');
  const late = person(); all.them = late; stage.tick(0.1); assert.ok(late.cup, 'another avatar gets the cup too'); doing.stop(); assert.equal(place.children.length, 0); assert.equal(all.me.cup, null); assert.equal(late.cup, null); assert.deepEqual(sits.at(-1), [null, undefined]);
});
test('dinner: something to eat with for both, and a bite instead of a sip', () => {
  const { all, doing, stage } = set('rooftop'), had = {}; for (const w of ['me', 'them']) all[w].setBite = (o, x) => { had[w] = [o, x]; };
  doing.ask(); doing.take({ doing: { is: 'dinner', yes: true } }); doing.choose('dosa'); doing.take({ doing: { is: 'dinner', choice: 'pasta' } }); assert.deepEqual([had.me[0].name, had.them[0].name], ['hand', 'fork']);
  doing.sip(); doing.take({ doing: { is: 'dinner', sip: true } }); doing.cheers(); assert.deepEqual([all.me.did, all.them.did], [['bite', 'raise'], ['bite']]); assert.ok(all.me.cup); doing.stop(); assert.ok(!stage.on);
});
test('what the hands do with a cup goes to the other page with the coffee only, not a second time as a movement', () => {
  const a = { play: async () => {} }, told = []; tapAvatar(a, (kind, d) => told.push(d.name)); for (const n of [...HOLD_MOVES, 'wave']) a.play(n); assert.deepEqual(told, ['wave']);
});
test('the sunset: both sit back, the sun goes down, and it is day again after they get up', () => { const { all, doing, stage, suns } = set('beach'); doing.ask(); doing.take({ doing: { is: 'sunset', yes: true } }); assert.ok(all.me.lean && all.them.lean); const go = (n) => { for (let i = 0; i < n * 10; i++) { doing.tick(0.1); stage.tick(0.1); } }; go(80); assert.equal(suns.at(-1), 1); assert.ok(suns.every((k, i) => !i || k > suns[i - 1])); doing.stop(); assert.equal(all.me.lean, false); go(1); assert.ok(suns.at(-1) > 0 && suns.at(-1) < 1); go(3); assert.equal(suns.at(-1), 0); });
test('get up from the sunset: both leave the loungers; and it is day again also for whoever is left alone', () => {
  const { sits, doing, stage, suns } = set('beach'), go = (n) => { for (let i = 0; i < n * 10; i++) { doing.tick(0.1); stage.tick(0.1); } }; doing.ask(); doing.take({ doing: { is: 'sunset', yes: true } }); go(30); assert.ok(suns.at(-1) > 0.3);
  doing.at(null); stage.draw(null); assert.equal(sits.at(-1)[0], false); go(3); assert.equal(suns.at(-1), 0);
});
test('on a date the stars stay out after the sunset, until they leave', () => {
  const { doing, stage, suns } = set('beach', { stays: () => true }), go = (n) => { for (let i = 0; i < n * 10; i++) { doing.tick(0.1); stage.tick(0.1); } }; assert.equal(stage.dark, false); doing.ask(); doing.take({ doing: { is: 'sunset', yes: true } }); go(80); assert.ok(stage.dark);
  doing.stop(); go(5); assert.equal(suns.at(-1), 1); stage.end(); assert.equal(suns.at(-1), 0); assert.equal(stage.dark, false);
});
