// The page for invited friends on other computers (docs/FRIENDS_ONLINE.md): the same page, built with `npm run build:friends`. There the backend has only
// Dating, the voices and the live rooms, so what needs more is left out (friends.css), and nothing is said to stay on "this computer".

export const FRIENDS = typeof __FRIENDS__ !== 'undefined' && __FRIENDS__; // set by vite.config.js
const KEY = 'datingInvite', CODE = /^#invite=([\w-]{16,64})$/;

/** Takes the invite out of the address (so it is not seen or copied with it) and keeps it until the profile is made. -> the code, or null */
export function takeInvite({ location = window.location, history = window.history, storage = window.localStorage } = {}) {
  const code = location.hash.match(CODE)?.[1] ?? null;
  if (code) { try { storage.setItem(KEY, code); } catch { /* not kept: still used now */ } history.replaceState(null, '', location.pathname); }
  return code ?? keptInvite(storage);
}
export function keptInvite(storage = window.localStorage) { try { return storage.getItem(KEY); } catch { return null; } }
export function dropInvite(storage = window.localStorage) { try { storage.removeItem(KEY); } catch { /* */ } }

/** What is agreed to when signing up. */
export const consentText = (friends = FRIENDS) => (friends
  ? 'I agree that my profile, answers and messages are stored on the computer of the friend who invited me, for the friends test. That friend can read them, and also what a report holds: its note and the last messages. I can delete my profile here at any time; reports stay until that friend deletes them.'
  : 'I agree that my profile and answers are stored on this computer for the friends test. I can delete them here at any time.');
export const storedOn = (friends = FRIENDS) => (friends ? 'the computer of the friend who invited you' : 'this computer');
