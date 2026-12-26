// The paints of the car (docs/WORLD.md). Whoever drives chooses; both see it. The choice stays in this browser for the next ride.
export const PAINTS = {
  cherry: ['Cherry red', '#d6463c'], pearl: ['Pearl white', '#ebe7dd'], midnight: ['Midnight black', '#1f2028'], silver: ['Silver', '#a4a9b4'], navy: ['Deep blue', '#25457f'],
  sky: ['Sky blue', '#69a9d6'], forest: ['Forest green', '#1f5a41'], sun: ['Sun yellow', '#e6b432'], copper: ['Copper', '#a85f35'], plum: ['Plum', '#6b2f57'],
};
export const FIRST = 'cherry', KEY = 'car-paint';
export const paintOf = (k) => (typeof k === 'string' && Object.hasOwn(PAINTS, k) ? k : null);
/** The one chosen last time. A browser that keeps nothing gets the first. */
export function savedPaint(storage) { try { return paintOf(storage.getItem(KEY)) ?? FIRST; } catch { return FIRST; } }
export function savePaint(storage, k) { try { storage.setItem(KEY, k); } catch { /* for this ride only */ } }
