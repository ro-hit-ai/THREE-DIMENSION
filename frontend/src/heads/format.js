// The .gshead file: a 3D head made of Gaussian splats that are bound to the triangles of a head mesh, plus the mesh's shapes
// (jaw open, lips wide, blink, ...). Written by gpu/export_head.py (Python) and by writeHead below (tests, the synthetic sample).
// Pure: no DOM, no three.js.
//
// Layout (little-endian):
//   bytes 0..3   "GSHD"
//   bytes 4..7   uint32 version (1)
//   bytes 8..11  uint32 length of the JSON header in bytes (a multiple of 4)
//   then the JSON header (UTF-8, padded with spaces), then the data. Each block starts on a multiple of 4 bytes, counted from the
//   start of the data, and is described in header.blocks: { name: { offset, type: 'f32' | 'u32' | 'u8', count } }.
//
// Blocks (V vertices, F triangles, N splats):
//   vertices        f32 V*3   the mesh at rest (no expression), metres, +y up, the face looks along +z
//   faces           u32 F*3   triangles, as vertex indices
//   shape:<name>    f32 V*3   how far each vertex moves at full strength of that shape (header.shapes lists the names)
//   splat.position  f32 N*3   centre of each splat in its triangle's frame (see deform.js)
//   splat.scale     f32 N*3   size along the frame's axes, in units of the triangle's size
//   splat.rotation  f32 N*4   rotation in the triangle's frame, quaternion w x y z
//   splat.color     u8  N*4   red, green, blue (sRGB) and opacity, 0..255
//   splat.binding   u32 N     the triangle each splat belongs to

export const MAGIC = 'GSHD';
export const VERSION = 1;
const TYPES = { f32: Float32Array, u32: Uint32Array, u8: Uint8Array };
const SIZE = { f32: 4, u32: 4, u8: 1 };
/** Shapes the viewer knows how to drive. A file may carry fewer (missing ones stay still) or more (ignored). */
export const KNOWN_SHAPES = ['jawOpen', 'lipsWide', 'lipsRound', 'lipsSmile', 'blink', 'gazeYaw', 'gazePitch'];
/** Largest file the viewer accepts (a head has well under a million splats; this is a guard against wrong files). */
export const MAX_SPLATS = 3_000_000;

export class HeadFormatError extends Error {}

const fail = (msg) => { throw new HeadFormatError(msg); };

/**
 * Reads a .gshead file. Returns { header, vertices, faces, shapes: { name: Float32Array }, splats: { position, scale, rotation, color, binding } }.
 * Throws HeadFormatError with a plain message when the file is not a head or is damaged.
 */
export function parseHead(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 12) fail('This is not a 3D head file (it is too short).');
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== MAGIC) fail('This is not a 3D head file (.gshead).');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4, true);
  if (version !== VERSION) fail(`This head file has version ${version}; this page reads version ${VERSION}.`);
  const headerLength = view.getUint32(8, true);
  if (headerLength % 4 !== 0 || 12 + headerLength > bytes.length) fail('The head file is damaged (header).');
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + headerLength)));
  } catch {
    fail('The head file is damaged (header is not readable).');
  }
  const dataStart = 12 + headerLength;
  const counts = header?.counts ?? {};
  const V = counts.vertices, F = counts.faces, N = counts.splats;
  for (const [k, v] of [['vertices', V], ['faces', F], ['splats', N]]) {
    if (!Number.isInteger(v) || v <= 0) fail(`The head file is damaged (${k} count).`);
  }
  if (N > MAX_SPLATS) fail(`The head has ${N} splats; at most ${MAX_SPLATS} are supported.`);

  const block = (name, type, count) => {
    const b = header.blocks?.[name];
    if (!b) fail(`The head file is missing "${name}".`);
    if (b.type !== type || b.count !== count) fail(`The head file is damaged ("${name}" has the wrong size).`);
    if (!Number.isInteger(b.offset) || b.offset < 0 || b.offset % 4 !== 0) fail(`The head file is damaged ("${name}" offset).`);
    const start = dataStart + b.offset, end = start + count * SIZE[type];
    if (end > bytes.length) fail(`The head file is cut short ("${name}").`);
    // copy into a fresh, aligned array: the file's own buffer may start anywhere
    const out = new TYPES[type](count);
    new Uint8Array(out.buffer).set(bytes.subarray(start, end));
    return out;
  };

  const vertices = block('vertices', 'f32', V * 3);
  const faces = block('faces', 'u32', F * 3);
  for (let i = 0; i < faces.length; i++) if (faces[i] >= V) fail('The head file is damaged (a triangle points past the last vertex).');
  const shapes = {};
  for (const name of header.shapes ?? []) {
    if (typeof name !== 'string' || !/^[A-Za-z0-9_]{1,40}$/.test(name)) fail('The head file is damaged (shape name).');
    shapes[name] = block(`shape:${name}`, 'f32', V * 3);
  }
  const splats = {
    position: block('splat.position', 'f32', N * 3),
    scale: block('splat.scale', 'f32', N * 3),
    rotation: block('splat.rotation', 'f32', N * 4),
    color: block('splat.color', 'u8', N * 4),
    binding: block('splat.binding', 'u32', N),
  };
  for (let i = 0; i < N; i++) if (splats.binding[i] >= F) fail('The head file is damaged (a splat points past the last triangle).');
  for (const arr of [vertices, splats.position, splats.scale, splats.rotation, ...Object.values(shapes)]) {
    for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) fail('The head file is damaged (a number is not finite).');
  }
  const pivot = Array.isArray(header.pivot) && header.pivot.length === 3 && header.pivot.every(Number.isFinite) ? header.pivot : [0, 0, 0];
  return { header: { ...header, pivot }, vertices, faces, shapes, splats };
}

/**
 * Writes a .gshead file from the same object parseHead returns. `info` goes into the header as given (source, notes, shape angles...).
 * Returns a Uint8Array.
 */
export function writeHead({ vertices, faces, shapes = {}, splats, pivot = [0, 0, 0], info = {} }) {
  const V = vertices.length / 3, F = faces.length / 3, N = splats.binding.length;
  const blocks = {};
  const parts = [];
  let offset = 0;
  const add = (name, type, arr) => {
    const typed = arr instanceof TYPES[type] ? arr : TYPES[type].from(arr);
    blocks[name] = { offset, type, count: typed.length };
    const raw = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    parts.push([offset, raw]);
    offset += raw.length;
    offset = Math.ceil(offset / 4) * 4;
  };
  add('vertices', 'f32', vertices);
  add('faces', 'u32', faces);
  const names = Object.keys(shapes);
  for (const n of names) add(`shape:${n}`, 'f32', shapes[n]);
  add('splat.position', 'f32', splats.position);
  add('splat.scale', 'f32', splats.scale);
  add('splat.rotation', 'f32', splats.rotation);
  add('splat.color', 'u8', splats.color);
  add('splat.binding', 'u32', splats.binding);
  const header = { format: 'gshead', version: VERSION, units: 'metres', up: '+y', front: '+z', ...info,
    pivot: [...pivot], counts: { vertices: V, faces: F, splats: N }, shapes: names, blocks };
  let json = new TextEncoder().encode(JSON.stringify(header));
  const padded = Math.ceil(json.length / 4) * 4;
  const headerBytes = new Uint8Array(padded).fill(0x20);
  headerBytes.set(json);
  const out = new Uint8Array(12 + padded + offset);
  out.set([...MAGIC].map((c) => c.charCodeAt(0)), 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, VERSION, true);
  view.setUint32(8, padded, true);
  out.set(headerBytes, 12);
  for (const [o, raw] of parts) out.set(raw, 12 + padded + o);
  return out;
}
