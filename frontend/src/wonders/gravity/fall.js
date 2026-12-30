// The Gravity Ring (docs/GRAVITY_RING.md): how loose things fall inside the ring when down is somewhere else. Flat, seen from the front, in metres from the ring's middle. No DOM, no three.js.
export const R = 1.75, G = 4.2, SPARK = 0.1, CAR = 0.2, REACH = 0.2; // the ring's radius, the pull, the sizes, how near a spark must come to a lamp
/** The one who stands in the middle: a line from the feet to the head, and how wide. */
export const BODY = Object.freeze({ low: -0.72, high: 0.66, wide: 0.24 });
const STEP = 1 / 120, BOUNCE = 0.28, SLOWS = 0.35, RUBS = 1.3, THICK = 0.035, OUT = R + 0.55, BACK = 0.9, CAGE = Object.freeze({ deep: 0.42, wide: 0.3 });

export const rad = (deg) => (deg * Math.PI) / 180;
export const onRing = (deg, r = R) => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Three bars round a lamp, from the ring inwards: nothing gets in. */
export function cageOf(deg) {
  const a = rad(deg), side = [-Math.sin(a), Math.cos(a)], at = (r, s) => [r * Math.cos(a) + s * side[0], r * Math.sin(a) + s * side[1]], w = CAGE.wide, inner = R - CAGE.deep;
  return [[at(R, -w), at(inner, -w)], [at(inner, -w), at(inner, w)], [at(inner, w), at(R, w)]];
}
const nearest = (x, y, [[ax, ay], [bx, by]]) => { const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return [ax + k * dx, ay + k * dy]; };

/**
 * room: { sparks: [degrees], lamps: [{ at, caged }], car, plate, fins: [[degrees, length]], gaps: [[degrees, half its width]] }, all on the ring.
 * on: { lamp (i), plate (), lost (thing), hit (thing, how hard) }.
 */
export function createFall(room, on = {}) {
  const spot = (deg, r) => onRing(deg, R - r - 0.01), thing = (kind, deg, r) => { const [x, y] = spot(deg, r); return { kind, r, deg, x, y, vx: 0, vy: 0, gone: 0, lit: null }; };
  const things = [...room.sparks.map((d) => thing('spark', d, SPARK)), ...(room.car === undefined ? [] : [thing('car', room.car, CAR)])];
  const lamps = room.lamps.map((l) => ({ deg: l.at, at: onRing(l.at, R - 0.17), caged: !!l.caged, lit: false })), fins = (room.fins ?? []).map(([d, long]) => [onRing(d, R), onRing(d, R - long)]), plate = room.plate === undefined ? null : { deg: room.plate, at: onRing(room.plate, R - CAR), down: false };
  const body = [[0, BODY.low], [0, BODY.high]]; let down = [0, -1], pull = 1, left = 0;
  const open = (x, y) => (room.gaps ?? []).some(([d, half]) => apart((Math.atan2(y, x) * 180) / Math.PI, d) < half);

  /** Out of a wall: n points away from it. */
  function push(t, nx, ny, deep) {
    t.x += nx * deep; t.y += ny * deep; const v = t.vx * nx + t.vy * ny; if (v >= 0) return;
    const hard = -v, b = hard > 0.35 ? 1 + BOUNCE : 1; t.vx -= b * v * nx; t.vy -= b * v * ny; const keep = Math.exp(-RUBS * STEP), w = t.vx * nx + t.vy * ny; t.vx = w * nx + (t.vx - w * nx) * keep; t.vy = w * ny + (t.vy - w * ny) * keep; if (hard > 0.9) on.hit?.(t, hard); // it rolls to a stop
  }
  function wall(t, line, thick) { const [x, y] = nearest(t.x, t.y, line), dx = t.x - x, dy = t.y - y, d = Math.hypot(dx, dy) || 1e-6, deep = t.r + thick - d; if (deep > 0) push(t, dx / d, dy / d, deep); }
  function step(dt) {
    for (const t of things) {
      if (t.lit !== null) continue; if (t.gone > 0) { if ((t.gone -= dt) <= 0) { [t.x, t.y] = spot(t.deg, t.r); t.vx = t.vy = t.gone = 0; } continue; }
      const slow = Math.exp(-SLOWS * dt); t.vx = (t.vx + down[0] * G * pull * dt) * slow; t.vy = (t.vy + down[1] * G * pull * dt) * slow; t.x += t.vx * dt; t.y += t.vy * dt;
      const far = Math.hypot(t.x, t.y); if (far > OUT) { t.gone = BACK; on.lost?.(t); continue; }
      if (far + t.r > R && (far > R || !open(t.x, t.y))) { if (far <= R || !open(t.x, t.y)) push(t, -t.x / far, -t.y / far, far + t.r - R); }
      for (const f of fins) wall(t, f, THICK); for (const l of lamps) if (l.caged && !plate?.down) for (const c of cageOf(l.deg)) wall(t, c, THICK * 0.7); wall(t, body, BODY.wide);
      if (t.kind === 'spark') { const l = lamps.findIndex((x) => !x.lit && (!x.caged || plate?.down) && Math.hypot(t.x - x.at[0], t.y - x.at[1]) < REACH); if (l >= 0) { lamps[l].lit = true; t.lit = l; t.vx = t.vy = 0; on.lamp?.(l); } }
      else if (plate && !plate.down && Math.hypot(t.x - plate.at[0], t.y - plate.at[1]) < 0.16) { plate.down = true; on.plate?.(); }
    }
    for (let i = 0; i < things.length; i++) for (let k = i + 1; k < things.length; k++) { // one thing against another: the car is heavier
      const a = things[i], b = things[k]; if (a.lit !== null || b.lit !== null || a.gone || b.gone) continue; const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1e-6, deep = a.r + b.r - d; if (deep <= 0) continue;
      const ma = a.r * a.r, mb = b.r * b.r, ka = mb / (ma + mb), nx = dx / d, ny = dy / d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; a.x += nx * deep * ka; a.y += ny * deep * ka; b.x -= nx * deep * (1 - ka); b.y -= ny * deep * (1 - ka);
      if (v < 0) { const p = -(1 + BOUNCE) * v; a.vx += p * ka * nx; a.vy += p * ka * ny; b.vx -= p * (1 - ka) * nx; b.vy -= p * (1 - ka) * ny; }
    }
  }
  return {
    things, lamps, plate, get down() { return down; }, get done() { return lamps.every((l) => l.lit); },
    /** Where things fall to, any length; nothing changes for [0, 0]. */
    point(x, y) { const l = Math.hypot(x, y); if (l > 1e-6 && Number.isFinite(l)) down = [x / l, y / l]; },
    /** No weight at all: 0; as always: 1. */
    pull(k) { pull = k; },
    tick(dt) { left = Math.min(0.1, left + (dt > 0 ? dt : 0)); while (left >= STEP) { step(STEP); left -= STEP; } },
  };
}
