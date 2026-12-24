// The microphone without its surroundings: the browser's own noise and echo filters, then ours (public/audio/voice-gate.js), which takes the
// steady background out of the voice and shuts while nobody near speaks. For people who listen: the live rooms
// (docs/ROOMS.md, "Background sounds"). Not for speech to text, which understands the untouched microphone better (docs/AI_CHAT.md).

export const askMicrophone = (device = '') => navigator.mediaDevices.getUserMedia({ audio: { ...(device && { deviceId: { ideal: device } }), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });

/** The sound of a microphone through our filter: { stream, track, close() }, or null when this browser cannot. close() leaves the microphone on. */
export async function filterVoice(stream, c) {
  try {
    if (!c.audioWorklet || !c.createMediaStreamDestination) return null;
    await c.audioWorklet.addModule('/audio/voice-gate.js');
    const source = c.createMediaStreamSource(stream), low = c.createBiquadFilter(), node = new AudioWorkletNode(c, 'voice-gate', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }), dest = new MediaStreamAudioDestinationNode(c, { channelCount: 1 }); // one channel, as a microphone has
    low.type = 'highpass'; low.frequency.value = 100; // rumble and knocks on the table are below a voice
    source.connect(low).connect(node).connect(dest);
    await c.resume?.();
    return { stream: dest.stream, track: dest.stream.getAudioTracks()[0], close() { source.disconnect(); low.disconnect(); node.disconnect(); dest.stream.getTracks().forEach((t) => t.stop()); } };
  } catch (e) { console.warn('microphone: without our filter', e); return null; }
}
