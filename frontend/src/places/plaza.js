// The square of the avatar world (docs/WORLD.md): a warm evening under a sky from deep blue to amber, polished stone that mirrors the shops, signs of our own, lights in
// the trees, a fountain with a moon on it. People walk about in it, so unlike the other places the middle is not free: the fountain stands there (FOUNTAIN is how far one has to stay away).
import * as THREE from 'three';
import { whole } from './ahead.js';
import { FINISH, createKit, dome, fade, grain, paint, pipe, seeded, smooth, soft } from './kit.js';
import { couch } from './things.js';
import { benchAt } from '../world/seats.js';

const COUCHES = [['#a13e2c', '#e3b56c'], ['#135a5c', '#d98a62'], ['#48306f', '#d9a7a0'], ['#a06a22', '#1f5560']]; // cloth, pillow
const STONE = '#cfc6bb', METAL = '#23202a', BRASS = '#c9974f', TEAK = '#b9743f';
const UP = new THREE.Vector3(0, 1, 0);
export const FOUNTAIN = 1.9, EDGE = 9;
const LAMPS = Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * Math.PI; return [7.4 * Math.sin(a), 7.4 * Math.cos(a)]; });

/** A lamp between the camera and the one who walks (who is always at the world's middle) is not drawn: it would stand large before everything. It fades within a step. */
function stepAside(material) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r);
    s.vertexShader = s.vertexShader.replace('void main() {', `varying float vAside; void main() {
      float lampAt = (floor(atan(position.x, position.z) / 0.7853982) + 0.5) * 0.7853982; vec2 lamp = 7.4 * vec2(sin(lampAt), cos(lampAt)), eye = cameraPosition.xz, way = -normalize(eye + 1e-5);
      vAside = distance(position.xz, lamp) < 0.3 ? smoothstep(-0.45, -0.35, dot((modelMatrix * vec4(lamp.x, 0.0, lamp.y, 1.0)).xz, way)) : 1.0;`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vAside; void main() { if (vAside < 0.99 && vAside <= fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453)) discard;');
  };
}

/** Dusk just after the sun is gone: amber at the horizon, a breath of rose, then blue. One side of the town is brighter. */
function sky(g, w, h, r) {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#070c22'], [0.24, '#0f1c44'], [0.33, '#1f3468'], [0.4, '#3d4d82'], [0.443, '#7f6184'], [0.474, '#cc7560'], [0.505, '#ffb062'], [1, '#2a2438']]); g.fillRect(0, 0, w, h);
  for (const x of [-0.125, 0.875]) { g.save(); g.translate(x * w, h * 0.49); g.scale(2.4, 1); soft(g, 0, 0, h * 0.12, '255,214,140', 0.8); g.restore(); }
  for (let i = 0; i < 170; i++) { const y = h * 0.36 * r(); g.fillStyle = `rgba(255,244,255,${(0.2 + 0.7 * r() ** 3) * (1 - y / (h * 0.37))})`; g.beginPath(); g.arc(r() * w, y, 0.35 + 0.6 * r() ** 4, 0, 7); g.fill(); }
  for (let i = 0; i < 22; i++) { const cx = r() * w, cy = h * (0.36 + 0.115 * r()), low = cy > h * 0.42, parts = Array.from({ length: 4 }, () => [r(), r(), r()]); for (const off of [-w, 0, w]) for (const [a, b, c] of parts) { g.save(); g.translate(cx + off + (a - 0.5) * 0.12 * w, cy + b * 0.02 * h); g.scale(8, 1); soft(g, 0, 0, h * (0.014 + 0.018 * c), low ? '255,176,120' : '196,112,136', 0.2); g.restore(); } }
  for (const [n, high, colour] of [[90, 0.034, '#6d5272'], [70, 0.024, '#3a3558']]) for (let i = 0; i < n; i++) { // the town far off, with its lights
    const x = (i / n) * w, wide = (0.7 + 0.6 * r()) * w / n, top = h * (0.502 - high * (0.35 + 0.65 * r())); g.fillStyle = colour; g.fillRect(x, top, wide, h * 0.52 - top); if (r() < 0.25) g.fillRect(x + wide * 0.45, top - 5, 1, 5); g.fillStyle = 'rgba(255,214,140,0.85)'; for (let k = 0; k < 5; k++) if (r() < 0.6) g.fillRect(x + wide * r() * 0.85, top + 2 + (h * 0.5 - top) * r(), 1, 1);
  }
}
/** The floor: rings of dark polished stone with lines of brass, a star of coloured stone round the fountain, a round carpet under every couch. 20.6 metres across. */
function ground(g, w, h, r) {
  const c = w / 2, m = w / 20.6, ring = (d, wide, colour) => { g.strokeStyle = colour; g.lineWidth = wide * m; g.beginPath(); g.arc(c, c, d * m, 0, 7); g.stroke(); };
  g.fillStyle = '#1c1a2a'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 15; k++) {
    const r0 = 1.6 + k * 0.56, r1 = r0 + 0.55, n = 8 * Math.round((2 * Math.PI * r0) / 0.95 / 8);
    for (let i = 0; i < n; i++) {
      const a0 = ((i + (k % 2) / 2) / n) * 2 * Math.PI, gap = 0.006 / r0, a1 = a0 + (2 * Math.PI) / n;
      g.fillStyle = `hsl(${228 + 30 * r()},${10 + 8 * r()}%,${23 + 8 * r() + (k > 8 ? 5 : 0)}%)`;
      g.beginPath(); g.arc(c, c, r1 * m, a0 + gap, a1 - gap); g.arc(c, c, r0 * m, a1 - gap, a0 + gap, true); g.fill();
    }
  }
  const petal = (a, from, to, wide, colour) => { g.save(); g.translate(c, c); g.rotate(a); g.fillStyle = colour; g.strokeStyle = '#a98e68'; g.lineWidth = 0.03 * m; g.beginPath(); g.moveTo(0, from * m); g.lineTo(wide * m, (from + (to - from) * 0.34) * m); g.lineTo(0, to * m); g.lineTo(-wide * m, (from + (to - from) * 0.34) * m); g.closePath(); g.fill(); g.stroke(); g.restore(); };
  for (let i = 0; i < 8; i++) petal(((i + 0.5) / 8) * 2 * Math.PI, 1.7, 4.6, 0.52, '#1d4650'); for (let i = 0; i < 8; i++) petal((i / 8) * 2 * Math.PI, 1.7, 5.9, 0.62, i % 2 ? '#5e3029' : '#6b4a2c');
  ring(1.95, 0.5, '#2a2b44'); for (const [d, wide] of [[2.2, 0.05], [6.1, 0.05], [6.32, 0.03], [9.35, 0.06]]) ring(d, wide, '#a98e68');
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * Math.PI, x = c + 8.1 * m * Math.sin(a), y = c + 8.1 * m * Math.cos(a); for (const [d, colour] of [[1.35, COUCHES[i][1]], [1.27, COUCHES[i][0]], [1.0, COUCHES[i][1]], [0.94, COUCHES[i][0]], [0.5, COUCHES[i][1]], [0.44, '#d9cbb8']]) { g.fillStyle = colour; g.beginPath(); g.arc(x, y, d * m, 0, 7); g.fill(); } } // the couches 0, 2, 4, 6 of world/seats.js
  for (let i = 0; i < 90; i++) { const a = r() * 6.3, d = 9.4 * m * Math.sqrt(r()); soft(g, c + d * Math.sin(a), c + d * Math.cos(a), 30 + 90 * r(), i % 2 ? '24,12,44' : '255,214,220', 0.08); }
  grain(g, w, h, r, 40000, 0.1, 0.1, 1.2);
}
/** Four floors of windows, eight side by side, over a row of lit shops (the lowest fifth): a café, flowers, records and games, sweets. The walls get their colour from the house. */
function front(g, w, h, r) {
  const bay = w / 8, floor = h / 5, k = w / 1024; g.fillStyle = '#a79fae'; g.fillRect(0, 0, w, h); grain(g, w, h, r, 30000, 0.1, 0.08, 2);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 8; x++) {
      const x0 = x * bay + bay * 0.25, y0 = y * floor + floor * 0.16, ww = bay * 0.5, hh = floor * 0.68, on = r() < 0.62, flap = bay * 0.15;
      g.fillStyle = '#e9dfe6'; g.beginPath(); g.roundRect(x0 - 5 * k, y0 - 6, ww + 10 * k, hh + 12, [ww * 0.5, ww * 0.5, 0, 0]); g.fill();
      g.fillStyle = on ? fade(g, 0, y0, 0, y0 + hh, [[0, ['#ffe2a0', '#ffcf86', '#ffd9c0'][Math.floor(r() * 3)]], [1, '#e08a45']]) : fade(g, 0, y0, 0, y0 + hh, [[0, '#8a6a78'], [0.4, '#3b4668'], [1, '#161c33']]); g.beginPath(); g.roundRect(x0, y0, ww, hh, [ww * 0.5, ww * 0.5, 0, 0]); g.fill();
      if (on) { g.fillStyle = 'rgba(140,60,40,0.35)'; const cut = ww * (0.1 + 0.16 * r()); g.fillRect(x0, y0 + ww * 0.5, cut, hh - ww * 0.5); g.fillRect(x0 + ww - cut, y0 + ww * 0.5, cut, hh - ww * 0.5); }
      g.fillStyle = '#2b2630'; g.fillRect(x0 + ww / 2 - 1.5 * k, y0, 3 * k, hh); g.fillRect(x0, y0 + hh * 0.4, ww, 3);
      g.fillStyle = '#5f6068'; for (const s of [x0 - 5 * k - flap, x0 + ww + 5 * k]) { g.fillRect(s, y0 + ww * 0.3, flap, hh - ww * 0.3); } g.fillStyle = 'rgba(0,0,0,0.18)'; for (const s of [x0 - 5 * k - flap, x0 + ww + 5 * k]) for (let i = 0; i < 9; i++) g.fillRect(s + 2, y0 + ww * 0.3 + 4 + i * ((hh - ww * 0.3) / 9), flap - 4, 2);
      if ((x + y) % 2) { g.fillStyle = '#5a4238'; g.fillRect(x0 - 6 * k, y0 + hh - 2, ww + 12 * k, 12); for (let i = 0; i < 34; i++) { g.fillStyle = ['#d9675f', '#e8c987', '#4f8a5f', '#3f7a55', '#386b4c'][Math.floor(r() * 5)]; g.beginPath(); g.arc(x0 - 6 * k + r() * (ww + 12 * k), y0 + hh - 3 - 9 * r(), 3 + 2 * r(), 0, 7); g.fill(); } }
    }
    g.fillStyle = 'rgba(60,30,70,0.35)'; g.fillRect(0, (y + 1) * floor - 4, w, 4); g.fillStyle = 'rgba(255,240,245,0.5)'; g.fillRect(0, (y + 1) * floor - 9, w, 5);
  }
  const y0 = 4 * floor; g.fillStyle = '#1d1a26'; g.fillRect(0, y0, w, floor); g.save(); g.scale(2, 1); // a metre is twice as many dots wide as high
  for (let x = 0; x < 4; x++) {
    const x0 = x * bay + 7, ww = bay - 14, top = y0 + 34, hh = floor - 50, low = top + hh, light = [['#fff0c2', '#f7b45c', '#8f4a2a'], ['#fff2dc', '#e9b98c', '#6d4a48'], ['#b9b4ff', '#5a50c8', '#1f1a55'], ['#fdf6e0', '#a9d8c4', '#2f6f74']][x];
    g.save(); g.beginPath(); g.roundRect(x0, top, ww, hh, 8); g.clip(); g.fillStyle = fade(g, 0, top, 0, low, [[0, light[0]], [0.5, light[1]], [1, light[2]]]); g.fillRect(x0, top, ww, hh);
    const shelf = (from, to, rows, paintOne) => { for (let q = 0; q < rows; q++) { const y = top + 44 + q * 30; g.fillStyle = 'rgba(60,24,50,0.55)'; g.fillRect(x0 + ww * from, y, ww * (to - from), 3); for (let at = x0 + ww * from + 8; at < x0 + ww * to - 8; at += 13 + 5 * r()) paintOne(at, y, r()); } };
    if (x === 0) { shelf(0.03, 0.32, 3, (a, y, v) => { g.fillStyle = ['#8a3f2c', '#fff3dc', '#c85a3c', '#4f7a6a'][Math.floor(v * 4)]; g.beginPath(); g.roundRect(a - 5, y - 12, 9, 12, 2); g.fill(); }); }
    if (x === 1) for (let i = 0; i < 420; i++) { const a = r(), b = r(); g.fillStyle = ['#d8486a', '#f0c25a', '#fff6ee', '#2c6b47', '#2f7a52', '#1f5a3c', '#3d8558', '#e0764a'][Math.floor(r() * 8)]; g.beginPath(); g.arc(x0 + ww * a, low - 6 - hh * (0.08 + 0.5 * Math.abs(Math.sin(a * 9.4))) * b, 2.5 + 3.5 * r(), 0, 7); g.fill(); }
    if (x === 2) for (let i = 0; i < 6; i++) { const a = x0 + ww * (0.06 + 0.155 * i), t = low - 84 - 6 * (i % 2); g.fillStyle = '#170c40'; g.beginPath(); g.roundRect(a, t, ww * 0.13, 90, [8, 8, 0, 0]); g.fill(); g.fillStyle = ['#7fe3ee', '#f07fae', '#f2cf72'][i % 3]; g.beginPath(); g.roundRect(a + 6, t + 14, ww * 0.13 - 12, 26, 3); g.fill(); g.fillStyle = '#ff5f7a'; for (let j = 0; j < 3; j++) g.fillRect(a + 8 + 6 * j, t + 50, 3, 4); }
    if (x === 3) { shelf(0.04, 0.96, 2, (a, y, v) => { g.fillStyle = ['#ff8fb0', '#ffe08a', '#fff', '#b58aff'][Math.floor(v * 4)]; g.beginPath(); g.arc(a, y - 9, 6, 0, 7); g.fill(); g.fillStyle = '#c98a4f'; g.beginPath(); g.moveTo(a - 5, y - 7); g.lineTo(a + 5, y - 7); g.lineTo(a, y); g.fill(); }); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x0, low - 34, ww, 34); }
    if (x !== 1) for (let i = 0; i < 4; i++) { // people inside, seen through the glass: soft and dim, as through a window at night, not cut out
      const px = x0 + ww * ((x === 0 ? 0.42 : 0.1) + (x === 0 ? 0.55 : 0.85) * ((i + 0.5 * r()) / 4)), s = 13 + 4 * r(), y = low - 46 - 9 * (i % 3), deep = 0.3 + 0.18 * r();
      soft(g, px, y, s * 0.95, '52,22,46', deep + 0.12); const body = g.createLinearGradient(0, y + 6, 0, low); body.addColorStop(0, `rgba(52,22,46,${deep})`); body.addColorStop(1, 'rgba(52,22,46,0)');
      g.fillStyle = body; g.beginPath(); g.ellipse(px, y + 6 + (low - y) * 0.42, s * 1.05, (low - y) * 0.48, 0, 0, 7); g.fill();
    }
    { const sheen = g.createLinearGradient(x0, top, x0 + ww * 0.7, low); sheen.addColorStop(0, 'rgba(255,255,255,0.2)'); sheen.addColorStop(0.35, 'rgba(255,255,255,0.04)'); sheen.addColorStop(0.36, 'rgba(255,255,255,0.1)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = sheen; g.fillRect(x0, top, ww, hh); } // the glass between
    for (let i = 0; i < 6; i++) { const a = x0 + ww * ((i + 0.5) / 6); g.fillStyle = 'rgba(60,24,50,0.7)'; g.fillRect(a - 1, top, 2, 16); soft(g, a, top + 20, 20, '255,250,230', 1); }
    g.restore(); g.fillStyle = '#b98d4e'; for (const p of [0, 0.36, 0.64, 1]) g.fillRect(x0 + (ww - 3) * p, top, 3, hh); g.fillRect(x0, top - 4, ww, 5); g.fillRect(x0, low - 2, ww, 5);
  }
  g.restore();
}
/** The names over the shops, as tubes of light; two of them side by side in four rows. */
const SIGNS = [['Moonbeam', '#ffb45c'], ['Petal & Co', '#ff8a9c'], ['Loop Records', '#8c8bff'], ['Two Scoops', '#6fe0cf'], ['Late Table', '#ffa05c'], ['Wildflower', '#ff8f86'], ['Night Arcade', '#6fcfff'], ['Sugar Hour', '#ffd27a']];
function names(g, w, h) {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach(([text, colour], i) => {
    const x = (i % 2 + 0.5) * w / 2, y = (Math.floor(i / 2) + 0.5) * h / 4; g.font = i % 4 < 2 ? 'italic 700 74px Georgia, "DejaVu Serif", serif' : '800 62px "Trebuchet MS", "DejaVu Sans", sans-serif'; const wide = w / 2 - 60;
    g.shadowColor = colour; g.strokeStyle = colour; g.lineWidth = 7; g.lineJoin = 'round'; for (const blur of [30, 14]) { g.shadowBlur = blur; g.strokeText(text, x, y, wide); } g.shadowBlur = 0; g.fillStyle = '#fff6ee'; g.fillText(text, x, y, wide);
  });
}
/** What the polished floor mirrors, all round and 16 metres high: the lit shops, the walls over them, the sky. */
const mirrored = (row) => (g, w, h) => {
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#25376e'], [0.3, '#6a5a86'], [0.55, '#d98260'], [1, '#ffc070']]); g.fillRect(0, 0, w, h);
  const y = (metres) => h * (1 - metres / 16);
  for (const { a, d, wide, high, tint, shops } of row) for (const off of [-1, 0, 1]) {
    const mid = (a / (2 * Math.PI) + off) * w, half = (Math.atan(wide / 2 / d) / (2 * Math.PI)) * w; g.fillStyle = tint; g.fillRect(mid - half, y(high), 2 * half, h);
    g.fillStyle = 'rgba(255,190,110,0.5)'; for (let i = 0; i < 4; i++) g.fillRect(mid - half + (i + 0.3) * half / 2, y(high - 0.8), half * 0.2, y(4.7) - y(high - 0.8));
    shops.forEach((n, i) => { const x = mid - half * (i ? 0 : 1); g.fillStyle = ['#ffb860', '#ffcf9a', '#7a74f0', '#b4e6d0'][n % 4]; g.fillRect(x + 1, y(3.1), half - 2, h); });
  }
};
/** The floor is polished: over its picture lies what stands round it, upside down, the more so the flatter one looks. All of it is worked out, nothing is drawn twice. */
function polish(material, picture) {
  material.onBeforeCompile = (s) => {
    s.uniforms.round = { value: picture };
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vOn, vEye; void main() { vOn = position; vEye = (cameraPosition - modelMatrix[3].xyz) * mat3(modelMatrix);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D round; varying vec3 vOn, vEye;
      float reach(vec2 p, vec2 d, float far) { float b = dot(p, d); return -b + sqrt(max(0.0, b * b - dot(p, p) + far * far)); }
      vec3 mirror() {
        vec3 way = normalize(vOn - vEye); float flat1 = max(1e-3, length(way.xz)), up = -way.y / flat1; vec2 p = vOn.xz, d = way.xz / flat1;
        d = normalize(d + 0.006 * vec2(sin(p.x * 7.0 + p.y * 3.0), sin(p.y * 8.0 - p.x * 2.0)));
        float hedge = up * reach(p, d, 10.1), y = up * reach(p, d, 23.4); vec2 hit = p + d * reach(p, d, 23.4);
        vec3 c = textureLod(round, vec2(atan(hit.x, hit.y) / 6.2831853, clamp(y / 16.0, 0.01, 0.99)), 2.6).rgb;
        c = mix(vec3(0.10, 0.10, 0.10), c, smoothstep(0.85, 1.15, hedge));
        for (int i = 0; i < 8; i++) { float a = (float(i) + 0.5) * 0.7853982; vec2 to = 7.4 * vec2(sin(a), cos(a)) - p; float on = dot(to, d), side = to.x * d.y - to.y * d.x, high = up * on - 2.62; c += step(0.0, on) * exp(-side * side * 55.0 - high * high * 1.6) * vec3(0.75, 0.4, 0.18) * (1.0 - smoothstep(0.25, 0.75, up)); } // fainter close by: there a bright streak looks like somebody standing; the moon is left out for that
        return c * (0.12 + 0.95 * pow(1.0 - min(1.0, -way.y), 2.6)) * (1.0 - smoothstep(9.45, 9.75, length(p)));
      }
      void main() {`).replace('#include <opaque_fragment>', 'outgoingLight += mirror();\n#include <opaque_fragment>');
  };
}
/** A spray of leaves on nothing: trees and hedges are made of many. */
function leaves(g, w, h, r) {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.3, d = w * 0.41 * Math.sqrt(r()), l = w * (0.045 + 0.04 * r()), v = 120 + 110 * (i / 150) + 25 * r(); g.save(); g.translate(w / 2 + d * Math.sin(a), h / 2 + d * Math.cos(a)); g.rotate(r() * 6.3);
    g.fillStyle = `rgb(${v * 0.95},${v},${v * 0.86})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.75, l, 0); g.quadraticCurveTo(0, l * 0.75, -l, 0); g.fill(); g.strokeStyle = 'rgba(40,55,35,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
  }
}

/** Shapes with a picture, in one mesh: four corners at a time, each { at, uv, normal, colour }. */
function quads() {
  const at = [], uv = [], normal = [], colour = [], index = [];
  return {
    add(corners, uvs, n, c) { const k = at.length / 3; corners.forEach((p, i) => { at.push(...p); uv.push(...uvs[i]); normal.push(...(Array.isArray(n[0]) ? n[i] : n)); const v = Array.isArray(c) ? c[i] : c; colour.push(v.r, v.g, v.b); }); index.push(k, k + 1, k + 2, k, k + 2, k + 3); },
    build() { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', at, 3], ['uv', uv, 2], ['normal', normal, 3], ['color', colour, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(index); return g; },
  };
}
/** The houses round the square, in sixteen places with a street in every fourth, and the town behind them. Returns the near row, for the floor to mirror. */
function* houses(kit, r) {
  const q = quads(), names2 = quads(), WALL = ['#d59a80', '#8ba3b0', '#dfc39c', '#a99bb4', '#c48f84', '#e4d8c6'], one = new THREE.Color(1, 1, 1), row = [];
  const house = (a, d, w, floors, deep, near, n0 = 0, haze = 0) => {
    const s = Math.sin(a), c = Math.cos(a), put = (x, y, z) => [s * (d + z) + c * x, y, c * (d + z) - s * x], F = 3.1, base = near ? 3.9 : 0, H = base + floors * F, first = near ? n0 % 4 : Math.floor(r() * 4), u0 = first / 4, wash = WALL[near ? (n0 * 5) % 6 : Math.floor(r() * 6)], tint = new THREE.Color(wash).multiplyScalar(near ? 0.6 : 0.4); if (!near) tint.lerp(new THREE.Color('#2b335c'), 0.6).lerp(new THREE.Color('#7a5570'), haze);
    const wall = (x0, z0, x1, z1, n, k) => {
      const len = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.95)) / 8, up = tint.clone().multiplyScalar(k), lit = one.clone().multiplyScalar(1.15 * k);
      if (near) q.add([put(x0, 0, z0), put(x1, 0, z1), put(x1, base, z1), put(x0, base, z0)], [[u0, 0.002], [u0 + len, 0.002], [u0 + len, 0.198], [u0, 0.198]], n, lit);
      for (let f = 0; f < floors; f += 4) { const m = Math.min(4, floors - f), y0 = base + f * F, y1 = y0 + m * F, shift = u0 + (f / 4) * 0.375, dim = up.clone().multiplyScalar(0.7), glow = up.clone().multiplyScalar(near ? 1.35 : 1.1); q.add([put(x0, y0, z0), put(x1, y0, z1), put(x1, y1, z1), put(x0, y1, z0)], [[shift, 0.2], [shift + len, 0.2], [shift + len, 0.2 + 0.2 * m], [shift, 0.2 + 0.2 * m]], n, [glow, glow, dim, dim]); }
    };
    wall(w / 2, 0, -w / 2, 0, [-s, 0, -c], 1); wall(-w / 2, 0, -w / 2, deep, [-c, 0, s], 0.6); wall(w / 2, deep, w / 2, 0, [c, 0, -s], 0.6);
    const inside = { at: [s * d, 0, c * d], turn: [0, a, 0] }, edge = near ? '#a89c92' : haze ? '#4a3d5e' : '#2c3156';
    kit.add(kit.box(w + 0.5, 0.35, deep + 0.5), edge, { at: [0, H + 0.15, deep / 2], inside, floor: false }); if (!near) return;
    kit.add(kit.box(w + 0.24, 0.16, 0.3), edge, { at: [0, base, 0], inside, floor: false }).add(kit.box(w, 0.05, 0.06), '#ffcf8a', { at: [0, H - 0.06, -0.2], inside, glow: 1.5 }); // a line of light under the roof
    for (let k = 0; k < 2; k++) { // over each shop its cloth and its name
      const n = (first + k) % 4, x = w / 2 - (k + 0.5) * (w / 2), wide = w / 2 - 0.5, sign = n + (n0 % 3 === 1 ? 4 : 0), [, colour] = SIGNS[sign], [u, v] = [(sign % 2) / 2, 1 - (Math.floor(sign / 2) + 1) / 4], half = 1.75;
      kit.add(kit.box(wide, 0.05, 1.25), ['#8c3527', '#7a2f4a', '#33307c', '#1d625e'][n], { at: [x, 3.02, -0.55], turn: [-0.5, 0, 0], inside, glow: 0.62 }).add(kit.box(wide, 0.2, 0.03), ['#a8452f', '#94405a', '#423f96', '#2a7a74'][n], { at: [x, 2.62, -1.1], inside, glow: 0.7 }).add(kit.box(wide, 0.025, 0.04), '#e0b468', { at: [x, 2.51, -1.1], inside, glow: 0.9 });
      names2.add([put(x + half, 3.98, -0.32), put(x - half, 3.98, -0.32), put(x - half, 4.86, -0.32), put(x + half, 4.86, -0.32)], [[u, v], [u + 0.5, v], [u + 0.5, v + 0.25], [u, v + 0.25]], [-s, 0, -c], one);
      kit.halo(put(x, 4.4, -0.5), 5, colour, 0.2).halo(put(x, 1.6, -1.2), 5.5, ['#ffb45c', '#ffc08a', '#6f6aff', '#8fdcc4'][n], 0.18);
    }
    row.push({ a, d, wide: w, high: H, tint: `#${tint.clone().multiplyScalar(0.8).getHexString()}`, shops: [first, first + 1] });
  };
  let n = 0; for (let i = 0; i < 16; i++) if (i % 4 !== 2) { house((i / 16) * 2 * Math.PI, 23.5, 8.7, i % 4 === 0 ? 2 : 1, 5, true, n++); yield; }
  for (let i = 0; i < 28; i++) { const a = ((i + 0.3 + 0.4 * r()) / 28) * 2 * Math.PI, street = Math.abs(((a / (Math.PI / 2)) % 1) - 0.5) < 0.09; if (!street) house(a, 35 + 4 * r(), 8 + 2 * r(), 3 + Math.floor(r() * 3), 5, false); } // the streets stay open to the sky
  for (let k = 0; k < 4; k++) for (const side of [-1, 1]) for (const [off, d, w, floors, haze] of [[0.13, 45, 6, 2, 0.2], [0.075, 47, 4, 1, 0.36]]) { // down every street the town steps down on both sides, paler the further off: the sky has no straight edge
    const a = (k + 0.5) * (Math.PI / 2) + side * (off + 0.012 * ((k + floors) % 2)), top = floors * 3.1 + 0.3, at = [d * Math.sin(a), 0, d * Math.cos(a)], inside = { at, turn: [0, a, 0] }; house(a, d, w, floors, 4, false, 0, haze);
    if (floors === 2) kit.add(kit.tube(0.75, 0.75, 1.3, 9), '#4a3d5e', { at: [side * 0.8, top + 1.4, 1.5], inside, floor: false }).add(kit.tube(0.02, 0.95, 0.7, 9), '#40355a', { at: [side * 0.8, top + 2.4, 1.5], inside, floor: false }).add(kit.box(1, 0.8, 1), '#352c4a', { at: [side * 0.8, top + 0.35, 1.5], inside, floor: false }); // a water tower
    else kit.add(kit.box(1.4, 1.1, 1.4), '#443a5c', { at: [-side * 1.2, top + 0.5, 1.6], inside, floor: false });
  }
  yield; const map = paint(2048, 1024, front, { seed: 23, repeat: [1, 1] }); yield; const shine = paint(1024, 512, names); map.anisotropy = 8;
  kit.mesh(q.build(), new THREE.MeshBasicMaterial({ map, vertexColors: true }), 'houses');
  kit.mesh(names2.build(), new THREE.MeshBasicMaterial({ map: shine, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 'names');
  return row;
}
/** Trees and hedges: leaves on cards, lit as if they were one round crown. */
function* green(kit, r, lamps) {
  const q = quads(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color(), p = new THREE.Vector3(), warm = new THREE.Color('#ffc08a');
  const card = (x, y, z, size, out, colour, deep) => {
    n.set(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(out, 0.7).normalize(); a.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); b.crossVectors(n, a);
    p.set(x, y, z); c.set(colour).multiplyScalar(deep * (0.36 + 0.3 * Math.max(0, out.y) + 0.16 * r())); let near = 0; for (const [lx, lz] of lamps) near += 1 / (1 + ((x - lx) ** 2 + (y - 2.7) ** 2 + (z - lz) ** 2) / 3.2); const base = new THREE.Color(colour); c.r += base.r * warm.r * near * 1.25; c.g += base.g * warm.g * near * 1.25; c.b += base.b * warm.b * near * 1.25;
    const h = size / 2; q.add([[-h, -h], [h, -h], [h, h], [-h, h]].map(([u, v]) => [x + a.x * u + b.x * v, y + a.y * u + b.y * v, z + a.z * u + b.z * v]), [[0, 0], [1, 0], [1, 1], [0, 1]], [out.x, out.y, out.z], c.clone());
  };
  const out = new THREE.Vector3();
  for (let i = 0; i < 8; i++) { // the trees, two at every street, in blossom or in leaf, full of small lights
    const at = (Math.floor(i / 2) + 0.5) * (Math.PI / 2) + (i % 2 ? 0.31 : -0.31), d = 14 + 1.2 * r(), x = d * Math.sin(at), z = d * Math.cos(at), t = 0.98 + 0.2 * r(), tall = 3.7 * t, colour = ['#ff8fa8', '#4b7f5c', '#5f8a58', '#437a62'][(i + (i >> 1)) % 4], lean = 0.25 * (r() - 0.5);
    for (let k = 0; k < 34; k++) { const e = k * 0.9, y = 0.25 + k * 0.066 * t; kit.halo([x + 0.16 * t * Math.sin(e), y, z + 0.16 * t * Math.cos(e)], 0.27, '#ffbc70', 0.95); } // wound round the trunk
    for (let k = 0; k < 70; k++) { out.set(r() - 0.5, r() - 0.6, r() - 0.5).normalize(); kit.halo([x + lean + out.x * 2.2 * t, tall + 0.1 + out.y * 1.85 * t, z + out.z * 2.2 * t], 0.42 + 0.2 * r(), '#ffcf8c', 1); }
    kit.add(pipe([[x, 0, z], [x + lean * 0.4, tall * 0.4, z], [x + lean, tall * 0.8, z + lean * 0.5]], 0.12 * t, 7, 6), '#4a3d33').under(x, z, 2.4, 2.4, 0.5);
    for (let k = 0; k < 5; k++) { const e = k * 1.26 + r(), l = (0.8 + 0.5 * r()) * t; kit.add(pipe([[x + lean * 0.7, tall * 0.56, z], [x + lean + 0.55 * l * Math.sin(e), tall * 0.76, z + 0.55 * l * Math.cos(e)], [x + lean + l * Math.sin(e), tall * (0.92 + 0.12 * r()), z + l * Math.cos(e)]], 0.045 * t, 5, 5), '#43372e', { floor: false }); }
    const lumps = Array.from({ length: 7 }, (_, k) => { const e = k * 2.4, w = k ? 0.95 * t : 0; return [x + lean + w * Math.sin(e), tall + (k ? 0.45 * Math.sin(k * 1.9) : 0.55) * t, z + lean * 0.5 + w * Math.cos(e), (k ? 0.92 : 1.2) * t]; });
    for (const [lx, ly, lz, s] of lumps) for (let k = 0; k < 34; k++) { out.set(r() - 0.5, r() - 0.42, r() - 0.5).normalize(); const f = 0.55 + 0.45 * r(); card(lx + out.x * s * f, ly + out.y * s * f * 0.85, lz + out.z * s * f, (0.75 + 0.35 * r()) * t, out, colour, 0.55 + 0.45 * f); }
    yield;
  }
  const usual = r; r = seeded(77); // a slim poplar at every corner where a street leaves: the sky ends in leaves there, not at a wall
  for (let k = 0; k < 4; k++) { for (const side of [-1, 1]) {
    const at = (k + 0.5) * (Math.PI / 2) + side * (0.165 + 0.012 * r()), d = 21.4 + r(), x = d * Math.sin(at), z = d * Math.cos(at), tall = 8.4 + 1.6 * r(); kit.add(kit.tube(0.1, 0.17, 2.4, 7), '#43372e', { at: [x, 1.2, z] });
    for (let i = 0; i < 190; i++) { const u = (i + r()) / 190, wide = 1.05 * Math.sin(Math.PI * Math.min(1, 0.14 + 0.86 * u) ** 0.75) + 0.08; out.set(r() - 0.5, 0.25 * r(), r() - 0.5).normalize(); const f = wide * (0.55 + 0.45 * r()); card(x + out.x * f, 1.3 + u * (tall - 1.3), z + out.z * f, 0.95 - 0.3 * u, out, k % 2 ? '#3f6f58' : '#44745a', 0.62 + 0.2 * r()); }
  } yield; }
  r = usual;
  // a clipped hedge in a stone trough all round, four gaps to walk out by
  for (let i = 0; i < 48; i++) {
    if (i % 4 === 0) yield; if (i % 12 === 6) continue; const at = (i / 48) * 2 * Math.PI, inside = { at: [10.15 * Math.sin(at), 0, 10.15 * Math.cos(at)], turn: [0, at, 0] }, s = Math.sin(at), co = Math.cos(at);
    kit.add(kit.box(1.36, 0.42, 0.7), STONE, { at: [0, 0.21, 0], inside }).add(kit.box(1.36, 0.06, 0.8), '#e6dccf', { at: [0, 0.45, 0], inside }).add(kit.box(1.36, 0.5, 0.42), '#17332a', { at: [0, 0.7, 0], inside }).add(kit.box(1.36, 0.035, 0.03), '#ffb36a', { at: [0, 0.4, -0.37], inside, glow: 1.5 }); // light under its edge
    for (let k = 0; k < 34; k++) { const u = 1.4 * (r() - 0.5), top = r() < 0.42, v = top ? 0.5 * (r() - 0.5) : -0.26 - 0.03 * r(), y = top ? 1.0 : 0.5 + 0.5 * r(), dd = 10.15 + v; out.set(top ? 0 : -s, top ? 1 : 0.2, top ? 0 : -co).normalize(); card(dd * s + co * u, y, dd * co - s * u, 0.3 + 0.12 * r(), out, i % 2 ? '#457a5a' : '#558257', 0.9); }
    for (let k = 0; k < 8; k++) { const u = 1.1 * (r() - 0.5), dd = 10.15 + 0.4 * (r() - 0.5); kit.add(new THREE.IcosahedronGeometry(0.026 + 0.022 * r(), 1), ['#e0786a', '#f2d9a0', '#f7efe6', '#e8a0a4'][(i >> 1) % 4], { at: [dd * s + co * u, 1.08 + 0.08 * r(), dd * co - s * u], thin: true }); } // flowers, a colour for every stretch
  }
  const map = paint(256, 256, leaves, { seed: 31 });
  kit.mesh(q.build(), new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), 'leaves');
}

/** How the studio's lamps light whoever stands here. */
export const EVENING = { key: 0.95, keyTint: 0xffe2c6, front: 6, frontTint: 0xffe8d4, rim: 1.8, rimTint: [0xf0e6e4, 0xffb070], room: 0.85 }; // the first of the two behind only a little cooler: blue turned brown hair purple
/** The square, a piece at a time (ahead.js): the first screen shows it as soon as it is ready, and then the World has it already. */
export function* plazaInSteps({ calm = () => false } = {}) {
  const lamps = LAMPS.map(([x, z]) => ({ at: [x, 2.7, z], colour: '#ffac62', power: 2.1, reach: 2.2 })); lamps.push({ at: [0, 1.95, 0], colour: '#ffdcc0', power: 1.5, reach: 1.5 });
  const kit = createKit({ sky: '#7486c4', soil: '#8a6858', all: 0.52, sun: { from: [0.7, 0.35, 0.7], colour: '#ffa070', power: 0.35 }, lamps, shadow: 0.42, shadowColour: 0x140a26 }), r = seeded(41), time = { value: 0 };
  dome(kit, paint(1024, 512, sky, { seed: 5 })); yield;
  const floor = new THREE.RingGeometry(0, 10.3, 96, 34).rotateX(-Math.PI / 2); for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, 0.5 + a.position.getX(i) / 20.6, 0.5 - a.position.getZ(i) / 20.6);
  const slabs = paint(2048, 2048, ground, { seed: 9 }); yield; const stone = kit.sheet(floor, slabs, { name: 'floor' }); yield; stone.renderOrder = 5;
  kit.add(new THREE.RingGeometry(10.3, 47, 48, 12).rotateX(-Math.PI / 2), '#ffffff', { at: [0, -0.01, 0], floor: false, tint: (c, p) => { const d = Math.hypot(p.x, p.z), k = smooth(17.5, 20.5, d); c.setRGB(0.03 + 0.05 * k, 0.045 + 0.03 * k, 0.05 + 0.06 * k); c.r += 0.4 * k * smooth(18, 23, d) * (1 - smooth(24, 30, d)); c.g += 0.2 * k * smooth(18, 23, d) * (1 - smooth(24, 30, d)); } });

  // the fountain: two basins of stone, water that falls from one to the other
  kit.under(0, 0, 4.4, 4.4, 0.5).add(kit.turned([[1.66, 0], [1.66, 0.09], [1.52, 0.1], [1.48, 0.16], [1.48, 0.4], [1.52, 0.44], [1.62, 0.46], [1.62, 0.55], [1.38, 0.56], [1.34, 0.5], [1.34, 0.2], [0.001, 0.2]], 72), STONE)
    .add(kit.turned([[0.001, 0.1], [0.3, 0.1], [0.3, 0.5], [0.2, 0.56], [0.13, 0.7], [0.12, 0.94], [0.2, 1.04], [0.62, 1.16], [0.66, 1.2], [0.66, 1.24], [0.58, 1.24], [0.2, 1.13], [0.1, 1.15], [0.07, 1.36], [0.11, 1.42], [0.05, 1.5], [0.001, 1.52]], 48), '#ddd3c6')
    .add(kit.ring(1.62, 0.018, 72), '#7ff0e4', { at: [0, 0.4, 0], turn: [Math.PI / 2, 0, 0], glow: 1.1 }).add(kit.ball(0.27, 32), '#ffe6c4', { at: [0, 1.8, 0], glow: 1.1, tint: (c, p) => { const spot = Math.sin(p.x * 17 + 1) * Math.sin(p.y * 15) + 0.6 * Math.sin(p.z * 23 + p.x * 9); c.multiplyScalar(0.8 + 0.24 * smooth(-0.9, 0.5, spot)); } }).halo([0, 1.8, 0], 2.4, '#ffc98c', 0.55); // a moon rests on it
  const water = kit.keep(new THREE.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec3 at; void main() { float d = length(at.xz), a = atan(at.z, at.x), w = sin(d * 26.0 - time * 5.0) * 0.5 + 0.5, v = sin(a * 9.0 + sin(d * 11.0 + time) * 2.0) * 0.5 + 0.5; vec3 c = mix(vec3(0.01, 0.17, 0.22), vec3(0.75, 1.0, 0.92), 0.14 + 0.5 * pow(w * v, 2.0) + 0.16 * (1.0 - smoothstep(0.2, 1.1, d))); gl_FragColor = vec4(c, 0.88); ${FINISH} }` }));
  const flat = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(1.36, 48).rotateX(-Math.PI / 2)), water), top = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(0.59, 32).rotateX(-Math.PI / 2)), water); flat.position.y = 0.46; top.position.y = 1.215; flat.name = top.name = 'water'; kit.group.add(flat, top);
  const curtain = new THREE.Mesh(kit.keep(kit.turned([[0.64, 1.23], [0.72, 1.16], [0.78, 0.95], [0.82, 0.7], [0.85, 0.46]], 72)), kit.keep(new THREE.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec3 at; void main() { float a = atan(at.z, at.x) * 19.1, col = floor(a), h = fract(sin(col * 91.7) * 437.5), on = (1.0 - smoothstep(0.1, 0.5, abs(fract(a) - 0.5))); float run = 0.5 + 0.5 * sin(at.y * 15.0 + time * 9.0 + h * 30.0); gl_FragColor = vec4(mix(vec3(1.0, 0.92, 0.88), vec3(0.55, 1.0, 0.95), (1.0 - smoothstep(0.45, 1.0, at.y))), on * step(0.2, h) * (0.35 + 0.65 * run) * 0.5); ${FINISH} }` }))); curtain.name = 'curtain'; curtain.renderOrder = 2; kit.group.add(curtain);
  kit.halo([0, 0.6, 0], 3.4, '#5fe6dc', 0.3);

  for (const [x, z] of LAMPS) { // a globe of milk glass on a slim post with a ring of brass
    const inside = { at: [x, 0, z] };
    kit.under(x, z, 0.8, 0.8, 0.45).add(kit.turned([[0.15, 0], [0.15, 0.05], [0.08, 0.1], [0.035, 0.34], [0.026, 2.36], [0.07, 2.42], [0.09, 2.46]], 16), METAL, { inside }).add(kit.ball(0.17, 20), '#ffe3bc', { at: [0, 2.62, 0], inside, glow: 1.35 })
      .add(kit.ring(0.24, 0.011, 32), BRASS, { at: [0, 2.62, 0], turn: [Math.PI / 2, 0, 0], inside, glow: 1.1 }).add(kit.ring(0.05, 0.014, 14), BRASS, { at: [0, 0.4, 0], turn: [Math.PI / 2, 0, 0], inside, glow: 0.9 }).halo([x, 2.62, z], 1.9, '#ffae66', 0.5);
  }
  for (let i = 0; i < 8; i++) { const b = benchAt(i), inside = { at: [b.x, 0, b.z], turn: [0, b.turn, 0] }; // benches and couches in turn: world/seats.js says where one sits
    if (b.couch) { couch(kit, inside, ...COUCHES[i / 2]); continue; }
    kit.under(inside.at[0], inside.at[2], 1.5, 1.5, 0.4); for (let k = 0; k < 6; k++) kit.add(kit.box(1.5, 0.03, 0.058), TEAK, { at: [0, 0.45, -0.18 + 0.072 * k], inside }); for (let k = 0; k < 5; k++) kit.add(kit.box(1.5, 0.055, 0.025), TEAK, { at: [0, 0.56 + 0.075 * k, -0.235 - 0.012 * k], turn: [-0.15, 0, 0], inside });
    for (const s of [-0.65, 0.65]) kit.add(kit.box(0.045, 0.43, 0.045), METAL, { at: [s, 0.215, 0.17], inside }).add(kit.box(0.045, 0.94, 0.045), METAL, { at: [s, 0.46, -0.28], turn: [-0.1, 0, 0], inside }).add(kit.box(0.045, 0.035, 0.46), METAL, { at: [s, 0.42, -0.05], inside }).add(kit.box(0.055, 0.03, 0.44), TEAK, { at: [s, 0.66, -0.06], inside }).add(kit.box(0.04, 0.22, 0.04), METAL, { at: [s, 0.55, 0.14], inside }); }
  for (let i = 0; i < 16; i++) { // before the shops: tables under shades of cloth
    if (i % 4 === 2) continue; const a = (i / 16) * 2 * Math.PI + (i % 2 ? 0.05 : -0.05), inside = { at: [19 * Math.sin(a), 0, 19 * Math.cos(a)] }, cloth = COUCHES[i % 4][0];
    kit.add(kit.tube(0.025, 0.025, 2.5, 8), BRASS, { at: [0, 1.25, 0], inside }).add(kit.cone(1.35, 0.5, 10), cloth, { at: [0, 2.5, 0], inside, glow: 0.8 }).add(kit.tube(0.42, 0.42, 0.04, 18), '#fff0e4', { at: [0, 0.76, 0], inside }).halo([inside.at[0], 2.1, inside.at[2]], 1.6, '#ffc27a', 0.4);
  }
  yield* green(kit, r, LAMPS); yield; const row = yield* houses(kit, r); yield; const round = paint(1024, 256, mirrored(row)); round.wrapS = THREE.RepeatWrapping; polish(stone.material, kit.keep(round));
  // small lights from lamp to lamp
  LAMPS.forEach(([x, z], i) => { const [x1, z1] = LAMPS[(i + 1) % 8], pts = Array.from({ length: 15 }, (_, k) => { const t = k / 14; return [x + (x1 - x) * t, 2.9 - 0.36 * 4 * t * (1 - t), z + (z1 - z) * t]; }); kit.add(pipe(pts, 0.004, 4, 24), METAL); for (const p of pts.slice(1, -1)) kit.add(kit.ball(0.03, 8), ['#ffe0a8', '#ffb0a0', '#ffe0a8', '#c8b0ff'][Math.round(p[0] * 9 + 90) % 4], { at: [p[0], p[1] - 0.03, p[2]], glow: 1.5 }).halo([p[0], p[1] - 0.03, p[2]], 0.24, '#ffbe74', 0.5); });
  yield; kit.done(); for (const o of kit.group.children) if (o.name === 'things' || o.name === 'glow') stepAside(o.material);
  kit.group.userData.lamps = LAMPS.map(([x, z]) => [x, 2.62, z]); // the globes, for the years in the World (world/yearsLook.js)
  let t = 0; const shade = kit.group.children.find((o) => o.name === 'shadow');
  return {
    group: kit.group, background: '#1f3468', fog: ['#5a5070', 24, 100], light: EVENING, dispose: kit.dispose,
    update(dt) { shade.position.set(-kit.group.position.x, shade.position.y, -kit.group.position.z).applyAxisAngle(UP, -kit.group.rotation.y); if (calm()) return; t += dt; time.value = t; }, // the shadow stays under the one who walks
  };
}
export const plaza = (o) => whole(plazaInSteps(o));
