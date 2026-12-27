// Pets in a visit (docs/MY_PLACE.md): where each one goes and lies. They come along beside their owner, round the furniture (walk.js) and round people, and lie down near them where nobody's feet are and not
// before the camera. Every page works this out for itself, as on the square (pets/follow.js). They sit and lie down by themselves once they stand still (pets/rig.js). No DOM and no three.js here.
//
//   const pets = createHomePets(plan)                          // pets.settle(plan) when something new stands in the flat
//   pets.tick(dt, { me: company.me, them: company.them }, { me: hasPet, them: hasPet }, [eye.x, eye.z])   // every frame, after company.tick; all in the flat's own metres
//   pets.forget()                                              // after something else has led them
//   pets.at('me' | 'them', strokedBy = null)                   // { x, z, yaw, speed } of that one's pet; strokedBy: 'me' | 'them' while somebody strokes it, then it comes to their hand
//
// With rooms/remote.js: remote.ride(fn, { pets: true }), and fn gives beside x, z, yaw also  pet: (by) => place  on the stage, by: null, 'me' or their id while it is stroked. In world/visitStage.js:
//   pet: (by) => { const p = pets.at(mine ? 'me' : 'them', by && (by === 'me' ? 'me' : 'them')); return { ...p, x: p.x - company.me.x, z: p.z - company.me.z }; }
import { besides } from '../pets/follow.js';
import { turnTo } from '../world/lobby.js';
import { createFloor } from './walk.js';

const FAST = 3, STARTS = 0.45, ROUND = 0.4, LONG = 0.3; // metres a second; so far behind it gets up; it keeps so far from people; half of it, lying
const FEET = 0.45, APART = 0.7, LINE = 0.4, EYE = 1.2; // lying: from feet, from the other pet, from the line between the camera and somebody (but for its last metre: a pet is low, right beside somebody it hides nothing), from the camera
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** How far p is from the way between a and b. */
function off(p, a, b) { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)) : 0; return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); }
/** Where somebody's feet are: before the seat when they sit. */
const feet = (w) => ({ x: w.x + (w.seat ? 0.6 : 0.1) * Math.sin(w.yaw), z: w.z + (w.seat ? 0.6 : 0.1) * Math.cos(w.yaw) });

/** Whether a pet can lie at p: free of people, of the other pet and of the picture. eye: { x, z } or null; near: 0..1, less is allowed. */
export function lies(p, people, other, eye, near = 1) {
  if (people.some((w) => off(p, w, feet(w)) < FEET * near) || (other && far(p, other) < APART * near)) return false;
  return !eye || (far(p, eye) > EYE * near && people.every((w) => { const d = far(eye, w), k = Math.max(0, d - 1) / (d || 1); return off(p, eye, { x: eye.x + k * (w.x - eye.x), z: eye.z + k * (w.z - eye.z) }) > LINE * near; }));
}

export function createHomePets(first) {
  let floor = createFloor(first); const all = {}, make = () => ({ x: 0, z: 0, yaw: 0, speed: 0, here: false, path: [], goal: null, rests: null, bad: 0, again: 0, by: null, near: Infinity, stuck: 0, slip: 0 });
  for (const k of ['me', 'them']) all[k] = make();
  const ends = (p, yaw) => [1, -1].every((e) => floor.free(p.x + e * LONG * Math.sin(yaw), p.z + e * LONG * Math.cos(yaw), 0.08));
  /** The way it lies: as much toward its owner as there is room for the whole of it, or null. */
  function turned(p, owner) { const to = Math.atan2(owner.x - p.x, owner.z - p.z); for (const d of [0.5, -0.5, 0.9, -0.9, 0, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, Math.PI]) if (ends(p, to + d)) return to + d; return null; }
  /** A spot to lie: near its owner, beside them rather than behind their back, as far as it can get there. */
  function bed(pet, owner, people, other, eye) {
    const spots = []; for (let r = 0.6; r < 3.1; r += 0.15) for (let i = 0, n = Math.round(10 + 6 * r); i < n; i++) { const a = owner.yaw + (i / n) * 2 * Math.PI, p = { x: owner.x + r * Math.sin(a), z: owner.z + r * Math.cos(a) }; if (floor.free(p.x, p.z)) spots.push([r + 0.25 * Math.abs(Math.abs(turnTo(owner.yaw, a)) - 1.1) + (Math.abs(turnTo(owner.yaw, a)) > 1.8 ? 0.7 : 0) + 0.05 * far(p, pet), p]); }
    spots.sort((a, b) => a[0] - b[0]);
    for (const near of [1, 0.8]) { const shut = []; for (const [, p] of spots) { if (!lies(p, people, other, eye, near) || shut.some((q) => far(p, q) < 0.4)) continue; const yaw = turned(p, owner); if (yaw === null) continue; const way = floor.way([pet.x, pet.z], [p.x, p.z]), end = way.at(-1); if (end && Math.hypot(end[0] - p.x, end[1] - p.z) < 0.05) return { ...p, yaw, way }; shut.push(p); if (shut.length > 15) break; } } // one cannot get there: nor right beside it
    return null;
  }
  function go(pet, x, z, way = floor.way([pet.x, pet.z], [x, z])) { pet.goal = { x, z }; pet.path = way; pet.again = 0.35; pet.near = Infinity; }
  function move(dt, pet, owner, people, other, eye) {
    const hand = pet.by && people[pet.by === 'me' ? 0 : 1];
    if (!pet.here) { const b = besides(owner, { gap: 0.6 }), [x, z] = floor.ground(b.x, b.z); Object.assign(pet, { x, z, yaw: owner.yaw, speed: 0, here: true, path: [], goal: null, rests: null }); }
    pet.again -= dt;
    if (hand) { // to the hand of whoever strokes it
      const b = besides(hand, pet.by === pet.id ? { side: -1, gap: 0.46, ahead: 0.45 } : { side: -1, gap: 0.16, ahead: 0.66 }), [x, z] = floor.ground(b.x, b.z); pet.rests = null; if (!pet.goal || Math.hypot(pet.goal.x - x, pet.goal.z - z) > 0.1) go(pet, x, z);
    } else if (owner.speed > 0.2) { // along with its owner
      pet.rests = null; const b = besides(owner, { gap: 0.55, ahead: 0.2 }), [x, z] = floor.ground(b.x, b.z), d = Math.hypot(x - pet.x, z - pet.z); if (pet.again <= 0 && (d > STARTS || pet.path.length)) go(pet, x, z);
    } else {
      const bad = pet.rests && !lies(pet.rests, people, other, eye, 0.7); pet.bad = bad ? pet.bad + dt : 0; // whoever turns the picture does not chase it about: only when it stays in the way
      if ((!pet.rests || pet.bad > 1.2 || far(pet.rests, owner) > 3.4) && pet.again <= 0) { const b = bed(pet, owner, people, other, eye); pet.bad = 0; pet.again = 1; if (b) { pet.rests = b; go(pet, b.x, b.z, b.way); } }
    }
    let v = 0, to = null; const [next] = pet.path;
    if (next) {
      let dx = next[0] - pet.x, dz = next[1] - pet.z; const d = Math.hypot(dx, dz), last = pet.path.length === 1, left = last ? d : d + 1; v = Math.min(FAST, Math.max(0.35, Math.min(owner.speed + 0.5 + 0.9 * left, last ? 0.3 + 4 * d : 9)));
      if (d < pet.near - 0.02) { pet.near = d; pet.stuck = 0; } else if ((pet.stuck += dt) > 0.5) { pet.stuck = 0; pet.slip = 1; } if (pet.slip > 0) pet.slip -= dt; // a narrow way with somebody in it: then past their legs after all
      if (d > 1e-4) { // round people, not through them
        if (pet.slip <= 0) for (const w of people) { const ox = pet.x - w.x, oz = pet.z - w.z, o = Math.hypot(ox, oz) || 1; if (o > ROUND + 0.15 || (dx * ox + dz * oz) / (d * o) > -0.2) continue; const t = Math.sign(ox * dz - oz * dx) || 1, [px, pz] = [(-oz / o) * t + 0.4 * (ox / o), (ox / o) * t + 0.4 * (oz / o)], l = Math.hypot(px, pz) / d; if (floor.free(pet.x + 0.1 * (px / l / d), pet.z + 0.1 * (pz / l / d), 0.2)) { dx = px / l; dz = pz / l; } }
        const step = Math.min(d, v * dt), x = pet.x + (dx / d) * step, z = pet.z + (dz / d) * step; if (floor.free(x, z, 0.2) || !floor.free(pet.x, pet.z, 0.2)) { pet.x = x; pet.z = z; } else pet.path = floor.way([pet.x, pet.z], [pet.goal.x, pet.goal.z]); if (d > 0.03) to = Math.atan2(dx, dz);
        if (Math.hypot(next[0] - pet.x, next[1] - pet.z) < 0.03) { pet.path.shift(); pet.near = Infinity; }
      } else pet.path.shift();
    }
    if (to === null) to = hand ? Math.atan2(hand.x - pet.x, hand.z - pet.z) : pet.rests && !pet.path.length ? pet.rests.yaw : null;
    if (to !== null) pet.yaw += turnTo(pet.yaw, to) * (1 - Math.exp(-(next ? 9 : 4) * dt));
    pet.speed += ((pet.path.length ? v : 0) - pet.speed) * (1 - Math.exp(-dt / 0.08)); if (pet.speed < 0.04) pet.speed = 0;
  }
  return {
    settle(plan) { floor = createFloor(plan); for (const p of Object.values(all)) { p.path = []; p.goal = p.rests = null; if (p.here) [p.x, p.z] = floor.ground(p.x, p.z); } },
    tick(dt, { me, them }, has = { me: true, them: true }, eye = null) {
      const people = [me, them].filter(Boolean), e = eye && { x: eye[0], z: eye[1] };
      for (const [k, o, owner] of [['me', 'them', me], ['them', 'me', them]]) { const pet = all[k]; pet.id = k; if (!has[k] || !owner) { pet.here = false; continue; } const q = all[o]; move(dt, pet, owner, people, has[o] && q.here ? (q.rests ?? q) : null, e); }
    },
    /** They were led elsewhere meanwhile, as at a game: they are beside their owners again at the next tick. */
    forget() { for (const p of Object.values(all)) p.here = false; },
    at(whose, by = null) { const p = all[whose]; if (p.by !== by) { p.by = by; p.goal = null; p.path = []; p.again = 0; } return { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed }; },
  };
}
