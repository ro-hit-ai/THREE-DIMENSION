// Where a selfie at home is taken from (docs/MY_PLACE.md): the two side by side, both faces in a square picture, the room behind them and nothing in front. No DOM and no three.js here.
//
//   selfieSpot(plan, company.me, company.them) -> { from: [x, y, z], to: [x, y, z], fov, me: { x, z, yaw, sit }, them: { x, z, yaw, sit } } or null in a flat too full for it
//
// All of it in the flat's own metres; fov: of a square camera, in degrees. me and them: where each is in the picture (sit: the seat's height or null, as company.lay has it): where they are now when they sit side by
// side, else standing next to each other near by, turned to the camera. Put them there for the picture only, let them look at `from`, render, and put them back. The camera is inside the room.
import { turnTo } from '../world/lobby.js';
import { between } from './between.js';
import { ROOM } from './plan.js';
import { createFloor } from './walk.js';

const FACE = 1.6, SAT = 0.74, GAP = 0.56, EDGE = 0.2; // metres: how high a face is standing, and over the seat; between two who stand for it; the camera from the wall
const LEAST = 28, MOST = 54, TURNED = 0.75; // degrees; radians a face may be turned from the camera
const FARS = [2.4, 2.1, 2.8, 1.8, 3.2, 1.5];

/** The picture of two in their places from direction a (radians, from them to the camera), or null when it cannot be: { cost, from, to, fov }. */
function shot(plan, two, a, stay, free) {
  const s = Math.sin(a), c = Math.cos(a), mx = (two[0].x + two[1].x) / 2, mz = (two[0].z + two[1].z) / 2, high = (two[0].y + two[1].y) / 2, side = (w) => (w.x - mx) * c - (w.z - mz) * s, deep = (w) => (w.x - mx) * s + (w.z - mz) * c;
  const apart = Math.abs(side(two[0]) - side(two[1])); if (apart < 0.4 || Math.abs(deep(two[0]) - deep(two[1])) > 0.7) return null; // one would hide the other
  const wide = Math.max(1.25, apart + 0.72, Math.abs(two[0].y - two[1].y) + 1.05); let best = null;
  FARS.forEach((far, n) => {
    const x = mx + far * s, z = mz + far * c; if (best || Math.abs(x) > ROOM.x - EDGE || Math.abs(z) > ROOM.z - EDGE || !free(x, z)) return;
    const fov = Math.max(LEAST, (2 * Math.atan(wide / 2 / (far - 0.25)) * 180) / Math.PI); if (fov > MOST) return; const from = [x, high + 0.12, z];
    for (const w of two) for (const [r, down] of [[0, 0], [0.15, 0.02], [-0.15, 0.02], [0, 0.32]]) if (between(plan, from, [w.x + r * c, w.y - down, w.z - r * s], stay).length) return;
    const back = Math.min(s > 0 ? (mx + ROOM.x) / s : s < 0 ? (mx - ROOM.x) / s : 99, c > 0 ? (mz + ROOM.z) / c : c < 0 ? (mz - ROOM.z) / c : 99); // metres of room behind them
    best = { cost: 0.12 * n + Math.max(0, 2.4 - back) * 0.35, from, to: [mx, high - 0.17, mz], fov };
  });
  return best;
}

/** See the top. me, them: { x, z, yaw, seat } as company has them, or { x, z, yaw, sit }. */
export function selfieSpot(plan, me, them) {
  const floor = createFloor(plan), sitting = (w) => w.seat?.high ?? w.sit ?? null, free = (x, z) => floor.free(x, z, 0.12), place = (x, z, yaw, sit) => ({ x, z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), sit });
  const pack = (b, two) => ({ from: b.from, to: b.to, fov: b.fov, me: place(two[0].x, two[0].z, two[0].yaw, two[0].sit), them: place(two[1].x, two[1].z, two[1].yaw, two[1].sit) });
  const sits = [me, them].map(sitting), now = [me, them].map((w, i) => ({ x: w.x, z: w.z, yaw: w.yaw, sit: sits[i], y: sits[i] === null ? FACE : sits[i] + SAT }));
  if (sits[0] !== null && sits[1] !== null && Math.hypot(me.x - them.x, me.z - them.z) < 1.35) { // where they sit
    const mid = me.yaw + turnTo(me.yaw, them.yaw) / 2, stay = [me.seat?.piece, them.seat?.piece].filter(Boolean); let best = null;
    for (let i = -5; i <= 5; i++) { const a = mid + i * 0.12, off = now.map((w) => Math.abs(turnTo(w.yaw, a))); if (Math.max(...off) > TURNED) continue; const b = shot(plan, now, a, stay, () => true); if (!b) continue; b.cost += 0.6 * Math.max(...off); if (!best || b.cost < best.cost) best = b; } // from the front, if one can
    if (best) return pack(best, now);
  }
  const mx = (me.x + them.x) / 2, mz = (me.z + them.z) / 2; let best = null, two = null;
  for (let r = 0; r <= 6 && !(best && best.cost < 0.25 * r); r += 0.25) for (let i = 0, n = r ? Math.max(8, Math.round(r * 14)) : 1; i < n; i++) {
    const x = mx + r * Math.sin((i / n) * 2 * Math.PI), z = mz + r * Math.cos((i / n) * 2 * Math.PI); if (!floor.free(x, z, 0.2)) continue;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 2 * Math.PI, dx = (Math.cos(a) * GAP) / 2, dz = (-Math.sin(a) * GAP) / 2; if (!floor.free(x + dx, z + dz, 0.2) || !floor.free(x - dx, z - dz, 0.2)) continue;
      const cost = 0.25 * r, sign = (me.x - them.x) * dx + (me.z - them.z) * dz < 0 ? -1 : 1; if (best && cost >= best.cost) continue; // each stays on their side of the other
      const pair = [sign, -sign].map((q) => ({ x: x + q * dx, z: z + q * dz, yaw: a - q * 0.12, sit: null, y: FACE })), b = shot(plan, pair, a, [], (px, pz) => free(px, pz)); if (b && (!best || b.cost + cost < best.cost)) { best = { ...b, cost: b.cost + cost }; two = pair; }
    }
  }
  return best && pack(best, two);
}
