// Records the 3D stage with the avatar's voice into an MP4 file, with the browser's own encoders (WebCodecs) and mp4.js. Nothing leaves the
// page: the video is kept in memory until it is saved or thrown away.
// (Not MediaRecorder: in Chrome its MP4 encoder needs 2 to 5 seconds to start and leaves the picture frozen for that long.)
import { createStreamCapture } from './capture.js';
import { writeMp4 } from './mp4.js';

/** Sizes to choose from. 720p is the default: an integrated graphics chip has to draw and encode at the same time. */
export const FORMATS = {
  wide: { label: 'Wide, 1280 x 720', width: 1280, height: 720 },
  hd: { label: 'Wide, 1920 x 1080', width: 1920, height: 1080 },
  tall: { label: 'Phone, 720 x 1280', width: 720, height: 1280 },
  square: { label: 'Square, 1080 x 1080', width: 1080, height: 1080 },
};
export const FPS = 30, MAX_SECONDS = 600; // it is kept in memory, so there is an end to it
const RATE = 48000, SOUND_BITRATE = 160000, OPUS_BITRATE = 128000, KEY_EVERY = 2; // seconds between complete pictures (for jumping in the video)
const MAX_WAITING = 6; // pictures waiting for the encoder; more than this and it cannot keep up, so pictures are left out
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];

/** Bits per second: enough for fine hair; 8 million at 1280 x 720. */
export const bitrate = ({ width, height }) => Math.round(Math.min(16e6, width * height * 8.7));
/** avatar-2026-12-19-1405.mp4 */
export function fileName(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `avatar-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}.mp4`;
}
export const clockText = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const sizeText = (bytes) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;
export const canRecord = () => typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined';

async function videoConfig({ width, height }) {
  for (const hardwareAcceleration of ['no-preference', 'prefer-software']) for (const codec of CODECS) {
    const c = { codec, width, height, bitrate: bitrate({ width, height }), framerate: FPS, latencyMode: 'realtime', hardwareAcceleration, avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported) return c;
  }
  throw new Error('this browser cannot write H.264 video (use Chrome or Edge)');
}

/**
 * Where each piece of sound goes: `start` is the moment of the video at which the piece would have begun. Read off while it plays, from what the
 * lips were drawn from, so voice and lips are together in the file whatever the speakers' delay is. The middle reading counts: single odd ones do not.
 */
export function startOf(readings) {
  const s = readings.slice().sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : null;
}
/** Mixes pieces {start, samples, from, to} (seconds of the video, between which it was heard) into `length` samples beginning at sample `at`. */
export function mix(pieces, at, length, rate = RATE) {
  const out = new Float32Array(length);
  for (const p of pieces) {
    const first = Math.round(p.start * rate), a = Math.max(at, first, Math.round((p.from ?? 0) * rate)), b = Math.min(at + length, first + p.samples.length, Math.round((p.to ?? Infinity) * rate));
    for (let i = a; i < b; i++) out[i - at] += p.samples[i - first];
  }
  return out;
}

/** Keeps the mixed sound within full loudness: louder parts are cut off at the top rather than wrapping round in the encoder. */
export function limit(data) {
  for (let i = 0; i < data.length; i++) { const v = data[i]; if (v > 1) data[i] = 1; else if (v < -1) data[i] = -1; }
  return data;
}

/** AAC where the browser has it (Chrome and Edge on Windows and Mac); else Opus (Chrome on Linux), which also goes in an MP4. */
async function soundConfig() {
  for (const c of [{ codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 1, bitrate: SOUND_BITRATE }, { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: OPUS_BITRATE }])
    if ((await AudioEncoder.isConfigSupported(c).catch(() => null))?.supported) return c;
  throw new Error('this browser cannot write AAC or Opus sound (use Chrome or Edge)');
}

/** from: the moment of the recording at which the file begins (its first picture), so sound and pictures stay together. */
async function encodeSound(pieces, seconds, from = 0) {
  const config = await soundConfig(), opus = config.codec === 'opus';
  const samples = []; let description = null, failed = null, frame = 1024;
  const enc = new AudioEncoder({
    output: (c, meta) => {
      const data = new Uint8Array(c.byteLength); c.copyTo(data); samples.push({ data });
      description ??= meta?.decoderConfig?.description;
      if (opus && samples.length === 1 && c.duration) frame = Math.round((c.duration * RATE) / 1e6);
    },
    error: (e) => { failed = e; },
  });
  enc.configure(config);
  const total = Math.ceil((seconds - from) * RATE), skip = Math.round(from * RATE);
  for (let at = 0; at < total && !failed; at += RATE) {
    const data = limit(mix(pieces, skip + at, Math.min(RATE, total - at))); // two voices at once can add up to more than full loudness
    const d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round((at / RATE) * 1e6), data });
    enc.encode(d); d.close();
    if (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5));
  }
  if (!failed) await enc.flush();
  if (failed) throw failed;
  enc.close();
  const bytes = description ? new Uint8Array(description.buffer ?? description, description.byteOffset ?? 0, description.byteLength) : null;
  if (opus) return { codec: 'opus', rate: RATE, channels: 1, bitrate: OPUS_BITRATE, samples, frame, skip: preSkip(bytes) };
  return { rate: RATE, channels: 1, config: bytes ?? new Uint8Array([0x11, 0x88]), bitrate: SOUND_BITRATE, samples, skip: 0 }; // AAC-LC, 48 kHz, one channel; Chrome's encoder already takes its own delay out (measured: one sample off)
}
/** Opus's pre-skip from an OpusHead, if the encoder gave one; else libopus's usual 312 samples at 48 kHz. */
export function preSkip(head) {
  if (head?.length >= 12 && String.fromCharCode(...head.subarray(0, 8)) === 'OpusHead') return head[10] | (head[11] << 8);
  return 312;
}

/**
 * One recording. `stage.setOutput(format)` gives the canvas its fixed size. 
 * Live: call frame() right after every drawing of the stage, and addAudio for every sound that starts playing (addStream for a live sound).
 * Frame by frame: draw, then `await frameAt(seconds)`, at any pace; addSound(url, start) puts a sound at its place; stop(seconds).
 * @returns {Promise<{ frame(), frameAt(time), addAudio(audio, delaySeconds), addStream(stream), remove(target), addSound(url, start), stop(end?): Promise<{blob, seconds, missed, leftOut, placed: [{kind, start, seconds}]}>, fail: Promise, seconds(): number }>}
 */
export async function startRecording({ stage, format }) {
  if (!canRecord()) throw new Error('this browser cannot record video (use a current Chrome or Edge)');
  const config = await videoConfig(format), canvas = stage.renderer.domElement;
  let keep = false, t0 = 0, lastFrame = -1, lastKey = -Infinity, missed = 0, closed = false, description = null, color = null, failure;
  const samples = [], sounds = [], fail = new Promise((r) => { failure = r; });
  const enc = new VideoEncoder({
    output(c, meta) {
      if (meta?.decoderConfig?.description) { const d = meta.decoderConfig.description; description = new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength).slice(); color = meta.decoderConfig.colorSpace; }
      if (!keep) return;
      const data = new Uint8Array(c.byteLength); c.copyTo(data);
      samples.push({ data, time: c.timestamp / 1e6, key: c.type === 'key' });
    },
    error: (e) => failure(e),
  });
  let live = null; // the live sounds (capture.js), made when the first one comes
  const close = () => { if (closed) return; closed = true; if (enc.state !== 'closed') enc.close(); stage.setOutput(null); };
  const encode = (time, keyFrame) => { const f = new VideoFrame(canvas, { timestamp: Math.round(time * 1e6) }); enc.encode(f, { keyFrame }); f.close(); };
  try {
    stage.setOutput(format);
    enc.configure(config);
    // the first pictures take the encoder seconds: they are made before the recording begins, and thrown away
    for (let i = 0; i < 4; i++) { stage.render(); encode(i / FPS, i === 0); }
    await Promise.race([enc.flush(), fail.then((e) => { throw e; }), new Promise((_, no) => setTimeout(() => no(new Error('the video encoder did not start')), 20000))]);
  } catch (e) { close(); throw e; }
  keep = true; t0 = performance.now();
  const seconds = () => (performance.now() - t0) / 1000;
  const load = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error('the voice could not be read'); return r.arrayBuffer(); }).then((b) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(b)).then((b) => b.getChannelData(0));
  const place = []; // sounds with a known place
  const delayOf = (s) => (typeof s.delay === 'function' ? s.delay() : s.delay) || 0;
  const addStream = (stream) => { if (!closed) (live ??= createStreamCapture(seconds)).add(stream); };
  return {
    seconds, fail,
    async frameAt(time) {
      if (closed) throw new Error('the recording has ended');
      const key = time - lastKey >= KEY_EVERY; if (key) lastKey = time;
      encode(time, key);
      while (enc.encodeQueueSize >= MAX_WAITING && enc.state === 'configured') await new Promise((r) => { enc.ondequeue = r; setTimeout(r, 200); });
      if (enc.state !== 'configured') throw await fail;
    },
    async addSound(url, start) { place.push({ start, samples: await load(url) }); },
    frame() {
      if (closed) return;
      const now = seconds();
      for (const s of sounds) if (!s.gone && !s.audio.paused && !s.audio.ended && s.audio.currentTime > 0) { s.readings.push(now - (s.audio.currentTime - delayOf(s))); s.to = now; }
      const slot = Math.floor(now * FPS + 0.25); // at most one picture for each 1/30 s
      if (slot <= lastFrame) return;
      if (enc.encodeQueueSize >= MAX_WAITING) { missed++; lastFrame = slot; return; }
      lastFrame = slot;
      const key = now - lastKey >= KEY_EVERY; if (key) lastKey = now;
      try { encode(now, key); } catch (e) { failure(e); }
    },
    /**
     * The sound is fetched again as a file, so the recording has it in full quality; delaySeconds: how far the lips are held back on screen
     * (a number, or a function read at every picture). An element that plays a live stream (srcObject) is taken in as it is heard instead.
     */
    addAudio(audio, delaySeconds = 0) {
      if (closed || sounds.some((s) => s.audio === audio && !s.gone)) return;
      const stream = audio.srcObject;
      if (stream && typeof stream.getAudioTracks === 'function') { addStream(stream); return; }
      if (!audio.currentSrc && !audio.src) return; // nothing to fetch
      const s = { audio, delay: delaySeconds, readings: [], to: 0, stoppedAt: null, file: load(audio.currentSrc || audio.src) };
      sounds.push(s);
      s.file.catch(() => {}); // reported by stop()
      // where it was stopped, if it was: a slow computer draws few pictures, so the last reading can be well before the real end
      audio.addEventListener?.('pause', () => { if (!audio.ended) s.stoppedAt ??= seconds(); });
      audio.addEventListener?.('emptied', () => { s.stoppedAt ??= seconds(); });
    },
    /** A live sound (MediaStream), taken in from now on as it is heard, until remove(stream) or the end. */
    addStream,
    /** An audio element or stream given before is not wanted any more (what was heard of it stays in). */
    remove(target) {
      for (const s of sounds) if (s.audio === target && !s.gone) { s.gone = true; if (!s.audio.ended) s.stoppedAt ??= seconds(); }
      live?.remove(target);
    },
    /** The finished file. Throws when it could not be made. */
    async stop(end = seconds()) {
      const wait = enc.state === 'configured' ? enc.flush() : Promise.reject(new Error('the video encoder stopped'));
      try {
        await wait;
      } catch (e) { live?.close(); throw e; } finally { close(); }
      const pieces = [...place];
      let leftOut = 0; // sounds that were heard but could not be read again
      try {
        if (!samples.length) throw new Error('the browser gave no picture');
        for (const s of sounds) {
          const start = startOf(s.readings);
          if (start === null) continue;
          const to = s.stoppedAt ?? Infinity; // played to its end, or still playing: all of it that fits
          try { pieces.push({ start, samples: await s.file, to, kind: 'audio' }); } catch (e) { leftOut++; console.warn('recording: a sound was left out', e); }
        }
        if (live) pieces.push(...(await live.pieces()).map((p) => ({ ...p, kind: 'stream' })));
      } finally { live?.close(); }
      const codes = { bt709: 1, bt470bg: 5, smpte170m: 6, 'iec61966-2-1': 13, rgb: 0 };
      const c = color && { primaries: codes[color.primaries] ?? 1, transfer: codes[color.transfer] ?? 1, matrix: codes[color.matrix] ?? 1, full: !!color.fullRange };
      // the file begins with its first picture, which a slow computer draws a little after Record was pressed: the sound begins there too
      const first = samples[0].time;
      const parts = writeMp4({ ...format, config: description, samples, end, color: c }, await encodeSound(pieces, end, first));
      const placed = pieces.map((p) => ({ kind: p.kind ?? 'file', start: +(p.start - samples[0].time).toFixed(3), seconds: +(Math.min(p.samples.length / RATE, (p.to ?? Infinity) - p.start)).toFixed(3) }));
      return { blob: new Blob(parts, { type: 'video/mp4' }), seconds: end - first, missed, leftOut, placed, first };
    },
  };
}
