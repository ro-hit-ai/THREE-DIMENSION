// Back-to-front order of the splats for blending. Pure: no DOM, no three.js.
// Splats are see-through, so they must be drawn from the farthest to the nearest. A counting sort on 16-bit depth keys
// is fast enough for a few hundred thousand splats every frame on a laptop.

const BUCKETS = 65536;

/**
 * Sorts splats far to near for a camera.
 * @param centers Float32Array N*3, splat centres in the head's own space
 * @param mv the model-view matrix as 16 numbers, column-major (three.js Matrix4.elements): camera-space z = mv[2] x + mv[6] y + mv[10] z + mv[14]
 * @param order Uint32Array N, filled with splat indices, farthest first
 * @param scratch optional { depth: Float32Array(N), counts: Uint32Array(BUCKETS) } to reuse memory between frames
 * @returns order
 */
export function sortBackToFront(centers, mv, order, scratch = {}) {
  const N = order.length;
  const depth = scratch.depth?.length >= N ? scratch.depth : (scratch.depth = new Float32Array(N));
  const counts = scratch.counts ?? (scratch.counts = new Uint32Array(BUCKETS));
  const keys = scratch.keys?.length >= N ? scratch.keys : (scratch.keys = new Uint16Array(N));
  const a = mv[2], b = mv[6], c = mv[10], d = mv[14];
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) {
    // camera looks down -z: the farthest splat has the most negative z
    const z = a * centers[3 * i] + b * centers[3 * i + 1] + c * centers[3 * i + 2] + d;
    depth[i] = z;
    if (z < lo) lo = z;
    if (z > hi) hi = z;
  }
  const span = hi - lo;
  const k = span > 0 ? (BUCKETS - 1) / span : 0;
  counts.fill(0);
  for (let i = 0; i < N; i++) {
    const key = ((depth[i] - lo) * k) | 0; // 0 = farthest
    keys[i] = key;
    counts[key]++;
  }
  let sum = 0;
  for (let j = 0; j < BUCKETS; j++) { const n = counts[j]; counts[j] = sum; sum += n; }
  for (let i = 0; i < N; i++) order[counts[keys[i]]++] = i;
  return order;
}

/** True when the camera moved or turned enough, relative to the head, that the order may have changed. mv: as above. */
export function viewChanged(prev, mv, tolerance = 1e-4) {
  if (!prev) return true;
  for (const i of [2, 6, 10, 14]) if (Math.abs(prev[i] - mv[i]) > tolerance) return true;
  return false;
}
