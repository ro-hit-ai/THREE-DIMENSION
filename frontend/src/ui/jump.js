// A long panel, one part at a time: a row of buttons names the parts, and only the chosen one is there. So what one chooses lies right under the
// buttons, also on a phone, where the avatar has to stay in sight above it. docs/LAYOUT.md.

/** Which part each of `count` things belongs to. starts: where each part begins, in order; what comes before the first belongs to it. */
export function partsOf(count, starts) {
  let part = 0;
  return Array.from({ length: count }, (_, i) => { while (part + 1 < starts.length && starts[part + 1] <= i) part++; return part; });
}

/**
 * @param scroller what scrolls @param things () -> the elements that take turns, in order
 * @param starts () -> [[label, element]]: the parts, each from its element on (one of `things`)
 * @param onPick (label): another part was chosen by hand
 * @returns { bar, refresh(), open(label), show(element), part }: refresh after the parts changed
 */
export function createParts(scroller, { things, starts, label, onPick = () => {} }) {
  const bar = Object.assign(document.createElement('div'), { className: 'jump' });
  bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', label);
  let now = [], chosen = null, there = null;
  function refresh() {
    const all = things(), next = starts().filter(([, el]) => all.includes(el));
    if (next.length !== now.length || next.some(([l], i) => l !== now[i][0]) || !bar.children.length) {
      bar.replaceChildren(...next.map(([text]) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
        b.addEventListener('click', () => { open(text); onPick(text); });
        return b;
      }));
    }
    now = next; bar.hidden = now.length < 2; 
    const at = Math.max(0, now.findIndex(([l]) => l === chosen)), of = partsOf(all.length, now.map(([, el]) => all.indexOf(el)));
    there = now[at]?.[0] ?? null; all.forEach((el, i) => el.toggleAttribute('data-away', now.length > 1 && of[i] !== at));
    for (const [, el] of now) if (el.tagName === 'H3') el.toggleAttribute('data-part', now.length > 1); // the button says the same
    [...bar.children].forEach((b, i) => { if (i === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    const on = bar.children[at]; if (on && bar.scrollWidth > bar.clientWidth + 2) bar.scrollLeft = Math.max(0, on.offsetLeft - bar.offsetLeft - 60);
  }
  function open(name) { chosen = name; refresh(); scroller.scrollTop = 0; }
  /** The part an element lies in. */
  function show(el) {
    const all = things(), i = all.findIndex((t) => t.contains(el)); if (i < 0 || !now.length) return;
    open(now[partsOf(all.length, now.map(([, s]) => all.indexOf(s)))[i]][0]);
  }
  return { bar, refresh, open, show, get part() { return there; } };
}
