// What the panel says and offers while two do something together (doing.js). No DOM, so the tests can read it. The questions are light ones, to have something to
// talk about; both see the same one, for it goes by what both know: how much was drunk, how far the sun is down.
import { TURN } from './doing.js';

const TALK = {
  coffee: ['What did you want to be when you were small?', 'Which café do you miss, and why?', 'Tea or coffee for the rest of your life?', 'What made you laugh this week?', 'What would you do with a free day tomorrow?'],
  tea: ['What makes a place feel like home?', 'Which thing in your home has a story?', 'Who taught you the most?', 'What do you do on a slow morning?', 'What would you like to do more often?'],
  dinner: ['Which dish takes you straight home?', 'Who cooks best in your family?', 'What would you cook for a guest?', 'Which city would you like to eat your way through?', 'What are you looking forward to?'],
  sunset: ['Where was the best sunset you ever saw?', 'Who would you like to show this to?', 'What was good about today?', 'Where would you travel next if it were free?'],
};
/** What differs between a cup and a plate. */
const SAYS = {
  coffee: { bit: 'Take a sip', half: 'half empty', last: 'One last sip is left.', mine: 'Your cup is empty', all: 'Both cups are empty. That was nice.', raise: 'cup' },
  tea: { bit: 'Take a sip', half: 'half empty', last: 'One last sip is left.', mine: 'Your cup is empty', all: 'Both cups are empty. That was nice.', raise: 'cup', over: 'Enough tea' },
  dinner: { bit: 'Take a bite', half: 'half eaten', last: 'One last bite is left.', mine: 'Your plate is empty', all: 'Both plates are empty. That was good.', raise: 'glass' },
};
/** The question of this moment, or ''. */
export function talkOf({ thing, phase, full, k }) {
  const all = TALK[thing?.key]; if (!all || phase !== 'on') return '';
  const gone = thing.seconds ? k : (2 - full.me - full.them) / 2; return all[Math.min(all.length - 1, Math.floor(gone * all.length))];
}
/** @returns { says, ask, does: [[words, what to call on doing, its value, primary, off]] } or null when there is nothing to show */
export function wordsOf(state, them, can, music = true) {
  const { thing, phase, mine, full, up, k } = state; if (!thing) return null;
  if (phase === 'none') return can ? { says: '', ask: '', does: [[thing.name, 'ask', undefined, true]] } : null;
  if (phase === 'asked') return { says: `Waiting for ${them}’s yes…`, ask: '', does: [['Never mind', 'stop']] };
  if (phase === 'asks') return { says: `${them} ${thing.asks}`, ask: '', does: [['Not now', 'answer', false], ['Yes', 'answer', true, true]] };
  if (phase === 'choose') return mine ? { says: `${thing.choices[mine]}, coming. ${them} is still choosing…`, ask: '', does: [['Never mind', 'stop']] } : { says: 'What would you like?', ask: '', does: Object.entries(thing.choices).map(([c, words]) => [words, 'choose', c]) };
  if (thing.dances) {
    const sound = [music ? 'Music off' : 'Music on', 'music'], { dance, slow, shy, turn, clock } = state;
    if (slow === 'them') return { says: `${them} would like a slow dance, hand in hand.`, ask: '', does: [['Not now', 'answerSlow', false], ['Yes', 'answerSlow', true, true], ['Stop', 'stop']] };
    if (dance === 'slow') return { says: `A slow dance with ${them}.`, ask: '', does: [['Turn', 'spin', undefined, false, turn !== null && clock - turn < TURN], ['Apart', 'lively'], sound, ['Stop', 'stop']] };
    return { says: slow ? `Waiting for ${them}’s yes to a slow dance…` : shy ? `${them} would rather go on like this.` : `Dancing with ${them}.`, ask: '', does: [['Slow dance', 'askSlow', undefined, false, !!slow || shy], sound, ['Stop', 'stop']] };
  }
  const ask = talkOf(state);
  if (thing.seconds) return { says: k < 1 ? 'The sun is going down.' : 'The first stars are out. A good moment for a selfie.', ask, does: [['Get up', 'stop']] };
  const w = SAYS[thing.key], up_ = [w.over ?? 'Get up', 'stop'];
  if (!full.me && !full.them) return { says: w.all, ask, does: [[...up_, undefined, true]] };
  // always one line and always the same three buttons: the panel keeps its height, so the picture stands still, and Get up never comes under a finger that pressed something else
  const cup = thing.choices[mine].toLowerCase(), says = up.them ? `${them} raises a ${w.raise} to you.` : up.me ? `You raise your ${w.raise} to ${them}.` : full.me > 0.6 ? `Your ${cup} is here.` : full.me > 0.2 ? `Your ${cup} is ${w.half}.` : full.me ? w.last : `${w.mine}, ${them} still has some.`;
  return { says, ask, does: [[w.bit, 'sip', undefined, false, !full.me], ['Cheers', 'cheers', undefined, up.them, up.me], up_] };
}
