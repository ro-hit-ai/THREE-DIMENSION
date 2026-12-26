// The rules of furnishing (docs/MY_PLACE.md): where a piece may stand, what is kept in this browser, and that whatever comes back from there is a flat one can
// live in. A plan is a small object of numbers, so that later a friend's page can be given one and build the same flat. No DOM and no three.js here.
import { COVERS, FLOORS, LIGHTS, PIECES, WALLS } from './pieces.js';

/** Half the width and depth of the room, and its height; the window in the back wall and the door in the left one: [along the wall, up, wide, high], the first from its middle. */
export const ROOM = { x: 4.4, z: 3.1, high: 2.8, window: [-3.5, 0.3, 4.6, 2.2], door: [-2.5, 0, 0.96, 2.12] };
export const MOST = 40, KEY = 'myPlace', STEP = Math.PI / 12;
/** The four walls: where the middle is, and how a thing on it is turned. */
const SIDES = [[0, -ROOM.z, 0, ROOM.x], [ROOM.x, 0, -Math.PI / 2, ROOM.z], [0, ROOM.z, Math.PI, ROOM.x], [-ROOM.x, 0, Math.PI / 2, ROOM.z]];
const HOLES = { 0: ROOM.window, 3: ROOM.door }, INTO = { x: -ROOM.x + 0.45, z: 2.02, turn: 0, w: 0.9, d: 0.9, low: 0, top: 2, id: 'door' }; // the floor inside the door stays free
const AIR = 0.004; // two that touch do not overlap

const turned = (x, z, turn) => [x * Math.cos(turn) + z * Math.sin(turn), z * Math.cos(turn) - x * Math.sin(turn)];
const isSmall = (p) => PIECES[p.kind].on === 'small';
/** From a spot on the piece to the room. */
export function toRoom(p, x, z) { const at = stand(p), [a, b] = turned(x, z, at.turn); return [at.x + a, at.z + b]; }

/** A piece as a box in the room: { x, z, turn, w, d, low, top }. */
export function stand(p) {
  const { size: [w, d, h], on, from = isSmall(p) ? p.y ?? 0 : 0 } = PIECES[p.kind];
  if (on !== 'wall') return { x: p.x, z: p.z, turn: p.turn, w, d, low: from, top: from + h };
  const [mx, mz, turn] = SIDES[p.wall], [x, z] = turned(p.u, d / 2, turn);
  return { x: mx + x, z: mz + z, turn, w, d, low: p.y - h / 2, top: p.y + h / 2 };
}
export function corners(b, more = 0) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const [x, z] = turned(i * (b.w / 2 + more), j * (b.d / 2 + more), b.turn); return [b.x + x, b.z + z]; }); }
/** Whether two boxes share room, turned any way. */
export function meets(a, b) {
  if (a.low >= b.top - AIR || b.low >= a.top - AIR) return false;
  const A = corners(a), B = corners(b);
  for (const t of [a.turn, b.turn]) for (const axis of [[Math.cos(t), -Math.sin(t)], [Math.sin(t), Math.cos(t)]]) {
    const on = (c) => c.map(([x, z]) => x * axis[0] + z * axis[1]), p = on(A), q = on(B);
    if (Math.max(...p) <= Math.min(...q) + AIR || Math.max(...q) <= Math.min(...p) + AIR) return false;
  }
  return true;
}

/** The same piece moved so far into the room that it stands in it whole. */
export function inside(p) {
  const { size: [w, d, h], on } = PIECES[p.kind];
  if (on === 'wall') {
    const long = SIDES[p.wall][3] - w / 2 - 0.02;
    return { ...p, u: Math.max(-long, Math.min(long, p.u)), y: Math.max(h / 2 + 0.12, Math.min(ROOM.high - h / 2 - 0.08, p.y)) };
  }
  const c = corners({ x: 0, z: 0, turn: p.turn, w, d }), x = ROOM.x - Math.max(...c.map((q) => q[0])), z = ROOM.z - Math.max(...c.map((q) => q[1]));
  return { ...p, x: Math.max(-x, Math.min(x, p.x)), z: Math.max(-z, Math.min(z, p.z)) };
}
const EDGE = 0.004; // plans are kept to the millimetre: rounded, a thing at the edge is still on the table
/** What a small thing stands on: the table whose free top holds all of it, or null for the floor. */
function beneath(p, others) {
  const [w, d] = PIECES[p.kind].size, own = corners({ x: p.x, z: p.z, turn: p.turn, w, d });
  return others.find((o) => o.id !== p.id && PIECES[o.kind].top?.free.some(([x0, z0, x1, z1]) => own.every(([x, z]) => { const [a, b] = turned(x - o.x, z - o.z, -o.turn); return a > x0 - EDGE && a < x1 + EDGE && b > z0 - EDGE && b < z1 + EDGE; }))) ?? null;
}
/** A small thing at the height of what it stands on (y); every other piece as it is. */
export function rest(p, others) { if (!isSmall(p)) return p; const y = PIECES[beneath(p, others)?.kind]?.top.high ?? 0; return y === p.y ? p : { ...p, y }; }
/** The small things that stand on a piece, as the list has it. */
const onTop = (id, list) => { const it = list.find((o) => o.id === id); return it && PIECES[it.kind].top ? list.filter((o) => isSmall(o) && o.y > 0 && beneath(o, [it])) : []; };
const layer = (p) => PIECES[p.kind].on === 'rug';
/** Why it cannot be there: null when it can, else the id of what is in the way ('wall' for a window, the door or the end of the room). */
export function trouble(p, others) {
  const it = isSmall(p) ? beneath(p, others) : null, { on } = PIECES[p.kind], q = inside(p), b = stand(rest(p, it ? [it] : [])), with_ = onTop(p.id, others); // what stands on it goes with it
  if (on === 'wall') {
    if (Math.abs(q.u - p.u) + Math.abs(q.y - p.y) > 1e-6) return 'wall';
    const h = HOLES[p.wall], w = b.w / 2 + 0.06; if (h && p.u + w > h[0] && p.u - w < h[0] + h[2] && b.top + 0.06 > h[1] && b.low - 0.06 < h[1] + h[3]) return 'wall';
  } else if (Math.abs(q.x - p.x) + Math.abs(q.z - p.z) > 1e-6) return 'wall';
  if (layer(p)) return others.find((o) => o.id !== p.id && layer(o) && meets(b, stand(o)))?.id ?? null;
  if (on !== 'wall' && on !== 'high' && meets(b, INTO)) return 'door';
  return others.find((o) => o.id !== p.id && o !== it && !layer(o) && !with_.includes(o) && meets(b, stand(o)))?.id ?? null;
}
/** The nearest spot to where it was put that is free, at most `reach` metres away; null when there is none. */
export function settle(p, others, reach = 0.7) {
  const first = inside(p); if (!trouble(first, others)) return rest(first, others);
  for (let r = 0.05; r <= reach + 1e-9; r += 0.05) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / 0.09));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI, s = r * Math.sin(a), c = r * Math.cos(a), q = inside(PIECES[p.kind].on === 'wall' ? { ...p, u: p.u + s, y: p.y + c } : { ...p, x: p.x + s, z: p.z + c });
      if (!trouble(q, others)) return rest(q, others);
    }
  }
  return null;
}
/** The list with a piece put in, or put elsewhere: what stands on it goes with it. */
export function putIn(list, p) {
  const was = list.find((o) => o.id === p.id), up = was ? onTop(p.id, list) : []; if (!was) return [...list, p];
  return list.map((o) => { if (o === was) return p; if (!up.includes(o)) return o; const by = p.turn - was.turn, [x, z] = turned(o.x - was.x, o.z - was.z, by), turn = o.turn + by; return { ...o, x: p.x + x, z: p.z + z, turn: Math.atan2(Math.sin(turn), Math.cos(turn)) }; });
}
/** The list without a piece: what stood on it stands on the floor then. */
export function takeOut(list, id) {
  const up = onTop(id, list); let out = list.filter((o) => o.id !== id);
  for (const o of up) { const rest_ = out.filter((q) => q !== o), at = settle(o, rest_, 9); out = at ? out.map((q) => (q === o ? at : q)) : rest_; }
  return out;
}
/** A free spot for a small thing on a table, the nearest table first; null when there is none. */
function onATable(p, list) {
  const tables = list.filter((o) => PIECES[o.kind].top).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)), [w, d] = PIECES[p.kind].size;
  for (const t of tables) for (const [x0, z0, x1, z1] of PIECES[t.kind].top.free) {
    const X = Math.max(0, (x1 - x0 - w) / 2), Z = Math.max(0, (z1 - z0 - d) / 2); // from the middle of the free part to where it still stands on it whole
    for (const [i, j] of [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const [x, z] = toRoom(t, (x0 + x1) / 2 + i * X, (z0 + z1) / 2 + j * Z), q = { ...p, x, z, turn: t.turn }; if (beneath(q, [t]) && !trouble(q, list)) return rest(q, list); }
  }
  return null;
}
let made = 0;
/** A new piece near (x, z), or on the wall it is nearest to; null when there is no room left for it. */
export function fresh(kind, plan, [x, z] = [0, 0]) {
  if (plan.pieces.length >= MOST || !Object.hasOwn(PIECES, kind)) return null;
  let id; do id = `p${++made}`; while (plan.pieces.some((p) => p.id === id));
  const base = { id, kind, cover: 0 }, all = plan.pieces;
  if (isSmall(base)) { const p = onATable({ ...base, x, z }, all); if (p) return p; }
  if (PIECES[kind].on !== 'wall') { for (const turn of [0, Math.PI / 2]) { const p = settle({ ...base, x, z, turn }, all, 9); if (p) return p; } return null; }
  const walls = SIDES.map(([mx, mz], i) => [i, Math.abs(mx ? mx - x : mz - z)]).sort((a, b) => a[1] - b[1]);
  for (const [wall] of walls) { const p = settle({ ...base, wall, u: [x, z, -x, -z][wall], y: kind === 'ledge' ? 1.45 : 1.6 }, all, 5); if (p) return p; }
  return null;
}
/** A piece turned by one step, or by as many as it takes to find room for it; as it was when there is none. */
export function turnBy(p, others, steps) {
  if (PIECES[p.kind].on === 'wall') return p;
  for (let i = 1; i <= 24; i++) { const turn = Math.round(p.turn / STEP + steps * i) * STEP, q = settle({ ...p, turn: Math.atan2(Math.sin(turn), Math.cos(turn)) }, others, 0.35); if (q) return q; }
  return p;
}
/** The wall nearest to a point, and how far along it: for hanging things. */
export function onWall(x, z) {
  const near = SIDES.map(([mx, mz, turn], wall) => { const dx = x - mx, dz = z - mz; return { wall, u: dx * Math.cos(turn) - dz * Math.sin(turn), far: Math.abs(dx * Math.sin(turn) + dz * Math.cos(turn)) }; }).sort((a, b) => a.far - b.far)[0];
  return { wall: near.wall, u: near.u };
}

const deg = (d) => (d * Math.PI) / 180;
/** How it is furnished on the first day. */
export function firstPlan() {
  const list = [
    ['rug', -1.3, -1.02, 0, 0], ['sofa', -1.3, -2.28, 0, 0], ['lounge', -3.25, -0.95, 62, 6], ['round', 0.55, -0.72, -60, 2], ['coffee', -1.3, -0.98, 0, 0], ['arc', -3.38, -2.55, 0, 0], ['olive', 0.62, -2.6, 0, 1],
    ['screen', 1.72, -2.2, 90, 0], ['bed', 3.28, -1.86, -90, 5], ['sidelamp', 4.14, -0.72, -90, 1], ['sideboard', -4.16, 0.35, 90, 1], ['dining', 2.45, 1.55, 0, 1], ['chair', 2.05, 0.8, 0, 2], ['chair', 2.85, 0.8, 0, 2], ['chair', 2.05, 2.3, 180, 2], ['chair', 2.85, 2.3, 180, 2], ['pendant', 2.45, 1.55, 0, 1], ['leaves', 4.02, 2.7, 0, 2],
  ].map(([kind, x, z, turn, cover], i) => ({ id: `f${i}`, kind, cover, x, z, turn: deg(turn) }));
  list.push({ id: 'w0', kind: 'picture', cover: 0, wall: 3, u: -0.35, y: 1.78 }, { id: 'w1', kind: 'wide', cover: 1, wall: 1, u: -1.86, y: 1.68 }, { id: 'w2', kind: 'mirror', cover: 0, wall: 1, u: 1.55, y: 1.55 });
  return { v: 1, wall: 1, floor: 1, light: 'evening', pieces: list };
}

const number = (v, most) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most ? v : null);
const pick = (v, list) => (Number.isInteger(v) && v >= 0 && v < list.length ? v : 0);
/** Any object made into a plan that keeps the rules: what is damaged, unknown or in the way of something else is left out. */
export function readPlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pieces)) return firstPlan();
  const plan = { v: 1, wall: pick(raw.wall, WALLS), floor: pick(raw.floor, FLOORS), light: LIGHTS.includes(raw.light) ? raw.light : LIGHTS[0], pieces: [] }, ids = new Set();
  const small = (r) => typeof r?.kind === 'string' && Object.hasOwn(PIECES, r.kind) && PIECES[r.kind].on === 'small', list = raw.pieces.slice(0, 4 * MOST);
  for (const r of [...list.filter((q) => !small(q)), ...list.filter(small)]) { // first the tables, then what stands on them
    if (plan.pieces.length >= MOST) break;
    if (!r || typeof r !== 'object' || typeof r.kind !== 'string' || !Object.hasOwn(PIECES, r.kind)) continue;
    const kind = PIECES[r.kind], p = { id: typeof r.id === 'string' && /^\w{1,12}$/.test(r.id) && !ids.has(r.id) ? r.id : null, kind: r.kind, cover: pick(r.cover, COVERS[kind.cover]) };
    if (kind.on === 'wall') Object.assign(p, { wall: [0, 1, 2, 3].includes(r.wall) ? r.wall : null, u: number(r.u, 9), y: number(r.y, 9) }); else Object.assign(p, { x: number(r.x, 9), z: number(r.z, 9), turn: number(r.turn, 7) });
    if (Object.entries(p).some(([k, v]) => v === null && k !== 'id')) continue;
    const at = settle(p, plan.pieces, 0.02); if (!at) continue; // it was saved to the centimetre
    if (!at.id) { let n = 0; do at.id = `r${n++}`; while (ids.has(at.id) || raw.pieces.some((q) => q?.id === at.id)); }
    ids.add(at.id); plan.pieces.push(at);
  }
  return plan;
}
const short = (v) => +v.toFixed(3);
/** The plan as it is kept, and as it could be sent: a few thousand letters at most. */
export const writePlan = (plan) => JSON.stringify({ ...plan, pieces: plan.pieces.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'number' ? short(v) : v]))) });
export function keptPlan(storage) { try { return readPlan(JSON.parse(storage.getItem(KEY))); } catch { return firstPlan(); } }
/** false: this browser keeps nothing (a private window, or full). */
export function keepPlan(storage, plan) { try { storage.setItem(KEY, writePlan(plan)); return true; } catch { return false; } }
