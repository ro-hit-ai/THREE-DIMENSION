// What the World tells ABIA about the person at this page (docs/ABIA.md): small facts about what they did, never with whom. abia () -> the engine, or null: then this
// does nothing at all. It stays in their browser; nothing here is sent anywhere, and the host of a hangout does not know of it.
export const WALK = 180, RIDE = 120, STAY = 30; // seconds together after which a walk and a ride count as done, and a hangout as joined. Only used to decide that, and not kept
const MOST = 8; // people, as in abia/events.js

export function createNoted(abia = () => null) {
  let trip = null, games = new Map(); // trip: where we are with others; games: activity -> whether it was our own idea
  const record = (e) => { try { return abia()?.record(e) ?? false; } catch { return false; } }; // it may never get in the way of the World
  const count = (n) => Math.max(1, Math.min(MOST, n));
  return {
    /** kind: walk | ride | hangout; chosen: our own idea, or one of both; started: a hangout we began. The same room again (back into the car) is the same trip. */
    begin({ kind, room, place, chosen = true, started = false }) { games = new Map(); if (trip?.room === room) { trip.on = true; return; } trip = { kind, room, place, chosen, started, on: true, met: false, done: false, time: 0 }; },
    /** people: how many are here, us too. Alone nothing counts, so it makes no difference who left. */
    tick(dt, people) {
      if (!trip?.on || people < 2) return; const { kind, place, chosen, started } = trip;
      if (!trip.met) { trip.met = true; record({ name: 'place_visited', place, chosen }); }
      if (trip.done || (trip.time += dt) < (kind === 'walk' ? WALK : kind === 'ride' ? RIDE : STAY)) return; trip.done = true;
      record(kind === 'hangout' ? { name: 'hangout_joined', people: count(people), chosen, started } : { name: `${kind}_completed`, chosen });
    },
    end() { if (trip) trip.on = false; games = new Map(); },
    /** From games/teller.js. brought: the host brought it up, so nobody here began it. */
    game(activity, what, { started = false } = {}, { people, brought = false }) {
      const n = count(people);
      if (what === 'joined') { games.set(activity, started); record({ name: 'game_joined', activity, people: n, chosen: started, ...(!brought && { started }) }); }
      if (what === 'ended') record({ name: 'game_completed', activity, people: n, chosen: games.get(activity) ?? false });
      if (what === 'stopped') record({ name: 'game_abandoned', activity, people: n });
    },
    pet() { record({ name: 'pet_interaction' }); },
  };
}

const TO_SEE = ['beach', 'mountains', 'rooftop'];
/**
 * Up to two things to do now, for the top of "Where to?", on this person's own page only. people, groups: what the square shows them anyway; hidden: put away in this visit.
 * -> [{ id, title, why, go }]; go as travel.js takes it, or { pet: true }
 */
export function ideas(abia, { people, groups, pet = false, hidden = new Set() }) {
  if (!abia) return [];
  try {
    const free = people.some((p) => p.open), rooms = groups.filter((g) => g.names.length < g.size), been = new Set(abia.history().filter((e) => e.name === 'place_visited').map((e) => e.place));
    const fresh = TO_SEE.find((k) => !been.has(k) && (people.length || rooms.some((g) => g.place === k))), walk = ['beach', 'mountains'].find((k) => !been.has(k)) ?? 'beach';
    const pair = free ? [{ id: 'walk', context: 0.5, friends: 1 }, { id: 'ride', context: 0.5, friends: 1 }] : [];
    const more = [(rooms.length || people.length > 1) && { id: 'hangout', context: rooms.length ? 0.8 : 0.4, friends: rooms.length ? 1 : 0.5 }, fresh && { id: 'newplace', context: 0.5, friends: 0.5 }, pet && { id: 'pet', context: 0.4, friends: 0.5 }].filter(Boolean);
    const go = { walk: { place: walk }, ride: { place: 'drive' }, hangout: { groups: true }, newplace: { place: fresh }, pet: { pet: true } };
    return [...abia.suggestions(pair, { people: 2, most: 9 }), ...abia.suggestions(more, { people: 3, most: 9 })].filter((s) => !hidden.has(s.id)).sort((a, b) => b.score - a.score).slice(0, 2)
      .map(({ id, label, why }) => ({ id, title: id === 'newplace' ? `${label}: the ${fresh}` : label, why, go: go[id] }));
  } catch { return []; }
}
