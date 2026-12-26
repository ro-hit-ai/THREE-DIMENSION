// The 3D places the avatar can stand in (docs/PLACES.md). Each is a function: it builds the place and returns { group, background, fog: [colour, near,
// far], light, update(dt), dispose() }. `light` is what the studio's lamps do there while no mood is set (living/light.js).
import { beach } from './beach.js';
import { cafe } from './cafe.js';
import { concert } from './concert.js';
import { disco } from './disco.js';
import { festival } from './festival.js';
import { mountains } from './mountains.js';
import { plaza, plazaInSteps } from './plaza.js';
import { rooftop, rooftopInSteps } from './rooftop.js';
import { streets, streetsInSteps } from './streets.js';

export const REAL_PLACES = { beach, cafe: (o) => cafe(o), candle: (o) => cafe({ ...o, evening: true }), stage: concert, rooftop, disco, festival, mountains };
/** Where people walk about (world/): its middle is not free. */
export const WALK_PLACES = { plaza, streets };
/** Those that take long enough to be built ahead (ahead.js). */
export const IN_STEPS = { plaza: plazaInSteps, streets: streetsInSteps, rooftop: rooftopInSteps };
