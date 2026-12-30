// The arrow keys and W A S D of the Gravity Ring: two together are a slant. No DOM; times in milliseconds.
export const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };
export const LETGO = 120; // two fingers never leave at the same moment: for so long after one key goes up, the others do not count alone

/** { press (code), release (code, now), clear (), way (now) -> [x, y] or null: no key says anything, down stays where it is } */
export function createKeys() {
  const held = new Set(); let until = -Infinity;
  return {
    press(code) { if (!KEYS[code] || held.has(code)) return; held.add(code); until = -Infinity; },
    release(code, now) { if (held.delete(code)) until = now + LETGO; },
    clear() { held.clear(); until = -Infinity; },
    way(now) { if (now < until) return null; let x = 0, y = 0; for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; } return x || y ? [x, y] : null; },
  };
}
