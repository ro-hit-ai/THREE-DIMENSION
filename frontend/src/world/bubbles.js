// What the two in the car typed, in a cloud beside each one's head (docs/WORLD.md). Whoever sits on the left has theirs on the left, the other one on the right, so no cloud
// covers a head. Plain page elements over the stage: sharp letters, and nothing for the graphics card to do.
export const MOST = 2; // clouds of one person at a time
/** Seconds a cloud stays: long enough to read while driving. */
export const stays = (text) => Math.min(14, 5 + String(text).length * 0.07);

/** Where clouds go: heads as { id: [x, y] } in pixels, within a room of w x h -> { id: { side, x, y } }: the cloud's inner lower corner. */
export function cloudSpots(heads, w, h, gap = 26) {
  const ids = Object.keys(heads).sort((a, b) => heads[a][0] - heads[b][0]), out = {};
  ids.forEach((id, i) => {
    const side = ids.length > 1 ? (i ? 'right' : 'left') : 'right', x = heads[id][0] + (side === 'right' ? gap : -gap);
    out[id] = { side, x: Math.max(110, Math.min(w - 110, x)), y: Math.max(70, Math.min(h - 40, heads[id][1])) }; // never so near the edge that a cloud is a thin strip
  });
  return out;
}

/** On the square there are more than two: each cloud stands over its head, and never under the panel, which ends at top. */
export const overHeads = (heads, w, top = 42) => Object.fromEntries(Object.entries(heads).map(([id, [x, y]]) => [id, { side: 'over', x: Math.max(100, Math.min(w - 100, x)), y, top: top + 6 }]));

/** spots: cloudSpots or overHeads; heads () -> { id: [x, y] } in pixels of root, for 'me' and the other one. */
export function createBubbles({ root, heads, spots: place = cloudSpots, doc = document }) {
  const stacks = new Map();
  function stack(id) {
    let s = stacks.get(id); if (s) return s;
    const box = doc.createElement('div'); box.className = `ride-clouds ${id === 'me' ? 'mine' : ''}`; box.setAttribute('aria-hidden', 'true'); root.append(box); // the panel says it to a screen reader
    s = { box, clouds: [] }; stacks.set(id, s); return s;
  }
  return {
    get count() { return [...stacks.values()].reduce((n, s) => n + s.clouds.length, 0); },
    say(id, text) {
      const t = String(text ?? '').trim(); if (!t) return;
      const s = stack(id), e = doc.createElement('p'); e.textContent = t; s.box.append(e); s.clouds.push({ e, left: stays(t) });
      while (s.clouds.length > MOST) s.clouds.shift().e.remove();
    },
    tick(dt) {
      if (!stacks.size) return;
      for (const [id, s] of stacks) { for (const c of s.clouds) { c.left -= Math.min(dt, 0.5); if (c.left < 0.4) c.e.classList.add('going'); } s.clouds = s.clouds.filter((c) => c.left > 0 || c.e.remove()); if (!s.clouds.length) { s.box.remove(); stacks.delete(id); } }
      if (!stacks.size) return;
      const at = heads(), spots = place(at, root.clientWidth, root.clientHeight);
      for (const [id, s] of stacks) { const p = spots[id]; s.box.hidden = !p; if (!p) continue; s.box.dataset.side = p.side; const over = p.side === 'over'; s.box.style.setProperty('--room', `${Math.round(over ? 2 * Math.min(p.x, root.clientWidth - p.x) - 16 : p.side === 'left' ? p.x - 8 : root.clientWidth - p.x - 8)}px`); if (over) p.y = Math.max(p.y, p.top + (s.box.offsetHeight || 0)); s.box.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(${p.side === 'left' ? '-100%' : p.side === 'over' ? '-50%' : '0'}, -100%)`; }
    },
    clear() { for (const s of stacks.values()) s.box.remove(); stacks.clear(); },
  };
}
