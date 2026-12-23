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
 * Points spread evenly over a surface, however big its triangles are. position: flat [x, y, z], index: three vertices for each triangle.
 * @returns { vertices: the ones needed, corners: 3 places in `vertices` for each point, weights: 3 for each point }
 */
export function spread(position, index, count) {
  const n = index.length / 3, sums = new Float64Array(n), p = (i, k) => position[3 * i + k];
  let sum = 0;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [index[3 * t], index[3 * t + 1], index[3 * t + 2]], u = [0, 1, 2].map((k) => p(b, k) - p(a, k)), v = [0, 1, 2].map((k) => p(c, k) - p(a, k));
    sums[t] = sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  }
  const corners = new Uint32Array(3 * count), weights = new Float32Array(3 * count), places = new Map();
  for (let i = 0, t = 0; i < count; i++) {
    const at = ((i + 0.5) / count) * sum;
    while (t < n - 1 && sums[t] < at) t++;
    let r = ((i + 1) * 0.7548776662) % 1, s = ((i + 1) * 0.5698402910) % 1;
    if (r + s > 1) { r = 1 - r; s = 1 - s; }
    weights.set([1 - r - s, r, s], 3 * i);
    for (let k = 0; k < 3; k++) { const v = index[3 * t + k]; if (!places.has(v)) places.set(v, places.size); corners[3 * i + k] = places.get(v); }
  }
  return { vertices: Uint32Array.from(places.keys()), corners, weights };
}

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
