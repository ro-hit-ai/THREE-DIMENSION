// The glass phone in the World (docs/WORLD.md): it lights up in our avatar's hand when a friend writes, and one reads and answers without leaving the square.
// The phone itself is the one of the story (story/holo/phone.js), loaded when it is first needed; only we see it in our hand.
import './phone.css';
import { iconWords } from '../ui/icons.js';
import { freshOf, invitationIn, shortOf, toRing } from './messages.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };
const SOON = 9000; // ms: on the square one looks more often whether a friend has written
const LOOK = 4, RINGS = 14; // seconds: between two looks for new messages in an open chat; how long it rings

/**
 * @param root #world; getAvatar; calm () reduced motion
 * @param friends dating/panel.js `phone`: { list () -> [{ id, name, unread, last }], read (id, after) -> messages or null, write (id, text) -> whether it went, open (id | null): the chat in Friends }
 * @param here (id) -> whether this friend is on the square; go (id): to them
 */
export function createWorldPhone({ root, getAvatar, calm = () => false, friends, here = () => false, go = () => {} }) {
  const pane = el('section', { className: 'world-phone', hidden: true }); pane.setAttribute('aria-label', 'Your phone'); root.append(pane);
  const rung = new Map(); let on = false, sits = false, state = 'away', who = null, last = 0, list = null, look = 0, time = 0, glass = null, held = null, wanted = 'close', coming = false, asked = 0;
  const later = button('Later', () => away()), shut = () => { const b = button('', () => away(), 'phone-shut'); b.textContent = '×'; b.setAttribute('aria-label', 'Put the phone away'); return b; };

  // ---- in the hand ----
  function hold(what) { wanted = what; if (what !== 'close' && !glass && !coming) { coming = true; import('../story/holo/phone.js').then((m) => { coming = false; if (on) make(m); }, () => { coming = false; }); } else if (glass && !sits) glass[what](); }
  function make(m) { held = getAvatar(); glass = m.createHoloPhone(held, { calm: calm() }); if (wanted !== 'close' && !sits) glass[wanted](); }
  function drop() { glass?.dispose(); glass = held = null; }

  // ---- on the pane ----
  const show = (next, ...kids) => { state = next; pane.dataset.state = next; pane.hidden = next === 'away'; pane.replaceChildren(...kids.filter(Boolean)); };
  function away() { const had = pane.contains(document.activeElement); show('away'); who = list = null; hold('close'); if (had) root.querySelector('.world-friends-open')?.focus({ preventScroll: true }); }
  function ring(f) {
    rung.set(f.id, f.last.at); if (state !== 'away' && state !== 'rings') return; time = 0; const text = invitationIn(f.last.text), open = button('Open', () => chat(f), 'primary');
    const says = el('p', { className: 'phone-says' }, el('strong', { textContent: f.name }), ` ${text ?? shortOf(f.last, 90)}`); says.setAttribute('role', 'status'); show('rings', says, el('div', { className: 'phone-does' }, later, open)); hold('open'); // held up at once: low before the body nobody would see it from behind
  }
  function drawList() {
    const all = friends.list();
    show('list', el('header', {}, el('h2', { textContent: 'Messages' }), shut()), all.length ? el('ul', { className: 'phone-friends' }, ...all.map((f) => {
      const b = button('', () => chat(f)); b.append(...[el('span', { className: 'phone-first', textContent: [...f.name][0] ?? '', ariaHidden: 'true' }), el('span', { className: 'phone-line' }, el('strong', { textContent: f.name }), here(f.id) ? el('small', { textContent: 'here now' }) : null, el('span', { textContent: shortOf(f.last) })), f.unread ? el('b', { className: 'phone-new', textContent: f.unread, ariaLabel: `${f.unread} new` }) : null].filter(Boolean)); return el('li', {}, b);
    })) : el('p', { textContent: 'Your friends’ messages come here. You have no friends in the app yet.' }), el('div', { className: 'phone-does' }, button(all.length ? 'All of Friends' : 'Find friends', () => { away(); friends.open(null); })));
  }
  function add(messages) {
    const fresh = freshOf(messages, last); if (!fresh.length || !list) return; last = fresh.at(-1).id; const low = list.scrollHeight - list.scrollTop - list.clientHeight < 60 || fresh.some((m) => m.mine);
    list.append(...fresh.map((m) => { const what = invitationIn(m.text); return el('li', { className: m.mine ? 'mine' : 'theirs' }, el('span', { textContent: what && !m.mine ? `${who.name} ${what}.` : m.text }), what && !m.mine ? button('Answer in Friends', () => { const id = who.id; away(); friends.open(id); }, 'primary') : null); }));
    const at = fresh.at(-1); if (!at.mine) rung.set(who.id, at.at); if (low) list.scrollTop = list.scrollHeight;
  }
  async function chat(f) {
    who = f; last = 0; look = 0; list = el('ul', { className: 'phone-chat' }); list.setAttribute('aria-live', 'polite');
    const mine = list, words = el('input', { type: 'text', maxLength: 500, autocomplete: 'off', enterKeyHint: 'send', placeholder: `Write to ${f.name}`, ariaLabel: `Write to ${f.name}` }), note = el('p', { className: 'phone-note', hidden: true }); note.setAttribute('role', 'status');
    const form = el('form', { className: 'phone-write' }, words, el('button', { type: 'submit', className: 'primary', textContent: 'Send' })), back = button('', () => drawList(), 'phone-back'); back.textContent = '←'; back.setAttribute('aria-label', 'All messages');
    let busy = false; form.addEventListener('submit', async (e) => { e.preventDefault(); const t = words.value.trim(); if (!t || busy) return; busy = true; words.value = ''; const ok = await friends.write(f.id, t); busy = false; note.hidden = ok; if (!ok) { note.textContent = 'That was not sent. Please try again.'; if (!words.value) words.value = t; return; } if (list === mine) await readNow(); });
    show('chat', el('header', {}, back, el('h2', { textContent: f.name }), here(f.id) ? button('Go to them', () => { away(); go(f.id); }) : null, shut()), list, note, form); hold('open'); words.focus({ preventScroll: true }); await readNow();
  }
  async function readNow() {
    const mine = list, me = ++asked; if (!mine) return; look = 0; const r = await friends.read(who.id, last); if (list !== mine || me !== asked) return;
    if (r) add(r); if (!mine.children.length) mine.append(el('li', { className: 'phone-empty', textContent: r ? 'Nothing written yet. Say hello!' : 'The messages could not be loaded. They are looked for again.' })); else if (mine.children.length > 1) mine.querySelector('.phone-empty')?.remove();
  }
  return {
    get state() { return state; },
    /** The Friends button: all messages, or away again. */
    toggle() { if (state === 'away' || state === 'rings') { drawList(); hold('open'); } else away(); },
    /** Something may be new, or somebody came or went. */
    news() { if (!on) return; const f = toRing(friends.list(), rung); if (f && !(state === 'chat' && who?.id === f.id)) ring(f); if (state === 'list' && !pane.contains(document.activeElement)) drawList(); },
    /** Every frame. square: whether we walk about there and nobody asks us something; seated: in a chair one does not hold it up. */
    tick(dt, square, seated = false) {
      if (square !== on) { on = square; if (!on) { if (state !== 'away') away(); drop(); } else this.news(); }
      if (!on) return; if (glass && held !== getAvatar()) { drop(); if (wanted !== 'close') hold(wanted); }
      friends.look?.(SOON);
      if (seated !== sits) { sits = seated; glass?.[sits ? 'close' : wanted](); }
      if (state === 'rings' && (time += dt) > RINGS) away(); if (state === 'chat' && (look += dt) > LOOK) readNow();
    },
    /** After our avatar has moved. */
    late(dt) { glass?.update(dt); },
  };
}
