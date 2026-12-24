// The tour: four short steps, each beside the menu button it is about. It comes by itself on the first visit (kept in this browser), and again with "?" in
// the top bar. The page behind stays as it is, so nothing opens that one did not ask for.
const KEY = 'studioWelcomed';
export const STEPS = [
  ['nav-avatar', 'Make your avatar', 'Pick a person, then the face, hair and clothes. A photo of you works too.', 'Pick a person, then the face, hair and clothes.'],
  ['nav-talk', 'Let it talk', 'Type a sentence and your avatar says it. In AI chat it answers you.', 'Type a sentence and your avatar says it.'],
  ['nav-dating', 'Find friends', 'Answer a few questions and see who shares your interests.'],
  ['nav-world', 'Walk in the world', 'Meet people on the square, or join a group hangout.'],
];

/** Where the card goes, beside its button: right of a menu at the side, over one at the bottom. All in pixels; point: where the arrow is on the card's edge. */
export function placeCard(button, card, screen, gap = 16, edge = 12) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mid = button.left + button.width / 2;
  if (screen.bottomMenu) { const left = clamp(mid - card.width / 2, edge, screen.width - card.width - edge); return { side: 'top', left, top: button.top - card.height - gap, point: mid - left }; }
  const top = clamp(button.top + button.height / 2 - card.height / 2, edge, Math.max(edge, screen.height - card.height - edge));
  return { side: 'right', left: button.right + gap, top, point: button.top + button.height / 2 - top };
}

/**
 * @param opener the "?" button; begin () brings the page the tour starts from
 * @param first whether it may come by itself; friends: the page for invited friends, which has no photo and no AI chat
 */
export function initWelcome({ opener, begin = () => {}, storage = window.localStorage, first = true, friends = false, wait = 1400 }) {
  const box = document.createElement('section');
  box.id = 'welcome'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'welcome-title'); box.setAttribute('aria-describedby', 'welcome-text');
  box.innerHTML = `<p id="welcome-step"></p><h2 id="welcome-title" tabindex="-1"></h2><p id="welcome-text"></p>
    <div class="row"><button id="welcome-skip" type="button">Skip</button><span class="dots" aria-hidden="true">${'<i></i>'.repeat(STEPS.length)}</span><button id="welcome-next" class="primary" type="button"></button></div>`;
  document.body.append(box);
  const $ = (id) => box.querySelector(`#welcome-${id}`);
  let at = 0, lit = null;
  function light(button) { lit?.classList.remove('toured'); lit = button; lit?.classList.add('toured'); }
  function place() {
    if (box.hidden || !lit) return;
    const p = placeCard(lit.getBoundingClientRect(), { width: box.offsetWidth, height: box.offsetHeight }, { width: innerWidth, height: innerHeight, bottomMenu: lit.parentElement.offsetWidth > lit.parentElement.offsetHeight });
    box.dataset.side = p.side; box.style.left = `${p.left}px`; box.style.top = `${p.top}px`; box.style.setProperty('--point', `${p.point}px`);
  }
  function step(n) {
    at = n;
    const [button, title, text, plain] = STEPS[n];
    $('step').textContent = `${n + 1} of ${STEPS.length}`; $('title').textContent = title; $('text').textContent = friends ? plain ?? text : text;
    $('next').textContent = n === STEPS.length - 1 ? 'Start' : 'Next';
    box.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i <= n));
    light(document.getElementById(button)); lit?.scrollIntoView?.({ block: 'nearest' }); place(); $('title').focus({ preventScroll: true });
  }
  function close(back = false) {
    if (box.hidden) return;
    box.hidden = true; light(null); try { storage.setItem(KEY, 'yes'); } catch { /* not kept: shown again next time */ }
    if (back) opener.focus();
  }
  function open() { begin(); box.hidden = false; step(0); }
  $('skip').addEventListener('click', () => close(true));
  $('next').addEventListener('click', () => { if (at < STEPS.length - 1) step(at + 1); else close(true); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } });
  opener.addEventListener('click', open);
  addEventListener('resize', place);
  // whoever begins to do something does not need it any more
  document.addEventListener('click', (e) => { if (!box.hidden && !box.contains(e.target) && !opener.contains(e.target) && e.target.closest?.('button, a, #stage')) close(); }, true);
  let seen = null;
  try { seen = storage.getItem(KEY); } catch { /* */ }
  if (!seen && first) setTimeout(() => { if (box.hidden && document.body.classList.contains('at-home')) open(); }, wait); // the avatar waves first
  return { open, close };
}
