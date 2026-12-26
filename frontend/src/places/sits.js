// Where two or more who are out together can sit down (docs/WORLD.md): the rooftop's sofas, the beach's loungers, the log at the mountain fire. In metres in the
// place itself. middle: what the picture turns to while someone sits; seats: x, z, yaw, how high one sits there, and by: where one comes from; stand: where the others are meanwhile.
import { sandAt } from './beach.js';

/** On the lounger at (x, z), turned by `turn`: at its foot end, feet in the sand. by: before its foot end, where one turns round to sit down; so nobody walks through it. */
const lounger = (x, z, turn) => { const sx = x + 0.62 * Math.sin(turn), sz = z + 0.62 * Math.cos(turn); return { x: sx, z: sz, yaw: turn, high: 0.4 + sandAt(x, z), by: { x: x + 1.12 * Math.sin(turn), z: z + 1.12 * Math.cos(turn), yaw: turn } }; };

export const SITS = {
  rooftop: {
    middle: [3.15, -2.9],
    seats: [{ x: 2.67, z: -3.38, yaw: 0.12, high: 0.46 }, { x: 3.43, z: -3.38, yaw: -0.12, high: 0.46 }, { x: 4.38, z: -1.95, yaw: -Math.PI / 2, high: 0.46 }],
    stand: [{ x: 1.75, z: -3.2, yaw: 0.5 }, { x: 1.3, z: -2.45, yaw: 0.85 }, { x: 4.45, z: -3.3, yaw: -0.5 }, { x: 0.7, z: -3.05, yaw: 0.7 }, { x: 1.0, z: -1.6, yaw: 1.2 }],
  },
  beach: {
    middle: [3.4, -2],
    seats: [lounger(2.75, -2.55, -0.25), lounger(4.15, -2.55, -0.42)],
    stand: [{ x: 1.75, z: -2.1, yaw: 0.5 }, { x: 3.4, z: -1.35, yaw: 0 }, { x: 5, z: -2, yaw: -0.6 }, { x: 1.1, z: -1.5, yaw: 0.8 }, { x: 0.9, z: -2.5, yaw: 0.6 }],
  },
  mountains: {
    middle: [-2.55, -2.1],
    seats: [{ x: -2.95, z: -2.58, yaw: 0.12, high: 0.32 }, { x: -2.15, z: -2.58, yaw: -0.12, high: 0.32 }],
    stand: [{ x: -3.75, z: -2.1, yaw: 0.8 }, { x: -1.35, z: -2.1, yaw: -0.8 }, { x: -4.1, z: -1.4, yaw: 1.2 }, { x: -1, z: -1.4, yaw: -1.2 }, { x: -4.4, z: -2.5, yaw: 0.8 }],
  },
};
