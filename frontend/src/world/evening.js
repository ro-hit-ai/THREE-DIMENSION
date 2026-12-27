// A date for two, from the invitation to the goodbye (docs/DATING_EVENING.md): one picks the other up, a drive, a place, a quiet moment, goodbye. It goes on by itself and either may move it on,
// change where it goes, or say goodbye at any time. Goes over the room's line for two, as together.js does. What arrives is checked here. No DOM and no three.js, so the tests play two pages against each other.
//
// The car is ride.js, what one does at a place is doing.js; here is only how far the evening is. It never goes back, so two pages that heard things in a different order still end up at the same step.

export const STEPS = ['pickup', 'drive', 'way', 'there', 'quiet', 'goodbye'];
/** Where one can go. goal: goals.js; then: after "a drive, then"; at: after "you are"; is: its sentence in the first line. */
export const EVENINGS = {
  cafe: { goal: 'cafe', name: 'Chai at the café', then: 'chai at the café', at: 'at the café' },
  beach: { goal: 'beach', name: 'Sunset at the beach', then: 'the sunset at the beach', at: 'at the beach' },
  rooftop: { goal: 'hotel', name: 'Dinner on the rooftop', then: 'dinner on the rooftop', at: 'on the rooftop' },
};
export const eveningOf = (k) => (typeof k === 'string' && Object.hasOwn(EVENINGS, k) ? k : null);
/** Seconds: of driving about before the car goes there; at the place until it gets quiet by itself, when nobody is in the middle of something; and how often all is said again. */
export const ROUND = 150, STAY = 300, AGAIN = 3;

/** @param first whether we picked the other one up: when both choose a place at once, that one counts; send (data) to the other page; onStep (step): it has just begun; onBegin (): the two are together, told once */
export function createEvening({ send, first, place = 'cafe', onChange = () => {}, onStep = () => {}, onBegin = () => {} }) {
  let begun = false, step = 0, clock = 0, wait = 0, rev = 0; place = eveningOf(place) ?? 'cafe';
  const at = (s) => STEPS.indexOf(s), say = () => { wait = AGAIN; send({ evening: { step, place, rev } }); };
  function go(n) { if (!(n > step)) return false; step = n; clock = 0; if (!begun && n !== at('goodbye')) { begun = true; onBegin(); } onStep(STEPS[n]); return true; }
  const move = (s) => { if (go(at(s))) { say(); onChange(); } };
  return {
    get step() { return STEPS[step]; }, get place() { return place; }, get clock() { return clock; },
    /** Whether where it goes can still be changed. */
    get open() { return step < at('there'); },
    /** The other one is there. */
    met() { if (step === 0) move('drive'); },
    /** Not round the town any more, but there. */
    head() { if (step === at('drive')) move('way'); },
    change(k) { if (!eveningOf(k) || k === place || step >= at('there')) return; place = k; rev++; say(); onChange(); },
    arrived() { move('there'); }, quiet() { if (step === at('there')) move('quiet'); }, goodbye() { move('goodbye'); },
    take(data) {
      const e = data?.evening; if (!e || typeof e !== 'object') return; let news = false;
      if (eveningOf(e.place) && Number.isInteger(e.rev) && e.rev >= 0 && e.rev < 1e4 && (e.rev > rev || (e.rev === rev && !first)) && step < at('there') && (e.place !== place || e.rev !== rev)) { place = e.place; rev = e.rev; news = true; }
      if (Number.isInteger(e.step) && e.step < STEPS.length && go(e.step)) news = true;
      if (news) onChange();
    },
    /** Every frame. here: both are in the room; busy: in the middle of something for two (a cup is half full). */
    tick(dt, { here, busy = false }) {
      if (!here) return; clock += dt; if ((wait -= dt) <= 0) say(); // for a page that was not in the room yet
      if (step === at('drive') && clock >= ROUND) move('way'); else if (step === at('there') && clock >= STAY && !busy) move('quiet');
    },
  };
}

/** What the panel says and offers: { title, says, does: [[words, what, value, primary]] }. what: a function of the evening, or 'places' (show the choice), 'again' (would we meet them again), 'back' (to the chat).
 * more: { mine: we asked them out, here, met, choosing, room: the invitation is out, trouble, over: it is an old one, again: null | 'yes' | 'no' | 'both' | 'failed' } */
export function eveningWords(e, them, more) {
  const { mine, here, met, choosing, room, trouble, over, again } = more, p = EVENINGS[e.place], other = ['Somewhere else', 'places'];
  const words = (title, says = '', ...does) => ({ title, says, does });
  if (e.step === 'goodbye') {
    if (again === 'both') return words(`You both want to see each other again`, `Write to ${them} and plan the next one.`, ['Back to the chat', 'back', undefined, true]);
    if (again === 'yes') return words('Thank you', `If ${them} says yes too, you will both see it in your chat.`, ['Back to the chat', 'back', undefined, true]);
    if (again === 'no') return words('Thank you', `${them} is not told.`, ['Back to the chat', 'back', undefined, true]);
    return words(`Would you like to see ${them} again?`, again === 'failed' ? 'That could not be saved. Please try again.' : `Only you see your answer. ${them} finds out only if you both say yes.`, ['No, thank you', 'again', false], ['Yes', 'again', true, true]);
  }
  if (trouble) return words(trouble);
  if (!here && met) return words(`${them} has left`, 'They can come back with the same invitation.', ['End the date', 'goodbye']);
  if (!here) return mine ? words(room ? `Waiting for ${them}…` : 'You get the car…', room ? 'Your invitation is in the chat. Find some music for the drive meanwhile.' : '') : over ? words('This invitation is over', `Ask ${them} for a new one, or ask them out yourself.`) : words(`On the way to ${them}’s car…`);
  if (choosing && e.open) return words('Where to?', '', ...Object.entries(EVENINGS).map(([k, v]) => [v.name, 'change', k, k === e.place]));
  if (e.step === 'drive' || e.step === 'pickup') return words(`A drive with ${them}`, `Then ${p.then}.`, other, ['Go there now', 'head']);
  if (e.step === 'way') return words(`On the way with ${them}`, `Next: ${p.then}.`, other);
  if (e.step === 'there') return words(`You are ${p.at} with ${them}`, '', ['Just talk', 'quiet']);
  return words(`A quiet moment with ${them}`, 'Stay as long as you both like.');
}
