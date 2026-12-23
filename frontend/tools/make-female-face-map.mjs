// One-time: which point of the man's head each vertex of the woman's head corresponds to, so the 3D face model (made on his vertices, build-face-model.py) can
// shape hers too (src/avatar/femaleFace.js). Both head pictures have the same layout, so a vertex is looked up by its place in the picture; what has
// no counterpart there (her tail of hair, seams) takes the nearest point of his skin. No downloads.
//
//   node tools/make-female-face-map.mjs        writes public/models/female01/face-map.bin (run it again when either head changes)
//
// File: count (u32), count x 3 weights (f32), count x 3 vertices of the man (u16), count x mirror image on herself (u16).
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { allToMale } from '../src/avatar/femaleFace.js';

const DIR = new URL('../public/models/', import.meta.url);
async function head(name) {
  const f = fs.readFileSync(new URL(name, DIR));
  const g = (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '')).scene.getObjectByName('head').geometry;
  return { p: g.attributes.position.array, uv: g.attributes.uv.array, index: g.index.array, n: g.attributes.position.count };
}
const his = await head('male08/male08.glb'), her = await head('female01/female01.glb'), p = allToMale(her.p);
const far = (i, j) => Math.hypot(p[3 * i] - his.p[3 * j], p[3 * i + 1] - his.p[3 * j + 1], p[3 * i + 2] - his.p[3 * j + 2]);

const weights = new Float32Array(her.n * 3), corners = new Uint16Array(her.n * 3), mirror = new Uint16Array(her.n);
let byPicture = 0;
for (let i = 0; i < her.n; i++) {
  const [u, v] = [her.uv[2 * i], her.uv[2 * i + 1]];
  let best = null;
  for (let t = 0; t < his.index.length; t += 3) {
    const [a, b, c] = [his.index[t], his.index[t + 1], his.index[t + 2]], [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((k) => [his.uv[2 * k], his.uv[2 * k + 1]]);
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-12) continue;
    const w0 = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / d, w1 = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / d, w = [w0, w1, 1 - w0 - w1], out = -Math.min(...w);
    if (out > 0.02) continue;
    const away = Math.min(far(i, a), far(i, b), far(i, c)); // two parts of the head may share a place in the picture: the nearer one
    if (away < 0.03 && (!best || away < best.away)) best = { away, k: [a, b, c], w: w.map((x) => Math.max(0, x)) };
  }
  if (best) byPicture++;
  else {
    let near = 0;
    for (let j = 1; j < his.n; j++) if (far(i, j) < far(i, near)) near = j;
    best = { k: [near, near, near], w: [1, 0, 0] };
  }
  const sum = best.w[0] + best.w[1] + best.w[2];
  for (let c = 0; c < 3; c++) { corners[3 * i + c] = best.k[c]; weights[3 * i + c] = best.w[c] / sum; }
  let least = Infinity;
  for (let j = 0; j < her.n; j++) { // the same place on the other side, and in the picture too where several vertices share a place
    const d = Math.hypot(her.p[3 * i] + her.p[3 * j], her.p[3 * i + 1] - her.p[3 * j + 1], her.p[3 * i + 2] - her.p[3 * j + 2]) + 0.001 * Math.min(Math.hypot(1 - u - her.uv[2 * j], v - her.uv[2 * j + 1]), Math.hypot(u - her.uv[2 * j], v - her.uv[2 * j + 1]));
    if (d < least) { least = d; mirror[i] = j; }
  }
}
const out = Buffer.concat([Buffer.from(Uint32Array.of(her.n).buffer), ...[weights, corners, mirror].map((a) => Buffer.from(a.buffer))]);
fs.writeFileSync(new URL('female01/face-map.bin', DIR), out);
console.log(`${her.n} vertices, ${byPicture} found by their place in the picture; ${out.length} bytes`);
