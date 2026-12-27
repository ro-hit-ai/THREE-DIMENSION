// What the glass phone in the World shows of the friends' messages (docs/WORLD.md, "The glass phone"): pure, so it can be tested.
import { askedFor, askedNow, invitedHome, invitedTo, invitedToStory } from '../dating/talk.js';

/** An invitation in few words, or null. Its buttons are in Friends (dating/people.js), where the phone leads. */
export function invitationIn(text) {
  if (invitedToStory(text)) return 'wants to play a story with you'; if (invitedHome(text)) return 'invites you to their place';
  if (askedNow(text) || askedFor(text)) return 'asks you out'; if (invitedTo(text)) return 'wants to hang out with you'; return null;
}
/** One line for the list. last: { text, mine } or null. */
export function shortOf(last, long = 70) {
  if (!last) return 'You are friends now. Say hello.';
  const what = invitationIn(last.text), t = what ? (last.mine ? 'You sent an invitation' : what[0].toUpperCase() + what.slice(1)) : `${last.mine ? 'You: ' : ''}${last.text.replace(/\s+/g, ' ')}`;
  return t.length > long ? `${t.slice(0, long - 1).trimEnd()}…` : t;
}
/** Who has written something the phone has not rung for yet: the newest of them, or null. rung: Map of id -> when that message was written. */
export function toRing(list, rung) {
  let best = null; for (const f of list) if (f.unread > 0 && f.last && !f.last.mine && rung.get(f.id) !== f.last.at && (!best || +new Date(f.last.at) > +new Date(best.last.at))) best = f;
  return best;
}
/** Only the messages that are not there yet; the answer to sending and a look for new ones may bring the same one. */
export const freshOf = (messages, last) => messages.filter((m) => m.id > last);
