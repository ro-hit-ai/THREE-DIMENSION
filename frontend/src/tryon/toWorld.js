// Magic Mirror, step 4: "Wear it in the world". What is worn in the mirror goes onto the avatar, and the app opens the World with it on.
// The mirror leaves a note in this browser (localStorage) with the pieces' ids, and nothing else; the app reads it once when it starts
// (main.js), puts the pieces on through Dress up (so they are kept like any other choice) and removes the note. Nothing is sent anywhere.
import { FROM_MIRROR } from '../avatar/wardrobe.js';

export const HANDOFF = 'avatar-studio-from-mirror';
const FRESH_FOR = 10 * 60 * 1000; // an older note is from another visit: it is dropped, not worn
const KEYS = { glasses: 'eyewear', earrings: 'earrings', necklaces: 'necklace', watches: 'wrist', rings: 'rings' }; // the mirror's kinds, the avatar's look

/** The part of the avatar's look that the mirror changes: each piece worn in it. A kind with nothing on keeps what the avatar wears. */
export function mirrorPatch(wearing = {}) {
  const out = {};
  for (const [kind, key] of Object.entries(KEYS)) if (FROM_MIRROR[key].some(([id]) => id === wearing[kind])) out[key] = wearing[kind];
  return out;
}

/** Leaves the note and goes to the app's World. Returns false (and stays) when nothing is worn. */
export function wearInWorld(wearing, { storage = globalThis.localStorage, go = (url) => location.assign(url), now = Date.now() } = {}) {
  const look = mirrorPatch(wearing);
  if (!Object.keys(look).length) return false;
  try { storage.setItem(HANDOFF, JSON.stringify({ look, at: now })); } catch { return false; } // a private window keeps nothing: the World would open without them
  go('/?go=world');
  return true;
}

/** The pieces the mirror left for the avatar, once: the note is removed. null when there is none, or it is old or not one. */
export function takeHandoff(storage = globalThis.localStorage, now = Date.now()) {
  let note = null;
  try { note = JSON.parse(storage.getItem(HANDOFF)); storage.removeItem(HANDOFF); } catch { return null; }
  if (!note || typeof note !== 'object' || !(now - note.at >= 0 && now - note.at < FRESH_FOR)) return null;
  const back = Object.fromEntries(Object.entries(KEYS).map(([kind, key]) => [kind, note.look?.[key]])), look = mirrorPatch(back);
  return Object.keys(look).length ? look : null;
}
