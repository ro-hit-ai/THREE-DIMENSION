// Two people in one flat (docs/MY_PLACE.md, "Friends come to visit"): each page has a walker (walk.js) for both, and only where somebody wants to go is sent, so both pages show the same.
// Neither stands in the other, and a seat is one person's. No DOM and no three.js, so the tests play two pages against each other.
import { ROOM } from './plan.js';
import { besideSeat, canSit, createWalker, seatsOf } from './walk.js';
import { turnTo } from '../world/lobby.js';

const APART = 0.6, BESIDE = 0.8, AGAIN = 2, KEYS = 0.25, STUCK = 1.5; // metres between two; where one stops who walks up to the other; seconds: all is said again; while keys are held; until one slips past
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** @param plan the flat both are in; first: we live here; send (data) to the other page */
export function createCompany({ plan, first, send }) {
  const mine = createWalker(), theirs = createWalker(); let seats = [], goal = { to: null }, their = { to: null }, wait = AGAIN, keys = 0, pushed = false, stuck = 0, slip = 0; // goal: { to: [x, z] } or { seat: id }
  const me = mine.me, them = theirs.me, fits = (s) => canSit(mine.floor, s), spot = (w) => [w.x, w.z].map((v) => +v.toFixed(2));
  function know(next) { mine.settle(next); theirs.settle(next); seats = seatsOf(next).filter(fits); }
  know(plan);
  const door = [-ROOM.x + 0.55, -(ROOM.door[0] + ROOM.door[2] / 2)], [host, guest] = first ? [me, them] : [them, me];
  [guest.x, guest.z] = mine.floor.ground(...door); // the host has opened and stands a step further in
  let best = null; for (let r = 0.9; r < 6 && !best; r += 0.3) for (let i = 0; i < 12 && !best; i++) { const a = 0.6 + (i / 12) * 2 * Math.PI, p = mine.floor.ground(door[0] + r * Math.sin(a), door[1] + r * Math.cos(a)); if (Math.hypot(p[0] - guest.x, p[1] - guest.z) > BESIDE) best = p; }
  [host.x, host.z] = best ?? [guest.x, guest.z]; for (const [a, b] of [[host, guest], [guest, host]]) a.yaw = best ? Math.atan2(b.x - a.x, b.z - a.z) : 0;
  goal = { to: spot(me) }; their = { to: spot(them) };
  const tell = () => { wait = AGAIN; send({ walk: goal }); };
  /** Not into the other one: as near as one would stand to talk. */
  function beside([x, z], other, from) {
    const d = Math.hypot(x - other.x, z - other.z); if (other.seat || d >= BESIDE) return [x, z];
    const a = d > 0.05 ? Math.atan2(x - other.x, z - other.z) : Math.atan2(from.x - other.x, from.z - other.z);
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) { const p = [other.x + BESIDE * Math.sin(a + turn), other.z + BESIDE * Math.cos(a + turn)]; if (mine.floor.free(...p)) return p; }
    return [x, z];
  }
  function sit(id) {
    const s = seats.find((q) => q.id === id); if (!s) return; const free = (q) => q.id !== their.seat, near = (q) => Math.hypot(q.x - s.x, q.z - s.z);
    const to = free(s) ? s : seats.filter((q) => free(q) && q.piece === s.piece).sort((a, b) => near(a) - near(b))[0] ?? seats.filter(free).sort((a, b) => near(a) - near(b))[0]; if (!to) return; // where the other one sits already: beside them
    goal = { seat: to.id }; mine.sit(to); tell();
  }
  const aim = () => (their.to ? { x: their.to[0], z: their.to[1] } : them); // where the other one will stand
  function go(x, z) { const to = beside(beside(mine.floor.ground(x, z), them, me), aim(), me).map((v) => +v.toFixed(2)); goal = { to }; mine.go(...to); tell(); }
  /** Whoever walks keeps an arm's length from the other, a little to the side, so that two who meet pass each other. */
  function apart(dt) {
    const d = far(me, them); if (me.seat || them.seat || d >= APART || slip > 0) return;
    const nx = d > 1e-3 ? (me.x - them.x) / d : 1, nz = d > 1e-3 ? (me.z - them.z) / d : 0, a = mine.going || pushed, b = theirs.going, both = a === b, by = Math.min(APART - d, 2 * dt);
    for (const [w, who, sign] of [[a || both, me, 1], [b || both, them, -1]]) { if (!w) continue; const k = by * (both ? 0.5 : 1), x = who.x + sign * k * (nx + 0.8 * nz), z = who.z + sign * k * (nz - 0.8 * nx); if (mine.floor.free(x, z)) { who.x = x; who.z = z; } }
    if (a || b) stuck += dt; if (stuck > STUCK) { stuck = 0; slip = 1.2; } // a narrow way: then past each other after all
  }
  return {
    me, them, go, sit,
    /** Where one can sit, as seatsOf gives them; whose is the other one's seat, or null. */
    get seats() { return seats; }, get theirSeat() { return their.seat ?? null; }, get mySeat() { return goal.seat ?? null; },
    stand() { if (goal.seat === undefined) return; const s = seats.find((q) => q.id === goal.seat), to = beside(s ? besideSeat(mine.floor, s) : [me.x, me.z], them, me).map((v) => +v.toFixed(2)); goal = { to }; mine.go(...to); tell(); },
    /** The other one comes in at the door, now or again. */
    arrive() { them.seat = null; [them.x, them.z] = mine.floor.ground(...door); them.yaw = Math.atan2(me.x - them.x, me.z - them.z); their = { to: spot(them) }; theirs.go(them.x, them.z); tell(); },
    /** Both stand beside each other at a spot, at once, without walking there: where they play a game. */
    gather([x, z]) {
      const at = [-0.45, 0.45].map((d) => mine.floor.ground(x + d, z).map((v) => +v.toFixed(2))); if (Math.hypot(at[0][0] - at[1][0], at[0][1] - at[1][1]) < APART) return; if (!first) at.reverse();
      [[mine, me], [theirs, them]].forEach(([w, who], i) => { who.seat = null; [who.x, who.z] = at[i]; w.go(...at[i]); }); goal = { to: at[0] }; their = { to: at[1] }; me.yaw = Math.atan2(them.x - me.x, them.z - me.z); them.yaw = Math.atan2(me.x - them.x, me.z - them.z); tell();
    },
    /** The flat has something new in it. */
    settle(next) { know(next); if (goal.seat && !me.seat) { const s = seats.find((q) => q.id === goal.seat); if (s) mine.sit(s); } else if (goal.to) mine.go(...goal.to); if (their.seat && !them.seat) { const s = seats.find((q) => q.id === their.seat); if (s) theirs.sit(s); } else if (their.to) theirs.go(...their.to); },
    take(data) {
      const w = data?.walk; if (!w || typeof w !== 'object') return;
      if (typeof w.seat === 'string') {
        const s = seats.find((q) => q.id === w.seat); if (!s || their.seat === s.id) return;
        if (goal.seat === s.id) { if (first) { tell(); return; } their = { seat: s.id }; theirs.sit(s); sit(s.id); return; } // both at once: it is the host's, on both pages
        their = { seat: s.id }; theirs.sit(s); return;
      }
      if (!Array.isArray(w.to) || w.to.length !== 2 || !w.to.every((v, i) => typeof v === 'number' && Math.abs(v) <= (i ? ROOM.z : ROOM.x))) return;
      if (their.to && Math.hypot(their.to[0] - w.to[0], their.to[1] - w.to[1]) < 0.02) return; // said again
      their = { to: w.to }; theirs.go(...w.to);
      if (!first && goal.to && !pushed && Math.hypot(goal.to[0] - w.to[0], goal.to[1] - w.to[1]) < APART) go(...goal.to); // both at once to the same spot: the guest stops beside it
    },
    /** Every frame. push: [x, z] of length 1 from the keys, or null. */
    tick(dt, push = null) {
      mine.tick(dt, push); theirs.tick(dt); if (slip > 0) slip -= dt; apart(dt);
      if (push) { pushed = true; if ((keys -= dt) <= 0) { keys = KEYS; goal = { to: spot(me) }; tell(); } } else if (pushed) { pushed = false; keys = 0; goal = { to: spot(me) }; tell(); }
      if ((wait -= dt) <= 0) tell(); // for a page that was not in the room yet
      if (far(me, them) < 2.2) for (const [w, a, b] of [[mine, me, them], [theirs, them, me]]) if (!w.going && !a.seat && a.speed === 0) a.yaw += turnTo(a.yaw, Math.atan2(b.x - a.x, b.z - a.z)) * (1 - Math.exp(-3 * dt)); // who stands together looks at each other
    },
    /** Close enough to greet. */
    get near() { return far(me, them) < 1.4; },
    /** Where each is on the stage, for ids 'me' and theirs: ourselves in the middle, the flat goes to (-me.x, 0, -me.z). */
    lay: (ids) => ids.map((id) => { const w = id === 'me' ? me : them; return { x: w.x - me.x, z: w.z - me.z, yaw: w.yaw, speed: w.speed, sit: w.seat ? w.seat.high : null }; }),
  };
}
