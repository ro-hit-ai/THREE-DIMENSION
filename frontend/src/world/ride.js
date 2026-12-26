// A car ride for two (docs/WORLD.md): one drives, the other rides along, and the wheel can be handed over. Goes over the room's line for two, as
// together.js does. What arrives is checked here. No DOM and no three.js, so the tests play two pages against each other.
import { turnTo } from './lobby.js';
import { NO_TURN, autopilot } from './autopilot.js';
import { GOALS } from './goals.js';
import { onward, routeTo } from './roads.js';
import { FIRST, FIRST_CAR, carOf, paintOf } from './paints.js';
import { REACH, atStop, stopAt, wayTo } from './stops.js';

export const TOP = 9, BACK = 2.5, BASE = 2.32, MOST = 0.55, RADIUS = 0.95; // metres a second forwards and backwards; between the axles; radians of the front wheels; what the car needs round its middle
const SEND = 0.125, PULL = 3, BRAKE = 8, ROLL = 1.4, ALONG = 1.5; // ALONG: how fast a kerb turns the car, radians a second
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fine = (v, most) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most;

/**
 * @param send (data) to the other page; first: whether we drive at first; start { x, z, yaw }; onRoad (x, z, r) -> [x, z], where the car may be (roads.js)
 */
export function createRide({ send, first, start, onRoad, paint = FIRST, model = FIRST_CAR, onChange = () => {}, onStop = () => {} }) {
  const car = { x: start.x, z: start.z, yaw: start.yaw, v: 0, steer: 0, rolled: 0 }; // rolled: metres in the last frame, for the wheels
  let driving = first, ask = 'none', handing = false, wait = 0, sent = '', to = null, stops = 0;
  let goal = null, auto = false, inside = null, wish = null; // goal: where it goes (goals.js), or null: round the town; auto: by itself; inside: the place both are in, the car waits outside; wish: where the other one would like to go
  // stops: how many were reached. ask: none | asked (by us) | asks (they do)
  const say = (d) => send({ ride: d }), where = () => [car.x, car.z, car.yaw, car.v, car.steer].map((v) => +v.toFixed(3));
  const set = (what) => { ask = what; onChange(); };
  let plan = null, planned = ''; // the way the car chose by itself: it keeps to it, for in the middle of a turn the nearest road is easily the wrong one
  function keepTo({ x, z }) { const k = `${goal} ${stops}`; plan = (k === planned && plan && onward(plan, car)) || routeTo(car, [x, z], NO_TURN); planned = k; return plan; }
  const known = (k) => typeof k === 'string' && Object.hasOwn(GOALS, k) ? k : null, trip = () => ({ to: goal, auto, in: inside, paint, car: model });
  /** Something about where we go is different: both pages show it at once. */
  const now = () => { sent = ''; wait = 0; onChange(); };
  function enter(k) { inside = k; goal = null; auto = false; car.v = car.rolled = 0; now(); }
  function drive(dt, push) {
    const [side, up] = push && !handing ? push : [0, 0], go = -up, slow = handing || (go && Math.sign(go) !== Math.sign(car.v) && Math.abs(car.v) > 0.1);
    if (slow || !go) { const less = (slow ? BRAKE : ROLL) * dt; car.v = Math.abs(car.v) <= less ? 0 : car.v - Math.sign(car.v) * less; } else car.v = clamp(car.v + go * PULL * dt, -BACK, TOP);
    const most = MOST / (1 + Math.abs(car.v) * 0.16); // gently when fast
    car.steer += clamp(-side * most - car.steer, -1.6 * dt, 1.6 * dt);
    const step = car.v * dt; car.yaw = turnTo(0, car.yaw + (step / BASE) * Math.tan(car.steer));
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), x = car.x + s * step, z = car.z + c * step, [rx, rz] = onRoad(x, z, RADIUS), off = Math.hypot(rx - x, rz - z);
    if (off > 1e-4 && step) car.v *= Math.max(0, 1 - (off / Math.abs(step)) * 6 * dt - (off > Math.abs(step) * 0.7 ? 12 * dt : 0)); // along a kerb one slows down, head on one stops
    if (off > 1e-4 && go > 0) { // whoever drives into a kerb is turned along it, and not left standing in front of it
      const a = Math.atan2(rx - x, rz - z), one = turnTo(car.yaw, a + Math.PI / 2), two = turnTo(car.yaw, a - Math.PI / 2), d = Math.abs(Math.abs(one) - Math.abs(two)) < 0.05 ? (one > 0 === car.steer >= 0 ? one : two) : Math.abs(one) < Math.abs(two) ? one : two;
      car.yaw = turnTo(0, car.yaw + clamp(d, -ALONG * dt, ALONG * dt));
    }
    car.rolled = (rx - car.x) * s + (rz - car.z) * c; car.x = rx; car.z = rz;
    if (handing && car.v === 0) { handing = false; driving = false; to = null; say({ yours: where(), n: stops, trip: trip() }); set('none'); }
  }
  function follow(dt) { // between two messages the car goes on as it did
    if (!to) { car.v = car.rolled = 0; return; }
    to.age += dt; if (to.age < 1) { to.yaw += ((to.v * dt) / BASE) * Math.tan(to.steer); to.x += Math.sin(to.yaw) * to.v * dt; to.z += Math.cos(to.yaw) * to.v * dt; } else to.v = 0;
    const far = Math.hypot(to.x - car.x, to.z - car.z) > 8, k = far ? 1 : 1 - Math.exp(-7 * dt), x = car.x, z = car.z, gone = far ? 0 : to.v * dt; // it drives on by itself and is only put right, so it does not trail behind
    car.x += Math.sin(to.yaw) * gone; car.z += Math.cos(to.yaw) * gone; car.x += (to.x - car.x) * k; car.z += (to.z - car.z) * k; car.yaw = turnTo(0, car.yaw + turnTo(car.yaw, to.yaw) * k); car.steer += (to.steer - car.steer) * k; car.v = to.v;
    car.rolled = far ? 0 : (car.x - x) * Math.sin(car.yaw) + (car.z - z) * Math.cos(car.yaw);
  }
  function read(s) { return Array.isArray(s) && s.length === 5 && fine(s[0], 500) && fine(s[1], 500) && fine(s[2], 7) && fine(s[3], TOP + 0.01) && fine(s[4], MOST + 0.01) ? { x: s[0], z: s[1], yaw: s[2], v: s[3], steer: s[4], age: 0 } : null; }
  return {
    car,
    get driving() { return driving; },
    get stops() { return stops; },
    get ask() { return ask; },
    /** They said yes, or we did: the car stops, then the other one drives. */
    get handing() { return handing; },
    get goal() { return goal; },
    get auto() { return auto; },
    get inside() { return inside; },
    get wish() { return wish; },
    /** The car's colour (paints.js). Whoever drives may change it; it stays when the wheel changes hands. */
    get paint() { return paint; },
    /** Which car it is (paints.js), as with the colour. */
    get model() { return model; },
    choose(k) { if (!driving || !carOf(k) || k === model) return; model = k; now(); },
    colour(k) { if (!driving || !paintOf(k) || k === paint) return; paint = k; now(); },
    /** Where it goes now, and the way there: by itself the car does not turn round. */
    get target() { return goal ? GOALS[goal] : stopAt(stops); },
    way() { if (!auto) { plan = null; return wayTo(car, this.target, 150); } return wayTo(car, this.target, NO_TURN, keepTo(this.target)); }, // on one's own one is seldom told to turn round either
    /** The place is reached, and one can go in. */
    get near() { return goal && !inside && Math.hypot(GOALS[goal].x - car.x, GOALS[goal].z - car.z) < REACH ? goal : null; },
    /** The driver chooses a place, or null for a round through the town; self: the car drives. Riding along one can only wish for it. */
    head(k, self = false) { if (inside || (k !== null && !known(k))) return; if (!driving) { if (k) say({ wish: k }); return; } goal = k; auto = !!self && !handing; wish = null; plan = null; now(); },
    /** The driver's answer to a wish. */
    grant(yes) { const k = wish; wish = null; if (yes && k) this.head(k, true); else onChange(); },
    /** Back to one's own hands. */
    takeOver() { if (driving && auto) { auto = false; now(); } },
    /** Into the place, once the car is there; and out again, which either of the two may say. */
    enter(open = false) { if (driving && this.near && (open || !GOALS[goal].door)) enter(goal); },
    back() { if (!inside) return; if (driving) { inside = null; now(); } else say({ back: true }); },
    /** Riding along: may we drive? Or not any more. */
    want(yes = true) { if (driving || (ask === 'asked') === yes) return; say({ ask: yes }); set(yes ? 'asked' : 'none'); },
    /** The driver's answer. */
    answer(yes) { if (!driving || ask !== 'asks') return; if (yes) { handing = true; auto = false; } else say({ no: true }); set('none'); },
    /** The other one is gone: whoever is left has the wheel. */
    alone() { wish = null; if (!driving) { driving = true; handing = false; to = null; set('none'); } else if (ask !== 'none' || handing) { handing = false; set('none'); } },
    take(data) {
      const r = data?.ride; if (!r || typeof r !== 'object') return;
      if (driving) { if (known(r.wish) && !inside) { wish = r.wish; onChange(); } if (r.back === true && inside) { inside = null; now(); } if (typeof r.ask === 'boolean' && !handing) set(r.ask ? 'asks' : 'none'); return; }
      const s = read(r.at ?? r.yours);
      if (Number.isInteger(r.n) && r.n >= 0 && r.n < 1e4 && r.n !== stops) { const more = r.n === stops + 1; stops = r.n; if (more) onStop(stops); onChange(); }
      if (r.trip && typeof r.trip === 'object') { const g = known(r.trip.to), i = known(r.trip.in), a = r.trip.auto === true, c = paintOf(r.trip.paint) ?? paint, m = carOf(r.trip.car) ?? model; if (g !== goal || i !== inside || a !== auto || c !== paint || m !== model) { paint = c; model = m; goal = g; inside = i; auto = a; onChange(); } }
      if (r.yours && s) { Object.assign(car, { x: s.x, z: s.z, yaw: s.yaw, v: 0, steer: s.steer }); driving = true; to = null; sent = ''; set('none'); } else if (s) to = s;
      if (r.no === true && ask === 'asked') set('no');
    },
    /** Every frame. push: [to the right, back], each -1..1, or null. */
    tick(dt, push = null) {
      if (!driving) { follow(dt); return; }
      if (push && auto) this.takeOver();
      if (inside) car.rolled = 0; else { const by = auto && !handing ? autopilot(car, keepTo(this.target), !!goal) : null; if (by?.arrived) { if (GOALS[goal].door) { auto = false; car.v = car.rolled = 0; now(); } else enter(goal); } else drive(dt, by ? by.push : push); }
      wait -= dt;
      if (driving && !goal && !inside && atStop(car, stops)) { stops++; sent = ''; wait = 0; onStop(stops); onChange(); }
      if (!driving || wait > 0) return;
      const at = where(), key = at.join(); if (key === sent && wait > -2) return; // standing still is said again now and then, for someone who came later
      wait = SEND; sent = key; say({ at, n: stops, trip: trip() });
    },
  };
}
