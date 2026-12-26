// One page leads a game and the others follow it (docs/GAMES.md): what truth or dare, the beach ball and the quiz share. The leader's page keeps the state and
// tells it at every change; when the leader goes, the game ends for everyone. No DOM, so the tests let several pages play.
import { createTeller } from './teller.js';

export const ID = /^[\w-]{1,32}$/;
export const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const seconds = (v, most) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, v)) : 0);
/** { id: number } from another page, checked. */
export function numbers(v, most = 9999) { const out = {}; for (const [k, n] of Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {}).slice(0, 20)) if (ID.test(k) && whole(n, 0, most)) out[k] = n; return out; }
const LATE = 8; // seconds after its time a silent leader counts as gone

/**
 * @param key the game's name on the line; send (data) to all others; me () -> our id; others () -> ids of who else is here; able (id) -> false for someone muted
 * check (state) -> the state from another page, checked, or null; onState (fresh): it changed, fresh: another step or turn; onOver (why); alone: it can be played by oneself, and others may join in. onAsk (id, message): what anyone sent that is not about leading; onTell: see teller.js
 */
export function createLead({ key, send, me, others, able = () => true, alone = false, check, onState = () => {}, onOver = () => {}, onAsk = () => {}, onTell }) {
  let s = null, boss = null, asked = -9, time = 0, games = 0;
  const say = (m) => send({ [key]: m }), leads = () => boss !== null && boss === me(), running = () => !!s && s.step !== 'end', mark = () => (s ? `${s.game} ${s.turn} ${s.step}` : '');
  const teller = createTeller(onTell), which = () => `${boss} ${s?.game}`; // one game, the same on every page
  function over(why = '') { if (!s && !why) return; s = null; boss = null; onOver(why); }
  const lead = {
    get state() { return s; }, get leads() { return leads(); }, get running() { return running(); }, say,
    /** Everyone here, us first. */
    here: () => [me(), ...others()], able,
    /** We begin a game. own: it was our own idea, not the host's. */
    begin(state, own = true) { if (running() || (!alone && !others().length) || !able(me())) return false; boss = me(); s = { game: (games = (games + 1) % 1e6), turn: 0, left: 0, ...state }; if (own) teller.joined(which(), true); return true; },
    /** We did something in it: enough, for a game without an end, of so many things. */
    did(enough = 0) { if (!running()) return; teller.joined(which()); if (enough) teller.did(which(), enough); },
    /** We press Leave while it goes on. */
    left() { if (running() && others().length) teller.stopped(which()); },
    /** The leader's page: something changed. */
    set(change) { if (!leads()) return; const was = mark(); Object.assign(s, change); if (s.step === 'end') teller.ended(which()); say({ state: { ...s, left: Math.round(s.left * 10) / 10 } }); onState(mark() !== was); },
    /** With two anyone may end it, else the leader. */
    get mayStop() { return !!s && (leads() || others().length < 2); },
    stop() { if (!lead.mayStop) return; lead.left(); say({ stop: 1 }); over(); },
    /** An ended game is put away, on this page. */
    close() { if (s && !running()) over(); },
    end() { if (leads() && s) say({ stop: 1 }); s = null; boss = null; },
    take(id, data) {
      const m = data?.[key]; if (!m || typeof m !== 'object' || Array.isArray(m)) return;
      if (m.hello) { if (leads()) lead.set({}); return; }
      if (m.stop) { if (s && (id === boss || others().length < 2)) over(); return; }
      if (m.state) {
        if (typeof m.state !== 'object' || (running() && id !== boss && !(String(id) < String(boss) && s.turn < 2 && m.state.turn < 2 && m.state.step !== 'end'))) return; // two started at once: the one who came first leads
        if (!whole(m.state.game, 0, 1e6) || !whole(m.state.turn, 0, 999)) return; const next = check(m.state); if (!next) return;
        const was = `${boss} ${mark()}`, before = which(), ours = leads() && running(); boss = id; s = { ...next, game: m.state.game, turn: m.state.turn, left: seconds(m.state.left, 200) }; if (ours) teller.moved(before, which()); if (s.step === 'end') teller.ended(which()); onState(`${boss} ${mark()}` !== was); return;
      }
      if (s) onAsk(id, m);
    },
    /** Returns true when the leader's page has to go on: the time of this step is up. */
    tick(dt) {
      time += dt; if (!running()) return false; s.left -= dt;
      if (leads()) { if (!able(me())) { say({ stop: 1 }); over('The game is over.'); return false; } if (!alone && !others().length) { over('Everyone else has left, so the game is over.'); return false; } return s.left <= 0; }
      if (!others().includes(boss)) over('The one who led the game has left, so it is over.'); else if (s.left < -LATE) over('The game stopped: nothing more came from the one who led it.');
      return false;
    },
    /** We came later: is there a game? */
    hello() { if (!s && time - asked > 3) { asked = time; say({ hello: 1 }); } },
  };
  return lead;
}
