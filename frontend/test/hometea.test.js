// Tea at home (home/tea.js): the seats, the cups within reach, the pot, in every flat we have.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCompany } from '../src/home/company.js';
import { PIECES } from '../src/home/pieces.js';
import { corners, firstPlan, putIn, fresh, stand } from '../src/home/plan.js';
import { SAMPLES } from '../src/home/samples.js';
import { TEAS, TEA_CHOICES, createTea, teaSeats } from '../src/home/tea.js';

const FLATS = [{ name: 'the first', plan: firstPlan() }, ...SAMPLES], seatsIn = (plan) => createCompany({ plan, first: true, send() {} }).seats;
const state = (phase, mine = null, theirs = null, me = 1, them = 1) => ({ phase, mine, theirs, full: { me, them }, up: {}, k: 0 });
const shown = (g) => { const all = []; g.traverseVisible((o) => { if (o.isMesh) all.push(o); }); return all; };
const seen = (tea) => { const v = tea.cups.map((c) => c.visible); return [shown(tea.group).length > 0, v[0], v[1]]; };

test('in every flat two sit near each other, each with a cup before the right hand, and the pot is near by', () => {
  for (const { name, plan } of FLATS) {
    const seats = teaSeats(plan, seatsIn(plan)), tea = createTea({ plan, seats }), kind = (s) => plan.pieces.find((p) => p.id === s.piece).kind;
    assert.ok(seats[0] !== seats[1] && seats.every((s) => kind(s) !== 'bed'), name); assert.ok(tea.near, `${name}: the cups can touch`); assert.ok(tea.pot, `${name}: no pot`);
    seats.forEach((s, i) => {
      const [x, y, z] = tea.spots[i], dx = x - s.x, dz = z - s.z, ahead = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw), right = -dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw);
      assert.ok(ahead > 0.3 && ahead < 0.57 && right > -0.12 && right < 0.22, `${name}: ${ahead.toFixed(2)} ahead, ${right.toFixed(2)} to the right`); assert.ok(y - s.high > 0.2 && y - s.high < 0.35, `${name}: ${(y - s.high).toFixed(2)} over the seat`);
    });
    const [a, b] = tea.spots; assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.18, `${name}: the cups stand in each other`); for (const c of tea.spots) if (Math.abs(c[1] - tea.pot.y) < 0.2) assert.ok(Math.hypot(c[0] - tea.pot.x, c[2] - tea.pot.z) > 0.2, `${name}: a cup in the pot`);
    tea.dispose();
  }
});
test('nothing of it stands in a gift or in furniture, also with the tables full of gifts', () => {
  for (const { name, plan } of FLATS) {
    let full = plan; for (let i = 0; i < 4; i++) { const p = fresh('sweets', full, [0, 0]); if (p) full = { ...full, pieces: putIn(full.pieces, p) }; }
    for (const p of [plan, full]) {
      const seats = teaSeats(p, seatsIn(p)), tea = createTea({ plan: p, seats }), small = p.pieces.filter((o) => PIECES[o.kind].on === 'small'), all = [...tea.spots.map((c, i) => [c[0], c[2], c[1], 0.05, i]), ...(tea.pot ? [[tea.pot.x, tea.pot.z, tea.pot.y, 0.11]] : [])];
      for (const [x, z, y, r] of all) for (const o of small) if (Math.abs((o.y ?? 0) - y) < 0.3) assert.ok(Math.hypot(o.x - x, o.z - z) > PIECES[o.kind].size[0] / 2 + r - 0.01, `${name}: in ${o.kind}`);
      tea.spots.forEach(([x, y, z], i) => { // a side table is not in a table one sits at
        if (Math.abs(y - 0.75) < 1e-9) return;
        for (const o of p.pieces) if (['dining', 'desk'].includes(o.kind)) { const b = stand(o), c = Math.cos(b.turn), s = Math.sin(b.turn), dx = x - b.x, dz = z - b.z; assert.ok(Math.abs(dx * c - dz * s) > b.w / 2 || Math.abs(dx * s + dz * c) > b.d / 2, `${name}: side table ${i} in ${o.kind}`); }
      });
      if (tea.pot?.own) for (const o of p.pieces) if (['floor', 'small'].includes(PIECES[o.kind].on) && !(o.y > 0)) for (const [x, z] of corners(stand(o))) assert.ok(Math.hypot(x - tea.pot.x, z - tea.pot.z) > 0.15, `${name}: the pot's table in ${o.kind}`);
      tea.dispose();
    }
  }
});
test('there is a cup for every choice, whole and light enough; it comes when both have chosen, and goes', () => {
  assert.deepEqual(Object.keys(TEAS).sort(), Object.keys(TEA_CHOICES).sort()); const { plan } = FLATS[1], seats = teaSeats(plan, seatsIn(plan));
  for (const a of Object.keys(TEAS)) for (const b of Object.keys(TEAS)) {
    const tea = createTea({ plan, seats }); for (const p of ['none', 'asked', 'asks']) { tea.set(state(p)); assert.deepEqual(seen(tea), [false, false, false], p); }
    tea.set(state('choose', a)); assert.deepEqual(seen(tea), [true, false, false]); tea.set(state('on', a, b)); tea.tick(0.1); assert.deepEqual(seen(tea), [true, true, true]);
    const n = shown(tea.group).reduce((s, o) => s + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0); assert.ok(n < 40000, `${a}, ${b}: ${n} triangles`);
    tea.group.traverse((o) => { const p = o.geometry?.attributes.position.array; if (p) assert.ok(p.every(Number.isFinite), `${a}, ${b}: ${o.name}`); });
    tea.set(state('none')); assert.deepEqual(seen(tea), [false, false, false]); tea.dispose(); let left = 0; tea.group.traverse((o) => { left += o.isMesh ? 1 : 0; }); assert.equal(left, 0);
  }
});
test('the cup before one\'s own seat is one\'s own, and it gets emptier', () => {
  const { plan } = FLATS[1], tea = createTea({ plan, seats: teaSeats(plan, seatsIn(plan)) }), tall = (i) => { let d; tea.cups[i].traverse((o) => { if (o.name === 'drink') d = o; }); d.geometry.computeBoundingBox(); return d.geometry.boundingBox.max.y; };
  tea.set(state('on', 'chai', 'coffee'), true); assert.equal(tea.rims[0].r, TEAS.chai.top); tea.set(state('on', 'chai', 'coffee'), false); assert.equal(tea.rims[0].r, TEAS.coffee.top); assert.equal(tea.rims[1].r, TEAS.chai.top);
  const before = tall(1); tea.set(state('on', 'chai', 'coffee', 0.4, 1), false); for (let i = 0; i < 200; i++) tea.tick(1 / 60); assert.ok(tall(1) < before * 0.8); tea.dispose();
});
test('a flat with fewer than two seats has no tea', () => { const { plan } = FLATS[0]; assert.equal(teaSeats(plan, []), null); assert.equal(teaSeats(plan, seatsIn(plan).slice(0, 1)), null); });
