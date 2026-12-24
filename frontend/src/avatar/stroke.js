// Stroking a pet (pets/): one crouches and the right hand goes over its back. low: how small the animal is, 0 (up to the knee) .. 1.
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const THIGH = 0.45;
export const stroke = {
  duration: 3.4, fadeIn: 0.55, fadeOut: 0.6,
  face: { smile: 0.75, cheek: 0.55, squint: 0.15 }, faceMix: 0.8,
  pose(t, ctx, { low = 0.3, turn = 0 } = {}) {
    const hip = 1.0 + 0.35 * low, knee = 1.75 + 0.45 * low, s = ctx?.reduced ? 0.3 : 1, over = Math.sin(2 * Math.PI * 0.95 * t) * smooth(0.4, 0.9, t) * s, lean = 0.34 + 0.24 * low;
    return {
      rootY: THIGH * (Math.cos(hip) + Math.cos(knee - hip)) - 2 * THIGH, // the feet stay on the ground
      rot: {
        hips: [0, turn, 0], // toward the pet
        hip_l: [-hip, 0, 0.1], knee_l: [knee, 0, 0], ankle_l: [hip - knee, 0, 0], hip_r: [-hip, 0, -0.1], knee_r: [knee, 0, 0], ankle_r: [hip - knee, 0, 0],
        spine: [lean, 0.12, 0], neck: [0.12, 0, 0], head: [0.16, -0.06, 0.04 * s * Math.sin(t * 2.2)],
        shoulder_r: [-0.72 + 0.13 * over, 0, 0.04], elbow_r: [-0.42 - 0.2 * over, 0, 0], wrist_r: [0.25, 0, 0.12 * over], shoulder_l: [-0.62, 0, 0.12], elbow_l: [-1.0, 0, -0.3],
      },
    };
  },
};
