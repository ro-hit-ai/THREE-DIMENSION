// Writes src/tryon/faceCanon.js: MediaPipe's canonical face (468 points in centimetres and its 898 triangles), read from the face tracker's own
// model bundle (public/models/face-tracker/face_landmarker.task, geometry_pipeline_metadata_landmarks.binarypb). Nothing is downloaded.
// The tracker's face transform maps exactly these points onto the face in the camera picture, so the try-on (src/tryon/) places glasses and
// earrings in these coordinates: x to the face's own left, y up, z out of the face (the nose tip is at z 7.6).
//   node tools/make-face-canon.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

const TASK = new URL('../public/models/face-tracker/face_landmarker.task', import.meta.url);
const OUT = new URL('../src/tryon/faceCanon.js', import.meta.url);

/** One file from a zip (stored or deflated), by name. */
export function unzipOne(zip, name) {
  let end = zip.length - 22; while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0, n = zip.readUInt16LE(end + 10); i < n; i++) {
    const method = zip.readUInt16LE(at + 10), size = zip.readUInt32LE(at + 20), nameLen = zip.readUInt16LE(at + 28), extra = zip.readUInt16LE(at + 30), note = zip.readUInt16LE(at + 32), local = zip.readUInt32LE(at + 42);
    const file = zip.toString('utf8', at + 46, at + 46 + nameLen);
    if (file === name) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28), data = zip.subarray(start, start + size);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    at += 46 + nameLen + extra + note;
  }
  throw new Error(`${name} is not in the zip`);
}

/** Protocol buffer fields, without a schema: [field, wireType, value] */
function fields(b) {
  const out = []; let i = 0;
  const varint = () => { let r = 0, s = 0, c; do { c = b[i++]; r += (c & 127) * 2 ** s; s += 7; } while (c >= 128); return r; };
  while (i < b.length) {
    const k = varint(), f = Math.floor(k / 8), t = k & 7;
    if (t === 0) out.push([f, t, varint()]);
    else if (t === 2) { const l = varint(); out.push([f, t, b.subarray(i, i + l)]); i += l; } else if (t === 5) { out.push([f, t, b.readFloatLE(i)]); i += 4; } else if (t === 1) { out.push([f, t, b.readDoubleLE(i)]); i += 8; } else throw new Error(`wire type ${t}`);
  }
  return out;
}

export function readCanon(task) {
  const meta = unzipOne(task, 'geometry_pipeline_metadata_landmarks.binarypb');
  const mesh = fields(meta).find(([f, t]) => f === 1 && t === 2)[2]; // canonical_mesh: vertex_type, primitive_type, vertex_buffer (x y z u v), index_buffer
  const verts = [], tris = [];
  for (const [f, t, v] of fields(mesh)) {
    if (f === 3 && t === 5) verts.push(v);
    if (f === 4 && t === 0) tris.push(v);
    if (f === 4 && t === 2) { let i = 0; const r = () => { let x = 0, s = 0, c; do { c = v[i++]; x += (c & 127) * 2 ** s; s += 7; } while (c >= 128); return x; }; while (i < v.length) tris.push(r()); }
  }
  const points = [];
  for (let i = 0; i < verts.length; i += 5) points.push(...[0, 1, 2].map((k) => Math.round(verts[i + k] * 1e4) / 1e4));
  return { points, triangles: tris };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const canon = readCanon(fs.readFileSync(TASK));
  fs.writeFileSync(OUT, `// MediaPipe's canonical face model (Apache-2.0, see public/models/face-tracker/LICENSE-MediaPipe.txt), made by tools/make-face-canon.mjs from\n// face_landmarker.task; do not edit. Centimetres; x the face's own left, y up, z out of the face. triangles: counter-clockwise seen from outside.\nexport const CANON = Object.freeze(${JSON.stringify(canon)});\n`);
  console.log(`${canon.points.length / 3} points, ${canon.triangles.length / 3} triangles -> ${OUT.pathname}`);
}
