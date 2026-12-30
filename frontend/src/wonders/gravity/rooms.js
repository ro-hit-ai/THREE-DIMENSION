// The three puzzles of the Gravity Ring (docs/GRAVITY_RING.md). Degrees round the ring: 0 right, 90 up, 180 left, 270 down. says: read once, when it begins; help: after a while without a lamp lit.
export const ROOMS = [
  { id: 'first', says: 'Down is where you point. Let the spark fall into the lamp.', help: 'Point up to the left, at the dark lamp.', sparks: [270], lamps: [{ at: 145 }] },
  { id: 'fins', says: 'The ring has walls now, and a hole at the top.', help: 'Go over the wall: point up to the left first, then to the left.', sparks: [270], lamps: [{ at: 193 }], fins: [[238, 0.5], [330, 0.4]], gaps: [[90, 8]] },
  { id: 'car', says: 'One lamp is behind bars. The car is heavy enough for the plate.', help: 'Point up to the right, so the car gets over the low wall and onto the plate. Then the bars open.', sparks: [250, 290], car: 270, plate: 12, lamps: [{ at: 118 }, { at: 196, caged: true }], fins: [[322, 0.34], [156, 0.4]] },
];
