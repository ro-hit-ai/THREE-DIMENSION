// The face reveal (docs/DATING_REVEAL.md), the rules: late in a hangout each may say in private that they are ready to show their face. Only when both are,
// both avatars fade into the two real faces. No DOM here, so the tests run it with two pages.
import { OFFLINE } from '../ui/trouble.js';

export const FADE = 1.8, SHORT = 0.25; // seconds from avatar to face, and for whoever wants little movement
const EVERY = 2000, MISSES = 2; // how often a yes is renewed (it lasts 12 s, dating_reveal.py); after so many unanswered tries it ends: nobody can say that both are still ready
const ALONE = 'This is only for the two of you, while you are together.', LINE = 'Your camera needs a direct line between you two, and there is none now. A photo works without one.';

/**
 * States: 'none', 'choosing' (we pick photo or camera and see ourselves), 'mine' (we said we are ready), 'both' (the faces show).
 * @param ask (word?, how?) -> { mine, both, my_photo, theirs_how } | { no: words } when refused | null when the backend does not answer
 * @param camera () -> Promise<MediaStream>; send (track | null) -> whether it goes to the other
 * @param together () -> whether exactly the two of us are here; direct () -> whether on a direct line
 */
export function createReveal({ ask, camera, send, together, direct, onChange = () => {}, every = EVERY, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let state = 'none', why = '', how = null, theirs = null, hasPhoto = false, stream = null, timer = null, misses = 0, busy = false, turn = 0, words = Promise.resolve(); // turn: what is still under way from before a stop counts no more
  const go = (s, text = '') => { state = s; why = text; onChange(); };
  const tell = (...a) => (words = words.then(() => ask(...a), () => ask(...a)).catch(() => null)); // one after the other: a late 'keep' never overtakes a 'no'
  const off = (s) => { for (const t of s?.getTracks() ?? []) { t.onended = null; t.stop(); } };
  function closeCamera() { if (stream) { send(null); off(stream); } stream = null; }

  function stop(text = '') {
    clearTimer(timer); turn++; busy = false; misses = 0;
    const said = state === 'mine' || state === 'both', was = state;
    closeCamera(); how = theirs = null;
    if (said) tell('no'); // when it does not arrive, the yes runs out by itself
    if (was !== 'none' || text !== why) go('none', text);
  }
  const wrong = () => (!together() ? ALONE : how === 'camera' && !direct() ? LINE : '');
  function take(r) {
    if (r?.no) { stop(r.no); return; }
    if (!r) { if (++misses >= MISSES) { stop('The studio is not answering, so you are both avatars again.'); return; } } else {
      misses = 0; hasPhoto = r.my_photo;
      const no = wrong(); if (no) { stop(no); return; }
      if (!r.mine || (state === 'both' && !r.both)) { stop(state === 'both' ? 'You are both avatars again.' : 'That took too long. You can say it again when you like.'); return; }
      if (r.both && (state !== 'both' || theirs !== r.theirs_how)) {
        if (state !== 'both' && stream && !send(stream.getVideoTracks()[0])) { stop('Your camera could not be sent, so you are both avatars again.'); return; }
        theirs = r.theirs_how; go('both');
      }
    }
    const now = turn; timer = setTimer(async () => { if (now !== turn) return; const next = await tell('keep'); if (now === turn) take(next); }, every);
  }

  return {
    get state() { return state; }, get why() { return why; }, get busy() { return busy; }, get stream() { return stream; },
    /** How we show ourselves: null (not chosen yet), 'photo' or 'camera'. */
    get how() { return how; },
    /** How they do, only while both are ready. */
    get theirs() { return state === 'both' ? theirs : null; },
    get hasPhoto() { return hasPhoto; },
    /** The choice between photo and camera. Nobody is told. */
    async open() {
      if (state !== 'none' || busy) return;
      if (!together()) { go('none', ALONE); return; }
      busy = true; why = ''; onChange(); const now = ++turn, r = await tell();
      if (now !== turn) return; busy = false;
      if (!r || r.no) { go('none', r?.no ?? OFFLINE); return; }
      hasPhoto = r.my_photo; go('choosing');
    },
    /** Shows us to ourselves, for us alone; null: back to the choice. */
    async pick(kind) {
      if (state !== 'choosing' || busy || (kind === 'photo' && !hasPhoto)) return;
      closeCamera(); how = null; why = ''; const now = ++turn;
      if (kind !== 'camera') { how = kind; onChange(); return; }
      if (!direct()) { go('choosing', LINE); return; }
      busy = true; onChange(); let got = null, e = null;
      try { got = await camera(); } catch (err) { e = err; }
      if (now !== turn) { off(got); return; } // gone meanwhile: the light goes out again
      busy = false;
      if (!got) { go('choosing', e?.name === 'NotAllowedError' ? 'The browser may not use the camera. Allow it beside the address, then try again.' : e?.name === 'NotFoundError' ? 'No camera was found.' : 'The camera could not be opened. Another program may be using it.'); return; }
      stream = got; how = 'camera'; for (const t of got.getVideoTracks()) t.onended = () => stop('Your camera was turned off, so you are an avatar again.');
      go('choosing');
    },
    /** We are ready. The other finds out only by being ready too. */
    async yes() {
      if (state !== 'choosing' || !how || busy) return;
      const no = wrong(); if (no) { stop(no); return; }
      const now = ++turn; go('mine'); const r = await tell('yes', how);
      if (now !== turn) return;
      if (!r) { stop('The studio is not answering, so this was not saved.'); return; }
      take(r);
    },
    stop,
    /** Every now and then: somebody came or left, or the line changed. */
    check() { if (state === 'none') return; const no = wrong(); if (no) stop(state === 'both' && no === ALONE ? 'You are both avatars again.' : no); },
  };
}

/** How far the faces are out, 0..1, a step of dt seconds later. both: whether they should be; ready: whether both pictures are there: the two always fade together. */
export function fade(k, dt, { both, ready, calm }) { const step = dt / (calm ? SHORT : FADE); return Math.max(0, Math.min(1, k + (both && ready ? step : both ? 0 : -step))); }
export const soft = (k) => k * k * (3 - 2 * k);
/** Which half is ours: the side our avatar stands on, so each face comes where its avatar was. x: across the picture, or null. */
export const oursLeft = (me, them) => me === null || them === null || Math.abs(me - them) < 0.02 || me < them;
