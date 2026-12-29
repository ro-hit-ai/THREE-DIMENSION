// The stories with Noor the lion (docs/STORY.md), in the order of their years. The first one made, The Last Circus, is set last, in 2090.
import { LAMPLIGHTER } from './lamplighter.js';
import { LAST_ROAR } from './lastRoar.js';
import { LAST_CIRCUS } from './lastCircus.js';

export const STORIES = Object.freeze([LAMPLIGHTER, LAST_ROAR, LAST_CIRCUS]);
export const storyOf = (id) => STORIES.find((s) => s.id === id) ?? null;
/** The year a story is set in: given, or read from its first line. */
export const yearOf = (story) => story.year ?? /\b(\d{4})\b/.exec(story.scenes[story.first].says[0])?.[1] ?? '';
/** Which of its place's scenes a scene plays (places/, cast.js and sound.js know those of the first story). */
export const actOf = (story, name) => story.scenes[name].look ?? name;
/** What the animals do in a scene (cast.js): what goes with the place's scene, unless the story says something else. */
export const castOf = (story, name) => story.scenes[name].cast ?? actOf(story, name);
/** The place as it was in the story's year: its name in places/index.js. */
export const placeOf = (story, place) => (story.built?.includes(place) ? `${place}-${story.era}` : place);
/** The animals that are real in a scene, not made of light. */
export const realIn = (story, name) => story.scenes[name].real ?? story.real ?? [];
