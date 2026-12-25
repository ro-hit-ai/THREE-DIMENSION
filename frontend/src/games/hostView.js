// The host of a group hangout on the screen (docs/GAMES.md): a card at the top of the stage with what the host says and, for a game, the buttons. The rules are in host.js.
import { icon, iconWords } from '../ui/icons.js';
import { OFFER, createHost } from './host.js';
import { sendChat } from '../api.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };
const ASK = '[mic] Ask the host for a question', KEYS = ['draw', 'quiz', 'truth', 'ball'];
/** The AI on this computer; on the friends' page there is none, and the host uses its own words. */
async function write(prompt) { const r = await sendChat({ messages: [{ role: 'user', content: prompt }] }); return r.ok && typeof r.body?.text === 'string' ? r.body.text : ''; }

/** panel () -> the hangout's panel; games: [draw, quiz, truth, ball]; about () -> { about, place }; line (text): the host's words for the log; onChange (): draw the panel again */
export function createHostView({ rooms, panel, games, name, about, line, onChange }) {
  const view = () => rooms.view, group = () => view()?.group, muted = (id) => !!group()?.muted.includes(id), game = (k) => games[KEYS.indexOf(k)];
  let drawn = null, before = performance.now(); const phone = matchMedia('(max-width: 560px), (max-width: 1100px) and (orientation: portrait)');
  const host = createHost({
    send: (d) => rooms.date(d), me: () => view()?.me ?? '', boss: () => group()?.host ?? null, leads: () => !!group() && group().host === view().me, others: () => (group() ? view().peers.map((p) => p.id) : []), name, able: (id) => !muted(id),
    playing: () => games.some((g) => g.on), can: (k) => game(k).can, start(k) { game(k).start(false); onChange(); }, about, write, onChange: () => draw(),
  });
  const says = el('p'), bar = el('i'), clock = el('div', { className: 'game-clock' }, bar), yes = button('Yes, let’s play', () => host.yes(), 'primary'), acts = el('div', { className: 'world-row' }, button('Not now', () => host.hide()), yes);
  const card = el('div', { className: 'host-card', hidden: true }, el('span', { className: 'host-sign' }, icon('mic')), el('div', {}, el('strong', { textContent: 'Your host' }), says), button('✕', () => host.hide(), 'host-close'), acts, clock);
  card.querySelector('.host-sign').setAttribute('aria-hidden', 'true'); card.querySelector('.host-close').setAttribute('aria-label', 'Hide what the host says');
  function draw() {
    const s = host.shown; if (s?.from !== drawn) { drawn = s?.from ?? null; if (s) { says.textContent = s.text; card.classList.remove('comes'); void card.offsetWidth; card.classList.add('comes'); line(s.text); } } // the log reads it out to a screen reader
    // on a phone it would cover the faces: a game on offer stands in the panel, and mere words are in the log
    if (phone.matches && card.parentElement !== panel()) panel().querySelector('.world-head').after(card); else if (!phone.matches && card.parentElement === panel()) panel().parentElement.append(card);
    card.hidden = !s || (phone.matches && !s.game); acts.hidden = clock.hidden = !s?.game; card.classList.toggle('offers', !!s?.game); yes.disabled = muted(view()?.me); onChange();
  }
  phone.addEventListener('change', () => { if (host.shown) draw(); }); // the phone was turned: the card belongs elsewhere
  const askBtn = button(ASK, () => host.ask()), onBtn = button('', () => host.set(!host.on));
  return {
    card, host, buttons: [askBtn, onBtn],
    /** In the menu: anyone may ask, whoever runs the hangout may turn the host off. */
    menu() { askBtn.hidden = !host.on; onBtn.hidden = !host.leads; iconWords(onBtn, host.on ? '[mute] Turn the host off' : '[mic] Turn the host on'); },
    take: (id, data) => host.take(id, data), heard: () => host.heard(), end() { host.end(); card.hidden = true; drawn = null; },
    /** By the clock and not by the frames: a busy computer draws few, and nobody should wait longer for that. */
    tick() { const now = performance.now(); host.tick(Math.min(1, (now - before) / 1000)); before = now; if (host.shown?.game) bar.style.width = `${(100 * host.left) / OFFER}%`; },
  };
}
