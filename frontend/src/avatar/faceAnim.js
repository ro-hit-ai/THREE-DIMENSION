// Life for the face: blink scheduling and talking head movement. Pure logic (no DOM, no three.js).

/** Random blinks every 3-6 seconds. Each blink is 0 -> 1 -> 0 (closing fast, opening a bit slower). */
export function createBlinker({ rng = Math.random, min = 3, max = 6, close = 0.07, open = 0.11, doubleChance = 0.15 } = {}) {
  const gap = () => min + rng() * (max - min);
  let wait = gap(); // time until the next blink starts
  let t = -1; // < 0: not blinking; otherwise seconds into the blink
  let queued = 0; // a second blink right after the first (people do that now and then)
  return {
    /** @returns blink amount 0 (open) .. 1 (closed) */
    update(dt) {
      if (t < 0) {
        wait -= dt;
        if (wait <= 0) { t = 0; queued = rng() < doubleChance ? 1 : 0; }
        else return 0;
      } else {
        t += dt;
      }
      if (t >= close + open) {
        if (queued) { queued = 0; t = 0; } // second blink straight away
        else { t = -1; wait = gap(); return 0; }
      }
      return t < close ? t / close : 1 - (t - close) / open;
    },
    get blinking() { return t >= 0; },
    get wait() { return wait; },
  };
}

/** Quantise so the canvas is only redrawn when something visibly changes. */
export function faceKey({ blink = 0, open = 0, shape = 0, widthFactor = 1 }) {
  const o = Math.round(Math.max(0, Math.min(1, open)) * 16);
  const w = o > 0 ? Math.round(widthFactor * 8) : 0;
  return `${Math.round(Math.max(0, Math.min(1, blink)) * 8)}|${o}|${w}`;
}

/**
 * Small head movement while talking: a slow wander plus a dip with the mouth opening. Returns added joint rotations.
 * `amount` is 0..1 (eased in and out by the caller); reduced motion removes the wander and keeps a tiny dip.
 */
export function talkingHead(time, amount, open, reduced) {
  if (amount <= 0) return null;
  const wander = reduced ? 0 : 1;
  const a = amount;
  return {
    head: [
      a * (0.025 * Math.sin(time * 2.3) * wander + 0.05 * open * (reduced ? 0.3 : 1)),
      a * 0.05 * Math.sin(time * 1.4 + 1.0) * wander,
      a * 0.025 * Math.sin(time * 1.9 + 2.0) * wander,
    ],
    neck: [a * 0.012 * Math.sin(time * 2.3 + 0.5) * wander, a * 0.02 * Math.sin(time * 1.4) * wander, 0],
    spine: [0, a * 0.01 * Math.sin(time * 1.1) * wander, 0],
  };
}
