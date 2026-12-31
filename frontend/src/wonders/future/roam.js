// Walking about on a round floor (docs/FUTURE_SELF.md): with the keys, or to where one tapped. No DOM, no three.js. Metres; -z is away from the camera.
export const WALK = 1.8, QUICK = 3.2; // metres a second; when sent far
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** radius: how far from the middle; rocks: [x, z, r] each, round things one walks round (the older one, a tree): one slides along them. */
export function createRoam({ radius = 8, at = [0, 3], rocks = [] } = {}) {
  const out = (x, z) => { for (const [cx, cz, cr] of rocks) { const d = Math.hypot(x - cx, z - cz); if (d < cr) { const k = d > 1e-6 ? cr / d : 1; x = cx + (d > 1e-6 ? (x - cx) * k : cr); z = cz + (z - cz) * k; } } return [x, z]; };
  const r = { x: at[0], z: at[1], yaw: Math.PI, speed: 0, to: null };
  return Object.assign(r, {
    /** push: [x, z] from the keys, each -1..1, or null; otherwise one goes on to `to`. */
    tick(dt, push = null) {
      let wx = 0, wz = 0, want = 0; if (push && (push[0] || push[1])) { r.to = null; const l = Math.hypot(...push); wx = push[0] / l; wz = push[1] / l; want = WALK; }
      else if (r.to) { const dx = r.to[0] - r.x, dz = r.to[1] - r.z, l = Math.hypot(dx, dz); if (l < 0.05) { [r.x, r.z] = out(...r.to); r.to = null; } else { wx = dx / l; wz = dz / l; want = Math.min(l > 5 ? QUICK : WALK, 0.3 + 2.4 * l); } }
      r.speed += (want - r.speed) * (1 - Math.exp(-8 * dt)); if (!want && r.speed < 0.03) r.speed = 0;
      if (want) r.yaw += turnTo(r.yaw, Math.atan2(wx, wz)) * (1 - Math.exp(-10 * dt));
      const step = r.speed * dt; let x = r.x + wx * step, z = r.z + wz * step; if (!want) { x = r.x; z = r.z; }
      if (r.to) { const was = Math.hypot(r.to[0] - r.x, r.to[1] - r.z); if (Math.hypot(r.to[0] - x, r.to[1] - z) > was || was < step) { x = r.to[0]; z = r.to[1]; r.to = null; } } // never past it
      const d = Math.hypot(x, z); if (d > radius) { x *= radius / d; z *= radius / d; if (r.to && Math.hypot(...r.to) > radius) r.to = null; }
      for (const [cx, cz, cr] of rocks) if (Math.hypot(x - cx, z - cz) < cr) { const d = Math.hypot(r.x - cx, r.z - cz) || 1, tx = -(r.z - cz) / d, tz = (r.x - cx) / d, s = Math.sign(wx * tx + wz * tz) || 1; x = r.x + tx * s * step; z = r.z + tz * s * step; } // straight at it: along its side
      [r.x, r.z] = out(x, z); // round it, and on
    },
    /** Walk to there; null stops. */
    go(x, z) { r.to = x === null ? null : [x, z]; },
  });
}
