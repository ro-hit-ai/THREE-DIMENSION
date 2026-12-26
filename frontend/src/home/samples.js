// Five furnished flats of different taste (docs/MY_PLACE.md), for the demo people one can visit. { name, plan }: the plan as plan.js reads it. No DOM and no three.js here.
// test/place.test.js holds them to the rules: nothing in the way of anything else, and one can walk to all of it and sit down on every seat.
import { readPlan } from './plan.js';

const LEFT = 90, RIGHT = -90, FRONT = 180, BACK = 0; // which wall it has behind it: the back one is that of the window
/** things: [kind, cover, x, z, which way]; walls: [kind, cover, wall, along it, how high]. */
const flat = (name, look, things, walls) => ({ name, plan: readPlan({ v: 1, ...look, pieces: [
  ...things.map(([kind, cover, x, z, way = BACK], i) => ({ id: `s${i}`, kind, cover, x, z, turn: (way * Math.PI) / 180 })), ...walls.map(([kind, cover, wall, u, y], i) => ({ id: `w${i}`, kind, cover, wall, u, y })),
] }) });

export const SAMPLES = [
  flat('The reader', { wall: 3, floor: 2, light: 'evening' }, [
    ['rug', 3, -0.35, -1.1], ['loveseat', 6, -0.35, -2.4], ['low', 0, -0.35, -1.12], ['lounge', 6, 1.45, -1.25, -65], ['lantern', 0, 1.35, -2.6], ['arc', 0, -2.25, -2.72],
    ['bed', 2, -3.28, -0.95, LEFT], ['sidelamp', 1, -4.15, 0.25, LEFT], ['shelf', 1, 4.2, -2.35, RIGHT], ['shelf', 1, 4.2, -1.02, RIGHT], ['shelf', 1, 4.2, 0.31, RIGHT],
    ['desk', 1, 1.7, 2.76, FRONT], ['chair', 1, 1.7, 2.1], ['leaves', 2, 4.05, 2.72], ['leaves', 0, -0.2, 2.72], ['cactus', 1, 1.57, 2.65, FRONT], ['candle', 0, 1.9, 2.62],
  ], [['picture', 2, 2, 3.0, 1.6], ['wide', 1, 1, 1.75, 1.6]]),
  flat('Morning light', { wall: 0, floor: 0, light: 'day' }, [
    ['rug', 0, -2.45, -0.95, LEFT], ['sofa', 1, -3.9, -0.95, LEFT], ['coffee', 1, -2.45, -0.95, LEFT], ['round', 5, -0.85, -0.95, RIGHT], ['lantern', 2, -4.1, -2.75], ['olive', 0, -3.95, 0.85],
    ['dining', 1, 2.3, -1.65], ['chair', 0, 1.9, -2.4], ['chair', 0, 2.7, -2.4], ['chair', 0, 1.9, -0.9, FRONT], ['chair', 0, 2.7, -0.9, FRONT], ['pendant', 2, 2.3, -1.65],
    ['bed', 0, 3.28, 1.7, RIGHT], ['sidelamp', 0, 4.15, 0.55, RIGHT], ['sideboard', 0, -0.6, 2.85, FRONT], ['leaves', 0, 0.75, 2.75], ['flowers', 2, 2.7, -1.65],
  ], [['mirror', 0, 2, 0.6, 1.75], ['wide', 1, 1, 1.7, 1.65], ['picture', 0, 1, -1.65, 1.65]]),
  flat('Red and gold', { wall: 1, floor: 1, light: 'evening' }, [
    ['roundrug', 1, -1.2, -0.95], ['sofa', 3, -1.2, -2.5], ['coffee', 3, -1.2, -1.0], ['pouf', 2, -2.65, -0.95], ['pouf', 4, 0.2, -0.75], ['arc', 0, -3.2, -2.72], ['olive', 1, 0.75, -2.6],
    ['screen', 1, 1.55, -2.1, LEFT], ['bed', 4, 3.28, -1.75, RIGHT], ['sidelamp', 1, 4.15, -0.6, RIGHT], ['round', 2, -3.75, 0.45, 100],
    ['dining', 0, 1.9, 1.4], ['chair', 1, 1.5, 0.65], ['chair', 1, 2.3, 0.65], ['chair', 1, 1.5, 2.15, FRONT], ['chair', 1, 2.3, 2.15, FRONT], ['pendant', 0, 1.9, 1.4], ['leaves', 1, 4.0, 2.7], ['leaves', 1, -0.6, 2.7], ['flowers', 0, 1.5, 1.4], ['sweets', 0, 2.3, 1.4],
  ], [['ledge', 1, 1, 1.5, 1.5], ['wide', 0, 3, -0.45, 1.7], ['mirror', 0, 2, -1.9, 1.65]]),
  flat('Black and marble', { wall: 0, floor: 3, light: 'evening' }, [
    ['rug', 3, 2.45, 0.2, LEFT], ['sofa', 7, 3.88, 0.2, RIGHT], ['low', 2, 2.45, 0.2, LEFT], ['round', 5, 1.0, -0.35, 80], ['round', 5, 1.0, 0.75, 100], ['arc', 1, 3.55, -1.35, FRONT],
    ['bed', 7, -3.28, -1.45, LEFT], ['lantern', 1, -4.1, -0.2], ['screen', 2, -1.5, -2.2, LEFT], ['desk', 2, -0.4, -2.78], ['chair', 2, -0.4, -2.1, FRONT],
    ['sideboard', 2, -0.7, 2.85, FRONT], ['olive', 2, 3.95, 2.65], ['shelf', 2, 2.55, -2.9], ['cactus', 2, -0.42, -2.65], ['candle', 2, -0.4, 2.85],
  ], [['wide', 2, 1, 0.2, 1.65], ['mirror', 1, 2, 0.7, 1.75], ['picture', 2, 3, -0.35, 1.65]]),
  flat('The long table', { wall: 4, floor: 0, light: 'evening' }, [
    ['dining', 0, 2.0, 0.3], ['chair', 1, 1.6, -0.45], ['chair', 1, 2.4, -0.45], ['chair', 1, 1.6, 1.05, FRONT], ['chair', 1, 2.4, 1.05, FRONT], ['chair', 1, 0.9, 0.3, 90], ['chair', 1, 3.1, 0.3, -90], ['pendant', 1, 2.0, 0.3],
    ['rug', 2, -2.2, -1.2], ['loveseat', 2, -2.2, -2.45], ['low', 0, -2.2, -1.3], ['loveseat', 0, -2.2, -0.1, FRONT], ['lantern', 0, -4.05, -2.7], ['olive', 1, -0.55, -2.6],
    ['sideboard', 1, 2.0, -2.85], ['shelf', 1, 4.2, 2.2, RIGHT], ['sideboard', 1, 0.6, 2.85, FRONT], ['leaves', 1, 4.0, -2.65], ['flowers', 1, 2.4, 0.3], ['sweets', 2, 1.6, 0.3], ['candle', 1, 2.27, -2.85],
  ], [['wide', 0, 1, -0.2, 1.65], ['wide', 1, 2, -0.6, 1.75], ['picture', 2, 3, 0.9, 1.6]]),
];
