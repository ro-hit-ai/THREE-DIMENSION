// In the AI chat: "put on a red hat and tell me a joke". The part that asks the avatar to change or move is done by the page at once
// (living/understand.js); only the rest goes to the model. Careful on purpose: people talk about clothes and moods without wanting anything
// changed, so a piece counts only when it begins as an order and every word of it was understood. Pure logic.
import { understand, understood } from '../living/understand.js';

const POLITE = /^(?:(?:please|now|hey|ok|okay|so|well|first|next|then|also|can you|could you|would you|will you|can you please|could you please|i want you to|i would like you to|i'd like you to|let's|just|quickly)\s+)+/i;
const ORDER = /^(?:put\b|wear\b|take off\b|take\b.+\boff\b|take (?:me|us|yourself|a bow)\b|remove\b|add\b|change (?:your|the|my|into|it|to)\b|make (?:your|yourself|it|the|my)\b|give (?:yourself|me|it)\b|dress\b|turn (?:your|the|it|around|into)\b|spin\b|dance\b|do (?:a|the|some)\b|wave\b|nod\b|bow\b|smile\b|laugh\b|cheer\b|celebrate\b|undo\b|surprise me\b|become\b|be (?:a|the|happy|angry|sad)\b|(?:go|switch) to\b|look (?:happy|angry|surprised)\b|stop (?:dancing|turning|spinning|smiling)\b)/i;
/** How a piece begins that is talk and not more of the order before it. */
const TALK = /^(?:i|i'm|you|he|she|we|they|it's|its|my|what|who|why|how|when|where|which|is|are|am|do you|does|did|tell|say|sing|explain|let me|please tell|can|could|would|because|if|so)\b/i;

/**
 * @param now what understand() needs
 * @returns { wishes: [result of understand], rest: what is for the model }
 */
export function splitWishes(text, now) {
  // pieces at the even places, what stood between them at the odd ones
  const pieces = String(text ?? '').trim().split(/((?:\s*[.!?;,]+\s*(?:(?:and\s+then|and|then|but)\s+)?)|(?:\s+(?:and\s+then|and|then|but)\s+))/i), wishes = [];
  let rest = '', last = now.last ?? null;
  const known = (words) => { const r = understand(words, { ...now, last }); return understood(r) && !r.problems.length && !r.missed.length && !r.say ? r : null; };
  for (let i = 0; i < pieces.length;) {
    const piece = pieces[i]?.trim(), bare = piece?.replace(POLITE, '');
    let done = 0;
    if (piece && ORDER.test(bare) && (!/^\s*\?/.test(pieces[i + 1] ?? '') || /^(?:please\s+)?(?:can|could|would|will) you\b/i.test(piece))) {
      let far = i; // the order goes on in short pieces: "a black shirt, trousers and shoes"
      while (far + 2 < pieces.length && pieces[far + 2].trim() && !/[!?;]/.test(pieces[far + 1]) && pieces[far + 2].trim().split(/\s+/).length <= 6 && !TALK.test(pieces[far + 2].trim())) far += 2;
      for (let j = far; j >= i && !done; j -= 2) { const r = known([bare, ...pieces.slice(i + 1, j + 1)].join('')); if (r) { wishes.push(r); last = r.last; done = j - i + 2; } }
    }
    if (done) { i += done; continue; }
    if (piece) rest += rest ? (/^\s*$/.test(pieces[i - 1] ?? '') ? ' ' : pieces[i - 1]) + piece : piece;
    if (/[?!.]/.test(pieces[i + 1] ?? '') && piece) rest += pieces[i + 1].trim().replace(/\s*(and|then|but).*$/i, '');
    if (/[?!.]/.test(pieces[i + 1] ?? '')) pieces[i + 1] = ' ';
    i += 2;
  }
  return { wishes, rest: rest.trim() };
}

const DONE = ['There you go. How do I look?', 'Done! Do you like it?', 'Good idea. What do you think?', 'Of course. That feels nice!', 'Here it is!'];
/** What the avatar answers itself when there was nothing for the model; '' when the move says enough. */
export const replyTo = (wishes, n) => (wishes.some((w) => Object.keys(w.look).length || Object.keys(w.spec).length || w.kind) ? DONE[n % DONE.length] : '');
