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
