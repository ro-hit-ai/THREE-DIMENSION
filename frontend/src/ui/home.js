// The first screen (docs/LAYOUT.md), behind Home in the menu: one's own avatar on the square (main.js puts it there), one button into the World, and beside it
// Clothes and My place. Tonight (dating/tonight.js) is opened from Me with the event 'tonight' (true) on the document; close() ends both.

/** closePanels () closes the open panel; clothes () opens the clothes; make () -> true: this person has no avatar yet, and is now where one is made. */
export function initHome({ closePanels, clothes = () => {}, make = () => false, doc = document }) {
  const $ = (id) => doc.getElementById(id), box = $('home'), nav = $('nav-home'), body = doc.body;
  const tell = (on) => doc.dispatchEvent(new CustomEvent('tonight', { detail: on }));
  const mark = () => { if (!box.hidden || body.classList.contains('at-tonight')) nav.setAttribute('aria-current', 'page'); else nav.removeAttribute('aria-current'); };
  function set(on) { box.hidden = !on; body.classList.toggle('at-home', on); mark(); doc.dispatchEvent(new CustomEvent('at-home', { detail: on })); }
  function close() { set(false); if (body.classList.contains('at-tonight')) tell(false); }
  function open() {
    if (body.classList.contains('in-world') || $('world')?.hidden === false) return; // one leaves the world with its own button
    closePanels(); if (body.classList.contains('at-tonight')) tell(false);
    set(true);
  }
  $('home-enter').addEventListener('click', () => { if (!make()) $('nav-world').click(); });
  $('home-clothes').addEventListener('click', clothes); $('home-place').addEventListener('click', () => $('nav-place').click());
  $('me-tonight').addEventListener('click', () => { closePanels(); set(false); tell(true); mark(); });
  doc.addEventListener('tonight', mark); // it was closed from inside: they are on their way
  nav.addEventListener('click', open);
  $('nav-world').addEventListener('click', () => { if ($('world')?.hidden === false) close(); else if (!box.hidden || body.classList.contains('at-tonight')) { close(); $('nav-character')?.click(); } }); // this body cannot walk: another one can be picked there
  return { open, close, get on() { return !box.hidden || body.classList.contains('at-tonight'); } };
}
