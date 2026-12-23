// Life for the face: blink scheduling and talking head movement. Pure logic (no DOM, no three.js).

/**
 * Random blinks every 3-6 seconds, shaped like real ones: the lid speeds up as it closes, rests shut for a moment, and opens more
 * slowly, easing out at the end. Now and then a blink stops short of closing (people do that too), and now and then a second one
 * follows. `trigger()` starts one at once, for a glance away (blinks tend to come with a shift of gaze).
 */
export function createBlinker({ rng = Math.random, min = 3, max = 6, close = 0.07, hold = 0.02, open = 0.16, doubleChance = 0.15, partialChance = 0.12 } = {}) {
  const gap = () => min + rng() * (max - min);
  let wait = gap(); // time until the next blink starts
  let t = -1; // < 0: not blinking; otherwise seconds into the blink
  let queued = 0; // a second blink right after the first
  let peak = 1; // how far this blink closes
  let since = Infinity; // seconds since the last blink ended
  const begin = () => { t = 0; queued = rng() < doubleChance ? 1 : 0; peak = rng() < partialChance ? 0.6 + 0.2 * rng() : 1; };
  const shape = (s) => {
    if (s < close) return peak * (s / close) ** 1.5; // speeding up until the lids meet
    if (s < close + hold) return peak;
    const x = (s - close - hold) / open;
    return peak * (1 - x) * (1 - x); // fast at first, easing out
  };
  return {
    /** @returns blink amount 0 (open) .. 1 (closed) */
    update(dt) {
      if (t < 0) {
        since += dt;
        wait -= dt;
        if (wait <= 0) begin();
        else return 0;
      } else {
        t += dt;
      }
      if (t >= close + hold + open) {
        if (queued) { queued = 0; t = 0; peak = 1; } // second blink straight away, a full one
        else { t = -1; wait = gap(); since = 0; return 0; }
      }
      return Math.max(0, Math.min(1, shape(t)));
    },
    /** Blink now, unless one is under way or the last ended less than a second ago. */
    trigger() {
      if (t >= 0 || since < 1) return false;
      begin();
      queued = 0;
      return true;
    },
    get blinking() { return t >= 0; },
    get wait() { return wait; },
  };
}

export const GAZE_LIMIT = [0.1, 0.07]; // radians, sideways and up/down: more would show the edge of the photo's eye
/**
 * Where the eyes look. They hold the viewer while the head drifts (people do this without noticing), leave for a moment now and then in a quick
 * jump, and make tiny jumps in between. Returns [yaw, pitch] of the eyes against the head, in radians; `head` = the head's own [yaw, pitch].
 */
export function createGaze({ rng = Math.random } = {}) {
  let wait = 1 + rng(), away = false, aim = [0, 0], now = [0, 0], jumped = false, side = 1;
  const limit = (v, i) => Math.max(-GAZE_LIMIT[i], Math.min(GAZE_LIMIT[i], v));
  return {
    update(dt, head = [0, 0], reduced = false) {
      wait -= dt;
      jumped = false;
      if (wait <= 0) {
        away = !away && rng() < 0.3;
        jumped = away && !reduced;
        // holding the viewer, the eyes move between the viewer's two eyes (about 1.2 degrees apart at 1.5 m) and now and then down to the mouth
        const mouth = !away && rng() < 0.15;
        side = -side;
        aim = away ? [(rng() < 0.5 ? -1 : 1) * (0.04 + 0.05 * rng()), -0.02 + 0.05 * rng()]
          : mouth ? [(rng() - 0.5) * 0.008, 0.03 + 0.01 * rng()] : [side * 0.011 + (rng() - 0.5) * 0.006, (rng() - 0.5) * 0.008];
        wait = away ? 0.4 + 0.7 * rng() : mouth ? 0.3 + 0.3 * rng() : 0.6 + 1.6 * rng();
      }
      const k = 1 - Math.exp(-dt / 0.018); // a jump takes about 50 ms
      const want = reduced ? [0, 0] : aim;
      now = now.map((v, i) => v + (want[i] - v) * k);
      return now.map((v, i) => limit(v - head[i], i));
    },
    /** True right after an update in which the eyes started a glance away (a moment when people often blink). */
    get jumped() { return jumped; },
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
