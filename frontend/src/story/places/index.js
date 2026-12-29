// The places of the stories (docs/STORY.md). A name with a year at its end: the same place as it was then (stories.js placeOf).
import { circus } from './circus.js';
import { oldcity } from './oldcity.js';
import { skyroad } from './skyroad.js';
import { terrace } from './terrace.js';

const then = (build, year) => (options) => build({ ...options, year });
export const STORY_PLACES = { terrace, skyroad, circus, oldcity, 'oldcity-1934': then(oldcity, 1934), 'oldcity-2049': then(oldcity, 2049), 'circus-1934': then(circus, 1934) };
