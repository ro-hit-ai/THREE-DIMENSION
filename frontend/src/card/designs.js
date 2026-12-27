// The share card's designs, drawn on a plain canvas: nothing is loaded. Sizes are in pixels of the finished picture. docs/SHARE_CARD.md.
import { WARDROBE } from '../avatar/wardrobe.js';

export const SIZES = { post: { label: 'Post', width: 1080, height: 1350 }, story: { label: 'Story', width: 1080, height: 1920 }, square: { label: 'Square', width: 1080, height: 1080 } };
export const DESIGNS = [
  { id: 'cover', label: 'Cover', part: 'half' }, { id: 'card', label: 'Collector card', part: 'half' }, { id: 'polaroid', label: 'Polaroid', part: 'half' }, { id: 'sticker', label: 'Sticker', part: 'bust', width: 1024, height: 1024 },
];
export const COLOURS = ['#6a1f2c', '#1c1f2b', '#24493c', '#9a7433', '#2f5272', '#6b4fc4'];
const SANS = "Inter, 'Segoe UI', 'Noto Sans', system-ui, sans-serif", SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";
export const sizeOf = (design, size) => { const d = DESIGNS.find((x) => x.id === design); return d.width ? { width: d.width, height: d.height } : SIZES[size]; };

// ---- colours ----
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
const linear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const light = (h) => { const [r, g, b] = rgb(h).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** How well two colours can be told apart, 1..21. */
export const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** White or near-black, whichever reads better on it. */
export const inkOn = (h) => (contrast(h, '#ffffff') >= contrast(h, '#14161d') * 0.62 ? '#ffffff' : '#14161d');
const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`;

// ---- words ----
const labelOf = (k, v) => WARDROBE[k].find(([x]) => x === v)?.[1];
/** What is worn that is worth naming, at most three things. */
export function wearing(look = {}) {
  const out = [];
  for (const [k, plain] of [['hat', 'none'], ['layer', 'none'], ['eyewear', 'photo'], ['neckwear', 'none'], ['necklace', 'none'], ['earrings', 'none']]) if (look[k] && look[k] !== plain && look[k] !== 'none') out.push(k === 'eyewear' ? `${labelOf(k, look[k])} glasses` : labelOf(k, look[k]));
  return out.slice(0, 3);
}
/** The largest letters, up to `most`, at which the text is not wider than `width`. */
export function fit(g, text, font, width, most, least = 16) {
  g.font = font(most); const w = g.measureText(text).width;
  const size = w > width ? Math.max(least, Math.floor((most * width) / w)) : most;
  g.font = font(size); return size;
}
function words(g, text, x, y, width, line, lines) { // text broken into lines, centred
  const out = ['']; for (const w of text.split(' ')) { const t = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (g.measureText(t).width > width && out.at(-1)) out.push(w); else out[out.length - 1] = t; }
  out.slice(0, lines).forEach((t, i) => g.fillText(t, x, y + i * line)); return Math.min(out.length, lines);
}
const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const spot = (g, x, y, r, c, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, alpha(c, a)); f.addColorStop(1, alpha(c, 0)); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
const down = (g, y0, y1, stops) => { const f = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; };

/** The avatar with the top of its head (or hat, or hand) at `top` and its lower edge at `bottom` or below, in the middle of x. */
function put(g, shot, { x, top, bottom, width }) {
  const { canvas: c, box } = shot, tall = c.height - box.top, middle = c.width / 2 + ((box.left + box.right) / 2 - c.width / 2) * 0.85, half = Math.max(middle - box.left, box.right - middle); // an arm to one side: the body moves to the other
  let k = (bottom - top) / tall;
  if (width && 2 * half * k > width * 0.99) k = (width * 0.99) / (2 * half); // arms out wide
  g.drawImage(c, 0, box.top, c.width, tall, x - middle * k, bottom - tall * k, c.width * k, tall * k);
  return { k, top: bottom - tall * k };
}
/** How much of the avatar's height on the card a pet takes that sits; it is in front, so a little larger than life. */
const PET_TALL = { dog: 0.44, cat: 0.38, rabbit: 0.38, lion: 0.36, elephant: 0.4, whale: 0.3 };
/** One that swims in the air: so much of the avatar's height above its feet. */
const PET_UP = { whale: 0.5 };
/** Where the avatar's middle is with a pet beside it, in parts of the width. */
const ASIDE = 0.4;
/** The pet at the avatar's side: its feet below `bottom`, where the picture cuts the avatar as well. */
function beside(g, pet, { x, width, top, bottom }) {
  if (!pet) return;
  const { canvas: c, box } = pet, pw = box.right - box.left, ph = box.bottom - box.top, tall = (bottom - top) * PET_TALL[pet.animal], k = Math.min((tall * 1.16) / ph, (width * 0.5) / pw), at = Math.min(x + width * 0.29, x + width * 0.49 - (pw * k) / 2);
  g.drawImage(c, box.left, box.top, pw, ph, at - (pw * k) / 2, bottom - ph * k + tall * 0.16 - (PET_UP[pet.animal] ?? 0) * (bottom - top), pw * k, ph * k);
}
function mark(g, x, y, ink, a = 0.75) { g.save(); g.globalAlpha = a; g.fillStyle = ink; g.font = `600 24px ${SANS}`; g.textAlign = 'center'; g.fillText('Made with Avatar Studio', x, y); g.restore(); }

// ---- the designs: (g, w, h, { shot, pet, name, line, colour, look, scene }); pet: takePetShot, or null ----
function cover(g, w, h, { shot, pet, name, line, colour }) {
  const deep = mix(colour, '#0b0c12', 0.55), ink = inkOn(colour), title = (name || 'Hello').toUpperCase(), font = (s) => `900 ${s}px ${SANS}`;
  g.fillStyle = down(g, 0, h, [[0, mix(colour, '#ffffff', 0.08)], [0.55, colour], [1, deep]]); g.fillRect(0, 0, w, h);
  spot(g, w / 2, h * 0.46, w * 0.75, mix(colour, '#ffffff', 0.55), 0.6);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = ink;
  const size = fit(g, title, font, w - 84, h * 0.3), up = Math.max(h * 0.06, w * 0.06), base = up + size * 0.73;
  g.save(); // short names are pulled tall, as on a magazine
  const tall = Math.min(1.7, Math.max(1, (h * 0.2) / (size * 0.73))), low = up + size * 0.73 * tall;
  g.translate(w / 2, low); g.scale(1, tall); g.fillText(title, 0, 0); g.restore();
  put(g, shot, { x: w * (pet ? ASIDE : 0.5), top: up + (low - up) * 0.52, bottom: h, width: w * (pet ? 0.86 : 1) }); beside(g, pet, { x: w / 2, width: w, top: up + (low - up) * 0.52, bottom: line ? h * 0.93 : h });
  if (line) {
    g.fillStyle = down(g, h * 0.74, h, [[0, alpha(deep, 0)], [0.5, alpha(deep, 0.78)], [1, alpha(deep, 0.96)]]); g.fillRect(0, h * 0.74, w, h * 0.26);
    g.fillStyle = '#ffffff'; const s = Math.round(w * 0.05); g.font = `600 ${s}px ${SANS}`; const two = g.measureText(line).width > w - 160; words(g, line, w / 2, h - 96 - (two ? s * 1.25 : 0), w - 160, s * 1.25, 2);
  } else { g.fillStyle = down(g, h * 0.86, h, [[0, alpha(deep, 0)], [1, alpha(deep, 0.9)]]); g.fillRect(0, h * 0.86, w, h * 0.14); }
  mark(g, w / 2, h - 38, '#ffffff'); return base;
}

function card(g, w, h, { shot, pet, name, line, colour, look }) {
  const dark = mix(colour, '#0b0c12', 0.78), pale = mix(colour, '#ffffff', 0.62), m = Math.round(w * 0.05), top = h > w * 1.6 ? h * 0.1 : m, x = m, cw = w - 2 * m, ch = h - 2 * top - (h > w * 1.6 ? 0 : 26), r = 56;
  g.fillStyle = down(g, 0, h, [[0, mix(dark, '#ffffff', 0.05)], [1, '#0b0c12']]); g.fillRect(0, 0, w, h); spot(g, w / 2, h * 0.4, w * 0.9, colour, 0.5);
  const foil = g.createLinearGradient(x, top, x + cw, top + ch); [[0, pale], [0.2, colour], [0.38, '#ffffff'], [0.5, pale], [0.68, mix(colour, '#0b0c12', 0.2)], [0.85, pale], [1, colour]].forEach(([at, c]) => foil.addColorStop(at, c));
  g.save(); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 60; g.shadowOffsetY = 22; g.fillStyle = foil; round(g, x, top, cw, ch, r); g.fill(); g.restore();
  const b = 20, ix = x + b, iy = top + b, iw = cw - 2 * b, ih = ch - 2 * b, items = wearing(look), foot = Math.round(Math.min(ih * 0.32, 134 + (line ? 58 : 0) + (items.length ? 88 : 0)));
  g.save(); round(g, ix, iy, iw, ih, r - b + 6); g.clip();
  g.fillStyle = down(g, iy, iy + ih, [[0, mix(colour, '#ffffff', 0.2)], [0.75, mix(colour, '#0b0c12', 0.35)], [1, dark]]); g.fillRect(ix, iy, iw, ih);
  g.fillStyle = alpha('#ffffff', 0.1); const cx = w / 2, cy = iy + (ih - foot) * 0.5; // rays from behind the head
  for (let i = 0; i < 24; i += 2) { const a = (i / 24) * 2 * Math.PI, d = Math.PI / 24, R = 2 * h; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - d) * R, cy + Math.sin(a - d) * R); g.lineTo(cx + Math.cos(a + d) * R, cy + Math.sin(a + d) * R); g.fill(); }
  spot(g, cx, cy, iw * 0.55, '#ffffff', 0.35);
  put(g, shot, { x: pet ? ix + iw * ASIDE : cx, top: iy + ih * 0.05, bottom: iy + ih - foot + 8, width: iw * (pet ? 0.86 : 1) }); beside(g, pet, { x: cx, width: iw, top: iy + ih * 0.05, bottom: iy + ih - foot + 8 });
  const fy = iy + ih - foot; g.fillStyle = dark; g.fillRect(ix, fy, iw, foot); g.fillStyle = foil; g.fillRect(ix, fy, iw, 8);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffff'; const s = fit(g, name || 'Avatar', (v) => `800 ${v}px ${SANS}`, iw - 80, 84); let y = fy + 36 + s * 0.8; g.fillText(name || 'Avatar', ix + 40, y);
  if (line) { y += 58; g.fillStyle = pale; fit(g, line, (v) => `500 ${v}px ${SANS}`, iw - 80, 38, 20); g.fillText(line, ix + 40, y); }
  let at = ix + 40; y += 30; g.font = `600 30px ${SANS}`;
  for (const t of items) { const tw = g.measureText(t).width + 44; if (at + tw > ix + iw - 30) break; g.fillStyle = alpha('#ffffff', 0.14); round(g, at, y, tw, 54, 27); g.fill(); g.fillStyle = '#ffffff'; g.fillText(t, at + 22, y + 37); at += tw + 14; }
  g.restore(); mark(g, w / 2, h - (h > w * 1.6 ? top * 0.45 : 18), '#ffffff', 0.7);
}

function polaroid(g, w, h, { shot, pet, name, line, colour, scene }) {
  g.fillStyle = down(g, 0, h, [[0, mix(colour, '#ffffff', 0.72)], [1, mix(colour, '#ffffff', 0.45)]]); g.fillRect(0, 0, w, h);
  const pw = Math.min(w * 0.82, h * 0.7), foot = pw * 0.24, b = pw * 0.055, ph = Math.min(h * 0.86, pw * 0.98 + foot + b), iw = pw - 2 * b, ih = ph - foot - b;
  g.save(); g.translate(w / 2, h / 2 - 12); g.rotate(-0.045);
  g.save(); g.shadowColor = 'rgba(20,16,40,0.38)'; g.shadowBlur = 70; g.shadowOffsetY = 26; g.fillStyle = '#fdfcf8'; round(g, -pw / 2, -ph / 2, pw, ph, 10); g.fill(); g.restore();
  g.save(); g.beginPath(); g.rect(-iw / 2, -ph / 2 + b, iw, ih); g.clip();
  if (scene) { const k = Math.max(iw / scene.width, ih / scene.height); g.drawImage(scene, (-scene.width * k) / 2, -ph / 2 + b + ih - scene.height * k, scene.width * k, scene.height * k); }
  else { g.fillStyle = down(g, -ph / 2, -ph / 2 + ih, [[0, mix(colour, '#ffffff', 0.25)], [1, mix(colour, '#0b0c12', 0.35)]]); g.fillRect(-iw / 2, -ph / 2 + b, iw, ih); spot(g, 0, -ph / 2 + ih * 0.45, iw * 0.7, '#ffffff', 0.45); }
  put(g, shot, { x: pet ? iw * (ASIDE - 0.5) : 0, top: -ph / 2 + b + ih * 0.09, bottom: -ph / 2 + b + ih + 2, width: iw * (pet ? 0.86 : 1) }); beside(g, pet, { x: 0, width: iw, top: -ph / 2 + b + ih * 0.09, bottom: -ph / 2 + b + ih + 2 });
  const shine = g.createLinearGradient(-iw / 2, -ph / 2, iw / 2, ih / 2); shine.addColorStop(0, 'rgba(255,255,255,0.16)'); shine.addColorStop(0.45, 'rgba(255,255,255,0)'); g.fillStyle = shine; g.fillRect(-iw / 2, -ph / 2, iw, ih + b); g.restore();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#2a2733'; const y = ph / 2 - foot, t = name || 'A good day', s = fit(g, t, (v) => `italic 700 ${v}px ${SERIF}`, iw, foot * (line ? 0.38 : 0.44)); g.fillText(t, 0, y + foot * (line ? 0.46 : 0.62));
  if (line) { g.fillStyle = '#6a6577'; fit(g, line, (v) => `italic 400 ${v}px ${SERIF}`, iw, Math.min(s, foot * 0.2)); g.fillText(line, 0, y + foot * 0.78); }
  g.restore(); mark(g, w / 2, h - 34, mix(colour, '#0b0c12', 0.7), 0.8);
}

function sticker(g, w, h, { shot, pet, name, colour }) { // nothing behind it: for chats
  const layer = Object.assign(document.createElement('canvas'), { width: w, height: h }), l = layer.getContext('2d'), low = name ? h * 0.86 : h * 0.95;
  l.save(); round(l, 0, 0, w, low, [0, 0, 90, 90]); l.clip(); put(l, shot, { x: w * (pet ? ASIDE : 0.5), top: h * 0.05, bottom: low, width: w * (pet ? 0.7 : 0.8) }); beside(l, pet, { x: w / 2, width: w * 0.84, top: h * 0.05, bottom: low }); l.restore();
  if (name) { l.textAlign = 'center'; l.textBaseline = 'middle'; const s = fit(l, name, (v) => `900 ${v}px ${SANS}`, w * 0.72, 104), tw = l.measureText(name).width + 90, ph = s * 1.45; l.fillStyle = colour; round(l, (w - tw) / 2, h * 0.965 - ph, tw, ph, ph / 2); l.fill(); l.fillStyle = inkOn(colour); l.fillText(name, w / 2, h * 0.965 - ph / 2 + s * 0.05); }
  const line = Object.assign(document.createElement('canvas'), { width: w, height: h }), o = line.getContext('2d'); o.drawImage(layer, 0, 0); o.globalCompositeOperation = 'source-in'; o.fillStyle = '#ffffff'; o.fillRect(0, 0, w, h);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 10; for (let i = 0; i < 40; i++) { const a = (i / 40) * 2 * Math.PI; g.drawImage(line, Math.cos(a) * 15, Math.sin(a) * 15); if (i === 0) g.shadowBlur = 0; } g.restore();
  g.drawImage(layer, 0, 0);
}

const DRAW = { cover, card, polaroid, sticker };
/** Draws the finished card on a canvas of its own size. */
export function drawCard(canvas, design, size, what) {
  const { width, height } = sizeOf(design, size);
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high';
  DRAW[design](g, width, height, what);
}
