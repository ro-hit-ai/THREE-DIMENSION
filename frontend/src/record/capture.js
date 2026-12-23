// Takes in a live sound (a MediaStream: the other person's voice in a live room, the microphone) while a video is recorded, as it is heard.
// A stream has no file to fetch afterwards, so its samples are collected as they come, by a small audio worklet, and put into the video where
// they were heard. The worklet's samples follow each other without gaps, so only where the first one goes has to be found (streamStart).

const RATE = 48000, CHUNK = 2048; // samples sent from the worklet at a time (about 43 ms)

// The worklet, as a module made in the page (no file to serve, nothing downloaded). Mixes the channels to one and sends them in chunks.
const WORKLET = `
class RecordTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${CHUNK}); this.n = 0; this.done = false; this.port.onmessage = () => { this.done = true; this.flush(); }; }
  flush() { if (this.n) { this.port.postMessage(this.buf.slice(0, this.n)); this.n = 0; } }
  process(inputs) {
    const ch = inputs[0] || [], len = ch[0] ? ch[0].length : 128;
    for (let i = 0; i < len; i++) {
      let v = 0; for (let c = 0; c < ch.length; c++) v += ch[c][i]; // no input: silence, so the samples stay in step
      this.buf[this.n++] = ch.length ? v / ch.length : 0;
      if (this.n === ${CHUNK}) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(${CHUNK}); this.n = 0; }
    }
    return !this.done;
  }
}
registerProcessor('record-tap', RecordTap);`;

/**
 * Where a stream's first sample goes, in seconds of the video. readings: [{ at, count }]: a chunk came in at `at` seconds of the video, and
 * `count` samples had come by then, its own included. A chunk can come late (the page was busy) but never early, so the earliest of the
 * readings is the best: at - count / rate.
 */
export function streamStart(readings, rate = RATE) {
  let best = null;
  for (const { at, count } of readings) { const s = at - count / rate; if (best === null || s < best) best = s; }
  return best;
}
/** The chunks one after another in one array. */
export function joinChunks(chunks) {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/**
 * The live sounds of one recording. seconds(): how far the video has got.
 * @returns { add(stream), remove(stream), pieces(): Promise<[{ start, samples }]>, close() }
 */
export function createStreamCapture(seconds) {
  let ctx = null, ready = null;
  const taps = new Map(); // stream -> { chunks, readings, count, node, source, stopped }
  const context = () => {
    if (ready) return ready;
    ctx = new AudioContext({ sampleRate: RATE });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    ready = ctx.audioWorklet.addModule(url).then(() => { URL.revokeObjectURL(url); ctx.resume?.(); return ctx; });
    return ready;
  };
  async function connect(stream, tap) {
    const c = await context();
    if (tap.stopped || tap.node) return;
    if (!stream.getAudioTracks().length) { // a call's track can come a moment later
      stream.addEventListener?.('addtrack', () => connect(stream, tap), { once: true });
      return;
    }
    tap.source = c.createMediaStreamSource(stream);
    tap.node = new AudioWorkletNode(c, 'record-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    tap.node.port.onmessage = (e) => { tap.count += e.data.length; tap.chunks.push(e.data); tap.readings.push({ at: seconds(), count: tap.count }); };
    const mute = c.createGain(); mute.gain.value = 0; // the graph has to reach the speakers for the worklet to run; nothing is heard
    tap.source.connect(tap.node); tap.node.connect(mute); mute.connect(c.destination);
    tap.mute = mute;
  }
  function end(tap) {
    if (tap.stopped) return;
    tap.stopped = true;
    tap.node?.port.postMessage('done');
    tap.source?.disconnect(); tap.node?.disconnect(); tap.mute?.disconnect();
  }
  return {
    add(stream) {
      if (taps.has(stream)) return;
      const tap = { chunks: [], readings: [], count: 0, node: null, source: null, stopped: false };
      taps.set(stream, tap);
      tap.wired = connect(stream, tap).catch((e) => { console.warn('recording: a live sound could not be taken in', e); });
    },
    remove(stream) { const tap = taps.get(stream); if (tap) end(tap); },
    /** Everything heard, as pieces for recorder.js's mix(). Ends all taps. */
    async pieces() {
      await Promise.all([...taps.values()].map((t) => t.wired));
      for (const t of taps.values()) end(t);
      await new Promise((r) => setTimeout(r, 60)); // the last chunk, sent when the worklet was told to stop
      const out = [];
      for (const t of taps.values()) { const start = streamStart(t.readings); if (start !== null) out.push({ start, samples: joinChunks(t.chunks) }); }
      return out;
    },
    close() { for (const t of taps.values()) end(t); ctx?.close?.().catch(() => {}); ctx = null; },
  };
}
