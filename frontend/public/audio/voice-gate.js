// The microphone's gate (docs/ROOMS.md, "Background sounds"): only lets the sound through while someone speaks, so the room does not hear
// the fan, the street or the keyboard all the time. Runs on the browser's sound thread (AudioWorklet), so a busy page or a hidden window
// cannot hold it up. The sound is sent a moment late (AHEAD), so the gate is already open when a word begins.
const AHEAD = 0.06, ENOUGH = 0.045, HOLD = 0.45, OPENING = 0.012, CLOSING = 0.12, SHUT = 0.02; // seconds; ENOUGH: a click is shorter; SHUT: what is left when shut
const START = 9, STOP = 5, LEAST = -52, UNSURE = -48, LOUDEST = -32, PIECE = 0.25, PIECES = 12; // dB over the background; the background: over 3 s

class VoiceGate extends AudioWorkletProcessor {
  constructor() {
    super();
    this.line = new Float32Array(Math.max(128, Math.round(AHEAD * sampleRate))); this.at = 0;
    this.blocks = [0, 0, 0, 0]; this.gain = SHUT; this.open = false; this.over = 0; this.quiet = 0;
    this.pieces = []; this.inPiece = 0; this.noise = UNSURE;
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
    const base = Math.max(this.noise + STOP, LEAST);
    if (!this.open) {
      this.over = db > base + START - STOP ? this.over + dt : 0;
      if (this.over >= ENOUGH) { this.open = true; this.quiet = 0; }
    } else if (db > base) this.quiet = 0;
    else if ((this.quiet += dt) > HOLD) { this.open = false; this.over = 0; }
    const to = this.open ? 1 : SHUT, step = 1 - Math.exp(-1 / (sampleRate * (this.open ? OPENING : CLOSING)));
    for (let i = 0; i < n; i++) {
      this.gain += (to - this.gain) * step;
      output[i] = this.line[this.at] * this.gain;
      this.line[this.at] = input ? input[i] : 0;
      this.at = (this.at + 1) % this.line.length;
    }
    return true;
  }
}
registerProcessor('voice-gate', VoiceGate);
