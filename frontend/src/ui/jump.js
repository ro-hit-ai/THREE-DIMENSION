// A row of buttons at the top of a long panel, one for each heading in it. Everything stays on one page: a button only scrolls there,
// so a first-time visitor sees at once what there is, and nothing is a level deeper.

/** Which heading is being read: the last one at or above the line; at the very bottom the last one. tops: their heights in the page, in order */
export function readingAt(tops, scrolled, { line = 24, atEnd = false } = {}) {
  if (!tops.length) return -1;
  if (atEnd) return tops.length - 1;
  let at = 0;
  for (let i = 0; i < tops.length; i++) if (tops[i] <= scrolled + line) at = i;
  return at;
}

/**
 * @param scroller what scrolls @param places() -> [[label, element]] now to be seen, in order
 * @returns { bar, refresh() }: refresh after the headings changed
 */
export function createJump(scroller, places, label) {
  const bar = Object.assign(document.createElement('div'), { className: 'jump' });
  bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', label);
  let now = [], pressed = -1, until = 0;
  const topOf = (el) => el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - (scroller.contains(bar) ? bar.offsetHeight + 8 : 0);
  const mark = (at) => [...bar.children].forEach((b, i) => { if (i === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  function follow() {
    if (pressed >= 0 && performance.now() < until) { mark(pressed); return; } // on its way there, or the last headings, which cannot reach the top
    pressed = -1;
    mark(readingAt(now.map(([, el]) => topOf(el)), scroller.scrollTop, { atEnd: scroller.scrollTop > 4 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2 }));
  }
  function refresh() {
    const next = places();
    if (next.length !== now.length || next.some(([l], i) => l !== now[i][0]) || !bar.children.length) {
      bar.replaceChildren(...next.map(([text], i) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
        b.addEventListener('click', () => {
          pressed = i; until = performance.now() + 900;
          scroller.scrollTo({ top: Math.max(0, topOf(now[i][1])), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          mark(i);
        });
        return b;
      }));
    }
    now = next; bar.hidden = now.length < 2; follow();
  }
  scroller.addEventListener('scroll', follow, { passive: true });
  new ResizeObserver(follow).observe(scroller); // measured while hidden, every heading is at 0
  return { bar, refresh };
}
