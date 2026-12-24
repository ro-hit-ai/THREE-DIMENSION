// The microphone without its surroundings: the browser's own noise and echo filters, then ours (public/audio/voice-gate.js), which takes the
// steady background out of the voice and shuts while nobody near speaks. Used by the live rooms and by everything that listens to words
// (docs/ROOMS.md, "Background sounds"). Nothing is sent from here.

export const askMicrophone = (device = '') => navigator.mediaDevices.getUserMedia({ audio: { ...(device && { deviceId: { ideal: device } }), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });

/** The sound of a microphone through our filter: { stream, track, close() }, or null when this browser cannot. close() leaves the microphone on. */
export async function filterVoice(stream, c) {
  try {
    if (!c.audioWorklet || !c.createMediaStreamDestination) return null;
    await c.audioWorklet.addModule('/audio/voice-gate.js');
    const source = c.createMediaStreamSource(stream), low = c.createBiquadFilter(), node = new AudioWorkletNode(c, 'voice-gate', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }), dest = c.createMediaStreamDestination();
    low.type = 'highpass'; low.frequency.value = 100; // rumble and knocks on the table are below a voice
    source.connect(low).connect(node).connect(dest);
    await c.resume?.();
    return { stream: dest.stream, track: dest.stream.getAudioTracks()[0], close() { source.disconnect(); low.disconnect(); node.disconnect(); dest.stream.getTracks().forEach((t) => t.stop()); } };
  } catch (e) { console.warn('microphone: without our filter', e); return null; }
}

let shared = null, users = 0; // one sound context for listening, used again each time; it rests when nobody listens
/** For speech to text: { track, close() }, close() turns the microphone off; null when it cannot be filtered (then the browser listens by itself). Throws when the microphone is refused. */
export async function openForWords() {
  if (!globalThis.navigator?.mediaDevices?.getUserMedia || !globalThis.AudioContext) return null;
  const stream = await askMicrophone(), off = () => stream.getTracks().forEach((t) => t.stop());
  shared ??= new AudioContext();
  users++;
  const made = await filterVoice(stream, shared);
  let closed = false;
  const close = () => { if (closed) return; closed = true; made?.close(); off(); if (--users === 0) shared.suspend?.(); }; // the next may be listening already
  if (!made || shared.state !== 'running') { close(); return null; }
  return { track: made.track, close };
}
