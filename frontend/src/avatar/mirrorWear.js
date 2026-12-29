// Magic Mirror's pieces on the avatar (step 4, "Wear it in the world"): the very Aurel, Mira and Lyra tried on in the mirror (tryon/items.js,
// tryon/pieces.js), moved from the canonical face's centimetres onto the avatar's head and neck, in the avatar's metres.
//   Glasses: the front keeps its shape, scaled so its eyes are the avatar's eyes and its bridge sits on the avatar's nose; the temples are
//   stretched back to the avatar's ears and kept just off the side of its head (glasses.js sideFinder).
//   Earrings: a stud on each ear lobe, the stone hanging straight under it.
//   Necklace: Lyra's fine chain along the line round the avatar's neck that its other necklaces follow (outfit.js neckLine), the pendant at the
//   chain's lowest point.
//   Ring: Sol round the avatar's ring finger, where its rings go (outfit.js), the band sized to the finger, the stone on the back of the hand.
//   Watch: Tide round the avatar's left wrist, where its watch goes, the strap fitted to the wrist and the case its own size, 12 o'clock towards the little finger; its
//   hands show the time it was put on.
// The avatar is seen from further away than a face in a mirror, so the chain's links are a little thicker than Lyra's 1.3 mm; the stones let no
// light through (pieces.js stoneMaterial lite): that costs a drawing pass the World cannot spare.
import * as THREE from 'three';
import { SOL, buildAurel, findItem } from '../tryon/items.js';
import { handsAt } from '../tryon/hand.js';
import { makeEarrings, makeGlasses, makePendant, makeRing, makeWatch, metalMaterial } from '../tryon/pieces.js';

/** The canonical face (tryon/faceCanon.js): the middle of the eyes (landmarks 33, 133 and 263, 362), the nose's bridge (landmark 6). */
export const CANON_EYES = Object.freeze({ x: 3.15115, y: 2.6246, bridge: [2.4733, 5.7886] });
/** The avatar's eyes (maleRig.js): x ±0.0325 m, at this height. */
export const AVATAR_EYES = Object.freeze({ x: 0.0325, y: 1.6845 });
/** Metres per canonical centimetre on the avatar: its eyes are as far apart as the canonical face's. */
export const SCALE = AVATAR_EYES.x / CANON_EYES.x;
const TEMPLE_BACK = -3.6, HINGE_Z = buildAurel().hinge[2]; // where Aurel's temple bends down behind the ear (items.js buildAurel)

/** The item of the catalog for a look's value, or null when it is not one of Magic Mirror's. */
export const mirrorItem = (id, kind) => { const item = findItem(id); return item && (!kind || item.kind === kind) ? item : null; };

/**
 * Where a canonical point goes on the avatar's head (model metres). sideAt(y, z): the half width of the head there (glasses.js sideFinder);
 * noseZ: the front of the nose at the bridge; ear: { y, z } of the top of the ear, where the temples go over it.
 */
export function headWarp({ sideAt, noseZ, ear }) {
  const k = SCALE, bz = CANON_EYES.bridge[1], hingeZ = HINGE_Z;
  const front = ([x, y, z]) => [x * k, AVATAR_EYES.y + (y - CANON_EYES.y) * k, noseZ + (z - bz) * k];
  const hinge = front([0, 0, hingeZ])[2], kz = Math.max(k, (hinge - ear.z) / (hingeZ - TEMPLE_BACK)); // the avatar's head is deeper than the face's
  const dropAtEar = ear.y - front([0, 3.11, 0])[1]; // how much lower (or higher) the avatar's ear is than the face's, where the temple goes over it
  return (p) => {
    const [x, y, z] = p, [fx, fy, fz] = front(p);
    if (z >= hingeZ) return [fx, fy, fz];
    const back = hingeZ - z, t = Math.min(1, back / 1.5), along = Math.min(1, back / (hingeZ - TEMPLE_BACK));
    const nz = hinge - back * kz, ny = fy + dropAtEar * along, side = sideAt(ny, nz);
    const out = side ? Math.max(Math.abs(fx), side + 0.0016) : Math.abs(fx);
    return [Math.sign(x) * (Math.abs(fx) + (out - Math.abs(fx)) * t), ny, nz];
  };
}

/** Aurel on the avatar: a Group in model metres (the rig turns it to the head's bone). */
export function mirrorGlasses(id, head) {
  const item = mirrorItem(id, 'glasses'), warp = headWarp(head);
  const group = makeGlasses(item, { warp, shades: false });
  group.name = 'glasses';
  group.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.material.metalness > 0.5; } });
  return group;
}
/** Where Aurel's bridge rests, for measuring the avatar's nose: a height in model metres. */
export const BRIDGE_Y = AVATAR_EYES.y + (CANON_EYES.bridge[0] - CANON_EYES.y) * SCALE;

/** Mira on the avatar: two studs and two drops, for the head. lobes: [{ side, at: THREE.Vector3 }] with side 1 the avatar's own left. */
export function mirrorEarrings(id, lobes) {
  const item = mirrorItem(id, 'earrings'), { studs, drops, pivot } = makeEarrings(item, { lite: true }), k = SCALE * 1.15, parts = []; // a little larger: seen from further
  for (const { side, at } of lobes) {
    const stud = studs.children.find((s) => Math.sign(s.position.x) === side), drop = drops.find((d) => d.userData.side === side);
    stud.position.copy(at); stud.scale.setScalar(k); stud.rotation.set(0, side * 1.2, 0);
    drop.position.copy(at).add(new THREE.Vector3(...pivot).multiplyScalar(k)); drop.scale.setScalar(k); drop.rotation.set(0, side * 0.35, 0);
    parts.push(stud, drop);
  }
  for (const p of parts) p.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  return parts;
}

/**
 * Lyra on the avatar: the chain along `line` (a closed THREE.Curve round the neck, outfit.js neckLine) and the pendant at its lowest point,
 * standing `off` metres in front of it. Returns the meshes, for the chest.
 */
export function mirrorNecklace(id, line, { off = 0.003 } = {}) {
  const item = mirrorItem(id, 'necklaces'), metal = metalMaterial(item.metal), size = 0.0011; // a link's half length
  const ring = new THREE.TorusGeometry(size, size * 0.3, 5, 10); ring.scale(1.3, 0.85, 1);
  const count = Math.round(line.getLength() / (size * 2.3)), chain = new THREE.InstancedMesh(ring, metal, count), m = new THREE.Matrix4();
  const x = new THREE.Vector3(), out = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = i / count, p = line.getPointAt(t);
    x.copy(line.getTangentAt(t)).normalize(); out.set(p.x, 0, p.z + 0.012).normalize();
    if (i % 2) y.copy(out); else y.crossVectors(x, out).normalize(); // each link turned a quarter from the one before
    y.addScaledVector(x, -y.dot(x)).normalize(); z.crossVectors(x, y);
    chain.setMatrixAt(i, m.makeBasis(x, y, z).setPosition(p));
  }
  chain.instanceMatrix.needsUpdate = true; chain.computeBoundingSphere(); chain.castShadow = true; chain.frustumCulled = false;
  const low = line.getPoints(240).reduce((a, b) => (b.y < a.y ? b : a));
  const pendant = makePendant(item, { metal, lite: true }); pendant.scale.setScalar(SCALE * 1.15); pendant.position.set(low.x, low.y + 0.0006, low.z + off);
  pendant.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
  return [chain, pendant];
}

/** A 4x4 basis from the piece's own axes (y along the limb, z out of the back of the hand) at a place, scaled x, y, z. */
function onLimb(object, { mid, axis, top, pinky = null }, [kx, ky, kz]) {
  const y = axis.clone().normalize(), z = top.clone().sub(mid); z.addScaledVector(y, -z.dot(y)).normalize();
  let x = new THREE.Vector3().crossVectors(y, z), yy = y;
  if (pinky && x.dot(pinky) < 0) { x = x.negate(); yy = y.clone().negate(); } // half round about z: 12 o'clock towards the little finger
  object.matrixAutoUpdate = false;
  object.matrix.makeBasis(x.multiplyScalar(kx), yy.clone().multiplyScalar(ky), z.multiplyScalar(kz)).setPosition(mid);
  return object;
}

/**
 * Sol on the avatar: a Group in model metres. at: { mid (the finger's middle where the ring goes), axis (along the finger, to its tip), top
 * (a point on the back of the finger), radius (the finger's, metres) }.
 */
export function mirrorRing(id, at) {
  const item = mirrorItem(id, 'rings'), group = makeRing(item, { lite: true }), k = (at.radius * 1.04) / SOL.inner; // metres per centimetre of Sol: the band just round the finger
  group.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  const holder = new THREE.Group(); holder.name = 'mirror-ring'; holder.add(group);
  return onLimb(holder, at, [k, k, k]);
}

/**
 * Tide on the avatar: a Group in model metres. at: { mid (the wrist's middle), axis (along the arm, to the hand), top (a point on the back of
 * the wrist), across, deep (the wrist's half width and half depth, metres), pinky (a direction across the wrist, towards the little finger) }.
 */
export function mirrorWatch(id, at) {
  const item = mirrorItem(id, 'watches'), w = makeWatch(item, { lite: true }); w.setTime(handsAt());
  w.group.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  const holder = new THREE.Group(); holder.name = 'mirror-watch'; holder.add(w.group);
  const k = 0.0115; // metres per centimetre of Tide: its own size, 15% larger, as the avatar is seen from further away than a wrist in a mirror
  w.fit({ across: (at.across * 1.03) / k, deep: (at.deep * 1.03) / k }); // the strap round its wrist, a little loose
  return onLimb(holder, at, [k, k, k]);
}
