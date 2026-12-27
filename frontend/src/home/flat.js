// The flat itself (docs/MY_PLACE.md): one large room high over an evening city, with a wide steel window, and everything the plan puts into it. It is a place like
// those in places/, built from a plan (plan.js), so later the same function can build a friend's.
import * as THREE from 'three';
import { createKit, fade, grain, paint, soft } from '../places/kit.js';
import { boards } from '../places/things.js';
import { FLOORS, PIECES, WALLS } from './pieces.js';
import { ROOM, stand } from './plan.js';
import { buildPiece } from './shapes.js';
import { furnitureMaterial, shine, throughWindow } from './stuff.js';

const { x: X, z: Z, high: H } = ROOM, [WX, WY, WW, WH] = ROOM.window, [DX, , DW, DH] = ROOM.door;
const AIR = {
  evening: { sky: '#fff0e0', soil: '#8f7058', all: 0.5, window: '#93a9d8', windowPower: 0.4, glow: '#66779c', lamp: '#ffc68a', back: '#171210', shadow: 0.4, light: { key: 0.82, keyTint: 0xffcf9e, front: 2.4, frontTint: 0xffd2a6, rim: 1.9, rimTint: 0xa9bcff, room: 1 } },
  day: { sky: '#fdfbf6', soil: '#d8c7b0', all: 0.86, window: '#f2f7ff', windowPower: 0.7, glow: '#dfe9f2', lamp: '#fff2dc', back: '#b9b0a3', shadow: 0.26, light: { key: 1, keyTint: 0xfff4e6, front: 1.6, frontTint: 0xffecd8, rim: 1.5, rimTint: 0xe8f1ff, room: 1 } },
};

// ---- what is painted ----
function herringbone(g, w, h, r) { // blocks of 1 by 5, going on at the picture's edges: along a row two lie, two stand
  const s = w / 20, long = 5 * s; g.fillStyle = '#7d5c3e'; g.fillRect(0, 0, w, h);
  const plank = (x, y, up, v) => { g.save(); g.translate(x * s, y * s); if (up) { g.translate(s, 0); g.rotate(Math.PI / 2); } g.fillStyle = `hsl(${31 + 3 * v},${27 + 5 * v}%,${52 + 7 * v}%)`; g.fillRect(0.6, 0.6, long - 1.2, s - 1.2); for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(82,54,30,${0.04 + 0.08 * r()})`; g.lineWidth = 0.7 + r(); const y0 = s * (0.12 + 0.18 * k); g.beginPath(); g.moveTo(1, y0); g.bezierCurveTo(long * 0.3, y0 + 3 * (r() - 0.5), long * 0.7, y0 + 3 * (r() - 0.5), long - 1, y0); g.stroke(); } g.restore(); };
  for (let y = 0; y < 20; y++) for (const [x, up] of [[y, 0], [y + 10, 0], [y + 9, 1], [y + 19, 1]]) { const v = r(); for (const dx of [-20, 0]) for (const dy of up ? [0, -20] : [0]) plank((x % 20) + (x % 20 > 14 && !up ? dx : 0), y + (y > 14 ? dy : 0), up, v); }
}
const concrete = (g, w, h, r) => { g.fillStyle = '#a19b92'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, s = 40 + 150 * r(), c = i % 2 ? '255,250,240' : '60,54,48'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) soft(g, x + dx, y + dy, s, c, 0.05); } grain(g, w, h, r, 9000, 0.05, 0.05, 1.5); };
const FLOOR = [[boards(30, 36, 47), 3.4], [herringbone, 2.0], [boards(19, 34, 21), 3.4], [concrete, 4.2]];
function plaster(n) {
  return (g, w, h, r) => {
    g.fillStyle = WALLS[n][1]; g.fillRect(0, 0, w, h);
    if (n < 4) { for (let i = 0; i < 420; i++) { const x = r() * w, y = r() * h, c = i % 2 ? '255,246,230' : '50,34,22'; g.save(); g.translate(x, y); g.rotate(r() * 3); g.scale(2.4, 1); soft(g, 0, 0, 18 + 60 * r(), c, 0.03); g.restore(); } grain(g, w, h, r, 9000, 0.03, 0.04, 1.6); return; } // limewash: broad strokes over each other
    const n0 = 20, d = w / n0; for (let i = 0; i < n0; i++) { g.fillStyle = `hsl(${28 + 3 * r()},${32 + 5 * r()}%,${45 + 7 * r()}%)`; g.fillRect(i * d, 0, d, h); for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(66,36,14,${0.05 + 0.1 * r()})`; g.lineWidth = 0.8 + r(); const x = (i + r()) * d; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 5 * (r() - 0.5), h * 0.3, x + 5 * (r() - 0.5), h * 0.7, x, h); g.stroke(); } g.fillStyle = 'rgba(30,16,8,0.6)'; g.fillRect(i * d, 0, 2.5, h); }
  };
}
/** The town, for three rings one behind the other: 0 the sky and the far towers, 1 and 2 nearer houses with see-through sky. */
function town(ring, day) {
  return (g, w, h, r) => {
    if (!ring) {
      g.fillStyle = day ? fade(g, 0, 0, 0, h, [[0, '#8fb6d6'], [0.42, '#cfe0ea'], [0.62, '#f3e9da'], [1, '#d9d3ca']]) : fade(g, 0, 0, 0, h, [[0, '#0c1434'], [0.28, '#26305f'], [0.45, '#625377'], [0.56, '#b0766c'], [0.63, '#e0a577'], [0.7, '#80606a'], [1, '#2a2338']]); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { const x = r() * w, y = h * (0.1 + 0.42 * r()); g.save(); g.translate(x, y); g.scale(6 + 5 * r(), 1); for (let k = 0; k < 5; k++) soft(g, 9 * (r() - 0.5), 9 * (r() - 0.5), 7 + 11 * r(), day ? '255,255,255' : y > h * 0.36 ? '255,170,120' : '150,120,170', 0.13); g.restore(); }
      if (!day) for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(255,250,235,${0.25 + 0.6 * r()})`; const s = 0.8 + 1.2 * r() ** 4; g.fillRect(r() * w, h * 0.3 * r() ** 1.3, s, s); }
    } else g.clearRect(0, 0, w, h);
    const [base, vary, wide, cols] = [[0.62, 0.2, 34, day ? ['#a9b7c4', '#b7c0c8', '#9fb0bf'] : ['#4c4260', '#554964', '#413a56']], [0.7, 0.34, 78, day ? ['#93a0aa', '#a99f94', '#7f8f9b', '#b8ada0'] : ['#2a2742', '#302a47', '#25233b', '#352b45']], [0.86, 0.3, 170, day ? ['#77756f', '#8c8175', '#66717a'] : ['#15151f', '#191826', '#1c1822']]][ring];
    for (let x = -20 * r(); x < w;) {
      const b = wide * (0.55 + 0.9 * r()), top = h * (base - vary * r() ** 2.1), c = cols[Math.floor(r() * cols.length)]; g.fillStyle = c; g.fillRect(x, top, b, h - top); g.fillStyle = 'rgba(255,190,140,0.06)'; g.fillRect(x, top, b * 0.18, h - top);
      if (ring && r() < 0.5) { g.fillStyle = c; g.fillRect(x + b * 0.2, top - h * 0.018, b * 0.35, h * 0.02); if (r() < 0.5) g.fillRect(x + b * 0.4, top - h * 0.07, 2, h * 0.07); }
      const u = [4.6, 9, 17][ring], v = u * 1.35, m = u * 0.6; for (let a = x + m; a < x + b - u * 0.8; a += u) for (let y = top + m; y < h; y += v) { const lit = r() < (day ? 0.12 : [0.3, 0.32, 0.3][ring]); if (!day && !lit && ring < 2) continue; g.fillStyle = day ? (lit ? 'rgba(255,255,255,0.5)' : 'rgba(40,56,70,0.32)') : lit ? ['#ffd18a', '#ffbb66', '#ffe6bd', '#ffc88f', '#cfdcff'][Math.floor(r() * 5)] : '#1e1e2c'; g.globalAlpha = lit && !day ? 0.4 + 0.6 * r() : 1; g.fillRect(a, y, u * 0.55, v * 0.6); g.globalAlpha = 1; }
      x += b + (ring === 2 ? wide * 1.5 * r() ** 2 : r() < 0.2 ? 6 : 0);
    }
    if (!ring) { g.fillStyle = day ? fade(g, 0, h * 0.5, 0, h, [[0, 'rgba(236,232,224,0)'], [1, 'rgba(236,232,224,0.7)']]) : fade(g, 0, h * 0.45, 0, h * 0.95, [[0, 'rgba(232,140,96,0)'], [0.4, 'rgba(214,122,96,0.34)'], [1, 'rgba(80,50,80,0.5)']]); g.fillRect(0, 0, w, h); }
  };
}

/** A wall of width w with one hole [x, y, w, h], in the x-y plane, cut finely enough for the light on it. */
function wallShape(w, hole) {
  const cut = (from, to, more, step) => { const all = [from, ...more, to].sort((a, b) => a - b); return all.slice(1).flatMap((b, i) => { const n = Math.max(1, Math.round((b - all[i]) / step)); return Array.from({ length: n }, (_, k) => all[i] + ((b - all[i]) * k) / n); }).concat(to); };
  const xs = cut(-w / 2, w / 2, [-w / 2 + 0.25, w / 2 - 0.25, ...(hole ? [hole[0], hole[0] + hole[2]] : [])], 0.22), ys = cut(0, H, [0.25, H - 0.25, ...(hole && hole[1] ? [hole[1]] : []), ...(hole ? [hole[1] + hole[3]] : [])], 0.22), at = [], uv = [], nor = [], index = [];
  xs.forEach((x) => ys.forEach((y) => { at.push(x, y, 0); uv.push(x / 4, y / 4); nor.push(0, 0, 1); }));
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; if (hole && x > hole[0] && x < hole[0] + hole[2] && y > hole[1] && y < hole[1] + hole[3]) continue; const q = i * ys.length + j; index.push(q, q + ys.length, q + 1, q + ys.length, q + ys.length + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); return g;
}
/** A linen curtain, falling in folds. */
function curtain(w, h) {
  const g = new THREE.PlaneGeometry(w, h, 64, 6), at = g.attributes.position; for (let i = 0; i < at.count; i++) { const t = at.getX(i) / w, low = 0.5 - at.getY(i) / h; at.setZ(i, (0.045 + 0.012 * low) * Math.sin(t * 58 + 0.5 * Math.sin(t * 9)) + 0.012 * Math.sin(t * 23 + 2 * low)); } g.computeVertexNormals(); return g;
}
const hex = (c) => new THREE.Color(c);

/** The room without its furniture. Each wall is a group with all that hangs on it, so it can go when one looks from behind it. */
function shell(plan, light, uniforms, day, painted) {
  const kit = createKit(light), walls = [0, 1, 2, 3].map((i) => { const o = new THREE.Group(); o.name = `wall${i}`; kit.group.add(o); return o; }), dark = (q, k) => q.multiplyScalar(k);
  const edge = (d, s = 0.42) => 1 - 0.28 * Math.exp(-d / s), corner = (c, p) => dark(c, edge(X - Math.abs(p.x)) * edge(Z - Math.abs(p.z)) * edge(H - p.y, 0.3) * edge(p.y, 0.2)); // it is darker where walls meet
  const [draw, repeat] = FLOOR[plan.floor], floor = new THREE.PlaneGeometry(2 * X, 2 * Z, 48, 34).rotateX(-Math.PI / 2); for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getX(i) / repeat, a.position.getZ(i) / repeat);
  const f = kit.sheet(floor, painted(`floor${plan.floor}`, () => paint(1024, 1024, draw, { repeat: [1, 1] })), { name: 'floor', tint: (c, p) => dark(c, edge(X - Math.abs(p.x), 0.3) * edge(Z - Math.abs(p.z), 0.3)) }); f.renderOrder = 5; f.material.map.anisotropy = 8; shine(f.material, uniforms, FLOORS[plan.floor][1]);
  kit.sheet(new THREE.PlaneGeometry(2 * X, 2 * Z, 20, 14).rotateX(Math.PI / 2), paint(16, 16, (g) => { g.fillStyle = '#ece4d8'; g.fillRect(0, 0, 16, 16); }), { at: [0, H, 0], name: 'ceiling', tint: (c, p) => dark(c, edge(X - Math.abs(p.x)) * edge(Z - Math.abs(p.z))) });
  const lime = painted(`wall${plan.wall}`, () => paint(1024, 1024, plaster(plan.wall), { repeat: [1, 1] })), sides = [[2 * X, ROOM.window, [0, 0, -Z], 0], [2 * Z, null, [X, 0, 0], -Math.PI / 2], [2 * X, null, [0, 0, Z], Math.PI], [2 * Z, ROOM.door, [-X, 0, 0], Math.PI / 2]];
  sides.forEach(([w, hole, at, turn], i) => walls[i].add(kit.sheet(wallShape(w, hole), lime, { at, turn: [0, turn, 0], name: `plaster${i}`, tint: corner })));

  /** Hard things on wall i, as one mesh in its group. */
  const onWall = (i, make) => { const own = createKit(light), [, , at, turn] = sides[i], inside = { at, turn: [0, turn, 0] }; make((g, c, o = {}) => own.add(g, c, { inside, ...o }), own); own.done(); const m = own.group.getObjectByName('things'); kit.keep(m.geometry, m.material); walls[i].add(m); const s = own.group.getObjectByName('shadow'); s?.geometry.dispose(); s?.material.dispose(); };
  const trim = plan.wall === 4 ? '#8a6440' : `#${hex(WALLS[plan.wall][1]).multiplyScalar(0.86).getHexString()}`, box = (w, h, d, n = 1) => new THREE.BoxGeometry(w, h, d, n, 1, 1);
  onWall(0, (b) => {
    const steel = '#1d1c1b', long = 30; b(box(2 * X, 0.09, 0.018, long), trim, { at: [0, 0.045, 0.009] });
    for (const [w, h, x, y, d] of [[WW + 0.08, 0.06, WX + WW / 2, WY, 0.12], [WW + 0.08, 0.06, WX + WW / 2, WY + WH, 0.12], [0.06, WH, WX, WY + WH / 2, 0.12], [0.06, WH, WX + WW, WY + WH / 2, 0.12], [WW, 0.032, WX + WW / 2, WY + WH * 0.74, 0.05]]) b(box(w, h, d, Math.ceil(w * 4)), steel, { at: [x, y, -0.02] });
    for (let i = 1; i < 5; i++) b(box(0.032, WH, 0.05), steel, { at: [WX + (WW * i) / 5, WY + WH / 2, -0.02] });
    b(box(WW + 0.2, 0.035, 0.2, 24), '#d8d0c3', { at: [WX + WW / 2, WY - 0.03, 0.07] }); b(new THREE.CylinderGeometry(0.011, 0.011, WW + 1.2, 8).rotateZ(Math.PI / 2), steel, { at: [WX + WW / 2, 2.66, 0.12] });
    for (const [x, w] of [[WX - 0.2, 0.62], [WX + WW + 0.22, 0.66]]) b(curtain(w, 2.6), day ? '#e9e0d0' : '#dccfba', { at: [x, 1.345, 0.13], thin: true, tint: (c, p, n) => dark(c, 0.72 + 0.34 * Math.abs(n.z)) });
  });
  for (const i of [1, 2]) onWall(i, (b) => b(box(sides[i][0], 0.09, 0.018, 24), trim, { at: [0, 0.045, 0.009] }));
  onWall(3, (b) => { // the door, a little recessed, with a brass handle
    b(box(2 * Z - (DX + DW + Z), 0.09, 0.018, 20), trim, { at: [(DX + DW + Z) / 2, 0.045, 0.009] }); b(box(DX + Z, 0.09, 0.018, 4), trim, { at: [(DX - Z) / 2, 0.045, 0.009] });
    b(new THREE.PlaneGeometry(DW, DH, 6, 12), '#4a3326', { at: [DX + DW / 2, DH / 2, -0.05] }); for (const x of [DX, DX + DW]) b(box(0.05, DH + 0.05, 0.1), '#3a281e', { at: [x, DH / 2, 0] }); b(box(DW + 0.05, 0.05, 0.1), '#3a281e', { at: [DX + DW / 2, DH, 0] });
    for (let k = 1; k < 6; k++) b(box(0.006, DH, 0.004), '#2d1f17', { at: [DX + (DW * k) / 6, DH / 2, -0.048] }); b(new THREE.CylinderGeometry(0.009, 0.009, 0.34, 10), '#c39a55', { at: [DX + DW - 0.1, 1.05, -0.01] });
  });
  // the town, seen only through the window
  for (const [i, r, tall, y] of [[0, 27, 30, 2.4], [1, 19, 21, 0.6], [2, 12.5, 13, -1.4]]) {
    const map = painted(`town${i}${day}`, () => paint(2048, i ? 512 : 1024, town(i, day), { seed: 31 + 8 * i })), m = kit.mesh(new THREE.CylinderGeometry(r, r, tall, 48, 1, true, Math.PI * 0.5, Math.PI).translate(0, y, -Z), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, transparent: !!i, depthWrite: !i }), `town${i}`);
    map.repeat.set(-1, 1); map.wrapS = THREE.RepeatWrapping; m.renderOrder = i ? -9 + i : 8; throughWindow(m.material, uniforms);
  }
  const glass = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(WW, WH)), kit.keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: kit.keep(paint(256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = fade(g, 0, 0, w, h, day ? [[0, '#1a1c1e'], [0.4, '#000'], [1, '#111213']] : [[0, '#120c08'], [0.35, '#000'], [0.62, '#1a1008'], [1, '#050302']]); g.fillRect(0, 0, w, h); })) }))); glass.position.set(WX + WW / 2, WY + WH / 2, -Z); walls[0].add(glass);
  if (day) { // the sun on the floor, through the window
    const sun = kit.mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: paint(512, 256, (g, w, h) => { g.filter = 'blur(3px)'; g.transform(1, 0, 0.42, 1, 0, 0); for (let i = 0; i < 5; i++) for (const [y, t] of [[8, 62], [78, 150]]) { g.fillStyle = 'rgba(255,226,176,0.3)'; g.fillRect(14 + i * 74, y, 67, t); } }) }), 'sunlight'); sun.scale.set(5.6, 1, 2.6); sun.position.set(-0.55, 0.0135, -Z + 1.6); sun.renderOrder = -3;
  }
  kit.done(); return { kit, walls, shade: kit.group.getObjectByName('shadow') };
}

/** The light for a plan: the window's, and that of every lamp in it. */
function lightOf(plan) {
  const a = AIR[plan.light], day = plan.light === 'day', lamps = [-2.6, -0.2].map((x) => ({ at: [x, 1.5, -Z + 0.35], colour: a.window, power: a.windowPower, reach: day ? 2.4 : 1.7 }));
  lamps.push({ at: [0, H - 0.3, 0.6], colour: day ? '#fff8ec' : '#ffcf9a', power: day ? 0.2 : 0.34, reach: 2.8 });
  if (!day) for (const p of plan.pieces) { const l = PIECES[p.kind].lamp; if (!l || lamps.length > 10) continue; const s = stand(p), [x, y, z] = l.at; lamps.push({ at: [s.x + x * Math.cos(s.turn) + z * Math.sin(s.turn), y, s.z + z * Math.cos(s.turn) - x * Math.sin(s.turn)], colour: '#ffbd80', power: 0.9 * l.power, reach: l.reach }); }
  return { sky: a.sky, soil: a.soil, all: a.all, lamps, shadow: a.shadow, shadowColour: day ? 0x2a1c12 : 0x0c0705 };
}

/** @param plan () -> plan.js: read whenever something is built. Returns a place (places/index.js) with what furnishing needs. */
export function createFlat(plan) {
  const group = new THREE.Group(), pieces = new Map(), uniforms = { shift: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() }, lamp: { value: new THREE.Color() } }, material = furnitureMaterial(uniforms), eye = new THREE.Vector3(); group.name = 'place';
  const pictures = new Map(), painted = (key, make) => { if (!pictures.has(key)) pictures.set(key, make()); return pictures.get(key); };
  let room = null, light = null, held = null;
  const day = () => plan().light === 'day';
  const drop = (id) => { const b = pieces.get(id); if (b) { b.group.removeFromParent(); b.dispose(); pieces.delete(id); } };
  function put(p) { drop(p.id); const b = buildPiece(p, { light, material, lit: !day() }); pieces.set(p.id, b); b.plan = p; group.add(b.group); return b; }
  const api = {
    /** Ids left out of the picture, because they stand before somebody (between.js). */
    away: new Set(),
    group, background: AIR[plan().light].back, fog: [AIR[plan().light].back, 30, 60], get light() { return AIR[plan().light].light; }, pieces,
    /** All of it anew: other walls, another floor, another light, or a lamp stands elsewhere. */
    build() {
      const a = AIR[plan().light]; light = lightOf(plan()); uniforms.glow.value.set(a.glow); uniforms.lamp.value.set(a.lamp);
      if (room) { room.kit.group.removeFromParent(); room.kit.dispose(); } room = shell(plan(), light, uniforms, day(), painted); room.kit.group.name = 'room'; group.add(room.kit.group);
      for (const id of [...pieces.keys()]) drop(id); for (const p of plan().pieces) put(p);
    },
    /** A lamp was moved, put in or taken away. */
    relight() { api.build(); },
    put, drop,
    /** The piece that is being moved: it is shown where it would stand, paler when it cannot stay there. */
    hold(id) { held = id; },
    update(dt, camera) {
      const s = uniforms.shift.value.copy(group.position); if (room.shade) room.shade.position.set(-s.x, 0.017, -s.z); if (!camera) return;
      camera.getWorldPosition(eye).sub(s); const out = [eye.z < -Z, eye.x > X, eye.z > Z, eye.x < -X]; room.walls.forEach((w, i) => { w.visible = !out[i]; });
      const roof = eye.y > H - 0.05; // from above and from outside one looks past what would stand before everything
      for (const b of pieces.values()) { const k = PIECES[b.plan.kind], g = b.group.position; b.group.visible = b.id === held || !api.away.has(b.plan.id) && (k.on === 'wall' ? !out[b.plan.wall] : !(k.on === 'high' && roof) && !(b.high > 1.2 && ((out[0] && g.z < -Z + 0.9) || (out[1] && g.x > X - 0.9) || (out[2] && g.z > Z - 0.9) || (out[3] && g.x < -X + 0.9)))); }
    },
    dispose() { for (const id of [...pieces.keys()]) drop(id); room.kit.dispose(); pictures.forEach((m) => m.dispose()); material.dispose(); group.removeFromParent(); },
  };
  api.build(); return api;
}
