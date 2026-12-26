// The home screen (docs/LAYOUT.md): what is behind Home in the menu. The avatar stands in a nice place and waves; four pictures say what one can do here.
// It is there while no panel is open and nobody is in the avatar world. main.js shows the place (the event 'home').
import { FEATURES } from './more.js';

const VISITED = 'homeSeen';

/** show (id) opens a panel; closePanels () closes the open one; friends: the page for invited friends. */
export function initHome({ show, closePanels, friends = false, doc = document, storage = window.localStorage }) {
  const $ = (id) => doc.getElementById(id), box = $('home'), nav = $('nav-home'), stage = $('stage');
  if (friends) { // no AI chat there: the avatar says what one types
    const t = $('home-go')?.querySelector('[data-go=talk]'); if (t) { t.querySelector('strong').textContent = 'Let it talk'; t.querySelector('span').textContent = 'Type a sentence, it says it'; }
  }
  let known = null; // seen on an earlier visit: the words stay the same during one visit
  try { known = storage.getItem(VISITED); } catch { /* not kept */ }
  function set(on) {
    if (box.hidden === !on) return;
    box.hidden = !on; doc.body.classList.toggle('at-home', on);
    if (on) nav.setAttribute('aria-current', 'page'); else nav.removeAttribute('aria-current');
    doc.dispatchEvent(new CustomEvent('home', { detail: on }));
  }
  function open() {
    if (doc.body.classList.contains('in-world') || $('world')?.hidden === false) return; // one leaves the world with its own button
    closePanels();
    if (known) { $('home-title').textContent = 'Welcome back'; $('home-text').textContent = 'What would you like to do?'; }
    let toured = null; try { toured = storage.getItem('studioWelcomed'); } catch { /* offered again */ }
    if ($('home-tour')) $('home-tour').hidden = !!(known || toured);
    set(true);
    try { storage.setItem(VISITED, 'yes'); } catch { /* the same words next time */ }
  }
  const go = {
    avatar: () => show('spec-panel'),
    world() { $('nav-world').click(); if ($('world')?.hidden === false) set(false); else show('spec-panel'); }, // this body cannot walk: another one can be picked there
    place() { closePanels(); set(false); doc.dispatchEvent(new CustomEvent('my-place')); }, // home/door.js
    friends: () => show('dating-panel'),
    talk() { if (!friends) { show('chat-panel'); return; } show('speech-panel'); $('speech-speak').click(); }, // the AI chat
    card: () => $('card-open').click(),
  };
  /** To a feature (more.js), from here or from the foot of the drawer. */
  const lead = (id) => (go[id] ? go[id]() : show(FEATURES[id][2]));
  box.addEventListener('click', (e) => { const b = e.target.closest?.('[data-go]'); if (b) lead(b.dataset.go); });
  nav.addEventListener('click', open);
  $('nav-world').addEventListener('click', () => { if ($('world')?.hidden === false) set(false); });
  stage.addEventListener('pointerdown', () => { if (!friends || !box.hidden) set(false); }, true); // touching the avatar: straight to work on it
  return { open, go: lead, close: () => set(false), /** Nobody was here before. */ first: !known };
}
