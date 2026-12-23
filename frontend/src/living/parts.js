// Which part of the avatar a point belongs to (hair, face, skin, top, bottom, shoes) and which part is under the pointer. Pure functions
// on plain numbers, so the tests need no graphics. touch.js reads the numbers from the meshes. docs/LIVING_STAGE.md.

export const PARTS = ['hair', 'face', 'skin', 'top', 'bottom', 'shoes'];
export const PART_NAMES = { hair: 'Hair', face: 'Face', skin: 'Skin', top: 'Top', bottom: 'Trousers', shoes: 'Shoes' };

/** A point of the head, in the shipped head's measures (metres, face towards +z). The scalp counts as hair, a bald one too. */
export function headPart([x, y, z]) {
  if (Math.abs(x) > 0.07 && y < 1.725 && z > -0.035) return 'face'; // the ears
  const line = z > 0.06 ? 1.745 : z > 0 ? 1.745 - (0.06 - z) * 1.1 : 1.66; // forehead, temples, the back of the head
  return y > line ? 'hair' : 'face';
}

/**
 * A point of the body, in the man's measures.
 * @param uv its place in the body's picture (the man's picture says where the trousers are), or null
 * @param limb 0 body, 1 arm, 2 leg (the woman's body has it for every point), or null
 * @param skin 0..1 from the skin mask
 */
export function bodyPart([, y], { uv = null, limb = null, skin = 0 } = {}) {
  if (skin > 0.5) return y > 1.44 ? 'face' : 'skin'; // the neck goes with the face
  if (y < 0.1) return 'shoes';
  if (limb !== null) return limb === 2 || (limb === 0 && y < 0.96) ? 'bottom' : 'top';
  if (uv) return 1 - uv[1] < 0.465 && Math.min(uv[0], 1 - uv[0]) < 0.305 && y <= 1.06 ? 'bottom' : 'top';
  return y < 0.96 ? 'bottom' : 'top';
}

/** A garment put on over the body (wardrobe): a skirt hangs from the waist, everything else is worn on top. */
export const garmentPart = (highest) => (highest < 1.05 ? 'bottom' : 'top');

/**
 * The part under the pointer. points: flat [x, y, depth, part number] of points on the avatar, x and y in pixels, depth in metres from the camera.
 * A point counts within `reach` metres of the pointer; perMetre(depth) gives pixels per metre there. The nearest surface wins, not the
 * nearest point: the back of the shirt must not win over the arm in front of it.
 * @returns the index of the winning point, or -1
 */
export function nearest(points, count, x, y, perMetre, reach = 0.045) {
  let best = -1, least = Infinity;
  for (let i = 0; i < count; i++) {
    const k = 4 * i, depth = points[k + 2];
    if (!(depth > 0)) continue;
    const off = Math.hypot(points[k] - x, points[k + 1] - y) / perMetre(depth);
    if (off > reach) continue;
    const score = depth + off * 1.5;
    if (score < least) { least = score; best = i; }
  }
  return best;
}
