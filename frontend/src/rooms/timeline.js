// Live rooms: keeping the other avatar's moves in time with its voice. Pure functions, no DOM.
//
// The other page stamps every frame and event with its own clock. Ours is different, and the network adds a delay that changes a little
// from moment to moment. So: the smallest (arrival - stamp) seen lately stands for "their clock + the quickest the network gets"
// (createClockSync), and everything is played that much later, plus `lag`: how long their voice waits in our jitter buffer before it is
// heard (lagFromStats). The mouth then opens when the sound comes out of our speakers, not when the numbers arrive.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Estimates where the other page's clock stands against ours. */
export function createClockSync({ window = 20 } = {}) {
  let samples = []; // { at: our time, off: arrival - their stamp }
  return {
    /** A frame stamped `theirT` arrived at our time `now` (both seconds). */
    observe(theirT, now) {
      samples.push({ at: now, off: now - theirT });
      if (samples.length > 400 || samples[0].at < now - window) samples = samples.filter((s) => s.at >= now - window);
    },
    /** Our time minus their time, for the quickest arrival lately; null before the first frame. */
    get offset() { return samples.length ? Math.min(...samples.map((s) => s.off)) : null; },
    reset() { samples = []; },
  };
}

/** The live face between two frames: every number on its way from a to b. */
function between(a, b, k) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => between(v, b[i] ?? v, k));
  if (a && b && typeof a === 'object' && typeof b === 'object') { const out = {}; for (const n in a) out[n] = between(a[n], b[n] ?? a[n], k); return out; }
  return a;
}

/**
 * The other avatar's frames, played back late: sample(t) at their time t gives the mouth eased between the two frames around it.
 * A frame older than `keep` seconds is dropped. With nothing for `gap` seconds the mouth shuts (the connection paused, or they stopped).
 */
export function createFrameBuffer({ keep = 3, gap = 0.75 } = {}) {
  let frames = [];
  return {
    push(f) {
      if (frames.length && f.t <= frames[frames.length - 1].t) { if (f.t < frames[frames.length - 1].t - 1) frames = []; else return; } // older than what we have: late or repeated; much older: their page restarted
      frames.push(f);
      while (frames.length > 2 && frames[1].t < f.t - keep) frames.shift();
    },
    get last() { return frames[frames.length - 1] ?? null; },
    sample(t) {
      if (!frames.length) return null;
      let i = frames.findIndex((f) => f.t > t);
      if (i === 0) return null; // not yet: the first frame is still to come
      if (i < 0) { // after the last frame: hold it shortly, then shut
        const f = frames[frames.length - 1];
        return t - f.t > gap ? { ...f, open: 0, speaking: false, stale: true } : f;
      }
      const a = frames[i - 1], b = frames[i];
      if (b.t - a.t > gap) return t - a.t > gap ? { ...a, open: 0, speaking: false, stale: true } : a;
      const k = (t - a.t) / (b.t - a.t);
      return { ...a, open: a.open + (b.open - a.open) * k, widthFactor: a.widthFactor + (b.widthFactor - a.widthFactor) * k, shape: k < 0.5 ? a.shape : b.shape, ...(a.mirror && b.mirror && { mirror: between(a.mirror, b.mirror, k) }) };
    },
    reset() { frames = []; },
  };
}

/** Events (gestures, moods) held until their time comes, in order. */
export function createEventQueue() {
  let waiting = [];
  return {
    push(e) { waiting.push(e); waiting.sort((a, b) => a.t - b.t); },
    /** The events due by their time t. */
    due(t) {
      const out = [];
      while (waiting.length && waiting[0].t <= t) out.push(waiting.shift());
      if (waiting.length > 50) out.push(...waiting.splice(0, waiting.length - 50)); // their clock jumped: never pile up
      return out;
    },
    reset() { waiting = []; },
  };
}

export const DEFAULT_LAG = 0.1; // seconds: with no voice (or before its numbers are in), a little room for the network's ups and downs
export const MAX_LAG = 0.6;

/**
 * How long their voice waits before it is heard here, from two readings of RTCPeerConnection.getStats() (the 'inbound-rtp' audio
 * entry: jitterBufferDelay is the total seconds, jitterBufferEmittedCount the samples it was summed over). null when it cannot tell yet.
 * `out`: our own speakers' delay (estimateOutputDelay in speech/sync.js).
 */
export function lagFromStats(prev, cur, out = 0.02) {
  if (!cur || !(cur.jitterBufferEmittedCount > 0)) return null;
  const dn = cur.jitterBufferEmittedCount - (prev?.jitterBufferEmittedCount ?? 0), dd = cur.jitterBufferDelay - (prev?.jitterBufferDelay ?? 0);
  const buffer = dn > 0 ? dd / dn : cur.jitterBufferDelay / cur.jitterBufferEmittedCount;
  return Number.isFinite(buffer) ? clamp(buffer + out, 0, MAX_LAG) : null;
}

/** The 'inbound-rtp' audio entry of a getStats() report (a Map, or anything with forEach), or null. */
export function inboundAudio(report) {
  let found = null;
  report?.forEach?.((s) => { if (s.type === 'inbound-rtp' && (s.kind ?? s.mediaType) === 'audio') found = s; });
  return found;
}

/**
 * The mouth from the loudness of a microphone (no words are known, so no shapes): the root mean square of the samples, 0..1.
 * Quiet below `floor` dB (room noise), fully open at `full` dB; opens fast, closes a little slower, as speech does.
 */
export function levelToMouth(rms, prev = 0, dt = 1 / 60, { floor = -50, full = -18, attack = 0.03, release = 0.09 } = {}) {
  const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
  const target = clamp((db - floor) / (full - floor), 0, 1) ** 0.8;
  const tau = target > prev ? attack : release;
  const v = prev + (target - prev) * (1 - Math.exp(-Math.max(dt, 0) / tau));
  return v < 0.01 ? 0 : v;
}

/**
 * The microphone, listened to: how far the mouth opens, and whether the person is talking. A fixed level will not do: in a noisy room, or
 * with a sensitive microphone, the noise alone would move the lips. So the quiet moments of the last `memory` seconds are taken as the
 * room's noise (the gaps between words keep it down during speech), and only what is clearly above it counts. Complete silence is left out:
 * a microphone gives that while it starts or when sound is dropped, and a room never does. Until something quieter was heard, the noise is
 * taken as `unsure` at most, so a first word counts at once. Talking begins
 * `start` dB above the noise and lasts until `hold` seconds after the level fell under `stop` dB above it, so it does not flicker.
 */
export function createMicListener({ start = 10, stop = 6, hold = 0.35, memory = 3, unsure = -45, loudest = -32, least = -50, echo = 10 } = {}) {
  const PIECE = 0.25; // seconds: the quietest level is kept for each piece of the last seconds
  let pieces = [], inPiece = 0, known = 0, noise = unsure, open = 0, talking = false, quiet = 0;
  return {
    /** rms: the microphone now; others: the voices played here now (what comes back from the loudspeakers must be beaten by `echo` dB). */
    update(rms, dt, others = 0) {
      const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
      if (db > -90) {
        known += dt; inPiece += dt;
        if (!pieces.length || inPiece >= PIECE) { pieces.push(db); inPiece = 0; if (pieces.length > Math.ceil(memory / PIECE)) pieces.shift(); }
        else pieces[pieces.length - 1] = Math.min(pieces.at(-1), db);
        noise = Math.min([...pieces].sort((a, b) => a - b)[Math.min(2, pieces.length - 1)], known < memory ? unsure : loudest); // the third quietest: a short dip does not count
      }
      const base = Math.max(noise + stop, least) + (others > 0.005 ? echo : 0);
      if (db > base + (talking ? 0 : start - stop)) { talking = true; quiet = 0; }
      else if (talking && db <= base && (quiet += dt) > hold) talking = false;
      open = levelToMouth(talking ? rms : 0, open, dt, { floor: base, full: Math.max(-18, base + 15) });
      return { open, talking };
    },
    get noise() { return noise; },
  };
}

/** Root mean square of float samples (AnalyserNode.getFloatTimeDomainData). */
export function rmsOf(samples) {
  let s = 0;
  for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
  return samples.length ? Math.sqrt(s / samples.length) : 0;
}

/** Seconds the other avatar's moves wait for: their voice's buffer, less the lead their own lips already had on the sound they sent. */
export function playoutDelay(lag, theirLipDelay = 0) {
  return clamp((lag ?? DEFAULT_LAG) - theirLipDelay, 0.04, MAX_LAG);
}
