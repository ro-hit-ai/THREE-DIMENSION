// Long hair over clothes made as cloth (tailored.js): it lies on a hood, a collar and the back of a coat instead of running through them. hairHang.js
// lays hair on the bare body; here the strands move out to where the garment is, and lean out already above it. Pure maths, in the rest pose. Metres.
const STEP = 0.006, LEFT = -0.27, LOW = 1.08, W = 91, H = 101; // the grid over chest, shoulders and neck, seen from the front
const ABOVE = 0.75, BESIDE = 1.4, BELOW = 0.45; // how fast hair may come back to the body above, beside and below what it lies on (metres per metre)
const GAP = 0.004, SIDES = 0.006, SOFT = 0.007; // SIDES: more beside the neck, where a hood is steep; how far off the cloth it lies, and how closely the strands press together there
const FREE = 0.07; // hair goes with the head again this far above the cloth it lies on
const MIDDLE = -0.02; // strands whose tips are in front of this lie on the chest, the others on the back
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far in front the garment reaches (front) and how far behind (back, as positive numbers) at each place of the grid; hair stays outside of both. by: which corner of the garment is there. */
export function outsideOf({ position, index }) {
  const front = new Float32Array(W * H).fill(-1), back = new Float32Array(W * H).fill(-1), byFront = new Uint32Array(W * H), byBack = new Uint32Array(W * H);
  const at = (i) => [(position[3 * i] - LEFT) / STEP, (position[3 * i + 1] - LOW) / STEP, position[3 * i + 2], i];
  const put = (k, z, i) => { if (z > front[k]) { front[k] = z; byFront[k] = i; } if (-z > back[k]) { back[k] = -z; byBack[k] = i; } };
  for (let t = 0; t < index.length; t += 3) {
    const a = at(index[t]), b = at(index[t + 1]), c = at(index[t + 2]), x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    if (x0 > x1 || y0 > y1) continue;
    for (const p of [a, b, c]) { const x = Math.round(p[0]), y = Math.round(p[1]); if (x >= 0 && x < W && y >= 0 && y < H) put(y * W + x, p[2], p[3]); } // small triangles between the places of the grid
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
      if (v > -0.01 && w > -0.01 && v + w < 1.01) put(y * W + x, a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]), v > 0.5 ? b[3] : w > 0.5 ? c[3] : 1 - v - w > 0.33 ? a[3] : v > w ? b[3] : c[3]);
    }
  }
  const top = [front, back].map((f) => Float32Array.from({ length: W }, (_, x) => { for (let y = H - 1; y >= 0; y--) if (f[y * W + x] > -1) return LOW + y * STEP; return 0; })); // up to where the cloth reaches
  for (const [f, by] of [[front, byFront], [back, byBack]]) { // sloping away from every edge, so that hair bends over it
    const side = BESIDE * STEP, reach = (k, from, less) => { if (f[from] - less > f[k]) { f[k] = f[from] - less; by[k] = by[from]; } };
    for (let y = 0; y < H; y++) { if (y) for (let x = 0; x < W; x++) reach(y * W + x, (y - 1) * W + x, ABOVE * STEP); for (let x = 1; x < W; x++) reach(y * W + x, y * W + x - 1, side); for (let x = W - 2; x >= 0; x--) reach(y * W + x, y * W + x + 1, side); }
    for (let y = H - 2; y >= 0; y--) for (let x = 0; x < W; x++) reach(y * W + x, (y + 1) * W + x, BELOW * STEP);
  }
  return { front, back, top, byFront, byBack };
}

const read = (f, x, y) => { // between the places of the grid
  const u = Math.max(0, Math.min(W - 1.001, (x - LEFT) / STEP)), v = Math.max(0, Math.min(H - 1.001, (y - LOW) / STEP)), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * W + i;
  return (f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[k + W] * (1 - s) + f[k + W + 1] * s) * t;
};

/** Moves hair out of the garment. What lies on it moves as the cloth under it does, or a turned head would pull it through a collar. @param p positions, changed in place @param strands how many there are, each with the same number of points from root to tip, two (its edges) at a time @param skin how the hair is bound, changed in place: { joints, weights } (four a point), and the garment's own with its bones as the hair's skeleton has them: { cloth, own } */
export function layOver(p, strands, { front, back, top, byFront, byBack }, skin = null) {
  const bones = new Int32Array(8), much = new Float32Array(8);
  const n = p.length / 3 / strands;
  for (let s = 0; s < strands; s++) {
    const first = 3 * n * s, before = p[first + 3 * n - 1] > MIDDLE, f = before ? front : back, way = before ? 1 : -1, high = top[before ? 0 : 1], by0 = before ? byFront : byBack;
    for (let i = first; i < first + 3 * n; i += 6) { // the two edges go together
      const y = (p[i + 1] + p[i + 4]) / 2; if (y > LOW + STEP * (H - 1)) continue;
      const z = (way * (p[i + 2] + p[i + 5])) / 2, x = (p[i] + p[i + 3]) / 2, edge = read(f, x, y) + GAP + SIDES * smooth(0.07, 0.12, Math.abs(x)) * smooth(1.36, 1.44, y), off = (z - edge) / SOFT;
      if (off > 5) continue;
      const by = way * (edge + SOFT * Math.log1p(Math.exp(off)) - z); // the order of the strands stays: what lay outside still does
      p[i + 2] += by; p[i + 5] += by;
      if (!skin) continue;
      const column = Math.max(0, Math.min(W - 1, Math.round((x - LEFT) / STEP))), row = Math.max(0, Math.min(H - 1, Math.round((y - LOW) / STEP)));
      const lies = (1 - smooth(0, FREE, y - high[column])) * (1 - smooth(1, 5, off)); if (lies <= 0) continue;
      const v = 4 * by0[row * W + column], { joints, weights, cloth, own } = skin, at = (4 * i) / 3; let n = 0;
      const add = (bone, w) => { if (w <= 0) return; for (let k = 0; k < n; k++) if (bones[k] === bone) { much[k] += w; return; } bones[n] = bone; much[n++] = w; };
      for (let k = 0; k < 4; k++) add(joints[at + k], weights[at + k] * (1 - lies));
      for (let k = 0; k < 4; k++) add(own[cloth.bones[v + k]], (cloth.weight[v + k] / 255) * lies);
      let sum = 0;
      for (let k = 0; k < 4; k++) { // the four that count most
        let best = k; for (let j = k + 1; j < n; j++) if (much[j] > much[best]) best = j;
        if (k < n) { const m = much[best], o = bones[best]; much[best] = much[k]; bones[best] = bones[k]; much[k] = m; bones[k] = o; sum += m; }
      }
      for (let k = 0; k < 4; k++) { joints[at + k] = joints[at + 4 + k] = k < n ? bones[k] : 0; weights[at + k] = weights[at + 4 + k] = k < n ? much[k] / sum : 0; }
    }
  }
}

const known = new WeakMap();
/** Long hair as it was built: call it with the garment that is on (as readGarment gives it), or null. @param mesh the skinned strands; built: their positions without clothes */
export function hairOver(mesh, strands) {
  const { position: at, skinIndex, skinWeight } = mesh.geometry.attributes, joints = skinIndex.array.slice(), weights = skinWeight.array.slice();
  return (garment, built) => {
    at.array.set(built); skinIndex.array.set(joints); skinWeight.array.set(weights);
    if (garment) {
      if (!known.has(garment)) known.set(garment, outsideOf(garment));
      const own = garment.head.bones.map((n) => mesh.skeleton.bones.findIndex((b) => b.name === n));
      layOver(at.array, strands, known.get(garment), { joints: skinIndex.array, weights: skinWeight.array, cloth: garment, own });
    }
    at.needsUpdate = skinIndex.needsUpdate = skinWeight.needsUpdate = true;
  };
}
