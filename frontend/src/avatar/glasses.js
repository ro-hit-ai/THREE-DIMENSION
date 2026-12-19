// Glasses as an object: a frame with depth, nose bridge, lenses and arms to the ears, from the frame measured in the photo (backend app/glasses.py).
// The shape is pure maths on arrays (testable without a browser). Model coordinates: metres, y up, face towards +z.

const EYE = 0.065, EYE_Y = 1.6845; // metres between the eyes, height of the eye line
const NEAR = 0.97; // the frame stood a little nearer to the camera than the eyes, so in the photo it looks a little larger than it is
const CURVE = 3.2; // how the front bends back towards the sides
const DEPTH = 0.0032; // front to back
const CORNERS = 8; // corners of the frame's cross-section

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * The frame's measures in metres, or null when there are none or they are odd. Both rims get the average of the two: a real frame is the same on both sides,
 * what differs in the photo is a slightly turned head.
 * @returns {{rim: number[][], thick: number[], bridge: {y: number, thick: number}, color: string}|null} rim: the one at positive x
 */
export function planGlasses(g) {
  const list = (a, n) => Array.isArray(a) && a.length === n, fin = Number.isFinite;
  const n = g?.rims?.[0]?.length;
  if (!(n >= 12 && n % 2 === 0) || !list(g.rims, 2) || !list(g.thick, 2) || !g.rims.every((r) => list(r, n) && r.every((p) => list(p, 2) && p.every(fin))) || !g.thick.every((t) => list(t, n) && t.every(fin))) return null;
  if (!list(g.bridge, 2) || !g.bridge.every(fin) || !/^#[0-9a-f]{6}$/i.test(g.color ?? '')) return null;
  // glasses sit a little crooked or the head is tilted: both rims are turned level first, or averaging them would round off their corners
  const mean = (r) => [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / n);
  const [a0, a1] = g.rims.map(mean), tilt = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]), ca = Math.cos(tilt), sa = Math.sin(tilt), mid = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2];
  const level = g.rims.map((r) => r.map(([x, y]) => [(x - mid[0]) * ca + (y - mid[1]) * sa, -(x - mid[0]) * sa + (y - mid[1]) * ca + mid[1]])); // also centred: the avatar looks straight ahead
  // each rim read again at even angles round its own middle, so that the same places are averaged
  const round = level.map((r) => {
    const c = mean(r), polar = r.map(([x, y]) => [Math.atan2(y - c[1], x - c[0]), Math.hypot(x - c[0], y - c[1])]).sort((p, q) => p[0] - q[0]);
    const all = [[polar[n - 1][0] - 2 * Math.PI, polar[n - 1][1]], ...polar, [polar[0][0] + 2 * Math.PI, polar[0][1]]];
    return Array.from({ length: n }, (_, i) => {
      let t = (i / n) * 2 * Math.PI; if (t > Math.PI) t -= 2 * Math.PI;
      let k = 1; while (k < all.length - 1 && all[k][0] < t) k++;
      const f = (t - all[k - 1][0]) / Math.max(all[k][0] - all[k - 1][0], 1e-9), d = lerp(all[k - 1][1], all[k][1], f);
      return [c[0] + d * Math.cos(t), c[1] + d * Math.sin(t)];
    });
  });
  const rim = [], thick = [];
  for (let i = 0; i < n; i++) { // point i is at angle i / n round the lens; its mirror image on the other lens is at half a turn minus that
    const j = (n / 2 - i + n) % n, [x, y] = round[1][i], [mx, my] = round[0][j];
    rim.push([((x - mx) / 2) * EYE * NEAR, EYE_Y - ((y + my) / 2) * EYE * NEAR]);
    thick.push(Math.max(0.0012, Math.min(0.007, ((g.thick[1][i] + g.thick[0][j]) / 2) * EYE)));
  }
  const xs = rim.map((p) => p[0]), inner = Math.min(...xs), outer = Math.max(...xs);
  if (inner < 0.001 || inner > 0.025 || outer < 0.04 || outer > 0.085) return null;
  return { rim, thick, bridge: { y: EYE_Y - g.bridge[0] * EYE * NEAR, thick: Math.max(0.0014, Math.min(0.006, g.bridge[1] * EYE)) }, color: g.color };
}

/** A bar along a path with a rounded rectangular section. points: [x, y, z]; wide: across the path in the plane of the front, deep: front to back. */
function bar(out, points, wide, deep, closed, flat = [0, 0, 1]) {
  const n = points.length, first = out.position.length / 3;
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < n; i++) {
    const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const along = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), side = norm(cross(along, flat)), front = cross(side, along);
    for (let k = 0; k < CORNERS; k++) {
      const t = ((k + 0.5) / CORNERS) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), round = (v) => Math.sign(v) * Math.abs(v) ** 0.6;
      const u = round(c) * wide(i) * 0.5, v = round(s) * deep(i) * 0.5;
      out.position.push(...[0, 1, 2].map((m) => points[i][m] + side[m] * u + front[m] * v));
    }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < CORNERS; k++) {
    const p = first + i * CORNERS, q = first + ((i + 1) % n) * CORNERS, l = (k + 1) % CORNERS;
    out.index.push(p + k, q + k, p + l, p + l, q + k, q + l);
  }
  if (!closed) for (const [at, turn] of [[0, 1], [n - 1, 0]]) for (let k = 1; k < CORNERS - 1; k++) { const p = first + at * CORNERS; out.index.push(p, p + k + (turn ? 0 : 1), p + k + (turn ? 1 : 0)); }
}

/**
 * @param plan from planGlasses
 * @param head {sideAt(y, z): how far the head reaches to the side there (metres), ear: {y, z}: where the ear meets the head  at its top, noseZ: how far forward the root of the nose is}
 * @returns {{frame: {position: number[], index: number[]}, lenses: {position: number[], index: number[]}, hinge: number[]}}
 */
export function buildGlasses(plan, head) {
  const frame = { position: [], index: [] }, lenses = { position: [], index: [] };
  const { rim, thick, bridge } = plan, n = rim.length, frontZ = (x) => head.noseZ + 0.0025 - CURVE * x * x;
  const corner = rim.reduce((b, p, i) => (p[0] + p[1] > rim[b][0] + rim[b][1] ? i : b), 0); // the outer upper corner
  const inner = rim.reduce((b, p, i) => (p[0] + 2 * Math.abs(p[1] - bridge.y) < rim[b][0] + 2 * Math.abs(rim[b][1] - bridge.y) ? i : b), 0);
  const hingeY = rim[corner][1] - 0.0015, ear = head.ear;
  // the arm clears the head all the way; the hinge is at least at the edge of the rim
  const clear = 0.0022, hingeX = Math.max(rim[corner][0] + 0.004, Math.min(head.sideAt(hingeY, 0.07) + clear, rim[corner][0] + 0.014));
  const hinge = [hingeX, hingeY, frontZ(rim[corner][0]) + 0.0005];
  for (const s of [1, -1]) {
    const on = (p) => [s * p[0], p[1], frontZ(p[0])];
    bar(frame, rim.map(on), (i) => thick[i], () => DEPTH, true);
    // the end piece: from the corner of the rim round to the hinge
    bar(frame, [on(rim[corner]), [s * (hingeX + 0.0009), hingeY, frontZ(rim[corner][0]) - 0.0008]], () => 0.0042, () => DEPTH, false);
    // the arm: straight back to the top of the ear
    const path = [], STEPS = 14, endZ = ear.z - 0.004;
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS, y = lerp(hingeY, ear.y + 0.002, t * t * (3 - 2 * t)), z = lerp(hinge[2], endZ, t);
      path.push([Math.max(lerp(hingeX, head.sideAt(ear.y, ear.z) + clear, t), head.sideAt(y, z) + clear), y, z]);
    }
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < STEPS; i++) path[i][0] = Math.max(path[i][0], (path[i - 1][0] + path[i + 1][0]) / 2); // an arm is straight or bends outwards
    const last = path.at(-1);
    for (const [dx, dy, dz] of [[-0.002, -0.001, -0.005], [-0.005, -0.004, -0.009], [-0.010, -0.010, -0.012]]) path.push([last[0] + dx, last[1] + dy, last[2] + dz]); // and behind the ear, out of sight
    bar(frame, path.map(([x, y, z]) => [s * x, y, z]), () => 0.002, (i) => (i > STEPS ? 0.0034 : 0.004 - 0.0008 * (i / STEPS)), false, [0, 1, 0]);
    // the lens: a fan inside the rim, slightly bulging
    const mid = [0, 1].map((k) => rim.reduce((a, p) => a + p[k], 0) / n), first = lenses.position.length / 3;
    lenses.position.push(s * mid[0], mid[1], frontZ(mid[0]) + 0.0006);
    for (const p of rim) lenses.position.push(...on(p));
    for (let i = 0; i < n; i++) { const a = first + 1 + i, b = first + 1 + ((i + 1) % n); lenses.index.push(...(s > 0 ? [first, b, a] : [first, a, b])); }
  }
  // the bridge: a shallow arch from rim to rim
  const from = rim[inner], STEPS = 8, arch = [];
  for (let i = 0; i <= STEPS; i++) { const u = (i / STEPS) * 2 - 1, x = u * from[0]; arch.push([x, lerp(bridge.y, from[1], u * u), frontZ(x) + 0.001 * (1 - u * u)]); }
  bar(frame, arch, () => bridge.thick, () => DEPTH, false);
  return { frame, lenses, hinge };
}

/** How far a head reaches to the side at a height and depth, from its vertices (widest within a few millimetres; ears left out by `most`). */
export function sideFinder(positions, most) {
  const cell = 0.006, map = new Map(), key = (y, z) => `${Math.round(y / cell)},${Math.round(z / cell)}`;
  for (let i = 0; i < positions.length; i += 3) {
    const x = Math.abs(positions[i]), y = positions[i + 1], z = positions[i + 2];
    if (y < 1.6 || y > 1.76 || x > most(y, z)) continue;
    const k = key(y, z); if (x > (map.get(k) ?? 0)) map.set(k, x);
  }
  return (y, z) => {
    for (let r = 0; r < 4; r++) { // the nearest cells that hold something
      let best = 0;
      for (let a = -r - 1; a <= r + 1; a++) for (let b = -r - 1; b <= r + 1; b++) best = Math.max(best, map.get(`${Math.round(y / cell) + a},${Math.round(z / cell) + b}`) ?? 0);
      if (best) return best;
    }
    return 0.06;
  };
}
