// A face texture that can blink and talk: the photo texture is copied into a canvas and redrawn when something changes.
//
// What is drawn (all positions come from the landmark fractions the backend returns, never hard-coded pixel positions):
//   eyelids   skin-coloured shapes over each eye, coloured from the photo itself just above and below the eye
//   mouth     the lower face is shifted down a little (smoothly, strongest at the mouth) and the gap is filled with a dark
//             mouth interior with a hint of upper teeth and a tongue
// This is a cheap 2D trick, not facial animation: on a real face it will look cartoonish. See docs/SPEECH.md.
//
// The geometry (`faceLayout`), colour sampling and the "only redraw when it changed" rule are plain functions so they can
// be tested without a browser. `createFaceCanvas` needs a canvas, supplied by the caller.
import { faceKey } from './faceAnim.js';

/** Pixel layout of the features for a texture of `size` px, from landmark fractions. */
export function faceLayout(landmarks, size) {
  const S = size;
  const re = landmarks.right_eye, le = landmarks.left_eye;
  const eyeDist = Math.hypot((le[0] - re[0]) * S, (le[1] - re[1]) * S);
  const eyeR = { x: re[0] * S, y: re[1] * S }, eyeL = { x: le[0] * S, y: le[1] * S };
  const mc = landmarks.mouth ?? [(landmarks.mouth_left[0] + landmarks.mouth_right[0]) / 2, (landmarks.mouth_left[1] + landmarks.mouth_right[1]) / 2];
  const mouthW = landmarks.mouth_left && landmarks.mouth_right
    ? Math.hypot((landmarks.mouth_left[0] - landmarks.mouth_right[0]) * S, (landmarks.mouth_left[1] - landmarks.mouth_right[1]) * S)
    : 0.7 * eyeDist;
  const my = mc[1] * S;
  return {
    size: S,
    eyeDist,
    eyes: [eyeR, eyeL].map((e) => ({ x: e.x, y: e.y, rx: 0.27 * eyeDist, ry: 0.12 * eyeDist })),
    mouth: {
      x: mc[0] * S, y: my, width: mouthW,
      maxOpen: 0.3 * mouthW, // largest downward shift of the lower lip, px
      sigma: 0.85 * mouthW, // how far sideways the lower face follows the jaw
      band: 0.03 * mouthW, // the lip-line band that gets stretched to fill the gap
      bottom: Math.min(S - 1, my + 1.9 * mouthW), // below this the picture is untouched
    },
  };
}

/** How far the lower face at column x moves down (px) for an opening 0..1. */
export function jawShift(layout, x, open) {
  const m = layout.mouth;
  const d = (x - m.x) / m.sigma;
  return m.maxOpen * open * Math.exp(-0.5 * d * d);
}

/** Half width of the visible mouth gap in px for an opening and a width factor (round "oo" < 1 < wide "ee"). */
export function gapHalfWidth(layout, widthFactor = 1) {
  return 0.42 * layout.mouth.width * widthFactor;
}

/** Average colour of the opaque pixels in a (2r+1)^2 box. RGBA `data` of a size x size image. null if none are opaque. */
export function sampleSkin(data, size, cx, cy, r = 3) {
  let R = 0, G = 0, B = 0, n = 0;
  const x0 = Math.max(0, Math.round(cx - r)), x1 = Math.min(size - 1, Math.round(cx + r));
  const y0 = Math.max(0, Math.round(cy - r)), y1 = Math.min(size - 1, Math.round(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * size + x) * 4;
      const a = data[i + 3] / 255;
      if (a < 0.9) continue;
      R += data[i]; G += data[i + 1]; B += data[i + 2]; n++;
    }
  }
  return n ? [R / n, G / n, B / n] : null;
}

/** Eyelid colour for each eye: a blend of the skin just above (60%) and just below (40%) the eye. */
export function eyelidColors(data, layout) {
  return layout.eyes.map((e) => {
    const above = sampleSkin(data, layout.size, e.x, e.y - 0.17 * layout.eyeDist, Math.max(2, 0.03 * layout.eyeDist));
    const below = sampleSkin(data, layout.size, e.x, e.y + 0.22 * layout.eyeDist, Math.max(2, 0.03 * layout.eyeDist));
    const a = above ?? below ?? [200, 160, 140], b = below ?? above ?? a;
    return a.map((v, i) => v * 0.6 + b[i] * 0.4);
  });
}

// ---- colour correction: make the photo's overall skin colour match the avatar's skin tone ----
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
}

/**
 * Per-channel gains that move `source` (the patch's median skin colour) towards `target` (the avatar's skin tone).
 * strength 0 = untouched photo, 1 = the median becomes exactly the target. One gain per channel changes brightness and
 * tint together (a warm brownish photo becomes as light and as neutral as the body skin). Gains stay within 0.6..1.7.
 */
export function colorGains(source, target, strength = 1) {
  if (!source || !target) return [1, 1, 1];
  const s = Math.max(0, Math.min(1, strength));
  return source.map((v, i) => {
    const full = target[i] / Math.max(v, 1);
    return Math.max(0.6, Math.min(1.7, 1 + s * (full - 1)));
  });
}

/** Multiplies the RGB of RGBA pixel data in place (alpha untouched). */
export function applyGains(data, gains) {
  const [r, g, b] = gains;
  if (r === 1 && g === 1 && b === 1) return data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i] * r; data[i + 1] = data[i + 1] * g; data[i + 2] = data[i + 2] * b; // Uint8ClampedArray clamps
  }
  return data;
}

const rgb = (c, k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;

/** Draw one frame of the face. `base` is the photo texture image (or a canvas with it). */
export function paintFace(ctx, base, layout, state, lids) {
  const S = layout.size;
  const { blink = 0, open = 0, widthFactor = 1 } = state;
  ctx.clearRect(0, 0, S, S);
  ctx.drawImage(base, 0, 0, S, S);

  if (open > 0.02) {
    const m = layout.mouth;
    const y0 = Math.max(0, Math.round(m.y - m.band));
    const cw = 2;
    const xa = Math.max(0, Math.floor((m.x - 2.6 * m.sigma) / cw) * cw), xb = Math.min(S, Math.ceil((m.x + 2.6 * m.sigma) / cw) * cw);
    for (let x = xa; x < xb; x += cw) {
      const dy = jawShift(layout, x + cw / 2, open);
      if (dy < 0.3) continue;
      const bandH = 2 * m.band, bottom = Math.min(S, m.bottom);
      ctx.clearRect(x, y0, cw, bottom - y0);
      // the lip-line band is stretched to cover the gap; below it the face is squeezed so the chin stays where it was
      ctx.drawImage(base, x, y0, cw, bandH, x, y0, cw, bandH + dy);
      ctx.drawImage(base, x, y0 + bandH, cw, bottom - y0 - bandH, x, y0 + bandH + dy, cw, bottom - y0 - bandH - dy);
    }
    // the mouth itself
    const dyMid = m.maxOpen * open;
    const wi = gapHalfWidth(layout, widthFactor);
    const cx = m.x, cy = m.y + dyMid / 2, ry = dyMid / 2 + m.band;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, wi, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    g.addColorStop(0, '#1d0a0c'); g.addColorStop(1, '#3a1315');
    ctx.fillStyle = g;
    ctx.fillRect(cx - wi, cy - ry, 2 * wi, 2 * ry);
    if (open > 0.2) { // a hint of upper teeth
      ctx.fillStyle = '#e8e2d8';
      ctx.fillRect(cx - wi * 0.78, cy - ry, wi * 1.56, Math.min(ry * 0.8, ry * 0.5 + 0.2 * open * ry));
    }
    ctx.fillStyle = '#b4565c'; // tongue
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.85, wi * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(110,45,45,0.55)'; // lip edge
    ctx.lineWidth = Math.max(1.2, 0.02 * m.width);
    ctx.beginPath();
    ctx.ellipse(cx, cy, wi, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (blink > 0.02) {
    layout.eyes.forEach((e, i) => {
      const c = lids[i];
      const edge = e.y - e.ry + blink * 2 * e.ry; // lower edge of the lid
      ctx.save();
      ctx.shadowColor = rgb(c);
      ctx.shadowBlur = Math.max(1, 0.03 * layout.eyeDist);
      ctx.fillStyle = rgb(c);
      ctx.beginPath();
      const N = 18;
      for (let k = 0; k <= N; k++) { // along the top of the eye shape
        const x = e.x - e.rx + (2 * e.rx * k) / N;
        const u = (x - e.x) / e.rx;
        const y = e.y - e.ry * Math.sqrt(Math.max(0, 1 - u * u)) - 0.04 * e.ry;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      for (let k = N; k >= 0; k--) { // back along the lid edge (follows the eye outline once it has closed past it)
        const x = e.x - e.rx + (2 * e.rx * k) / N;
        const u = (x - e.x) / e.rx;
        const low = e.y + e.ry * Math.sqrt(Math.max(0, 1 - u * u));
        ctx.lineTo(x, Math.min(edge + 0.1 * e.ry * (1 - u * u), low));
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgb(c, 0.55); // lash line
      ctx.lineWidth = Math.max(1, 0.018 * layout.eyeDist) * (0.4 + 0.6 * blink);
      ctx.beginPath();
      for (let k = 0; k <= N; k++) {
        const x = e.x - e.rx * 0.9 + (1.8 * e.rx * k) / N;
        const u = (x - e.x) / e.rx;
        const y = Math.min(edge + 0.1 * e.ry * (1 - u * u), e.y + e.ry * Math.sqrt(Math.max(0, 1 - u * u)));
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    });
  }
}

/**
 * @param image the loaded photo texture image (HTMLImageElement / canvas), square
 * @param landmarks landmark fractions from the backend
 * @param makeCanvas () => canvas (document.createElement('canvas') in the browser)
 * @returns { canvas, layout, set(state) -> boolean redrawn, key, dispose }
 */
export function createFaceCanvas({ image, landmarks, makeCanvas, size = 512, gains = [1, 1, 1] }) {
  const canvas = makeCanvas();
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const layout = faceLayout(landmarks, size);
  ctx.drawImage(image, 0, 0, size, size);
  const original = ctx.getImageData(0, 0, size, size).data.slice(); // the photo as it came, so the correction can change later
  // `base` holds the (colour-corrected) photo that every frame is drawn from
  const base = makeCanvas();
  base.width = base.height = size;
  const bctx = base.getContext('2d', { willReadFrequently: true });
  const fc = { canvas, layout, lids: [], gains: [1, 1, 1] };
  let key = faceKey({});
  let last = { blink: 0, open: 0, widthFactor: 1 };

  function correct(g) {
    const px = bctx.createImageData(size, size);
    px.data.set(original);
    applyGains(px.data, g);
    bctx.putImageData(px, 0, 0);
    fc.gains = g;
    fc.lids = eyelidColors(px.data, layout); // lid colours come from the corrected skin
    paintFace(ctx, base, layout, last, fc.lids);
    key = faceKey(last);
  }
  correct(gains);
  return Object.assign(fc, {
    get key() { return key; },
    /** Redraws only if the quantised state differs from what is on the canvas. Returns true if it redrew. */
    set(state) {
      const k = faceKey(state);
      if (k === key) return false;
      key = k;
      last = { blink: 0, open: 0, widthFactor: 1, ...state };
      paintFace(ctx, base, layout, last, fc.lids);
      return true;
    },
    /** Change the colour correction (e.g. a new strength). The canvas is redrawn at once. */
    setGains(g) { correct(g); },
    dispose() { canvas.width = canvas.height = base.width = base.height = 0; },
  });
}
