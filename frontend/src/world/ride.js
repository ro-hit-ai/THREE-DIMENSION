// A car ride for two (docs/WORLD.md): one drives, the other rides along, and the wheel can be handed over. Goes over the room's line for two, as
// together.js does. What arrives is checked here. No DOM and no three.js, so the tests play two pages against each other.
import { turnTo } from './lobby.js';
import { atStop } from './stops.js';

export const TOP = 9, BACK = 2.5, BASE = 2.32, MOST = 0.55, RADIUS = 0.95; // metres a second forwards and backwards; between the axles; radians of the front wheels; what the car needs round its middle
const SEND = 0.125, PULL = 3, BRAKE = 8, ROLL = 1.4, ALONG = 1.5; // ALONG: how fast a kerb turns the car, radians a second
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fine = (v, most) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most;

/**
 * @param send (data) to the other page; first: whether we drive at first; start { x, z, yaw }; onRoad (x, z, r) -> [x, z], where the car may be (roads.js)
 */
export function createRide({ send, first, start, onRoad, onChange = () => {}, onStop = () => {} }) {
  const car = { x: start.x, z: start.z, yaw: start.yaw, v: 0, steer: 0, rolled: 0 }; // rolled: metres in the last frame, for the wheels
  let driving = first, ask = 'none', handing = false, wait = 0, sent = '', to = null, stops = 0; // stops: how many were reached. ask: none | asked (by us) | asks (they do)
  const say = (d) => send({ ride: d }), where = () => [car.x, car.z, car.yaw, car.v, car.steer].map((v) => +v.toFixed(3));
  const set = (what) => { ask = what; onChange(); };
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
    if (handing && car.v === 0) { handing = false; driving = false; to = null; say({ yours: where(), n: stops }); set('none'); }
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
    /** Riding along: may we drive? Or not any more. */
    want(yes = true) { if (driving || (ask === 'asked') === yes) return; say({ ask: yes }); set(yes ? 'asked' : 'none'); },
    /** The driver's answer. */
    answer(yes) { if (!driving || ask !== 'asks') return; if (yes) handing = true; else say({ no: true }); set('none'); },
    /** The other one is gone: whoever is left has the wheel. */
    alone() { if (!driving) { driving = true; handing = false; to = null; set('none'); } else if (ask !== 'none' || handing) { handing = false; set('none'); } },
    take(data) {
      const r = data?.ride; if (!r || typeof r !== 'object') return;
      if (driving) { if (typeof r.ask === 'boolean' && !handing) set(r.ask ? 'asks' : 'none'); return; }
      const s = read(r.at ?? r.yours);
      if (Number.isInteger(r.n) && r.n >= 0 && r.n < 1e4 && r.n !== stops) { const more = r.n === stops + 1; stops = r.n; if (more) onStop(stops); onChange(); }
      if (r.yours && s) { Object.assign(car, { x: s.x, z: s.z, yaw: s.yaw, v: 0, steer: s.steer }); driving = true; to = null; sent = ''; set('none'); } else if (s) to = s;
      if (r.no === true && ask === 'asked') set('no');
    },
    /** Every frame. push: [to the right, back], each -1..1, or null. */
    tick(dt, push = null) {
      if (!driving) { follow(dt); return; }
      drive(dt, push); wait -= dt;
      if (driving && atStop(car, stops)) { stops++; sent = ''; wait = 0; onStop(stops); onChange(); }
      if (!driving || wait > 0) return;
      const at = where(), key = at.join(); if (key === sent && wait > -2) return; // standing still is said again now and then, for someone who came later
      wait = SEND; sent = key; say({ at, n: stops });
    },
  };
}
