// What happens in the Lantern Academy (docs/SPELL_ACADEMY.md): the rooms, what each needs, what every other spell does there, and what follows what. Everything here is our own: the school, its people and its spells. No DOM, no three.js.
import { seeded } from '../../places/kit.js';
import { NAMES, SPELLS } from './shapes.js';

/** The teacher, and the paper bird that goes with you. */
export const TEACHER = 'Master Ondine Vell', BIRD = 'Quill';
export const LESSON = [
  `Welcome to the Lantern Academy. I am ${TEACHER}. Here we teach small magics, the kind that fit in one hand.`,
  'Every room of the Lantern Tower locks behind you, and only one spell opens it again. Look at the room, think, and draw that spell in the air.',
  `Your spell book shows all six. ${BIRD}, my paper bird, will fly with you and help if you are stuck.`,
];
/** The rooms. needs: the one spell that opens it; tries: what each other spell does there. */
export const ROOMS = [
  { id: 'frost', title: 'The Frost Door', says: 'The door is sealed in thick blue ice. It is very, very cold.', needs: 'ember', done: 'The ice hisses, melts and runs away. The door swings open.', hint: 'Ice gives way to warmth.' },
  { id: 'fire', title: 'The Burning Arch', says: 'Flames dance in the doorway, too high to jump.', needs: 'brook', done: 'Water rushes through the arch. The fire goes out with a long sigh.', hint: 'What does a fire fear?' },
  { id: 'stair', title: 'The Sunken Stair', says: 'The way out is a door high up the wall. The stones of its stair have sunk into the floor.', needs: 'rise', done: 'Stone by stone, the stair lifts out of the floor. Up you go.', hint: 'The stones are heavy. Something must lift them.' },
  { id: 'gap', title: 'The Broken Bridge', says: 'The bridge to the door has fallen into a deep gap. Old roots hang from the other side.', needs: 'bloom', done: 'The roots grow and twist and weave themselves into a bridge of green.', hint: 'Roots can grow, if something helps them.' },
  { id: 'dark', title: 'The Dark Library', says: 'Shelves of books, and darkness. The way out must be here somewhere, but you cannot see it.', needs: 'glimmer', done: 'A soft light fills the room, and shows a thin line of gold round one of the shelves. It swings open: a hidden door.', hint: 'What you cannot see may still be there.' },
  { id: 'owl', title: 'The Clockwork Owl', says: 'A great brass owl sits on the door. Its eyes are wide awake, and it screeches at anyone who comes near.', needs: 'hush', done: 'The owl blinks, slowly, tucks its head under its wing, and ticks softly in its sleep. The door is free.', hint: 'Even a clockwork owl gets tired.' },
];
/** What a spell does in a room that it does not open. */
export const TRIES = {
  ember: 'Sparks fly, warm and bright, but the way stays shut.', brook: 'Water splashes everywhere and drips away. Nothing else happens.', rise: 'Everything loose floats up for a moment, and settles again.',
  bloom: 'Little flowers sprout between the stones. Pretty, but the way stays shut.', glimmer: 'A gentle light fills the room. You see it better now, but it is still locked.', hush: 'The room goes very quiet for a moment. Nothing sleeps here that needs to.',
};
export const MISSES = 2; // wrong spells before the bird helps

/** The order of the rooms on one visit: the frost door first (its spell is the first one taught), the others by chance. */
export function orderOf(seed = Math.floor(Math.random() * 1e9)) { const r = seeded(seed >>> 0 || 1), rest = ROOMS.slice(1).map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); return [ROOMS[0], ...rest]; }

/** phases: 'lesson' (lines one after the other), 'room' (waits for a spell), 'opening' (the right one: OPENS seconds), 'end'. on: { phase (p), line (words), cast (spell, right, words), hint (words) } */
export const OPENS = 3.2;
export function createSchool({ order = orderOf(), on = {} } = {}) {
  const s = { phase: 'lesson', n: 0, line: 0, misses: 0, all: 0, time: 0, used: [] }, tell = (what, ...a) => on[what]?.(...a), to = (p) => { s.phase = p; s.time = 0; tell('phase', p); };
  return Object.defineProperties(s, Object.getOwnPropertyDescriptors({
    order, get room() { return order[s.n] ?? null; }, get says() { return s.phase === 'lesson' ? LESSON[s.line] : s.room?.says ?? ''; },
    /** The next line of the lesson. */
    next() { if (s.phase !== 'lesson') return; if (s.line + 1 < LESSON.length) { s.line++; tell('line', LESSON[s.line]); } else { s.misses = 0; to('room'); } },
    /** A spell is cast. -> whether it opened the room. */
    cast(name) {
      if (s.phase !== 'room' || !NAMES.includes(name)) return false; s.used.push(name); const right = name === s.room.needs; s.all++;
      if (right) { tell('cast', name, true, s.room.done); to('opening'); return true; }
      s.misses++; tell('cast', name, false, TRIES[name]); if (s.misses >= MISSES) tell('hint', `${BIRD} lands on your shoulder and whispers: ${s.room.hint}${s.misses > MISSES ? ` Try ${SPELLS[s.room.needs].name}.` : ''}`); return false;
    },
    tick(dt) { s.time += dt; if (s.phase === 'opening' && s.time > OPENS) { s.n++; s.misses = 0; to(s.n < order.length ? 'room' : 'end'); } },
  }));
}
