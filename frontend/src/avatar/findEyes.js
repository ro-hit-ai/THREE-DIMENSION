// The face detector's eye points can be some pixels off, and then lid or eye white lands where the iris belongs.
// This looks for the iris near each point: a dark round spot with something brighter to its left and right (a brow or a
// lash line is dark sideways too, so it does not qualify). No clear spot: the detector's point stays.
// The spot alone is not the middle of the iris: a lamp reflected in the eye pushes it away from the reflection, by up to half an iris and
// differently in each eye. So the edge of the iris is then fitted with a circle, which no reflection inside it can move.

const ARC = []; // directions to the sides and below (y down); above, the lid and lashes hide the edge
for (let a = -20; a <= 200; a += 10) ARC.push([Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), a <= 40 ? 0 : a >= 140 ? 1 : 2]);

/** The circle where the iris ends: dark inside, brighter outside, to the left, to the right and below. In pixels; null when there is no clear edge. */
export function fitIris(lum, width, height, [px, py], apart) {
  const at = (x, y) => lum[Math.max(0, Math.min(height - 1, Math.round(y))) * width + Math.max(0, Math.min(width - 1, Math.round(x)))];
  const score = (x, y, r, band) => { // band: how far inside and outside the edge is looked at, as a share of r
    const sum = [0, 0, 0], n = [0, 0, 0];
    for (const [dx, dy, part] of ARC) {
      const step = at(x + dx * r * (1 + band), y + dy * r * (1 + band)) - at(x + dx * r * (1 - band), y + dy * r * (1 - band));
      sum[part] += Math.max(-0.1, Math.min(0.35, step)); n[part]++;
    }
    const right = sum[0] / n[0], left = sum[1] / n[1], below = sum[2] / n[2];
    return Math.min(left, right) + 0.5 * (left + right) / 2 + 0.7 * below;
  };
  let best = null;
  const search = (cx, cy, cr, reach, reachR, step, stepR, band) => {
    best = null;
    for (let r = cr - reachR; r <= cr + reachR + 1e-6; r += stepR) for (let y = cy - reach; y <= cy + reach + 1e-6; y += step) for (let x = cx - reach; x <= cx + reach + 1e-6; x += step) {
      const s = score(x, y, r, band) - 0.1 * Math.hypot(x - px, y - py) / apart; // between equals, the nearer one
      if (!best || s > best.s) best = { s, x, y, r };
    }
  };
  const coarse = Math.max(1, apart / 120);
  search(px, py, apart * 0.085, apart * 0.075, apart * 0.02, coarse, apart * 0.005, 0.12);
  search(best.x, best.y, best.r, apart * 0.018, apart * 0.008, coarse / 2, apart * 0.002, 0.05); // the wide band leaves some pixels of doubt
  return best.s > 0.2 ? { x: best.x, y: best.y, r: best.r } : null;
}

const SURE = 0.07; // eye distances: how far a dark spot without the edge of an iris may move an eye. Further away it is as often the shadow under the brow

/** The landmark model's irises (measurements.features, in eye distances from the middle of the detector's eyes) as points of the photo; null when there are none. */
export function irisesOf(features, { right_eye: re, left_eye: le }) {
  const pts = [features?.iris_right, features?.iris_left];
  if (!pts.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return null;
  const apart = Math.hypot(le[0] - re[0], le[1] - re[1]), mid = [(re[0] + le[0]) / 2, (re[1] + le[1]) / 2];
  return pts.map(([x, y]) => [mid[0] + x * apart, mid[1] + y * apart]);
}

/** @param lum brightness 0..1, row by row @param irises from irisesOf: then only the edge of the iris may move them @returns landmarks with better eye points (and `iris`, its radius in eye distances, when the edge was found), or the same object if nothing was found */
export function refineEyes(lum, width, height, landmarks, irises = null) {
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
  let [a, b] = irises ?? [find(re), find(le)], iris;
  if (!a || !b) return landmarks;
  const moved = ([u, v], [x, y]) => Math.hypot((u - x) * width, (v - y) * height) / apart;
  const [ra, rb] = [a, b].map(([u, v]) => fitIris(lum, width, height, [u * width, v * height], apart));
  if (ra && rb && Math.abs(ra.r / rb.r - 1) < 0.25) { // both or none, and of one size: moving a single eye would tilt the face
    a = [ra.x / width, ra.y / height]; b = [rb.x / width, rb.y / height];
    iris = (ra.r + rb.r) / 2 / Math.hypot(rb.x - ra.x, rb.y - ra.y);
  } else if (!irises && Math.max(moved(a, re), moved(b, le)) > SURE) return landmarks;
  const now = Math.hypot((b[0] - a[0]) * width, (b[1] - a[1]) * height);
  return Math.abs(now / apart - 1) < 0.2 ? { ...landmarks, right_eye: a, left_eye: b, ...(iris && { iris }) } : landmarks;
}

/** The same for a loaded picture. Any problem (no canvas, picture not ready): the landmarks come back unchanged. */
export function refineEyesIn(image, landmarks, features = null) {
  try {
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0);
    const d = g.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h);
    for (let i = 0; i < lum.length; i++) lum[i] = d[4 * i + 3] ? (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / 255 : 1;
    return refineEyes(lum, w, h, landmarks, irisesOf(features, landmarks));
  } catch { return landmarks; }
}
