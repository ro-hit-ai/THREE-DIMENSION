// A pet goes with its owner (docs/PETS.md): beside them while they walk, running when it fell behind, and to their right hand to be stroked. Every page
// works this out for itself from where the owner is, so a pet costs nothing on the line. No three.js here.
import { turnTo } from '../world/lobby.js';

const BESIDE = 0.72, STARTS = 0.4, FAST = 3.4, LOST = 5, TURN = 9;
/** Where a pet belongs: on the owner's right, a little ahead while they walk. */
export function besides(owner, { side = -1, gap = BESIDE, ahead = 0.12 } = {}) {
  const s = Math.sin(owner.yaw), c = Math.cos(owner.yaw);
  return { x: owner.x + side * gap * c + ahead * s, z: owner.z - side * gap * s + ahead * c };
}

/** One that floats would be behind the round buttons at the right of a narrow, upright picture: there it swims on the left, and nearer. null: its usual place. */
export const clearOfButtons = (aspect, speed = 0) => (aspect < 0.8 ? { side: 1, gap: 0.56, ahead: speed > 0.2 ? 0.25 : 0.12 } : null);

/** @param ground (x, z) -> [x, z]: where one can stand */
export function createFollower({ ground = (x, z) => [x, z] } = {}) {
  const s = { x: 0, z: 0, yaw: 0, speed: 0, here: false };
  let going = false, called = null;
  return {
    state: s,
    /** Comes to the right hand of the owner, or of whoever update() is given meanwhile, to be stroked, for so many seconds. */
    call(seconds = 3.6) { called = { left: seconds, near: false }; },
    get called() { return !!called; },
    /** owner.at: { x, z, yaw, speed }, where it is when somebody else leads it (home/pets.js). */
    update(dt, owner) {
      if (owner.at) { if (called && (called.left -= dt) <= 0) called = null; going = false; return Object.assign(s, { x: owner.at.x, z: owner.at.z, yaw: owner.at.yaw, speed: owner.at.speed, here: true }); }
      const front = called ? owner.hand ?? { side: -1, gap: 0.46, ahead: 0.45 } : owner.spot ?? { ahead: owner.speed > 0.2 ? 0.25 : 0.12 };
      if (called && ((called.left -= dt) <= 0 || owner.speed > 0.2)) called = null;
      const want = besides(owner, front); [want.x, want.z] = ground(want.x, want.z);
      if (Math.hypot(want.x - owner.x, want.z - owner.z) < 0.36) { const b = besides(owner, { ...front, side: -(front.side ?? -1) }); [want.x, want.z] = ground(b.x, b.z); } // no room on that side: the edge, or the fountain
      let dx = want.x - s.x, dz = want.z - s.z, d = Math.hypot(dx, dz);
      if (!s.here || d > LOST) { Object.assign(s, { x: want.x, z: want.z, yaw: owner.yaw, speed: 0, here: true }); return s; }
      if (!going && d > (called ? 0.12 : STARTS)) going = true; if (going && d < 0.05) going = false;
      let v = 0;
      if (going && dt > 0) {
        // round the owner, not through them
        const ox = s.x - owner.x, oz = s.z - owner.z, o = Math.hypot(ox, oz) || 1, into = -(dx * ox + dz * oz) / (d * o), by = Math.max(0, Math.min(1, -(dx * ox + dz * oz) / (d * d))), past = Math.hypot(ox + by * dx, oz + by * dz); // past: how near the straight way comes to them; a place close beside them (at a game's table) can be reached
        if (o < 0.55 && into > 0.2 && past < 0.42) { const t = Math.sign(ox * dz - oz * dx) || 1; dx = d * ((-oz / o) * t + (ox / o) * 0.6); dz = d * ((ox / o) * t + (oz / o) * 0.6); const l = Math.hypot(dx, dz) / d; dx /= l; dz /= l; }
        v = Math.min(FAST, Math.max(0.35, Math.min(owner.speed + 0.2 + d * 1.6, d * 4.5)));
        const step = Math.min(d, v * dt), to = ground(s.x + (dx / d) * step, s.z + (dz / d) * step);
        s.yaw += turnTo(s.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-TURN * dt)); s.x = to[0]; s.z = to[1];
      } else { // it looks where the owner looks, half turned to them; to be stroked it looks at them
        const face = Math.atan2(owner.x - s.x, owner.z - s.z), rest = called ? face : owner.yaw + turnTo(owner.yaw, face) * 0.3;
        s.yaw += turnTo(s.yaw, rest) * (1 - Math.exp(-4 * dt));
      }
      s.speed += (v - s.speed) * (1 - Math.exp(-dt / 0.08)); if (s.speed < 0.04) s.speed = 0;
      return s;
    },
    /** It is somewhere else at once (its owner came in anew). */
    forget() { s.here = false; going = false; called = null; },
  };
}
