// Where one can sit on the square (docs/WORLD.md): round its edge a bench and a couch in turn, two places on each, all looking at the fountain.
// backend/app/lobby.py has the same table, for it says who sits where; the tests of both hold them to the same numbers. No three.js here.
export const ROUND = 8.6, SEAT = 0.47; // metres from the middle, and how high one sits
const BESIDE = 0.37, FRONT = 0.55;

/** Bench or couch `i` of the eight: where it stands, and how it is turned. */
export const benchAt = (i) => { const a = (i / 8) * 2 * Math.PI; return { x: ROUND * Math.sin(a), z: ROUND * Math.cos(a), turn: a + Math.PI, couch: i % 2 === 0 }; };

/** Every place: x, z, yaw as it is sat on, and the spot in front of it where one turns round. */
export const SEATS = Array.from({ length: 16 }, (_, n) => {
  const b = benchAt(n >> 1), side = n % 2 ? BESIDE : -BESIDE, s = Math.sin(b.turn), c = Math.cos(b.turn), x = b.x + side * c, z = b.z - side * s;
  return { x, z, yaw: Math.atan2(s, c), front: [x + FRONT * s, z + FRONT * c], couch: b.couch };
});

/** The nearest place to a spot that `free` allows, or null. */
export function seatNear(x, z, reach, free = () => true) {
  let best = null, least = reach;
  SEATS.forEach((s, n) => { const d = Math.hypot(s.x - x, s.z - z); if (d < least && free(n)) { least = d; best = n; } });
  return best;
}
