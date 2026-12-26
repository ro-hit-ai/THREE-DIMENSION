// Tea at home (docs/MY_PLACE.md, "Friends come to visit"): a pot on the nearest table, and for each of the two a cup within reach of the right hand (avatar/hold.js). A sofa's low table is
// too far for a sitting arm, so the cup stands on a slim side table whose top reaches over the knees; at a dining table it stands on that one. None of it is in the plan: it goes when the tea is over.
//
//   const [mine, theirs] = teaSeats(plan, company.seats)      // where to sit for it: two seats near each other, a pot's table near by; or null in a flat without two seats
//   const tea = createTea({ plan, seats: [mine, theirs], calm })   // seats as company.seats has them, seats[0] is ours
//   flat.group.add(tea.group)                                 // everything is in the flat's own metres
//   tea.set(doing.state, true); tea.tick(dt); tea.dispose()   // as places/doingView.js, and the same fields:
//   tea.cups[i], rest[i], rims[i], seats[i], tools (none)     // avatar.setHold(cups[i], { ...cups[i].userData.shape, meet: flat.group.localToWorld(tea.meets[i].clone()) })
//   tea.meets[i]                                              // where the cup goes for a toast: one spot for both when they sit near enough (tea.near), else each lifts it toward the other
//   tea.tables                                                // ids of the pieces it stands on: between(plan, eye, face, [...seats, ...tea.tables]), so the table is not taken away under the cups
//   tea.spots                                                 // the two places of the cups on their tables, [x, y, z]
import * as THREE from 'three';
import { BASE, HOLD, createCup, createSteam, saucer, solid } from '../places/doingView.js';
import { createKit, pipe } from '../places/kit.js';
import { settle, toRoom } from './plan.js';
import { PIECES } from './pieces.js';

/** By choice; the fields are those of CUPS (places/doingView.js). */
export const TEAS = {
  chai: { low: 0.026, top: 0.035, tall: 0.088, grip: 0.037, glass: true, drink: '#c07a40', face: '#dba468', hot: 1 },
  green: { low: 0.028, top: 0.045, tall: 0.062, grip: 0.069, cup: '#cfdcc9', drink: '#a9b45a', face: '#c9cf7a', saucer: 0.078, hot: 1 },
  black: { low: 0.027, top: 0.047, tall: 0.06, grip: 0.071, cup: '#fbf4e6', drink: '#7a3214', face: '#a8481c', ring: '#c4662b', saucer: 0.08, hot: 1 },
  coffee: { low: 0.032, top: 0.04, tall: 0.084, grip: 0.065, cup: '#34506a', drink: '#3a2013', face: '#5b3520', hot: 1 },
};
/** What each may pick, for THINGS.visit in world/doing.js. */
export const TEA_CHOICES = { chai: 'Masala chai', green: 'Green tea', black: 'Black tea', coffee: 'Coffee' };

const AHEAD = 0.41, ASIDE = 0.1, HANDLE = -0.4, UP = 0.24; // as avatar/hold.js needs it: the cup before one and to one's right, its handle a little toward one; how high over the seat its table is
const NEAR = 1.3, TRAY = 0.118, FAR = 2.2; // metres: so near two cups can touch; half the pot's tray; so far away a table still counts as theirs
const ways = (s) => { const a = Math.sin(s.yaw), c = Math.cos(s.yaw); return (ahead, right) => [s.x + ahead * a - right * c, s.z + ahead * c + right * a]; };

/** Tables one sits at: how high, and whether there is room for a cup at a spot (in the table's own metres). The bowl in the middle of the dining table is in the way. */
const TABLES = { dining: { high: 0.75, on: (x, z) => (x / 0.73) ** 2 + (z / 0.39) ** 2 < 1 && Math.hypot(x, z) > 0.24 }, desk: { high: 0.75, on: (x, z) => x > -0.3 && x < 0.24 && Math.abs(z) < 0.23 } };
const within = (p, x, z) => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.turn), s = Math.sin(p.turn); return [dx * c - dz * s, dx * s + dz * c]; };
const gifts = (plan) => plan.pieces.filter((o) => PIECES[o.kind].on === 'small'), bare = (plan, x, z, more) => !gifts(plan).some((o) => Math.hypot(o.x - x, o.z - z) < PIECES[o.kind].size[0] / 2 + more);
/** Where the cups go: on the table one sits at, as near as can be to where the hand expects it, or on a side table. */
function cupSpots(plan, seats) {
  const out = [];
  for (const s of seats) {
    const at = ways(s); let best = null, table = null, least = Infinity;
    for (const t of plan.pieces) {
      const T = TABLES[t.kind]; if (!T || T.high - s.high > 0.4) continue;
      for (let a = 0.33; a < 0.56; a += 0.02) for (let r = -0.1; r < 0.21; r += 0.02) { const [x, z] = at(a, r), far = Math.hypot(a - AHEAD, r - ASIDE); if (far < least && T.on(...within(t, x, z)) && bare(plan, x, z, 0.08) && out.every((o) => Math.hypot(o.at[0] - x, o.at[2] - z) > 0.19)) { least = far; best = [x, T.high, z]; table = t.id; } }
    }
    if (best) out.push({ at: best, on: true, table }); else { const [x, z] = at(AHEAD, ASIDE); out.push({ at: [x, s.high + UP, z], on: false }); }
  }
  return out;
}

/** Two seats for a talk over tea, from company.seats: near each other, not on a bed, and a table for the pot near by. now: ids of where the two sit already, which count more. */
export function teaSeats(plan, seats, now = []) {
  const kind = (s) => plan.pieces.find((p) => p.id === s.piece)?.kind, tables = plan.pieces.filter((p) => PIECES[p.kind].top); let best = null, least = Infinity;
  for (const a of seats) for (const b of seats) {
    if (a === b) continue; const d = Math.hypot(a.x - b.x, a.z - b.z), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const to = Math.atan2(b.x - a.x, b.z - a.z), turned = (yaw, way) => 1 - Math.cos(yaw - way), away = turned(a.yaw, to) + turned(b.yaw, to + Math.PI); // 0: face to face, 2: side by side
    const cost = Math.max(0, 0.62 - d) * 20 + Math.max(0, d - 0.9) * 1.6 + 0.35 * away + (Math.hypot(...[0, 1].map((k) => ways(a)(0.5, 0)[k] - ways(b)(0.5, 0)[k])) < 0.45) * 2 + (kind(a) === 'bed') * 4 + (kind(b) === 'bed') * 4 + Math.min(3, ...tables.map((t) => Math.hypot(t.x - mx, t.z - mz))) * 0.5 - (now[0] === a.id) * 1.2 - (now[1] === b.id) * 1.2;
    if (cost < least) { least = cost; best = [a, b]; }
  }
  return best;
}

/** Where the pot stands: { x, y, z, turn, own }: on the nearest table of the flat with room for it, or (own) on a little table beside the two. */
export function potSpot(plan, seats, cups = cupSpots(plan, seats)) {
  const mx = (seats[0].x + seats[1].x) / 2, mz = (seats[0].z + seats[1].z) / 2; let best = null, least = FAR;
  for (const t of plan.pieces) for (const [x0, z0, x1, z1] of PIECES[t.kind].top?.free ?? []) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const [x, z] = toRoom(t, x0 + TRAY + (i / 6) * (x1 - x0 - 2 * TRAY), z0 + TRAY + (j / 6) * (z1 - z0 - 2 * TRAY)), far = Math.hypot(x - mx, z - mz), y = PIECES[t.kind].top.high;
    if (far < least && bare(plan, x, z, TRAY + 0.01) && cups.every((c) => Math.hypot(c.at[0] - x, c.at[2] - z) > (c.on ? 0.205 : y > 0.5 ? 0.3 : 0))) { least = far; best = { x, y, z, turn: Math.atan2(mx - x, mz - z), own: false, table: t.id }; }
  }
  if (best) return best;
  const clear = (x, z) => seats.every((s) => [0, 0.25, 0.5].every((k) => { const [px, pz] = ways(s)(k, 0); return Math.hypot(px - x, pz - z) > 0.44; }));
  for (let r = 0.5; r < 2.4; r += 0.1) for (let i = 0; i < 16; i++) { const t = (i / 16) * 2 * Math.PI, x = mx + r * Math.sin(t), z = mz + r * Math.cos(t), p = clear(x, z) && settle({ id: 'tea', kind: 'sidelamp', cover: 0, x, z, turn: 0 }, plan.pieces, 0); if (p) return { x: p.x, y: 0.46, z: p.z, turn: Math.atan2(mx - p.x, mz - p.z), own: true }; }
  return null;
}

/** The room's light, near enough for small things: they are lit for where they stand. */
const lightOf = (plan, x, z) => (plan.light === 'day' ? { sky: '#fff8ee', soil: '#d8c2a6', all: 0.78, lamps: [{ at: [x + 0.8, 2.3, z + 0.8], colour: '#fff4e2', power: 0.55, reach: 2.4 }] } : { sky: '#cbb2a0', soil: '#8f6a50', all: 0.62, lamps: [{ at: [x + 0.6, 1.9, z + 0.7], colour: '#ffc68c', power: 0.85, reach: 1.6 }] });

/** A pipe that gets thinner along its way, from r0 to r1. */
function spout(points, r0, r1, n = 10, steps = 18) {
  const way = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), g = pipe(points, r0, n, steps), at = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) { const t = Math.floor(i / (n + 1)) / steps; way.getPointAt(t, c); v.fromBufferAttribute(at, i).sub(c).multiplyScalar(1 + (r1 / r0 - 1) * t).add(c); at.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/** A side table for one: its top over the knees, its post to the right of them, its foot under the seat's edge. */
function sideTable(s, high, light) {
  const kit = createKit(light), inside = { at: [s.x, 0, s.z], turn: [0, s.yaw, 0] }, x = -(ASIDE + 0.03), z = AHEAD + 0.03, post = -0.31, back = z + 0.03, brass = '#b08a4a', o = { inside, floor: false }; // one looks along +z, so one's right is -x
  kit.add(kit.turned([[0.001, -0.02], [0.155, -0.02], [0.165, -0.014], [0.165, -0.004], [0.157, 0], [0.001, 0]], 40), '#7b4c2d', { at: [x, high, z], ...o }).add(kit.ring(0.162, 0.0035, 40), brass, { at: [x, high, z], turn: [Math.PI / 2, 0, 0], ...o });
  kit.add(pipe([[x, high - 0.026, z], [post + 0.03, high - 0.026, back], [post, high - 0.06, back], [post, 0.05, back], [post, 0.012, back]], 0.011, 8, 28), brass, o).add(kit.turned([[0.001, 0], [0.12, 0], [0.12, 0.008], [0.02, 0.016], [0.001, 0.016]], 32), brass, { at: [post, 0, back], ...o });
  kit.under(s.x + post * Math.cos(s.yaw) + back * Math.sin(s.yaw), s.z - post * Math.sin(s.yaw) + back * Math.cos(s.yaw), 0.36, 0.36, 0.5); return solid(kit);
}
/** The pot on its tray, with sugar and biscuits; its own little table under it when there is no other. */
function service(spot, light, coffee) {
  const kit = createKit(light), inside = { at: [spot.x, 0, spot.z], turn: [0, spot.turn, 0] }, o = { inside, floor: false }, y = spot.y, put = (g, c, at, more = {}) => kit.add(g, c, { at, ...o, ...more }), glaze = coffee ? '#34506a' : '#e9dfcc', trim = '#b08a4a';
  if (spot.own) { put(kit.turned([[0.001, -0.022], [0.19, -0.022], [0.2, -0.012], [0.19, 0], [0.001, 0]], 40), '#7b4c2d', [0, y, 0]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; put(pipe([[0.07 * Math.cos(a), y - 0.02, 0.07 * Math.sin(a)], [0.17 * Math.cos(a), 0, 0.17 * Math.sin(a)]], 0.011, 8, 3), '#5d3a25', [0, 0, 0]); } kit.under(spot.x, spot.z, 0.6, 0.6, 0.5); }
  put(kit.turned([[0.001, 0], [0.108, 0], [0.118, 0.014], [0.114, 0.015], [0.105, 0.005], [0.001, 0.005]], 40), trim, [0, y, 0]);
  const T = y + 0.005, X = -0.022, Z = -0.012; // the pot, a little to one side of the tray
  if (coffee) { // tall, with a narrow neck
    put(kit.turned([[0.001, 0], [0.05, 0], [0.056, 0.01], [0.05, 0.08], [0.036, 0.125], [0.042, 0.15], [0.038, 0.15], [0.001, 0.148]], 32), glaze, [X, T, Z]); put(kit.turned([[0.001, 0.02], [0.008, 0.017], [0.008, 0.008], [0.036, 0.004], [0.036, 0], [0.001, 0]], 24), glaze, [X, T + 0.149, Z]);
    put(spout([[0.045, 0.045, 0], [0.075, 0.07, 0], [0.078, 0.12, 0], [0.098, 0.14, 0]], 0.011, 0.006), glaze, [X, T, Z], { turn: [0, -0.7, 0] }); put(pipe([[-0.036, 0.13, 0], [-0.082, 0.125, 0], [-0.085, 0.07, 0], [-0.05, 0.035, 0]], 0.0055, 8, 18), trim, [X, T, Z], { turn: [0, -0.7, 0] });
  } else { // round, with a bamboo handle over it
    put(kit.turned([[0.001, 0], [0.036, 0], [0.04, 0.006], [0.062, 0.03], [0.068, 0.055], [0.058, 0.082], [0.034, 0.096], [0.001, 0.096]], 36), glaze, [X, T, Z]); put(kit.turned([[0.001, 0.026], [0.008, 0.023], [0.009, 0.015], [0.005, 0.01], [0.032, 0.004], [0.034, 0], [0.001, 0]], 28), glaze, [X, T + 0.095, Z]);
    put(spout([[0.055, 0.038, 0], [0.085, 0.052, 0], [0.094, 0.082, 0], [0.108, 0.098, 0]], 0.013, 0.0065), glaze, [X, T, Z], { turn: [0, -0.7, 0] }); put(pipe([[-0.05, 0.08, 0], [-0.052, 0.13, 0], [0, 0.165, 0], [0.052, 0.13, 0], [0.05, 0.08, 0]], 0.0048, 8, 26), '#a9743c', [X, T, Z], { turn: [0, -0.7, 0] });
  }
  const sx = 0.06, sz = 0.052; put(kit.turned([[0.001, 0], [0.018, 0], [0.028, 0.02], [0.026, 0.02], [0.016, 0.005], [0.001, 0.005]], 24), glaze, [sx, T, sz]); for (const [a, b, h] of [[0, 0, 0.012], [0.01, 0.008, 0.013], [-0.01, 0.006, 0.012], [0.002, -0.01, 0.013]]) put(kit.box(0.011, 0.011, 0.011), a ? '#fffdf6' : '#d8b27c', [sx + a, T + h + 0.004, sz + b], { turn: [0.2, 9 * a + 1, 0.1] });
  const g = solid(kit); const [wx, wz] = toRoom({ kind: 'sidelamp', x: spot.x, z: spot.z, turn: spot.turn }, X + 0.105 * Math.cos(-0.7), Z - 0.105 * Math.sin(-0.7)); g.userData.spout = [wx, T + (coffee ? 0.14 : 0.1), wz]; return g;
}
const drop = (o) => { o?.traverse((m) => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); }); o?.removeFromParent(); };

/** See the top of this file. */
export function createTea({ plan, seats, calm = () => false }) {
  const group = new THREE.Group(); group.name = 'tea'; const places = cupSpots(plan, seats), spot = potSpot(plan, seats, places), far = Math.hypot(seats[0].x - seats[1].x, seats[0].z - seats[1].z), near = far < NEAR;
  const lights = seats.map((s) => lightOf(plan, s.x, s.z)), tables = places.map((p, i) => (p.on ? null : sideTable(seats[i], p.at[1], lights[i]))).filter(Boolean); tables.forEach((t) => { t.visible = false; group.add(t); });
  const rest = places.map(({ at: [x, y, z] }) => new THREE.Vector3(x, y + HOLD, z)), turns = seats.map((s) => s.yaw + HANDLE), rims = [null, null];
  const cups = rest.map((at, i) => { const o = new THREE.Group(); o.name = `cup ${i}`; o.position.copy(at); o.rotation.y = turns[i]; o.visible = false; group.add(o); return o; });
  const mx = (seats[0].x + seats[1].x) / 2, mz = (seats[0].z + seats[1].z) / 2, lift = Math.max(...places.map((p) => p.at[1])) + 0.34, ahead = (s) => ways(s)(0.44, 0);
  const meets = near ? (() => { const [p, q] = seats.map(ahead), m = new THREE.Vector3(0.5 * mx + 0.25 * (p[0] + q[0]), lift, 0.5 * mz + 0.25 * (p[1] + q[1])); return [m, m.clone()]; })()
    : seats.map((s) => { const [x, z] = ahead(s), d = Math.hypot(mx - x, mz - z) || 1; return new THREE.Vector3(x + (0.12 * (mx - x)) / d, s.high + UP + 0.36, z + (0.12 * (mz - z)) / d); });
  const now = [null, null], dishes = [null, null], served = [null, null], wanted = [1, 1]; let pot = null, brewed = null, steam = null, time = 0, warm = 0, on = false;
  function serve(i, key) {
    if (served[i] === key) return; served[i] = key; now[i]?.dispose(); now[i] = null; drop(dishes[i]); dishes[i] = null; rims[i] = null; if (!key) return;
    const d = TEAS[key]; now[i] = createCup(key, lightOf(plan, 0, 0), d); cups[i].add(now[i].group); rims[i] = { x: d.grip, z: 0, y: d.tall + BASE - HOLD, r: d.top }; cups[i].userData.shape = { rim: { ...rims[i], r: d.top + 0.0035 }, straw: null };
    if (d.saucer) { const s = dishes[i] = saucer(d.saucer, lightOf(plan, 0, 0)), a = turns[i]; s.position.set(rest[i].x + d.grip * Math.cos(a), places[i].at[1], rest[i].z - d.grip * Math.sin(a)); group.add(s); }
  }
  /** The pot: for coffee only when both drink coffee. */
  function brew(kind) {
    if (brewed === kind) return; brewed = kind; drop(pot); steam?.dispose(); pot = steam = null; if (!kind || !spot) return;
    pot = service(spot, lightOf(plan, spot.x, spot.z), kind === 'coffee'); steam = createSteam(0.028, 0.16); steam.mesh.position.set(...pot.userData.spout); group.add(pot, steam.mesh);
  }
  return {
    group, seats, cups, rest, rims, tools: [null, null], meets, near, spots: places.map((p) => p.at), pot: spot, tables: [...new Set([...places, spot ?? {}].map((p) => p.table).filter(Boolean))],
    /** state: of createDoing; first: whether 'me' sits on seats[0]. */
    set(state, first = true) {
      const begins = state.phase === 'on' && !on; on = state.phase === 'on'; const seen = on || state.phase === 'choose'; tables.forEach((t) => { t.visible = seen; }); brew(!seen ? null : on && state.mine === 'coffee' && state.theirs === 'coffee' ? 'coffee' : 'tea');
      for (const i of [0, 1]) {
        const me = (i === 0) === !!first; serve(i, on ? (me ? state.mine : state.theirs) : null); wanted[i] = me ? state.full.me : state.full.them; cups[i].visible = !!now[i];
        if (begins) { cups[i].position.copy(rest[i]); cups[i].rotation.set(0, turns[i], 0); now[i]?.fill(wanted[i]); }
      }
      if (begins) warm = 0;
    },
    tick(dt) {
      if (!brewed) return; const still = calm(); time += dt; warm = Math.min(1, warm + dt / 1.5); steam?.puff(time + 5, still ? 0 : 0.6);
      now.forEach((c, i) => { if (!c) return; const more = wanted[i] - c.level; if (more) c.fill(still || Math.abs(more) < 0.004 ? wanted[i] : c.level + more * (1 - Math.exp(-3 * dt))); c.puff(time, still ? 0 : 0.9 * c.hot * Math.min(1, 2.5 * c.level) * warm); });
    },
    dispose() { on = false; for (const i of [0, 1]) serve(i, null); brew(null); tables.forEach(drop); group.removeFromParent(); },
  };
}
