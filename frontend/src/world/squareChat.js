// Writing on the square (docs/WORLD.md): the line at the bottom, a few words to begin with, and the last lines over it. What is written also stands over the head of whoever wrote it (bubbles.js).
// The rules are the server's (backend/app/lobby.py): whoever is blocked or muted is not heard, and nothing is kept.
import { icon } from '../ui/icons.js';

export const STARTERS = ['Hi everyone!', 'I like your style', 'Who wants to go for a drive?'];
export const SHOWN = 3, FADES = 14; // lines over the box while it is small; seconds they stay there

/** Which lines are seen: all when the chat is open, else the last few that are still fresh. */
export const seenLines = (log, open, now) => (open ? log : log.filter((l) => now - l.at < FADES).slice(-SHOWN));

/** lobby: lobby.js; onSaid (text): we said it, and it went. */
export function createSquareChat({ lobby, onSaid = () => {}, now = () => performance.now() / 1000, doc = document }) {
  const el = (tag, o = {}, ...kids) => { const e = Object.assign(doc.createElement(tag), o); e.append(...kids); return e; };
  const button = (text, act, className = '') => { const b = el('button', { type: 'button', className, textContent: text }); b.addEventListener('click', act); return b; };
  const list = el('ul', { className: 'world-said' }); list.setAttribute('role', 'log'); list.setAttribute('aria-label', 'Chat on the square');
  const starters = el('div', { className: 'world-starters' }, ...STARTERS.map((t) => button(t, () => { if (put(t)) words.focus({ preventScroll: true }); })));
  const words = el('input', { type: 'text', maxLength: 200, placeholder: 'Say something…', autocomplete: 'off', enterKeyHint: 'send' }); words.setAttribute('aria-label', 'Write to everyone on the square');
  const all = button('', () => { open = !open; signing = false; draw(); }, 'world-chat-open'); all.append(icon('message'));
  const signs = button('', () => { signing = !signing; if (signing) open = false; draw(); }, 'world-chat-open'); signs.append(icon('smile')); signs.setAttribute('aria-label', 'Wave, smile, dance and more');
  const send = el('button', { type: 'submit', className: 'primary', textContent: 'Send' }), form = el('form', { className: 'world-line' }, all, words, signs, send);
  const box = el('div', { className: 'world-chat', hidden: true }, list, starters, form); let open = false, signing = false, key = '', wrote = false;
  function put(text) { if (!lobby.say(text)) return false; wrote = true; onSaid(text); draw(); return true; }
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = words.value.trim(); if (!t) words.focus(); else if (put(t)) words.value = ''; });
  words.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open = false; words.blur(); draw(); } });
  words.addEventListener('focus', () => { signing = false; draw(); }); words.addEventListener('blur', () => setTimeout(draw, 200)); // a starter is pressed first
  function draw() {
    if (box.hidden) return;
    box.classList.toggle('signing', signing); signs.setAttribute('aria-expanded', String(signing));
    const seen = seenLines(lobby.state.log, open, now()), here = lobby.people.length > 0, k = JSON.stringify([open, seen.map((l) => l.n), here]);
    starters.hidden = signing || wrote || !here || (doc.activeElement !== words && lobby.state.log.length > 0); words.placeholder = here ? 'Say something…' : 'Nobody else is here yet'; send.disabled = !lobby.state.ready;
    if (k === key) return; key = k;
    all.setAttribute('aria-expanded', String(open)); all.setAttribute('aria-label', open ? 'Close the chat' : 'Show the whole chat'); box.classList.toggle('open', open);
    list.replaceChildren(...(open && !seen.length ? [el('li', { className: 'none', textContent: 'Nobody has written yet.' })] : seen.map((l) => el('li', { className: l.id === 'me' ? 'mine' : '' }, el('b', { textContent: l.id === 'me' ? 'You' : l.name }), ` ${l.text}`))));
    if (open) list.scrollTop = list.scrollHeight;
  }
  let wait = 0;
  return { box, draw, show(on) { box.hidden = !on; key = ''; if (!on) { open = signing = wrote = false; words.value = ''; } draw(); }, tick(dt) { if ((wait -= dt) > 0) return; wait = 0.5; draw(); }, get open() { return open; } };
}
