// The drawer as a sheet (a phone, or a tablet held upright): its top edge is pulled up to read more, down to see the avatar, and further down to close it.
// The stage gets its new size only when the finger lets go: a 3D picture that changes size with every move of a finger would jerk. docs/LAYOUT.md.
import './responsive.css';

export const SHEET = '(max-width: 560px), (max-width: 1100px) and (orientation: portrait)'; // the same as in the style sheets
export const LOW = 200, CLOSES = 120; // px: the least that is of use; let go below this: closed

/** Where a sheet let go at `height` comes to rest. usual, full: heights in px; speed: px a ms, up is more. -> 'closed' | 'low' | 'usual' | 'full' */
export function restAt(height, { usual, full, speed = 0 }) {
  const to = height + speed * 180; // a flick goes on for a moment
  if (to < CLOSES) return 'closed';
  const spots = [['low', Math.min(LOW, usual)], ['usual', usual], ['full', full]];
  return spots.reduce((a, b) => (Math.abs(b[1] - to) < Math.abs(a[1] - to) ? b : a))[0];
}

export function initSheet({ doc = document, win = window } = {}) {
  const $ = (id) => doc.getElementById(id), drawer = $('drawer'), head = $('drawer-head'), body = doc.body, media = win.matchMedia(SHEET);
  const grip = Object.assign(doc.createElement('button'), { type: 'button', id: 'sheet-grip' });
  drawer.prepend(grip);
  let at = 'usual', drag = null;
  const full = () => win.innerHeight - $('topbar').offsetHeight - $('rail').offsetHeight - 8;
  function rest(next) {
    drawer.style.height = ''; at = next === 'closed' ? 'usual' : next;
    body.classList.toggle('sheet-full', at === 'full');
    if (at === 'usual') body.style.removeProperty('--sheet'); else body.style.setProperty('--sheet', `${at === 'low' ? LOW : full()}px`);
    grip.setAttribute('aria-label', at === 'full' ? 'Make the panel smaller' : 'Make the panel larger');
    if (next === 'closed') $('drawer-close').click();
  }
  function usual() { const kept = body.style.getPropertyValue('--sheet'); body.style.removeProperty('--sheet'); const own = drawer.style.height; drawer.style.height = ''; const h = drawer.offsetHeight; drawer.style.height = own; if (kept) body.style.setProperty('--sheet', kept); return h; }

  for (const part of [grip, head]) part.addEventListener('pointerdown', (e) => {
    if (!media.matches || e.button > 0 || (part === head && e.target.closest('button'))) return;
    drag = { id: e.pointerId, y: e.clientY, from: drawer.offsetHeight, usual: usual(), last: [e.timeStamp, e.clientY], speed: 0, moved: false };
    part.setPointerCapture(e.pointerId);
  });
  drawer.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    if (!drag.moved && Math.abs(e.clientY - drag.y) < 6) return;
    drag.moved = true; body.classList.add('sheet-drag');
    const dt = e.timeStamp - drag.last[0]; if (dt > 0) drag.speed = (drag.last[1] - e.clientY) / dt;
    drag.last = [e.timeStamp, e.clientY];
    drawer.style.height = `${Math.max(60, Math.min(full(), drag.from + drag.y - e.clientY))}px`;
  });
  const drop = (e) => {
    if (e.pointerId !== drag?.id) return;
    const d = drag; drag = null; body.classList.remove('sheet-drag');
    if (!d.moved) return;
    pulled = e.timeStamp;
    rest(e.type === 'pointercancel' ? at : restAt(drawer.offsetHeight, { usual: d.usual, full: full(), speed: e.timeStamp - d.last[0] < 80 ? d.speed : 0 }));
  };
  let pulled = -Infinity; // the click that ends a pull is not a press
  drawer.addEventListener('pointerup', drop); drawer.addEventListener('pointercancel', drop);
  grip.addEventListener('click', (e) => { if (e.timeStamp - pulled > 300) rest(at === 'full' ? 'usual' : 'full'); });
  grip.addEventListener('keydown', (e) => {
    const next = { ArrowUp: { low: 'usual', usual: 'full' }, ArrowDown: { full: 'usual', usual: 'low' } }[e.key]?.[at];
    if (next) { e.preventDefault(); rest(next); }
  });
  const anew = () => { if (at !== 'usual') rest('usual'); };
  media.addEventListener('change', anew);
  win.addEventListener('resize', () => { if (at === 'full' && !drag) rest('full'); });
  new MutationObserver(() => { if (!body.dataset.panel) anew(); }).observe(body, { attributes: true, attributeFilter: ['data-panel'] });
  rest('usual');
}
if (typeof document !== 'undefined') initSheet();
