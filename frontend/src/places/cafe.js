// The café: a corner room with a counter, tables, plants and tall windows on the street. By day the sun comes in from the right; in the evening
// (the Candlelight of a date) the town is dark, the lamps are low and every table has a candle.
import * as THREE from 'three';
import { createKit, fade, grain, paint, pipe, seeded, soft, strip } from './kit.js';

const X = 5, BACK = -4.3, FRONT = 5, H = 3.3; // the room: from -X to X, from BACK to FRONT, H high

function street(evening) {
  return (g, w, h, r) => { // out of focus on purpose, like behind a portrait: painted small, shown large
    g.fillStyle = evening ? fade(g, 0, 0, 0, h, [[0, '#101a3e'], [0.6, '#40305f'], [1, '#6d4560']]) : fade(g, 0, 0, 0, h, [[0, '#cfe8f6'], [0.55, '#f3efe0'], [1, '#d9d0c0']]); g.fillRect(0, 0, w, h);
    for (let x = -10; x < w;) { // houses across the street
      const wide = 40 + 40 * r(), y = h * (0.1 + 0.22 * r()), hue = [22, 34, 12, 42, 200][Math.floor(r() * 5)];
      g.fillStyle = evening ? `hsl(${235 + 20 * r()},32%,${11 + 5 * r()}%)` : `hsl(${hue},${26 + 16 * r()}%,${68 + 12 * r()}%)`; g.fillRect(x, y, wide, h);
      for (let a = x + 6; a < x + wide - 8; a += 14) for (let b = y + 10; b < h * 0.62; b += 22) { const lit = r() < 0.5; g.fillStyle = evening ? (lit ? '#ffc46e' : '#1a1c3c') : lit ? '#8fa9b5' : '#b6cad2'; g.fillRect(a, b, 7, 12); }
      g.fillStyle = evening ? '#ffb45a' : `hsl(${hue + 160 * r()},38%,48%)`; g.fillRect(x + 4, h * 0.68, wide - 8, 8); g.fillStyle = evening ? 'rgba(255,190,110,0.75)' : '#5d6b70'; g.fillRect(x + 6, h * 0.72, wide - 12, h * 0.17); x += wide + 1;
    }
    g.fillStyle = evening ? '#251f38' : '#b9b0a2'; g.fillRect(0, h * 0.9, w, h);
    if (!evening) for (let i = 0; i < 9; i++) { const x = r() * w; g.fillStyle = '#7b6248'; g.fillRect(x - 2, h * 0.5, 5, h * 0.42); for (let k = 0; k < 14; k++) soft(g, x + 50 * (r() - 0.5), h * (0.26 + 0.26 * r()), 22, k % 2 ? '116,158,84' : '158,190,104', 0.75); }
    else for (let i = 0; i < 34; i++) soft(g, r() * w, h * (0.45 + 0.45 * r()), 5 + 12 * r(), ['255,196,110', '255,140,90', '150,190,255', '255,226,170'][i % 4], 0.55);
    const c = g.canvas, small = Object.assign(document.createElement('canvas'), { width: w / 5, height: h / 5 }); small.getContext('2d').drawImage(c, 0, 0, w / 5, h / 5); g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, w, h);
  };
}
function boards(g, w, h, r) { // oak floorboards, 4 by 4 metres
  const n = 22, d = h / n;
  for (let i = 0; i < n; i++) for (let k0 = 0, x0 = r() * w * 0.5, cut = w * (0.35 + 0.3 * r()); k0 < 2; k0++) for (const [x, l, c] of [[x0 + (k0 ? cut : 0), k0 ? w - cut : cut, `hsl(${27 + 5 * r()},${38 + 8 * r()}%,${41 + 9 * r()}%)`]].flatMap(([a, b, c]) => [[a, b, c], [a - w, b, c]])) { // two boards to a row, going on at the other side
    g.fillStyle = c; g.fillRect(x, i * d, l, d);
    for (let k = 0; k < 9; k++) { const y = i * d + r() * d; g.strokeStyle = `rgba(58,30,12,${0.05 + 0.13 * r()})`; g.lineWidth = 0.6 + 1.4 * r(); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + 5 * (r() - 0.5), x + l * 0.7, y + 5 * (r() - 0.5), x + l, y); g.stroke(); }
    g.fillStyle = 'rgba(30,14,6,0.55)'; g.fillRect(x, i * d, 2, d);
  }
  for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(30,14,6,0.55)'; g.fillRect(0, i * d, w, 2); g.fillStyle = 'rgba(255,226,180,0.12)'; g.fillRect(0, i * d + 2, w, 1.5); }
}
const bricks = (g, w, h, r) => {
  g.fillStyle = '#cdbba6'; g.fillRect(0, 0, w, h);
  const bw = w / 40, bh = h / 44;
  for (let j = 0; j < 44; j++) for (let i = -1; i < 41; i++) { g.fillStyle = `hsl(${13 + 8 * r()},${34 + 12 * r()}%,${41 + 13 * r()}%)`; g.fillRect((i + (j % 2) / 2) * bw + 1.5, j * bh + 1.5, bw - 3, bh - 3); }
  grain(g, w, h, r, 16000, 0.14, 0.12, 3);
};
const plaster = (top, low) => (g, w, h, r) => { // painted wall, panelled up to one metre
  g.fillStyle = top; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) soft(g, r() * w, r() * h, 60 + 120 * r(), i % 2 ? '0,0,0' : '255,255,255', 0.03);
  const y = h * (1 - 1.05 / H); g.fillStyle = low; g.fillRect(0, y, w, h); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y, w, 4); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y + 12, w, 4);
  const n = 12; for (let i = 0; i < n; i++) { const x = (i + 0.13) * (w / n), wide = (w / n) * 0.74; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 4; g.strokeRect(x, y + 34, wide, h - y - 66); g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 2; g.strokeRect(x + 4, y + 38, wide - 8, h - y - 74); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 22, w, 22);
};
function menu(g, w, h, r) {
  g.fillStyle = '#23282a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) soft(g, r() * w, r() * h, 50 + 60 * r(), '255,255,255', 0.02);
  g.fillStyle = '#f5ecd9'; g.textAlign = 'center'; g.font = `italic 700 ${h * 0.13}px Georgia, serif`; g.fillText('Today', w / 2, h * 0.17); g.fillStyle = '#e6b566'; g.fillRect(w * 0.3, h * 0.215, w * 0.4, 3);
  g.font = `${h * 0.066}px Georgia, serif`;
  [['Espresso', '2.20'], ['Cappuccino', '3.10'], ['Flat white', '3.40'], ['Masala chai', '2.90'], ['Hot chocolate', '3.50'], ['Lemon cake', '3.80'], ['Croissant', '2.40']].forEach(([a, b], i) => { const y = h * (0.32 + 0.092 * i); g.fillStyle = '#efe7d6'; g.textAlign = 'left'; g.fillText(a, w * 0.1, y); g.textAlign = 'right'; g.fillStyle = '#e6b566'; g.fillText(b, w * 0.9, y); });
}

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
  const pendants = [[-3.9, 2.25, -2.95], [-3.05, 2.25, -2.95], [-2.2, 2.25, -2.95], [3.0, 2.2, -2.5], [3.5, 2.2, 0.5], [-3.5, 2.2, 2.1]];
  const warm = evening ? '#ffab5c' : '#ffd9a0', lamps = pendants.map((at) => ({ at: [at[0], at[1] - 0.16, at[2]], colour: warm, power: evening ? 0.95 : 0.4, reach: evening ? 0.95 : 0.8 }));
  if (evening) for (const [x, z] of TABLES) lamps.push({ at: [x, 1.0, z], colour: '#ff9440', power: 0.85, reach: 0.55 });
  else lamps.push({ at: [X - 0.4, 1.9, -1.9], colour: '#fff3dc', power: 0.75, reach: 2.2 }, { at: [X - 0.4, 1.9, 1.7], colour: '#fff3dc', power: 0.75, reach: 2.2 }, { at: [1.9, 1.9, BACK + 0.4], colour: '#eef6ff', power: 0.55, reach: 1.9 });
  const kit = createKit(evening ? { sky: '#ffcf9e', soil: '#8a5236', all: 0.3, lamps, shadow: 0.4 } : { sky: '#fff6ea', soil: '#d9b48c', all: 0.66, lamps, shadow: 0.3, shadowColour: 0x2a1408 }), r = seeded(23);
  const BIG = [[0.75, 0.75, 1.75, 2.05], [2.75, 0.75, 1.75, 2.05]], SIDE = [[-3.1, 0.75, 2.3, 2.05], [0.7, 0.75, 2.3, 2.05]]; // the holes for the windows

  // floor, walls, ceiling. Walls are seen from inside only: from outside one looks through them, so the view can turn all the way round.
  const floor = new THREE.PlaneGeometry(2 * X, FRONT - BACK, 60, 56).rotateX(-Math.PI / 2).translate(0, 0, (FRONT + BACK) / 2);
  for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getX(i) / 3.4, a.position.getZ(i) / 3.4);
  kit.sheet(floor, paint(1024, 1024, boards, { repeat: [1, 1] }), { name: 'floor' }).renderOrder = 5;
  kit.sheet(wall(2 * X, H, BIG), paint(1536, 512, bricks), { at: [0, 0, BACK], name: 'back' });
  const green = plaster('#e9dcc6', evening ? '#2c4a41' : '#3d6257');
  const sides = paint(1536, 512, green);
  kit.sheet(wall(FRONT - BACK, H, SIDE), sides, { at: [X, 0, (FRONT + BACK) / 2], turn: [0, -Math.PI / 2, 0], name: 'right' });
  kit.sheet(wall(FRONT - BACK, H, []), sides, { at: [-X, 0, (FRONT + BACK) / 2], turn: [0, Math.PI / 2, 0], name: 'left' });
  kit.sheet(wall(2 * X, H, [[-0.6, 0.02, 1.2, 2.3], [-4, 0.75, 2.6, 2.05], [1.4, 0.75, 2.6, 2.05]]), sides, { at: [0, 0, FRONT], turn: [0, Math.PI, 0], name: 'front' });
  const up = new THREE.PlaneGeometry(2 * X, FRONT - BACK, 24, 22).rotateX(Math.PI / 2).translate(0, H, (FRONT + BACK) / 2); kit.sheet(up, paint(16, 16, (g) => { g.fillStyle = '#efe3cf'; g.fillRect(0, 0, 16, 16); }), { name: 'ceiling' });
  for (let z = BACK + 1; z < FRONT; z += 1.55) kit.add(kit.box(2 * X, 0.2, 0.14), '#6b4428', { at: [0, H - 0.1, z] });
  const town = paint(1024, 320, street(evening), { seed: 5 }), view = (w, at, turn) => { const m = kit.sheet(new THREE.PlaneGeometry(w, w * 0.32).translate(0, 0, 0), town, { at, turn, glow: evening ? 0.9 : 1.08, fog: false }); m.renderOrder = 9; };
  view(17, [2, 1.75, BACK - 2.6], [0, 0, 0]); view(17, [X + 2.6, 1.75, 0], [0, -Math.PI / 2, 0]); view(17, [0, 1.75, FRONT + 2.6], [0, Math.PI, 0]);
  // window frames with thin bars, and a sill
  const frame = ([x, y, w, h], inside) => {
    const c = evening ? '#3a2a22' : '#33413c';
    for (const [a, b, cx, cy] of [[w + 0.12, 0.09, x + w / 2, y], [w + 0.12, 0.09, x + w / 2, y + h], [0.09, h, x, y + h / 2], [0.09, h, x + w, y + h / 2], [0.045, h, x + w / 2, y + h / 2], [w, 0.045, x + w / 2, y + h * 0.7]]) kit.add(kit.box(a, b, 0.12), c, { at: [cx, cy, 0], inside });
    kit.add(kit.box(w + 0.3, 0.05, 0.28), '#8a5a36', { at: [x + w / 2, y - 0.05, 0.12], inside });
  };
  BIG.forEach((q) => frame(q, { at: [0, 0, BACK] })); SIDE.forEach((q) => frame(q, { at: [X, 0, (FRONT + BACK) / 2], turn: [0, -Math.PI / 2, 0] })); [[-0.6, 0.02, 1.2, 2.3], [-4, 0.75, 2.6, 2.05], [1.4, 0.75, 2.6, 2.05]].forEach((q) => frame(q, { at: [0, 0, FRONT], turn: [0, Math.PI, 0] }));
  if (!evening) { // the sun through the windows on the right: bright leaning panes on the floor
    const sun = kit.mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: paint(512, 512, (g, w, h) => {
      for (const y0 of [40, 280]) { g.save(); g.transform(1, 0.22, 0, 1, 0, 0); for (const [x, wide] of [[70, 118], [204, 206]]) for (const y of [y0, y0 + 66]) { g.fillStyle = fade(g, 60, 0, 420, 0, [[0, 'rgba(255,214,150,0.02)'], [0.4, 'rgba(255,218,158,0.3)'], [1, 'rgba(255,224,170,0.5)']]); g.fillRect(x, y - 60, wide, 58); } g.restore(); }
    }) }), 'sunlight'); sun.scale.set(5, 1, 7.4); sun.position.set(2.45, 0.006, 0.3); sun.renderOrder = -3;
  }

  // the counter with its glass case, the coffee machine, cups, and shelves with jars and bottles behind
  const [x0, x1, z0] = COUNTER, mid = (x0 + x1) / 2, wide = x1 - x0, wood = '#8f5c36';
  kit.under(mid, z0, wide + 1, 1.7, 0.6).add(kit.box(wide, 0.98, 0.62), evening ? '#294740' : '#355a50', { at: [mid, 0.49, z0] }).add(kit.box(wide + 0.12, 0.06, 0.78), wood, { at: [mid, 1.01, z0] }).add(kit.box(wide, 0.1, 0.64), '#1f2826', { at: [mid, 0.05, z0] });
  for (let i = 0; i < 18; i++) kit.add(kit.box(0.015, 0.8, 0.02), '#1f3a33', { at: [x0 + 0.08 + (i * (wide - 0.16)) / 17, 0.52, z0 + 0.315] });
  const mx = -3.85, metal = '#c9ced2'; // the machine
  kit.add(kit.box(0.62, 0.3, 0.42), '#b3322b', { at: [mx, 1.36, z0 - 0.05] }).add(kit.box(0.64, 0.05, 0.46), metal, { at: [mx, 1.53, z0 - 0.05] }).add(kit.box(0.6, 0.06, 0.46), '#4a4f54', { at: [mx, 1.07, z0] }).add(kit.box(0.5, 0.14, 0.12), metal, { at: [mx, 1.14, z0 - 0.18] });
  for (const d of [-0.16, 0.16]) kit.add(kit.tube(0.05, 0.05, 0.07, 14), metal, { at: [mx + d, 1.2, z0 + 0.17] }).add(kit.tube(0.013, 0.013, 0.17, 8), '#2a1d16', { at: [mx + d, 1.17, z0 + 0.27], turn: [Math.PI / 2, 0, 0] });
  const cup = (x, y, z, inside) => kit.add(kit.turned([[0.001, 0], [0.024, 0], [0.036, 0.02], [0.041, 0.06], [0.037, 0.06], [0.033, 0.045], [0.001, 0.045]], 14), '#fffaf2', { at: [x, y, z], inside, tint: (c, p, n) => { if (n.y > 0.9 && Math.hypot(p.x - (inside ? inside.at[0] : 0) - x, 0) < 0.034 && p.y > y + 0.04 && p.y < y + 0.05) c.set('#6b3f22'); } });
  for (let i = 0; i < 9; i++) cup(mx - 0.24 + (i % 5) * 0.12, 1.555 + (i > 4 ? 0.06 : 0), z0 - 0.05);
  // cakes under glass domes and a row of pastries
  for (const [x, c, d] of [[-3.2, '#7a4526', '#f6e3c4'], [-2.75, '#f0c25a', '#fff6e2']]) kit.add(kit.tube(0.15, 0.15, 0.02, 24), '#fffaf0', { at: [x, 1.16, z0 + 0.05] }).add(kit.tube(0.035, 0.07, 0.11, 14), '#fffaf0', { at: [x, 1.095, z0 + 0.05] }).add(kit.tube(0.115, 0.115, 0.05, 24), c, { at: [x, 1.195, z0 + 0.05] }).add(kit.tube(0.115, 0.115, 0.04, 24), d, { at: [x, 1.24, z0 + 0.05] }).add(kit.ball(0.018, 8), '#c62e3a', { at: [x, 1.272, z0 + 0.05] });
  for (let i = 0; i < 5; i++) { const x = -2.35 + i * 0.13; kit.add(kit.ring(0.045, 0.024, 14), i % 2 ? '#c98a44' : '#b9702f', { at: [x, 1.075, z0 + 0.1], turn: [Math.PI / 2, 0, 0.4] }); }
  kit.add(kit.box(0.74, 0.02, 0.26), '#e9dfcd', { at: [-2.09, 1.05, z0 + 0.1] });
  for (const y of [1.55, 2.05, 2.52]) {
    kit.add(kit.box(2.7, 0.045, 0.26), wood, { at: [mid, y, BACK + 0.16] }); for (const b of [x0 + 0.2, mid, x1 - 0.2]) kit.add(kit.box(0.03, 0.18, 0.2), '#26221f', { at: [b, y - 0.1, BACK + 0.13] });
    for (let x = x0 + 0.1; x < x1 - 0.08;) {
      const pick = r(), z = BACK + 0.16, h = 0.16 + 0.12 * r();
      if (pick < 0.36) { const c = ['#2f6b4a', '#7a2f2a', '#c98f3a', '#30506e', '#efe6d4'][Math.floor(r() * 5)]; kit.add(kit.turned([[0.001, 0], [0.036, 0], [0.036, h * 0.62], [0.013, h * 0.82], [0.013, h * 1.15], [0.001, h * 1.15]], 12), c, { at: [x, y + 0.022, z] }); x += 0.1; }
      else if (pick < 0.7) { kit.add(kit.tube(0.052, 0.052, h * 0.8, 14), ['#7b4a2a', '#caa06a', '#e8d2a6', '#5c3420'][Math.floor(r() * 4)], { at: [x + 0.02, y + 0.022 + h * 0.4, z] }).add(kit.tube(0.055, 0.055, 0.03, 14), '#d8c4a0', { at: [x + 0.02, y + 0.04 + h * 0.8, z] }); x += 0.14; }
      else if (pick < 0.9) { for (let k = 0; k < 3; k++) cup(x + 0.02, y + 0.022 + k * 0.035, z); x += 0.12; } else x += 0.1;
    }
  }
  kit.sheet(new THREE.PlaneGeometry(1.15, 1.35, 6, 6), paint(512, 600, menu), { at: [-0.98, 1.95, BACK + 0.05], name: 'menu' }); for (const [w, h, x, y] of [[1.25, 0.06, 0, 0.69], [1.25, 0.06, 0, -0.69], [0.06, 1.44, -0.6, 0], [0.06, 1.44, 0.6, 0]]) kit.add(kit.box(w, h, 0.06), wood, { at: [-0.98 + x, 1.95 + y, BACK + 0.05] });
  // pictures on the left wall
  [[1.2, '#d8734a', '#f1d9b0'], [2.3, '#2f6f73', '#f3e6cc'], [3.4, '#c9a23f', '#f6ecd8'], [-0.4, '#7c4a6a', '#f2dfcf']].forEach(([z, c, d], i) => { const y = 1.95 + 0.08 * (i % 2), inside = { at: [-X + 0.03, y, z], turn: [0, Math.PI / 2, 0] }; kit.add(kit.box(0.72, 0.92, 0.04), '#2b211b', { inside }).add(kit.box(0.64, 0.84, 0.045), d, { inside }).add(kit.tube(0.19, 0.19, 0.05, 28), c, { at: [0.03, 0.1, 0.005], turn: [Math.PI / 2, 0, 0], inside }).add(kit.box(0.46, 0.1, 0.055), c, { at: [0, -0.26, 0], inside }); });

  // tables with chairs, on each a cup or a candle, and a small vase
  for (const [x, z, turn] of TABLES) {
    kit.under(x, z, 1.5, 1.5, 0.55).add(kit.tube(0.4, 0.4, 0.035, 32), '#9a6539', { at: [x, 0.745, z] }).add(kit.tube(0.385, 0.36, 0.02, 32), '#6d4425', { at: [x, 0.72, z] }).add(kit.tube(0.028, 0.034, 0.7, 12), '#23211f', { at: [x, 0.37, z] }).add(kit.turned([[0.001, 0.05], [0.06, 0.045], [0.22, 0.015], [0.23, 0], [0.001, 0]], 24), '#23211f', { at: [x, 0, z] });
    for (const a of [turn, turn + Math.PI * 0.95]) {
      const inside = { at: [x + 0.68 * Math.sin(a), 0, z + 0.68 * Math.cos(a)], turn: [0, a, 0] }, c = '#5e3a22'; kit.under(inside.at[0], inside.at[2], 0.75, 0.75, 0.5);
      kit.add(kit.tube(0.2, 0.19, 0.035, 20), '#a87143', { at: [0, 0.455, 0], inside }); for (const [lx, lz] of [[-0.14, -0.13], [0.14, -0.13]]) kit.add(kit.tube(0.013, 0.016, 0.46, 8), c, { at: [lx * 1.1, 0.23, lz * 1.1], turn: [0.09, 0, -Math.sign(lx) * -0.08], inside });
      for (const s of [-1, 1]) kit.add(pipe([[s * 0.18, 0, 0.19], [s * 0.165, 0.45, 0.15], [s * 0.16, 0.72, 0.19], [s * 0.1, 0.885, 0.215], [0, 0.915, 0.22]], 0.014, 8, 16), c, { inside }).add(pipe([[s * 0.06, 0.46, 0.16], [s * 0.075, 0.68, 0.18], [s * 0.03, 0.9, 0.215]], 0.009, 6, 8), c, { inside });
    }
    if (evening) { kit.add(kit.turned([[0.001, 0], [0.05, 0], [0.046, 0.012], [0.02, 0.02], [0.02, 0.04], [0.001, 0.04]], 16), '#c79a4b', { at: [x, 0.763, z] }).add(kit.tube(0.014, 0.014, 0.13, 10), '#fff1d6', { at: [x, 0.865, z], glow: 0.95 }).add(kit.ball(0.011, 8), '#ffdf94', { at: [x, 0.948, z], size: [1, 2.1, 1], glow: 2.2 }).halo([x, 0.95, z], 0.62, '#ff9a3c', 0.62);
      for (const s of [-1, 1]) { const gx = x + 0.2 * Math.sin(turn + (s > 0 ? 0 : 3)), gz = z + 0.2 * Math.cos(turn + (s > 0 ? 0 : 3)); kit.add(kit.turned([[0.001, 0], [0.03, 0], [0.004, 0.008], [0.004, 0.075], [0.03, 0.1], [0.035, 0.13], [0.03, 0.165]], 14), '#7c1f2c', { at: [gx, 0.763, gz], tint: (c, p) => { if (p.y < 0.85 || p.y > 0.9) c.set('#d8c8b8'); } }); }
    } else {
      cup(x + 0.17, 0.77, z + 0.09); kit.add(kit.tube(0.07, 0.05, 0.01, 20), '#fffaf2', { at: [x + 0.17, 0.767, z + 0.09] }).add(kit.turned([[0.001, 0], [0.03, 0], [0.036, 0.05], [0.02, 0.1], [0.024, 0.12]], 14), '#eef3f0', { at: [x - 0.06, 0.763, z - 0.05] });
      for (let k = 0; k < 5; k++) { const a = k * 1.26, q = [x - 0.06 + 0.05 * Math.cos(a), 0.985 + 0.02 * (k % 2), z - 0.05 + 0.05 * Math.sin(a)]; kit.add(pipe([[x - 0.06, 0.86, z - 0.05], q], 0.003, 4, 3), '#4f7f3f').add(kit.ball(0.024, 8), ['#ff8f7a', '#ffd166', '#ffffff'][k % 3], { at: q }); }
    }
  }
  // lamps on their cords
  for (const [x, y, z] of pendants) kit.add(kit.tube(0.006, 0.006, H - y, 5), '#1c1a19', { at: [x, (H + y) / 2, z] }).add(kit.turned([[0.02, 0.12], [0.05, 0.1], [0.15, -0.05], [0.17, -0.09], [0.16, -0.09], [0.045, 0.08], [0.001, 0.09]], 24), evening ? '#b0793a' : '#2f5a50', { at: [x, y, z], thin: true }).add(kit.ball(0.045, 12), '#fff0cf', { at: [x, y - 0.06, z], glow: 1.5 }).halo([x, y - 0.08, z], evening ? 1.15 : 0.6, evening ? '#ff9f45' : '#ffd08a', evening ? 0.5 : 0.28);
  // plants in the corners and hanging at the window
  const plant = (x, y, z, size, leaves) => { kit.add(kit.turned([[0.001, 0], [0.13, 0], [0.18, 0.3], [0.165, 0.3], [0.15, 0.25], [0.001, 0.25]], 20), '#c8694a', { at: [x, y, z], size, tint: (c, p) => { if (p.y > y + 0.24 * size && Math.hypot(p.x - x, p.z - z) < 0.12 * size) c.set('#3d2a1e'); } });
    for (let k = 0; k < leaves; k++) { const a = k * 2.4 + r(), d = 0.35 + 0.35 * r(), h = 0.55 + 0.75 * r(), pts = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [d * t * Math.cos(a), 0.26 + h * (1.55 * t - 0.72 * t * t), d * t * Math.sin(a)]; }); kit.add(strip(pts, (t) => (t < 0.35 ? 0.012 : 0.24 * Math.sin(Math.PI * Math.min(1, (t - 0.3) / 0.7)) + 0.004), [-Math.sin(a), 0, Math.cos(a)]), ['#3c7a45', '#4f9150', '#2d6440'][k % 3], { at: [x, y, z], size, thin: true }); } };
  for (const [x, z, s] of [[4.5, -3.75, 1.25], [-4.5, -1.1, 1.05], [4.5, 4.5, 1.2], [-1.4, -3.9, 0.7]]) { kit.under(x, z, 1.1 * s, 1.1 * s, 0.6); plant(x, 0, z, s, 15); }
  for (const [x, z] of [[X - 0.16, -1.5], [X - 0.16, -2.6], [X - 0.16, 1.6]]) plant(x, 0.74, z, 0.42, 11);

  kit.done(); let t = 0;
  return {
    group: kit.group, background: evening ? '#171223' : '#dfe6e6', fog: [evening ? '#2a1a18' : '#e9e2d6', 30, 60], dispose: kit.dispose,
    light: evening ? { key: 0.86, keyTint: 0xffc48a, rim: 2, rimTint: 0xff9a4c, room: 1 } : { key: 1.14, keyTint: 0xffeed6, rim: 1.4, rimTint: 0xfff0dc, room: 1 },
    update(dt) { if (!evening || calm() || !kit.glow) return; t += dt; kit.glow.material.opacity = 0.93 + 0.05 * Math.sin(t * 9) * Math.sin(t * 5.3) + 0.03 * Math.sin(t * 17); }, // the candles flicker
  };
}
