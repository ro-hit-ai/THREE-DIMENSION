// The home screen: what a visitor sees first. On the first visit three steps that are done right here (a body, a look, a first sentence), later a row of
// quick moves; under them a picture for every feature, one press away. The features are in features.js. docs/LAYOUT.md.
import './home.css';
import { FEATURES } from './features.js';
import { STEPS, createPath } from './path.js';

const LOOKS = [['Rockstar', '🎸'], ['Royal', '👑'], ['Beach', '🏝️'], ['Hero', '🦸'], ['Cowboy', '🤠']]; // of the ready-made ones (avatar/wardrobe.js)
const QUICK = [['wave', '👋', 'Wave'], ['dance', '💃', 'Dance'], ['robot', '🤖', 'Robot'], ['laugh', '😂', 'Laugh']];
const HELLO = 'Hello! I am your avatar. Nice to meet you!';

/**
 * @param does kind(), showKind(kind), drawing(), draw(name), wear(look), surprise(), play(move), say(words) -> Promise<false when it could not>,
 *   sayNote() why not, dress(section) and card() for features.js
 */
export function initHome(root, does, { storage = window.localStorage } = {}) {
  const path = createPath(storage);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const button = (text, act, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', act); return b; };
  const emoji = (icon, label, act) => { const b = button('', act, 'home-emoji'), i = el('i', { textContent: icon }); i.setAttribute('aria-hidden', 'true'); b.append(i, label); return b; };
  let words = HELLO, making = false;

  // ---- pressing a feature ----
  function open(f) {
    const { press, dress, card, unfold, at } = f.go;
    if (card) { does.card(); return; }
    if (dress) does.dress(dress);
    else { const b = document.getElementById(press), panel = document.getElementById(b?.getAttribute('aria-controls') ?? ''); if (!panel || panel.hidden) b?.click(); } // pressing the button of an open panel would close it
    if (unfold) document.querySelector(unfold).open = true;
    requestAnimationFrame(() => { // the panel is there now
      const part = at && document.querySelector(at);
      if (part) { part.scrollIntoView({ block: 'center' }); part.focus({ preventScroll: true }); } else if (document.activeElement === document.body || !document.activeElement?.offsetParent) document.getElementById('drawer-title').focus({ preventScroll: true });
    });
  }
  const feature = (id) => open(FEATURES.find((f) => f.id === id));

  // ---- the first steps ----
  const start = el('section', { id: 'home-start' });
  start.setAttribute('aria-label', 'First steps');
  const pick = (picture, label, on, act) => { const b = button('', act, 'home-pick'); b.append(el('img', { src: `/ui/${picture}.webp`, alt: '' }), label); if (on !== null) b.setAttribute('aria-pressed', String(on)); return b; };
  function choose() {
    const body = (kind) => () => { path.did(0); does.showKind(kind); draw(); }, look = (name) => () => { does.draw(name); draw(); };
    const photo = pick('home-photo', 'My photo', null, () => feature('photo')); photo.dataset.needs = 'photo';
    const ways = el('div', { className: 'home-ways' }, ...[['realistic', 'Realistic'], ['stylized', 'Cartoon']].map(([v, l]) => { const b = button(l, look(v)); b.setAttribute('aria-pressed', String(does.drawing() === v)); return b; }));
    ways.setAttribute('role', 'group'); ways.setAttribute('aria-label', 'How it is drawn');
    return ['Who do you want to be?', el('div', { className: 'home-picks' }, pick('kind-male', 'Man', does.kind() === 'male', body('male')), pick('kind-female', 'Woman', does.kind() === 'female', body('female')), photo, ways)];
  }
  const dress = () => ['Pick a look. You can change every piece later.', el('div', { className: 'home-row' }, ...LOOKS.map(([name, icon]) => emoji(icon, name, () => { path.did(1); does.wear(name); steps(); })), emoji('🎲', 'Surprise me', () => { path.did(1); does.surprise(); steps(); }))];
  function talk() {
    const input = el('input', { type: 'text', maxLength: 200, value: words }), note = el('p', { className: 'home-note' }); note.setAttribute('role', 'status');
    input.setAttribute('aria-label', 'What it says'); input.addEventListener('input', () => { words = input.value; });
    const line = el('form', { className: 'home-say' }, input, el('button', { type: 'submit', className: 'primary', textContent: '▶ Say it' }));
    line.addEventListener('submit', async (e) => {
      e.preventDefault(); if (making || !words.trim()) return;
      making = true; path.did(2); steps(); note.textContent = 'Listen…';
      const said = await does.say(words); // false when it could not
      making = false; note.textContent = said === false ? does.sayNote() || 'It could not speak. Is the backend running?' : '';
      if (said === false) does.play('wave');
    });
    return ['Give it something to say, and press the button.', line, note];
  }
  const ready = () => ['Your avatar is ready. Where to now?', el('div', { className: 'home-row' }, emoji('🌍', 'Enter the world', () => { finish(); feature('world'); }), emoji('🖼️', 'Share card', () => { finish(); feature('card'); }), emoji('🎬', 'Record a video', () => { finish(); feature('record'); }), emoji('🧭', 'Look around', finish))];
  const quick = () => [el('div', { className: 'home-row' }, ...QUICK.map(([move, icon, label]) => emoji(icon, label, () => does.play(move))), emoji('🎲', 'Surprise me', () => does.surprise()))];
  function finish() { path.finish(); draw(); }

  const list = el('ol', { className: 'home-steps' });
  /** The numbers on top: which step this is, and what is done. */
  function steps() {
    list.replaceChildren(...STEPS.map((name, n) => {
      const b = button('', () => { path.go(n); draw(); }), mark = el('i', { textContent: path.isDone(n) ? '✓' : n + 1 });
      b.append(mark, name); if (path.isDone(n)) b.dataset.done = 'yes'; if (n === path.at) b.setAttribute('aria-current', 'step');
      return el('li', {}, b);
    }));
  }
  function draw() {
    const focus = [...start.querySelectorAll('button, input')].indexOf(document.activeElement);
    start.dataset.over = String(path.over); start.classList.toggle('arrived', path.arrived && !path.over);
    if (path.over) start.replaceChildren(el('h2', { textContent: 'Try something' }), ...quick());
    else {
      const [title, ...body] = path.arrived ? ready() : [choose, dress, talk][path.at]();
      steps();
      const next = button(path.at === STEPS.length - 1 ? 'Finish' : 'Next', () => { path.go(path.at + 1); draw(); start.querySelector('h2').focus(); }, 'primary home-next');
      const h = el('h2', { textContent: title, tabIndex: -1 });
      start.replaceChildren(el('div', { className: 'home-top' }, list, ...(path.arrived ? [] : [button('Skip', finish, 'home-skip'), next])), h, ...body);
    }
    if (focus >= 0) start.querySelectorAll('button, input')[focus]?.focus({ preventScroll: true });
  }

  // ---- everything there is ----
  const PICTURES = { character: ['kind-male', 'kind-female', 'kind-styled'], head: ['kind-mannequin'] };
  const grid = el('div', { id: 'home-features' }, ...FEATURES.map((f) => {
    const b = button('', () => open(f), 'home-feature'), show = el('span', { className: 'home-picture' });
    show.append(...(PICTURES[f.picture] ?? [`home-${f.picture}`]).map((src) => el('img', { src: `/ui/${src}.webp`, alt: '', decoding: 'async' })));
    show.setAttribute('aria-hidden', 'true');
    b.dataset.feature = f.id; b.dataset.group = f.group; b.dataset.needs = f.id;
    b.append(show, el('strong', { textContent: f.name }), el('small', { textContent: f.text }));
    return b;
  }));
  root.append(
    el('header', { id: 'home-hello' }, el('h2', { textContent: 'Bring your avatar to life' }), el('p', { textContent: 'Make it look like you, let it dance and talk, then take it out to meet people.' })),
    start, el('h2', { textContent: 'Everything you can do' }), grid,
  );
  draw();

  return {
    path, feature,
    /** Another body or way of drawing is on the stage. */
    refresh() { if (!path.over && path.at === 0) draw(); },
    /** The first steps again, from the top bar. */
    again() { path.again(); draw(); requestAnimationFrame(() => { root.scrollTop = 0; start.querySelector('h2').focus({ preventScroll: true }); }); }, // once it is open
  };
}
