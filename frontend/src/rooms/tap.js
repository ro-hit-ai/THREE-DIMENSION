// Live rooms: listening in on our own avatar, so what it does can be sent to the other page. The avatar's interface (avatar/index.js) is
// wrapped, not changed: every call still goes to the avatar as before, and is also reported. Moods (setMood) and mirror mode (setMirror) are
// followed when the avatar has them; on a page without them nothing is wrapped for them.

/** Told in their own way, so not again as a movement: stroking a pet with the pet (meet.js pet()), a move with the game (games/), a cup with the coffee (world/doing.js; twice would spoil the cheers). */
const TOLD = ['stroke', 'reach', 'sketch', 'ballhold', 'ballthrow', 'ballreach', 'sip', 'raise', 'toast', 'lower', 'bite'];
const WRAPPED = ['play', 'setMouth', 'setSpeaking', 'setMood', 'setMirror', 'feel'];

/**
 * @param avatar the avatar on the stage
 * @param report (kind, detail): 'gesture' {name, strength, quiet} | 'mood' {name, gesture} | 'feel' {name, seconds}
 * @returns { state: { mouth, speaking, mirror }, untap() }
 */
export function tapAvatar(avatar, report) {
  const own = {};
  const state = { mouth: { open: 0, widthFactor: 1, shape: 0, exact: false }, speaking: false, mirror: null };
  for (const name of WRAPPED) if (typeof avatar[name] === 'function') { const fn = avatar[name]; own[name] = (...args) => fn.apply(avatar, args); own[name].original = fn; }

  if (own.play) avatar.play = (name, opts = {}) => {
    const p = own.play(name, opts);
    if (!TOLD.includes(name)) report('gesture', { name, strength: opts.strength ?? 1, quiet: !!opts.quiet });
    return p;
  };
  if (own.setMouth) avatar.setMouth = (m) => { state.mouth = { open: m?.open ?? 0, widthFactor: m?.widthFactor ?? 1, shape: m?.shape ?? 0, exact: !!m?.exact }; return own.setMouth(m); };
  if (own.setSpeaking) avatar.setSpeaking = (on) => { state.speaking = !!on; return own.setSpeaking(on); };
  if (own.setMood) avatar.setMood = (name, opts = {}) => { const r = own.setMood(name, opts); report('mood', { name: name ?? null, gesture: opts.gesture !== false }); return r; };
  if (own.feel) avatar.feel = (name, seconds = 2) => { own.feel(name, seconds); report('feel', { name: name ?? null, seconds }); }; // the face of one sentence
  if (own.setMirror) avatar.setMirror = (m) => { state.mirror = m ?? null; return own.setMirror(m); };

  return {
    state,
    untap() { for (const [name, fn] of Object.entries(own)) avatar[name] = fn.original; },
  };
}
