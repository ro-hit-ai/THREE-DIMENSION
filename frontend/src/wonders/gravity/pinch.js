// Pointing with the hand before the camera (docs/GRAVITY_RING.md): thumb and first finger together take hold of "down", and it goes where the hand is moved to from there. No DOM: only the 21 points of the hand tracker (tryon/hand.js says which is which).
const SHUT = 0.34, OPEN = 0.5, LEAST = 0.05, SMOOTH = 0.45; // of the palm's width: when a pinch begins and ends; how far the hand must move, in picture heights

/** How far thumb and finger are apart, in palm widths, by the hand's true shape. */
export function gap(hand) {
  const w = hand?.world; if (!(w?.length >= 21)) return Infinity; const d = (a, b) => Math.hypot(w[a][0] - w[b][0], w[a][1] - w[b][1], w[a][2] - w[b][2]), palm = d(5, 17); return palm > 1e-6 ? d(4, 8) / palm : Infinity;
}
/** read (hand or null, aspect: the picture's width over its height) -> { seen, pinched, to: [x, y] or null: where down is now, as one sees oneself in a mirror, y up }. */
export function createPinch() {
  let held = null, at = null, lost = 0;
  return {
    read(hand, aspect = 4 / 3) {
      const g = gap(hand); if (g === Infinity) { if (++lost > 4) held = at = null; return { seen: false, pinched: !!held, to: null }; } lost = 0;
      if (held ? g > OPEN : g > SHUT) { held = at = null; return { seen: true, pinched: false, to: null }; }
      const p = hand.image, x = -((p[4][0] + p[8][0]) / 2) * aspect, y = -(p[4][1] + p[8][1]) / 2; at = at ? [at[0] + (x - at[0]) * SMOOTH, at[1] + (y - at[1]) * SMOOTH] : [x, y]; held ??= [...at];
      const dx = at[0] - held[0], dy = at[1] - held[1], far = Math.hypot(dx, dy); if (far < LEAST) return { seen: true, pinched: true, to: null };
      if (far > 3 * LEAST) { const k = 1 - (3 * LEAST) / far; held[0] += dx * k; held[1] += dy * k; } // the middle follows, so turning round is never far
      return { seen: true, pinched: true, to: [dx / far, dy / far] };
    },
  };
}
