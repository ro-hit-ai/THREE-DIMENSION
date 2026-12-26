// Sitting back and looking at the sea (docs/WORLD.md, things to do together): the weight on both hands behind one, the legs a little out, and now and then a glance at
// the one beside. Where that one is, setLookAt() says, as always: here it only counts for the moment of the glance.
import * as THREE from 'three';
import { easeInOutCubic } from './ease.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), FLAT = [0.1, 0.05, 0.05, 0.08, 0.1, 0.2], COMES = 1.1, GLANCE = [1.6, 2.6], PAUSE = [7, 14]; // seconds
const pick = ([a, b], random) => a + (b - a) * random();

export function createLean({ arms, ctx, random = Math.random }) {
  let on = false, k = 0, t = 0, next = pick(PAUSE, random) * 0.6, until = 0, look = 0, fresh = false;
  const own = { k: 0, look: 1, smile: 0, fingers: FLAT, legs: 0, rot: { spine: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] } };
  return {
    own,
    get active() { return k > 0; },
    set(v) { if (!!v === on) return; on = !!v; if (on) { fresh = true; t = 0; next = pick(PAUSE, random) * 0.6; until = 0; } },
    /** Before the joints are set. sitting: how far one sits, 0 to 1. talks: whoever talks looks at the other one. */
    before(dt, sitting, talks) {
      k = Math.max(0, Math.min(1, k + (on && sitting > 0.98 ? dt : -dt) / COMES)); if (!(k > 0)) { own.k = own.legs = own.smile = 0; own.look = 1; return; }
      if (fresh) { fresh = false; arms.measure(FLAT); }
      t += dt; if (t > next) { until = t + pick(GLANCE, random); next = until + pick(PAUSE, random); }
      look += ((t < until ? 1 : talks > 0.3 ? 0.8 : 0) - look) * (1 - Math.exp(-dt / 0.35));
      const e = easeInOutCubic(k), life = ctx.reduced ? 0 : Math.sin(t * 0.55); own.k = own.legs = e; own.look = 1 - e * (1 - look); own.smile = 0.3 * e * look;
      own.rot.spine[0] = e * (-0.27 + 0.012 * life); own.rot.neck[0] = e * 0.1; own.rot.head[0] = e * (0.1 + 0.015 * life); // back, and the head upright again: the sea is level with the eyes
    },
    /** After the joints are set. seat: how high the seat is over the avatar's own ground, at standard height. */
    after(seat) {
      if (!(k > 0) || !arms.size) return; arms.turn();
      for (const [s, x] of [['l', 1], ['r', -1]]) {
        const from = arms.shoulder(s), side = Math.abs(from.x) + 0.05, down = from.y - seat - 0.065, back = Math.sqrt(Math.max(0, (arms.length(s) * 0.98) ** 2 - down * down)); // beside the hips, and never as far as the next one; short arms rest on the fingers
        arms.put(s, { point: V(x * side, seat + 0.028, from.z - Math.max(0.02, Math.min(0.2, back))), part: 'palm', faces: V(0, -1, 0), fingers: V(x * 0.3, -0.05 - 16 * Math.max(0, down - arms.length(s) * 0.98), -0.8), straight: 0.12, pole: V(x * 0.5, 0, -1) }, own.k);
      }
    },
  };
}
