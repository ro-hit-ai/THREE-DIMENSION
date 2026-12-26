// Visiting each other (docs/MY_PLACE.md, "Friends come to visit"): two in a car in front of the house. One asks "to my place" or "to yours", the other one says yes; only then the flat's
// plan (home/plan.js) goes to the guest's page, for this visit alone. What arrives is checked here. No DOM and no three.js, so the tests play two pages against each other.
import { MOST, fresh, readPlan, settle } from '../home/plan.js';
import { PIECES } from '../home/pieces.js';

const QUIET = 20, SLOW = 20, KNOCK = 2, PART = MOST / 2; // seconds until one can ask again after a no; until one gives up on a plan that does not come; pieces in one message, which may be 4000 letters long; seconds until a guest who came with an invitation knocks again

/**
 * @param send (data) to the other page; first: whether ours counts when both ask for different places at once; own () -> our plan; keep (plan) keeps it with a gift in it;
 * Two ways in: from the car (ask, answer), or with an invitation from the Friends chat (host opens the door and waits, come knocks; the invitation and the press on it are the two yeses).
 * prepare () -> a promise: what a flat is built with is there; gifts: the kinds a guest may leave; samples: furnished flats, of which the demo people (backend/app/demo.py) only say the number; onStep 'on' | 'end' | 'gift' (piece, kind)
 */
export function createVisit({ send, first = () => true, own, keep = () => {}, prepare = async () => {}, gifts = () => [], samples = [], onChange = () => {}, onStep = () => {} }) {
  let phase = 'none', invited = false, knock = 0, host = null, plan = null, parts = [], quiet = 0, wait = 0, round = 0, gift = null, ready = { me: false, them: false }; // host: me | them
  const say = (d) => send({ visit: d }), at = (k) => Array.from({ length: 2 }, (_, i) => k.slice(i * PART, (i + 1) * PART));
  function over() { const was = phase; round++; phase = 'none'; invited = false; host = plan = gift = null; parts = []; wait = 0; ready = { me: false, them: false }; if (was === 'on') onStep('end'); }
  function begin() { if (phase === 'sending' && ready.me && ready.them && plan) { phase = 'on'; onStep('on'); onChange(); } }
  function loaded() { const n = round; prepare().then(() => { if (n !== round || ready.me || (host === 'them' && !plan)) return; ready.me = true; say({ ready: true }); begin(); }, () => { if (n === round) { say({ stop: true }); over(); onChange(); } }); }
  function agreed() {
    phase = 'sending'; wait = SLOW; if (host !== 'me') return;
    plan = readPlan(own()); show(); loaded();
  }
  function show() { const { pieces, ...room } = plan; at(pieces).forEach((some, part) => say({ part, room, pieces: some })); }
  function put(p) { const spot = settle(p, plan.pieces, 3); if (!spot) return false; plan = { ...plan, pieces: [...plan.pieces, spot] }; gift = spot.kind; onStep('gift', spot); return true; }
  return {
    get state() { return { phase, host, plan, gift, quiet: quiet > 0 }; },
    get can() { return phase === 'none' && quiet <= 0; },
    /** where: 'mine' | 'yours'. */
    ask(where) { if (!this.can || !['mine', 'yours'].includes(where)) return; phase = 'asked'; host = where === 'mine' ? 'me' : 'them'; say({ ask: where }); onChange(); },
    answer(yes) { if (phase !== 'asks') return; if (yes) phase = 'sending'; say({ yes: !!yes }); if (yes) agreed(); else over(); onChange(); },
    /** Our door is open for whoever we invited: phase 'open', and we are at home already. */
    host() { if (phase !== 'none') return; phase = 'open'; invited = true; host = 'me'; plan = readPlan(own()); onChange(); },
    /** We come with their invitation. */
    come() { if (phase !== 'none') return; phase = 'sending'; invited = true; host = 'them'; wait = Infinity; knock = 0; onChange(); },
    /** Our guest has gone home; the door stays open. */
    alone() { if (!invited || host !== 'me' || phase !== 'on') return; phase = 'open'; gift = null; ready.them = false; onChange(); },
    /** Not any more, or out again. */
    stop() { if (phase === 'none') return; say({ stop: true }); over(); onChange(); },
    /** We left the house, and the ride has told the other page so; or the other one is gone. */
    end() { if (phase !== 'none') { over(); onChange(); } },
    /** The guest leaves something small, once in a visit; its owner's page finds a place for it. */
    give(kind) { if (phase !== 'on' || host !== 'them' || gift || !gifts().includes(kind)) return; gift = kind; say({ gift: kind }); onChange(); },
    take(data) {
      const d = data?.visit; if (!d || typeof d !== 'object') return;
      if (d.come === true) { if (invited && host === 'me' && phase === 'open') { show(); say({ ready: true }); } return; } // they knock
      if (d.ask === 'mine' || d.ask === 'yours') {
        const theirs = d.ask === 'mine' ? 'them' : 'me';
        if (phase === 'asked') { if (theirs === host) agreed(); else if (!first()) { host = theirs; phase = 'asks'; } else return; } else if (phase === 'none') { host = theirs; phase = 'asks'; } else return;
      } else if (typeof d.yes === 'boolean') { if (phase !== 'asked') return; if (d.yes) agreed(); else { over(); quiet = QUIET; } } else if (d.stop === true) { if (phase === 'none' || phase === 'open') return; if (invited && host === 'me') { this.alone(); return; } over(); }
      else if (d.part === 0 || d.part === 1) {
        if (phase !== 'sending' || host !== 'them' || plan || !d.room || typeof d.room !== 'object') return;
        parts[d.part] = d; if (!parts[0] || !parts[1]) return; const known = Number.isInteger(parts[0].room.sample) && samples.length ? samples[Math.abs(parts[0].room.sample) % samples.length] : null; plan = readPlan(known ?? { ...parts[0].room, pieces: parts.every((p) => Array.isArray(p.pieces)) ? parts.flatMap((p) => p.pieces.slice(0, PART)) : null }); parts = []; loaded();
      } else if (d.ready === true) { if (phase === 'open') { phase = 'on'; onStep('on'); onChange(); return; } if (phase !== 'sending') return; ready.them = true; begin(); return; }
      else if (typeof d.gift === 'string') { // we are the host: near the guest's hand is a matter for our page
        if (phase !== 'on' || host !== 'me' || gift || !gifts().includes(d.gift)) return;
        const p = fresh(d.gift, plan, [0, 0]); if (!p || !put(p)) { say({ full: true }); return; } keep(plan); say({ put: plan.pieces.at(-1) });
      } else if (d.full === true) { if (phase !== 'on' || host !== 'them') return; gift = 'full'; }
      else if (d.put && typeof d.put === 'object') { if (phase !== 'on' || host !== 'them' || typeof gift !== 'string' || !Object.hasOwn(PIECES, gift) || d.put.kind !== gift || plan.pieces.some((p) => p.kind === gift && p.id === d.put.id)) return; const [p] = readPlan({ ...plan, pieces: [d.put] }).pieces; if (!p || !put(p)) return; }
      else return;
      onChange();
    },
    tick(dt) { if (quiet > 0 && (quiet -= dt) <= 0) onChange(); if (phase !== 'sending') return; if (invited && !plan && (knock -= dt) <= 0) { knock = KNOCK; say({ come: true }); } if ((wait -= dt) <= 0) this.stop(); },
  };
}
/** What the panel says and offers in front of the house: { says, does: [[words, what to call, its value, primary]] }. */
export function visitWords({ phase, host, quiet }, them) {
  if (phase === 'asked') return { says: `Waiting for ${them}’s yes…`, does: [['Never mind', 'stop']] };
  if (phase === 'asks') return { says: host === 'them' ? `${them} invites you to their place.` : `${them} would like to see your place.`, does: [['Not now', 'answer', false], ['Yes', 'answer', true, true]] };
  if (phase === 'sending') return { says: 'The door opens…', does: [] };
  return quiet ? { says: `${them} would rather not go in now.`, does: [] } : { says: 'Here we are. Whose place?', does: [[`${them}’s place`, 'ask', 'yours'], ['My place', 'ask', 'mine', true]] };
}
