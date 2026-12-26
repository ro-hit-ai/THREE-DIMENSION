// The car drives by itself (docs/WORLD.md): it steers and pushes the pedal as a thumb on the round pad would, so the car's own rules hold (ride.js). It keeps
// left, goes gently round corners, never turns round on the spot and stops in front of the place. No DOM and no three.js.
import { turnTo } from './lobby.js';
import { LANE, along, leftOf, lengthOf, routeTo } from './roads.js';

export const CRUISE = 6.5, CORNER = 3.2, NO_TURN = 1000; // metres a second; what turning round costs in metres: so it goes on round the block instead
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Metres to go when it stands there. */
export const THERE = 3;

/** What to push now: [to the right, back]; arrived: it stands in front of the place. stop: false drives past, on a round through the town. */
export function autopilot(car, [x, z], stop = true) {
  const points = routeTo(car, [x, z], NO_TURN), all = lengthOf(points);
  if (stop && all < THERE) return { push: car.v > 0.15 ? [0, 1] : null, arrived: car.v <= 0.15 };
  const p = along(points, 4 + car.v * 0.45), [lx, lz] = leftOf(p.yaw), a = turnTo(car.yaw, Math.atan2(p.x + lx * LANE - car.x, p.z + lz * LANE - car.z));
  const bend = Math.abs(turnTo(car.yaw, along(points, 11).yaw)), want = Math.min(bend > 0.35 || Math.abs(a) > 0.35 ? CORNER : CRUISE, stop ? Math.max(0.9, Math.sqrt(3 * Math.max(0, all - THERE))) : CRUISE);
  return { push: [clamp(-a * 1.8, -1, 1), car.v < want - 0.2 ? -1 : car.v > want + 0.5 ? 1 : 0], arrived: false };
}
