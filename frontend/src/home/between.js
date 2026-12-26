// What stands between the camera and somebody in the flat, so it can be left out of the picture (docs/MY_PLACE.md). No DOM and no three.js here.
import { stand } from './plan.js';

const WIDE = 0.12; // metres: what only just touches the line counts too

/** The ids of the pieces the line from one point to another goes through; points are [x, y, z] in the flat. except: ids that stay, such as the seat one sits on. */
export function between(plan, from, to, except = []) {
  return plan.pieces.filter((p) => {
    if (except.includes(p.id)) return false; const b = stand(p), s = Math.sin(b.turn), c = Math.cos(b.turn), own = ([x, y, z]) => { const dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, y, dx * s + dz * c]; };
    const a = own(from), e = own(to), box = [[-b.w / 2 - WIDE, b.w / 2 + WIDE], [b.low, b.top], [-b.d / 2 - WIDE, b.d / 2 + WIDE]]; let near = 0, far = 1;
    for (let i = 0; i < 3; i++) { const way = e[i] - a[i]; if (Math.abs(way) < 1e-9) { if (a[i] < box[i][0] || a[i] > box[i][1]) return false; continue; } const u = (box[i][0] - a[i]) / way, v = (box[i][1] - a[i]) / way; near = Math.max(near, Math.min(u, v)); far = Math.min(far, Math.max(u, v)); }
    return near <= far && near < 0.97;
  }).map((p) => p.id);
}
