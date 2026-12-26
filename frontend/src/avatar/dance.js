// Dancing for two (docs/WORLD.md, things to do together). Everything follows from one clock, so both people, and both screens, are always in step:
//
//   danceSpots(name, t, { turn, scales })      // -> [{ x, z, yaw }, { x, z, yaw }]: where the two stand, metres from the middle between them, +z toward the viewer. Whoever places the avatars puts them there in every frame
//   avatar.setDance({ name, role, clock, scales, turn })   // role 0 is on the left, 1 on the right; clock: () -> seconds since the dance began, the same for both; scales: [how tall 0 is, how tall 1 is], as avatar.viewScale
//   avatar.setDance(null)                      // stops, softly
//
//   'slow'    face to face, one hand joined, the other on the shoulder or the upper arm; they sway together
//   'lively'  side by side, turned a little to each other, on the beat (BEAT); four figures of four bars
//   turn      in 'slow' only: () -> the clock's time when the last turn began, or null: one of them turns once under the raised hands, TURN seconds: the shorter one (turner), for the other one has to reach over
import * as THREE from 'three';
import { easeInOutCubic, smoothstep } from './ease.js';
import { standPose } from './stand.js';

export const DANCES = ['slow', 'lively'];
export const TURN = 4.4, BEAT = 0.5; // seconds
const TAU = Math.PI * 2, APART = 0.56, SIDE = 0.58, SWAY = 4, COMES = 0.9;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), lerp = (a, b, k) => a + (b - a) * k;
const HELD = [0.3, 0.35, 0.4, 0.45, 0.5, 0.6], FLAT = [0.12, 0.1, 0.12, 0.15, 0.18, 0.4];

/** Who turns: the shorter one, and of two equally tall ones number 1. */
export const turner = (scales) => (scales[1] > scales[0] + 0.01 ? 0 : 1);
/** How far into a turn: up: the hands are raised, 0 to 1; round: how much of the circle is done; free: the other hands have let go. */
function turning(t, turn) {
  const s = turn == null ? -1 : t - turn; if (s < 0 || s > TURN) return { up: 0, round: 0, free: 0 };
  return { up: smoothstep(0, 1, s) * (1 - smoothstep(TURN - 1, TURN, s)), round: smoothstep(0.75, TURN - 0.75, s), free: smoothstep(0, 1.3, s) * (1 - smoothstep(TURN - 1.3, TURN, s)) };
}
export function danceSpots(name, t, { turn = null, scales = [1, 1] } = {}) {
  if (name === 'lively') { const x = SIDE + 0.03 * (scales[0] + scales[1] - 2); return [{ x: -x, z: 0, yaw: 0.28 }, { x, z: 0, yaw: -0.28 }]; }
  const a = 0.42 * Math.sin((TAU * t) / (4 * SWAY)), { up, round } = turning(t, turn), who = turner(scales), half = [0, 1].map((i) => APART / 2 - (i === who ? 0 : 0.05 * up)), c = Math.cos(a), s = Math.sin(a); // a little round and back, so both faces stay in sight
  return [{ x: -half[0] * c, z: half[0] * s, yaw: Math.PI / 2 + a + (who ? 0 : TAU * round) }, { x: half[1] * c, z: -half[1] * s, yaw: -Math.PI / 2 + a - (who ? TAU * round : 0) }];
}

const swap = (rot) => { const out = {}; for (const n in rot) { const m = n.endsWith('_l') ? `${n.slice(0, -1)}r` : n.endsWith('_r') ? `${n.slice(0, -1)}l` : n, [x, y, z] = rot[n]; out[m] = [x, -y, -z]; } return out; };
/** The figures of the lively dance, for whoever stands on the left; the other one does the same in the mirror. b: beats; a: how large. */
function lively(b, a) {
  const s = Math.sin((TAU * b) / 2), hop = Math.abs(Math.sin((TAU * b) / 2)), bar = Math.floor(b / 16) % 4, k = smoothstep(0, 1, (b % 16) / 1.5), l = 0.3 * a * Math.max(0, s), r = 0.3 * a * Math.max(0, -s), soft = 0.1 * a, half = Math.sin((TAU * b) / 4);
  const clap = Math.max(0, Math.cos(TAU * (b / 2 - 0.5))) ** 3;
  const FIGURES = [
    { shoulder_l: [-0.4 - 0.32 * a * s, 0, 0.12], elbow_l: [-1.45 + 0.3 * a * s, 0, 0], shoulder_r: [-0.4 + 0.32 * a * s, 0, -0.16], elbow_r: [-1.45 - 0.3 * a * s, 0, 0] }, // loose arms with the steps
    { shoulder_l: [-0.7, 0, 0.1], elbow_l: [-1.4, 0, 0], shoulder_r: [-0.7, 0, -0.1], elbow_r: [-1.4, 0, 0] }, // clapping on two and four
    { shoulder_l: [-2.75, 0, 0.1 + 0.16 * a * half], elbow_l: [-0.35, 0, 0], shoulder_r: [0.2, 0, -0.5], elbow_r: [-1.5, 0, 0] }, // the arm toward the other one goes up and waves
    { shoulder_l: [-0.75 + 0.4 * a * half, 0, 0.2], elbow_l: [-1.75 - 0.3 * a * half, 0, 0], shoulder_r: [-0.75 - 0.4 * a * half, 0, -0.24], elbow_r: [-1.75 + 0.3 * a * half, 0, 0] }, // rolling the shoulders
  ];
  const now = FIGURES[bar], old = FIGURES[(bar + 3) % 4], arms = {}, first = b < 16; for (const n in now) arms[n] = now[n].map((v, i) => (first ? v : lerp(old[n][i], v, k)));
  return {
    clap, claps: bar === 1 ? k : bar === 2 ? 1 - k : 0,
    rootY: (Math.cos(0.32 * a * hop * 0.5 + soft) - 1) * 0.86 + 0.008 * a * hop,
    rot: {
      ...arms, hip_l: [-l - soft, 0, 0.03], knee_l: [2 * (l + soft), 0, 0], ankle_l: [-l - soft, 0, 0], hip_r: [-r - soft, 0, -0.03], knee_r: [2 * (r + soft), 0, 0], ankle_r: [-r - soft, 0, 0],
      hips: [0, 0.16 * a * s, 0.07 * a * s], spine: [0.03, (bar === 3 ? 0.24 : -0.1) * a * (bar === 3 ? half : s), -0.09 * a * s], neck: [0.04 * a * hop, 0, 0.03 * a * s], head: [0.09 * a * hop, 0, 0.06 * a * s],
    },
  };
}

export function createDance({ arms, ctx }) {
  let on = null, k = 0, fresh = false, base = 0, spots = null;
  const own = { k: 0, hands: 0, pose: null, shift: 0, smile: 0, fingers: { l: FLAT, r: FLAT } };
  return {
    own,
    get active() { return k > 0; },
    set(d) { if (d && (!on || on.name !== d.name)) fresh = true; if (d) on = { scales: [1, 1], turn: () => null, ...d }; else if (on) on = { ...on, ends: true }; },
    /** Before the joints are set. room: how far out the arms hang over the clothes. */
    before(dt, room, shift) {
      k = Math.max(0, Math.min(1, k + (on && !on.ends ? dt : -dt) / COMES)); if (!(k > 0)) { own.k = own.hands = own.smile = 0; own.pose = null; if (on?.ends) on = null; return; }
      const t = on.clock(), a = ctx.reduced ? 0.35 : 1, e = easeInOutCubic(k); own.k = e; own.smile = 0.35 * e; own.hands = on.name === 'slow' ? e : 0;
      if (fresh) { fresh = false; arms.measure(HELD); base = shift; }
      spots = danceSpots(on.name, t, { turn: on.turn(), scales: on.scales });
      if (on.name === 'lively') { const p = lively(Math.max(0, t) / BEAT, a); own.pose = on.role ? { ...p, rot: swap(p.rot) } : p; own.shift = 0; own.hands = e * p.claps; own.fingers = { l: FLAT, r: FLAT }; return; }
      // the weight goes over and back; both go the same way, so for the one opposite it is the other leg
      const s = Math.sin((TAU * t) / SWAY) * (on.role ? -1 : 1), p = standPose(s * a, room), { round } = turning(t, on.turn()), free = 0.16 * a * Math.max(0, 1 - Math.abs(s) * 1.6), steps = round > 0 && round < 1 ? 0.3 * a * Math.sin(TAU * t) : 0;
      for (const [n, up] of [['l', (s < 0 ? free : 0) + Math.max(0, steps)], ['r', (s > 0 ? free : 0) + Math.max(0, -steps)]]) { p.rot[`hip_${n}`][0] -= up; p.rot[`knee_${n}`][0] += 2 * up; p.rot[`ankle_${n}`][0] -= up; }
      p.rot.spine[2] -= 0.05 * a * s; p.rot.head = [0, 0, 0.04 * a * s]; own.pose = p; own.shift = p.shift;
      own.fingers = on.role ? { l: FLAT, r: HELD } : { l: HELD, r: FLAT };
    },
    /** After the joints are set: the hands. low: how far the body is lowered, metres; scale: how tall it is; shift: how far the hips have gone to the side. */
    after(low, scale, shift) {
      if (!(own.hands > 0) || !arms.size || !spots) return; arms.turn();
      if (on.name === 'lively') { // the palms meet before the chest
        const c = arms.shoulder('l').lerp(arms.shoulder('r'), 0.5), wide = 0.012 + 0.13 * (1 - own.pose.clap); for (const [s, x] of [['l', 1], ['r', -1]]) arms.put(s, { point: V(x * wide, c.y - 0.16, c.z + 0.34), part: 'palm', faces: V(-x, 0, 0), fingers: V(0, 0.7, 0.6), straight: 0.4, pole: V(x * 0.8, -0.8, 0) }, own.hands); return;
      }
      const me = spots[on.role], other = spots[1 - on.role], tall = on.scales, mean = (tall[0] + tall[1]) / 2, t = on.clock(), { up, free } = turning(t, on.turn());
      const who = turner(tall), unturned = (s, i) => (i === who ? { ...s, yaw: Math.atan2(spots[1 - i].x - s.x, spots[1 - i].z - s.z) } : s), turn = (v, yaw) => v.applyAxisAngle(UP, yaw);
      const inMe = (p) => { const v = turn(V(p.x - me.x, 0, p.z - me.z), -me.yaw); return V(v.x / scale - (shift - base), (p.y - low) / scale, v.z / scale); }, way = (d) => turn(d.clone(), -me.yaw);
      const on_ = (x, y, z) => { const o = unturned(other, 1 - on.role); return turn(V(x, 0, z).multiplyScalar(tall[1 - on.role]), o.yaw).add(V(o.x, y * tall[1 - on.role], o.z)); };
      const line = V(spots[1].x - spots[0].x, 0, spots[1].z - spots[0].z).normalize(), out = V(line.z, 0, -line.x), mid = V((spots[0].x + spots[1].x) / 2, 0, (spots[0].z + spots[1].z) / 2); // out: away from the viewer, where the joined hands are
      const joined = mid.clone().addScaledVector(out, 0.4 * mean).setY(1.24 * mean + 0.012 * Math.sin((TAU * t) / SWAY)), raised = V(spots[who].x, 0, spots[who].z).addScaledVector(line, who ? -0.13 : 0.13).setY(1.8 * tall[who] + 0.06), high = lerp(joined.y, raised.y, smoothstep(0, 0.75, up)), J = joined.lerp(raised, smoothstep(0.35, 1, up)).setY(high); // first up beside the face, then over the head
      const side = on.role ? 1 : -1, hand = on.role ? 'r' : 'l', faces = line.clone().multiplyScalar(on.role ? -1 : 1).multiplyScalar(1 - up).add(V(0, up * (on.role ? 1 : 1), 0)).addScaledVector(UP, on.role ? -0.35 * (1 - up) : 0.35 * (1 - up)).normalize();
      arms.put(hand, { point: inMe(J.addScaledVector(line, side * 0.014)), part: 'palm', faces: way(faces), fingers: way(out.clone().multiplyScalar(0.5 * (1 - up)).addScaledVector(UP, 0.75).addScaledVector(line, -side * 0.35 * (1 - up)).normalize()), straight: 0.6, pole: V(on.role ? -0.6 : 0.6, -0.8 + 0.8 * up, -0.1) }, own.hands);
      const rests = own.hands * (1 - smoothstep(0.55, 1, free)), back = smoothstep(0, 0.6, free); if (!(rests > 0)) return; // for a turn the hand first comes back to one's own side, then hangs down
      const home = (p, x) => p.lerp(V(x, 1.06, 0.2), back);
      if (on.role) arms.put('l', { point: home(inMe(on_(-0.165, 1.475, 0.03)), 0.24), part: 'palm', faces: V(-0.25, -0.95, 0.1), fingers: V(-0.1, -0.05, 1), straight: 0.45, pole: V(0.8, -0.7, 0) }, rests);
      else arms.put('r', { point: home(inMe(on_(0.225, 1.2, 0)), -0.24), part: 'palm', faces: V(0.95, 0.1, 0.15), fingers: V(0.15, 0.15, 1), straight: 0.5, pole: V(-0.7, -0.8, 0) }, rests);
    },
  };
}
