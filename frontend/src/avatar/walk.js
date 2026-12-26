// Walking (docs/WORLD.md): the pose of a walking body from how far it has gone, so the feet stay where they stand at any speed.
// Same shape as the gestures' poses: joint rotations added to the rest pose, and how much lower the body is.

const THIGH = 0.45, SHIN = 0.45, SWING = 0.39; // metres, and how far a leg reaches each way, radians
const CARRY = 0.56, REACH = (THIGH + SHIN) * Math.sin(SWING); // the share of its step a foot stands, and how far before and behind the hip it does (metres)
const TOE = 0.13, HEEL = 0.05, ANKLE = 0.08; // the foot from the ankle: to the ball, to the heel, and how high the ankle is
/** Metres for one step of each foot. */
export const STRIDE = (2 * REACH) / CARRY;
const soft01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One leg at `a` radians of its step: 0 the heel comes down in front; while it carries, the foot goes back exactly as fast as the body goes on, so it stands still on the ground; then it swings forward. */
function leg(a, k) {
  const u = a / (2 * Math.PI), carries = u < CARRY, t = carries ? u / CARRY : (u - CARRY) / (1 - CARRY);
  // where the foot is: a straight line back, and a curve forward that leaves and arrives with the speed of that line
  const slope = -2 * REACH * ((1 - CARRY) / CARRY), t2 = t * t, t3 = t2 * t;
  const foot = carries ? REACH * (1 - 2 * t) : (2 * t3 - 3 * t2 + 1) * -REACH + (t3 - 2 * t2 + t) * slope + (3 * t2 - 2 * t3) * REACH + (t3 - t2) * slope;
  const sole = k * (carries ? 0.5 * soft01(0.6, 1, t) - 0.2 * (1 - soft01(0, 0.2, t)) : 0.5 * (1 - soft01(0, 0.45, t)) - 0.2 * soft01(0.7, 1, t)); // on the ball of the foot at the end, on the heel at the beginning
  const knee = k * (carries ? 0.08 + 0.12 * Math.sin(Math.PI * Math.min(1, t / 0.5)) ** 2 + 0.65 * soft01(0.6, 1, t) : 0.08 + 0.65 * (1 - soft01(0, 0.6, t)) + 0.72 * Math.sin(Math.PI * Math.min(1, t / 0.85)));
  const on = Math.max(0, sole), ankle = k * foot + TOE * (1 - Math.cos(on)) + ANKLE * Math.sin(on), hip = -(Math.asin(Math.max(-0.9, Math.min(0.9, ankle / (THIGH + SHIN)))) + knee * 0.5);
  // from the hip down to the ground: the leg, and what the tipped foot adds under the ankle
  const under = TOE * Math.sin(on) + HEEL * Math.sin(Math.max(0, -sole));
  return { hip, knee, ankle: -(hip + knee) + sole, reach: THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee) + under, carries };
}

/** hips: how far they tip and turn; close: how near the feet come to one line (radians); arms: how far they swing; open: how far they hang off the body; soft: how far the elbows bend. */
const MANNER = { male: { tip: 0.035, turn: 0.08, close: 0.022, arms: 0.34, open: 0.05, bend: 0.3 }, female: { tip: 0.075, turn: 0.13, close: 0.065, arms: 0.3, open: 0.03, bend: 0.24 } }, PLAIN = { tip: 0.03, turn: 0.09, close: 0, arms: 0.42, open: 0, bend: 0.28 };

/** gone: metres walked; k: 0 (stands) .. 1 (walks). */
export function walkPose(gone, k = 1, reduced = false, kind = '') {
  const m = MANNER[kind] ?? PLAIN, side = m.close * k;
  const a = ((gone / STRIDE) % 1 + 1) % 1 * 2 * Math.PI, l = leg(a, k), r = leg((a + Math.PI) % (2 * Math.PI), k), s = Math.cos(a) * k, soft = reduced ? 0.4 : 1, tip = m === PLAIN ? 0 : m.tip * Math.sin(a) * k * soft; // the legs hang straight under tipped hips
  return {
    rootY: (l.carries && r.carries ? Math.max(l.reach, r.reach) : l.carries ? l.reach : r.reach) - THIGH - SHIN, // on the leg that carries
    rot: {
      hip_l: [l.hip, 0, -side - tip], knee_l: [l.knee, 0, 0], ankle_l: [l.ankle, 0, side], hip_r: [r.hip, 0, side - tip], knee_r: [r.knee, 0, 0], ankle_r: [r.ankle, 0, -side],
      hips: [0, -m.turn * s * soft, m.tip * Math.sin(a) * k * soft], spine: [(m === PLAIN ? 0.03 : -0.015) * k, (m.turn + 0.07) * s * soft, m === PLAIN ? 0 : -0.8 * m.tip * Math.sin(a) * k * soft], head: [0, -0.07 * s * soft, 0],
      shoulder_l: [m.arms * s * soft, 0, m.open * k], shoulder_r: [-m.arms * s * soft, 0, -m.open * k], elbow_l: [-k * (m.bend - 0.16 * s * soft), 0, 0], elbow_r: [-k * (m.bend + 0.16 * s * soft), 0, 0],
    },
  };
}
