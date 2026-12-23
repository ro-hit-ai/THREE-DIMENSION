// Plays a conversation: the lines one after another, each in the voice of the one who says it, with lip sync read from that line's own
// audio clock (speech/sync.js). The next line's speech is made while the current one plays, so the pauses between lines stay short.
// Pure logic: making speech, playing audio and waiting are passed in, so tests can run it without a browser.
import { createLipSync } from '../speech/sync.js';

/**
 * @param turns [{ who: 'male' | 'female', text }] (script.js)
 * @param voiceFor (who) -> voice id or null (the backend's first voice)
 * @param make ({ text, voice }) -> Promise<{ ok, body }> like api.createSpeech; body: the /api/speech response
 * @param open (track) -> { clock: { time(), playing() }, play(): Promise (settles when the line has been heard; rejects when it cannot play), stop() }
 * @param release (track) -> called when a line is done with (deletes its audio on the backend)
 * @param sleep (seconds) -> Promise: the pause between lines
 * @param onLine (index, turn) -> a line begins to play
 */
export function createConversation({ turns, voiceFor = () => null, make, open, release = () => {}, sleep, gap = 0.35, onLine = () => {} }) {
  let index = -1, current = null, stopped = false, last = null, line = null; // current: { who, sync, track, t }
  const made = new Map(); // index -> promise of the made line
  const want = (i) => {
    if (i >= turns.length || made.has(i)) return made.get(i);
    const p = Promise.resolve(make({ text: turns[i].text, voice: voiceFor(turns[i].who) })).catch(() => ({ ok: false, body: null }));
    made.set(i, p);
    return p;
  };
  const drop = async (i) => { const r = await made.get(i); if (r?.ok) release(r.body); };

  async function start() {
    for (let i = 0; i < turns.length; i++) {
      const r = await want(i);
      if (stopped) break;
      if (!r.ok) { stop(); return { ok: false, line: i, reason: r.body?.error?.message ?? 'Could not make the speech.' }; }
      want(i + 1); // made while this one plays
      index = i;
      line = open(r.body);
      current = { who: turns[i].who, track: r.body, sync: createLipSync(r.body, line.clock), t: 0 };
      last = turns[i].who;
      onLine(i, turns[i]);
      try { await line.play(); } catch (e) {
        const reason = stopped ? null : e?.name === 'NotAllowedError' ? 'The browser blocked the audio. Press Play again.' : 'The audio could not be played.';
        current = null; line = null; drop(i); stop();
        return stopped && !reason ? { ok: true, stopped: true } : { ok: false, line: i, reason };
      }
      current = null; line = null;
      drop(i);
      if (stopped) break;
      if (i + 1 < turns.length) await sleep(gap);
    }
    const wasStopped = stopped;
    stop();
    return { ok: true, stopped: wasStopped };
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    line?.stop();
    current = null;
    for (const i of made.keys()) if (i > index) drop(i); // made but never played
  }

  return {
    start,
    stop,
    /** Call every frame: the mouth of whoever is speaking now, or null between lines. { who, frame (createLipSync's), t (seconds into the line) } */
    tick(dt) {
      if (!current) return null;
      current.t += dt;
      return { who: current.who, frame: current.sync.update(dt), t: current.t, duration: current.track.duration ?? 0, beats: current.track.beats ?? [] };
    },
    /** Who has the word: the one speaking, between lines the one who spoke last, before the first line the first speaker. */
    get who() { return current?.who ?? last ?? turns[0]?.who ?? null; },
    get index() { return index; },
    get stopped() { return stopped; },
  };
}
