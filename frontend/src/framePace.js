// How often the stage is drawn. Normally every frame of the screen. While a model on this computer writes the avatar's answer, less often:
// drawing the 3D stage and the model share one processor, and the fewer pictures, the faster the answer (docs/AI_CHAT.md has the numbers).
// Pure logic, no DOM.

export const THINKING_FPS = 15; // the avatar only stands and thinks
export const TALKING_FPS = 30; // it says the first sentence while the model writes the next: the lips need more

/**
 * Pictures a second for what is going on; 0: every frame.
 * @param writing a model on this computer is writing; talking the avatar speaks
 * @param smooth something needs every picture: a recording, a live room, mirror mode, a conversation, the view being turned
 */
export function framesPerSecond({ writing = false, talking = false, smooth = false } = {}) {
  if (!writing || smooth) return 0;
  return talking ? TALKING_FPS : THINKING_FPS;
}

/** due(now in ms, fps) -> whether to draw this frame. Keeps the average rate on screens of any speed, and does not catch up after a pause. */
export function createPacer() {
  let next = 0;
  return {
    due(now, fps) {
      if (!fps) { next = 0; return true; }
      const gap = 1000 / fps;
      if (now < next - 2) return false; // 2 ms: the screen's frames do not come exactly on time
      next = next && now - next < gap ? next + gap : now + gap;
      return true;
    },
  };
}
