// Playing with a ball (games/ballView.js): holding it before the chest, throwing it, and reaching for it.
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const arms = (up, bend, wide = 0) => ({ shoulder_l: [up, 0, wide], shoulder_r: [up, 0, -wide], elbow_l: [bend, 0, 0], elbow_r: [bend, 0, 0] });
const CUP = { l: [0.1, 0.15, 0.15, 0.2, 0.25], r: [0.1, 0.15, 0.15, 0.2, 0.25] };
export const ballhold = { duration: 14, fadeIn: 0.18, fadeOut: 0.4, face: { smile: 0.35 }, faceMix: 0.3, pose: (t, ctx) => ({ fingers: CUP, rot: { ...arms(-0.5 + (ctx?.reduced ? 0 : 0.03 * Math.sin(t * 2.4)), -1.0, 0.1), spine: [0.02, 0, 0] } }) };
export const ballthrow = { duration: 0.95, fadeIn: 0.12, fadeOut: 0.35, face: { smile: 0.5 }, faceMix: 0.4, pose: (t) => { const k = smooth(0.05, 0.3, t); return { fingers: CUP, rot: { ...arms(-0.5 - 1.35 * k, -1.0 + 0.8 * k, 0.12), spine: [-0.05 + 0.14 * k, 0, 0] } }; } };
export const ballreach = { duration: 1.1, fadeIn: 0.2, fadeOut: 0.4, face: { surprise: 0.3, smile: 0.3 }, faceMix: 0.4, pose: () => ({ fingers: CUP, rot: { ...arms(-1.35, -0.45, 0.16), spine: [0.06, 0, 0], head: [-0.06, 0, 0] } }) };
