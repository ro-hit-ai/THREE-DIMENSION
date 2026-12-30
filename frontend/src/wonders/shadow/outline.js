// One's outline before a camera that stands still (docs/SECOND_SHADOW.md): first the empty picture is learned, then whatever is not that picture is the person. No model, nothing downloaded; numbers only, no DOM.
export const W = 80, H = 96; // of the picture that is read: small, so that it is quick, and so that a face is a few grey points
const LEARN = 8, EDGE = 7, LOUD = 13; // pictures of the empty room; columns at each side that tell how bright the camera has set itself; how much a point must differ

const median = (a) => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 1; };
/** -> { learn (rgba) -> 'more' | 'ready' | 'moved', read (rgba) -> { mask, much, head, moved }, ready, forget () } ; mask: 0..255 for each point, the first row on top; head: [x, y] 0..1 from the left and the top */
export function createOutline(w = W, h = H) {
  const n = w * h, mean = new Float32Array(3 * n), raw = new Uint8Array(n), next = new Uint8Array(n), soft = new Float32Array(n), mask = new Uint8Array(n), stack = new Int32Array(n), label = new Int32Array(n); let seen = 0, last = null;
  const o = {
    get ready() { return seen >= LEARN; }, forget() { seen = 0; last = null; soft.fill(0); },
    learn(p) {
      if (last) { let far = 0; for (let i = 0; i < 4 * n; i += 4) far += Math.abs(p[i + 1] - last[i + 1]) > 14 ? 1 : 0; if (far > n * 0.03) { o.forget(); last = Uint8ClampedArray.from(p); return 'moved'; } } last = Uint8ClampedArray.from(p);
      if (!seen) mean.fill(0); seen++; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[3 * i + k] += (p[4 * i + k] - mean[3 * i + k]) / seen; return seen >= LEARN ? 'ready' : 'more';
    },
    read(p) {
      const sides = []; for (let y = 0; y < h; y += 2) for (let x = 0; x < EDGE; x++) for (const c of [x, w - 1 - x]) { const i = y * w + c, was = mean[3 * i] + mean[3 * i + 1] + mean[3 * i + 2]; if (was > 60) sides.push((p[4 * i] + p[4 * i + 1] + p[4 * i + 2]) / was); }
      const gain = Math.max(0.5, Math.min(2, median(sides))); let off = 0;
      for (let i = 0; i < n; i++) {
        const r = p[4 * i] / gain, g = p[4 * i + 1] / gain, b = p[4 * i + 2] / gain, R = mean[3 * i], G = mean[3 * i + 1], B = mean[3 * i + 2], y = (r + 2 * g + b) / 4, Y = (R + 2 * G + B) / 4, k = Y > 8 ? y / Y : 1;
        const tint = Math.abs(r - y - (R - Y) * k) + Math.abs(b - y - (B - Y) * k), light = Math.abs(y - Y), shade = k > 0.55 && k < 1 && tint < 7 ? 0.45 : 1; // a wall in someone's shade keeps its colour and is only darker
        raw[i] = light * shade + tint * 1.3 > LOUD + 0.05 * Y ? 1 : 0; const x = i % w; if (raw[i] && (x < EDGE || x >= w - EDGE)) off++;
      }
      for (let turn = 0; turn < 2; turn++) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; m++; s += raw[Y * w + X]; } next[y * w + x] = s * 2 > m ? 1 : 0; } raw.set(next); }
      // the largest piece is the person; what it goes round is filled
      label.fill(0); let best = 0, most = 0; const fill = (from, what, id) => { let top = 0, count = 0; stack[top++] = from; label[from] = id; while (top) { const i = stack[--top], x = i % w; count++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !label[j] && raw[j] === what) { label[j] = id; stack[top++] = j; } } return count; };
      let id = 0; for (let i = 0; i < n; i++) if (raw[i] && !label[i]) { const c = fill(i, 1, ++id); if (c > most) { most = c; best = id; } }
      const air = id + 1; for (let x = 0; x < w; x++) if (!raw[x] && !label[x]) fill(x, 0, air); for (let y = 0; y < h; y++) for (const i of [y * w, y * w + w - 1]) if (!raw[i] && !label[i]) fill(i, 0, air);
      let top = -1, sum = 0, count = 0; for (let i = 0; i < n; i++) { const is = best && (label[i] === best || (!raw[i] && !label[i])) ? 1 : 0; soft[i] += (is - soft[i]) * 0.55; mask[i] = Math.round(255 * soft[i]); if (is) { const y = Math.floor(i / w); if (top < 0) top = y; if (y < top + h * 0.12) { sum += i % w; count++; } } }
      const much = most / n; return { mask, much, moved: off > h * EDGE * 2 * 0.5, head: count && much > 0.03 ? [(sum / count + 0.5) / w, (top + h * 0.07) / h] : null };
    },
  };
  return o;
}

/** How well two outlines cover each other, 0 to 1; b is moved to the right by dx and down by dy, as parts of the picture. */
export function overlap(a, b, dx = 0, dy = 0, w = W, h = H) {
  const X = Math.round(dx * w), Y = Math.round(dy * h); let both = 0, any = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = a[y * w + x] > 127, u = x - X, v = y - Y, q = u >= 0 && v >= 0 && u < w && v < h && b[v * w + u] > 127; if (p && q) both++; if (p || q) any++; } return any ? both / any : 0;
}
