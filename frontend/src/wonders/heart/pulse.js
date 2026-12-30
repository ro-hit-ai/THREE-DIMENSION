// One's pulse from a fingertip on the camera (docs/HEARTBEAT_DOOR.md): with every beat a little more blood is in the finger, and the picture gets a little darker. Numbers only, no DOM; nothing is kept beyond the last seconds. For play: this is no medical measurement.
const LOW = 42, HIGH = 185, LONG = 9, LEAST = 4.5, RATE = 30, EVERY = 0.5; // beats a minute that are believed; seconds that are looked at, and at least; points a second; seconds between two answers

/** One picture, small (rgba, any size). -> { finger: a fingertip covers it, level: how bright, in the channel that shows the pulse best } */
export function look(p) {
  const n = p.length / 4; let r = 0, g = 0, b = 0, r2 = 0; for (let i = 0; i < p.length; i += 4) { r += p[i]; g += p[i + 1]; b += p[i + 2]; r2 += p[i] * p[i]; } r /= n; g /= n; b /= n; const flat = Math.sqrt(Math.max(0, r2 / n - r * r));
  return { finger: r > 45 && r > 1.45 * g && r > 1.35 * b && flat < 0.3 * r + 6, level: [r, g] }; // skin with light behind it is red all over
}
const mean = (a, i, j) => { let s = 0; for (let k = i; k < j; k++) s += a[k]; return s / (j - i); };
/** The beat in evenly spaced points: { bpm, sure 0..1, much: how strong, wave: only the beat, for drawing } */
export function beatOf(x, rate = RATE) {
  const half = Math.round(rate * 0.6), n = x.length, flat = new Float64Array(n); for (let i = 0; i < n; i++) flat[i] = x[i] - mean(x, Math.max(0, i - half), Math.min(n, i + half + 1)); // slow changes go: the finger presses more or less
  const y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = mean(flat, Math.max(0, i - 2), Math.min(n, i + 3)); let spread = 0; for (const v of y) spread += v * v; spread = Math.sqrt(spread / n); if (!(spread > 1e-6)) return { bpm: 0, sure: 0, much: 0 }; for (let i = 0; i < n; i++) y[i] = Math.max(-2.5 * spread, Math.min(2.5 * spread, y[i])); // one jerk does not count for everything
  const from = Math.floor((60 * rate) / HIGH) - 1, to = Math.min(Math.ceil((60 * rate) / LOW) + 1, n - rate), c = [], like = (lag) => { let s = 0, a = 0, b = 0; for (let i = 0; i + lag < n; i++) { s += y[i] * y[i + lag]; a += y[i] * y[i]; b += y[i + lag] * y[i + lag]; } return s / Math.sqrt(a * b || 1); }; for (let lag = from; lag <= to; lag++) c.push(like(lag));
  let best = -1; const tops = []; for (let k = 1; k < c.length - 1; k++) if (c[k] > 0 && c[k] >= c[k - 1] && c[k] > c[k + 1]) { tops.push(k); if (best < 0 || c[k] > c[best]) best = k; } if (best < 0) return { bpm: 0, sure: 0, much: spread }; best = tops.find((k) => c[k] > 0.86 * c[best]); // two beats are as alike as one: the shorter is the beat
  const [a, b, d] = [c[best - 1], c[best], c[best + 1]], lag = best + from + (a - 2 * b + d ? (0.5 * (a - d)) / (a - 2 * b + d) : 0), bpm = (60 * rate) / lag; let all = b, m = 1; for (const k of [2, 3]) { const l = Math.round(lag * k); if (n - l < 2 * rate) break; all += Math.max(like(l - 1), like(l), like(l + 1), k > 2 ? like(l + 2) : -1, k > 2 ? like(l - 2) : -1); m++; } all /= m; // a pulse is like itself after two and three beats as well, chance is not
  return { bpm: bpm >= LOW && bpm <= HIGH ? bpm : 0, sure: Math.max(0, Math.min(1, all)), much: spread, wave: y };
}
/** Points of any time to evenly spaced ones. */
export function even(list, k, rate = RATE) { const t0 = list[0].t, n = Math.floor((list.at(-1).t - t0) * rate) + 1, out = new Float64Array(n); let j = 0; for (let i = 0; i < n; i++) { const t = t0 + i / rate; while (j < list.length - 2 && list[j + 1].t < t) j++; const a = list[j], b = list[Math.min(j + 1, list.length - 1)], q = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0; out[i] = a.v[k] + (b.v[k] - a.v[k]) * q; } return out; }

/** put (picture's look, t seconds) -> { finger, bpm or null, sure, filled 0..1: how soon there is an answer, wave: the last seconds for drawing } */
export function createPulse() {
  let list = [], since = 0, due = 0, bpm = null, sure = 0, last = [], off = 0, wave = [];
  const forget = () => { list = []; last = []; bpm = null; sure = 0; wave = []; };
  return {
    forget, put({ finger, level }, t) {
      const prev = list.at(-1); if (prev && t <= prev.t) return this.now(finger); if (prev && t - prev.t > 0.6) forget(); // the camera stood still
      if (!finger) { off += prev ? t - prev.t : 0.1; if (off > 0.4 || !list.length) forget(); else if (prev) list.push({ t, v: prev.v }); return this.now(false); } if (off || !list.length) { off = 0; since = t; }
      if (prev && Math.abs(level[0] - prev.v[0]) > 0.16 * prev.v[0] + 4) { forget(); since = t; } // the finger was moved, or the lamp went on
      list.push({ t, v: level }); while (list[0].t < t - LONG) list.shift(); if (t - list[0].t >= LEAST && t >= due) {
        due = t + EVERY; let best = { bpm: 0, sure: 0 }; for (const k of [0, 1]) { const x = even(list, k), r = beatOf(x); if (r.bpm && r.sure * Math.min(1, r.much / 0.04) > best.sure) { best = { ...r, sure: r.sure * Math.min(1, r.much / 0.04) }; wave = r.wave.slice(-RATE * 4); } }
        if (best.sure > 0.43) { last.push(best.bpm); if (last.length > 5) last.shift(); const m = [...last].sort((a, b) => a - b)[last.length >> 1], agree = last.filter((x) => Math.abs(x - m) < 0.08 * m).length; if (agree >= 3) { bpm = bpm === null ? m : bpm + (m - bpm) * 0.45; sure = best.sure; } else if (last.length === 5) { bpm = null; sure = 0; } } // three of the last five answers must agree
        else { sure *= 0.7; if (sure < 0.2) { bpm = null; last = []; } }
      } return this.now(true);
    },
    now(finger = false) { return { finger, bpm, sure, filled: finger && list.length ? Math.min(1, (list.at(-1).t - list[0].t) / (LEAST + 0.5)) : 0, wave }; },
  };
}
