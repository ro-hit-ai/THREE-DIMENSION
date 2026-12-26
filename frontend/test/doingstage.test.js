// The coffee on the stage: both at the table, each their own cup, the cups touch at the same moment, and all is put away afterwards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDoing } from '../src/world/doing.js';
import { createDoingStage } from '../src/world/doingStage.js';

const person = () => ({ did: [], cup: null, lean: null, holding: 'rest', setHold(c, o) { this.cup = c; this.meet = o?.meet; }, setLean(v) { this.lean = v; }, play(n) { this.did.push(n); this.holding = n === 'raise' ? 'up' : 'rest'; return Promise.resolve(); } });
function set(scene) {
  const place = new THREE.Group(), all = { me: person(), them: person() }, sits = [], waits = []; let stage; const doing = createDoing({ send() {}, onStep: (w, who) => (w === 'lower' ? stage.lower(who) : stage.step(w, who)), onChange: () => stage.draw(scene) });
  stage = createDoingStage({ doing, ground: () => place, avatars: () => all, first: () => true, sit: (p, n) => sits.push([p && p.seats.length, n]), later: (f, ms) => waits.push([f, ms]) }); doing.at(scene); return { place, all, sits, waits, doing, stage };
}
test('a coffee: the table when both choose, a cup in each hand, and cheers', () => {
  const { place, all, sits, waits, doing, stage } = set('cafe'), them = (d) => doing.take({ doing: { is: 'coffee', ...d } }); doing.ask(); assert.equal(place.children.length, 0); them({ yes: true }); assert.equal(place.children.length, 1); assert.deepEqual(sits, [[2, 0]]); assert.ok(stage.table && !all.me.cup);
  doing.choose('chai'); them({ choice: 'iced' }); assert.ok(all.me.cup && all.them.cup && all.me.cup !== all.them.cup); assert.deepEqual(all.me.meet.toArray(), all.them.meet.toArray());
  doing.sip(); assert.deepEqual(all.me.did, ['sip']); doing.cheers(); doing.tick(7); assert.deepEqual(all.me.did, ['sip', 'raise', 'lower']); doing.cheers(); them({ cheers: true }); assert.equal(waits.length, 2); waits.forEach(([f]) => f()); assert.equal(all.me.did.at(-1), 'toast'); assert.equal(all.them.did.at(-1), 'toast');
  const late = person(); all.them = late; stage.tick(0.1); assert.ok(late.cup, 'another avatar gets the cup too'); doing.stop(); assert.equal(place.children.length, 0); assert.equal(all.me.cup, null); assert.equal(late.cup, null); assert.deepEqual(sits.at(-1), [null, undefined]);
});
test('the sunset: both sit back, and get up again', () => { const { all, doing, stage } = set('beach'); doing.ask(); doing.take({ doing: { is: 'sunset', yes: true } }); assert.ok(all.me.lean && all.them.lean && !stage.table); doing.stop(); assert.equal(all.me.lean, false); });
