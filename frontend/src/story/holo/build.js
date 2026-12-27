// The pieces an animal of light is made of (animals.js): round bodies and tapered limbs, each on a bone; k: how far it melts into its neighbours, in metres.
import * as THREE from 'three';
/** Ellipsoid at c with half sizes r. */
export const ball = (bone, c, r, k = 0.09) => ({ bone, c, r, k });
/** From a to b, ra thick at a and rb at b. more: flat: thin from front to back. */
export const limb = (bone, a, b, ra, rb, k = 0.09, more = {}) => ({ bone, a, b, ra, rb, k, ...more });
export const both = (fn) => [...fn('l', 1), ...fn('r', -1)];

/** Four legs: at: hip, knee, hock (or wrist) and paw of the left one; thick at each of them; paw (where, leg) -> its pieces. Each leg has the bones up, low, foot and paw. */
export function legsOf({ front, back, paw }) {
  const joints = {}, parents = {}, pieces = [];
  for (const leg of ['fl', 'fr', 'bl', 'br']) {
    const L = leg[0] === 'f' ? front : back, at = L.at.map(([x, y, z]) => [leg[1] === 'l' ? x : -x, y, z]), t = L.thick, names = ['up', 'low', 'foot', 'paw'].map((n) => `${leg}_${n}`);
    names.forEach((n, i) => { joints[n] = at[i]; parents[n] = i ? names[i - 1] : L.on; });
    for (let i = 0; i < 3; i++) pieces.push(limb(names[i], at[i], at[i + 1], t[i], t[i + 1], i ? 0.04 : 0.09)); pieces.push(...paw(at[3], leg));
  }
  return { joints, parents, pieces };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (t) => t * t * (3 - 2 * t);
/** The four feet of a walk, one after the other as big animals set them: hind left, front left, hind right, front right. stands: the part of a step a foot is on the ground. */
export function steps(gone, k, { stride, stands, lift, fold }) {
  const out = {}, round = gone / stride;
  for (const [leg, late] of [['bl', 0], ['fl', 0.75], ['br', 0.5], ['fr', 0.25]]) {
    const a = (((round + late) % 1) + 1) % 1, far = (stride * stands) / 2, f = (a - stands) / (1 - stands);
    out[leg] = a < stands ? { z: (far - 2 * far * (a / stands)) * k, y: 0, bend: k * 0.35 * fold * smooth(clamp((a / stands - 0.7) / 0.3, 0, 1)) } : { z: (-far + 2 * far * smooth(f)) * k, y: lift * Math.sin(Math.PI * f) * k, bend: fold * k * (0.35 * (1 - f) + Math.sin(Math.PI * Math.min(1, f * 1.15)) * 0.9) * (f < 0.9 ? 1 : (1 - f) * 10) };
    if (a < stands && a / stands > 0.7) out[leg].y = 0; // the heel rises, the toes stay
  }
  return out;
}

/** A thin curved sheet: at (u, v) -> [x, y, z], both 0 … 1. back: its other side is the outer one. */
export function leaf(nu, nv, at, back = false) {
  const points = [], index = [], n = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) points.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * n + i, q = [a, a + 1, a + n, a + 1, a + n + 1, a + n]; index.push(...(back ? q.reverse() : q)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
