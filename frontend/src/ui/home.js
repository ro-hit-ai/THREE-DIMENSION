// The first screen (docs/LAYOUT.md), behind Tonight in the menu: a picture of an evening in the app, what this is, and one button. The button opens dating/tonight.js with the event
// 'tonight' (true) on the document; close() ends both. Everything else is under Chats, My place and Me.

/** Whether the first screen or Tonight hides the stage: the same rule as in home.css. The profile's questions show it. */
export const coversStage = ({ classList: c }) => (c.contains('at-home') || c.contains('at-tonight')) && !c.contains('dating-full');

/** show (id) opens a panel; closePanels () closes the open one. */
export function initHome({ closePanels, doc = document }) {
  const $ = (id) => doc.getElementById(id), box = $('home'), nav = $('nav-home'), body = doc.body;
  const tell = (on) => doc.dispatchEvent(new CustomEvent('tonight', { detail: on }));
  const mark = () => { if (!box.hidden || body.classList.contains('at-tonight')) nav.setAttribute('aria-current', 'page'); else nav.removeAttribute('aria-current'); };
  function set(on) { box.hidden = !on; body.classList.toggle('at-home', on); mark(); }
  function close() { set(false); if (body.classList.contains('at-tonight')) tell(false); }
  function open() {
    if (body.classList.contains('in-world') || $('world')?.hidden === false) return; // one leaves the world with its own button
    closePanels(); if (body.classList.contains('at-tonight')) tell(false);
    set(true);
  }
  $('home-date').addEventListener('click', () => { set(false); tell(true); mark(); });
  doc.addEventListener('tonight', mark); // it was closed from inside: they are on their way
  nav.addEventListener('click', open);
  $('nav-world').addEventListener('click', () => { if ($('world')?.hidden === false) close(); else if (!box.hidden || body.classList.contains('at-tonight')) { close(); $('nav-character')?.click(); } }); // this body cannot walk: another one can be picked there
  return { open, close, get on() { return !box.hidden || body.classList.contains('at-tonight'); } };
}
