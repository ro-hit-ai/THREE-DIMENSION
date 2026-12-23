// One panel at a time (docs/LAYOUT.md). A panel is open when it is not hidden, whoever opened it: its menu button, its own code, or a
// close button. No DOM is made here, so the tests use stand-ins.

/**
 * @param panels [{ root, button, own }]: own: the button's own code opens and closes the panel, so it is pressed to do that;
 *   otherwise hiding and showing is done here
 * @param watch (root, fn): calls fn after `root.hidden` changed
 * @param onChange (root | null): the open panel changed
 */
export function createPanels(panels, { watch, onChange = () => {} }) {
  let open = null, pressing = false;
  const show = (p, on) => {
    if (p.root.hidden === !on) return;
    if (!p.own) { p.root.hidden = !on; return; }
    const before = pressing; // closing the panel before presses inside this press
    pressing = true;
    try { p.button.click(); } finally { pressing = before; }
  };
  function changed(p) {
    if (!p.own) p.button.setAttribute('aria-expanded', String(!p.root.hidden));
    if (!p.root.hidden) { const before = open; open = p; if (before && before !== p) show(before, false); } else if (open === p) open = null;
    onChange(open?.root ?? null);
  }
  for (const p of panels) {
    watch(p.root, () => changed(p));
    if (!p.own) p.button.addEventListener('click', () => show(p, p.root.hidden));
    if (!p.root.hidden) changed(p);
  }
  return {
    get open() { return open?.root ?? null; },
    /** True while a button is pressed from here and not by a person. */
    get pressing() { return pressing; },
    show(root) { const p = panels.find((x) => x.root === root); if (p) show(p, true); },
    /** Closes the open panel; returns the button that opens it, or null when none was open. */
    close() { const p = open; if (!p) return null; show(p, false); return p.button; },
  };
}
