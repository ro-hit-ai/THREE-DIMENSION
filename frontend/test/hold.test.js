// A cup in the hand (avatar/hold.js), sitting back at the sea (avatar/lean.js) and the arm that finds its place on every body (avatar/arm.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MOMENTS } from '../src/avatar/hold.js';
import { createAvatar, createStyledAvatar } from '../src/avatar/index.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { normalizeSpec } from '../src/avatar/spec.js';

const load = async (kind) => { const b = fs.readFileSync(new URL(`../public/models/${kind}/${kind}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')).scene; };
const MAKE = {
  man: async (o) => createAvatar(buildMaleRig({ model: await load('male08') }, { spec: normalizeSpec({ sex: 'male', ...o }) })), woman: async (o) => createAvatar(buildFemaleRig({ model: await load('female01') }, { spec: normalizeSpec({ sex: 'female', ...o }) })),
  drawn: async (o) => createStyledAvatar(normalizeSpec({ ...o })), figure: async () => createAvatar(),
};
const ALL = [['man', {}], ['man', { height: 1.15 }], ['man', { height: 0.85 }], ['woman', {}], ['woman', { height: 1.15 }], ['woman', { height: 0.85 }], ['drawn', {}], ['figure', {}]];
const SEAT = 0.46, TABLE = 0.7, R = 0.038, at = (o, x = 0, y = 0, z = 0) => o.localToWorld(new THREE.Vector3(x, y, z));
const lips = (a) => { const o = a.object3d, u = o.getObjectByName('Bip01_MUpperLip'), l = o.getObjectByName('Bip01_MBottomLip'); return u ? at(u).lerp(at(l), 0.5) : null; };
function cup() { const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.075, 16)), ear = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.006)); body.position.x = 0.055; ear.position.x = 0.012; g.add(body, ear); return g; } // its handle at the origin
/** Someone at (0, 0), or on the other side of the table, with a cup before the right hand. */
function sits(scene, a, x = 0, z = 0, yaw = 0, meet = null) {
  scene.add(a.object3d); a.object3d.position.set(x, 0, z); a.object3d.rotation.y = yaw; a.setSit(SEAT, null, true); const c = cup(), ahead = 0.41, side = -0.1;
  c.position.set(x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, TABLE + 0.0375, z + Math.cos(yaw) * ahead - Math.sin(yaw) * side); c.rotation.y = yaw - 0.4; scene.add(c); a.setHold(c, { meet }); return c;
}
const tilt = (c) => new THREE.Vector3(0, 1, 0).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())).angleTo(new THREE.Vector3(0, 1, 0));
const run = (all, s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { for (const a of all) a.update(1 / 60); each?.(i / 60); } };

test('a sip: on every body the rim comes to the lips, upright on the way, never through the table, without a jump, and back to its place', async () => {
  for (const [kind, o] of ALL) {
    const a = await MAKE[kind](o), scene = new THREE.Scene(), c = sits(scene, a), who = `${kind} ${JSON.stringify(o)}`; run([a], 1); scene.updateMatrixWorld(true);
    const home = c.position.clone(), turn = c.quaternion.clone(); let was = at(c), near = 9, most = 0, done = false, high = 0; a.play('sip').then(() => { done = true; });
    run([a], 3.4, (t) => {
      scene.updateMatrixWorld(true); const now = at(c); assert.ok(now.distanceTo(was) < 0.035, `${who}: jumps ${now.distanceTo(was).toFixed(3)} at ${t.toFixed(2)}`); was = now; high = Math.max(high, now.y); assert.ok(now.y >= home.y - 0.002, `${who}: into the table`);
      const drinking = t > MOMENTS.sip - 0.5 && t < MOMENTS.sip + 0.6; if (!drinking) assert.ok(tilt(c) < 0.12, `${who}: spills at ${t.toFixed(2)}`); most = Math.max(most, tilt(c));
      const m = lips(a); if (m) { const mid = at(c, 0.055, 0.0375, 0), d = Math.abs(mid.distanceTo(m) - R); if (Math.abs(t - MOMENTS.sip) < 0.1) near = Math.min(near, d); }
    });
    await null; assert.ok(done, `${who}: does not end`); assert.ok(c.position.distanceTo(home) < 1e-6 && Math.abs(c.quaternion.dot(turn)) > 1 - 1e-9, `${who}: elsewhere`);
    assert.ok(most > 0.35 && most < 0.9 && high > home.y + 0.2, `${who}: ${most.toFixed(2)} ${high.toFixed(2)}`); if (lips(a)) assert.ok(near < 0.012, `${who}: ${near.toFixed(3)} m from the lips`);
  }
});
test('the fingers are at the handle as long as the cup is in the hand', async () => {
  for (const kind of ['man', 'woman']) for (const height of [0.85, 1, 1.15]) {
    const a = await MAKE[kind]({ height }), scene = new THREE.Scene(), c = sits(scene, a), y = c.position.y; run([a], 1); a.play('raise'); let worst = 0;
    run([a], 2.5, () => { scene.updateMatrixWorld(true); if (c.position.y < y + 0.005) return; const f = (n) => at(a.object3d.getObjectByName(`Bip01_R_Finger${n}`)); worst = Math.max(worst, f('02').multiplyScalar(0.45).addScaledVector(f('11'), 0.35).addScaledVector(f('21'), 0.2).distanceTo(at(c))); });
    assert.equal(a.holding, 'up'); assert.ok(worst < 0.012, `${kind} ${height}: ${worst.toFixed(3)}`);
  }
});
test('two cups touch in the middle, and both go back; a raised cup can also just be put down', async () => {
  for (const [one, two] of [[['man', { height: 1.15 }], ['woman', { height: 0.85 }]], [['woman', {}], ['drawn', {}]]]) {
    const a = await MAKE[one[0]](one[1]), b = await MAKE[two[0]](two[1]), scene = new THREE.Scene(), yaw = 1.15, x = 0.62 * Math.sin(yaw), z = -0.62 * Math.cos(yaw), meet = new THREE.Vector3(0, TABLE + 0.34, 0);
    const c = sits(scene, a, -x, z, yaw, meet), d = sits(scene, b, x, z, -yaw, meet), home = [c.position.clone(), d.position.clone()]; run([a, b], 1);
    a.play('raise'); b.play('raise'); run([a, b], 1.5); assert.deepEqual([a.holding, b.holding], ['up', 'up']); let gap = 9; a.play('toast'); b.play('toast');
    run([a, b], 2.5, (t) => { scene.updateMatrixWorld(true); const far = at(c, 0.055).distanceTo(at(d, 0.055)) - 2 * R; assert.ok(far > -0.012, `through each other by ${far.toFixed(3)} at ${t.toFixed(2)}`); if (Math.abs(t - MOMENTS.toast) < 0.1) gap = Math.min(gap, far); });
    assert.ok(gap < 0.012, `${gap.toFixed(3)} apart`); assert.ok(c.position.distanceTo(home[0]) < 1e-6 && d.position.distanceTo(home[1]) < 1e-6);
    a.play('raise'); run([a], 1.5); const p = a.play('lower'); run([a], 1.6); await p; assert.equal(a.holding, 'rest'); assert.ok(c.position.distanceTo(home[0]) < 1e-6);
  }
});
test('cheers answered late, early or in the middle of a sip: the cups still touch at the same moment', async () => {
  const a = await MAKE.man(), b = await MAKE.woman(), scene = new THREE.Scene(), yaw = 1.15, x = 0.62 * Math.sin(yaw), z = -0.62 * Math.cos(yaw), meet = new THREE.Vector3(0, TABLE + 0.34, 0), c = sits(scene, a, -x, z, yaw, meet), d = sits(scene, b, x, z, -yaw, meet); run([a, b], 1);
  for (const [first, wait, before] of [['raise', 1.8], ['raise', 0.3], ['raise', 0.9], ['raise', 1.8, 'sip'], ['raise', 0]]) for (const calm of [false, true]) {
    b.setReducedMotion(calm); if (before) { b.play(before); run([a, b], 0.8); } a.play(first); run([a, b], wait); b.play('raise'); const touch = Math.max(a.toTouch, b.toTouch); a.play('toast', { touch }); b.play('toast', { touch }); let gap = 9, was = at(c);
    run([a, b], 4.5, () => { scene.updateMatrixWorld(true); const far = at(c, 0.055).distanceTo(at(d, 0.055)) - 2 * R, now = at(c); assert.ok(now.distanceTo(was) < 0.05, 'jumps'); was = now; assert.ok(far > -0.02, `through each other by ${far.toFixed(3)}`); gap = Math.min(gap, far); });
    assert.ok(gap < 0.012, `${wait} s ${before ?? ''} ${calm}: ${gap.toFixed(3)} apart`); assert.deepEqual([a.holding, b.holding], ['rest', 'rest']);
  }
});
test('every drink of the café comes to the lips, and through a straw the glass stays nearly upright', async () => {
  const { CUPS, createDoingView } = await import('../src/places/doingView.js');
  for (const kind of ['man', 'woman']) for (const mine of Object.keys(CUPS)) {
    const a = await MAKE[kind](), scene = new THREE.Scene(), view = createDoingView({ scene: 'cafe' }), s = view.seats[0]; scene.add(view.group, a.object3d); a.object3d.position.set(s.x, 0, s.z); a.object3d.rotation.y = s.yaw; a.setSit(s.high, null, true);
    view.set({ phase: 'on', mine, theirs: 'espresso', full: { me: 1, them: 1 } }, true); const c = view.cups[0], { rim, straw } = c.userData.shape; a.setHold(c, c.userData.shape); run([a], 1); a.play('sip'); let near = 9, most = 0;
    run([a], 2.5, () => { scene.updateMatrixWorld(true); const m = lips(a); near = Math.min(near, straw ? at(c, straw.x, straw.y, straw.z).distanceTo(m) : Math.abs(at(c, rim.x, rim.y, rim.z).distanceTo(m) - rim.r)); most = Math.max(most, tilt(c)); });
    assert.ok(near < 0.015, `${kind} ${mine}: ${near.toFixed(3)}`); assert.ok(straw ? most < 0.25 : most > 0.35, `${kind} ${mine}: ${most.toFixed(2)}`); view.dispose();
  }
});
test('a bite: from the plate to the lips and back, with fork, sticks or fingers, on every body, about as long as a sip', async () => {
  const { DISHES } = await import('../src/places/dinner.js'), { createDoingView } = await import('../src/places/doingView.js');
  for (const [kind, o, dishes] of [['man', {}, Object.keys(DISHES)], ['woman', { height: 0.85 }, ['pasta', 'biryani']], ['man', { height: 1.15 }, ['sushi', 'dosa']], ['drawn', {}, ['salad', 'dosa']]]) for (const mine of dishes) {
    const a = await MAKE[kind](o), scene = new THREE.Scene(), view = createDoingView({ scene: 'rooftop' }), s = view.seats[0], who = `${kind} ${o.height ?? 1} ${mine}`; scene.add(view.group, a.object3d); a.object3d.position.set(s.x, 0, s.z); a.object3d.rotation.y = s.yaw; a.setSit(s.high, null, true);
    view.set({ phase: 'on', mine, theirs: 'pasta', full: { me: 1, them: 1 } }, true); const c = view.cups[0], t = view.tools[0], morsel = t.object.getObjectByName('morsel'); a.setHold(c, { ...c.userData.shape, meet: view.meet }); a.setBite(t.object, t); run([a], 1);
    const home = t.object.position.clone(), glass = c.position.clone(); let near = 9, food = 9, was = null, done = 0, seen = 0, jump = 0, low = 9; assert.ok(!morsel.visible); a.play('bite').then(() => { done = 1; });
    for (let i = 0; i < 60 * 3.6 && !done; i++) { run([a], 1 / 60); await null; scene.updateMatrixWorld(true); const tip = at(t.object, ...t.tip), m = lips(a); if (was) jump = Math.max(jump, tip.distanceTo(was)); was = tip; seen += morsel.visible; low = Math.min(low, tip.y); if (m && morsel.visible) near = Math.min(near, tip.distanceTo(m)); food = Math.min(food, tip.distanceTo(t.food)); if (done) seen += 0; }
    assert.ok(done, `${who}: does not end`); assert.ok(food < 0.03, `${who}: ${food.toFixed(3)} from the food`); assert.ok(low > TABLE, `${who}: into the table`); if (lips(a)) assert.ok(near < 0.02, `${who}: ${near.toFixed(3)} from the lips`); assert.ok(jump < 0.05, `${who}: jumps ${jump.toFixed(3)}`);
    assert.ok(seen > 30 && !morsel.visible && t.object.position.distanceTo(home) < 1e-6 && c.position.distanceTo(glass) < 1e-6, who); view.dispose();
  }
});
test('dinner: a raised glass is put down for a bite, the fork for the glass, and the glasses still touch', async () => {
  const { createDoingView } = await import('../src/places/doingView.js'), a = await MAKE.man(), b = await MAKE.woman(), scene = new THREE.Scene(), view = createDoingView({ scene: 'rooftop' }); scene.add(view.group, a.object3d, b.object3d);
  view.set({ phase: 'on', mine: 'pasta', theirs: 'sushi', full: { me: 1, them: 1 } }, true); [a, b].forEach((x, i) => { const s = view.seats[i], c = view.cups[i]; x.object3d.position.set(s.x, 0, s.z); x.object3d.rotation.y = s.yaw; x.setSit(s.high, null, true); x.setHold(c, { ...c.userData.shape, meet: view.meet }); x.setBite(view.tools[i].object, view.tools[i]); }); run([a, b], 1);
  const homes = [...view.cups, ...view.tools.map((t) => t.object)].map((o) => [o, o.position.clone()]);
  for (const wait of [0.2, 0.9, 1.6, 2.6]) {
    a.play('bite'); run([a, b], wait); b.play('raise'); a.play('raise'); const touch = Math.max(a.toTouch, b.toTouch); a.play('toast', { touch }); b.play('toast', { touch }); let gap = 9;
    run([a, b], 6, () => { scene.updateMatrixWorld(true); const [p, q] = view.cups.map((c) => { const { rim } = c.userData.shape; return at(c, rim.x, rim.y * 0.7, rim.z); }); gap = Math.min(gap, p.distanceTo(q)); }); assert.ok(gap < 0.09, `${wait}: ${gap.toFixed(3)}`); for (const [o, p] of homes) assert.ok(o.position.distanceTo(p) < 1e-6, `${wait}: ${o.name}`);
  }
  a.play('raise'); run([a], 1.5); assert.equal(a.holding, 'up'); a.play('bite'); run([a], 5); assert.equal(a.holding, 'rest'); for (const [o, p] of homes) assert.ok(o.position.distanceTo(p) < 1e-6); a.play('bite'); run([a], 1.4); a.setHold(null); for (const [o, p] of homes) assert.ok(o.position.distanceTo(p) < 1e-6, 'taken away'); run([a], 1);
});
test('without a cup nothing happens; taken away in the middle it stands on the table again and the arm comes down softly', async () => {
  const a = await MAKE.man(), scene = new THREE.Scene(); a.setSit(SEAT, null, true); await a.play('sip'); assert.equal(a.holding, 'rest');
  const c = sits(scene, a), home = c.position.clone(); run([a], 1); const calm = a.joints.elbow_r.rotation.x, p = a.play('sip'); run([a], 1.3); assert.ok(c.position.y > home.y + 0.1); a.setHold(null); await p; assert.ok(c.position.distanceTo(home) < 1e-6);
  let was = a.joints.elbow_r.quaternion.clone(); run([a], 1.2, () => { const q = a.joints.elbow_r.quaternion.clone(); assert.ok(q.angleTo(was) < 0.15, `${q.angleTo(was)}`); was = q; }); assert.ok(Math.abs(a.joints.elbow_r.rotation.x - calm) < 0.05);
  c.position.set(9, 9, 9); run([a], 0.5); assert.equal(c.position.x, 9, 'it is theirs again');
});
test('talking, waving with the other people and a second press go on without upsetting the cup', async () => {
  const a = await MAKE.woman(), scene = new THREE.Scene(), c = sits(scene, a), home = c.position.clone(); run([a], 1); a.play('sip'); a.setSpeaking(true); run([a], 0.9); await a.play('sip'); a.play('beat_both', { quiet: true }); a.play('nod');
  run([a], 0.2, () => assert.ok(tilt(c) < 0.12)); run([a], 2.6); assert.ok(c.position.distanceTo(home) < 1e-6);
});
test('a cup in a group that is moved and turned, and a glass without a handle', async () => {
  const a = await MAKE.man(), scene = new THREE.Scene(), g = new THREE.Group(), glass = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 16)); g.position.set(1, 0.2, -2); g.rotation.y = 0.8; scene.add(g); g.add(glass); scene.add(a.object3d); a.setSit(SEAT, null, true);
  scene.updateMatrixWorld(true); glass.position.copy(g.worldToLocal(new THREE.Vector3(-0.08, TABLE + 0.06, 0.42))); a.setHold(glass); const home = glass.position.clone(); run([a], 1); a.play('sip'); run([a], MOMENTS.sip); scene.updateMatrixWorld(true);
  assert.ok(Math.abs(at(glass, 0, 0.06, 0).distanceTo(lips(a)) - 0.03) < 0.012); run([a], 2.5); assert.ok(glass.position.distanceTo(home) < 1e-6);
});
test('sitting back at the sea: both hands on the seat beside one, and only now and then a look at the other one', async () => {
  for (const [kind, o] of ALL) {
    const a = await MAKE[kind](o), scene = new THREE.Scene(); scene.add(a.object3d); a.setSit(0.4, null, true); a.setLookAt({ yaw: 1.1, pitch: 0 }); a.setLean(true); run([a], 2); scene.updateMatrixWorld(true);
    for (const s of ['L', 'R']) { const k = a.object3d.getObjectByName(`Bip01_${s}_Finger2`), p = k ? at(k) : at(a.joints[`wrist_${s.toLowerCase()}`], 0, -0.05, 0); assert.ok(p.y > 0.39 && p.y < 0.46, `${kind} ${JSON.stringify(o)} ${s}: ${p.y.toFixed(3)}`); assert.ok(p.z < 0 && Math.abs(p.x) < 0.36, `${kind}: ${p.x.toFixed(2)} ${p.z.toFixed(2)}`); }
    let looks = 0, n = 0, before = false, times = 0; run([a], 60, () => { const y = a.joints.head.rotation.y > 0.35; n++; looks += y; times += y && !before; before = y; }); assert.ok(looks / n > 0.05 && looks / n < 0.45 && times >= 3 && times <= 9, `${looks / n} ${times}`);
    a.setLean(false); run([a], 1.5); assert.ok(Math.abs(a.joints.spine.rotation.x) < 0.12);
  }
});
test('with less motion it is shorter and smaller, and it still ends where it began', async () => {
  const most = [], ends = []; for (const calm of [false, true]) { const a = await MAKE.man(), scene = new THREE.Scene(), c = sits(scene, a), home = c.position.clone(); a.setReducedMotion(calm); run([a], 1); let m = 0, end = 0, over = false; a.play('sip').then(() => { over = true; }); for (let i = 0; i < 220; i++) { run([a], 1 / 60, () => { m = Math.max(m, tilt(c)); }); await null; if (!over) end = i; } most.push(m); ends.push(end); assert.ok(c.position.distanceTo(home) < 1e-6); }
  assert.ok(most[1] < most[0] * 0.7 && ends[1] < ends[0] * 0.9, `${most} ${ends}`);
});
