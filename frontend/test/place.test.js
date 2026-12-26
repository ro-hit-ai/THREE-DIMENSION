// One's own place (src/home/, docs/MY_PLACE.md): where furniture may stand, what comes back from the browser's storage, walking and sitting, and what the flat costs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { COVERS, FLOORS, PIECES, WALLS } from '../src/home/pieces.js';
import { KEY, MOST, ROOM, corners, firstPlan, fresh, inside, keepPlan, keptPlan, meets, onWall, putIn, readPlan, rest, settle, stand, takeOut, trouble, turnBy, writePlan } from '../src/home/plan.js';
import { besideSeat, canSit, createFloor, createWalker, seatFor, seatsOf } from '../src/home/walk.js';
import { createFlat } from '../src/home/flat.js';
import { GIFTS } from '../src/home/gifts.js';
import { SAMPLES } from '../src/home/samples.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const whole = (plan) => { for (const p of plan.pieces) assert.equal(trouble(p, plan.pieces), null, `${p.kind} ${p.id}`); };
const store = (first = null) => { const k = first === null ? {} : { [KEY]: first }; return { getItem: (n) => k[n] ?? null, setItem(n, v) { k[n] = v; }, k }; };
const empty = () => ({ v: 1, wall: 0, floor: 0, light: 'day', pieces: [] });

test('every piece says all that is needed, and there are about twenty and more', () => {
  assert.ok(Object.keys(PIECES).length >= 20);
  for (const [k, p] of Object.entries(PIECES)) { assert.ok(p.name && p.group && COVERS[p.cover]?.length && p.size.length === 3 && p.size.every((v) => v > 0), k); assert.ok(p.size[0] < 2 * ROOM.x && p.size[1] < 2 * ROOM.z && (p.from ?? 0) + p.size[2] <= ROOM.high + 1e-9, k); }
});
test('the first room keeps its own rules', () => { const p = firstPlan(); whole(p); assert.equal(readPlan(JSON.parse(JSON.stringify(p))).pieces.length, p.pieces.length); });

test('boxes that touch do not overlap; turned ones are looked at as they stand', () => {
  const box = (x, z, turn = 0, more = {}) => ({ x, z, turn, w: 1, d: 1, low: 0, top: 1, ...more });
  assert.equal(meets(box(0, 0), box(1, 0)), false); assert.equal(meets(box(0, 0), box(0.9, 0)), true); assert.equal(meets(box(0, 0), box(1.1, 0, Math.PI / 4)), true, 'its corner reaches in'); assert.equal(meets(box(0, 0), box(1.1, 1.1, Math.PI / 4)), false, 'only the squares round them overlap');
  assert.equal(meets(box(0, 0), box(0, 0, 0, { low: 1.2, top: 2 })), false, 'one above the other');
});
test('pieces stay in the room, out of each other and off the floor inside the door; rugs go under', () => {
  const sofa = { id: 'a', kind: 'sofa', cover: 0, x: 0, z: 0, turn: 0 }, table = { id: 'b', kind: 'low', cover: 0, x: 0.3, z: 0.2, turn: 0.4 }, rug = { id: 'c', kind: 'rug', cover: 0, x: 0, z: 0, turn: 0 };
  assert.equal(trouble(table, [sofa]), 'a'); assert.equal(trouble(rug, [sofa]), null); assert.equal(trouble(sofa, [rug]), null); assert.equal(trouble({ ...rug, id: 'd', x: 1 }, [rug]), 'c', 'no rug on a rug');
  assert.equal(trouble({ ...sofa, x: 4 }, []), 'wall'); assert.equal(trouble({ id: 'p', kind: 'pouf', cover: 0, x: -4, z: 2, turn: 0 }, []), 'door');
  const q = inside({ ...sofa, x: 99, z: -99, turn: 0.7 }); near(Math.max(...corners(stand(q)).map((c) => c[0])), ROOM.x); near(Math.min(...corners(stand(q)).map((c) => c[1])), -ROOM.z);
  assert.equal(trouble({ id: 'h', kind: 'pendant', cover: 0, x: 0, z: 0, turn: 0 }, [table]), null, 'a lamp hangs over a table');
});
test('put down where there is no room it goes to the nearest free spot, or nowhere', () => {
  const sofa = { id: 'a', kind: 'sofa', cover: 0, x: 0, z: 0, turn: 0 }, p = { id: 'b', kind: 'pouf', cover: 0, x: 0, z: 0.6, turn: 0 }, q = settle(p, [sofa]);
  assert.equal(trouble(q, [sofa]), null); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.3); assert.equal(settle({ ...p, z: 0 }, [sofa], 0.2), null);
});
test('what hangs on a wall keeps off the window, the door, other pictures and tall furniture', () => {
  const pic = (wall, u, y = 1.6, id = 'p') => ({ id, kind: 'picture', cover: 0, wall, u, y }); assert.equal(trouble(pic(0, -1), []), 'wall'); assert.equal(trouble(pic(3, -2), []), 'wall'); assert.equal(trouble(pic(0, 2.8), []), null);
  assert.equal(trouble(pic(1, 0.5), [pic(1, 0, 1.6, 'q')]), 'q'); assert.equal(trouble(pic(1, 0.5), [pic(3, -0.5, 1.6, 'q')]), null, 'the other wall');
  assert.equal(trouble(pic(1, 0), [{ id: 's', kind: 'shelf', cover: 0, x: 4.2, z: 0, turn: -Math.PI / 2 }]), 's'); assert.equal(trouble(pic(1, 0, 1.8), [{ id: 's', kind: 'sideboard', cover: 0, x: 4.15, z: 0, turn: -Math.PI / 2 }]), null, 'over a low one');
  for (const wall of [0, 1, 2, 3]) { const b = stand(pic(wall, 0.7)), on = onWall(b.x, b.z); assert.equal(on.wall, wall); near(on.u, 0.7); }
});
test('new pieces find a place of their own until the room is full; no more than so many', () => {
  const plan = firstPlan(); let n = 0; for (const kind of [...Object.keys(PIECES), ...Object.keys(PIECES), ...Object.keys(PIECES)]) { const p = fresh(kind, plan, [0, 0.5]); if (p) { plan.pieces.push(p); n++; } }
  assert.ok(n > 8, String(n)); assert.ok(plan.pieces.length <= MOST); whole(plan); assert.equal(new Set(plan.pieces.map((p) => p.id)).size, plan.pieces.length); assert.equal(fresh('throne', plan), null); assert.equal(fresh('constructor', empty()), null);
});
test('turning goes on to the next way it fits, and never into something', () => {
  const plan = firstPlan(), bed = plan.pieces.find((p) => p.kind === 'bed'); for (const steps of [1, -1]) { const q = turnBy(bed, plan.pieces, steps); assert.equal(trouble(q, plan.pieces), null); }
  let p = { id: 'x', kind: 'low', cover: 0, x: 0, z: 0, turn: 0 }; for (let i = 0; i < 24; i++) p = turnBy(p, [], 1); near(Math.abs(Math.sin(p.turn / 2)), 0, 1e-6);
  const back = turnBy(turnBy({ ...p, turn: 0 }, [], 1), [], -1); near(back.turn, 0);
});

test('what a guest leaves stands on a table where there is room, else on the floor, and is a piece like any other', () => {
  assert.equal(Object.keys(GIFTS).length, 4); for (const [k, g] of Object.entries(GIFTS)) { assert.ok(g.name && PIECES[g.kind], k); assert.deepEqual([PIECES[g.kind].on, PIECES[g.kind].group], ['small', 'Gifts'], k); }
  const plan = firstPlan(); for (const g of Object.values(GIFTS)) { const p = fresh(g.kind, plan, [2, 1]); assert.ok(p.y > 0.3, `${g.kind}: on a table`); plan.pieces.push(p); } whole(plan); assert.equal(new Set(plan.pieces.slice(-4).map((p) => p.y)).size > 0, true);
  const bare = empty(), p = fresh('flowers', bare, [1, 1]); assert.equal(p.y, 0); assert.equal(trouble(p, []), null);
  for (let n = 0; n < 25; n++) { const q = fresh('sweets', plan, [0, 0]); if (!q) break; plan.pieces.push(q); } whole(plan); assert.ok(plan.pieces.length <= MOST);
});
const table = (more = {}) => ({ id: 't', kind: 'dining', cover: 0, x: 0, z: 0, turn: 0, ...more }), gift = (more = {}) => ({ id: 'g', kind: 'candle', cover: 0, x: 0.4, z: 0, turn: 0, ...more });
test('a small thing takes the height of what is under it, and not half beside a table', () => {
  assert.equal(rest(gift(), [table()]).y, 0.75); assert.equal(rest(gift(), []).y, 0); assert.equal(trouble(gift({ x: 0.8 }), [table()]), 't', 'over the edge'); assert.equal(trouble(gift({ x: 0 }), [table()]), 't', 'the bowl stands there');
  const q = settle(gift({ x: 0.66 }), [table()]); assert.equal(trouble(q, [table()]), null); assert.equal(q.y, 0.75); const on = rest(gift(), [table()]); assert.equal(trouble({ ...gift({ id: 'h', x: 0.45 }), kind: 'cactus' }, [table(), on]), 'g', 'two on one spot');
});
test('a table takes what stands on it along; without it the thing stands on the floor', () => {
  const list = [table(), rest(gift(), [table()])], to = table({ x: 1, z: 0.5, turn: Math.PI / 2 }); assert.equal(trouble(to, list), null); assert.equal(trouble(table({ x: 0.3 }), list), null, 'its own candle is not in the way');
  const [t, g] = putIn(list, to); assert.equal(t, to); near(g.x, 1); near(g.z, 0.1); near(g.turn, Math.PI / 2); assert.equal(trouble(g, [t]), null); assert.equal(rest(g, [t]).y, 0.75);
  const left = takeOut(list, 't'); assert.deepEqual(left.map((p) => [p.id, p.y]), [['g', 0]]); assert.equal(takeOut(list, 'g').length, 1);
});
test('on every table, turned any way, a gift is still there after it was kept and read again', () => {
  for (const kind of Object.keys(PIECES).filter((k) => PIECES[k].top)) for (const g of Object.values(GIFTS)) for (let i = 0; i < 24; i++) {
    const start = { ...empty(), pieces: [{ id: 't', kind, cover: 0, x: 0.1234567, z: -0.2345678, turn: 0 }] }; const one = fresh(g.kind, start); assert.ok(one.y > 0, `${g.kind} on ${kind}`);
    const turned = putIn([...start.pieces, one], { ...start.pieces[0], x: 0.7654321, turn: (i * Math.PI) / 12 - Math.PI }), read = readPlan(JSON.parse(writePlan({ ...start, pieces: turned }))); assert.equal(read.pieces.length, 2, `${g.kind} on ${kind}, ${i}`); assert.equal(read.pieces[1].y, one.y);
  }
});
test('kept in any order, the tables are read first; a strange height is put right', () => {
  const p = readPlan({ pieces: [rest(gift(), [table()]), table()] }); assert.deepEqual(p.pieces.map((q) => [q.id, q.y]), [['t', undefined], ['g', 0.75]]); assert.equal(writePlan(readPlan(JSON.parse(writePlan(p)))), writePlan(p)); assert.equal(readPlan({ pieces: [gift({ y: 9 })] }).pieces[0].y, 0);
});

test('kept and read again it is the same, and small enough to be sent one day', () => {
  const s = store(), plan = firstPlan(); plan.wall = 3; plan.light = 'day'; assert.equal(keepPlan(s, plan), true); const again = keptPlan(s);
  assert.deepEqual([again.wall, again.light, again.pieces.length], [3, 'day', plan.pieces.length]); again.pieces.forEach((p, i) => { assert.equal(p.kind, plan.pieces[i].kind); for (const k of ['x', 'z', 'turn', 'u', 'y']) if (k in p) near(p[k], plan.pieces[i][k], 0.03); });
  assert.equal(writePlan(readPlan(JSON.parse(writePlan(again)))), writePlan(again), 'it does not creep'); assert.ok(writePlan(plan).length < 4000);
  const full = keepPlan({ setItem() { throw new Error('full'); } }, plan); assert.equal(full, false); assert.equal(keptPlan({ getItem() { throw new Error('no'); } }).pieces.length, plan.pieces.length);
});
test('an emptied room stays empty', () => { const s = store(); keepPlan(s, empty()); assert.equal(keptPlan(s).pieces.length, 0); });
test('damaged or strange data still gives a flat one can live in', () => {
  for (const bad of ['', '{', 'null', '5', '[]', '"x"', '{"pieces":7}']) whole(keptPlan(store(bad)));
  const mess = { wall: 99, floor: -1, light: 'disco', extra: 1, pieces: [null, 3, 'sofa', { kind: 'sofa' }, { kind: '__proto__', x: 0, z: 0, turn: 0 }, { kind: 'toString', x: 0, z: 0, turn: 0 }, { kind: 'bed', x: NaN, z: 0, turn: 0 }, { kind: 'bed', x: '1', z: 0, turn: 0 }, { kind: 'picture', wall: 7, u: 0, y: 1 }, { kind: 'picture', wall: 0, u: 0, y: 1.5 },
    { id: 'one', kind: 'sofa', cover: 77, x: 0, z: 0, turn: 0 }, { id: 'one', kind: 'pouf', cover: 1, x: 2.4, z: 0, turn: 0 }, { id: '<b>', kind: 'round', cover: 1.5, x: -2.4, z: 0, turn: 0 }, { id: 'two', kind: 'chair', x: 0, z: 0, turn: 0 }] };
  const p = readPlan(mess); whole(p); assert.deepEqual(p.pieces.map((q) => [q.kind, q.cover]), [['sofa', 0], ['pouf', 1], ['round', 0]]); assert.deepEqual([p.wall, p.floor, p.light, 'extra' in p], [0, 0, 'evening', false]); assert.equal(new Set(p.pieces.map((q) => q.id)).size, 3); assert.ok(p.pieces.every((q) => /^\w+$/.test(q.id)));
  assert.ok(readPlan({ pieces: Array.from({ length: 5000 }, (_, i) => ({ kind: 'pouf', x: (i % 14) * 0.6 - 4, z: Math.floor(i / 14) * 0.6 - 2.8, turn: 0 })) }).pieces.length <= MOST);
});

test('the furnished flats keep the rules; one can walk to every free spot in them and sit down on every seat', () => {
  assert.equal(SAMPLES.length, 5); assert.equal(new Set(SAMPLES.map((s) => `${s.plan.wall} ${s.plan.floor} ${s.plan.light}`)).size, 5, 'no two alike');
  const text = fs.readFileSync(new URL('../src/home/samples.js', import.meta.url), 'utf8'), written = [...text.matchAll(/\['(\w+)', \d/g)].length; assert.equal(SAMPLES.reduce((n, s) => n + s.plan.pieces.length, 0), written, 'none was left out');
  for (const { name, plan } of SAMPLES) {
    whole(plan); assert.ok(name && plan.pieces.length < MOST - 8, `${name}: room for gifts`); assert.equal(writePlan(readPlan(JSON.parse(writePlan(plan)))), writePlan(plan), name); assert.ok(plan.pieces.some((p) => p.y > 0 && PIECES[p.kind].on === 'small'), name);
    const floor = createFloor(plan), seats = seatsOf(plan); assert.ok(seats.length >= 5, name); for (const s of seats) assert.ok(canSit(floor, s), `${name}: ${s.id}`);
    for (let x = -4.1; x <= 4.1; x += 0.4) for (let z = -2.8; z <= 2.8; z += 0.4) if (floor.free(x, z)) { const end = floor.way([-3.7, 1.6], [x, z]).at(-1); assert.ok(end && Math.hypot(end[0] - x, end[1] - z) < 0.05, `${name}: no way to ${x.toFixed(1)}, ${z.toFixed(1)}`); }
    for (const g of Object.values(GIFTS)) assert.ok(fresh(g.kind, plan, [0, 0]).y > 0, `${name}: a table with room for ${g.kind}`);
  }
});
test('one walks round the furniture, to the nearest spot when the goal is taken', () => {
  const plan = firstPlan(), floor = createFloor(plan), w = createWalker({ x: 0.15, z: 1.1, yaw: 0 }); w.settle(plan);
  for (const [x, z] of [[-3.9, -2.8], [4.1, 0.2], [-1.3, -1], [3.9, 2.9], [-3.9, 2.8], [2.45, 1.55], [9, -9], [0, 0]]) {
    w.go(x, z); let n = 0; while (w.going && n++ < 1500) { w.tick(1 / 60); assert.ok(floor.free(w.me.x, w.me.z, 0.19), `in something at ${w.me.x.toFixed(2)}, ${w.me.z.toFixed(2)} on the way to ${x}, ${z}`); } assert.equal(w.going, false); if (floor.free(x, z)) assert.ok(Math.hypot(w.me.x - x, w.me.z - z) < 0.05, `${x}, ${z}`);
  }
});
test('with the keys one slides along things and never into them', () => {
  const plan = firstPlan(), floor = createFloor(plan), w = createWalker({ x: 0.15, z: 1.1, yaw: 0 }); w.settle(plan);
  for (let i = 0; i < 2400; i++) { const a = Math.floor(i / 90) * 2.4; w.tick(1 / 60, [Math.sin(a), Math.cos(a)]); assert.ok(floor.free(w.me.x, w.me.z), `${w.me.x}, ${w.me.z}`); }
});
test('one sits down on every seat one can get to, and stands up again', () => {
  const plan = firstPlan(), floor = createFloor(plan), seats = seatsOf(plan), can = seats.filter((s) => canSit(floor, s)); assert.ok(can.length >= seats.length - 1, `${can.length} of ${seats.length}`);
  for (const s of can) { const w = createWalker({ x: 0.15, z: 1.1, yaw: 0 }); w.settle(plan); w.sit(s); for (let i = 0; i < 1200 && !w.seated; i++) w.tick(1 / 60); assert.equal(w.seated?.id, s.id); for (let i = 0; i < 90; i++) w.tick(1 / 60); near(w.me.x, s.x, 0.01); near(w.me.z, s.z, 0.01); near(Math.sin(w.me.yaw - s.yaw), 0, 0.02); w.stand(); for (let i = 0; i < 200; i++) w.tick(1 / 60); assert.equal(w.seated, null); assert.ok(floor.free(w.me.x, w.me.z, 0.19)); assert.ok(Math.hypot(...besideSeat(floor, s).map((v, k) => v - [w.me.x, w.me.z][k])) < 0.05); }
  const sofa = plan.pieces.find((p) => p.kind === 'sofa'); assert.equal(seatFor(plan, floor, sofa.id, -2.2, -2.2).id, `${sofa.id}.0`); assert.equal(seatFor(plan, floor, 'f0', 0, 0), null, 'not on a rug');
});
test('the seat is moved or taken away while one sits on it', () => {
  const plan = firstPlan(), w = createWalker(); w.settle(plan); const s = seatsOf(plan).find((q) => q.id === 'f3.0'); w.sit(s); for (let i = 0; i < 1200 && !w.seated; i++) w.tick(1 / 60); assert.ok(w.seated);
  const moved = { ...plan, pieces: plan.pieces.map((p) => (p.id === 'f3' ? { ...p, x: 0, z: 1.6 } : p)) }; w.settle(moved); assert.ok(w.seated); near(w.me.x, seatsOf(moved).find((q) => q.id === 'f3.0').x);
  const gone = { ...plan, pieces: plan.pieces.filter((p) => p.id !== 'f3') }; w.settle(gone); assert.equal(w.seated, null); assert.ok(w.floor.free(w.me.x, w.me.z));
});

const meshes = (g) => { const all = []; g.traverse((o) => { if (o.geometry) all.push(o); }); return all; }, triangles = (all) => all.reduce((n, o) => n + (o.isPoints ? 0 : (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3), 0);
for (const light of ['evening', 'day']) test(`the flat by ${light}: light enough for an ordinary laptop, no lamps to draw, and gone completely afterwards`, () => {
  let plan = { ...firstPlan(), light }; const flat = createFlat(() => plan), all = meshes(flat.group); assert.ok(triangles(all) < 140000, `${triangles(all)} triangles`); assert.ok(all.length < 90, `${all.length} meshes`);
  flat.group.traverse((o) => assert.ok(!o.isLight)); for (const m of all) for (const name of ['position', 'color', 'normal']) { const a = m.geometry.attributes[name]; if (a) assert.ok(a.array.every(Number.isFinite), `${m.name} ${name}`); }
  const things = new Set(); const watch = () => { for (const o of meshes(flat.group)) for (const x of [o.geometry, o.material, o.material.map]) if (x) things.add(x); }; watch(); const gone = new Set(); const listen = () => { for (const x of things) x.addEventListener('dispose', () => gone.add(x)); }; listen();
  plan = { ...plan, wall: 4, floor: 2 }; flat.build(); watch(); listen(); flat.drop('f1'); const scene = new THREE.Scene(); scene.add(flat.group); flat.dispose(); assert.equal(gone.size, things.size); assert.equal(scene.children.length, 0);
});
test('every piece can be built in every cover, stands where the plan says and is no larger than it says', () => {
  const plan = empty(), flat = createFlat(() => plan), box = new THREE.Box3();
  for (const [kind, k] of Object.entries(PIECES)) for (let cover = 0; cover < COVERS[k.cover].length; cover++) {
    const p = k.on === 'wall' ? { id: 'x', kind, cover, wall: 1, u: 0.5, y: 1.5 } : { id: 'x', kind, cover, x: 0.4, z: -0.3, turn: Math.PI / 2 }, b = flat.put(p), at = stand(p), things = b.group.getObjectByName('things'); b.group.updateMatrixWorld(true); box.setFromObject(things);
    assert.equal(things.geometry.attributes.stuff.count, things.geometry.attributes.position.count); assert.ok(box.min.y > at.low - 0.06 && box.max.y < at.top + 0.16, `${kind}: ${box.min.y.toFixed(2)} to ${box.max.y.toFixed(2)}, it says ${at.low} to ${at.top}`); // a cushion or a twig may stand out a little
    assert.ok(box.min.x > at.x - at.d / 2 - 0.09 && box.max.x < at.x + at.d / 2 + 0.09 && box.min.z > at.z - at.w / 2 - 0.09 && box.max.z < at.z + at.w / 2 + 0.09, `${kind}: ${JSON.stringify(box)} of ${JSON.stringify(at)}`);
    assert.ok(triangles(meshes(b.group)) < 16000, `${kind}: ${triangles(meshes(b.group))}`);
  }
  flat.dispose();
});
test('walls one looks at from behind are left out, with what hangs on them', () => {
  const plan = firstPlan(), flat = createFlat(() => plan), camera = new THREE.PerspectiveCamera(), look = (x, y, z) => { camera.position.set(x, y, z); camera.updateMatrixWorld(); flat.update(0.1, camera); return [0, 1, 2, 3].map((i) => flat.group.getObjectByName(`wall${i}`).visible); };
  assert.deepEqual(look(0, 1.5, 0), [true, true, true, true]); assert.equal(flat.pieces.get('w0').group.visible, true); assert.deepEqual(look(0, 5, 6), [true, true, false, true]); assert.equal(flat.pieces.get('f16').group.visible, false, 'the hanging lamp, from above');
  assert.deepEqual(look(-6, 1.5, 0), [true, true, true, false]); assert.equal(flat.pieces.get('w0').group.visible, false); flat.group.position.set(-3, 0, 0); assert.deepEqual(look(-6, 1.5, 0), [true, true, true, true], 'the flat has moved under the one who walks'); flat.dispose();
});
test('nothing of it is sent, and nothing is loaded from elsewhere', () => {
  for (const f of fs.readdirSync(new URL('../src/home/', import.meta.url))) assert.doesNotMatch(fs.readFileSync(new URL(`../src/home/${f}`, import.meta.url), 'utf8'), /fetch\(|XMLHttp|WebSocket|https?:\/\//, f);
  assert.equal(WALLS.length >= 4 && FLOORS.length >= 4, true);
});
