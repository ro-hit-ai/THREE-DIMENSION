// Beach ball (docs/GAMES.md): whoever has the ball throws it to someone, who has to press at the right moment to catch it. The score is the longest rally.
// The leader's page keeps the state; whether it was caught is said by the page of whoever it flew to, for only there the moment is right. No DOM.
import { ID, createLead, numbers, whole } from './lead.js';

export const ENOUGH = 5; // throws and catches of one's own, after which it counts as played
export const HOLD = 9, FALL = 2.2, EARLY = 0.42, AFTER = 0.3; // seconds: to throw it; it lies on the ground; how long before it arrives and after one may press
/** How long the ball is in the air: quicker the longer the rally. */
export const flight = (rally) => Math.max(1.05, 1.9 - 0.06 * rally);

/** onStep (state): for the stage */
export function createBall({ send, me, others, able, random = Math.random, onStep = () => {}, onChange = () => {}, onTell }) {
  let note = '', gone = 0, tried = null, said = ''; // gone: how long the ball has been in the air on this page; tried: what we did about it: early | caught | missed
  const lead = createLead({
    key: 'ball', send, me, others, able, onTell,
    check: (v) => (['hold', 'fly', 'fall'].includes(v.step) && [v.by, v.to].every((x) => typeof x === 'string' && ID.test(x)) && whole(v.rally, 0, 9999) && whole(v.best, 0, 9999) ? { step: v.step, by: v.by, to: v.to, rally: v.rally, best: v.best, catches: numbers(v.catches) } : null),
    onState(fresh) { if (fresh) { note = ''; gone = 0; tried = null; onStep(lead.state); } onChange(); }, onOver(why) { note = why; onChange(); }, onAsk: (id, m) => ask(id, m),
  });
  const s = () => lead.state, can = (id) => lead.here().includes(id) && lead.able(id);
  const hold = (id, more = {}) => lead.set({ step: 'hold', by: id, to: id, left: HOLD, ...more });
  const anyone = (not) => { const from = lead.here().filter((id) => id !== not && lead.able(id)); return from.length ? from[Math.floor(random() * from.length)] : null; };
  /** The leader's page. */
  function ask(id, m) {
    const v = s(); if (!lead.leads || !v) return;
    if (m.to !== undefined) { if (v.step === 'hold' && id === v.by && m.to !== id && typeof m.to === 'string' && can(m.to)) lead.set({ step: 'fly', to: m.to, turn: (v.turn + 1) % 1000, left: flight(v.rally) + AFTER + 1.6 }); return; }
    if (v.step !== 'fly' || id !== v.to || m.n !== v.turn) return;
    if (m.caught) { const rally = v.rally + 1; hold(id, { rally, best: Math.max(v.best, rally), catches: { ...v.catches, [id]: (v.catches[id] ?? 0) + 1 } }); } else if (m.missed) drop();
  }
  const drop = () => lead.set({ step: 'fall', left: FALL });
  const act = (m) => { if (lead.leads) ask(me(), m); else lead.say(m); };
  const api = {
    lead, get state() { return s(); }, get note() { return note; }, clearNote() { note = ''; onChange(); },
    /** We have it, and can throw it. */
    get holds() { return s()?.step === 'hold' && s().by === me(); }, get comes() { return s()?.step === 'fly' && s().to === me() && !tried; }, get tried() { return tried; },
    /** 0..1 while the ball is in the air, a little more when nobody has caught it yet. */
    get way() { return s()?.step === 'fly' ? gone / flight(s().rally) : 0; },
    /** Whether pressing now would catch it. */
    get now() { return api.comes && gone >= flight(s().rally) - EARLY; },
    start(own) { if (!lead.begin({ step: 'new', by: me(), to: me(), rally: 0, best: 0, catches: {} }, own)) return; hold(anyone(null) ?? me()); },
    throwTo(id) { if (api.holds) { lead.did(ENOUGH); act({ to: id }); } },
    catchIt() { if (!api.comes) return; if (api.now) { tried = 'caught'; lead.did(ENOUGH); act({ caught: 1, n: s().turn }); } else { tried = 'early'; lead.did(); onChange(); } }, // too early: the hands close on nothing, and it falls when it arrives
    stop() { lead.stop(); }, take(id, data) { lead.take(id, data); }, hello() { lead.hello(); }, end() { lead.end(); note = ''; },
    tick(dt) {
      const up = lead.tick(dt), v = s(); if (!v) return; if (v.step === 'fly') gone += dt;
      if (v.step === 'fly' && v.to === me() && gone > flight(v.rally) + (tried === 'early' ? 0 : AFTER) && tried !== 'caught' && said !== `${v.game} ${v.turn}`) { said = `${v.game} ${v.turn}`; tried ??= 'missed'; act({ missed: 1, n: v.turn }); return; }
      if (!lead.leads) return;
      if (v.step === 'hold') { if (!can(v.by)) { const next = anyone(null); if (next) hold(next); } else if (up) { const to = anyone(v.by); if (to) ask(v.by, { to }); } } // held too long: it goes to someone
      else if (v.step === 'fly') { if (up || !lead.here().includes(v.to)) drop(); } else if (up) hold(can(v.to) ? v.to : anyone(null) ?? me(), { rally: 0 });
    },
  };
  return api;
}
