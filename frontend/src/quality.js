// How sharp the stage is drawn: as many pixels as this device can keep up with. When pictures come too slowly the stage gets fewer of them, step by step, and
// when there is time to spare it gets them back. Nothing else changes: the page's text and buttons stay sharp. Pure logic, no DOM.

export const STEPS = [1, 0.85, 0.7, 0.58]; // of the screen's own sharpness, each way
export const LOWEST = 0.75; // pixels of the stage for one of the page, at least: below it the face gets blurred
const WINDOW = 1000, SLOW = 42, SMOOTH = 55; // ms looked at; fewer pictures a second than this: too slow; more: time to spare
const HELPS = 1.08; // a step down that does not bring at least this much was for nothing: something else is slow

/** max: the screen's sharpness (devicePixelRatio, at most 2). picture(now) after each picture -> the sharpness to draw with from now on */
export function createQuality(max = 1) {
  let step = 0, count = 0, from = null, slow = 0, smooth = 0, tried = null, rest = 0, wait = 6;
  const steps = () => STEPS.filter((s, i) => i === 0 || max * s >= LOWEST), value = () => max * steps()[Math.min(step, steps().length - 1)];
  const again = () => { count = 0; from = null; };
  function judge(fps) {
    if (tried) { // the first look after a step
      const was = tried; tried = null;
      if (was.down && fps < was.fps * HELPS) { step -= 1; rest = 30; return; } // back, and leave it for a while
      if (!was.down && fps < SLOW) { step += 1; wait = Math.min(120, wait * 3); smooth = 0; return; } // it was too much: ask less often
    }
    if (rest > 0) { rest -= 1; return; }
    slow = fps < SLOW ? slow + 1 : 0; smooth = fps > SMOOTH ? smooth + 1 : 0;
    if (slow >= 2 && step < steps().length - 1) { tried = { down: true, fps }; step += 1; slow = 0; } else if (smooth >= wait && step > 0) { tried = { down: false, fps }; step -= 1; smooth = 0; }
  }
  return {
    get value() { return value(); },
    /** The window went to another screen, or the page was zoomed. */
    screen(next) { if (next !== max) { max = next; step = 0; slow = smooth = 0; tried = null; again(); } },
    /** Pictures were left out on purpose, or the page was hidden: what was counted says nothing. */
    pause: again,
    picture(now) {
      if (from === null || now - from > WINDOW * 3) { from = now; count = 0; return value(); }
      count += 1;
      if (now - from >= WINDOW) { const fps = (count * 1000) / (now - from); from = now; count = 0; judge(fps); }
      return value();
    },
  };
}
