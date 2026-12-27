// The first screen (docs/LAYOUT.md), behind Home in the menu: the avatar on a rooftop in the evening (main.js puts it there) and five pictures that say what one can do.
// Tonight (dating/tonight.js) is opened from Friends with the event 'tonight' (true) on the document; close() ends both.
const VISITED = 'homeSeen';

/** show (id) opens a panel; closePanels () closes the open one; make () goes to where an avatar is made; people () to who suits you; friends: the page for invited friends. */
export function initHome({ show, closePanels, make = () => show('spec-panel'), people = () => show('dating-panel'), friends = false, doc = document, storage = globalThis.localStorage }) {
  const $ = (id) => doc.getElementById(id), box = $('home'), nav = $('nav-home'), body = doc.body;
  if (friends) { // no AI chat there: the avatar says what one types
    const t = $('home-go')?.querySelector('[data-go=talk]'); if (t) { t.querySelector('strong').textContent = 'Let it talk'; t.querySelector('span').textContent = 'Type a sentence, it says it'; }
  }
  let known = null; // seen on an earlier visit: the words stay the same during one visit
  try { known = storage.getItem(VISITED); } catch { /* not kept */ }
  const tell = (on) => doc.dispatchEvent(new CustomEvent('tonight', { detail: on }));
  const mark = () => { if (!box.hidden) nav.setAttribute('aria-current', 'page'); else nav.removeAttribute('aria-current'); };
  function set(on) { box.hidden = !on; body.classList.toggle('at-home', on); mark(); doc.dispatchEvent(new CustomEvent('at-home', { detail: on })); }
  function close() { if (!box.hidden) set(false); if (body.classList.contains('at-tonight')) tell(false); }
  function open() {
    if (body.classList.contains('in-world') || $('world')?.hidden === false) return; // one leaves the world with its own button
    closePanels(); if (body.classList.contains('at-tonight')) tell(false);
    if (known) { $('home-title').textContent = 'Welcome back'; $('home-text').textContent = 'What would you like to do?'; }
    set(true);
    try { storage.setItem(VISITED, 'yes'); } catch { /* the same words next time */ }
  }
  const go = {
    avatar: make, friends: people,
    world: () => $('nav-world').click(),
    talk() { if (!friends) { show('chat-panel'); return; } show('speech-panel'); $('speech-speak').click(); }, // the AI chat
  }; // My place has its own button (nav-place, shell.js)
  box.addEventListener('click', (e) => { go[e.target.closest?.('[data-go]')?.dataset.go]?.(); });
  $('tonight-open').addEventListener('click', () => { closePanels(); close(); tell(true); });
  nav.addEventListener('click', open);
  $('nav-world').addEventListener('click', () => { if ($('world')?.hidden === false) close(); else if (!box.hidden || body.classList.contains('at-tonight')) { close(); $('nav-character')?.click(); } }); // this body cannot walk: another one can be picked there
  $('stage').addEventListener('pointerdown', () => { if (!box.hidden) set(false); }, true); // touching the avatar: straight to work on it
  return { open, close, get on() { return !box.hidden || body.classList.contains('at-tonight'); } };
}
