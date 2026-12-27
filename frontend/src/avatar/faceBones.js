// Facial expressions on the realistic bodies, made by moving the face's own bones. Both Rocketbox heads (male08, female01) come with
// a small facial rig: brows, lids, cheeks, mouth corners, lips and nose each have a bone, and the skin (and her lashes) follow them.
// The lip sync keeps its morph targets (faceMorphs.js); these bones add the mood on top.
//
//   const face = createFaceBones(model, THREE);      // once, with the model in its rest pose
//   face.set(expressionOffsets({ smile: 1 }, { blink })); // every frame, after the joints are set
//
// Offsets are in half eye distances (the distance from the middle of the face to one eye, about 3.2 cm), in the head's rest frame:
// x towards the subject's left, y up, z forward. Each bone is moved in its parent's space, so the face moves with the head.

/** Face channels a mood or a reaction can set, each 0..1 (side: -1 right .. 1 left). */
export const FACE_CHANNELS = ['smile', 'frown', 'browUp', 'browUpL', 'browUpR', 'browDown', 'eyeWide', 'squint', 'cheek', 'open', 'round', 'side', 'press', 'sneer'];

// the bones, by what they are on the left side (L) and the right (R) or in the middle (M)
const SIDED = { browIn: 'InnerEyebrow', browOut: 'OuterEyebrow', lidTop: 'EyeBlinkTop', lidBottom: 'EyeBlinkBottom', cheek: 'Cheek', corner: 'MouthCorner', upper: 'Upperlip', lower: 'MouthBottom', canine: 'Caninus' };
const MIDDLE = { browMid: 'MMiddleEyebrow', upperMid: 'MUpperLip', lowerMid: 'MBottomLip', nose: 'MNose' };
/** The bone for each key: browInL -> Bip01_LInnerEyebrow, browMid -> Bip01_MMiddleEyebrow. */
export const FACE_BONES = {
  ...Object.fromEntries(Object.entries(SIDED).flatMap(([k, n]) => [[`${k}L`, `Bip01_L${n}`], [`${k}R`, `Bip01_R${n}`]])),
  ...Object.fromEntries(Object.entries(MIDDLE).map(([k, n]) => [k, `Bip01_${n}`])),
};

const EVEN = [0.012, -0.008];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v) => (Number.isFinite(v) ? v : 0);

/**
 * Where each face bone moves for the given channels (half eye distances; see above). Pure.
 * `blink`: how far the lids are closed by the blink (0..1); a wide-open lid gives way to it, so a blink still closes.
 */
export function expressionOffsets(face = {}, { blink = 0 } = {}) {
  const c = Object.fromEntries(FACE_CHANNELS.map((n) => [n, num(face[n])]));
  const lidsOpen = 1 - clamp(blink, 0, 1), smile = clamp(c.smile, 0, 1.2), frown = clamp(c.frown, 0, 1), side = clamp(c.side, -1, 1);
  const out = {};
  const add = (key, x, y, z) => { const o = (out[key] ??= [0, 0, 0]); o[0] += x; o[1] += y; o[2] += z; };
  for (const [s, k] of [['L', 1], ['R', -1]]) { // k: +1 on the left, where outward is +x
    const up = clamp(c.browUp + (s === 'L' ? c.browUpL : c.browUpR), 0, 1.2), down = clamp(c.browDown, 0, 1);
    // brows: raised (the inner end a little more), or drawn down and together
    add(`browIn${s}`, -k * 0.08 * down, 0.22 * up - 0.17 * down, 0.02 * down);
    add(`browOut${s}`, 0, 0.17 * up - 0.05 * down, 0);
    // lids: wide open (the upper lid up, the lower a touch down), or narrowed from below; the cheeks push the lower lid up in a smile
    const wide = clamp(c.eyeWide, 0, 1) * lidsOpen, squint = clamp(c.squint, 0, 1), cheek = clamp(c.cheek, 0, 1);
    add(`lidTop${s}`, 0, 0.09 * wide - 0.03 * squint * lidsOpen, 0);
    add(`lidBottom${s}`, 0, -0.025 * wide + 0.07 * squint + 0.03 * cheek, 0);
    add(`cheek${s}`, k * 0.02 * cheek, 0.12 * cheek + 0.03 * squint + 0.05 * smile, 0.04 * cheek);
    // mouth: corners up and out in a smile, down in a frown; the whole mouth pulled to one side
    const pull = Math.max(0, k * side); // this corner is the one pulled
    const even = s === 'L' ? 1 : -1; // both heads' skin follows the left corner a little further out and less far up: evened out, or a smile is lopsided
    add(`corner${s}`, k * (0.17 * smile - 0.02 * frown) - 0.012 * smile + 0.15 * side, (0.24 + EVEN[0] * even) * smile - 0.16 * frown + 0.07 * pull, -0.06 * smile);
    add(`upper${s}`, k * 0.05 * smile - 0.012 * smile + 0.1 * side, (0.04 + EVEN[1] * even) * smile + 0.05 * clamp(c.sneer, 0, 1) - 0.02 * clamp(c.press, 0, 1), 0);
    add(`lower${s}`, k * 0.04 * smile + 0.1 * side, -0.02 * frown + 0.03 * clamp(c.press, 0, 1), 0);
    add(`canine${s}`, 0, 0.04 * clamp(c.sneer, 0, 1), 0);
  }
  const down = clamp(c.browDown, 0, 1), up = clamp(c.browUp + (c.browUpL + c.browUpR) / 2, 0, 1.2), press = clamp(c.press, 0, 1);
  add('browMid', 0, 0.1 * up - 0.09 * down, 0.02 * down);
  add('upperMid', 0.1 * side, -0.025 * press, 0);
  add('lowerMid', 0.1 * side, 0.04 * press + 0.03 * frown, 0.03 * frown);
  add('nose', 0, 0.03 * clamp(c.sneer, 0, 1), 0);
  return out;
}

/** How far the lids are lowered by a squint (added to the blink morph, which also brings the lashes): 0..0.35. The blink still closes them. */
export const squintLid = (face = {}, blink = 0) => 0.3 * clamp(num(face.squint), 0, 1) * (1 - clamp(blink, 0, 1));

/**
 * The face bones of a Rocketbox body. Call with the model in its rest pose. Bones it does not have are left out (null when it has none).
 * set(offsets) puts every known bone at its rest place plus its offset (missing keys: back at rest).
 */
export function createFaceBones(model, THREE) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const inModel = (o) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(toModel, o.matrixWorld));
  const eyeL = model.getObjectByName('Bip01_LEye'), eyeR = model.getObjectByName('Bip01_REye');
  const unit = eyeL && eyeR ? inModel(eyeL).distanceTo(inModel(eyeR)) / 2 : 0.0325;
  const bones = [];
  for (const [key, name] of Object.entries(FACE_BONES)) {
    const bone = model.getObjectByName(name);
    if (!bone?.parent) continue;
    const parentInModel = new THREE.Matrix4().multiplyMatrices(toModel, bone.parent.matrixWorld);
    bones.push({ key, bone, rest: bone.position.clone(), toLocal: new THREE.Matrix3().setFromMatrix4(parentInModel).invert() });
  }
  if (!bones.length) return null;
  const d = new THREE.Vector3();
  return {
    unit,
    keys: bones.map((b) => b.key),
    set(offsets = {}) {
      for (const { key, bone, rest, toLocal } of bones) {
        const o = offsets[key];
        bone.position.copy(rest);
        if (o) bone.position.add(d.set(o[0] * unit, o[1] * unit, o[2] * unit).applyMatrix3(toLocal));
      }
    },
  };
}
