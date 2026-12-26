// The words around a match (docs/DATING_MATCHES.md): how a fit reads, ideas for a first message, and the invitation to a date inside a
// message. No DOM here, so the tests run it.
import { normalizeCode, showCode, validCode } from '../rooms/protocol.js';

/** What to ask about an interest both have. Interests without one of their own get a general question. */
const ASK = {
  music: 'What song is on repeat for you right now?', live_music: 'What is the best concert you have been to?', movies: 'Which film could you watch again tonight?',
  tv_series: 'Which series should I start next?', reading: 'What are you reading at the moment?', cooking: 'What is the dish you are proudest of?',
  street_food: 'Where is the best street food in your city?', coffee: 'Where do you get your favourite coffee?', tea: 'Chai: strong or light?',
  travel: 'Which trip would you do all over again?', road_trips: 'What is your favourite road trip so far?', trekking: 'Which trek is next on your list?',
  photography: 'What do you like to take pictures of?', cricket: 'Which match will you never forget?', football: 'Which team has your heart?',
  gym: 'Morning or evening at the gym?', running: 'Where do you like to run?', yoga: 'How did you start with yoga?', dancing: 'What gets you on the dance floor?',
  video_games: 'What are you playing these days?', board_games: 'Which board game do you always win?', chess: 'Who opens: you or me?', comedy: 'Who makes you laugh the most?',
  animals: 'Which animal would you have if you could?', baking: 'What did you bake last?', space: 'Would you go to space if you could?', karaoke: 'What is your karaoke song?',
};

/** Up to `most` first lines, from what the two share. */
export function openers(card, labelOf, most = 3) {
  const out = (card.shared_interests ?? []).map((i) => ASK[i] ?? `You like ${labelOf(i).toLowerCase()} too! How did that start?`);
  out.push('What made you smile this week?', 'What does a perfect Sunday look like for you?', 'What is something you could talk about for hours?');
  return [...new Set(out)].slice(0, most);
}

export function fitText(fit) {
  if (fit === null || fit === undefined) return 'Too few answers in common to say';
  return `${fit}% fit`;
}

/** Whom People shows of what the backend sent: `person` (null: nobody now), how many `left` after them, whether they are the `wildcard`, and `hidden`: how many wait behind Show more. */
export function turnOf({ suggestions, today = suggestions.length, wildcard = null }, all = false) {
  const n = all ? suggestions.length : Math.min(today, suggestions.length), person = n ? suggestions[0] : null;
  return { person, left: Math.max(0, n - 1), wildcard: !!person && person.id === wildcard, hidden: suggestions.length - n };
}

export const invitation = (code) => `Would you like to hang out with me as avatars? The code is ${showCode(normalizeCode(code))}.`;
/** An invitation to one's own place (world/visit.js), and the code in it. */
export const homeInvitation = (code) => `Would you like to come over to my place? The code is ${showCode(normalizeCode(code))}.`;
export const INVITED_FOR = 3 * 3600 * 1000; // ms an invitation keeps its button: the room is long gone after that
/** The room code in an invitation, or null: only in the sentence the button writes (or wrote, before it said "hang out"), so no other six letters turn into a button. */
export const invitedTo = (text) => codeAfter('(?:hang out with me as avatars|avatar date with me)', text);
export const invitedHome = (text) => codeAfter('come over to my place', text);
function codeAfter(words, text) {
  const m = new RegExp(`${words}\\? The code is ([A-Z0-9]{3} ?[A-Z0-9]{3})\\.`).exec(text ?? ''), code = m && normalizeCode(m[1]);
  return code && validCode(code) ? code : null;
}

/** "14:05" today, else "24 Dec". */
export function timeText(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** What is new: unread messages, and matches not looked at yet (`seen`: ids the person has opened). */
export const countNews = (matches, seen) => matches.reduce((n, m) => n + (m.unread || (m.last || seen.includes(m.id) ? 0 : 1)), 0);
