// The roads of the streets (places/streets.js), for driving on them: a loop with round corners and two roads that cross in its middle. Metres; yaw 0 looks
// to +z, as in lobby.js. Traffic keeps left. No three.js here.

/** half: from the middle line to the kerb; loop: how far out the loop runs; bend: how round its corners are, at the middle line; kerb: how round the kerb is where roads meet. */
export const ROAD = { half: 3.9, loop: 44, bend: 14, kerb: 4.5 };
const { half: H, loop: L, bend: B, kerb: K } = ROAD, S = L - B;
/** To the middle of one's own lane, from the middle line. */
export const LANE = H / 2;
/** Where roads meet: the crossing, and the four places where it reaches the loop. arms: which ways a road leads on, as [x, z]. */
export const MEETS = [
  { x: 0, z: 0, arms: [[1, 0], [-1, 0], [0, 1], [0, -1]] },
  ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => ({ x: a * L, z: b * L, arms: [[-a, -b], [b, a], [-b, -a]] })),
];
/** To the driver's left, looking along yaw. */
export const leftOf = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];
/** In the left lane of the road along z, looking at the crossing. */
export const START = { x: LANE, z: -26, yaw: 0 };

const LINES = [[0, -L, 0, L], [-L, 0, L, 0], ...[-L, L].flatMap((v) => [[v, -S, v, S], [-S, v, S, v]])]; // straight middle lines: x0, z0, x1, z1
const BENDS = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; // the corners of the loop: round about (±S, ±S)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The nearest spot, [x, z], where something round of radius r is wholly on the road; the same spot when it is. */
export function onRoad(x, z, r = 0) {
  const wide = Math.max(0, H - r); let best = null, off = Infinity;
  /** (px, pz) is allowed; is it nearer? True when (x, z) itself is. */
  const offer = (px, pz) => { const d = Math.hypot(px - x, pz - z); if (d < off) { off = d; best = [px, pz]; } return off < 1e-9; };
  const along = (cx, cz) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); return d <= wide ? offer(x, z) : offer(cx + (dx / d) * wide, cz + (dz / d) * wide); };
  for (const [x0, z0, x1, z1] of LINES) if (along(clamp(x, x0, x1), clamp(z, z0, z1))) return [x, z];
  for (const [a, b] of BENDS) {
    const dx = a * x - S, dz = b * z - S; if (dx < 0 || dz < 0) continue;
    const d = Math.hypot(dx, dz); if (d < 1e-6) { offer(a * (S + B * Math.SQRT1_2), b * (S + B * Math.SQRT1_2)); continue; }
    if (along(a * (S + (dx / d) * B), b * (S + (dz / d) * B))) return [x, z];
  }
  // where roads meet the kerb is round, which leaves a little more room to turn
  const out = H + K, keep = K + r;
  if (r < H) for (const m of MEETS) for (const [ax, az] of m.arms) for (const [bx, bz] of m.arms) {
    if (!ax || !bz) continue; // one arm along x, one along z
    const u = ax * (x - m.x), v = bz * (z - m.z); if (u < 0 || v < 0 || u > out || v > out) continue;
    const du = u - out, dv = v - out, d = Math.hypot(du, dv);
    if (d >= keep) return [x, z];
    if (d < 1e-6) { offer(m.x + ax * (out - keep * Math.SQRT1_2), m.z + bz * (out - keep * Math.SQRT1_2)); continue; }
    offer(m.x + ax * (out + (du / d) * keep), m.z + bz * (out + (dv / d) * keep));
  }
  return best;
}

// ---- the way along the roads, for the stops of a ride (stops.js) ----
const Q = S + B * Math.SQRT1_2, CORNERS = BENDS.flatMap(([a, b]) => [[a * L, b * S], [a * Q, b * Q], [a * S, b * L]]); // a round corner as three points
const SPOTS = [[0, 0], [L, 0], [0, L], [-L, 0], [0, -L], ...CORNERS];
const WAYS = [[0, 1], [0, 2], [0, 3], [0, 4], ...BENDS.flatMap(([a, b], i) => { const n = 5 + i * 3; return [[a > 0 ? 1 : 3, n], [n, n + 1], [n + 1, n + 2], [n + 2, b > 0 ? 2 : 4]]; })];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** The nearest spot on the middle lines: which way it is on, and where. */
function onWay(x, z) {
  let best = null;
  WAYS.forEach(([i, j], way) => { const [ax, az] = SPOTS[i], dx = SPOTS[j][0] - ax, dz = SPOTS[j][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), at = [ax + dx * t, az + dz * t], off = dist(at, [x, z]); if (!best || off < best.off) best = { way, at, off }; });
  return best;
}
/** The shortest way along the roads from a car { x, z, yaw } to [x, z]: the points of the middle lines, from beside the car to there. TURN: turning round is worth this many metres of going on. */
export function routeTo(car, [gx, gz], TURN = 30) {
  const from = onWay(car.x, car.z), to = onWay(gx, gz), back = (p) => { const dx = p[0] - from.at[0], dz = p[1] - from.at[1], d = Math.hypot(dx, dz); return d > 1 && (dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw)) / d < -0.3 ? TURN : 0; };
  const cost = SPOTS.map(() => Infinity), via = SPOTS.map(() => -1), left = new Set(SPOTS.keys());
  for (const i of WAYS[from.way]) cost[i] = dist(from.at, SPOTS[i]) + back(SPOTS[i]);
  while (left.size) {
    let n = -1; for (const i of left) if (n < 0 || cost[i] < cost[n]) n = i;
    left.delete(n);
    for (const w of WAYS) { const o = w[0] === n ? w[1] : w[1] === n ? w[0] : -1, c = cost[n] + (o < 0 ? 0 : dist(SPOTS[n], SPOTS[o])) + (w === WAYS[from.way] ? TURN : 0); // the whole of the way one is on: that is turning round at its end
      if (o >= 0 && c < cost[o]) { cost[o] = c; via[o] = n; } }
  }
  const [a, b] = WAYS[to.way], ends = [a, b].map((i) => cost[i] + dist(SPOTS[i], to.at) + (from.way === to.way && via[i] < 0 ? TURN : 0)), end = ends[0] <= ends[1] ? a : b;
  if (from.way === to.way && dist(from.at, to.at) + back(to.at) <= Math.min(...ends)) return [from.at, to.at];
  const mid = []; for (let n = end; n >= 0; n = via[n]) mid.unshift(SPOTS[n]);
  return [from.at, ...mid, to.at];
}
/** What is left of a way for someone at (x, z): from beside them on; null when they are off it. Only its next part counts, for a way round the block may pass here again. */
export function onward(points, { x, z }, off = 7) {
  let best = null, gone = 0;
  for (let i = 1; i < points.length && gone < 14; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, l = dx * dx + dz * dz, t = l ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0, at = [ax + dx * t, az + dz * t], d = dist(at, [x, z]);
    if (d < off) { off = d; best = [at, ...points.slice(i)]; } gone += Math.sqrt(l);
  }
  return best;
}
export const lengthOf = (points) => points.reduce((sum, p, i) => sum + (i ? dist(points[i - 1], p) : 0), 0);
/** The spot far metres along points, and which way they lead there; the last one when they are shorter. */
export function along(points, far) {
  let yaw = 0;
  for (let i = 1; i < points.length; i++) { const p = points[i - 1], q = points[i], d = dist(p, q); if (d < 1e-6) continue; yaw = Math.atan2(q[0] - p[0], q[1] - p[1]); if (far <= d) return { x: p[0] + ((q[0] - p[0]) * far) / d, z: p[1] + ((q[1] - p[1]) * far) / d, yaw }; far -= d; }
  const [x, z] = points.at(-1); return { x, z, yaw, end: true };
}
