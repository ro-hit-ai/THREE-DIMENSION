// What happens at the Dustwater frontier (docs/ZOMBIE_FRONTIER.md): the dead walk in from the desert, down the one street of a small cowboy town, in waves. They must not reach the barricade.
// Who keeps the town safe gets its help: lanterns that slow them, the blacksmith who shoots with you, the bell that stops them all for a moment. Everything here is our own. No DOM, no three.js: one source of truth that the host of a posse runs.
import { seeded } from '../../places/kit.js';

export const WAVES = 5, TOWN = 10, ROUNDS = 6, RELOAD = 1.4; // waves until dawn; how many get through before the town falls; shots before reloading; seconds a reload takes
export const STREET = 4.6, START = -38, LINE = -0.4, REST = 4; // half the street's width; where they come from and where the barricade is (z, metres); seconds between two waves
export const LANTERN = 7, SLOW = 0.55, BELL = 3.5, SMITH = 3.2; // metres before the barricade the lanterns reach, and how fast one walks in their light; seconds the bell stops everything; between two shots of the blacksmith
/** The town's helpers, in the order they join: one after every wave in which the town lost at most KEPT. */
export const HELPERS = [
  { id: 'lanterns', name: 'The lanterns', joins: 'The townsfolk hang lanterns along the barricade. In their light the dead walk slowly.' },
  { id: 'smith', name: 'Hattie the blacksmith', joins: 'Hattie the blacksmith climbs onto the forge roof with her old rifle. She shoots with you now.' },
  { id: 'bell', name: 'The chapel bell', joins: 'The preacher unlocks the chapel tower. Ring the bell, once a wave, and everything stops to listen.' },
];
export const KEPT = 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Who comes in wave n (0..): how many, how fast, how many need two shots, and how far apart. */
export function waveOf(n) { return { count: 6 + 3 * n, speed: 0.75 + 0.12 * n, big: n < 1 ? 0 : n, every: Math.max(0.8, 2.4 - 0.3 * n) }; }

/** phases: 'ready' (waits for the first wave), 'wave', 'rest' (between waves), 'fallen' (the town fell: this wave again), 'dawn' (won).
 * on: { phase (p), joined (helper), dust (zombie, by), through (zombie), bell () }. by: who shot, a player's id or 'smith'. */
export function createFrontier({ seed = 1, on = {} } = {}) {
  const r = seeded(seed >>> 0 || 1), tell = (what, ...a) => on[what]?.(...a);
  const f = { phase: 'ready', wave: 0, town: TOWN, lost: 0, time: 0, still: 0, bellUsed: false, helpers: [], zombies: [], next: 1, due: 0, left: 0, smith: SMITH, shots: {}, };
  const to = (p) => { f.phase = p; f.time = 0; tell('phase', p); };
  function spawn() { const w = waveOf(f.wave), big = f.left <= w.big && f.left > 0 && r() < 0.6; f.zombies.push({ id: f.next++, x: (r() * 2 - 1) * (STREET - 0.6), z: START - r() * 4, hp: big ? 2 : 1, big, speed: w.speed * (0.8 + 0.4 * r()) * (big ? 0.8 : 1), sway: r() * 6.3, dust: 0 }); f.left--; }
  function begin(n) { f.wave = n; const w = waveOf(n); f.left = w.count; f.due = 0.6; f.lost = 0; f.bellUsed = false; f.zombies = f.zombies.filter((z) => z.dust > 0); to('wave'); }
  return Object.defineProperties(f, Object.getOwnPropertyDescriptors({
    has(id) { return f.helpers.includes(id); }, get walking() { return f.zombies.filter((z) => !z.dust); },
    /** The first wave, or the one the town fell in, again. */
    start() { if (f.phase === 'ready' || f.phase === 'fallen') { if (f.phase === 'fallen') f.town = TOWN; begin(f.wave); return true; } return false; },
    /** A shot at a zombie: -> 'dust', 'hit', or null (there is none such, or it is dust already). */
    shoot(id, by = 'me') { const z = f.zombies.find((x) => x.id === id && !x.dust); if (!z || f.phase !== 'wave') return null; z.hp--; f.shots[by] = (f.shots[by] ?? 0) + 1; if (z.hp > 0) { z.z -= 0.6; return 'hit'; } z.dust = 0.001; tell('dust', z, by); return 'dust'; },
    /** The bell: everything stops, once a wave. */
    ring() { if (!f.has('bell') || f.bellUsed || f.phase !== 'wave') return false; f.bellUsed = true; f.still = BELL; tell('bell'); return true; },
    /** Which zombie is nearest the barricade, for the Shoot button and the keys. */
    nearest() { let best = null; for (const z of f.walking) if (!best || z.z > best.z) best = z; return best; },
    tick(dt) {
      f.time += dt; for (const z of f.zombies) if (z.dust) z.dust += dt; f.zombies = f.zombies.filter((z) => !z.dust || z.dust < 1.6);
      if (f.phase === 'rest' && f.time > REST) { begin(f.wave + 1); return; } if (f.phase !== 'wave') return;
      if (f.left > 0 && (f.due -= dt) <= 0) { spawn(); f.due = waveOf(f.wave).every * (0.6 + 0.8 * r()); }
      const stopped = f.still > 0; f.still = Math.max(0, f.still - dt);
      for (const z of f.walking) {
        if (stopped) continue; const slow = f.has('lanterns') && z.z > LINE - LANTERN ? SLOW : 1; z.z += z.speed * slow * dt; z.x = clamp(z.x + 0.25 * Math.sin(f.time * 0.9 + z.sway) * dt, -STREET + 0.4, STREET - 0.4);
        if (z.z >= LINE) { z.dust = 0.001; z.through = true; f.town--; f.lost++; tell('through', z); if (f.town <= 0) { to('fallen'); return; } }
      }
      if (f.has('smith') && !stopped && (f.smith -= dt) <= 0) { f.smith = SMITH; const z = f.walking.filter((x) => x.z > START + 10).sort((a, b) => b.z - a.z)[0]; if (z) f.shoot(z.id, 'smith'); }
      if (!f.left && !f.walking.length) {
        if (f.wave + 1 >= WAVES) { to('dawn'); return; } const next = HELPERS.find((h) => !f.helpers.includes(h.id)); if (next && f.lost <= KEPT) { f.helpers.push(next.id); tell('joined', next); } to('rest');
      }
    },
    /** For a guest, between two snapshots: they walk on as the host's do, and nothing else happens here. */
    drift(dt) { f.time += dt; for (const z of f.zombies) if (z.dust) z.dust += dt; f.zombies = f.zombies.filter((z) => !z.dust || z.dust < 1.6); if (f.phase !== 'wave') return; if (f.still > 0) { f.still = Math.max(0, f.still - dt); return; } for (const z of f.walking) z.z = Math.min(LINE, z.z + z.speed * (f.has('lanterns') && z.z > LINE - LANTERN ? SLOW : 1) * dt); },
    /** What the host sends to the others, ten times a second: small, and only numbers and names. */
    snapshot() { return { k: 's', p: f.phase, w: f.wave, town: f.town, still: +f.still.toFixed(2), bell: f.bellUsed, h: [...f.helpers], z: f.zombies.map((z) => [z.id, +z.x.toFixed(2), +z.z.toFixed(2), z.hp, z.big ? 1 : 0, +z.dust.toFixed(2)]) }; },
    /** A guest takes what the host sent (checked by posse.js), or a player whose host left carries on from it. */
    adopt(s) { const was = f.phase; Object.assign(f, { phase: s.p, wave: s.w, town: s.town, still: s.still, bellUsed: s.bell, helpers: [...s.h] }); f.zombies = s.z.map(([id, x, z, hp, big, dust]) => ({ id, x, z, hp, big: !!big, dust, speed: waveOf(s.w).speed, sway: id })); f.next = Math.max(f.next, ...f.zombies.map((z) => z.id + 1)); if (was !== f.phase) tell('phase', f.phase); },
  }));
}

/** A gun of one's own: six rounds, then a reload. */
export function createGun() {
  const g = { rounds: ROUNDS, loading: 0 };
  return Object.assign(g, {
    /** -> whether it fired. */ fire() { if (g.loading > 0 || g.rounds <= 0) { if (!g.loading) g.reload(); return false; } g.rounds--; if (!g.rounds) g.reload(); return true; },
    reload() { if (g.loading > 0 || g.rounds === ROUNDS) return false; g.loading = RELOAD; return true; },
    tick(dt) { if (g.loading > 0 && (g.loading -= dt) <= 0) { g.loading = 0; g.rounds = ROUNDS; } },
  });
}
