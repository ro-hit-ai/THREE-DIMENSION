// Reads the shipped body file by hand (no three.js), for tests that need its vertices, skin and bones.
import fs from 'node:fs';

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPE = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };

/** { mesh(name) -> { position, normal, joints, weights, index }, boneNames(name), boneAt(name) -> [x, y, z] in the rest pose } */
export function readBody(url = new URL('../public/models/male08/male08.glb', import.meta.url)) {
  const b = fs.readFileSync(url), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString());
  const binAt = 20 + l + 8, bin = b.subarray(binAt);
  const accessor = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = SIZE[a.type], T = TYPE[a.componentType], size = T.BYTES_PER_ELEMENT;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size, out = new T(a.count * n);
    for (let e = 0; e < a.count; e++) for (let k = 0; k < n; k++) {
      const o = start + e * stride + k * size;
      out[e * n + k] = T === Float32Array ? bin.readFloatLE(o) : T === Uint32Array ? bin.readUInt32LE(o) : T === Uint16Array ? bin.readUInt16LE(o) : bin.readUInt8(o);
    }
    return out;
  };
  const parent = {};
  j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => { parent[c] = i; }));
  const local = (n) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
    return [ // column-major 4x4
      (1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
      (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
      (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, t[0], t[1], t[2], 1];
  };
  const mul = (a, c) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) for (let m = 0; m < 4; m++) o[k * 4 + r] += a[m * 4 + r] * c[k * 4 + m]; return o; };
  const world = (i) => (i in parent ? mul(world(parent[i]), local(j.nodes[i])) : local(j.nodes[i]));
  const nodeOf = (name) => j.nodes.findIndex((n) => n.name === name);
  return {
    mesh(name) {
      const node = j.nodes[nodeOf(name)], p = j.meshes[node.mesh].primitives[0], at = p.attributes;
      return { position: accessor(at.POSITION), normal: accessor(at.NORMAL), joints: accessor(at.JOINTS_0), weights: accessor(at.WEIGHTS_0), index: accessor(p.indices), skin: node.skin };
    },
    boneNames(name) { const node = j.nodes[nodeOf(name)]; return j.skins[node.skin].joints.map((i) => j.nodes[i].name); },
    boneAt(name) { const m = world(nodeOf(name)); return [m[12], m[13], m[14]]; },
    /** The whole rest-pose matrix of a node, column-major. */
    worldOf(name) { return world(nodeOf(name)); },
    /** Every bone of the skin that a mesh is bound to. */
    bones() { return [...new Set(j.skins.flatMap((s) => s.joints))].map((i) => j.nodes[i].name); },
  };
}
