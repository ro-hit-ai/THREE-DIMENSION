// Putting a hand on something on a table while sitting at it (games/). opts: ahead, side, high: where, in metres from the middle of the seat on the floor (side: to the left).
const SHOULDER = { up: 0.49, side: -0.18 }, UPPER = 0.28, LOWER = 0.27, HAND = 0.13, HIP = 0.57, LEAN_UP = 0.42; // at standard height, on a seat 0.47 m high
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The right arm and the back, so that the fingers are there. */
export function reachPose({ ahead = 0.55, side = 0, high = 0.8 } = {}) {
  const lean = clamp(0.12 + (ahead - 0.4) * 1.15, 0.1, 0.6), sx = SHOULDER.side, sy = HIP + SHOULDER.up - LEAN_UP * (1 - Math.cos(lean)), sz = LEAN_UP * Math.sin(lean);
  const x = side - sx, y = sy - (high + 0.05), flat = Math.max(0.05, ahead - sz - HAND * 0.85), far = clamp(Math.hypot(x, y, flat), 0.12, (UPPER + LOWER) * 0.995);
  const to = Math.atan2(flat, y), in_ = Math.acos(clamp((UPPER ** 2 + far ** 2 - LOWER ** 2) / (2 * UPPER * far), -1, 1)), bend = Math.PI - Math.acos(clamp((UPPER ** 2 + LOWER ** 2 - far ** 2) / (2 * UPPER * LOWER), -1, 1));
  return { spine: [lean, 0, 0], shoulder_r: [-(to - in_ + lean), 0, Math.asin(clamp(x / far, -0.9, 0.9))], elbow_r: [-bend, 0, 0], wrist_r: [0.3, 0, 0] };
}
/** The moment the hand is there, in seconds: then the piece lies down. */
export const TOUCH = 0.62;
export const reach = {
  duration: 1.45, fadeIn: 0.5, fadeOut: 0.5, face: { smile: 0.25 }, faceMix: 0.4,
  pose(t, ctx, opts = {}) {
    const lift = 0.07 * (1 - smooth(0.3, TOUCH, t)) + 0.05 * smooth(TOUCH + 0.15, 1.2, t), p = reachPose({ ...opts, high: (opts.high ?? 0.8) + lift });
    return { fingers: { r: [0.35, 0.05, 0.55, 0.7, 0.75] }, rot: { ...p, neck: [0.1, 0, 0], head: [0.2, clamp(-(opts.side ?? 0) * -0.6, -0.2, 0.2), 0] } };
  },
};
