// The animals of light (docs/STORY.md): Noor the lion, the elephants and the whale of the circus. Each is made in code: round bodies that melt into one skin (pets/shape.js), bones under
// it, and legs that reach for the ground. Sizes and proportions as in nature, in metres; feet (the whale: its middle) at 0, looking along +z.
import * as THREE from 'three';
import { distance, onSkin, skin } from '../../pets/shape.js';
import { holoMaterial, withDepth } from './light.js';
import { ELEPHANT } from './elephant.js';
import { LION } from './lion.js';
import { WHALE } from './whale.js';

export const KINDS = { lion: LION, elephant: ELEPHANT, whale: WHALE };
const V3 = (a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (t) => t * t * (3 - 2 * t), X = new THREE.Vector3(1, 0, 0);

/** How far a point is from one piece, roughly: for which bones it follows. */
function near(p, x, y, z) {
  if (p.c) return (Math.hypot((x - p.c[0]) / p.r[0], (y - p.c[1]) / p.r[1], (z - p.c[2]) / p.r[2]) - 1) * Math.min(...p.r);
  const { a, b } = p, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1);
  return Math.hypot(x - a[0] - d[0] * h, y - a[1] - d[1] * h, z - a[2] - d[2] * h) - (p.ra + (p.rb - p.ra) * h);
}
const scaled = (p, f) => ({ ...p, k: (p.k ?? 0.09) * f, ...(p.c ? { c: p.c.map((v) => v * f), r: p.r.map((v) => v * f) } : { a: p.a.map((v) => v * f), b: p.b.map((v) => v * f), ra: p.ra * f, rb: p.rb * f }) });

/** How fine a skin is: whole: the story's; pet: for one no higher than a knee; far: for a pet some metres away. cell: the size of its faces, hair: one leaf in so many, wide: each so much wider. */
const FINE = { whole: { cell: 1, hair: 1, wide: 1 }, pet: { cell: 1.3, hair: 1, wide: 1 }, far: { cell: 2.3, hair: 3, wide: 2 } };
const ready = new Map(), SOME = 160; // so many points at a time
/** The skin of an animal with bones and colours; made once and shared. */
export function animalSkin(kind, fine = 'whole') { const all = animalSkinInSteps(kind, fine); let s; do s = all.next(); while (!s.done); return s.value; }
/** The same in small pieces, so that a page goes on meanwhile. */
export function* animalSkinInSteps(kind, fine = 'whole') {
  const key = `${kind} ${fine}`, F = FINE[fine]; if (ready.has(key)) return ready.get(key);
  const A = KINDS[kind], names = Object.keys(A.joints), out = { position: [], normal: [], color: [], holoHair: [], skinIndex: [], skinWeight: [] }, index = [], colour = new THREE.Color();
  const follow = (pieces, p) => {
    const by = {}; let best = 1e9; for (const q of pieces) { const d = near(q, ...p); best = Math.min(best, d); by[q.bone] = Math.min(by[q.bone] ?? 1e9, d); }
    const w = Object.entries(by).map(([b, d]) => [names.indexOf(b), Math.exp(-(d - best) / A.soft)]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((s, q) => s + q[1], 0); while (w.length < 4) w.push([0, 0]);
    return [w.map((q) => q[0]), w.map((q) => q[1] / sum)];
  };
  const point = (p, n, c, [i, w], lock = [0, 0]) => { out.holoHair.push(...lock); out.position.push(...p); out.normal.push(...n); colour.set(c.hex ?? c); const l = c.lift ?? 1; out.color.push(colour.r * l, colour.g * l, colour.b * l); out.skinIndex.push(...i); out.skinWeight.push(...w); return out.position.length / 3 - 1; };
  // the skins: the head finer than the body
  const f = A.scale; // the mesher is made for things the size of a pet
  for (const part of A.skins) {
    const pieces = part.pieces.map((p) => scaled(p, f)), s = skin(pieces, part.cell * F.cell * f), first = out.position.length / 3, e = 0.004 * f * A.soft / 0.03;
    yield;
    for (let i = 0; i < s.points.length; i += 3) {
      if (i % (3 * SOME) === 0) yield;
      const q = [s.points[i], s.points[i + 1], s.points[i + 2]], some = s.near[i / 3], n = [0, 1, 2].map((k) => { const a = [...q], b = [...q]; a[k] += e; b[k] -= e; return distance(some, ...a) - distance(some, ...b); }), l = Math.hypot(...n) || 1;
      const p = q.map((v) => v / f), m = n.map((v) => v / l); point(p, m, A.paint(p, m), follow(part.pieces, p));
    }
    for (const i of s.faces) index.push(i + first); yield;
  }
  const body = A.roots ?? A.skins[0].pieces, small = body.map((p) => scaled(p, f)), onto = (at) => { const q = onSkin(small, at.map((v) => v * f), 8); return { point: q.point.map((v) => v / f), normal: q.normal }; };
  // what is no skin: eyes, nose, tusks: a geometry on one bone
  for (const { bone, geometry, paint } of A.parts?.(onto) ?? []) {
    if (fine === 'far' && bone === 'maw') { geometry.dispose(); continue; } // so far away one sees no mouth
    const g = geometry.index ? geometry.toNonIndexed() : geometry, P = g.attributes.position, N = g.attributes.normal, b = names.indexOf(bone);
    for (let i = 0; i < P.count; i++) { const p = [P.getX(i), P.getY(i), P.getZ(i)], n = [N.getX(i), N.getY(i), N.getZ(i)]; index.push(point(p, n, paint(p, n), [[b, 0, 0, 0], [1, 0, 0, 0]])); }
    if (g !== geometry) g.dispose(); geometry.dispose(); yield;
  }
  // hair: narrow leaves that grow out of the skin; they follow the bones of the place they grow from
  const grown = [...body, ...A.skins.flatMap((s) => s.pieces).filter((p) => p.bone.startsWith('tail') && !body.includes(p))]; let leaves = 0; // the tuft goes with the tail
  for (const h of A.hair?.(onto) ?? []) {
    if (leaves++ % 6 === 0) yield; if (leaves % F.hair) continue;
    const w = follow(grown, h.line[0]), rows = h.line.map((p, i) => {
      const t = i / (h.line.length - 1), a = h.line[Math.max(0, i - 1)], b = h.line[Math.min(h.line.length - 1, i + 1)], along = V3(b).sub(V3(a)), side = along.cross(V3(h.normal)).normalize().multiplyScalar(F.wide * h.wide * (t < 1 ? 0.28 + 0.72 * Math.sin(Math.PI * Math.min(1, t * 1.25)) : 0) / 2), c = h.paint(t);
      const n = V3(h.normal).addScaledVector(side, 0.35 / h.wide), m = V3(h.normal).addScaledVector(side, -0.35 / h.wide);
      return t < 1 ? [point(V3(p).add(side).toArray(), n.normalize().toArray(), c, w, [1, t]), point(V3(p).sub(side).toArray(), m.normalize().toArray(), c, w, [-1, t])] : [point(p, h.normal, c, w, [0, 1])];
    });
    for (let i = 1; i < rows.length; i++) { const [a, b] = rows[i - 1], [c, d] = rows[i]; index.push(a, b, c); if (d !== undefined) index.push(b, d, c); }
  }
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], 3));
  g.setAttribute('holoHair', new THREE.Float32BufferAttribute(out.holoHair, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.skinIndex, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.skinWeight, 4)); g.setIndex(index);
  const made = ready.get(key) ?? { geometry: g, names, triangles: index.length / 3 }; ready.set(key, made); return made;
}

/**
 * For a pet (pets/light/): colour: of LIGHTS or its own { core, edge }; lines: how many fine ones; strength: how bright; fine: see FINE; far: a lighter skin for further away than so many metres;
 * move: how it moves instead of the animal's own; quick: how fast it begins to walk.
 * kind: lion | elephant | whale; calm: no sway. Returns what docs/STORY.md says, and lie (on), listen (on), speed: how fast the place moves it while it walks (metres a second).
 */
export function createHoloAnimal(kind, { calm = false, colour = null, lines = null, strength = null, fine = 'whole', far = 0, move = null, quick = 1.6 } = {}) {
  const A = KINDS[kind], { geometry, names } = animalSkin(kind, fine), root = new THREE.Group(), body = new THREE.Group(), bones = {}, rest = {}; root.name = `holo-${kind}`;
  for (const n of names) { const b = bones[n] = new THREE.Bone(), up = A.parents[n]; b.name = n; b.position.copy(V3(A.joints[n])); if (up) { b.position.sub(V3(A.joints[up])); bones[up].add(b); } rest[n] = b.position.clone(); }
  root.add(body); body.add(bones[names[0]]); root.updateMatrixWorld(true);
  const material = holoMaterial({ colour: colour ?? A.light, side: THREE.DoubleSide, ...A.shine, ...(lines && { lines }), ...(strength && { strength }) }), mesh = new THREE.SkinnedMesh(geometry, material); mesh.name = kind; mesh.frustumCulled = false; body.add(mesh); mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(names.map((n) => bones[n])), new THREE.Matrix4()); const depth = withDepth(mesh); body.add(depth);
  // from far a lighter skin on the same bones; whichever is drawn says how far away it is
  const both = [[mesh, depth]]; let away = false;
  function farther(metres) {
    if (both.length > 1) return; const o = new THREE.SkinnedMesh(animalSkin(kind, 'far').geometry, material); o.name = `${kind}-far`; o.frustumCulled = false; o.bind(mesh.skeleton, mesh.bindMatrix); const d = withDepth(o); body.add(o, d); both.push([o, d]); const at = new THREE.Vector3(), eye = new THREE.Vector3();
    for (const [m] of both) m.onBeforeRender = (r, s, camera) => { away = at.setFromMatrixPosition(root.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)) > metres * (away ? 0.92 : 1); };
  }
  if (far) farther(far);
  const nearer = () => both.forEach((b, i) => b.forEach((m) => { m.visible = both.length === 1 || (i === 1) === away; })); nearer();

  // ---- a leg reaches for a place on the ground: hip, knee, hock and paw ----
  const J = A.joints, legs = (A.legs ?? []).map((n) => {
    const [a, b, c, d] = ['up', 'low', 'foot', 'paw'].map((k) => V3(J[`${n}_${k}`])), line = c.clone().sub(a).normalize(), pole = b.clone().sub(a); pole.addScaledVector(line, -pole.dot(line)).normalize();
    return { n, a, d, foot: d.clone().sub(c), l1: a.distanceTo(b), l2: b.distanceTo(c), u1: b.clone().sub(a).normalize(), u2: c.clone().sub(b).normalize(), pole, line, fore: n[0] === 'f' };
  });
  const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), qb = new THREE.Quaternion(), qi = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qt = new THREE.Quaternion();
  const t = new THREE.Vector3(), knee = new THREE.Vector3(), pole = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3();
  /** at: { x, y, z: how far the paw is from where it stands, bend: how far the foot is folded back, toe: how the paw is held } */
  function reach(l, { x = 0, y = 0, z = 0, bend = 0, toe = bend * 0.6 }) {
    const U = bones[`${l.n}_up`], L = bones[`${l.n}_low`], F = bones[`${l.n}_foot`], P = bones[`${l.n}_paw`];
    m4.multiplyMatrices(inv, U.parent.matrixWorld); qb.setFromRotationMatrix(m4); qi.copy(qb).invert();
    q3.setFromAxisAngle(X, bend); t.copy(l.d); t.x += x; t.y += y; t.z += z; t.sub(v.copy(l.foot).applyQuaternion(q3)); // the hock
    t.sub(v.copy(U.position).applyMatrix4(m4)).applyQuaternion(qi);
    const far = clamp(t.length(), Math.abs(l.l1 - l.l2) + 0.005, (l.l1 + l.l2) * 0.9995); dir.copy(t).normalize(); t.copy(dir).multiplyScalar(far);
    pole.copy(l.pole).applyQuaternion(qt.setFromUnitVectors(l.line, dir)); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const along = (l.l1 ** 2 - l.l2 ** 2 + far * far) / (2 * far); knee.copy(dir).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, l.l1 ** 2 - along ** 2)));
    q1.setFromUnitVectors(l.u1, v.copy(knee).normalize()); U.quaternion.copy(q1); qi.copy(q1).invert();
    q2.setFromUnitVectors(l.u2, v.copy(t).sub(knee).applyQuaternion(qi).normalize()); L.quaternion.copy(q2);
    qt.copy(qb).multiply(q1).multiply(q2).invert(); F.quaternion.copy(qt).multiply(q3); // the foot is turned as asked, whatever is above it
    P.quaternion.setFromAxisAngle(X, toe - bend);
  }

  const k = { walk: 0, lie: 0, listen: 0, shut: 0, roar: 0 }, want = { ...k }, turn = [0, 0], to = [0, 0], slow = { walk: quick, lie: 0.45, listen: 1.5, shut: 0.9, roar: 2.6 }; let time = 3, gone = 0, pace = A.speed, target = null, aimed = null, glow = 1, glowTo = 1, real = 0, realTo = 0;
  const pose = { set: (n, x, y = 0, z = 0) => bones[n].rotation.set(x, y, z), size: (n, s) => bones[n].scale.setScalar(s), raise: (y, z = 0) => bones[names[0]].position.set(rest[names[0]].x, rest[names[0]].y + y, rest[names[0]].z + z) };
  function update(dt) {
    time += dt; nearer(); material.userData.holo.tick(calm ? dt * 0.4 : dt);
    for (const n of Object.keys(k)) k[n] = clamp(k[n] + Math.sign(want[n] - k[n]) * Math.min(Math.abs(want[n] - k[n]), dt * slow[n]), 0, 1);
    glow += clamp(glowTo - glow, -dt * 0.8, dt * 0.8); real += clamp(realTo - real, -dt * 0.4, dt * 0.4); material.userData.holo.mood = glow; material.userData.holo.solid = smooth(real); root.visible = glow > 0.004 || real > 0;
    const walks = smooth(k.walk); gone += dt * pace * walks;
    if (target) { root.updateMatrixWorld(true); v.set(...target); if (root.parent) root.parent.localToWorld(v); body.worldToLocal(v); v.sub(t.fromArray(A.gaze)); to[0] = clamp(Math.atan2(v.x, v.z), -A.turns, A.turns); to[1] = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.55, 0.6); } else { to[0] = clamp(aimed?.[0] ?? 0, -A.turns, A.turns); to[1] = clamp(aimed?.[1] ?? 0, -0.55, 0.6); }
    for (const i of [0, 1]) turn[i] += (to[i] - turn[i]) * (1 - Math.exp(-dt * A.quick));
    const at = { time, gone, walk: walks, lie: smooth(k.lie), listen: smooth(k.listen), look: turn, calm }, feet = (move ?? A.move)(pose, at) ?? {}; if (bones.eyes) { bones.eyes.scale.y = 1 - 0.85 * smooth(k.shut); const o = Math.max(0.001, smooth(k.roar)); bones.maw.scale.set(0.6 + 0.4 * o, o, Math.max(0.3, o)); }
    root.updateMatrixWorld(true); inv.copy(body.matrixWorld).invert(); for (const l of legs) reach(l, feet[l.n] ?? {});
  }
  update(0);
  return {
    object3d: root, kind, bones, speed: A.speed, update, triangles: geometry.index.count / 3,
    walk(on) { want.walk = on ? 1 : 0; if (on) want.lie = 0; }, lie(on) { want.lie = on && A.lies ? 1 : 0; if (on) want.walk = 0; }, listen(on) { want.listen = on ? 1 : 0; },
    /** The lion only: his mouth open, his eyes closed. */
    roar(on) { want.roar = on ? 1 : 0; }, shut(on) { want.shut = on ? 1 : 0; },
    /** A point in the place it stands in, or null: straight on. */
    look(p) { target = p ? [...p] : null; },
    /** Where it looks as angles from its own front, [aside, down], or null; how fast it goes, in its own metres; less motion. */
    aim(a) { aimed = a; }, pace(v) { pace = v; }, calm(on) { calm = on; }, farther, colour(c) { material.userData.holo.colour(c); },
    /** 1 strong … 0 gone; solid 1: no longer light, but real. at: at once. */
    light(n, at = false) { glowTo = clamp(n, 0, 1); if (at) glow = glowTo; }, solid(n, at = false) { realTo = clamp(n, 0, 1); if (at) real = realTo; },
    dispose() { root.removeFromParent(); material.dispose(); for (const [, d] of both) d.material.dispose(); mesh.skeleton.dispose(); },
  };
}
