// Meet Your Future Self (docs/FUTURE_SELF.md): where the portal goes, what the older one asks, walking, the older one's look, and the picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ELDER, MISSIONS, NEAR, PLACES, PLATE, PORTAL, SPOTS, createVisit, greeting, pickVisit, spotsOf } from '../src/wonders/future/mission.js';
import { olderKey, olderSpec } from '../src/wonders/future/older.js';
import { futurePlace } from '../src/wonders/future/place.js';
import { createRoam } from '../src/wonders/future/roam.js';
import { seeded } from '../src/places/kit.js';

/** Walks to where the visit wants one, as the button "Walk to..." does, and presses Next whenever someone talks. */
function play(v, w, most = 400) {
  const seen = [v.phase]; for (let t = 0; t < most && v.phase !== 'done'; t += 1 / 30) { if (v.phase === 'talk' || v.phase === 'part') v.next(); else if (v.goal && !w.to) w.go(...v.goal); w.tick(1 / 30); v.tick(1 / 30, w.x, w.z); if (seen.at(-1) !== v.phase) seen.push(v.phase); } return seen;
}

test('every visit goes somewhere of the future, with a mission, and its things lie apart, on the floor, away from the portal and the older one', () => {
  const places = new Set(), missions = new Set();
  for (let seed = 1; seed < 300; seed++) {
    const v = pickVisit(seed); places.add(v.place.id); missions.add(v.mission.id); assert.equal(v.things.length, SPOTS); assert.ok(v.place.year > 2026);
    for (const t of v.things) { const [x, z] = t.at; assert.ok(Math.hypot(x, z) <= PLATE - 1, `${seed}: ${t.at}`); assert.ok(Math.hypot(x - PORTAL[0], z - PORTAL[1]) > 2.5); assert.ok(Math.hypot(x - ELDER[0], z - ELDER[1]) > 2.3); for (const u of v.things) if (u !== t) assert.ok(Math.hypot(u.at[0] - x, u.at[1] - z) > 2.9); }
  }
  assert.equal(places.size, PLACES.length, 'chance reaches every place'); assert.equal(missions.size, MISSIONS.length, 'and every mission');
  assert.deepEqual(pickVisit(42).things.map((t) => t.at), pickVisit(42).things.map((t) => t.at), 'the same seed, the same visit'); assert.equal(spotsOf(seeded(3)).length, SPOTS);
});

test('a visit: arrive, meet the older one, hear them, find everything, bring it back, hear them again, and go home through the portal', () => {
  const heard = [], found = [], phases = [], v = createVisit(pickVisit(7), { heard: (l) => heard.push(l), found: (t) => found.push(t.name), phase: (p) => phases.push(p) }), w = createRoam({ radius: PLATE, at: [PORTAL[0], PORTAL[1] - 0.2] });
  const seen = play(v, w); assert.deepEqual(seen, ['arrive', 'meet', 'talk', 'search', 'bring', 'part', 'home', 'done']); assert.deepEqual(phases, seen.slice(1));
  assert.equal(found.length, SPOTS); assert.equal(v.left, 0); assert.ok(heard.includes(v.mission.ask)); assert.ok(heard.includes(v.mission.end)); assert.match(heard[1], new RegExp(String(v.place.year)));
});

test('nothing is found before the older one has asked, and something is found only when one stands at it', () => {
  const v = createVisit(pickVisit(11)), [t] = v.things; for (let i = 0; i < 120; i++) v.tick(1 / 30, ...t.at); assert.equal(v.phase, 'meet'); assert.equal(t.taken, false);
  v.tick(0.01, ELDER[0], ELDER[1] + 1); assert.equal(v.phase, 'talk'); while (v.phase === 'talk') v.next(); assert.equal(v.phase, 'search');
  v.tick(0.01, t.at[0] + NEAR + 0.1, t.at[1]); assert.equal(t.taken, false); v.tick(0.01, t.at[0] + NEAR - 0.1, t.at[1]); assert.equal(t.taken, true); assert.equal(v.left, SPOTS - 1); assert.deepEqual(v.goal, v.things.find((x) => !x.taken).at);
  for (const l of greeting(PLACES[0], 2026)) assert.ok(l.length < 140, 'a line fits on a phone'); assert.match(greeting(PLACES[0], 2026)[1], /64 years/);
});

test('walking: with the keys, to a tap, never off the floor, never through the older one, and never past where one was sent', () => {
  const w = createRoam({ radius: 5, at: [0, 3], rocks: [[0, 0, 1]] }), run = (s, push = null) => { for (let t = 0; t < s; t += 1 / 60) w.tick(1 / 60, push); };
  run(2, [1, 0]); assert.ok(w.x > 2 && w.speed > 1.5); assert.ok(Math.abs(Math.sin(w.yaw) - 1) < 0.05, 'turned to where it goes'); run(10, [1, 0]); assert.ok(Math.hypot(w.x, w.z) <= 5 + 1e-9); run(1); assert.equal(w.speed, 0);
  w.go(-3, 3); run(12); assert.ok(Math.hypot(w.x + 3, w.z - 3) < 1e-6); assert.equal(w.to, null); assert.equal(w.speed, 0);
  w.go(3, -3); for (let t = 0; t < 10; t += 1 / 60) { w.tick(1 / 60); assert.ok(Math.hypot(w.x, w.z) >= 1 - 1e-9, 'never through the middle'); } assert.ok(Math.hypot(w.x - 3, w.z + 3) < 0.1, 'but round it, and there'); w.go(40, 0); run(10); assert.ok(Math.hypot(w.x, w.z) <= 5 + 1e-9); w.go(0, -2); run(0.2); run(0.1, [0, 1]); assert.equal(w.to, null, 'one\'s own step ends it');
});

test('the older one is oneself: the same face and clothes, grey hair, a little less tall; only a changed spec builds them again', () => {
  const spec = { hair_color: '#2b1f1a', height: 1, skin_tone: '#e0b08c', face_ratio: 0.8 }, old = olderSpec(spec, 64), grey = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.min(r, g, b); };
  assert.equal(old.skin_tone, spec.skin_tone); assert.equal(old.face_ratio, spec.face_ratio); assert.ok(grey(old.hair_color) > 140, old.hair_color); assert.ok(old.height < 1 && old.height > 0.95); assert.equal(spec.hair_color, '#2b1f1a', 'one\'s own stays as it is');
  assert.ok(grey(olderSpec(spec, 10).hair_color) < grey(old.hair_color), 'fewer years, less grey'); assert.deepEqual(olderSpec({}, 50), {}); assert.equal(olderSpec({ hair_color: 'blue' }).hair_color, 'blue');
  assert.equal(olderKey('male', old, null), olderKey('male', { ...old }, null)); assert.notEqual(olderKey('male', old, null), olderKey('female', old, null));
});

test('the picture: each place is built, its things go when found and lamps light, the portal opens, and nothing is left behind', () => {
  for (const [i, place] of PLACES.entries()) {
    const visit = { ...pickVisit(5), place, mission: MISSIONS[i % MISSIONS.length] }, p = futurePlace({ visit }), scene = new THREE.Scene(); scene.add(p.group); let n = 0; p.group.traverse((x) => { if (x.geometry) n += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3; }); assert.ok(n < 120000, `${place.id}: ${n}`);
    p.goal(visit.things[0].at); p.portal(0); for (let t = 0; t < 3; t += 0.05) p.update(0.05); assert.ok(p.group.getObjectByName('portal face').material.uniforms.open.value < 0.05); assert.ok(p.where(0).distanceTo(new THREE.Vector3(visit.things[0].at[0], 1.05, visit.things[0].at[1])) < 0.2);
    visit.things[0].taken = true; p.portal(1); for (let t = 0; t < 3; t += 0.05) p.update(0.05); assert.ok(p.group.getObjectByName('portal face').material.uniforms.open.value > 0.95); p.follow(2, 3); assert.equal(p.group.getObjectByName('shadow').position.x, 2);
    const gone = new Set(), all = new Set(); p.group.traverse((x) => { if (x.geometry && !x.isSprite) { all.add(x.geometry); x.geometry.addEventListener('dispose', () => gone.add(x.geometry)); } }); p.dispose(); assert.equal(gone.size, all.size, place.id); assert.equal(scene.children.length, 0);
  }
});
