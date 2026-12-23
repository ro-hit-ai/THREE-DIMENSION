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

/**
 * A second made-up face with what makes real photos hard: thick dark brows, moustache and stubble, brown eyes, a nose and
 * mouth in other places than the model's, a bright white and teal background close to the cheeks, and a low dark fringe and hair at the temples.
 */
export const HARD_FACE_LANDMARKS = { right_eye: [0.328, 0.42], left_eye: [0.672, 0.42], nose: [0.495, 0.632], mouth_right: [0.345, 0.765], mouth_left: [0.652, 0.768] };
export function drawHardFace(size = 1024, { hairline = 0.21, beard = false } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.scale(size, size);
  const oval = (x, y, rx, ry, color, blur = 0) => { g.filter = blur ? `blur(${blur * size}px)` : 'none'; g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.filter = 'none'; };
  g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, 1, 1);
  g.fillStyle = '#3aa796'; g.fillRect(0, 0.36, 1, 0.03); g.fillRect(0.9, 0.5, 0.04, 0.4);
  oval(0.5, 0.12, 0.42, 0.3, '#17110f');
  g.save();
  g.beginPath(); g.moveTo(0.15, 0.3); g.bezierCurveTo(0.14, 0.75, 0.24, 1.03, 0.5, 1.04); g.bezierCurveTo(0.76, 1.03, 0.86, 0.75, 0.85, 0.3); g.bezierCurveTo(0.8, 0.02, 0.2, 0.02, 0.15, 0.3); g.closePath();
  g.fillStyle = '#c98d66'; g.fill(); g.clip();
  oval(0.85, 0.55, 0.2, 0.5, 'rgba(90,45,25,0.35)', 0.05); oval(0.3, 0.6, 0.12, 0.12, 'rgba(255,205,170,0.35)', 0.04);
  oval(0.5, hairline - 0.15, 0.4, 0.15, '#17110f', 0.008);
  if (beard) { g.filter = `blur(${0.02 * size}px)`; g.strokeStyle = 'rgba(30,20,16,0.85)'; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0.15, 0.5); g.bezierCurveTo(0.17, 0.8, 0.28, 1.0, 0.5, 1.0); g.bezierCurveTo(0.72, 1.0, 0.83, 0.8, 0.85, 0.5); g.stroke(); g.filter = 'none'; }
  for (const x of [0.15, 0.85]) oval(x, 0.22, 0.055, 0.2, '#17110f', 0.006); // hair at the temples
  for (const x of [0.328, 0.672]) oval(x, 0.42, 0.12, 0.07, 'rgba(95,50,32,0.5)', 0.02);
  oval(0.5, 1.0, 0.27, 0.16, 'rgba(50,30,24,0.45)', 0.03);
  oval(0.545, 0.55, 0.03, 0.1, 'rgba(95,50,32,0.5)', 0.02); oval(0.49, 0.54, 0.018, 0.1, 'rgba(255,215,180,0.45)', 0.012);
  oval(0.495, 0.632, 0.05, 0.03, 'rgba(255,205,170,0.4)', 0.015);
  for (const x of [0.46, 0.53]) oval(x, 0.665, 0.016, 0.008, '#3a1c14', 0.003);
  oval(0.498, 0.715, 0.135, 0.022, '#2a1a15', 0.009); // moustache
  for (const s of [-1, 1]) oval(0.498 + s * 0.14, 0.745, 0.02, 0.03, '#2a1a15', 0.009);
  oval(0.498, 0.775, 0.125, 0.036, '#a9645a', 0.004);
  g.strokeStyle = '#55251f'; g.lineWidth = 0.006; g.beginPath(); g.moveTo(0.36, 0.766); g.quadraticCurveTo(0.498, 0.778, 0.64, 0.767); g.stroke();
  for (const s of [-1, 1]) {
    const x = 0.5 + s * 0.172;
    g.save(); g.beginPath(); g.moveTo(x - 0.075, 0.428); g.quadraticCurveTo(x, 0.372, x + 0.075, 0.426); g.quadraticCurveTo(x, 0.458, x - 0.075, 0.428); g.closePath();
    g.fillStyle = '#e9ded4'; g.fill(); g.clip(); oval(x, 0.415, 0.031, 0.031, '#4a2a18'); oval(x, 0.415, 0.014, 0.014, '#0c0807'); oval(x - 0.009, 0.406, 0.005, 0.005, '#fff'); g.restore();
    g.strokeStyle = '#24130d'; g.lineWidth = 0.008; g.beginPath(); g.moveTo(x - 0.075, 0.428); g.quadraticCurveTo(x, 0.372, x + 0.075, 0.426); g.stroke();
    g.filter = `blur(${0.004 * size}px)`; g.strokeStyle = '#1c120e'; g.lineCap = 'round'; g.lineWidth = 0.036; g.beginPath(); g.moveTo(x - s * 0.085, 0.335); g.quadraticCurveTo(x + s * 0.03, 0.292, x + s * 0.125, 0.335); g.stroke(); g.filter = 'none';
  }
  g.restore();
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

/**
 * A made-up woman's face (drawn with canvas code, not a photo of anyone): thin arched brows, darker lashes, coloured lips, no beard or stubble,
 * a soft narrow jaw, a parting in the middle and long hair that falls on both sides of the face past the chin, in front of a plain wall.
 */
export const WOMAN_FACE_LANDMARKS = { right_eye: [0.328, 0.42], left_eye: [0.672, 0.42], nose: [0.5, 0.628], mouth_right: [0.372, 0.778], mouth_left: [0.628, 0.778] };
export function drawWomanFace(size = 1024, { hair = '#2a1a14', skin = '#d9a27f' } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.scale(size, size);
  const oval = (x, y, rx, ry, color, blur = 0) => { g.filter = blur ? `blur(${blur * size}px)` : 'none'; g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.filter = 'none'; };
  g.fillStyle = '#d8dde3'; g.fillRect(0, 0, 1, 1);
  // hair behind the face: from the parting over the head and down both sides past the chin
  g.fillStyle = hair; g.beginPath(); g.moveTo(0.5, 0.02); g.bezierCurveTo(0.1, 0.02, 0.06, 0.35, 0.07, 0.65); g.lineTo(0.05, 1); g.lineTo(0.95, 1); g.lineTo(0.93, 0.65); g.bezierCurveTo(0.94, 0.35, 0.9, 0.02, 0.5, 0.02); g.fill();
  g.save();
  g.beginPath(); g.moveTo(0.17, 0.3); g.bezierCurveTo(0.16, 0.72, 0.3, 0.98, 0.5, 0.99); g.bezierCurveTo(0.7, 0.98, 0.84, 0.72, 0.83, 0.3); g.bezierCurveTo(0.78, 0.04, 0.22, 0.04, 0.17, 0.3); g.closePath();
  g.fillStyle = skin; g.fill(); g.clip();
  oval(0.82, 0.55, 0.18, 0.5, 'rgba(110,55,35,0.25)', 0.05); oval(0.3, 0.55, 0.12, 0.12, 'rgba(255,215,190,0.3)', 0.04);
  for (const x of [0.29, 0.71]) oval(x, 0.64, 0.09, 0.06, 'rgba(225,120,110,0.28)', 0.03); // a little colour on the cheeks
  // the parting: hair comes down over the forehead's corners
  g.fillStyle = hair; g.beginPath(); g.moveTo(0.5, 0.06); g.bezierCurveTo(0.36, 0.1, 0.22, 0.16, 0.17, 0.42); g.lineTo(0.1, 0.42); g.lineTo(0.1, 0.05); g.fill();
  g.beginPath(); g.moveTo(0.5, 0.06); g.bezierCurveTo(0.64, 0.1, 0.78, 0.16, 0.83, 0.42); g.lineTo(0.9, 0.42); g.lineTo(0.9, 0.05); g.fill();
  for (const x of [0.328, 0.672]) oval(x, 0.425, 0.11, 0.06, 'rgba(120,70,60,0.35)', 0.02);
  oval(0.538, 0.55, 0.025, 0.09, 'rgba(120,65,45,0.4)', 0.02); oval(0.49, 0.54, 0.015, 0.09, 'rgba(255,225,200,0.45)', 0.012);
  oval(0.5, 0.628, 0.04, 0.025, 'rgba(255,215,190,0.4)', 0.012);
  for (const x of [0.47, 0.53]) oval(x, 0.656, 0.013, 0.007, '#4a241a', 0.003);
  // lips: fuller, with colour
  g.fillStyle = '#b25a5c'; g.beginPath(); g.moveTo(0.372, 0.778);
  g.bezierCurveTo(0.43, 0.742, 0.47, 0.742, 0.5, 0.754); g.bezierCurveTo(0.53, 0.742, 0.57, 0.742, 0.628, 0.778);
  g.bezierCurveTo(0.58, 0.835, 0.42, 0.835, 0.372, 0.778); g.fill();
  oval(0.5, 0.802, 0.06, 0.012, 'rgba(255,200,190,0.45)', 0.004);
  g.strokeStyle = '#5e2426'; g.lineWidth = 0.005; g.beginPath(); g.moveTo(0.372, 0.778); g.quadraticCurveTo(0.5, 0.788, 0.628, 0.778); g.stroke();
  for (const s of [-1, 1]) {
    const x = 0.5 + s * 0.172;
    g.save(); g.beginPath(); g.moveTo(x - 0.072, 0.428); g.quadraticCurveTo(x, 0.37, x + 0.072, 0.424); g.quadraticCurveTo(x, 0.457, x - 0.072, 0.428); g.closePath();
    g.fillStyle = '#ece3da'; g.fill(); g.clip(); oval(x, 0.414, 0.03, 0.03, '#5a3a22'); oval(x, 0.414, 0.013, 0.013, '#0c0807'); oval(x - 0.009, 0.405, 0.005, 0.005, '#fff'); g.restore();
    g.strokeStyle = '#120a08'; g.lineWidth = 0.011; g.beginPath(); g.moveTo(x - 0.075, 0.43); g.quadraticCurveTo(x, 0.368, x + 0.078, 0.424); g.stroke(); // lashes on the upper lid
    g.strokeStyle = '#2a1812'; g.lineCap = 'round'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(x - s * 0.07, 0.338); g.quadraticCurveTo(x + s * 0.035, 0.298, x + s * 0.11, 0.33); g.stroke(); // a thin arched brow
  }
  g.restore();
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
