// Turns the app's face signal { blink, open, widthFactor } (faceAnim.js + sync.js) into ARKit-style morph weights.

const clamp01 = (v) => Math.max(0, Math.min(1, v));
// How much of jawOpen speech uses. On the MakeHuman sample jawOpen = 1 is a 5 cm yawn; other models pass their own value.
export const JAW_MAX = 0.42;

/** @returns { morphName: weight } for the morphs we drive */
export function morphWeights({ blink = 0, open = 0, widthFactor = 1, talk = 0, face = null, faceK = 1 }, jawMax = JAW_MAX) {
  const b = clamp01(blink), o = clamp01(open);
  const round = clamp01((1 - widthFactor) / 0.32) * Math.min(1, o * 2.5); // 1 at "oo" (widthFactor 0.68)
  const wide = clamp01((widthFactor - 1) / 0.18) * Math.min(1, o * 2.5); // 1 at "ee" (widthFactor 1.18)
  const w = {
    eyeBlinkLeft: b, eyeBlinkRight: b,
    jawOpen: o * jawMax * (1 - 0.45 * round) * (1 - 0.35 * wide),
    mouthPucker: 0.6 * round, mouthFunnel: 0.35 * round,
    mouthStretchLeft: 0.5 * wide, mouthStretchRight: 0.5 * wide,
    // while talking the corners of the mouth are never quite still or quite even: a trace of smile that comes and goes, a little more on one side
    mouthSmileLeft: 0.14 * clamp01(talk) * (0.6 + 0.4 * o), mouthSmileRight: 0.1 * clamp01(talk) * (0.6 + 0.4 * o),
  };
  if (face) { // mirror mode (mirror.js): the webcam's face, each eye and each corner of the mouth on its own; faceK eases it in and out
    const k = clamp01(faceK), mix = (name, v) => { w[name] = w[name] + (clamp01(v) - w[name]) * k; };
    for (const name of ['eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthPucker', 'mouthFunnel']) if (name in face) mix(name, face[name] * (name.startsWith('mouthStretch') ? 0.6 : 1));
    if ('jawOpen' in face) w.jawOpen += (clamp01(face.jawOpen) * jawMax * MIRROR_JAW - w.jawOpen) * k;
  }
  return w;
}
// a mouth opened wide in front of the webcam: further than speech goes, short of a yawn
const MIRROR_JAW = 1.5;

/** Applies weights to every mesh that has the morph (body, teeth, tongue, brows and lashes each have their own). */
export function createMorphDriver(model) {
  const targets = {};
  model.traverse((o) => {
    if (!o.morphTargetDictionary) return;
    for (const [name, i] of Object.entries(o.morphTargetDictionary)) (targets[name] ??= []).push([o, i]);
  });
  return {
    names: Object.keys(targets),
    meshesWith: (name) => (targets[name] ?? []).map(([m]) => m.name),
    set(weights) {
      for (const name in weights) for (const [m, i] of targets[name] ?? []) m.morphTargetInfluences[i] = weights[name];
    },
  };
}
