// What ABIA may know (docs/ABIA.md): a fixed list of small facts. Whatever is not on it is refused, field by field: no words anyone wrote or said, no names or
// ids of people, no looks, photos or face values. A new event is added here, with its test, or it does not exist.

/** The activities that can be learned about and suggested. people: how many it takes; learns: the dimensions it belongs to. */
export const ACTIVITIES = {
  tictactoe: { label: 'Tic-tac-toe', people: [2, 2], learns: ['game', 'pair'] },
  draw: { label: 'Draw and guess', people: [2, 6], learns: ['game', 'creative', 'group'] },
  quiz: { label: 'Quiz night', people: [2, 6], learns: ['game', 'group'] },
  truth: { label: 'Truth or dare', people: [2, 6], learns: ['game', 'group'] },
  ball: { label: 'Beach ball', people: [2, 6], learns: ['game', 'group'] },
  walk: { label: 'A walk for two', people: [2, 2], learns: ['pair', 'world'] },
  ride: { label: 'A car ride', people: [2, 2], learns: ['pair', 'world'] },
  hangout: { label: 'A group hangout', people: [2, 6], learns: ['group', 'world'] },
  newplace: { label: 'Seeing a new place', people: [1, 6], learns: ['explore', 'world'] },
  dressup: { label: 'Dressing up your avatar', people: [1, 1], learns: ['creative'] },
  pet: { label: 'Playing with your pet', people: [1, 6], learns: ['world'] },
};
export const GAMES = ['tictactoe', 'draw', 'quiz', 'truth', 'ball'];

/** The places of the World and of dates (src/places/index.js). */
export const PLACES = ['beach', 'cafe', 'candle', 'stage', 'rooftop', 'disco', 'festival', 'mountains', 'plaza', 'streets'];

/** What is learned besides the activities. None says anything about who somebody is, only what they tend to choose here. */
export const DIMENSIONS = {
  explore: 'Seeing new places', start: 'Starting things with others', group: 'Doing things in a group', pair: 'Doing things as two',
  creative: 'Making and dressing up', game: 'Playing games to the end', world: 'Being out in the World',
};
export const label = (key) => DIMENSIONS[key] ?? ACTIVITIES[key]?.label ?? null;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const isKey = (key) => has(DIMENSIONS, key) || has(ACTIVITIES, key);

const activity = (v) => has(ACTIVITIES, v), game = (v) => GAMES.includes(v), yes = (v) => typeof v === 'boolean';
const people = (v) => Number.isInteger(v) && v >= 1 && v <= 8, place = (v) => PLACES.includes(v), liked = (v) => v === 0 || v === 0.5 || v === 1;

/**
 * name -> { needs, may: the fields and what they can hold; once: at most one in a visit (for the same place or activity);
 *           says (event, { fresh }) -> [[key, value 0..1, quality 0..1], ...]: what it is evidence for, and how strong }
 * Every event is something the person chose to do. Leaving once says little, so it weighs little. "chosen: false" (taken along by others) weighs less too.
 */
export const EVENTS = {
  place_visited: { needs: { place }, may: { chosen: yes }, once: 'place', says: (e, { fresh }) => [['newplace', fresh ? 1 : 0.4, 0.5], ['explore', fresh ? 1 : 0.4, 0.5], ['world', 1, 0.5]] },
  walk_completed: { needs: {}, may: { chosen: yes }, says: () => [['walk', 1, 1], ['world', 1, 0.5], ...size(2)] },
  ride_completed: { needs: {}, may: { chosen: yes }, says: () => [['ride', 1, 1], ['world', 1, 0.5], ...size(2)] },
  hangout_joined: { needs: { people }, may: { chosen: yes, started: yes }, says: (e) => [['hangout', 1, 0.5], ...size(e.people), ...start(e)] },
  game_joined: { needs: { activity: game }, may: { people, chosen: yes, started: yes }, says: (e) => [[e.activity, 1, 0.3], ...start(e)] },
  game_completed: { needs: { activity: game }, may: { people, chosen: yes }, says: (e) => [[e.activity, 1, 1], ['game', 1, 1], ...(e.activity === 'draw' ? [['creative', 1, 0.5]] : [])] },
  game_abandoned: { needs: { activity: game }, may: { people }, says: (e) => [[e.activity, 0, 0.3], ['game', 0, 0.3]] },
  avatar_customised: { needs: {}, may: {}, once: 'name', says: () => [['dressup', 1, 1], ['creative', 1, 1]] },
  pet_interaction: { needs: {}, may: {}, once: 'name', says: () => [['pet', 1, 0.7]] },
  suggestion_accepted: { needs: { activity }, may: {}, says: (e) => [[e.activity, 1, 0.3]] }, // little: doing it counts by itself
  suggestion_dismissed: { needs: { activity }, may: {}, says: (e) => [[e.activity, 0, 0.5]] },
  feedback_given: { needs: { activity, liked }, may: {}, says: (e) => [[e.activity, e.liked, 1]] },
};
// A choice for one size says a little about the other, so that somebody can like both.
function size(n) { return n > 2 ? [['group', 1, 1], ['pair', 0, 0.25]] : n === 2 ? [['pair', 1, 1], ['group', 0, 0.25]] : []; }
function start(e) { return typeof e.started === 'boolean' ? [['start', e.started ? 1 : 0, 0.7]] : []; }

/** The event with nothing but what is on the list; null when anything in it is not. */
export function clean(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e) || !has(EVENTS, e.name)) return null;
  const { needs, may } = EVENTS[e.name], out = { name: e.name };
  for (const [k, v] of Object.entries(e)) {
    if (k === 'name') continue;
    const check = has(needs, k) ? needs[k] : has(may, k) ? may[k] : null;
    if (!check?.(v)) return null;
    out[k] = v;
  }
  return Object.keys(needs).every((k) => k in out) ? out : null;
}
