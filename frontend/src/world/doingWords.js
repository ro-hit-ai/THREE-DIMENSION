// What the panel says and offers while two do something together (doing.js). No DOM, so the tests can read it. The questions are light ones, to have something to
// talk about; both see the same one, for it goes by what both know: how much was drunk, how far the sun is down.
const TALK = {
  coffee: ['What did you want to be when you were small?', 'Which café do you miss, and why?', 'Tea or coffee for the rest of your life?', 'What made you laugh this week?', 'What would you do with a free day tomorrow?'],
  sunset: ['Where was the best sunset you ever saw?', 'Who would you like to show this to?', 'What was good about today?', 'Where would you travel next if it were free?'],
};
/** The question of this moment, or ''. */
export function talkOf({ thing, phase, full, k }) {
  const all = TALK[thing?.key]; if (!all || phase !== 'on') return '';
  const gone = thing.seconds ? k : (2 - full.me - full.them) / 2; return all[Math.min(all.length - 1, Math.floor(gone * all.length))];
}
/** @returns { says, ask, does: [[words, what to call on doing, its value, primary, off]] } or null when there is nothing to show */
export function wordsOf(state, them, can) {
  const { thing, phase, mine, full, up, k } = state; if (!thing) return null;
  if (phase === 'none') return can ? { says: '', ask: '', does: [[thing.name, 'ask', undefined, true]] } : null;
  if (phase === 'asked') return { says: `Waiting for ${them}’s yes…`, ask: '', does: [['Never mind', 'stop']] };
  if (phase === 'asks') return { says: `${them} ${thing.asks}`, ask: '', does: [['Not now', 'answer', false], ['Yes', 'answer', true, true]] };
  if (phase === 'choose') return mine ? { says: `One ${thing.choices[mine].toLowerCase()}, coming. ${them} is still choosing…`, ask: '', does: [['Never mind', 'stop']] } : { says: 'What would you like?', ask: '', does: Object.entries(thing.choices).map(([c, words]) => [words, 'choose', c]) };
  const ask = talkOf(state);
  if (thing.seconds) return { says: k < 1 ? 'The sun is going down.' : 'The first stars are out. A good moment for a selfie.', ask, does: [['Get up', 'stop']] };
  if (!full.me && !full.them) return { says: 'Both cups are empty. That was nice.', ask, does: [['Get up', 'stop', undefined, true]] };
  // always one line and always the same three buttons: the panel keeps its height, so the picture stands still, and Get up never comes under a finger that pressed something else
  const cup = thing.choices[mine].toLowerCase(), says = up.them ? `${them} raises a cup to you.` : up.me ? `You raise your cup to ${them}.` : full.me > 0.6 ? `Your ${cup} is here.` : full.me > 0.2 ? `Your ${cup} is half empty.` : full.me ? 'One last sip is left.' : `Your cup is empty, ${them} still has some.`;
  return { says, ask, does: [['Take a sip', 'sip', undefined, false, !full.me], ['Cheers', 'cheers', undefined, up.them, up.me], ['Get up', 'stop']] };
}
