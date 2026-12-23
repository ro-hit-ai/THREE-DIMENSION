// Live rooms: sound. What goes out on the voice line is the avatar's speech (the Speak button's audio, taken from its audio element) while
// it plays, else the microphone when the person turned it on, else silence. Their voice is played here from the line. When there is no
// direct line, their speech is said here by our own speech voices (from its text) and our lip sync moves their avatar.
import { createSpeech, deleteSpeech, getVoices } from '../api.js';
import { audioElementClock, createLipSync, estimateOutputDelay } from '../speech/sync.js';
import { levelToMouth, rmsOf } from './timeline.js';
import { recordAudio, recordStream } from '../record/hooks.js';

export function createRoomVoice() {
  let micStream = null, micTrack = null, micAnalyser = null, micOpen = 0;
  let speechTrack = null, speechDelay = 0, onTrack = () => {};
  let remoteEl = null, remoteAnalyser = null, ctx = null;
  const out = estimateOutputDelay() ?? 0.02;
  const buf = new Float32Array(1024);
  let voices = null, unrecordMic = () => {}; // unrecordMic: takes the microphone out of a video being recorded

  const audioCtx = () => (ctx ??= new AudioContext());
  const current = () => speechTrack ?? micTrack ?? null;
  const changed = () => onTrack(current());
  function analyse(stream) {
    const c = audioCtx(), node = c.createAnalyser();
    node.fftSize = 1024;
    c.createMediaStreamSource(stream).connect(node);
    c.resume?.();
    return node;
  }

  return {
    current,
    setOnTrack(fn) { onTrack = fn; },
    /** How far behind the sound sent the avatar's lips are (the speech panel holds the lips back for our own speakers). */
    lipDelay: () => (speechTrack ? speechDelay : 0),
    outputDelay: () => out,
    /** The microphone on or off. Throws when the browser or the person refuses it. */
    async setMic(on) {
      if (!on) { unrecordMic(); micStream?.getTracks().forEach((t) => t.stop()); micStream = micTrack = micAnalyser = null; micOpen = 0; changed(); return; }
      if (micStream) return;
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      micTrack = micStream.getAudioTracks()[0] ?? null;
      unrecordMic = recordStream(micStream, { label: 'microphone' }); // in a video being recorded (record/hooks.js)
      micAnalyser = analyse(micStream);
      changed();
    },
    get micOn() { return !!micStream; },
    /** 0..1 from the microphone's loudness, or null when it is off. */
    micMouth(dt) {
      if (!micAnalyser) return null;
      micAnalyser.getFloatTimeDomainData(buf);
      return (micOpen = levelToMouth(rmsOf(buf), micOpen, dt));
    },
    /** The Speak button began a speech: its sound goes on the line while it plays. */
    fromSpeech(audio, delaySeconds = 0) {
      const capture = audio.captureStream?.bind(audio) ?? audio.mozCaptureStream?.bind(audio);
      if (!capture) return;
      let stream;
      try { stream = capture(); } catch { return; }
      speechDelay = delaySeconds;
      const take = () => { const t = stream.getAudioTracks()[0]; if (t && t !== speechTrack) { speechTrack = t; changed(); } };
      stream.addEventListener?.('addtrack', take);
      take();
      const end = () => { if (speechTrack && !stream.getAudioTracks().includes(speechTrack)) return; speechTrack = null; changed(); };
      for (const ev of ['ended', 'pause', 'emptied', 'error']) audio.addEventListener(ev, end, { once: true });
    },
    /** Their voice from the line (null: none any more). */
    playRemote(stream) {
      if (!stream) { if (remoteEl) { remoteEl.srcObject = null; remoteEl.remove(); remoteEl = null; } remoteAnalyser = null; return; }
      if (!remoteEl) { remoteEl = document.createElement('audio'); remoteEl.autoplay = true; remoteEl.hidden = true; document.body.appendChild(remoteEl); }
      if (remoteEl.srcObject === stream) return;
      remoteEl.srcObject = stream; // Chrome only lets a call's sound into Web Audio while an element plays it too
      remoteEl.play?.().catch(() => {});
      try { remoteAnalyser = analyse(stream); } catch { remoteAnalyser = null; }
    },
    /** How loud their voice is here now (root mean square), for checks; 0 without one. */
    remoteLevel() {
      if (!remoteAnalyser) return 0;
      remoteAnalyser.getFloatTimeDomainData(buf);
      return rmsOf(buf);
    },
    /** Their speech, said here by our voices: { tick(dt) -> lip frame | null when done, stop() }. */
    speak(text, gender) {
      let sync = null, audio = null, id = null, done = false;
      const stop = () => { done = true; if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); } if (id) deleteSpeech(id); id = null; };
      (async () => {
        voices ??= await getVoices().then((r) => (r.ok ? r.body.voices : [])).catch(() => []);
        const voice = voices.find((v) => v.gender?.toLowerCase() === gender) ?? voices[0];
        const r = await createSpeech({ text, voice: voice?.id ?? null });
        if (!r.ok || done) { if (r.ok) deleteSpeech(r.body.id); done = true; return; }
        id = r.body.id;
        audio = new Audio(r.body.audio_url);
        recordAudio(audio, { delay: out, label: 'their speech' }); // in a video being recorded (record/hooks.js)
        sync = createLipSync(r.body, audioElementClock(audio, () => out));
        audio.addEventListener('ended', stop, { once: true });
        audio.addEventListener('error', stop, { once: true });
        await audio.play().catch(stop);
      })().catch(stop);
      return {
        tick(dt) { if (done) return null; return sync ? sync.update(dt) : { open: 0, active: false }; },
        stop,
      };
    },
    /** For checks: the state of the sound parts. */
    debug: () => ({ context: ctx?.state ?? null, mic: !!micStream, micTrack: micTrack?.readyState ?? null, speechTrack: speechTrack?.readyState ?? null, remote: !!remoteEl, remotePaused: remoteEl?.paused ?? null }),
    close() { this.setMic(false); this.playRemote(null); speechTrack = null; ctx?.close?.(); ctx = null; },
  };
}
