// A made-up face drawn with canvas code, standing in for a photo. No real person, no image file.
// Framed like the app's real face crops (backend/app/texture.py): eyes 42% down, picture side = 2.9 x eye distance.
import { LANDMARK_NAMES } from '../avatar/warp.js';

/** Where the five points are in the picture, as fractions (the person's right eye is on the left of the picture). */
export const TEST_FACE_LANDMARKS = {
  right_eye: [0.328, 0.42], left_eye: [0.672, 0.42], nose: [0.5, 0.625], mouth_right: [0.365, 0.79], mouth_left: [0.635, 0.79],
};

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function drawTestFace(size = 1024, { grid = false } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  const S = (v) => v * size;
  const L = TEST_FACE_LANDMARKS;
  const blob = (x, y, rx, ry, color, inner = 0) => {
    g.save(); g.translate(S(x), S(y)); g.scale(S(rx), S(ry));
    const r = g.createRadialGradient(0, 0, inner, 0, 0, 1);
    r.addColorStop(0, color); r.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  // a strong backdrop colour on purpose: if any of it reaches the head, the mask is wrong
  g.fillStyle = '#2f7f6c'; g.fillRect(0, 0, size, size);
  g.fillStyle = '#2a1d16'; g.beginPath(); g.ellipse(S(0.5), S(0.42), S(0.47), S(0.52), 0, 0, 7); g.fill(); // hair
  g.fillStyle = '#b97f5c'; g.beginPath(); g.ellipse(S(0.5), S(0.52), S(0.395), S(0.5), 0, 0, 7); g.fill(); // skin
  g.save(); g.clip();
  // light from one side, as most photos have
  const side = g.createLinearGradient(S(0.1), 0, S(0.9), 0);
  side.addColorStop(0, 'rgba(255,214,176,0.38)'); side.addColorStop(0.5, 'rgba(255,214,176,0.08)'); side.addColorStop(1, 'rgba(60,24,12,0.40)');
  g.fillStyle = side; g.fillRect(0, 0, size, size);
  blob(0.5, 0.2, 0.3, 0.16, 'rgba(255,226,196,0.30)');
  for (const x of [0.26, 0.74]) blob(x, 0.62, 0.15, 0.12, 'rgba(196,86,66,0.35)');
  for (const x of [0.328, 0.672]) blob(x, 0.42, 0.15, 0.09, 'rgba(74,36,24,0.42)');
  blob(0.5, 0.94, 0.2, 0.1, 'rgba(255,220,190,0.22)');
  const r = rng(7);
  for (let i = 0; i < 6000; i++) { // pores and freckles
    g.fillStyle = r() > 0.5 ? 'rgba(80,36,20,0.07)' : 'rgba(255,225,200,0.07)';
    g.fillRect(S(r()), S(r()), S(0.003), S(0.003));
  }
  g.restore();
  for (const [ex, ey] of [L.right_eye, L.left_eye]) { // open eyes and brows
    g.save(); g.beginPath();
    g.moveTo(S(ex - 0.078), S(ey + 0.006));
    g.quadraticCurveTo(S(ex), S(ey - 0.062), S(ex + 0.078), S(ey + 0.002));
    g.quadraticCurveTo(S(ex), S(ey + 0.045), S(ex - 0.078), S(ey + 0.006));
    g.fillStyle = '#ece4dc'; g.fill(); g.clip();
    g.fillStyle = '#3d6b4f'; g.beginPath(); g.arc(S(ex), S(ey - 0.006), S(0.031), 0, 7); g.fill();
    g.fillStyle = '#0d0a09'; g.beginPath(); g.arc(S(ex), S(ey - 0.006), S(0.014), 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(S(ex - 0.01), S(ey - 0.016), S(0.006), 0, 7); g.fill();
    g.restore();
    g.strokeStyle = '#24140e'; g.lineCap = 'round'; g.lineWidth = S(0.009); g.beginPath();
    g.moveTo(S(ex - 0.078), S(ey + 0.006)); g.quadraticCurveTo(S(ex), S(ey - 0.062), S(ex + 0.078), S(ey + 0.002)); g.stroke();
    const out = ex < 0.5 ? -1 : 1;
    g.strokeStyle = '#2b1a12'; g.lineWidth = S(0.026); g.beginPath();
    g.moveTo(S(ex - out * 0.075), S(ey - 0.088)); g.quadraticCurveTo(S(ex + out * 0.03), S(ey - 0.135), S(ex + out * 0.1), S(ey - 0.083)); g.stroke();
  }
  // nose: a lit ridge, a shaded side, nostrils
  blob(0.535, 0.54, 0.045, 0.13, 'rgba(70,32,20,0.34)');
  blob(0.49, 0.52, 0.022, 0.13, 'rgba(255,228,200,0.40)');
  blob(0.5, L.nose[1], 0.05, 0.035, 'rgba(255,222,196,0.45)');
  for (const x of [0.467, 0.533]) blob(x, 0.653, 0.022, 0.012, 'rgba(40,14,10,0.9)', 0.2);
  // lips
  const [mr, ml] = [L.mouth_right, L.mouth_left];
  g.fillStyle = '#8e3f3a'; g.beginPath(); g.moveTo(S(mr[0]), S(mr[1]));
  g.bezierCurveTo(S(0.43), S(0.745), S(0.47), S(0.745), S(0.5), S(0.757));
  g.bezierCurveTo(S(0.53), S(0.745), S(0.57), S(0.745), S(ml[0]), S(ml[1]));
  g.bezierCurveTo(S(0.57), S(0.85), S(0.43), S(0.85), S(mr[0]), S(mr[1])); g.fill();
  blob(0.5, 0.818, 0.07, 0.014, 'rgba(255,190,176,0.5)');
  g.strokeStyle = '#3f1613'; g.lineWidth = S(0.007); g.beginPath(); g.moveTo(S(mr[0]), S(mr[1]));
  g.quadraticCurveTo(S(0.5), S(0.8), S(ml[0]), S(ml[1])); g.stroke();

  if (grid) { // a ruler: squares show where the projection stretches
    g.lineWidth = S(0.0025);
    for (let i = 0; i <= 20; i++) {
      g.strokeStyle = i % 5 ? 'rgba(0,40,255,0.55)' : 'rgba(255,0,0,0.9)';
      g.beginPath(); g.moveTo(S(i / 20), 0); g.lineTo(S(i / 20), size); g.moveTo(0, S(i / 20)); g.lineTo(size, S(i / 20)); g.stroke();
    }
    g.fillStyle = '#00e5ff';
    for (const n of LANDMARK_NAMES) { g.beginPath(); g.arc(S(L[n][0]), S(L[n][1]), S(0.011), 0, 7); g.fill(); }
  }
  return c;
}
