// Walking about at home (docs/MY_PLACE.md): where one can stand between the furniture, the way round it to a spot, and sitting down on what one can sit on.
// The plan says where things are. No DOM and no three.js here.
import { turnTo } from '../world/lobby.js';
import { PIECES } from './pieces.js';
import { ROOM, corners, stand, toRoom } from './plan.js';

const CELL = 0.12, BODY = 0.23, WALK = 1.35, NX = Math.floor((2 * (ROOM.x - BODY)) / CELL) + 1, NZ = Math.floor((2 * (ROOM.z - BODY)) / CELL) + 1;
const xOf = (i) => -ROOM.x + BODY + i * CELL, zOf = (j) => -ROOM.z + BODY + j * CELL;

/** What stands in the way of someone walking: all that is on the floor and higher than a rug. */
const solid = (plan) => plan.pieces.filter((p) => !['rug', 'wall', 'high'].includes(PIECES[p.kind].on)).map((p) => {
  const b = stand(p); if (p.kind === 'arc') { const [x, z] = toRoom(p, -0.55, 0); return { ...b, x, z, w: 0.4, d: 0.4 }; } // one walks under its arm
  return b;
});
const hits = (b, x, z, r) => { const dx = x - b.x, dz = z - b.z, s = Math.sin(b.turn), c = Math.cos(b.turn), a = Math.max(0, Math.abs(dx * c - dz * s) - b.w / 2), d = Math.max(0, Math.abs(dx * s + dz * c) - b.d / 2); return a * a + d * d < r * r; };

/** The ids of what stands within r metres of a spot. */
export const around = (plan, x, z, r) => plan.pieces.filter((p) => solid({ pieces: [p] }).some((b) => hits(b, x, z, r))).map((p) => p.id);
/** Where there is most room on the floor, for a game: [x, z]; of two alike the one nearer to the middle. */
export function openSpot(plan) {
  const blocks = solid(plan); let best = [0, 0], most = -Infinity;
  for (let x = 1.2 - ROOM.x; x <= ROOM.x - 1.2; x += 0.2) for (let z = 1.2 - ROOM.z; z <= ROOM.z - 1.2; z += 0.2) { let r = 0.2; while (r < 1.3 && !blocks.some((b) => hits(b, x, z, r))) r += 0.1; const good = r - 0.03 * Math.hypot(x, z); if (good > most) { most = good; best = [x, z]; } }
  return best;
}

/** What the room lets one do, for one plan: made anew when something was moved. */
export function createFloor(plan) {
  const blocks = solid(plan), open = new Uint8Array(NX * NZ);
  const free = (x, z, r = BODY) => Math.abs(x) <= ROOM.x - r && Math.abs(z) <= ROOM.z - r && !blocks.some((b) => hits(b, x, z, r));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) open[j * NX + i] = free(xOf(i), zOf(j)) ? 1 : 0;
  const cell = (x, z) => [Math.max(0, Math.min(NX - 1, Math.round((x + ROOM.x - BODY) / CELL))), Math.max(0, Math.min(NZ - 1, Math.round((z + ROOM.z - BODY) / CELL)))];
  /** The free cell nearest to a spot, or -1 in a room full of things. ok (cell): which count. */
  function nearest(x, z, ok = () => true) { let best = -1, least = Infinity; for (let n = 0; n < open.length; n++) if (open[n] && ok(n)) { const d = Math.hypot(xOf(n % NX) - x, zOf((n / NX) | 0) - z); if (d < least) { least = d; best = n; } } return best; }
  /** Whether one can go straight from a to b. */
  function clear([ax, az], [bx, bz]) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05); for (let i = 1; i <= n; i++) if (!free(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, BODY - 0.01)) return false; return true; }
  /** The cells one can reach from there, with how far they are and where one comes from. */
  function reach(start) {
    const far = new Float32Array(open.length).fill(Infinity), from = new Int32Array(open.length).fill(-1), rows = [[start]]; far[start] = 0; // rows[n]: cells about n steps away, so there is no list to sort
    for (let n = 0; n < rows.length; n++) for (const c of rows[n] ?? []) {
      if (Math.round(far[c] * 5) !== n) continue; const i = c % NX, j = (c / NX) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b, t = z * NX + x; if ((!a && !b) || x < 0 || z < 0 || x >= NX || z >= NZ || !open[t] || (a && b && !(open[j * NX + x] && open[z * NX + i]))) continue; const d = far[c] + (a && b ? 1.4142 : 1); if (d < far[t] - 1e-4) { far[t] = d; from[t] = c; (rows[Math.round(d * 5)] ??= []).push(t); } }
    }
    return { far, from };
  }
  return {
    free,
    /** The nearest spot one can stand on: for a pet, and after furnishing. */
    ground(x, z) { if (free(x, z)) return [x, z]; const n = nearest(x, z); return n < 0 ? [x, z] : [xOf(n % NX), zOf((n / NX) | 0)]; },
    /** The way from a to b, or to the nearest spot to b one can get to: a list of [x, z]. */
    way(a, b) {
      if (free(...b) && clear(a, b)) return [b];
      const begin = nearest(...a); if (begin < 0) return [];
      const { far, from } = reach(begin), goal = nearest(...b, (n) => far[n] < Infinity), list = []; for (let n = goal; n >= 0; n = from[n]) list.unshift([xOf(n % NX), zOf((n / NX) | 0)]);
      if (free(...b) && clear(list.at(-1), b)) list.push(b);
      const out = []; let at = a; for (let i = 0; i < list.length;) { let k = i; for (let q = list.length - 1; q > i; q--) if (clear(at, list[q])) { k = q; break; } out.push(list[k]); at = list[k]; i = k + 1; } // straight where one can
      return out;
    },
  };
}

/** Every seat of a plan: { id, x, z, yaw, high, front: where one stands before sitting down }. */
export function seatsOf(plan) {
  return plan.pieces.flatMap((p) => (PIECES[p.kind].seats ?? []).map((s, n) => {
    const [x, z] = toRoom(p, s.x, s.z), yaw = p.turn + s.yaw, b = stand(p), deep = Math.abs(s.yaw) > 1 ? b.w / 2 - Math.abs(s.x) : b.d / 2 - s.z, out = deep + BODY + 0.04;
    return { id: `${p.id}.${n}`, piece: p.id, x, z, yaw, high: s.high, front: [x + out * Math.sin(yaw), z + out * Math.cos(yaw)] };
  }));
}
/** The seat meant by pointing at (x, z) on a piece: the nearest of it one can get to. */
export function seatFor(plan, floor, piece, x, z) {
  return seatsOf(plan).filter((s) => s.piece === piece && canSit(floor, s)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
}
/** Where one stands before sitting down: in front of it, or beside it where a table is in the way. */
export function besideSeat(floor, s) { const a = floor.ground(...s.front); if (Math.hypot(a[0] - s.front[0], a[1] - s.front[1]) < 0.3) return a; const b = floor.ground(s.x, s.z), far = ([x, z]) => Math.hypot(x - s.x, z - s.z); return far(b) < far(a) ? b : a; }
export const canSit = (floor, s) => { const [x, z] = besideSeat(floor, s); return Math.hypot(x - s.x, z - s.z) < 1.05; };

/** The one who lives here: { x, z, yaw, speed, seat }. */
export function createWalker(at = { x: 0, z: 1, yaw: Math.PI }) {
  const me = { x: at.x, z: at.z, yaw: at.yaw, speed: 0, seat: null }; let path = [], toSeat = null, down = 0, plan = null, floor = null; // down: 0 on one's feet in front of the seat, 1 on it
  const face = (yaw, dt, k = 9) => { me.yaw += turnTo(me.yaw, yaw) * (1 - Math.exp(-k * dt)); };
  const feet = (s) => besideSeat(floor, s);
  return {
    me,
    get seated() { return me.seat; }, get going() { return path.length > 0 || !!toSeat; },
    /** Something was moved: one stands where there is room, and gets up from what is gone. */
    settle(nextPlan) { plan = nextPlan; floor = createFloor(plan); path = []; toSeat = null; if (me.seat) { const s = seatsOf(plan).find((q) => q.id === me.seat.id); if (s) { me.seat = s; me.x = s.x; me.z = s.z; me.yaw = s.yaw; return; } me.seat = null; down = 0; } [me.x, me.z] = floor.ground(me.x, me.z); },
    get floor() { return floor; },
    go(x, z) { toSeat = null; const from = me.seat ? feet(me.seat) : [me.x, me.z]; path = floor.way(from, [x, z]); if (me.seat) path.unshift(from); me.seat = null; },
    sit(s) { if (me.seat?.id === s.id) return; const from = me.seat ? feet(me.seat) : [me.x, me.z], to = feet(s); path = floor.way(from, to); if (me.seat) path.unshift(from); me.seat = null; toSeat = s; },
    stand() { if (!me.seat) return; path = [feet(me.seat)]; me.seat = null; },
    /** push: [x, z] of length 1 from the keys, or null. */
    tick(dt, push = null) {
      if (push) { toSeat = null; path = []; if (me.seat) { const f = feet(me.seat); me.seat = null; path = [f]; } }
      let v = 0;
      if (push && !path.length) {
        const step = WALK * dt, [x, z] = push, X = me.x + x * step, Z = me.z + z * step; v = WALK;
        if (floor.free(X, Z)) { me.x = X; me.z = Z; } else if (floor.free(X, me.z)) me.x = X; else if (floor.free(me.x, Z)) me.z = Z; else if (floor.free(me.x, me.z)) v = 0; else [me.x, me.z] = floor.ground(me.x, me.z); // along what is in the way
        face(Math.atan2(x, z), dt);
      } else if (path.length) {
        const [x, z] = path[0], dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), last = path.length === 1, step = Math.min(d, WALK * (last ? Math.min(1, 0.3 + d / 0.4) : 1) * dt);
        if (d > 1e-4) { me.x += (dx / d) * step; me.z += (dz / d) * step; if (d > 0.05) face(Math.atan2(dx, dz), dt); }
        v = dt > 0 ? step / dt : 0; if (d - step < 0.02) path.shift();
      } else if (toSeat) { // turn round first, then down
        face(toSeat.yaw, dt, 7); if (Math.abs(turnTo(me.yaw, toSeat.yaw)) < 0.35) { me.seat = toSeat; toSeat = null; }
      }
      if (me.seat) { const k = 1 - Math.exp(-7 * dt); me.x += (me.seat.x - me.x) * k; me.z += (me.seat.z - me.z) * k; face(me.seat.yaw, dt); }
      me.speed += (v - me.speed) * (1 - Math.exp(-dt / 0.08)); if (me.speed < 0.03) me.speed = 0;
      return me;
    },
  };
}
