// The small alert when the page opens (docs/LAYOUT.md): one line beside the menu that leads to Friends, or to the tour for somebody new. It covers nothing one
// works with, takes no focus, goes by itself, and stays away for good once it was closed with its cross.
import './hello.css';

const OFF = 'helloOff', TOURED = 'studioWelcomed';
export const AFTER = 1200, STAYS = 12000; // ms: when it comes, and how long it stays

/** What it says. me: whether there is a profile; toured: whether the tour was seen; friends: the page for invited friends, who came for this. */
export function helloWords({ me = false, toured = false, friends = false } = {}) {
  if (me) return { go: 'friends', title: 'Say hello to your friends', text: 'See who is new', stays: STAYS };
  if (friends) return { go: 'friends', title: 'Make friends as your avatar', text: 'Create your profile', stays: Infinity }; // nothing else tells them where to begin
  if (!toured) return { go: 'tour', title: 'New here?', text: 'Let me show you around', stays: STAYS };
  return { go: 'friends', title: 'Make new friends', text: 'See who shares your interests', stays: STAYS };
}

/** go: { friends (), tour () }; me () -> whether there is a profile in this browser. */
export function initHello({ go, me = () => false, friends = false, doc = document, storage = window.localStorage, later = setTimeout, never = clearTimeout }) {
  const kept = (k) => { try { return storage.getItem(k); } catch { return null; } };
  if (kept(OFF)) return null;
  const words = helloWords({ me: me(), toured: !!kept(TOURED), friends });
  const make = (tag, props) => Object.assign(doc.createElement(tag), props);
  const box = make('div', { id: 'hello', hidden: true }), open = make('button', { type: 'button', className: 'hello-go' }), shut = make('button', { type: 'button', className: 'hello-shut', textContent: '✕', title: 'Close, and do not show this again' });
  const said = make('span', { className: 'hello-words' });
  said.append(make('strong', { textContent: words.title }), make('span', { textContent: words.text }));
  open.append(make('span', { className: 'hello-hand', textContent: '👋', ariaHidden: 'true' }), said);
  shut.setAttribute('aria-label', 'Close, and do not show this again');
  box.setAttribute('role', 'status'); box.append(open, shut);
  doc.body.append(box);

  let timer = 0, gone = false;
  function close() { gone = true; never(timer); box.hidden = true; }
  function wait() { never(timer); if (!gone && !box.hidden && words.stays < Infinity) timer = later(close, words.stays); }
  open.addEventListener('click', () => { close(); go[words.go](); });
  shut.addEventListener('click', () => { close(); try { storage.setItem(OFF, 'yes'); } catch { /* it comes again next time */ } });
  for (const on of ['pointerenter', 'focusin']) box.addEventListener(on, () => never(timer)); // not while somebody is reading or about to press
  for (const off of ['pointerleave', 'focusout']) box.addEventListener(off, wait);
  doc.addEventListener('click', (e) => { if (e.target.closest?.('#rail button, #welcome-open')) close(); }, true); // they found their way
  timer = later(() => { if (!gone) { box.hidden = false; wait(); } }, AFTER);
  return { box, close };
}
