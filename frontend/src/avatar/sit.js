// Sitting (docs/WORLD.md): the pose on a seat of a given height. Joint rotations as in walk.js; `rootY` is how much lower the body is.
const HIP = 0.92, THIGH = 0.45, KNEE = 0.5, UNDER = 0.1; // metres at standard height: the hip joint and the knee over the floor, and the hip joint over the seat

/** height: of the seat, metres; scale: how tall the avatar is, 1 = standard; time: for a little life in it; wheel: how far a
 * steering wheel in its hands is turned, radians, left is more; null = the hands rest on the legs. */
export function sitPose(height, scale = 1, time = 0, wheel = null) {
  const hip = height + UNDER, slope = Math.asin(Math.max(-0.6, Math.min(0.6, (hip - KNEE * scale) / (THIGH * scale)))), bend = Math.PI / 2 - slope, sway = 0.015 * Math.sin(time * 0.7);
  return {
    rootY: hip - HIP * scale,
    legs: { hip_l: [-bend, 0.1, 0.05], knee_l: [bend + 0.05, 0, 0], ankle_l: [-0.05, 0, 0], hip_r: [-bend, -0.1, -0.05], knee_r: [bend - 0.08, 0, 0], ankle_r: [0.08, 0, 0], hips: [-0.06, 0, 0] },
    arms: wheel !== null ? { spine: [0.02 + sway, 0, 0], shoulder_l: [-0.66 + 0.3 * wheel, 0, -0.08], shoulder_r: [-0.66 - 0.3 * wheel, 0, 0.08], elbow_l: [-1.02 - 0.2 * wheel, 0, 0], elbow_r: [-1.02 + 0.2 * wheel, 0, 0], wrist_l: [0.1, 0, 0], wrist_r: [0.1, 0, 0] } : { spine: [0.06 + sway, 0, 0], shoulder_l: [-0.24, 0, -0.04], shoulder_r: [-0.24, 0, 0.04], elbow_l: [-0.8, 0, 0], elbow_r: [-0.8, 0, 0], wrist_l: [0.2, 0, 0], wrist_r: [0.2, 0, 0] },
  };
}
