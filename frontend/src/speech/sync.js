// Lip sync and gesture beats driven by the AUDIO clock.
//
// Every frame we ask the clock "where is the audio now?" and look the mouth up in the envelope at that time. Nothing is
// scheduled with setTimeout, and nothing is counted by us, so the mouth cannot drift away from the sound:
//   * audio starts late      -> the clock stays at 0 / paused: mouth closed, until the audio really plays
//   * audio restarts or seeks -> currentTime jumps back: the lookup follows, beats are re-armed from there
//   * audio stalls (buffering)-> `playing` is false: the mouth relaxes shut instead of freezing open
// Pure logic, no DOM: the clock is any object { time(): seconds, playing(): boolean }.

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Linear interpolation of the envelope at time t (seconds). 0 outside the audio. */
export function sampleEnvelope(track, t, env = track.envelope) {
  if (!env.length || !(t >= 0)) return 0;
  const x = t / (track.frame_ms / 1000) - 0.5; // frame i is centred on (i + 0.5) * frame
  if (x <= 0) return env[0];
  const i = Math.floor(x);
  if (i >= env.length - 1) return t > env.length * (track.frame_ms / 1000) + 0.05 ? 0 : env[env.length - 1];
  const f = x - i;
  return env[i] * (1 - f) + env[i + 1] * f;
}

/** Shape index (0 rest, 1 aa, 2 oo, 3 ee) of the frame at time t. */
export function shapeAt(track, t) {
  if (!track.shapes?.length || !(t >= 0)) return 0;
  return track.shapes[Math.min(track.shapes.length - 1, Math.floor(t / (track.frame_ms / 1000)))] ?? 0;
}

/** Mouth width factor per shape: round for "oo", wide for "ee". */
export const SHAPE_WIDTH = [1, 1, 0.68, 1.18];

/** Hands out each beat once as the clock passes it. Handles seeking backwards and late polling. */
export class BeatTracker {
  constructor(beats = [], { lead = 0.2, maxLate = 0.35 } = {}) {
    this.beats = [...beats].sort((a, b) => a.t - b.t);
    this.lead = lead; // fire a little early: the hand needs time to reach its peak at the word
    this.maxLate = maxLate; // a beat older than this when we first look is skipped, not replayed
    this.next = 0;
    this.last = -Infinity;
  }
  reset(t = 0) {
    this.next = this.beats.findIndex((b) => b.t - this.lead >= t - this.maxLate);
    if (this.next < 0) this.next = this.beats.length;
    this.last = t;
  }
  poll(t) {
    if (t < this.last - 0.05) this.reset(t); // went backwards: restart or seek
    this.last = t;
    const due = [];
    while (this.next < this.beats.length && this.beats[this.next].t - this.lead <= t) {
      const b = this.beats[this.next++];
      if (t - (b.t - this.lead) <= this.maxLate) due.push(b); // still timely
    }
    return due;
  }
}

/**
 * @param track the /api/speech response: { frame_ms, envelope, shapes, beats, mouth_open?, mouth_width? }. With the last two (the voice reported its
 *   mouth shapes) the lips follow them exactly; without them the loudness and a guessed shape have to do.
 * @param clock { time(), playing() }
 * @returns { update(dt) -> { open, widthFactor, shape, exact, time, active, beats } }
 */
export function createLipSync(track, clock, { release = 0.08 } = {}) {
  const tracker = new BeatTracker(track.beats ?? []);
  const exact = track.mouth_open?.length > 0 && track.mouth_width?.length === track.mouth_open.length;
  let open = 0, width = 1, prevTime = null;
  return {
    update(dt) {
      const playing = clock.playing();
      const t = clock.time();
      let beats = [];
      let target = 0;
      let shape = 0;
      if (playing) {
        if (prevTime === null || t < prevTime - 0.05 || t - prevTime > 0.5) tracker.reset(t); // first frame, restart, big jump
        prevTime = t;
        target = sampleEnvelope(track, t, exact ? track.mouth_open : undefined);
        shape = shapeAt(track, t);
        beats = tracker.poll(t);
      } else {
        prevTime = null; // when it plays again we re-arm from wherever it is
      }
      // the envelope is already smooth; this only closes the mouth gently when the audio stops or stalls
      const k = target >= open || (exact && playing) ? 1 : 1 - Math.exp(-Math.max(dt, 0) / release);
      open += (target - open) * k;
      if (open < 0.004) open = 0;
      if (exact && playing) width = sampleEnvelope(track, t, track.mouth_width) || 1;
      else if (target > 0.1) width += (SHAPE_WIDTH[shape] - width) * (1 - Math.exp(-Math.max(dt, 0) / 0.05));
      else width += (1 - width) * (1 - Math.exp(-Math.max(dt, 0) / 0.1));
      return { open: clamp01(open), widthFactor: width, shape, exact, time: t, active: playing, beats };
    },
  };
}

/**
 * A clock backed by an HTMLAudioElement (or anything shaped like one). `currentTime` counts what has been handed to the sound card, which is
 * heard a little LATER (device and buffer delay, more on Bluetooth): `delay()` seconds are taken off so the mouth matches what is heard.
 */
export function audioElementClock(audio, delay = () => 0) {
  return {
    time: () => audio.currentTime - delay(),
    // readyState >= 3 (HAVE_FUTURE_DATA): playing for real, not stalled while buffering
    playing: () => !audio.paused && !audio.ended && audio.readyState >= 3,
  };
}

/** Which talking gesture for a beat: sentence/clause ends alternate hands, emphasis and "!" use both. */
export function pickBeatGesture(beat, count) {
  if (beat.kind === 'emphasis' || beat.strength >= 0.95) return { name: 'beat_both', strength: Math.min(1, beat.strength) };
  return { name: count % 2 === 0 ? 'beat_r' : 'beat_l', strength: beat.strength };
}

/** The browser's own estimate of how long sound takes to reach the speakers (seconds), or null when it cannot tell. Best effort: 0.02-0.4 s. */
export function estimateOutputDelay(AudioCtx = globalThis.AudioContext) {
  try {
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const total = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    ctx.close?.();
    return total > 0 ? Math.max(0.02, Math.min(0.4, total)) : null;
  } catch { return null; }
}
