// The rooms of Moonquill Academy (docs/SPELL_ACADEMY.md): what is wrong in each, what Professor Wick says, and which spell opens the door. No DOM, no three.js.
export const ROOMS = [
  { id: 'ice', spell: 'kindle', name: 'The Frost Hall', says: 'Oh dear. Someone left the window open since winter, and now the door is one block of ice.', hint: 'What does ice like least? Something warm, I should think.', did: 'Drip, drip, drip. Lovely and warm.' },
  { id: 'bridge', spell: 'mend', name: 'The Broken Bridge', says: 'Mind your feet! The bridge has come apart again, and the pieces only hang about.', hint: 'The bridge is not gone. It is only broken. Make it whole.', did: 'Every stone in its place. Better than new.' },
  { id: 'books', spell: 'hush', name: 'The Wild Library', says: 'The books have learned to fly, and they are far too excited to let anyone through.', hint: 'They are not angry, only wild. Calm them down.', did: 'Shh. Look, they are asleep on their shelves.' },
  { id: 'stone', spell: 'lift', name: 'The Heavy Room', says: 'That stone weighs as much as nine elephants, and it is sitting exactly where you want to go.', hint: 'You cannot push it. But what if it weighed nothing at all?', did: 'Up it goes, like a feather. Do not walk too slowly under it.' },
  { id: 'dark', spell: 'glimmer', name: 'The Room Without Light', says: 'I am the only light in here, and I am very small. The door cannot even find its own keyhole.', hint: 'It is dark. What does the dark need?', did: 'Stars, indoors! I shall have to dust them, of course.' },
  { id: 'thorns', spell: 'bloom', name: 'The Thorn Garden', says: 'The gardener has been asleep for a hundred years, and the thorns have taken the door.', hint: 'Do not burn them, they only forgot how to flower. Remind them.', did: 'Roses. And they say thank you.' },
];
/** What a spell does that is the wrong one here: nothing bad, but Professor Wick has seen it. */
export const WRONG = {
  kindle: 'It is pleasantly warm in here now. The door is still shut.', mend: 'You have mended my cracked saucer. How kind! But the door is still shut.', hush: 'It is so quiet that I can hear myself burn. The door is still shut.',
  lift: 'My hat is floating. I did not know I had a hat. The door is still shut.', glimmer: 'Very pretty. Now we can see the trouble even better.', bloom: 'There is a daisy in my wax. The door is still shut.',
};
export const HELLO = ['Good evening! I am Professor Wick. Yes, I am a candle. Welcome to Moonquill Academy.', 'In your hand is a moonquill. Draw a sign in the air with it, and the sign becomes a spell.', 'Every room here has shut its door, and only the right spell opens it. The signs are in your spellbook. Which one is right, you must find out yourself.'];
export const MUCH = 4; // rooms in one visit

/** One visit: MUCH rooms, each time others. on: { room (n), wrong (spell, nth), opened (), end () } */
export function createVisit({ r = Math.random, on = {}, much = MUCH } = {}) {
  const list = [...ROOMS]; for (let i = list.length - 1; i > 0; i--) { const k = Math.min(i, Math.floor(r() * (i + 1))); [list[i], list[k]] = [list[k], list[i]]; } list.length = Math.min(much, list.length); let nth = 0, wrong = 0, all = 0, open = false;
  const v = {
    rooms: list, get nth() { return nth; }, get room() { return list[nth] ?? null; }, get open() { return open; }, get wrong() { return wrong; }, get mistakes() { return all; }, get done() { return nth >= list.length; },
    cast(spell) { if (v.done || open) return null; if (spell === v.room.spell) { open = true; on.opened?.(); return 'open'; } wrong++; all++; on.wrong?.(spell, wrong); return 'wrong'; },
    /** Through the open door. */ go() { if (!open) return false; open = false; wrong = 0; nth++; if (v.done) on.end?.(); else on.room?.(nth); return true; },
  }; return v;
}
/** What one is after such a visit. */
export const rankOf = (mistakes) => (mistakes === 0 ? 'Master of the Moonquill' : mistakes < 4 ? 'Keeper of the Quill' : 'Friend of all doors');
