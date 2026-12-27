// Opens the drawer at the choices for one part of the avatar (docs/LAYOUT.md): for a click on the avatar itself.

/** part -> the Dress up section and its title there; `row`: the row of the Character panel, for a body Dress up does not fit. */
export const PLACES = {
  hair: { tab: 'hair', row: 'Hair style' },
  face: { row: 'Skin' },
  top: { tab: 'clothes', title: 'Shirt', row: 'T-shirt' },
  bottom: { tab: 'clothes', title: 'Bottom', row: 'Trousers' },
  shoes: { tab: 'clothes', title: 'Shoes' },
};

/** @param dressing what initDressUp returns: { available, show(tab, title) } @param showPart(row): opens the part of the Character panel it lies in */
export function createOpener({ dressing, showPart = () => {}, doc = document }) {
  const rowOf = (name) => [...doc.querySelectorAll('#spec-controls .spec-row')].find((r) => !r.hidden && r.querySelector('span')?.textContent === name) ?? null;
  const way = (part) => {
    const p = PLACES[part];
    if (!p) return null;
    if (p.tab && dressing.available) return () => dressing.show(p.tab, p.title);
    const row = p.row && rowOf(p.row);
    if (!row) return null;
    return () => {
      const panel = doc.getElementById('spec-panel');
      if (panel.hidden) doc.getElementById('nav-character').click();
      showPart(row);
    };
  };
  return {
    /** Whether this body has choices for that part. */
    canOpen: (part) => !!way(part),
    /** 'hair' | 'face' | 'top' | 'bottom' | 'shoes'; false when there is nothing to choose. */
    openAt(part) { const go = way(part); go?.(); return !!go; },
  };
}
