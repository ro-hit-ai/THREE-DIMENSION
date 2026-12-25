// What the page says when something does not work: a plain sentence. What only helps whoever set the studio up (a command, a file, an address) waits
// behind "How to fix it". On the page for invited friends that part is left out: they cannot do anything with it. docs/LAYOUT.md.
import { FRIENDS } from '../friends.js';

export const OFFLINE = 'The studio is not answering right now. Please try again in a moment.';
const NO_VOICE = 'No voice is installed on this computer yet, so the avatar cannot speak out loud.';
const NO_CHAT = 'The AI chat is not ready on this computer yet.';
const RULES = [ // the first that fits
  [/espeak|piper|voices? (?:was|were) not found|no voices? (?:is|are) installed/i, NO_VOICE, 'The avatar cannot speak out loud right now.'],
  [/ollama|api key|llama|\.env\b/i, NO_CHAT, 'The AI chat is not available right now.'],
  [/\bbackend\b|HTTP \d|restart|\bnpm\b|\bserver\b/i, OFFLINE, OFFLINE],
  [/\bdocs\/|\bsudo\b|`|127\.0\.0\.1|localhost/i, 'This is not set up on this computer yet.', 'This is not available right now.'],
];

/** A message in plain words: { text, detail }. detail: the message as it came, for whoever can use it; '' when it was plain already. */
export function plainTrouble(message, friends = FRIENDS) {
  const said = String(message ?? '').trim(), rule = RULES.find(([words]) => words.test(said));
  if (!said || said === OFFLINE || !rule) return { text: said, detail: '' };
  return { text: friends ? rule[2] : rule[1], detail: friends ? '' : said };
}

/** Puts a message in a status line, the technical part folded away. */
export function showTrouble(el, message, friends = FRIENDS) {
  const { text, detail } = plainTrouble(message, friends);
  el.textContent = text;
  if (!detail) return;
  const more = document.createElement('details'), title = document.createElement('summary'), words = document.createElement('p');
  more.className = 'trouble-how'; title.textContent = 'How to fix it'; words.textContent = detail;
  more.append(title, words); el.append(more);
}
