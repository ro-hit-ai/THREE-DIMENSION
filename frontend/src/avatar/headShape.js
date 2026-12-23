// Head-shape morph targets for the realistic head: face width, jaw, chin, eye spacing, mouth width, nose width, and a woman's neck and brow.
// Each is a relative morph target (what a vertex moves by at weight 1), so it adds to the photo fit and to lip sync.
// Pure maths on position arrays; addShapeMorphs puts them on a three.js mesh. Coordinates are the model's (metres, y up, face towards +z).
import { SHAPE_REACH } from './spec.js';
import { femaleHeadOffset } from './female.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blob = (dx, dy, rx, ry) => Math.exp(-((dx / rx) ** 2 + (dy / ry) ** 2));
export const EYE = { x: 0.0325, y: 1.6845 }, MOUTH_Y = 1.6173, NOSE_Y = 1.645;

// how much of each target a vertex gets (0..1), and which way it moves
const SHAPES = {
  // the whole head sideways, not the neck; hair uses it too
  shape_width: (x, y) => ({ dx: x * smooth(1.5, 1.6, y), dy: 0, dz: 0 }),
  // the lower face from the cheeks down: wider or narrower jaw; the ears (at the back, z < 0) stay
  shape_jaw: (x, y, z) => ({ dx: x * smooth(1.66, 1.58, y) * smooth(-0.01, 0.04, z) * smooth(1.5, 1.55, y), dy: 0, dz: 0 }),
  // chin: wider and squarer when up, narrower and more pointed when down, a little longer or shorter
  shape_chin: (x, y, z) => {
    const w = smooth(1.585, 1.545, y) * smooth(0.02, 0.07, z) * smooth(1.48, 1.54, y);
    return { dx: x * w * 1.2, dy: -0.006 * w * smooth(-0.001, 0.03, z), dz: 0 };
  },
  // a shorter or longer lower face: the chin and jaw rise towards the mouth (weight 1 = 2 cm); the mouth and everything above stay
  shape_length: (x, y, z) => ({ dx: 0, dy: LENGTH_REACH * smooth(1.6, 1.545, y) * smooth(1.48, 1.54, y) * smooth(-0.02, 0.04, z), dz: 0 }),
  // eyes apart: each eye region slides sideways
  shape_eyes: (x, y, z) => ({ dx: Math.sign(x) * EYE.x * blob(Math.abs(x) - EYE.x, y - EYE.y, 0.04, 0.03) * smooth(0.02, 0.06, z), dy: 0, dz: 0 }),
  // mouth: the front of the mouth region scales sideways
  shape_mouth: (x, y, z) => ({ dx: x * blob(x, y - MOUTH_Y, 0.05, 0.022) * smooth(0.03, 0.07, z), dy: 0, dz: 0 }),
  // nose wings
  shape_nose: (x, y, z) => ({ dx: x * 1.4 * blob(x, y - NOSE_Y, 0.03, 0.017) * smooth(0.06, 0.09, z), dy: 0, dz: 0 }),
  // fullness: the soft tissue of a round face. The shipped head is a lean face (flat cheeks under the cheekbones, a light jaw, a hollow under
  // the chin); a fuller face is not wider at the bone but carries more over it. Cheeks and jaw come outwards and forwards, the hollow under
  // the chin fills; eyes, nose, lips and the back of the head stay. Weight 1 = up to FULL_REACH (metres).
  shape_full: (x, y, z) => fullOffset(x, y, z),
  // a woman (female.js): a slimmer neck without an Adam's apple and a softer brow ridge; 0 or 1
  shape_female: (x, y, z) => femaleHeadOffset(x, y, z),
};
export const FULL_REACH = 0.009;
/** Where fullness moves a vertex at weight 1 (metres), outwards from the middle of the head and a little down under the chin. */
export function fullOffset(x, y, z) {
  const ax = Math.abs(x), front = smooth(-0.01, 0.04, z);
  const cheek = blob(ax - 0.05, y - 1.628, 0.022, 0.026) * smooth(0.025, 0.045, ax); // the cheeks below the cheekbones, beside the mouth
  const jaw = blob(ax - 0.052, y - 1.585, 0.022, 0.022); // the corners of the jaw and the jowls
  const under = blob(x, y - 1.555, 0.04, 0.014) * smooth(0.0, 0.05, z); // under the chin
  const keep = 1 - blob(x, y - MOUTH_Y, 0.03, 0.012) * smooth(0.06, 0.09, z); // the lips keep their place
  const out = Math.min(1, cheek + 0.8 * jaw) * front * keep, len = Math.hypot(x, z - 0.0) || 1;
  return { dx: FULL_REACH * out * (x / len), dy: -FULL_REACH * 0.7 * under, dz: FULL_REACH * (out * (z / len) * 0.6 + 0.4 * under) };
}
export const LENGTH_REACH = 0.02; // metres at weight 1
export const SHAPE_NAMES = Object.keys(SHAPES);

/** Per-vertex offsets of one morph target at weight 1, as a flat xyz array. */
export function shapeDeltas(positions, name) {
  const fn = SHAPES[name], out = new Float32Array(positions.length), reach = SHAPE_REACH[name] ?? 1; // shape_length is not a spec slider
  for (let i = 0; i < positions.length; i += 3) {
    const d = fn(positions[i], positions[i + 1], positions[i + 2]);
    out[i] = d.dx * reach; out[i + 1] = d.dy; out[i + 2] = d.dz;
  }
  return out;
}

/** How far (metres, up) a vertex of the shipped head moves at length weight 1; the photo is fitted to the shortened face with it. */
export const lengthShift = (x, y, z) => SHAPES.shape_length(x, y, z).dy;

/** Adds the targets (all, or only `names`) to a mesh. Weights go in morphTargetInfluences by name via the dictionary. */
export function addShapeMorphs(mesh, THREE, names = SHAPE_NAMES) {
  const geo = mesh.geometry, pos = geo.attributes.position.array;
  geo.morphAttributes.position ??= [];
  mesh.morphTargetDictionary ??= {};
  mesh.morphTargetInfluences ??= [];
  geo.morphTargetsRelative = true;
  for (const name of names) {
    if (name in mesh.morphTargetDictionary) continue;
    geo.morphAttributes.position.push(new THREE.Float32BufferAttribute(shapeDeltas(pos, name), 3));
    if (geo.morphAttributes.normal) geo.morphAttributes.normal.push(new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    mesh.morphTargetDictionary[name] = mesh.morphTargetInfluences.length;
    mesh.morphTargetInfluences.push(0);
  }
}
