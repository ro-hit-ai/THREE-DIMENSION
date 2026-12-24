// Drawing on a board that stands at one's right hand (games/drawView.js): the arm goes out to it and moves a little.
export const sketch = {
  duration: 1.7, fadeIn: 0.35, fadeOut: 0.45, face: { smile: 0.2 }, faceMix: 0.4,
  pose(t, ctx) {
    const s = ctx?.reduced ? 0.25 : 1, a = Math.sin(t * 7) * s, b = Math.cos(t * 5.2) * s;
    return { fingers: { r: [0.4, 0.3, 0.7, 0.8, 0.85] }, rot: { shoulder_r: [-0.42 + 0.07 * b, 0, -1.12 - 0.1 * a], elbow_r: [-0.62 - 0.12 * b, 0, 0], wrist_r: [0.1 * a, 0, 0], spine: [0.02, -0.12, -0.03], neck: [0, -0.2, 0], head: [0.02, -0.34, 0] } };
  },
};
