// A woman's shape for the realistic body. The body file is one man (Rocketbox Male_Adult_08); a woman is made from him in code, so everything
// built for him (photo face, face model, hair, clothes, gestures, lip sync) works the same for her. Pure maths on arrays; maleRig.js applies it.
// Model coordinates: metres, y up, face towards +z, the subject's left at +x. A man is never changed: every function gives nothing for him.
//
//   head: a relative morph target 'shape_female' (headShape.js): a slimmer neck without an Adam's apple and a softer brow ridge. Where no photo shapes
//         the face, also a narrower jaw and chin and a smaller nose (FEMALE_FACE, added to the spec's own shape weights).
//   body: offsets for the body's vertices and how far each arm moves in (its bones move with it): narrower shoulders, slimmer arms, a bust, a waist,
//         wider hips and a slimmer collar round the slimmer neck. The body has few vertices, so the shapes are broad and soft.

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blob = (dx, dy, rx, ry) => Math.exp(-((dx / rx) ** 2 + (dy / ry) ** 2));

/** How much narrower a woman's neck is than his (share of its radius), and where its middle is. */
export const NECK_SLIM = 0.075;
const NECK_AXIS = { x: 0, z: -0.005 };
/** Where no photo shapes the face: the spec's shape weights get these added for a woman (headShape.js targets; -0.35 jaw = 7% narrower). */
export const FEMALE_FACE = { shape_jaw: -0.35, shape_chin: -0.3, shape_nose: -0.25 };

/** Where the head's vertex at x, y, z goes for a woman, at morph weight 1 (metres). */
export function femaleHeadOffset(x, y, z) {
  // the neck: slimmer from the collar to just under the jaw; the underside of the chin stays where it is
  const neck = smooth(1.58, 1.548, y) * (1 - smooth(0.085, 0.105, z)) * NECK_SLIM;
  let dx = -(x - NECK_AXIS.x) * neck, dz = -(z - NECK_AXIS.z) * neck;
  // no Adam's apple: the front of the throat (a bump 7-8 cm in front of the neck's middle at 1.53-1.55 m) goes back
  dz -= 0.0045 * blob(x, y - 1.537, 0.016, 0.013) * smooth(0.05, 0.068, z);
  // a softer brow ridge: the bone above the eyes stands out less
  dz -= 0.0022 * blob(Math.abs(x) - 0.028, y - 1.708, 0.034, 0.0095) * smooth(0.1, 0.12, z);
  return { dx, dy: 0, dz };
}

export const SHOULDER_IN = 0.022; // metres each shoulder comes in (his are the broadest of the library's men)
export const ARM_SLIM = 0.08, BUST = 0.024, WAIST = 0.09, HIPS = 0.07;
const ARM_PART = /_(UpperArm|Forearm|Hand|Finger\d*)$/;

/**
 * The woman's body, worked out on his.
 * @param positions the body's vertices (xyz), as shipped
 * @param joints, weights four bone numbers and weights per vertex (the skin)
 * @param boneNames the name of each bone number
 * @param bones where some bones are in the rest pose: Bip01_L_UpperArm, _Forearm, _Hand and the same for R, as [x, y, z]
 * @returns {{ delta: Float32Array, shift: { L: number[], R: number[] } }} what to add to each vertex, and how far each arm (its upper arm bone and all below it) moves
 */
export function planFemaleBody({ positions, joints, weights, boneNames, bones }) {
  const n = positions.length / 3, delta = new Float32Array(positions.length);
  const shift = { L: [-SHOULDER_IN, 0, 0], R: [SHOULDER_IN, 0, 0] };
  const sideOf = (name) => (name.includes('_L_') ? 'L' : name.includes('_R_') ? 'R' : null);
  const at = (name) => bones[name] ?? null;
  for (let i = 0; i < n; i++) {
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2], ax = Math.abs(x), s = Math.sign(x) || 1;
    let arm = 0, upper = 0, fore = 0, side = s > 0 ? 'L' : 'R';
    for (let k = 0; k < 4; k++) {
      const w = weights[4 * i + k], name = boneNames[joints[4 * i + k]] ?? '';
      if (!w || !ARM_PART.test(name)) continue;
      arm += w; side = sideOf(name) ?? side;
      if (name.endsWith('UpperArm')) upper += w; else if (name.endsWith('Forearm')) fore += w;
    }
    arm = Math.min(1, arm);
    const torso = 1 - arm;
    let dx = 0, dy = 0, dz = 0;
    // slimmer arms: round the line of the upper arm and of the forearm
    for (const [w, a, b] of [[upper, '_UpperArm', '_Forearm'], [fore, '_Forearm', '_Hand']]) {
      const p = at(`Bip01_${side}${a}`), q = at(`Bip01_${side}${b}`);
      if (!w || !p || !q) continue;
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / len2)), c = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
      const k = ARM_SLIM * w * (a === '_Forearm' ? 0.6 : 1);
      dx -= (x - c[0]) * k; dy -= (y - c[1]) * k; dz -= (z - c[2]) * k;
    }
    // narrower shoulders: the arm moves in with its bones; the top of the shoulder between neck and arm comes in part of the way
    const field = -s * SHOULDER_IN * smooth(0.09, 0.21, ax) * smooth(1.34, 1.43, y);
    dx += arm * shift[side][0] + torso * field;
    // a bust: forwards, a little down and apart, on the front of the chest
    const bust = BUST * blob(ax - 0.088, y - 1.298, 0.05, 0.042) * smooth(0.07, 0.1, z) * torso;
    dz += bust; dy -= 0.25 * bust; dx += s * 0.15 * bust;
    // a waist, and wider hips with a rounder seat
    const waist = WAIST * blob(0, y - 1.11, 1, 0.07) * torso * (1 - smooth(0.2, 0.26, ax));
    dx -= x * waist; dz -= (z - 0.01) * 0.45 * waist;
    const hips = HIPS * blob(0, y - 0.925, 1, 0.065) * torso;
    dx += x * hips; dz -= 0.012 * blob(ax - 0.07, y - 0.9, 0.07, 0.06) * smooth(-0.05, -0.09, z) * torso;
    // the collar round the slimmer neck (the same slimming as the head's neck)
    const r = Math.hypot(x - NECK_AXIS.x, z - NECK_AXIS.z), collar = NECK_SLIM * smooth(1.45, 1.5, y) * (1 - smooth(0.075, 0.1, r)) * torso;
    dx -= (x - NECK_AXIS.x) * collar; dz -= (z - NECK_AXIS.z) * collar;
    delta[3 * i] = dx; delta[3 * i + 1] = dy; delta[3 * i + 2] = dz;
  }
  return { delta, shift };
}

/**
 * Normals after vertices moved: the shipped normal plus how the surface's own (face-averaged) normal changed there, so a part that did not move keeps
 * its shipped normal exactly and seams (vertices at the same place) stay smooth.
 */
export function movedNormals(before, after, index, normals) {
  const key = (p, i) => `${p[3 * i].toFixed(5)},${p[3 * i + 1].toFixed(5)},${p[3 * i + 2].toFixed(5)}`;
  const n = before.length / 3, group = new Int32Array(n), ids = new Map();
  for (let i = 0; i < n; i++) { const k = key(before, i); if (!ids.has(k)) ids.set(k, ids.size); group[i] = ids.get(k); }
  const face = (p) => {
    const sum = new Float64Array(ids.size * 3);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
      const e1 = [0, 1, 2].map((k) => p[3 * b + k] - p[3 * a + k]), e2 = [0, 1, 2].map((k) => p[3 * c + k] - p[3 * a + k]);
      const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      for (const v of [a, b, c]) for (let k = 0; k < 3; k++) sum[3 * group[v] + k] += f[k];
    }
    for (let g = 0; g < ids.size; g++) { const l = Math.hypot(sum[3 * g], sum[3 * g + 1], sum[3 * g + 2]) || 1; for (let k = 0; k < 3; k++) sum[3 * g + k] /= l; }
    return sum;
  };
  const was = face(before), now = face(after), out = new Float32Array(normals.length);
  for (let i = 0; i < n; i++) {
    const g = group[i], v = [0, 1, 2].map((k) => normals[3 * i + k] + now[3 * g + k] - was[3 * g + k]), l = Math.hypot(...v) || 1;
    for (let k = 0; k < 3; k++) out[3 * i + k] = v[k] / l;
  }
  return out;
}
