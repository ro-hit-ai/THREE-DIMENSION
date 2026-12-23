// Live rooms: sound. What goes out on the voice lines (one to each person) is the avatar's speech (the Speak button's audio, taken from its
// audio element) while it plays, else the microphone when the person turned it on, else silence. Each other person's voice is played here
// from their line, from the side of the picture their avatar stands on (a stereo panner; off in the panel, or while the browser has not
// let sound start yet: then straight from an audio element, in the middle). When there is no direct line, their speech is said here by our
// own speech voices (from its text) and our lip sync moves their avatar.
// Against echo: while our microphone is on, voices come straight from their audio elements (in the middle), the usual way for calls, which
// the browser's echo cancelling is made for; and someone who is another window on this same computer (near.js) is not played here at all.
import { createSpeech, deleteSpeech, getVoices } from '../api.js';
import { audioElementClock, createLipSync, estimateOutputDelay } from '../speech/sync.js';
import { createMicListener, rmsOf } from './timeline.js';
import { recordAudio, recordStream } from '../record/hooks.js';

export function createRoomVoice({ spatial = true } = {}) {
  let micStream = null, micTrack = null, micAnalyser = null, micAsked = 0, gate = null, listener = null, micTalking = false;
  let speechTrack = null, speechDelay = 0, onTrack = () => {};
  let ctx = null, placeVoices = spatial;
  let near = new Set(); // ids that are windows on this computer
  const heard = new Map(); // id -> { el, stream, source, analyser, panner, pan }
  const out = estimateOutputDelay() ?? 0.02;
  const buf = new Float32Array(1024);
  let voices = null, unrecordMic = () => {}; // unrecordMic: takes the microphone out of a video being recorded

  const audioCtx = () => {
    if (!ctx) { ctx = new AudioContext(); ctx.onstatechange = () => { routeAll(); if (gate) changed(); }; }
    return ctx;
  };
  function routeAll() { for (const [id, h] of heard) route(id, h); }
  const current = () => speechTrack ?? (gate && ctx?.state === 'running' ? gate.track : micTrack) ?? null; // sound not running: the microphone as it is
  const changed = () => onTrack(current());
  /** The microphone through the gate (public/audio/voice-gate.js), so background sounds stay here; null when this browser cannot. */
  async function makeGate(stream) {
    try {
      const c = audioCtx();
      if (!c.audioWorklet || !c.createMediaStreamDestination) return null;
      await c.audioWorklet.addModule('/audio/voice-gate.js');
      const source = c.createMediaStreamSource(stream), low = c.createBiquadFilter(), node = new AudioWorkletNode(c, 'voice-gate', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }), dest = c.createMediaStreamDestination();
      low.type = 'highpass'; low.frequency.value = 100; // rumble and knocks on the table are below a voice
      source.connect(low).connect(node).connect(dest);
      await c.resume?.();
      return { stream: dest.stream, track: dest.stream.getAudioTracks()[0], close() { source.disconnect(); low.disconnect(); node.disconnect(); dest.stream.getTracks().forEach((t) => t.stop()); } };
    } catch (e) { console.warn('rooms: the microphone goes out without the gate', e); return null; }
  }
  function analyse(stream) {
    const c = audioCtx(), node = c.createAnalyser();
    node.fftSize = 1024;
    c.createMediaStreamSource(stream).connect(node);
    c.resume?.();
    return node;
  }
  /** Through the panner while placing voices, with our microphone off and sound allowed; else the audio element plays it, in the middle. */
  function route(id, h) {
    const placed = placeVoices && !micStream && !near.has(id) && !!h.panner && ctx?.state === 'running';
    try { if (placed) h.panner.connect(ctx.destination); else h.panner?.disconnect(); } catch { /* not connected */ }
    h.el.muted = placed || near.has(id); // Chrome only lets a call's sound into Web Audio while an element plays it too: muted then, so it is heard once
  }
  /** How loud the voices coming out of our loudspeakers are now. */
  function playedLevel() {
    let best = 0;
    for (const [id, h] of heard) if (h.analyser && !near.has(id)) { h.analyser.getFloatTimeDomainData(buf); best = Math.max(best, rmsOf(buf)); }
    return best;
  }
  function forget(id) {
    const h = heard.get(id);
    if (!h) return;
    try { h.source?.disconnect(); h.panner?.disconnect(); } catch { /* */ }
    h.el.srcObject = null; h.el.remove();
    heard.delete(id);
  }

  return {
    current,
    setOnTrack(fn) { onTrack = fn; },
    /** How far behind the sound sent the avatar's lips are (the speech panel holds the lips back for our own speakers). */
    lipDelay: () => (speechTrack ? speechDelay : 0),
    outputDelay: () => out,
    /** On the press of a button (Start, Join): browsers only start sound after the person did something on the page. */
    unlock() { try { audioCtx().resume?.(); } catch { /* no Web Audio */ } },
    /** Each voice from the side its avatar stands on (true), or all in the middle. */
    setSpatial(on) { placeVoices = !!on; routeAll(); },
    /** The others who are windows on this computer: their voices are not played here. */
    setNear(ids) { near = new Set(ids); routeAll(); },
    get spatial() { return placeVoices; },
    /** The microphone on or off; device: which one ('': the computer's usual one). Throws when the browser or the person refuses it. */
    async setMic(on, device = '') {
      const ask = ++micAsked;
      if (!on) { unrecordMic(); unrecordMic = () => {}; micStream?.getTracks().forEach((t) => t.stop()); micStream = micTrack = micAnalyser = null; gate?.close(); gate = null; listener = null; micTalking = false; routeAll(); changed(); return; }
      if (micStream) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(device && { deviceId: { ideal: device } }), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (ask !== micAsked) { stream.getTracks().forEach((t) => t.stop()); return; } // turned off, or asked again, while the browser was asking
      const made = await makeGate(stream);
      if (ask !== micAsked) { made?.close(); stream.getTracks().forEach((t) => t.stop()); return; }
      gate = made;
      micStream = stream;
      micTrack = micStream.getAudioTracks()[0] ?? null;
      unrecordMic = recordStream(gate?.stream ?? micStream, { label: 'microphone' }); // in a video being recorded (record/hooks.js)
      micAnalyser = analyse(gate?.stream ?? micStream); // the mouth moves for what the others hear
      listener = createMicListener();
      routeAll();
      changed();
    },
    get micOn() { return !!micStream; },
    /** 0..1 from the microphone's loudness, or null when it is off. */
    micMouth(dt) {
      if (!micAnalyser) return null;
      micAnalyser.getFloatTimeDomainData(buf);
      const level = rmsOf(buf), heardNow = listener.update(level, dt, playedLevel());
      micTalking = heardNow.talking;
      return heardNow.open;
    },
    /** Whether the person is talking into the microphone (steady through the gaps between words). */
    micTalking: () => micTalking,
    /** The Speak button began a speech: its sound goes on the lines while it plays. */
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
    /** Someone's voice from their line (null: none any more). */
    playRemote(id, stream) {
      if (!stream) { forget(id); return; }
      let h = heard.get(id);
      if (h?.stream === stream) return;
      forget(id);
      const el = document.createElement('audio');
      el.autoplay = true; el.hidden = true; el.dataset.from = String(id);
      document.body.appendChild(el);
      el.srcObject = stream;
      el.play?.().catch(() => {});
      h = { el, stream, source: null, analyser: null, panner: null, pan: 0 };
      try {
        const c = audioCtx();
        h.source = c.createMediaStreamSource(stream);
        h.analyser = c.createAnalyser(); h.analyser.fftSize = 1024;
        h.source.connect(h.analyser);
        if (c.createStereoPanner) { h.panner = c.createStereoPanner(); h.source.connect(h.panner); }
        c.resume?.().catch?.(() => {});
      } catch { h.source = h.analyser = h.panner = null; }
      heard.set(id, h);
      route(id, h);
    },
    /** -1 (left) .. 1 (right): where someone's voice comes from. */
    place(id, pan) {
      const h = heard.get(id);
      if (!h || !h.panner || Math.abs(pan - h.pan) < 0.01) return;
      h.pan = pan;
      h.panner.pan.setTargetAtTime(pan, ctx.currentTime, 0.1);
    },
    /** How loud someone's voice (no id: the loudest one) is here now (root mean square), for checks; 0 without one. */
    remoteLevel(id) {
      let best = 0;
      for (const [k, h] of heard) {
        if ((id !== undefined && k !== id) || !h.analyser) continue;
        h.analyser.getFloatTimeDomainData(buf);
        best = Math.max(best, rmsOf(buf));
      }
      return best;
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
    debug: () => ({
      context: ctx?.state ?? null, mic: !!micStream, gate: !!gate, micTrack: micTrack?.readyState ?? null, speechTrack: speechTrack?.readyState ?? null, spatial: placeVoices,
      remote: [...heard].map(([id, h]) => ({ id, paused: h.el.paused, muted: h.el.muted, pan: h.panner ? Math.round(h.panner.pan.value * 100) / 100 : null })),
    }),
    close() { this.setMic(false); for (const id of [...heard.keys()]) forget(id); speechTrack = null; ctx?.close?.(); ctx = null; },
  };
}
