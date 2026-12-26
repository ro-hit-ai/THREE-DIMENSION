// Sitting down while out together (docs/WORLD.md): at the beach, in the mountains and on the rooftop. Everyone sits down and stands up for themselves; whoever does
// walks there, and the picture goes along. Only the number of the seat is sent. No DOM and no three.js here, so the tests run in node.
import { byArrival } from '../rooms/group.js';
import { turnTo } from './lobby.js';

const WALK = 1.9, AGAIN = 2;

/** @param me () -> our id in the room; send (data) to the others; onChange () a seat was taken or left */
export function createSitting({ me, send, onChange = () => {} }) {
  let plan = null, wait = 0, middle = [0, 0];
  const taken = new Map(), at = new Map(); // who ('me' or an id) -> their seat; -> where they are now, in the place itself
  const whose = (n, but) => [...taken].find(([id, s]) => s === n && id !== but)?.[0];
  const free = () => (plan?.seats ?? []).findIndex((_, n) => whose(n) === undefined);
  const tell = () => { wait = AGAIN; send({ sit: taken.get('me') ?? null }); };
  const put = (id, n) => { if (n === null) taken.delete(id); else taken.set(id, n); onChange(); };
  function clear() { const had = taken.size; taken.clear(); at.clear(); middle = [0, 0]; if (had) onChange(); }
  const step = (p, to, dt) => {
    const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), go = Math.min(d, WALK * dt * Math.min(1, d / 0.4 + 0.25)), k = 1 - Math.exp(-7 * dt);
    if (d > 1e-4) { p.x += (dx / d) * go; p.z += (dz / d) * go; }
    p.there = d - go < 0.04; p.speed = dt > 0 && !p.there ? go / dt : 0; p.yaw += turnTo(p.yaw, p.there || d < 0.25 ? to.yaw : Math.atan2(dx, dz)) * k;
  };
  /** To a seat with a `by` one goes there first, in a bend round what stands on the way, and sits down backwards; and leaves it the same way. */
  function go(p, goal, dt) {
    if (p.seat && p.seat !== goal) { step(p, p.seat.by, dt); if (Math.hypot(p.seat.by.x - p.x, p.seat.by.z - p.z) < 0.12) p.seat = null; p.there = false; return; }
    if (!goal.by || p.seat === goal) { step(p, goal, dt); if (p.seat) { p.there = true; p.speed = 0; } return; }
    const { x, z, yaw } = goal.by, d = Math.hypot(x - p.x, z - p.z), out = Math.min(0.8, 0.5 * Math.max(0, d - 0.3));
    step(p, { x: x + out * Math.sin(yaw), z: z + out * Math.cos(yaw), yaw }, dt); if (d < 0.06 && Math.abs(turnTo(p.yaw, yaw)) < 0.5) p.seat = goal; p.there = false;
  }
  return {
    /** Where one is: a place's entry in places/sits.js, or null where there is nothing to sit on. */
    begin(sits) { plan = sits ?? null; clear(); },
    clear,
    get can() { return !!plan && (taken.has('me') || free() >= 0); },
    get seated() { return taken.has('me'); },
    get any() { return taken.size > 0; },
    toggle() { if (!plan) return; const n = free(); if (taken.has('me')) put('me', null); else if (n >= 0) put('me', n); else return; tell(); },
    /** On a certain seat, if it is free: for a table set for two. */
    sit(n) { if (!plan?.seats[n] || whose(n, 'me') !== undefined || taken.get('me') === n) return; put('me', n); tell(); },
    take(id, data) {
      if (!plan || !data || !('sit' in data)) return;
      const n = data.sit; if (n === null) { if (taken.has(id)) put(id, null); return; }
      if (!Number.isInteger(n) || !plan.seats[n] || taken.get(id) === n) return;
      const other = whose(n, id);
      if (other === 'me') { if (byArrival(me() ?? '', id) < 0) { tell(); return; } const next = plan.seats.findIndex((_, i) => i !== n && whose(i) === undefined); taken.set(id, n); put('me', next < 0 ? null : next); tell(); return; } // both at once: whoever came first keeps it
      if (other !== undefined) taken.delete(other);
      put(id, n);
    },
    /** Every frame. ids: 'me' and the others, places: where they stand as long as nobody sits. -> where each is on the stage, or null when all is as usual. */
    tick(dt, ids, places) {
      for (const id of [...taken.keys()]) if (!ids.includes(id)) put(id, null);
      for (const id of [...at.keys()]) if (!ids.includes(id)) at.delete(id);
      if (taken.has('me') && (wait -= dt) <= 0) tell(); // for someone who came later
      const on = !!plan && taken.size > 0, to = on ? plan.middle : [0, 0], k = 1 - Math.exp(-2.4 * dt); let up = 0;
      const goals = ids.map((id, i) => { const n = taken.get(id); return n !== undefined ? plan.seats[n] : on ? plan.stand[up++] ?? plan.stand.at(-1) : places[i]; });
      if (!on && !at.size) return null;
      middle = middle.map((v, i) => v + (to[i] - v) * k);
      let still = !on && Math.hypot(...middle) < 0.01;
      const out = ids.map((id, i) => {
        let p = at.get(id); if (!p) at.set(id, (p = { x: places[i].x, z: places[i].z, yaw: places[i].yaw, speed: 0, there: false, seat: null }));
        go(p, goals[i], dt); still &&= p.there && Math.abs(turnTo(p.yaw, goals[i].yaw)) < 0.02;
        return { x: p.x - middle[0], z: p.z - middle[1], yaw: p.yaw, speed: p.speed, sit: taken.has(id) && p.there ? goals[i].high : null };
      });
      if (still) { at.clear(); middle = [0, 0]; return null; }
      return out;
    },
    get middle() { return middle; },
  };
}
