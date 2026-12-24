// A pet on the stage: the skin of its animal (shape.js) on bones, a face, a collar, and its life: it breathes, blinks, wags, walks as fast as it is moved,
// sits down when nothing happens, and does its tricks (moves.js). docs/PETS.md.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONES, LEGS, PARENTS, animalShape, distance, onSkin } from './shape.js';
import { REST, mix, posesFor, walk } from './moves.js';
import { coatMaterial } from './coat.js';
import { ANIMALS } from './pet.js';

const LIFE = { // stride: metres for one round of the feet; keen: it stands and wags when stroked
  dog: { stride: 0.62, lift: 0.06, wag: 0.42, pace: 8, tail: 0.1, keen: true, pant: 0.75 }, cat: { stride: 0.46, lift: 0.035, wag: 0.16, pace: 2.2, tail: 0.15 }, rabbit: { stride: 0.55, lift: 0.045, wag: 0, pace: 1, tail: 0, hop: true },
};
const FADE = 0.28, SITS_AFTER = 2.6, LIES_AFTER = 26;
const v3 = (a) => new THREE.Vector3(...a);
const near = (now, want, dt, s) => now + (want - now) * (1 - Math.exp(-dt / s));

function painted(g, colour) {
  const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(3 * n); for (let i = 0; i < n; i++) c.toArray(a, 3 * i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const tube = (points, r, colour, steps = 14) => painted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, r, 6), colour).toNonIndexed();
const blob = (at, r, colour) => { const g = new THREE.SphereGeometry(1, 16, 12); g.scale(...r); g.translate(...at); return painted(g, colour).toNonIndexed(); };

const parts = new Map(); // animal -> the shapes of its face and collar, made once
function faceParts(animal) {
  if (parts.has(animal)) return parts.get(animal);
  const { joints, pieces, face } = animalShape(animal), head = v3(joints.head), size = face.size;
  const out = (p, lift = 0) => { const s = onSkin(pieces, p); return v3(s.point).addScaledVector(v3(s.normal), lift).sub(head); };
  // the eyes: dark, with a coloured ring and a small light, looking ahead and a little outward
  const eyes = [], mid = new THREE.Vector3();
  for (const x of [1, -1]) {
    const s = onSkin(pieces, [face.eye[0] * x, face.eye[1], face.eye[2]]), way = v3(s.normal).multiplyScalar(0.75).add(new THREE.Vector3(0, 0, 0.6)).normalize(), at = v3(s.point).addScaledVector(v3(s.normal), -size * 0.45).sub(head);
    const g = new THREE.SphereGeometry(size, 28, 20), n = g.attributes.position.count, colour = new Float32Array(3 * n), iris = new THREE.Color(face.iris), dark = new THREE.Color('#120c0a'), c = new THREE.Color(), p = new THREE.Vector3();
    g.rotateX(Math.PI / 2); // its pole looks ahead: the rings of the ball are the rings of the eye
    for (let i = 0; i < n; i++) { p.fromBufferAttribute(g.attributes.position, i).normalize(); const a = Math.acos(THREE.MathUtils.clamp(p.z, -1, 1)), pupil = face.slit ? Math.hypot(p.x * 1.45, p.y * 0.85) < 0.5 : a < 0.5; c.copy(pupil || a > 1.02 ? dark : iris).multiplyScalar(pupil || a > 1.02 ? 1 : 1.15 - 0.35 * p.y); c.toArray(colour, 3 * i); }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3)); g.deleteAttribute('uv');
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way)); g.translate(at.x, at.y, at.z); eyes.push(g.toNonIndexed());
    const light = way.clone().add(new THREE.Vector3(0.32, 0.42, 0.1)).normalize(); eyes.push(blob(at.clone().addScaledVector(light, size * 0.92).toArray(), [size * 0.2, size * 0.2, size * 0.2], '#ffffff'));
    mid.addScaledVector(at, 0.5);
  }
  const eyeShape = mergeGeometries(eyes); eyeShape.translate(0, -mid.y, 0);
  // the nose, the line under it and the smile, lying on the skin
  const nose = out(face.nose, -face.noseSize[2] * 0.2), line = '#2a1815', w = size * 1.25, r = size * 0.085, m = face.mouth, under = [face.nose[0], face.nose[1] - face.noseSize[1], face.nose[2]];
  const bits = [blob(nose.toArray(), face.noseSize, face.noseColour ?? '#1b1412'), tube([out(under), out([0, (under[1] + m[1]) / 2, m[2]]), out(m)], r, line, 6)];
  for (const x of [1, -1]) {
    bits.push(tube([out(m), out([0.45 * w * x, m[1] - 0.28 * w, m[2]]), out([1.0 * w * x, m[1] - 0.22 * w, m[2] - 0.3 * w]), out([1.45 * w * x, m[1] + 0.16 * w, m[2] - 0.8 * w])], r, line));
    if (face.whiskers) for (const k of [-1, 0, 1]) { const from = out([face.whiskers[0] * x, face.whiskers[1] + k * 0.006, face.whiskers[2]]); bits.push(tube([from, from.clone().add(new THREE.Vector3(0.04 * x, 0.004 + k * 0.008, 0.004)), from.clone().add(new THREE.Vector3(0.078 * x, -0.004 + k * 0.02, -0.008))], 0.0006, '#f1ece6', 6)); }
  }
  const tongue = blob([0, -size * 0.6, size * 0.3], [size * 0.6, size * 0.95, size * 0.2], '#e2707a'), tongueAt = out(face.tongue, -size * 0.15);
  const gape = blob([0, 0, 0], [size * 0.75, size * 0.62, size * 0.5], '#4a1a1c'), gapeAt = out([0, m[1] - 0.45 * size, m[2] - 0.2 * size], -size * 0.2);
  // the collar: a ring that lies on the neck, with a tag
  const a = v3(joints.neck), axis = head.clone().sub(a), centre = a.clone().addScaledVector(axis, face.collar), dir = axis.clone().normalize(), side = new THREE.Vector3(1, 0, 0), fore = new THREE.Vector3().crossVectors(side, dir).normalize(), ring = [], neck = v3(joints.neck);
  const some = pieces.filter((p) => !/^(ear|tail)/.test(p.bone));
  for (let i = 0; i < 28; i++) { const t = (i / 28) * 2 * Math.PI, d = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(fore, Math.sin(t)); let far = 0.03; for (let s = 0; s < 14; s++) { const p = centre.clone().addScaledVector(d, far); far += Math.max(-0.02, Math.min(0.02, -distance(some, p.x, p.y, p.z))) * 0.9; } ring.push(centre.clone().addScaledVector(d, Math.min(far, 0.13) + size * 0.06).sub(neck)); }
  const band = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 56, size * 0.36, 8, true); band.deleteAttribute('uv');
  const front = ring.reduce((p, q) => (q.z > p.z ? q : p)), tag = new THREE.CylinderGeometry(size * 0.62, size * 0.62, size * 0.16, 20); tag.rotateX(Math.PI / 2 - 0.25); tag.translate(front.x, front.y - size * 0.95, front.z + size * 0.3);
  const made = { eyeShape, eyeAt: mid.y, face: mergeGeometries(bits), tongue, tongueAt, gape, gapeAt, band, tag };
  parts.set(animal, made); return made;
}

/** What the poses need to know of an animal's build. */
function measures(animal) {
  const { joints: j } = animalShape(animal), l = (a, b) => v3(j[a]).distanceTo(v3(j[b]));
  return { hips: j.hips[1], back: j.fl_up[2] - j.hips[2], drop: j.hips[1] - j.fl_up[1], leg: l('fl_up', 'fl_low') + l('fl_low', 'fl_paw'), paw: j.fl_paw[1], thick: animal === 'rabbit' ? 0.096 : animal === 'cat' ? 0.076 : 0.104, keen: !!LIFE[animal].keen };
}

/** @param pet pet.js normalizePet's */
export function createPet(pet) {
  const { animal } = pet, shape = animalShape(animal), { joints, geometry } = shape, F = faceParts(animal), life = LIFE[animal], poses = posesFor(measures(animal)), size = joints.hips[1] / 0.36;
  const root = new THREE.Group(), body = new THREE.Group(), bones = {}, rest = {}; root.name = 'avatar-root'; root.userData.pet = true; // drawn as the avatars are: realistic or stylized (avatar/drawing.js)
  for (const n of BONES) { const b = bones[n] = new THREE.Bone(), up = PARENTS[n]; b.name = n; b.position.copy(v3(joints[n])); if (up) { b.position.sub(v3(joints[up])); bones[up].add(b); } rest[n] = b.position.clone(); }
  root.add(body); body.add(bones.hips); root.updateMatrixWorld(true);
  const coat = coatMaterial(size), skin = new THREE.SkinnedMesh(geometry, coat); skin.name = 'pet-body'; skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false;
  body.add(skin); skin.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(BONES.map((n) => bones[n])), new THREE.Matrix4());
  const mat = (o, eye = false) => { const m = new THREE.MeshStandardMaterial(o); if (eye) m.userData.cartoon = { eye: 'true' }; return m; };
  const add = (bone, g, m, at = null) => { const o = new THREE.Mesh(g, m); if (at) o.position.copy(at); bones[bone].add(o); return o; };
  const collar = mat({ roughness: 0.6 }), wet = mat({ vertexColors: true, roughness: 0.45 });
  const eyes = add('head', F.eyeShape, mat({ vertexColors: true, roughness: 0.12 }, true), new THREE.Vector3(0, F.eyeAt, 0)); add('head', F.face, wet);
  const tongue = add('head', F.tongue, wet, F.tongueAt), gape = add('head', F.gape, wet, F.gapeAt); add('neck', F.band, collar); add('neck', F.tag, mat({ color: '#e8c15a', roughness: 0.35, metalness: 0.25 }));

  let time = Math.random() * 20, gone = 0, stand = 0, speed = 0, trick = null, blink = 1.5, calm = false, listening = 0, hears = false, face = [0, 0], want = null;
  const k = { walk: 0, sit: 0, lie: 0 };
  // ---- the legs reach for the places of the feet ----
  const q = new THREE.Quaternion(), qu = new THREE.Quaternion(), ql = new THREE.Quaternion(), qb = new THREE.Quaternion(), hip = new THREE.Vector3(), to = new THREE.Vector3(), knee = new THREE.Vector3(), pole = new THREE.Vector3(), low = new THREE.Vector3(), m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), e = new THREE.Euler();
  const legs = LEGS.map((n) => { const up = v3(joints[`${n}_low`]).sub(v3(joints[`${n}_up`])), down = v3(joints[`${n}_paw`]).sub(v3(joints[`${n}_low`])); return { n, up, down, a: up.length(), b: down.length(), upDir: up.clone().normalize(), downDir: down.clone().normalize(), paw: v3(joints[`${n}_paw`]), fore: n[0] === 'f' }; });
  function reach(leg, foot) {
    const U = bones[`${leg.n}_up`], L = bones[`${leg.n}_low`], P = bones[`${leg.n}_paw`], on = U.parent;
    m4.multiplyMatrices(inv, on.matrixWorld); qb.setFromRotationMatrix(m4); hip.copy(U.position).applyMatrix4(m4);
    to.copy(leg.paw); to.x += foot[0]; to.y += foot[1]; to.z += foot[2]; to.sub(hip); q.copy(qb).invert(); to.applyQuaternion(q);
    if (foot[3] > 0) to.lerp(low.set(leg.upDir.x * 0.02, -0.42 * (leg.a + leg.b), (leg.fore ? 0.45 : 0.3) * (leg.a + leg.b)), foot[3]); // drawn up, wherever the body is
    const far = THREE.MathUtils.clamp(to.length(), Math.abs(leg.a - leg.b) + 0.004, (leg.a + leg.b) * 0.999); to.setLength(far);
    const along = (leg.a ** 2 - leg.b ** 2 + far * far) / (2 * far), high = Math.sqrt(Math.max(0, leg.a ** 2 - along ** 2)), dir = low.copy(to).normalize();
    pole.set(0, leg.fore ? 0.25 : 0.4, leg.fore ? -1 : 1); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    knee.copy(dir).multiplyScalar(along).addScaledVector(pole, high);
    qu.setFromUnitVectors(leg.upDir, pole.copy(knee).normalize()); U.quaternion.copy(qu);
    ql.setFromUnitVectors(leg.downDir, to.sub(knee).applyQuaternion(q.copy(qu).invert()).normalize()); L.quaternion.copy(ql);
    P.quaternion.copy(qb).multiply(qu).multiply(ql).invert(); // the sole stays flat
    if (foot[3] > 0) P.quaternion.slerp(q.identity(), foot[3]); else if (foot[1] > 0.004) P.quaternion.multiply(q.setFromEuler(e.set(Math.min(0.7, foot[1] * 9), 0, 0)));
  }
  function put(p) {
    const turn = (n, x, y = 0, z = 0) => bones[n].rotation.set(x, y, z);
    body.position.set(0, p.up, 0); body.rotation.set(0, p.turn, 0);
    if (p.tumble) { const r = joints.hips[1] + p.y; e.set(0, p.turn, p.tumble); body.quaternion.setFromEuler(e); body.position.y += r - r * Math.cos(p.tumble); body.position.x += r * Math.sin(p.tumble) * Math.cos(p.turn); }
    bones.hips.position.set(0, rest.hips.y + p.y, rest.hips.z + p.z); turn('hips', p.pitch, p.yaw, p.roll);
    turn('chest', p.bend, p.twist); turn('neck', p.neck, 0.4 * p.look); turn('head', p.nod, 0.6 * p.look, p.tilt);
    const tail = life.tail + p.tail; turn('tail1', tail, p.wag, 0); turn('tail2', p.curl - 0.4 * Math.min(0, tail), 0.7 * p.wag); turn('tail3', p.curl, 0.6 * p.wag);
    for (const s of [1, -1]) turn(s > 0 ? 'ear_l' : 'ear_r', -p.ears * (animal === 'dog' ? 0.2 : 0.7), 0, s * p.ears * (animal === 'dog' ? 0.55 : -0.22));
    root.updateMatrixWorld(true); inv.copy(body.matrixWorld).invert();
    for (const l of legs) reach(l, p[l.n]);
    const drawn = Math.min(1, 5 * p.fl[3]); // whatever is lowest lies on the ground, not in it: on its back, on its haunches, an elbow on the way down
    if (p.up < 0.12 && (drawn > 0 || p.y < -0.02)) {
      root.updateMatrixWorld(true); let lowest = 0.022; const floor = root.matrixWorld.elements[13]; for (const n of BONES) lowest = Math.min(lowest, bones[n].matrixWorld.elements[13] - floor);
      if (lowest < 0.022) { body.position.y += (0.022 - lowest) * drawn; if (drawn < 1) { bones.hips.position.y += Math.max(0, 0.005 - lowest) * (1 - drawn); root.updateMatrixWorld(true); inv.copy(body.matrixWorld).invert(); for (const l of legs) reach(l, p[l.n]); } }
    }
    eyes.scale.y = Math.max(0.09, p.open); tongue.scale.setScalar(Math.max(0.001, p.tongue)); tongue.visible = p.tongue > 0.03; gape.scale.setScalar(Math.max(0.001, p.mouth)); gape.visible = p.mouth > 0.03;
  }

  const api = {
    object3d: root, animal, bones,
    get pet() { return pet; }, get trick() { return trick?.name ?? null; }, /** The eyes are open, not in a blink. */ get awake() { return eyes.scale.y > 0.5; }, get sitting() { return k.sit > 0.5; },
    /** Other colours, collar or name; another animal is another pet. */
    apply(next) { pet = next; coat.userData.paint(pet); collar.color.set(pet.collar); },
    /** Resolves when it is done, or something else came. */
    do(name) {
      const t = poses.tricks[name]; if (!t) return Promise.resolve(false);
      trick?.done(false); stand = 0;
      return new Promise((done) => { trick = { name, t: 0, from: { ...last }, done, ...t }; });
    },
    stop() { trick?.done(false); trick = null; },
    /** How fast it is moved over the ground, metres a second. */
    setWalk(v) { speed = Math.max(0, v); },
    /** Where it looks: { yaw, pitch } from its own front, or null. */
    lookAt(a) { want = a; },
    /** Somebody talks: it listens, the head to one side. */
    listen(on) { hears = !!on; },
    setReducedMotion(v) { calm = !!v; },
    update(dt) {
      dt = Math.min(0.1, Math.max(0, dt)); time += dt;
      const moves = speed > 0.06; if (moves && trick && !trick.gait) api.stop();
      stand = moves || trick ? 0 : stand + dt;
      k.walk = near(k.walk, moves ? 1 : 0, dt, 0.09); k.sit = near(k.sit, stand > SITS_AFTER && stand <= LIES_AFTER ? 1 : 0, dt, 0.2); k.lie = near(k.lie, stand > LIES_AFTER ? 1 : 0, dt, 0.35); listening = near(listening, hears && !moves ? 1 : 0, dt, 0.25);
      if (speed > 0) gone += speed * dt; else if (k.walk < 0.01) gone = 0;
      // at rest: it breathes, the tail goes, the head wanders
      const s = calm ? 0.3 : 1, breath = Math.sin(time * 2.1), glance = Math.sin(time * 0.37) * Math.sin(time * 0.23 + 1), busy = Math.max(k.walk, hears ? 1 : 0.55);
      let p = { ...REST, y: 0.0015 * breath, wag: life.wag * busy * s * Math.sin(time * life.pace), curl: animal === 'cat' ? 0.16 * Math.sin(time * 0.9) * s : 0, look: 0.3 * glance * s, ears: 0.1 * Math.max(0, Math.sin(time * 0.71)) ** 8, tongue: (life.pant ?? 0) * (0.4 + 0.6 * k.walk) };
      if (animal === 'rabbit') p.nod += 0.015 * Math.sin(time * 19) * s * Math.max(0, Math.sin(time * 0.6));
      const wagging = { wag: p.wag, curl: p.curl, look: p.look, ears: p.ears, tongue: p.tongue };
      p = mix(p, { ...poses.sit, ...wagging, bend: 0.012 * breath }, k.sit); p = mix(p, { ...poses.lie, ...wagging, wag: 0.4 * p.wag, bend: 0.012 * breath }, k.lie);
      const l = listening; p.tilt += 0.3 * l * Math.sin(Math.floor(time / 2.4) % 2 ? 1 : -1) * s; p.nod -= 0.12 * l; p.ears -= 0.2 * l;
      const w = want && !trick ? want : null; face = [near(face[0], w ? THREE.MathUtils.clamp(w.yaw, -1, 1) : 0, dt, 0.22), near(face[1], w ? THREE.MathUtils.clamp(w.pitch, -0.7, 0.4) : 0, dt, 0.22)];
      p.look += face[0]; p.neck += 0.4 * face[1]; p.nod += 0.6 * face[1];
      if (trick) {
        trick.t += dt; const t = trick.t, left = trick.seconds - t, w_ = Math.min(1, t / FADE, Math.max(0, left) / FADE), full = trick.pose(t, calm), eased = w_ * w_ * (3 - 2 * w_), whole = { turn: full.turn, tumble: full.tumble };
        p = Object.assign(mix(p, { ...REST, ...full }, eased), whole); // a whole turn ends where it began
        if (trick.gait) k.walk = Math.max(k.walk, eased * 0.9), gone += dt * 1.1;
        if (left <= 0) { const d = trick.done; trick = null; d(true); }
      }
      if (k.walk > 0.01) { const g = walk(gone, life.stride * (1 + 0.16 * Math.max(0, speed - 1.4)), k.walk, { hop: life.hop, lift: life.lift, calm }); for (const n of Object.keys(g)) p[n] = Array.isArray(g[n]) ? g[n].map((v, i) => v + p[n][i] * (i === 3 ? 1 : 1 - k.walk)) : p[n] + g[n]; }
      blink -= dt; if (blink < 0) blink = 1.8 + Math.random() * 3.5; p.open *= blink < 0.13 ? 0.1 : 1;
      last = p; put(p);
    },
    dispose() { trick?.done(false); trick = null; root.removeFromParent(); root.traverse((o) => { if (o.isMesh && o.name !== 'cartoon-outline') o.material.dispose(); }); skin.skeleton.dispose(); },
  };
  let last = { ...REST };
  api.apply(pet); api.update(0);
  return api;
}
export const cryOf = (pet) => ANIMALS[pet.animal].cry;
