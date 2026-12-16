// The face detector's eye points can be some pixels off, and then lid or eye white lands where the iris belongs.
// This looks for the iris near each point: a dark round spot with something brighter to its left and right (a brow or a
// lash line is dark sideways too, so it does not qualify). No clear spot: the detector's point stays.

/** @param lum brightness 0..1, row by row @returns landmarks with better eye points, or the same object if nothing was found */
export function refineEyes(lum, width, height, landmarks) {
  const re = landmarks.right_eye, le = landmarks.left_eye;
  const apart = Math.hypot((le[0] - re[0]) * width, (le[1] - re[1]) * height);
  if (!(apart > 20)) return landmarks;
  const sum = new Float64Array((width + 1) * (height + 1)), W = width + 1; // summed area table: any box mean in four reads
  for (let y = 0; y < height; y++) for (let x = 0, row = 0; x < width; x++) { row += lum[y * width + x]; sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row; }
  const mean = (cx, cy, rx, ry) => {
    const x0 = Math.max(0, Math.round(cx - rx)), x1 = Math.min(width, Math.round(cx + rx) + 1), y0 = Math.max(0, Math.round(cy - ry)), y1 = Math.min(height, Math.round(cy + ry) + 1);
    return x1 > x0 && y1 > y0 ? (sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0]) / ((x1 - x0) * (y1 - y0)) : 1;
  };
  const r = apart * 0.055, side = apart * 0.135;
  const find = ([u, v]) => {
    const px = u * width, py = v * height;
    let best = null;
    for (let y = py - apart * 0.13; y <= py + apart * 0.13; y++) for (let x = px - apart * 0.13; x <= px + apart * 0.13; x++) {
      const iris = mean(x, y, r, r * 0.75);
      const contrast = Math.min(mean(x - side, y, r * 0.5, r * 0.5), mean(x + side, y, r * 0.5, r * 0.5)) - iris;
      const score = contrast - 0.25 * Math.hypot(x - px, y - py) / apart; // between equals, the one nearer to the detector's point
      if (!best || score > best.score) best = { score, contrast, at: [x / width, y / height] };
    }
    return best && best.contrast > 0.08 ? best.at : null;
  };
  const a = find(re), b = find(le);
  if (!a || !b) return landmarks;
  const now = Math.hypot((b[0] - a[0]) * width, (b[1] - a[1]) * height);
  return Math.abs(now / apart - 1) < 0.2 ? { ...landmarks, right_eye: a, left_eye: b } : landmarks;
}

/** The same for a loaded picture. Any problem (no canvas, picture not ready): the landmarks come back unchanged. */
export function refineEyesIn(image, landmarks) {
  try {
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0);
    const d = g.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h);
    for (let i = 0; i < lum.length; i++) lum[i] = d[4 * i + 3] ? (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / 255 : 1;
    return refineEyes(lum, w, h, landmarks);
  } catch { return landmarks; }
}
