// Something to do for two in a place (docs/WORLD.md): a coffee at the café, dinner on the rooftop, the sunset at the beach, a dance at the club. One asks, the other one says yes, and then both pages show
// the same. Goes over the room's line for two, as together.js does. What arrives is checked here. No DOM and no three.js, so the tests play two pages against each other.
//
// Who makes what:
//   here                         the rules: who asked, what each chose, how full the cups are, how far the sun is down
//   places/doingView.js          what one sees: table, chairs, cups, steam; the sun going down (places/beach.js). It is given `state` and shows it
//   avatar/ (hold, sip, toast)   how the people move; index.js of the world calls it when `onStep` says so

import { TEA_CHOICES } from '../home/gifts.js';

/** By scene (places/); visit: at one of the two's home (visit.js). choices: what each picks for themselves; sips: until it is empty; seconds: how long it takes by itself. */
export const THINGS = {
  cafe: { key: 'coffee', name: 'Have a coffee', asks: 'would like to have a coffee with you.', sips: 6, choices: { espresso: 'Espresso', cappuccino: 'Cappuccino', chai: 'Masala chai', iced: 'Iced coffee', chocolate: 'Hot chocolate' } },
  rooftop: { key: 'dinner', name: 'Have dinner', asks: 'would like to have dinner with you.', sips: 8, choices: { biryani: 'Biryani', pasta: 'Pasta', sushi: 'Sushi', dosa: 'Masala dosa', salad: 'Salad' } },
  visit: { key: 'tea', name: 'Have tea together', asks: 'would like to have tea with you.', sips: 6, choices: TEA_CHOICES },
  beach: { key: 'sunset', name: 'Watch the sunset', asks: 'would like to watch the sunset with you.', seconds: 75 },
  disco: { key: 'dance', name: 'Dance together', asks: 'would like to dance with you.', dances: true },
};
const QUIET = 20, CLINK = 6; // seconds: until one can ask again after a no; how long a raised cup waits for the other one
export const TURN = 4.4; // seconds a turn under the raised hand takes (avatar/dance.js)

/**
 * @param send (data) to the other page; onStep (what, who): 'begin' | 'sip' (me | them) | 'raise' (me | them) | 'toast' | 'lower' (me | them) | 'empty' | 'dark' | 'dance' (its name) | 'turn' | 'end', the moments to move or to say something
 */
export function createDoing({ send, onChange = () => {}, onStep = () => {} }) {
  let thing = null, phase = 'none', mine = null, theirs = null, full = { me: 1, them: 1 }, up = { me: 0, them: 0 }, k = 0, quiet = 0, dance = null, slow = null, turn = null, clock = 0, shy = 0; // phase: none | asked (by us) | asks (they do) | choose | on
  const say = (d) => send({ doing: { is: thing?.key, ...d } }), has = (c) => (typeof c === 'string' && !!thing?.choices && Object.hasOwn(thing.choices, c) ? c : null);
  function blank() { mine = theirs = null; full = { me: 1, them: 1 }; up = { me: 0, them: 0 }; k = 0; dance = slow = turn = null; clock = shy = 0; }
  /** The lively dance is there at once; the slow one, hand in hand, only when both say yes to it. */
  function step(name) { dance = name; slow = turn = null; clock = 0; if (name === 'slow') shy = 0; onStep('dance', name); }
  function spin() { if (phase !== 'on' || dance !== 'slow' || (turn !== null && clock - turn < TURN)) return false; turn = clock; onStep('turn'); return true; }
  function on() { phase = 'on'; onStep('begin'); if (thing.dances) step('lively'); }
  function agreed() { blank(); if (thing.choices) phase = 'choose'; else on(); }
  function over() { const was = phase; phase = 'none'; blank(); if (was === 'choose' || was === 'on') onStep('end'); }
  function ready() { if (phase === 'choose' && mine && theirs) on(); }
  function drink(who) { if (phase !== 'on' || !thing.sips || full[who] <= 0) return false; full[who] = Math.max(0, +(full[who] - 1 / thing.sips).toFixed(4)); if (full[who] < 0.01) full[who] = 0; onStep('sip', who); if (!full.me && !full.them) onStep('empty'); return true; }
  function raise(who) { if (phase !== 'on' || !thing.sips || up[who] > 0) return false; up[who] = CLINK; onStep('raise', who); if (up.me > 0 && up.them > 0) { up = { me: 0, them: 0 }; onStep('toast'); } return true; }
  return {
    /** Where the two are now: a scene, or null. Going elsewhere ends it. */
    at(scene) { const next = THINGS[scene] ?? null; if (next === thing) return; over(); thing = next; quiet = 0; onChange(); },
    /** All there is to show. k: 0 to 1, how far it has gone by itself (the sun); full: of each cup, 1 to 0; up: whose cup is raised.
     * dance: 'lively' | 'slow'; slow: who asked for a slow one (me | them); clock: seconds since this dance began, turn: when on it the last turn began; shy: the other one said not now to a slow one. */
    get state() { return { thing, phase, mine, theirs, full: { ...full }, up: { me: up.me > 0, them: up.them > 0 }, k, dance, slow, turn, clock, shy: shy > 0 }; },
    get can() { return !!thing && phase === 'none' && quiet <= 0; },
    ask() { if (!this.can) return; phase = 'asked'; say({ ask: true }); onChange(); },
    answer(yes) { if (phase !== 'asks') return; say({ yes: !!yes }); if (yes) agreed(); else phase = 'none'; onChange(); },
    choose(c) { if (phase !== 'choose' || !has(c)) return; mine = c; say({ choice: c }); ready(); onChange(); },
    sip() { if (drink('me')) { say({ sip: true }); onChange(); } },
    cheers() { if (raise('me')) { say({ cheers: true }); onChange(); } },
    askSlow() { if (phase !== 'on' || dance !== 'lively' || slow || shy > 0) return; slow = 'me'; say({ slow: 'ask' }); onChange(); },
    answerSlow(yes) { if (slow !== 'them') return; say({ slow: yes ? 'yes' : 'no' }); if (yes) step('slow'); else slow = null; onChange(); },
    /** Apart again: whoever wants to, at once. */
    lively() { if (phase !== 'on' || dance !== 'slow') return; say({ lively: true }); step('lively'); onChange(); },
    spin() { if (spin()) { say({ turn: true }); onChange(); } },
    /** Enough, or not any more: from either one, at any time. */
    stop() { if (phase === 'none') return; say({ stop: true }); over(); onChange(); },
    /** The other one is gone. */
    alone() { if (phase !== 'none') { over(); onChange(); } },
    take(data) {
      const d = data?.doing; if (!d || typeof d !== 'object' || !thing || d.is !== thing.key) return;
      if (d.ask === true) { if (phase === 'asked') agreed(); else if (phase === 'none') phase = 'asks'; } // both asked at once: that is two yeses
      else if (typeof d.yes === 'boolean') { if (phase === 'asked') { if (d.yes) agreed(); else { phase = 'none'; quiet = QUIET; } } }
      else if (has(d.choice)) { if (phase === 'choose') { theirs = d.choice; ready(); } }
      else if (d.sip === true) drink('them'); else if (d.cheers === true) raise('them');
      else if (phase === 'on' && thing.dances && d.slow === 'ask') { if (dance !== 'lively') return; if (slow === 'me') step('slow'); else slow = 'them'; }
      else if (phase === 'on' && slow === 'me' && d.slow === 'yes') step('slow'); else if (phase === 'on' && slow === 'me' && d.slow === 'no') { slow = null; shy = QUIET; }
      else if (phase === 'on' && dance === 'slow' && d.lively === true) step('lively'); else if (d.turn === true) spin(); else if (d.stop === true) over(); else return;
      onChange();
    },
    tick(dt) {
      if (quiet > 0 && (quiet -= dt) <= 0) onChange();
      if (phase !== 'on') return;
      if (dance) { clock += dt; if (shy > 0 && (shy -= dt) <= 0) onChange(); if (turn !== null && clock - turn >= TURN && clock - dt - turn < TURN) onChange(); }
      for (const w of ['me', 'them']) if (up[w] > 0 && (up[w] -= dt) <= 0) { up[w] = 0; onStep('lower', w); onChange(); }
      if (thing.seconds && k < 1) { k = Math.min(1, k + dt / thing.seconds); if (k === 1) { onStep('dark'); onChange(); } }
    },
  };
}
