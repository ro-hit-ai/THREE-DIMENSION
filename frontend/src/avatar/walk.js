// Walking (docs/WORLD.md): the pose of a walking body from how far it has gone, so the feet stay where they stand at any speed.
// Same shape as the gestures' poses: joint rotations added to the rest pose, and how much lower the body is.

const THIGH = 0.45, SHIN = 0.45, SWING = 0.42; // metres, and how far a leg swings each way, radians
/** Metres for one step of each foot. */
export const STRIDE = 4 * (THIGH + SHIN) * Math.sin(SWING);

/** One leg at `a` radians of its cycle: 0 the heel comes down in front, up to PI it carries, then it swings forward. */
function leg(a, k) {
  const hip = -k * (0.04 + SWING * Math.cos(a)), knee = k * (0.08 + 0.85 * Math.max(0, Math.sin(a - Math.PI + 0.25)) ** 1.5);
  const sole = k * (0.34 * Math.max(0, Math.sin(a - 2.35)) * (a % (2 * Math.PI) < 4 ? 1 : 0) - 0.2 * Math.max(0, Math.cos(a)) ** 6); // on the toes at the end, on the heel at the beginning
  return { hip, knee, ankle: -(hip + knee) + sole, reach: THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee) };
}

/** gone: metres walked; k: 0 (stands) .. 1 (walks). */
export function walkPose(gone, k = 1, reduced = false) {
  const a = ((gone / STRIDE) % 1 + 1) % 1 * 2 * Math.PI, l = leg(a, k), r = leg((a + Math.PI) % (2 * Math.PI), k), s = Math.cos(a) * k, soft = reduced ? 0.4 : 1;
  return {
    rootY: Math.max(l.reach, r.reach) - THIGH - SHIN,
    rot: {
      hip_l: [l.hip, 0, 0], knee_l: [l.knee, 0, 0], ankle_l: [l.ankle, 0, 0], hip_r: [r.hip, 0, 0], knee_r: [r.knee, 0, 0], ankle_r: [r.ankle, 0, 0],
      hips: [0, -0.09 * s * soft, 0.03 * Math.sin(a) * k * soft], spine: [0.03 * k, 0.16 * s * soft, 0], head: [0, -0.07 * s * soft, 0],
      shoulder_l: [0.42 * s * soft, 0, 0], shoulder_r: [-0.42 * s * soft, 0, 0], elbow_l: [-k * (0.28 - 0.16 * s * soft), 0, 0], elbow_r: [-k * (0.28 + 0.16 * s * soft), 0, 0],
    },
  };
}
