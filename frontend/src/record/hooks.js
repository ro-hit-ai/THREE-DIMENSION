// What any part of the page can tell the recorder, without knowing whether a recording is running. A feature that plays sound of its own
// (the conversation's two voices, a live room's other person, the microphone) reports it here when it starts; while a video is being
// recorded live it goes into the video, and a sound that is still playing when Record is pressed is taken in from that moment.
// It also lets a feature start and stop a live recording itself (for example "record this mood") and hear when one starts or ends.
// Kept free of the page (no DOM needed), so it can be tested in node. See docs/RECORDING.md, "For other features".

const playing = new Map(); // what is playing now: target -> { kind: 'audio' | 'stream', target, delay, label }
const listeners = new Set();
let sink = null, control = null, last = null;

const isStream = (x) => !!x && typeof x.getAudioTracks === 'function';
/** An audio or video element that plays a live stream (a call's voice), not a file. */
const streamOf = (audio) => (isStream(audio?.srcObject) ? audio.srcObject : null);
function give(entry) { try { sink?.add(entry); } catch (e) { console.warn('recording: a sound could not be taken in', e); } }
function forgetter(target, entry) {
  return () => { if (playing.get(target) !== entry) return; playing.delete(target); try { sink?.remove?.(entry); } catch { /* the recording is ending */ } };
}

/**
 * An audio element has begun to play (call it just before or after play()). Its sound goes into a live recording.
 * @param delay seconds the lips are held back behind the sound on screen (the speech panel's "Lip timing"), a number or a function
 * @returns forget(): it is no longer wanted (it also forgets itself when it ends or is emptied)
 */
export function recordAudio(audio, { delay = 0, label = '' } = {}) {
  if (!audio) return () => {};
  const stream = streamOf(audio);
  if (stream) return recordStream(stream, { label, element: audio });
  const old = playing.get(audio);
  if (old) { old.delay = delay; return forgetter(audio, old); }
  const entry = { kind: 'audio', target: audio, delay, label };
  playing.set(audio, entry);
  const forget = forgetter(audio, entry);
  for (const ev of ['ended', 'emptied', 'error']) audio.addEventListener?.(ev, forget, { once: true });
  give(entry);
  return forget;
}

/**
 * A live sound (a MediaStream: the other person's voice in a call, the microphone) that should be in a live recording while it lasts.
 * @returns forget(): call when it is no longer heard (also forgotten when all its tracks end)
 */
export function recordStream(stream, { label = '', element = null } = {}) {
  if (!isStream(stream)) return () => {};
  const old = playing.get(stream);
  if (old) return forgetter(stream, old);
  const entry = { kind: 'stream', target: stream, delay: 0, label, element };
  playing.set(stream, entry);
  const forget = forgetter(stream, entry);
  const watch = (t) => t?.addEventListener?.('ended', () => { if (stream.getAudioTracks().every((x) => x.readyState === 'ended')) forget(); }, { once: true });
  stream.getAudioTracks().forEach(watch);
  stream.addEventListener?.('addtrack', (e) => watch(e.track));
  if (element) for (const ev of ['emptied', 'error']) element.addEventListener?.(ev, () => { if (streamOf(element) !== stream) forget(); }, { once: true });
  give(entry);
  return forget;
}

/** fn(active: boolean) whenever a live or frame-by-frame recording starts or ends. Returns off(). */
export function onRecording(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const isRecording = () => !!sink;

/**
 * Starts a live recording of the stage, as the Record button does (it fails when the recorder is busy or the page has none).
 * @param seconds stops by itself after this long (optional)
 * @returns Promise that settles when the recording has begun
 */
export function startLiveRecording({ seconds } = {}) {
  if (!control) return Promise.reject(new Error('this page cannot record'));
  return control.start({ seconds });
}
/** Ends a live recording; the result box opens as after Stop recording. */
export function stopLiveRecording() { control?.stop(); }

const reasons = new Set(), watchers = new Set(); // why there is no recording now (a date: dating/dateView.js)
const tell = () => { for (const fn of [...watchers]) { try { fn(whyNoRecording()); } catch (e) { console.warn(e); } } };
/** No recording and no picture of the stage from now on, and a recording that runs ends. why: said on the page. Returns allow(). */
export function forbidRecording(why) {
  const entry = { why };
  reasons.add(entry); tell();
  return () => { if (reasons.delete(entry)) tell(); };
}
/** Why the stage may not be recorded now, or null. */
export const whyNoRecording = () => [...reasons].at(-1)?.why ?? null;
/** fn(why | null) whenever that changes. Returns off(). */
export function onForbidden(fn) { watchers.add(fn); return () => watchers.delete(fn); }

// ---- for the recorder itself (record/panel.js) ----

/** The running recording: { add(entry), remove(entry) }, or null when it ends. Takes in everything already playing. */
export function setSink(next) {
  const was = !!sink;
  sink = next ?? null;
  if (sink) for (const entry of playing.values()) give(entry);
  if (was !== !!sink) for (const fn of [...listeners]) { try { fn(!!sink); } catch (e) { console.warn(e); } }
}
/** { start({seconds}), stop() } from the record panel. */
export function setControl(next) { control = next ?? null; }
/** The last finished recording: { seconds, first, placed: [{ kind, start, seconds }] } (where each sound went in the file, and how late its first picture came; for checks). */
export const lastRecording = () => last;
export function setLastRecording(r) { last = r ? { seconds: r.seconds, placed: r.placed ?? [], first: r.first ?? 0 } : null; }
/** What is playing now (for checks). */
export const playingNow = () => [...playing.values()];
/** Back to nothing (tests). */
export function resetHooks() { playing.clear(); listeners.clear(); reasons.clear(); watchers.clear(); sink = null; control = null; last = null; }
