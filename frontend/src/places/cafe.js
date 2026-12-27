// The café: a corner room with a counter, tables, plants and tall windows on the street, at dusk, under lamps of copper. In the evening
// (the Candlelight of a date) the town is dark, the lamps are low and every table has a candle.
import * as THREE from 'three';
import { createKit, fade, grain, paint, pipe, seeded, shine, soft } from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRASS, boards, candle, cushion, globe, plant, stoneTable, velvetChair, wineGlass } from './things.js';

const X = 5, BACK = -4.3, FRONT = 5, H = 3.3; // the room: from -X to X, from BACK to FRONT, H high

/** The street, out of focus as behind a portrait. night: the Candlelight; else dusk, with the last light over the roofs. */
const street = (night) => (g, w, h, r) => {
  g.fillStyle = fade(g, 0, 0, 0, h, night ? [[0, '#0f1734'], [0.6, '#33284d'], [1, '#4f3349']] : [[0, '#2f3d68'], [0.3, '#6d5a7c'], [0.55, '#c98268'], [0.72, '#eeb27c'], [1, '#8a5a55']]); g.fillRect(0, 0, w, h);
  for (const [n, top, colour] of [[9, 0.3, night ? '#1e1c38' : '#6b5570'], [7, 0.42, night ? '#171529' : '#3b3047']]) for (let i = 0; i < n; i++) { const wide = (w / n) * (0.75 + 0.5 * r()), x = (i / n) * w, y = h * (top + 0.24 * r()); g.fillStyle = colour; g.fillRect(x, y, wide, h); if (r() < 0.5) g.fillRect(x + wide * 0.2, y - h * 0.05, wide * 0.3, h * 0.06); }
  g.fillStyle = fade(g, 0, h * 0.8, 0, h, [[0, night ? '#1c1626' : '#4a3540'], [1, night ? '#120e1c' : '#2c2029']]); g.fillRect(0, h * 0.84, w, h);
  for (let i = 0; i < 26; i++) soft(g, r() * w, h * (0.45 + 0.3 * r()), 8 + 12 * r(), '255,190,120', 0.5); // windows over there
  for (let i = 0; i < 9; i++) { g.save(); g.translate((i + 0.2 + 0.6 * r()) * (w / 9), h * 0.79); g.scale(2.6, 1); soft(g, 0, 0, 18, '255,182,104', night ? 0.6 : 0.8); g.restore(); } // the shops
  const small = Object.assign(document.createElement('canvas'), { width: w / 9, height: h / 9 }); const q = small.getContext('2d'); g.imageSmoothingQuality = q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, 0, 0, w / 9, h / 9); g.drawImage(small, 0, 0, w, h);
  for (const [x, y] of [[-13, 0], [13, 0], [0, -11], [0, 11], [-8, -7], [8, 7], [8, -7], [-8, 7]]) { g.globalAlpha = 0.3; g.drawImage(small, x, y, w, h); } g.globalAlpha = 1;
  for (let i = 0; i < 46; i++) { const x = r() * w, y = h * (0.52 + 0.34 * r()), q = 3 + 7 * r(); g.fillStyle = `rgba(${['255,206,140', '255,168,104', '240,120,104', '255,232,196'][i % 4]},${0.14 + 0.26 * r()})`; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); } // lamps far off, as discs
};
const bricks = (evening) => (g, w, h, r) => {
  g.fillStyle = evening ? '#cdbba6' : '#4f3d3b'; g.fillRect(0, 0, w, h);
  const bw = w / 40, bh = h / 44;
  for (let j = 0; j < 44; j++) for (let i = -1; i < 41; i++) { g.fillStyle = evening ? `hsl(${13 + 8 * r()},${34 + 12 * r()}%,${41 + 13 * r()}%)` : `hsl(${8 + 10 * r()},${15 + 7 * r()}%,${30 + 7 * r()}%)`; g.fillRect((i + (j % 2) / 2) * bw + 1.5, j * bh + 1.5, bw - 3, bh - 3); }
  grain(g, w, h, r, 16000, 0.14, 0.12, 3);
};
const plaster = (top, low) => (g, w, h, r) => { // painted wall, panelled up to one metre
  g.fillStyle = top; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) soft(g, r() * w, r() * h, 60 + 120 * r(), i % 2 ? '0,0,0' : '255,255,255', 0.03);
  const y = h * (1 - 1.05 / H); g.fillStyle = low; g.fillRect(0, y, w, h); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y, w, 4); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y + 12, w, 4);
  const n = 12; for (let i = 0; i < n; i++) { const x = (i + 0.13) * (w / n), wide = (w / n) * 0.74; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 4; g.strokeRect(x, y + 34, wide, h - y - 66); g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 2; g.strokeRect(x + 4, y + 38, wide - 8, h - y - 74); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 22, w, 22);
};
function menu(g, w, h, r) {
  g.fillStyle = '#211d20'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) soft(g, r() * w, r() * h, 50 + 60 * r(), '255,255,255', 0.02);
  g.fillStyle = '#f5ecd9'; g.textAlign = 'center'; g.font = `italic 700 ${h * 0.13}px Georgia, serif`; g.fillText('Today', w / 2, h * 0.17); g.fillStyle = '#e6b566'; g.fillRect(w * 0.3, h * 0.215, w * 0.4, 3);
  g.font = `${h * 0.066}px Georgia, serif`;
  [['Espresso', '2.20'], ['Cappuccino', '3.10'], ['Flat white', '3.40'], ['Masala chai', '2.90'], ['Hot chocolate', '3.50'], ['Lemon cake', '3.80'], ['Croissant', '2.40']].forEach(([a, b], i) => { const y = h * (0.32 + 0.092 * i); g.fillStyle = '#efe7d6'; g.textAlign = 'left'; g.fillText(a, w * 0.1, y); g.textAlign = 'right'; g.fillStyle = '#e6b566'; g.fillText(b, w * 0.9, y); });
}

/** The board on the left half, four pictures on the right: quiet landscapes and leaves. */
function framed(g, w, h, r) {
  g.save(); g.beginPath(); g.rect(0, 0, w / 2, h); g.clip(); menu(g, w / 2, h, r); g.restore();
  const pw = w / 4, ph = h / 2;
  [['#e6d9c3', '#b98d4e', '#6d2636', '#2c2733'], ['#d8cbb8', '#8a5a4a', '#3d4a45', '#241f2b'], ['#e9dfce', '#6d2636', '#b98d4e', '#4a2430'], ['#cfc2b2', '#54606a', '#b98d4e', '#262232']].forEach((c, i) => {
    g.save(); g.translate(w / 2 + (i % 2) * pw, Math.floor(i / 2) * ph); g.beginPath(); g.rect(0, 0, pw, ph); g.clip(); g.fillStyle = '#efe7da'; g.fillRect(0, 0, pw, ph); g.beginPath(); g.rect(24, 26, pw - 48, ph - 52); g.clip(); g.fillStyle = c[0]; g.fillRect(0, 0, pw, ph);
    if (i % 2) for (let k = 0; k < 3; k++) { g.fillStyle = c[k + 1]; g.beginPath(); g.moveTo(0, ph); for (let x = 0; x <= pw; x += 8) g.lineTo(x, ph * (0.46 + 0.15 * k) + 16 * Math.sin(x * 0.022 + k * 2 + i) + 6 * Math.sin(x * 0.06 + k)); g.lineTo(pw, ph); g.fill(); } // hills
    else { g.strokeStyle = c[1]; g.lineWidth = 3; g.beginPath(); g.moveTo(pw / 2, ph * 0.86); g.quadraticCurveTo(pw * 0.44, ph * 0.5, pw * 0.56, ph * 0.18); g.stroke(); for (let k = 0; k < 9; k++) { const t = k / 9, x = pw * (0.47 + 0.08 * t), y = ph * (0.78 - 0.58 * t); g.fillStyle = c[1 + (k % 3)]; g.beginPath(); g.ellipse(x + (k % 2 ? 26 : -26), y - 8, 30 - 14 * t, 10 - 3 * t, k % 2 ? -0.6 : 0.6, 0, 7); g.fill(); } } // a twig
    grain(g, pw, ph, r, 1500, 0.06, 0.06, 2); g.restore();
  });
}
/** The carpet under the two who came together. */
function carpet(g, w, h, r) {
  g.fillStyle = '#4b2b35'; g.fillRect(0, 0, w, h); for (const [d, wide, c] of [[12, 24, '#29222d'], [34, 3, '#a58763'], [46, 2, '#a58763']]) { g.strokeStyle = c; g.lineWidth = wide; g.strokeRect(d, d, w - 2 * d, h - 2 * d); }
  g.strokeStyle = 'rgba(205,178,150,0.16)'; g.lineWidth = 2; for (let x = 0; x < 7; x++) for (let y = 0; y < 5; y++) { const cx = 100 + (x * (w - 200)) / 6, cy = 100 + (y * (h - 200)) / 4; g.beginPath(); for (let k = 0; k <= 32; k++) { const a = (k / 32) * 2 * Math.PI, q = 20 + 7 * Math.cos(4 * a); g.lineTo(cx + q * Math.cos(a), cy + q * Math.sin(a)); } g.stroke(); }
  grain(g, w, h, r, 22000, 0.16, 0.08, 2);
}
/** A flat piece w by h that shows one part of a picture (u0, v0 to u1, v1). */
function cut(w, h, u0, v0, u1, v1) { const g = new THREE.PlaneGeometry(w, h, 3, 3), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i)); return g; }

/** A wall in the x-y plane with window holes [x, y, w, h], its picture stretched over the whole of it. */
function wall(w, h, holes, stepsPerMetre = 3) {
  const g = new THREE.PlaneGeometry(w, h, Math.round(w * stepsPerMetre), Math.round(h * stepsPerMetre)).translate(0, h / 2, 0);
  if (!holes.length) return g;
  const parts = [], xs = [...new Set([-w / 2, w / 2, ...holes.flatMap(([x, , a]) => [x, x + a])])].sort((a, b) => a - b), ys = [...new Set([0, h, ...holes.flatMap(([, y, , b]) => [y, y + b])])].sort((a, b) => a - b); // cut along the holes' edges, then finer, so the light on it is smooth
  const fine = (list) => list.slice(1).flatMap((b, i) => { const a = list[i], n = Math.max(1, Math.round((b - a) * stepsPerMetre)); return Array.from({ length: n }, (_, k) => [a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]); });
  for (const [x0, x1] of fine(xs)) for (const [y0, y1] of fine(ys)) if (!holes.some(([x, y, a, b]) => (x0 + x1) / 2 > x && (x0 + x1) / 2 < x + a && (y0 + y1) / 2 > y && (y0 + y1) / 2 < y + b)) parts.push([x0, y0, x1, y1]);
  const at = [], uv = [], nor = [], index = [];
  parts.forEach(([x0, y0, x1, y1], i) => { for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { at.push(x, y, 0); uv.push(x / w + 0.5, y / h); nor.push(0, 0, 1); } index.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); });
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(index);
  g.dispose(); return out;
}

export function cafe({ evening = false, calm = () => false } = {}) {
  const TABLES = [[3.0, -2.5, 0.5], [-3.0, -0.9, 2.2], [3.5, 0.5, 1.2], [-3.5, 2.1, 0.3], [2.9, 3.3, 2.7], [-1.6, 3.9, 1.1]], COUNTER = [-4.4, -1.7, -3.05]; // from x to x, at z
  const globes = [[-3.9, 2.2, -2.95], [-3.05, 2.2, -2.95], [-2.2, 2.2, -2.95], [3.0, 2.1, -2.5], [3.5, 2.1, 0.5], [-3.5, 2.1, 2.1]];
  const lamps = globes.map((at) => ({ at, colour: evening ? '#ffab5c' : '#ffc18a', power: evening ? 0.85 : 1.25, reach: evening ? 0.95 : 1.05 }));
  if (evening) for (const [x, z] of TABLES) lamps.push({ at: [x, 1.0, z], colour: '#ff9440', power: 0.85, reach: 0.55 });
  else lamps.push({ at: [1.9, 1.7, BACK + 0.5], colour: '#8f9cd8', power: 0.3, reach: 1.5 }, { at: [-3.05, 1.6, BACK + 0.5], colour: '#ffb060', power: 0.9, reach: 0.8 }, { at: [0.2, 2.6, -0.6], colour: '#ffc490', power: 0.6, reach: 2 });
  // by day the last sun comes in low from the street on the right: what looks that way is warm, the rest lies in shade
  const air = evening ? { sky: '#ffcf9e', soil: '#8a5236', all: 0.3, lamps, shadow: 0.4 } : { sky: '#bdb6cc', soil: '#7d5c54', all: 0.52, sun: { from: [1, 0.4, -0.14], colour: '#ff9c66', power: 0.5 }, lamps, shadow: 0.4, shadowColour: 0x180a10 }, kit = createKit(air), near = createKit(air), r = seeded(23); // near: what stands before a camera outside the door
  const BIG = [[0.75, 0.75, 1.75, 2.05], [2.75, 0.75, 1.75, 2.05]], SIDE = [[-3.1, 0.75, 2.3, 2.05], [0.7, 0.75, 2.3, 2.05]], DOOR = [[-0.6, 0.02, 1.2, 2.3], [-4, 0.75, 2.6, 2.05], [1.4, 0.75, 2.6, 2.05]], MID = (FRONT + BACK) / 2; // the holes for windows and door
  const right = { at: [X, 0, MID], turn: [0, -Math.PI / 2, 0] }, left = { at: [-X, 0, MID], turn: [0, Math.PI / 2, 0] }, front = { at: [0, 0, FRONT], turn: [0, Math.PI, 0] };
  const together = (list) => { const g = mergeGeometries(list.map(([q, o]) => kit.place(q, o))); list.forEach(([q]) => q.dispose()); return g; }; // drawn at once

  // floor, walls, ceiling. Walls are seen from inside only: from outside one looks through them, so the view can turn all the way round.
  const floor = new THREE.PlaneGeometry(2 * X, FRONT - BACK, 70, 66).rotateX(-Math.PI / 2).translate(0, 0, MID), edge = (a, b, v) => Math.min(1, Math.max(0, (v - a) / 0.22 + 0.5)) * Math.min(1, Math.max(0, (b - v) / 0.22 + 0.5));
  for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getX(i) / 3.4, a.position.getZ(i) / 3.4);
  const sunny = (c, p) => { const far = X - p.x, k = SIDE.reduce((n, [z, , w]) => n + edge(MID + z + 0.14 * far, MID + z + w + 0.14 * far, p.z), 0) * edge(2, 7, far); c.r *= 1 + 2.1 * k; c.g *= 1 + 1.35 * k; c.b *= 1 + 0.75 * k; }; // two windows of light on the boards
  const deck = kit.sheet(floor, paint(1024, 1024, evening ? boards() : boards(17, 24, 27), { repeat: [1, 1] }), { name: 'floor', ...(!evening && { tint: sunny }) }); deck.renderOrder = 5;
  if (!evening) shine(deck.material, { low: '#8a5648', high: '#3a2c38', lamps: globes, glow: '#ffa860', power: 0.5, wide: 26 });
  kit.sheet(wall(2 * X, H, BIG), paint(1536, 512, bricks(evening)), { at: [0, 0, BACK], name: 'back' });
  kit.sheet(together([[wall(FRONT - BACK, H, SIDE), right], [wall(FRONT - BACK, H, [], 4), left], [wall(2 * X, H, DOOR), front]]), paint(1536, 512, evening ? plaster('#e9dcc6', '#2c4a41') : plaster('#857470', '#2b2730')), { name: 'sides' });
  const up = new THREE.PlaneGeometry(2 * X, FRONT - BACK, 24, 22).rotateX(Math.PI / 2).translate(0, H, MID); kit.sheet(up, paint(16, 16, (g) => { g.fillStyle = evening ? '#efe3cf' : '#7f706c'; g.fillRect(0, 0, 16, 16); }), { name: 'ceiling' });
  for (let z = BACK + 1; z < FRONT; z += 1.55) (z > 1 ? near : kit).add(kit.box(2 * X, 0.2, 0.14), evening ? '#6b4428' : '#3b2622', { at: [0, H - 0.1, z] });
  const view = () => new THREE.PlaneGeometry(17, 17 * 0.32);
  kit.sheet(together([[view(), { at: [2, 1.75, BACK - 2.6] }], [view(), { at: [X + 2.6, 1.75, 0], turn: [0, -Math.PI / 2, 0] }], [view(), { at: [0, 1.75, FRONT + 2.6], turn: [0, Math.PI, 0] }]]), paint(1024, 320, street(evening), { seed: 5 }), { glow: evening ? 0.9 : 1.1, fog: false, name: 'street' }).renderOrder = 9;
  // window frames with thin bars, and a sill
  const frame = ([x, y, w, h], inside, kit_ = kit) => {
    const c = evening ? '#3a2a22' : '#241c20';
    for (const [a, b, cx, cy] of [[w + 0.12, 0.07, x + w / 2, y], [w + 0.12, 0.07, x + w / 2, y + h], [0.07, h, x, y + h / 2], [0.07, h, x + w, y + h / 2], [0.028, h, x + w / 2, y + h / 2], [w, 0.028, x + w / 2, y + h * 0.7]]) kit_.add(kit.box(a, b, 0.12), c, { at: [cx, cy, 0], inside });
    kit_.add(kit.block(w + 0.3, 0.05, 0.28, 0.015), '#6b4530', { at: [x + w / 2, y - 0.05, 0.12], inside });
  };
  BIG.forEach((q) => frame(q, { at: [0, 0, BACK] })); SIDE.forEach((q) => frame(q, right)); DOOR.forEach((q) => frame(q, front, near));
  for (const s of [left, right]) if (!evening && s === left) kit.add(kit.box(FRONT - BACK, 0.02, 0.02), BRASS, { at: [0, 1.06, 0.012], inside: s }); // a line of brass over the panels

  // the counter: a stone top on fluted walnut, a rail of brass before it
  const [x0, x1, z0] = COUNTER, mid = (x0 + x1) / 2, wide = x1 - x0, wood = '#7a4c34', dark = '#2a2024';
  kit.under(mid, z0, wide + 1, 1.7, 0.6).add(kit.box(wide, 0.98, 0.6), '#4a2e24', { at: [mid, 0.49, z0] }).add(kit.block(wide + 0.16, 0.05, 0.8, 0.018), '#ded3c4', { at: [mid, 1.015, z0] }).add(kit.box(wide + 0.02, 0.1, 0.64), dark, { at: [mid, 0.05, z0] });
  for (let i = 0; i < 27; i++) kit.add(new THREE.CylinderGeometry(0.05, 0.05, 0.84, 6, 1, true, -Math.PI / 2, Math.PI), '#6d432e', { at: [x0 + 0.05 + (i * (wide - 0.1)) / 26, 0.53, z0 + 0.29] });
  for (let i = 0; i < 6; i++) kit.add(new THREE.CylinderGeometry(0.05, 0.05, 0.84, 6, 1, true, 0, Math.PI), '#6d432e', { at: [x1 - 0.01, 0.53, z0 - 0.25 + i * 0.1] });
  kit.add(kit.tube(0.016, 0.016, wide, 8), BRASS, { at: [mid, 0.2, z0 + 0.44], turn: [0, 0, Math.PI / 2] }); for (const x of [x0 + 0.2, mid, x1 - 0.2]) kit.add(kit.box(0.02, 0.02, 0.14), BRASS, { at: [x, 0.2, z0 + 0.37] });
  // the coffee machine: dark, with a face of steel and edges of brass
  const mx = -3.85, metal = '#c3bdb4', top = 1.04;
  kit.add(kit.block(0.74, 0.3, 0.44, 0.05), '#2c2629', { at: [mx, top + 0.3, z0 - 0.05] }).add(kit.block(0.62, 0.16, 0.02, 0.01), metal, { at: [mx, top + 0.33, z0 + 0.17] }).add(kit.block(0.76, 0.022, 0.46, 0.01), BRASS, { at: [mx, top + 0.46, z0 - 0.05] }).add(kit.block(0.7, 0.05, 0.46, 0.015), '#3a3436', { at: [mx, top + 0.025, z0] }).add(kit.box(0.6, 0.12, 0.1), metal, { at: [mx, top + 0.11, z0 - 0.18] });
  for (const d of [-0.18, 0.18]) kit.add(kit.tube(0.045, 0.05, 0.07, 14), metal, { at: [mx + d, top + 0.14, z0 + 0.12] }).add(kit.tube(0.013, 0.016, 0.17, 8), '#4a2a1c', { at: [mx + d, top + 0.12, z0 + 0.25], turn: [Math.PI / 2, 0, 0] }).add(kit.tube(0.022, 0.022, 0.012, 14), '#efe6d6', { at: [mx + d * 0.6, top + 0.35, z0 + 0.185], turn: [Math.PI / 2, 0, 0] });
  const cup = (x, y, z) => kit.add(kit.turned([[0.001, 0], [0.024, 0], [0.036, 0.02], [0.041, 0.06], [0.037, 0.06], [0.033, 0.045], [0.001, 0.045]], 12), '#efe6d8', { at: [x, y, z], tint: (c, p, n) => { if (n.y > 0.9 && Math.abs(p.x - x) < 0.034 && p.y > y + 0.04 && p.y < y + 0.05) c.set('#6b3f22'); } });
  for (let i = 0; i < 6; i++) cup(mx - 0.27 + i * 0.105, top + 0.472, z0 - 0.05);
  // two cakes on their stands, and pastries on a board
  for (const [x, c, d] of [[-3.1, '#4a2a1e', '#5c3626'], [-2.68, '#d9b27a', '#f0e2c6']]) kit.add(kit.turned([[0.001, 0], [0.075, 0], [0.02, 0.02], [0.018, 0.1], [0.15, 0.112], [0.152, 0.122], [0.001, 0.122]], 24), '#e6dccd', { at: [x, top, z0 + 0.05] }).add(kit.turned([[0.001, 0], [0.108, 0], [0.112, 0.01], [0.112, 0.072], [0.1, 0.082], [0.001, 0.082]], 24), c, { at: [x, top + 0.122, z0 + 0.05], tint: (q, p) => { if (p.y > top + 0.19) q.set(d); } });
  kit.add(kit.block(0.62, 0.02, 0.26, 0.008), '#4a2e20', { at: [-2.1, top + 0.01, z0 + 0.08] }); for (let i = 0; i < 4; i++) kit.add(kit.ring(0.045, 0.024, 12), i % 2 ? '#b57a40' : '#a5662f', { at: [-2.3 + i * 0.135, top + 0.042, z0 + 0.08], turn: [Math.PI / 2, 0, 0.4] });
  // behind it three shelves on a dark panel, lit from below: few things, in the room's colours
  kit.add(kit.block(2.86, 1.5, 0.05, 0.015), '#3a2a2c', { at: [mid, 2.13, BACK + 0.035] });
  for (const y of [1.55, 2.05, 2.52]) {
    kit.add(kit.block(2.7, 0.035, 0.26, 0.01), wood, { at: [mid, y, BACK + 0.18] }).add(kit.box(2.66, 0.012, 0.016), '#ffc27a', { at: [mid, y - 0.026, BACK + 0.29], glow: evening ? 0.9 : 1.45 }); if (y > 1.6) for (const b of [x0 + 0.04, x1 - 0.04]) kit.add(kit.tube(0.008, 0.008, 0.48, 6), BRASS, { at: [b, y - 0.24, BACK + 0.28] });
    for (let x = x0 + 0.16; x < x1 - 0.14;) {
      const pick = r(), z = BACK + 0.18, h = 0.17 + 0.07 * r(), many = 2 + Math.floor(2 * r()), at = y + 0.018;
      if (pick < 0.42) { const c = ['#5a3a22', '#39452f', '#5c1f2b', '#2c272c'][Math.floor(r() * 4)]; for (let k = 0; k < many; k++, x += 0.09) kit.add(kit.turned([[0.001, 0], [0.032, 0], [0.034, h * 0.6], [0.012, h * 0.82], [0.012, h * 1.2], [0.001, h * 1.2]], 10), c, { at: [x, at, z] }).add(kit.box(0.034, h * 0.26, 0.004), '#dccbaa', { at: [x, at + h * 0.32, z + 0.033] }); }
      else if (pick < 0.72) for (let k = 0; k < many; k++, x += 0.125) kit.add(kit.tube(0.05, 0.05, 0.13, 14), '#6b4128', { at: [x, at + 0.065, z] }).add(kit.tube(0.052, 0.052, 0.026, 14), BRASS, { at: [x, at + 0.143, z] });
      else { for (let k = 0; k < 2; k++, x += 0.1) for (let j = 0; j < 3; j++) cup(x, at + j * 0.035, z); }
      x += 0.12;
    }
  }
  // the board, and the pictures over the bench: one picture for all of them
  const pictures = [[1.25, 0], [2.15, 1], [3.05, 2]], hang = ([z]) => ({ at: [-X + 0.05, 2.02, z], turn: [0, Math.PI / 2, 0] }), frames = evening ? '#3a2a22' : BRASS;
  kit.sheet(together([[cut(1.15, 1.35, 0, 0, 0.5, 1), { at: [-0.98, 1.95, BACK + 0.06] }], ...pictures.map((q) => [cut(0.64, 0.8, 0.5 + 0.25 * (q[1] % 2), q[1] < 2 ? 0.5 : 0, 0.75 + 0.25 * (q[1] % 2), q[1] < 2 ? 1 : 0.5), hang(q)])]), paint(1024, 600, framed), { name: 'menu' });
  const border = (w, h, inside) => { for (const [a, b, x, y] of [[w + 0.05, 0.025, 0, h / 2], [w + 0.05, 0.025, 0, -h / 2], [0.025, h, -w / 2, 0], [0.025, h, w / 2, 0]]) kit.add(kit.box(a, b, 0.04), frames, { at: [x, y, 0], inside }); };
  border(1.15, 1.35, { at: [-0.98, 1.95, BACK + 0.05] }); pictures.forEach((q) => border(0.64, 0.8, hang(q)));
  if (!evening) { // a few words of our own in light on the bricks
    const words = paint(512, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 400 70px Georgia, "DejaVu Serif", serif'; g.lineWidth = 2; g.lineJoin = 'round'; g.shadowColor = g.strokeStyle = '#ff9c62'; for (const blur of [22, 9]) { g.shadowBlur = blur; g.strokeText('Stay a while', w / 2, h / 2, w - 60); } g.shadowBlur = 0; g.fillStyle = '#ffe9d2'; g.fillText('Stay a while', w / 2, h / 2, w - 60); });
    const sign = kit.mesh(new THREE.PlaneGeometry(1.7, 0.425), new THREE.MeshBasicMaterial({ map: words, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 'words'); sign.position.set(0.72, 2.98, BACK + 0.06); kit.halo([0.7, 2.98, BACK + 0.2], 1.8, '#ff8a50', 0.2);
    const rug = kit.sheet(new THREE.PlaneGeometry(3.6, 2.7, 12, 9), paint(768, 576, carpet), { at: [0, 0.003, -0.55], turn: [-Math.PI / 2, 0, 0], name: 'rug' }); Object.assign(rug.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); rug.renderOrder = 4;
  }

  // a bench along the left wall, in channels of velvet
  const velvet = evening ? '#2f4a41' : '#62303b', bench = { at: [-X + 0.3, 0, 2.15], turn: [0, Math.PI / 2, 0] };
  kit.under(-X + 0.35, 2.15, 1.1, 3.1, 0.6).add(kit.box(2.7, 0.3, 0.5), dark, { at: [0, 0.15, 0], inside: bench }).add(kit.block(2.7, 0.16, 0.58, 0.05), velvet, { at: [0, 0.38, 0.02], inside: bench }).add(kit.box(2.7, 0.02, 0.02), BRASS, { at: [0, 0.29, 0.255], inside: bench });
  for (let i = 0; i < 12; i++) kit.add(kit.block(0.222, 0.52, 0.13, 0.05), velvet, { at: [-1.2375 + i * 0.225, 0.72, -0.2], turn: [-0.08, 0, 0], inside: bench });
  for (const [x, c, turn] of [[-0.95, '#b98d4e', 0.12], [0.98, '#d6c8b4', -0.1]]) kit.add(cushion(), c, { at: [x, 0.62, -0.02], turn: [-0.28, 0, turn], size: [0.38, 0.36, 0.13], inside: bench });

  // tables with chairs, on each a cup or a candle, and a small vase
  for (const [x, z, turn] of TABLES) {
    kit.under(x, z, 1.5, 1.5, 0.55); stoneTable(kit, x, z);
    for (const a of [turn, turn + Math.PI * 0.95]) velvetChair(kit, x + 0.68 * Math.sin(a), z + 0.68 * Math.cos(a), a, velvet);
    if (evening) {
      candle(kit, x, 0.763, z); for (const s of [0, 3]) wineGlass(kit, x + 0.2 * Math.sin(turn + s), 0.763, z + 0.2 * Math.cos(turn + s));
    } else {
      kit.add(kit.tube(0.035, 0.03, 0.05, 12), '#ffb45c', { at: [x + 0.05, 0.79, z - 0.16], glow: 1.2 }).halo([x + 0.05, 0.84, z - 0.16], 0.45, '#ff9a45', 0.55); // a tea light
      cup(x + 0.17, 0.77, z + 0.09); kit.add(kit.tube(0.07, 0.05, 0.01, 18), '#efe6d8', { at: [x + 0.17, 0.767, z + 0.09] }).add(kit.turned([[0.001, 0], [0.024, 0], [0.034, 0.03], [0.026, 0.07], [0.012, 0.1], [0.016, 0.115]], 12), '#3a3136', { at: [x - 0.06, 0.763, z - 0.05] });
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + x, q = [x - 0.06 + 0.055 * Math.cos(a), 1.0 + 0.035 * k, z - 0.05 + 0.055 * Math.sin(a)]; kit.add(pipe([[x - 0.06, 0.86, z - 0.05], q], 0.0025, 4, 3), '#56663f').add(kit.ball(0.02, 7), ['#ead9c4', '#8f3a4a', '#ead9c4'][k], { at: q, size: [1, 0.8, 1] }); }
    }
  }
  for (const [x, y, z] of globes) globe(kit, x, y, z, H, 0.13, evening ? { colour: '#ffc98a', halo: 1.1, much: 0.36 } : {});
  // plants in the corners and hanging at the window
  const looks = { pot: '#3a3033', green: ['#39614a', '#47714f', '#2b4c3b'] };
  for (const [x, z, s] of [[4.5, -3.75, 1.25], [-4.5, -1.1, 1.05], [4.5, 4.5, 1.2]]) { kit.under(x, z, 1.1 * s, 1.1 * s, 0.6); plant(kit, r, x, 0, z, s, 15, looks); }
  for (const [x, z] of [[X - 0.16, -2.6], [X - 0.16, 1.6]]) plant(kit, r, x, 0.74, z, 0.42, 11, looks);

  kit.done(); let t = 0;
  const seen = new THREE.Vector3(), front_ = near.done().getObjectByName('things'), shade = near.group.getObjectByName('shadow'); shade.geometry.dispose(); shade.material.dispose(); kit.keep(front_.geometry, front_.material); front_.name = 'near'; kit.group.add(front_);
  front_.onBeforeRender = (_, __, camera) => { front_.worldToLocal(seen.setFromMatrixPosition(camera.matrixWorld)); front_.geometry.setDrawRange(0, seen.z > FRONT - 0.1 ? 0 : Infinity); }; // from outside one looks in as through the wall itself (games/fit.js)
  return {
    group: kit.group, background: evening ? '#171223' : '#21161f', fog: [evening ? '#2a1a18' : '#382730', 30, 60], dispose: kit.dispose,
    light: evening ? { key: 0.86, keyTint: 0xffc48a, rim: 2, rimTint: 0xff9a4c, room: 1 } : { key: 0.94, keyTint: 0xffdcb8, front: 4.5, frontTint: 0xffe0c4, rim: 2.1, rimTint: 0xffa468, room: 0.95 },
    update(dt) { if (calm() || !kit.glow) return; t += dt; kit.glow.material.opacity = 0.93 + 0.05 * Math.sin(t * 9) * Math.sin(t * 5.3) + 0.03 * Math.sin(t * 17); }, // candles and tea lights flicker
  };
}
