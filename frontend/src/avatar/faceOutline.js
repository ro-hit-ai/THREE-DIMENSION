// Makes the photo fill the whole face of the realistic head: the outline and hairline of the face are found in the
// photo and laid onto the outline and hairline of the model. Pure maths, no DOM, no three.js.
//
// Unit everywhere: the distance between the eyes. y counts down from the eye line, so the forehead is negative.
// In the backend's crop the eyes are level, 0.345 of the picture apart and 0.42 from the top.

const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const table = (rows) => (y) => {
  if (y <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (y <= rows[i][0]) { const [a, p] = rows[i - 1], [b, q] = rows[i]; return p + ((q - p) * (y - a)) / (b - a); }
  return rows.at(-1)[1];
};
/** Half width of the model's face seen from the front, without the ears (measured on male08). An average face is close to it. */
export const modelHalfWidth = table([[-1.2, 0.98], [-0.6, 1.07], [0, 1.1], [0.5, 1.08], [0.95, 0.98], [1.3, 0.83], [1.55, 0.62], [1.75, 0.38]]);
export const MODEL_HAIRLINE = 1.08, BROW_TOP = 0.42;

const ROW0 = -1.1, ROW1 = 2.1, STEP = 0.05; // rows go well below the mouth so the chin can be found
export const AVERAGE_CHIN = 1.75; // eye line to chin tip in a typical face, in eye distances
const isWarm = (r, g, b) => (r - b) / Math.max(r, 1) > 0.17 && (r - g) / Math.max(r, 1) > 0.04;

/**
 * @param px RGBA bytes, first row = top of the picture
 * @param skin [r, g, b] 0..255, the plain skin in the photo
 * @param beard the person has a beard: the width of the jaw then says nothing about where the chin ends (beard, shadow and collar are all dark)
 * @returns {{left(y), right(y), hairline}} half widths of the face, and how far above the eyes the hair starts
 */
export function measureOutline(px, size, { right_eye: re, left_eye: le }, skin, { beard = false } = {}) {
  const e = Math.hypot(le[0] - re[0], le[1] - re[1]) * size, cx = ((re[0] + le[0]) / 2) * size, cy = ((re[1] + le[1]) / 2) * size;
  const skinLight = (skin[0] + skin[1] + skin[2]) / 3;
  const at = (x, y) => {
    const c = Math.round(cx + x * e), r = Math.round(cy + y * e), s = [0, 0, 0];
    if (c < 1 || r < 1 || c > size - 2 || r > size - 2) return null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (let k = 0; k < 3; k++) s[k] += px[4 * ((r + j) * size + c + i) + k] / 9;
    return s;
  };
  const light = (p) => (p[0] + p[1] + p[2]) / 3 / Math.max(skinLight, 1);

  const side = (dir) => {
    const found = [], raw = [];
    for (let y = ROW0; y <= ROW1 + 1e-6; y += STEP) {
      let edge = null, miss = 0;
      const before = []; // brightness on the way out
      const usual = modelHalfWidth(y);
      for (let x = 0.55 * usual; x < 1.3; x += 0.02) {
        const p = at(dir * x, y);
        if (!p) break;
        const dark = light(p) < 0.45; // beard or sideburn below the eyes; above them it is hair, and the face ends there
        // Above the eyes a dark pixel is hair when the brightness drops there at once. Light that falls off slowly towards the temple is still skin,
        // until it is as dark as hair anyway.
        before.push(light(p));
        const inner = before[Math.max(0, before.length - 1 - 8)], shade = light(p) > 0.22 && light(p) > 0.6 * inner && isWarm(...p);
        const face = dark ? y > 0 || shade : isWarm(...p) && light(p) < 1.8;
        miss = face ? 0 : miss + 1;
        if (miss === 3) { edge = x - 0.04; break; }
      }
      // no edge found (skin-coloured or dark wall, ears, neck): nothing learned from this row
      raw.push(edge === null ? null : edge / usual);
      found.push(edge === null ? null : Math.max(0.7, Math.min(1.1, edge / usual)));
    }
    if (found.filter((v) => v !== null).length < found.length * 0.3) { const none = () => 1; none.raw = raw; return none; }
    const around = (list, i, n) => list.slice(Math.max(0, i - n), i + n + 1).filter((v) => v !== null).sort((a, b) => a - b);
    const calm = found.map((_, i) => { const l = around(found, i, 3); return l.length ? l[l.length >> 1] : null; });
    const smooth = calm.map((_, i) => { const l = around(calm, i, 3); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 1; });
    const t = table(smooth.map((v, i) => [ROW0 + i * STEP, v]));
    t.raw = raw;
    return t;
  };

  // A well lit forehead is paler and less saturated than the cheeks and no longer passes for "warm": it must not be taken for the wall or for hair.
  // Pale pixels count as skin when they are bright and not clearly less warm than the skin; anything dark stays hair.
  const warmth = (p) => (p[0] - p[2]) / Math.max(p[0] + p[1] + p[2], 1), wSkin = Math.max(warmth(skin), 0.02);
  const skinish = (q) => isWarm(...q) || (light(q) >= 0.75 && light(q) < 1.8 && warmth(q) > Math.max(0.3 * wSkin, 0.025) && warmth(q) < 1.6 * wSkin);
  let hairline = 1.15; // nothing dark up to the top of the crop
  for (let y = 0.55, miss = 0; y < 1.15; y += 0.02) {
    const p = [-0.2, -0.1, 0, 0.1, 0.2].map((x) => at(x, -y));
    if (p.includes(null)) { hairline = y; break; }
    miss = p.filter((q) => light(q) < 0.5 || !skinish(q)).length >= 3 ? miss + 1 : 0;
    if (miss === 3) { hairline = y - 0.04; break; }
  }
  const l = side(-1), r = side(1);
  return { left: (y) => l(y) * modelHalfWidth(y), right: (y) => r(y) * modelHalfWidth(y), hairline, chin: beard ? Math.max(AVERAGE_CHIN, findChin(l.raw, r.raw)) : findChin(l.raw, r.raw) };
}

/**
 * How hard the light of the photo is, 0..1: the skin at the sides of forehead and cheeks against the middle. An evenly lit face gives 0; a lamp
 * close in front, which leaves the sides in deep shade, gives 1. Hair and walls (no warm colour) are not counted.
 */
export function measureHardLight(px, size, { right_eye: re, left_eye: le }) {
  const e = Math.hypot(le[0] - re[0], le[1] - re[1]) * size, cx = ((re[0] + le[0]) / 2) * size, cy = ((re[1] + le[1]) / 2) * size;
  const light = (x, y) => {
    const s = [0, 0, 0];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const c = Math.round(cx + x * e) + i, r = Math.round(cy + y * e) + j;
      if (c < 0 || r < 0 || c >= size || r >= size) return null;
      for (let k = 0; k < 3; k++) s[k] += px[4 * (r * size + c) + k] / 25;
    }
    return isWarm(...s) ? s.reduce((a, v) => a + (v / 255) ** 2.2, 0) / 3 : null;
  };
  const middle = (list) => { const l = list.filter((v) => v !== null).sort((a, b) => a - b); return l.length >= 2 ? l[l.length >> 1] : null; };
  const inner = middle([[-0.15, -0.65], [0, -0.65], [0.15, -0.65], [-0.5, 0.4], [0.5, 0.4]].map((p) => light(...p)));
  const outer = [-1, 1].map((d) => middle([[0.62, -0.6], [0.7, -0.5], [0.8, 0.2], [0.8, 0.35]].map(([x, y]) => light(d * x, y))));
  if (!inner || outer.includes(null)) return 0;
  const share = Math.max(...outer) / inner; // the better lit side: light from one side only is not a lamp in front
  return Math.max(0, Math.min(1, (0.6 - share) / 0.25));
}

/**
 * Light from one side: how much darker one half of the face is, -1..1 (negative: the left half of the photo, positive: the right half, 0: even light).
 * Compares the same places left and right on forehead and cheeks, where no beard or brow is.
 */
export function measureSideLight(px, size, { right_eye: re, left_eye: le }) {
  const ux = (le[0] - re[0]) * size, uy = (le[1] - re[1]) * size, cx = ((re[0] + le[0]) / 2) * size, cy = ((re[1] + le[1]) / 2) * size;
  const light = (x, y) => {
    const c0 = Math.round(cx + x * ux - y * uy), r0 = Math.round(cy + x * uy + y * ux); let s = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const c = c0 + i, r = r0 + j;
      if (c < 0 || r < 0 || c >= size || r >= size) return null;
      for (let k = 0; k < 3; k++) s += (px[4 * (r * size + c) + k] / 255) ** 2.2 / 75;
    }
    return s;
  };
  const logs = [[0.35, -0.6], [0.3, -0.7], [0.4, 0.35], [0.5, 0.4], [0.45, 0.5], [0.35, 0.45], [0.55, 0.5]].map(([x, y]) => {
    const l = light(-x, y), r = light(x, y);
    return l === null || r === null ? null : Math.log((l + 0.004) / (r + 0.004));
  }).filter((v) => v !== null).sort((a, b) => a - b);
  if (logs.length < 5) return 0;
  const v = logs[logs.length >> 1];
  return Math.sign(v) * Math.max(0, Math.min(1, (Math.abs(v) - 0.35) / 0.7)); // up to 1.4 times is any window; three times as dark is a lamp from the side
}

/**
 * Where the chin ends, in eye distances below the eyes: the first row below the mouth where the width of the face drops
 * to the neck (a face is a good deal wider than its neck). Not found (hidden by the beard's edge, a high collar): an average face.
 */
export function findChin(left, right) {
  const at = (list, i) => (list ? list[i] : null);
  const ratio = (i) => { const v = [at(left, i), at(right, i)].filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const rows = Math.round((ROW1 - ROW0) / STEP) + 1;
  let widest = 0;
  for (let i = 0; i < rows; i++) { const y = ROW0 + i * STEP, v = ratio(i); if (y > 0.3 && y < 1.3 && v !== null) widest = Math.max(widest, v); }
  if (widest < 0.7) return AVERAGE_CHIN;
  for (let i = 0; i < rows - 1; i++) {
    const y = ROW0 + i * STEP, a = ratio(i), b = ratio(i + 1);
    if (y > 1.0 && a !== null && b !== null && (a + b) / 2 < widest * 0.78) return Math.max(1.35, Math.min(2.1, y));
  }
  return AVERAGE_CHIN;
}

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]; // the edge of the face in the landmark model

/**
 * The measured outline, never narrower than the edge of the face that the landmark model found (faceMesh: 468 points in eye distances from the middle of the irises).
 * The colours alone stop too early where the side of the face lies in shade or hair hangs over it, and what was left was drawn out into streaks at the temple.
 */
export function withFaceEdge(outline, faceMesh) {
  if (!Array.isArray(faceMesh) || faceMesh.length < 468 || !OVAL.every((a) => Array.isArray(faceMesh[a]) && faceMesh[a].every(Number.isFinite))) return outline;
  const edge = (dir) => {
    const rows = [];
    for (let y = -1; y <= 1.8; y += 0.05) {
      let far = 0;
      OVAL.forEach((a, i) => {
        const p = faceMesh[a], q = faceMesh[OVAL[(i + 1) % OVAL.length]];
        if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) far = Math.max(far, dir * (p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])));
      });
      rows.push([y, Number.isFinite(far) ? far : 0]);
    }
    return table(rows);
  };
  const l = edge(-1), r = edge(1);
  return { ...outline, left: (y) => Math.max(outline.left(y), l(y)), right: (y) => Math.max(outline.right(y), r(y)) };
}

export const AVERAGE_OUTLINE = { left: modelHalfWidth, right: modelHalfWidth, hairline: 1.05, chin: 1.75 };

/**
 * Wraps the five-point warp so that the edge of the model's face looks up the edge of the face in the photo.
 * @param warp (x, y) metres -> picture fractions
 * @param eyes { between, y } of the model in metres
 * @returns { look(x, y) -> [u, v, edge], top }: edge is 1 on the outline of the face; top = how far up the photo's forehead reaches
 * @param width half width of the head's face by row, when it is not the man's
 * @param goalLine where the avatar's hair starts, in eye distances above the eyes
 */
export function fitOutline(warp, outline, eyes, landmarks, goalLine = MODEL_HAIRLINE, width = modelHalfWidth) {
  const { right_eye: re, left_eye: le } = landmarks, e = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const midU = (re[0] + le[0]) / 2, midV = (re[1] + le[1]) / 2;
  // forehead: stretched up to the model's hairline, but a low fringe is not drawn out into streaks
  const room = Math.max(0.05, outline.hairline - 0.06 - BROW_TOP), want = room / (goalLine - BROW_TOP);
  const squeeze = Math.max(0.5, Math.min(1.1, want)), top = Math.min(goalLine, BROW_TOP + room / squeeze);
  const browY = eyes.y + BROW_TOP * eyes.between;
  const base = (x, y) => {
    if (y <= browY) return warp(x, y);
    const [u, v] = warp(x, browY);
    return [u, v - ((y - browY) / eyes.between) * squeeze * e];
  };
  const look = (x, y) => {
    const down = (eyes.y - y) / eyes.between, half = width(down), edge = Math.abs(x) / eyes.between / half;
    const dir = x < 0 ? -1 : 1, inside = Math.min(Math.abs(x), half * eyes.between) * dir; // past the outline: repeat its colour
    const [u, v] = base(inside, y), inPhoto = (dir < 0 ? outline.left : outline.right)((v - midV) / e);
    const now = (base(dir * half * eyes.between, y)[0] - midU) * dir;
    const goal = inPhoto * (0.94 - 0.1 * ramp(0.9, 1.4, down)) * e; // the jaw line runs steeply: stay further inside
    return [u + dir * (goal - now) * ramp(0.45, 1, Math.min(edge, 1)), Math.min(v, 0.995), edge];
  };
  // where the photo's own eye line and unit are in picture fractions, and where its chin ends, so the sharp photo can stop there
  return { look, top, photoEyes: { v: midV, unit: e }, chin: outline.chin ?? AVERAGE_CHIN };
}
