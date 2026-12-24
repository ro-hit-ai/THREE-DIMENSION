// The microphone's filter (docs/ROOMS.md, "Background sounds"). Two steps, on the browser's sound thread (AudioWorklet), so a busy page or a
// hidden window cannot hold them up; nothing is sent anywhere:
//   Cleaner: takes the steady background (a fan, traffic, a fridge) out of the voice, also while someone speaks.
//   VoiceGate: only lets sound through while someone speaks near the microphone: not a key or a knock (too short), nor a television or
//   people farther away (much quieter than the person's own voice, once that was heard), nor passing cars (they have no pitch).
// The sound is sent a moment late (AHEAD, the cleaning included), so the gate is already open when a word begins.
const AHEAD = 0.06, ENOUGH = 0.045, HOLD = 0.45, OPENING = 0.012, CLOSING = 0.12, SHUT = 0.02; // seconds; ENOUGH: a click is shorter; SHUT: what is left when shut
const START = 9, STOP = 5, LEAST = -52, UNSURE = -48, LOUDEST = -32, PIECE = 0.25, PIECES = 12; // dB over the background; the background: over 3 s
const FARTHER = 20, LEARN = 0.25, FORGET = 0.25; // dB under the person's own voice that is someone else; seconds to learn it; dB a second to forget it (they moved away). Not less: Chrome makes the first words up to 15 dB louder than the later ones
const FLOOR = 0.11, LOOK = 1, SPEECH = 3, MOSTLY = 0.3; // what is left of the background (-19 dB: silence would sound like a broken line); seconds; how far over its quietest a pitch is a voice; how much of a sound must be voice to open the gate
const PITCHED = 0.45, SURELY = 0.55, UNPITCHED = 0.7, EVERY = 0.02, WARY = 60; // how alike two turns of the voice are, 0..1 (cars: hardly ever 0.45, never 0.55; words: often), and when wary; seconds without that; seconds between two looks; seconds it stays wary after it was fooled

/** In place, for a power of two. */
function fourier(re, im, cos, sin, swap) {
  const n = re.length;
  for (let i = 0; i < n; i++) { const j = swap[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, step = n / size;
    for (let s = 0; s < n; s += size) for (let k = 0; k < half; k++) {
      const a = s + k, b = a + half, c = cos[k * step], d = sin[k * step], x = re[b] * c + im[b] * d, y = im[b] * c - re[b] * d;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

/** Takes the steady background out: for each pitch it follows the quietest there was lately, and turns the pitch down by how little is over it. */
class Cleaner {
  constructor(rate) {
    const n = 2 ** Math.round(Math.log2(rate * 0.0213)), half = n / 2 + 1, all = () => new Float32Array(half); // about 21 ms
    this.n = n; this.hop = n / 4; this.at = 0; this.frames = 0; this.share = 1; // share: how much of the sound now is not background, 0..1
    this.look = Math.round((LOOK * rate) / this.hop);
    this.keep = new Float32Array(n); this.sum = new Float32Array(n); this.ready = new Float32Array(this.hop);
    this.re = new Float32Array(n); this.im = new Float32Array(n);
    this.window = Float32Array.from({ length: n }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)));
    this.cos = Float32Array.from({ length: n / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / n));
    this.sin = Float32Array.from({ length: n / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / n));
    const bits = Math.log2(n);
    this.swap = Uint16Array.from({ length: n }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); return r; });
    this.power = all(); this.smooth = all(); this.least = all(); this.next = all(); this.voice = all(); this.noise = all(); this.last = all(); this.gain = all();
  }

  /** One sample in, one out, n samples later. */
  step(v) {
    const out = this.ready[this.at];
    this.keep[this.n - this.hop + this.at] = v;
    if (++this.at === this.hop) { this.at = 0; this.frame(); }
    return out;
  }

  frame() {
    const { n, hop, re, im, window: w, power, smooth, least, next, voice, noise, last, gain } = this, half = n / 2;
    for (let i = 0; i < n; i++) { re[i] = this.keep[i] * w[i]; im[i] = 0; }
    this.keep.copyWithin(0, hop);
    fourier(re, im, this.cos, this.sin, this.swap);
    for (let k = 0; k <= half; k++) power[k] = re[k] * re[k] + im[k] * im[k] + 1e-12;
    const first = this.frames++ === 0, turn = this.frames % this.look === 0;
    for (let k = 0; k <= half; k++) {
      const near = 0.25 * power[Math.max(0, k - 1)] + 0.5 * power[k] + 0.25 * power[Math.min(half, k + 1)];
      smooth[k] = first ? near : 0.8 * smooth[k] + 0.2 * near;
      if (first) { least[k] = next[k] = smooth[k]; noise[k] = power[k]; last[k] = 1; }
      least[k] = Math.min(least[k], smooth[k]); next[k] = Math.min(next[k], smooth[k]);
      if (turn) { least[k] = next[k]; next[k] = smooth[k]; }
      voice[k] = 0.5 * voice[k] + (smooth[k] > SPEECH * least[k] ? 0.5 : 0); // how sure it is a voice, 0..1
      const slow = 0.98 + 0.02 * voice[k];
      noise[k] = slow * noise[k] + (1 - slow) * power[k];
      const over = Math.min(power[k] / noise[k], 1000), likely = 0.97 * last[k] + 0.03 * Math.max(over - 1, 0), part = likely / (1 + likely), v = Math.max(part * over, 1e-3); // Ephraim and Malah's log-spectral rule
      const e1 = v < 1 ? -Math.log(v) - 0.5772 + v - (v * v) / 4 + (v * v * v) / 18 : (Math.exp(-v) / v) * ((v * v + 2.3347 * v + 0.2506) / (v * v + 3.3307 * v + 1.6815));
      const g = Math.min(1, part * Math.exp(0.5 * e1));
      last[k] = g * g * over;
      gain[k] = Math.max(FLOOR, g);
    }
    let all = 0, kept = 0;
    for (let k = 0; k <= half; k++) {
      all += power[k]; kept += power[k] * gain[k] * gain[k];
      re[k] *= gain[k]; im[k] *= gain[k];
      if (k > 0 && k < half) { re[n - k] = re[k]; im[n - k] = -im[k]; }
    }
    this.share = kept / all;
    for (let k = 0; k < n; k++) im[k] = -im[k]; // and back
    fourier(re, im, this.cos, this.sin, this.swap);
    for (let i = 0; i < n; i++) this.sum[i] += (re[i] * w[i]) / (2 * n);
    this.ready.set(this.sum.subarray(0, hop));
    this.sum.copyWithin(0, hop); this.sum.fill(0, n - hop);
  }
}

/** Whether a sound has a pitch, as the vowels of a voice have: does the last 45 ms look like itself a moment (1/400 to 1/80 s) before? */
class Pitch {
  constructor(rate) { this.every = Math.max(1, Math.round(rate / 8000)); this.rate = rate / this.every; this.kept = new Float32Array(Math.ceil(0.06 * this.rate)); this.n = 0; this.a = this.b = this.c = 0; }

  hear(v) { // without its highs, and with the lows turned down
    this.a += 0.3 * (v - this.a); this.b += 0.3 * (this.a - this.b);
    if (++this.n % this.every) return;
    this.kept[(this.n / this.every) % this.kept.length] = this.b - 0.9 * this.c; this.c = this.b;
  }

  clear() {
    const m = this.kept.length, end = Math.floor(this.n / this.every) % m, x = new Float32Array(m), far = Math.floor(this.rate / 80), n = m - far;
    for (let i = 0; i < m; i++) x[i] = this.kept[(end + 1 + i) % m];
    let best = 0;
    for (let lag = Math.ceil(this.rate / 400); lag <= far; lag++) {
      let both = 0, now = 0, then = 0;
      for (let i = far; i < far + n; i++) { const u = x[i], v = x[i - lag]; both += u * v; now += u * u; then += v * v; }
      best = Math.max(best, both / Math.sqrt(now * then + 1e-12));
    }
    return best;
  }
}

class VoiceGate extends AudioWorkletProcessor {
  constructor() {
    super();
    this.cleaner = new Cleaner(sampleRate);
    this.line = new Float32Array(Math.max(128, Math.round(AHEAD * sampleRate) - this.cleaner.n)); this.at = 0;
    this.blocks = [0, 0, 0, 0]; this.gain = SHUT; this.open = false; this.over = 0; this.quiet = 0;
    this.pieces = []; this.inPiece = 0; this.noise = UNSURE;
    this.pitch = new Pitch(sampleRate); this.since = 0; this.unpitched = 0; this.wary = 0; // wary: it opened for something without a pitch, so for this long (s) only a pitch opens it
    this.own = null; // how loud the person's own voice is, once heard
  }

  /** The background's loudness: the third-quietest piece of the last three seconds. */
  background(db, dt) {
    if (db < -90) return; // digital silence says nothing about the room
    this.inPiece += dt;
    if (!this.pieces.length || this.inPiece >= PIECE) { this.pieces.push(db); this.inPiece = 0; if (this.pieces.length > PIECES) this.pieces.shift(); }
    else this.pieces[this.pieces.length - 1] = Math.min(this.pieces[this.pieces.length - 1], db);
    const sorted = [...this.pieces].sort((a, b) => a - b);
    this.noise = Math.min(sorted[Math.min(2, sorted.length - 1)], this.pieces.length < PIECES ? UNSURE : LOUDEST);
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0], output = outputs[0][0], n = output.length, dt = n / sampleRate;
    let sum = 0;
    if (input) for (let i = 0; i < n; i++) sum += input[i] * input[i];
    this.blocks.shift(); this.blocks.push(sum / n); // the last four blocks, about 10 ms: a click is forgotten at once
    const level = this.blocks.reduce((a, b) => a + b) / 4, db = level > 0 ? 10 * Math.log10(level) : -200;
    this.background(db, dt);
    const base = Math.max(this.noise + STOP, LEAST), someone = db > base + (this.open ? 0 : START - STOP), near = this.own === null || db > this.own - FARTHER;
    this.over = someone && near && this.cleaner.share > MOSTLY ? this.over + dt : 0;
    this.unpitched += dt;
    if ((this.open || someone) && (this.since += dt) >= EVERY) { this.since = 0; if (this.pitch.clear() > (this.wary ? SURELY : PITCHED)) this.unpitched = 0; }
    this.wary = Math.max(0, this.wary - dt);
    const speaking = this.over >= ENOUGH && (this.open ? this.unpitched < UNPITCHED : !this.wary || this.unpitched < 0.1); // also to stay open: typing after a sentence must not hold it
    if (speaking && !this.open) this.unpitched = Math.min(this.unpitched, UNPITCHED - 0.3); // a word may begin with an s
    if (this.open && this.unpitched >= UNPITCHED) this.wary = WARY;
    if (speaking) { this.open = true; this.quiet = 0; } else if (this.open && (this.quiet += dt) > HOLD) this.open = false;
    if (speaking && (this.own === null || db > this.own)) this.own = this.own === null ? db : this.own + (db - this.own) * (1 - Math.exp(-dt / LEARN));
    else if (someone && this.own !== null) this.own -= FORGET * dt;
    const to = this.open ? 1 : SHUT, step = 1 - Math.exp(-1 / (sampleRate * (this.open ? OPENING : CLOSING)));
    for (let i = 0; i < n; i++) {
      this.gain += (to - this.gain) * step;
      output[i] = this.line[this.at] * this.gain;
      const clean = this.cleaner.step(input ? input[i] : 0);
      this.line[this.at] = clean; this.pitch.hear(clean);
      this.at = (this.at + 1) % this.line.length;
    }
    return true;
  }
}
registerProcessor('voice-gate', VoiceGate);
