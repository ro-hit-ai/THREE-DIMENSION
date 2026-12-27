// How one stands (docs/AVATAR.md): the weight on one leg, the other knee soft, the shoulders level out what the hips do, the arms hang close with
// a bend and the fingers curl a little. Now and then the weight goes over to the other leg. The feet stay where they are: the legs are worked
// out from the feet, not the other way round. Joint rotations added to the rest pose, as in gestures.js. Pure logic.
const THIGH = 0.43, SHIN = 0.43, LEG = THIGH + SHIN, HIP = 0.09; // metres; HIP: from the middle to the top of a leg
const ROLL = 0.068, OVER = 0.03, PLAIN = { roll: 1, over: 1, narrow: 0, forward: 0.07, chest: 0, bend: 0, lift: 0 };
/** How a man and a woman stand: roll, over: how much more the hips tip and go over; narrow: how far the legs close (radians); forward: the free foot; chest: up and open; bend: the elbows. */
export const MANNER = {
  male: { roll: 1.1, over: 1.15, narrow: 0.02, forward: 0.12, chest: 0.05, bend: 0.12 },
  female: { roll: 1.8, over: 1.35, narrow: 0.062, forward: 0.15, chest: 0.07, bend: 0.1 },
}; // how far the hips tip (radians) and go over (metres) to the leg that carries
const FEET = { l: { forward: -0.02, out: 0.05 }, r: { forward: 0.07, out: 0.13 } }; // forward of the right one: as the manner says // the right foot a little in front and turned out; radians of the whole leg
/** Hands that do nothing: thumb to little finger and how closed the hand is, as in fingers.js. Not two alike. */
export const REST_FINGERS = { l: [0.04, 0, 0.06, 0.1, 0.14, 1], r: [0.1, 0.07, 0.12, 0.15, 0.17, 0.95] };

/** How far out the arms hang over these clothes (wardrobe.js), or the hands are in the cloth. */
export const armRoom = (look) => (look?.bottom === 'longskirt' ? 0.12 : look?.bottom === 'skirt' ? 0.105 : ['kurta', 'sherwani', 'anarkali', 'overcoat'].includes(look?.layer) ? 0.09 : 0);

const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);

/** side: 1 the left leg carries, -1 the right, between them on the way. wide: radians the arms hang further out, over a skirt (armRoom). Returns { rot, rootY, shift }: shift = metres the body goes sideways over its feet. */
export function standPose(side, wide = 0, kind = '', hand = 0) {
  const m = MANNER[kind] ?? PLAIN, roll = ROLL * m.roll * side, shift = OVER * m.over * side, lean = -shift / LEG, rot = {};
  // the leg that carries is all but straight and decides the height; while the weight goes over, both knees are a little soft
  const reach = LEG * Math.cos(0.03 + 0.05 * (1 - Math.abs(side))), rootY = reach - LEG - HIP * Math.sin(Math.abs(roll));
  for (const [s, k] of [['l', 1], ['r', -1]]) {
    const f = { ...FEET[s], ...(s === 'r' && { forward: m.forward }) }, close = -k * m.narrow, long = LEG + rootY + k * HIP * Math.sin(roll); // from this hip to the floor
    const bend = Math.acos(Math.min(1, long / (LEG * Math.cos(f.forward))));
    rot[`hip_${s}`] = [-(bend + f.forward), 0.25 * k * f.out, lean - roll + close];
    rot[`knee_${s}`] = [2 * bend, 0, 0];
    rot[`ankle_${s}`] = [f.forward - bend, 0.75 * k * f.out, -lean - close];
  }
  rot.hips = [0, 0.03 * side, roll];
  rot.spine = [0.012 - m.chest, -0.035 * side, -1.05 * roll - 0.03 * side * (m.roll - 1)];
  rot.neck = [0.6 * m.chest, 0, 0.1 * roll + 0.03 * side * (m.roll - 1)];
  // the arm over the free leg hangs a little further forward
  for (const [s, k] of [['l', 1], ['r', -1]]) {
    const free = 0.5 - 0.5 * k * side;
    rot[`shoulder_${s}`] = [-0.03 - 0.06 * free, -k * 0.16, k * (wide - 0.025)];
    rot[`elbow_${s}`] = [-0.1 - m.bend - 0.1 * free, 0, -k * 0.03];
    rot[`wrist_${s}`] = [-0.03, -k * 0.18, 0];
    const on = hand * Math.max(0, k * side); // a hand on the hip that carries
    if (on > 0) for (const [n, to] of [['shoulder', [0.24, -k * 0.35, k * 0.62]], ['elbow', [-1.62, 0, -k * 0.3]], ['wrist', [0.35, 0, k * 0.5]]]) rot[`${n}_${s}`] = rot[`${n}_${s}`].map((v, i) => v + (to[i] - v) * on);
  }
  return { rot, rootY, shift };
}

/** Which leg carries, over time: long on one, about two seconds to go over. It begins on the left. */
export function createStance({ rng = Math.random, least = 9, most = 21, seconds = 1.9 } = {}) {
  const gap = () => least + rng() * (most - least);
  let from = 1, t = -1, wait = gap(), count = 0;
  return {
    /** How many times the weight has gone over, and how far it is on its way now (0..1): the arms go with it (posing.js). */
    get count() { return count; }, get over() { return t < 0 ? 0 : ease(Math.min(1, t)); },
    /** still: nothing moves (reduced motion). -> side for standPose */
    update(dt, still = false) {
      if (still) return t < 0 ? from : (t = -1, from);
      if (t < 0) { wait -= dt; if (wait <= 0) t = 0; return from; }
      t += dt / seconds;
      if (t >= 1) { t = -1; from = -from; count++; wait = gap(); return from; }
      return from * (1 - 2 * ease(t));
    },
  };
}
