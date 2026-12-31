// The pen of the Lantern Academy (docs/SPELL_ACADEMY.md): thumb and first finger together are the pen down, apart it is up. No DOM: only the 21 points of the hand tracker (tryon/hand.js says which is which).
import { gap } from '../gravity/pinch.js';

const SHUT = 0.36, OPEN = 0.55, LOST = 4; // of the palm's width: when the pen goes down and up; readings without a hand before the pen goes up
/** A pen from hand points, no DOM: read (hand or null, aspect) -> { seen, down, at: [x, y] in picture heights, as in a mirror, y up, or null } */
export function createPen() {
  let down = false, lost = 0, at = null;
  return {
    read(hand, aspect = 4 / 3) {
      const g = gap(hand); if (g === Infinity) { if (++lost > LOST) down = false; return { seen: false, down, at: null }; } lost = 0;
      down = down ? g < OPEN : g < SHUT; const p = hand.image, x = -((p[4][0] + p[8][0]) / 2 - 0.5) * aspect, y = -((p[4][1] + p[8][1]) / 2 - 0.5);
      at = at && down ? [at[0] + (x - at[0]) * 0.6, at[1] + (y - at[1]) * 0.6] : [x, y]; return { seen: true, down, at };
    },
  };
}
