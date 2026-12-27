// What the arms do while one stands (docs/AVATAR.md): a hand on the hip, a thumb at the pocket, the hands together. stand.js moves the weight; with every change of leg the
// arms go over to the next of these. Where the hands lie is worked out for this body in these clothes, so nobody's hand hangs in the air or in the cloth.
// Everything else goes over it: a gesture, a cup, a dance, walking and sitting.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CURL = { rest: [0.16, 0.3, 0.3, 0.3, 0.3, 1], hip: [0.05, 0.2, 0.28, 0.34, 0.4, 0.9], pocket: [-0.05, 0.3, 0.36, 0.42, 0.46, 1], round: [0.25, 0.42, 0.46, 0.5, 0.52, 1], soft: [0.12, 0.16, 0.24, 0.32, 0.38, 0.95] };

/**
 * The poses of each figure, in turn; the first is the one the first screen opens with. Even ones stand on the left leg, odd ones on the right (stand.js).
 * l, r: what that hand does; without one it hangs. head: added to the head, radians.
 */
export const POSES = {
  female: [
    { name: 'hip', l: 'hip', head: [0.02, -0.05, -0.05] },
    { name: 'together', l: 'under', r: 'over', head: [0.03, 0.04, 0.05] },
    { name: 'elbow', l: 'elbow', head: [0.02, 0.05, 0.05] },
    { name: 'easy', head: [0, -0.04, 0.03] },
  ],
  male: [
    { name: 'pocket', l: 'pocket', head: [0, -0.05, -0.02] },
    { name: 'cuff', l: 'cuffed', r: 'cuff', head: [0.05, 0.05, 0.02] },
    { name: 'pockets', l: 'pocket', r: 'pocket', head: [-0.01, 0.05, 0.02] },
    { name: 'easy', head: [0, -0.05, 0.02] },
  ],
};

/** What the trunk is measured on: the body and what is worn on it, not the head and its hair (hundreds of thousands of points). */
function clothed(root) {
  const out = [], look = (o) => { if (!o.visible) return; if (o.isSkinnedMesh && o.geometry.attributes.skinIndex && !/hair|fuzz|head|beard|lash/i.test(o.name || o.material?.name || '')) out.push(o); o.children.forEach(look); };
  root.children.forEach(look); return out; // also while the whole avatar is still hidden
}

/** How wide and how deep the trunk is, clothes and all, from the points of whatever is seen. In the avatar's own space; middle: where the hips are sideways. */
export function measureTrunk(root, { every = 3, middle = 0 } = {}) {
  const CELL = 0.03, back = root.matrixWorld.clone().invert(), side = new Map(), front = new Map(), p = V(), arm = /UpperArm|Forearm|Hand|Finger|Clavicle|Head|Hair|Jaw|Face/i;
  for (const o of clothed(root)) {
    const g = o.geometry, at = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, limb = o.skeleton.bones.map((b) => arm.test(b.name)), m = back.clone().multiply(o.matrixWorld);
    for (let i = 0; i < at.count; i += every) {
      p.fromBufferAttribute(at, i).applyMatrix4(m); if (p.y < 0.7 || p.y > 1.5) continue;
      let out = 0; for (let c = 0; c < 4; c++) if (limb[si.getComponent(i, c)]) out += sw.getComponent(i, c); if (out > 0.25) continue;
      o.getVertexPosition(i, p).applyMatrix4(m); p.x -= middle; const y = Math.round(p.y / CELL);
      if (Math.abs(p.z) < 0.08) { const k = `${y}|${p.x > 0}`; side.set(k, Math.max(side.get(k) ?? 0, Math.abs(p.x))); }
      const k = `${Math.round(p.x / CELL)}|${y}`; front.set(k, Math.max(front.get(k) ?? -1, p.z));
    }
  }
  const near = (get, none) => { let best = -1; for (let d = -1; d <= 1; d++) best = Math.max(best, get(d) ?? -1); return best > -1 ? best : none; };
  return {
    /** Half the width at a height, on the left (x > 0) or the right. */
    side: (y, left) => near((d) => side.get(`${Math.round(y / CELL) + d}|${left}`), 0.16),
    /** How far forward the front is at a point. */
    front: (x, y) => { let z = -1; for (const dx of [-1, 0, 1]) z = Math.max(z, near((d) => front.get(`${Math.round(x / CELL) + dx}|${Math.round(y / CELL) + d}`), -1)); return z > -1 ? z : 0.12; },
  };
}

/** @param stance stand.js createStance: which leg, the how manieth stand it is (count) and how far the change is (over) */
export function createPosing({ root, arms, ctx, kind }) {
  const poses = POSES[kind]; let trunk = null, start = 0, w = 0, seen = '', tick = 0, wide = 0;
  const own = { k: 0, head: [0, 0, 0], fingers: { l: CURL.rest, r: CURL.rest } }, sides = poses?.map((p) => ({ ...p, l: p.r, r: p.l, head: [p.head[0], -p.head[1], -p.head[2]] })), at = (n) => (start % 2 ? sides : poses)[(((start + n) % poses.length) + poses.length) % poses.length];
  // a point of the body as it was measured, taken along by the hips or by the chest
  const on = (joint, x, y, z) => { const o = joint === 'hips' ? arms.size.hips : arms.size.hips.clone().add(arms.size.spine); const b = joint === 'hips' ? o : o.clone().sub(arms.size.hips).applyQuaternion(arms.W.hips).add(arms.size.hips); return V(x + arms.size.hips.x, y, z).sub(o).applyQuaternion(arms.W[joint]).add(b); };
  const belly = (y) => Math.max(...[-0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18].flatMap((x) => [y, y + 0.05].map((h) => trunk.front(x, h)))), full = () => wide > 0.08; // full: over a skirt or a long coat (armRoom); the hands lie higher then, at the waist
  const HANDS = {
    // hanging: beside the thigh, the elbow a little bent and behind, the back of the hand half to the front; the right one a little further forward
    hang(s, k) { const from = arms.shoulder(s), y = from.y - arms.length(s) * 0.955 - 0.05, x = Math.max(trunk.side(Math.max(0.72, y), k > 0), trunk.side(y + 0.14, k > 0)) + (full() ? 0.062 : 0.036); return { point: on('hips', k * Math.min(x, Math.abs(from.x - arms.size.hips.x) + 0.12), y, (k > 0 ? 0.035 : 0.075) + (full() ? 0.035 : 0)), faces: V(-k, 0, k > 0 ? -0.3 : -0.55), fingers: V(-k * 0.06, -1, 0.16), straight: 0.6, pole: V(k * 0.45, 0, -1) }; },
    hip(s, k) { const y = arms.size.hips.y + 0.085, x = trunk.side(y, k > 0) + 0.012; return { point: on('hips', k * x, y, 0.035), faces: V(-k, -0.25, -0.1), fingers: V(-k * 0.25, -0.45, 1), straight: 0.35, pole: V(k, 0.05, -0.45) }; },
    /** The hand laid on the outside of the hip, over the pocket: on whatever is worn there, never through it. */
    pocket(s, k) { const y = arms.size.hips.y - 0.02, a = 0.5, x = trunk.side(y, k > 0) * Math.cos(a) + 0.016, z = Math.max(0.05, trunk.front(k * x * 0.6, y)) * Math.sin(a) + 0.012; return { point: on('hips', k * x, y, z), faces: V(-k * 0.85, 0, -0.5), fingers: V(-k * 0.1, -1, 0.3), straight: 0.45, pole: V(k * 0.75, 0, -0.8) }; },
    under(s, k) { const y = arms.size.hips.y + (full() ? 0.11 : -0.005); return { point: on('hips', -k * 0.015, y, belly(y) + 0.06), faces: V(0, -0.3, -1), fingers: V(-k, -0.55, 0.1), straight: 0.75, pole: V(k, -0.3, -0.45) }; },
    over(s, k) { const y = arms.size.hips.y + (full() ? 0.115 : 0.005); return { point: on('hips', -k * 0.035, y, belly(y) + 0.095), faces: V(0, -0.35, -1), fingers: V(-k, -0.5, 0.05), straight: 0.65, pole: V(k, -0.3, -0.4) }; },
    elbow(s, k) { const y = arms.size.hips.y + 0.17, x = trunk.side(y, k < 0); return { point: on('spine', -k * (x + 0.02), y, belly(y) + (full() ? 0.05 : 0.02)), faces: V(-k * 0.15, -0.1, -1), fingers: V(-k, 0.1, -0.35), straight: 0.6, pole: V(k * 0.85, -0.5, 0.35) }; },
    cuffed(s, k) { const y = arms.size.hips.y + 0.05; return { point: on('spine', -k * 0.02, y, belly(y) + 0.07), faces: V(0, -0.35, -1), fingers: V(-k, -0.2, 0.2), straight: 0.8, pole: V(k, -0.5, -0.4) }; },
    cuff(s, k) { const y = arms.size.hips.y + 0.055; return { point: on('spine', -k * 0.06, y, belly(y) + 0.115), part: 'pinch', faces: V(0, -0.5, -1), fingers: V(-k, -0.15, 0.05), straight: 0.6, pole: V(k, -0.45, -0.3) }; },
  };
  const curl = { hip: 'hip', pocket: 'pocket', under: 'soft', over: 'round', elbow: 'round', cuffed: 'soft', cuff: 'round' };
  let now = null, next = null, over = 0;
  return {
    own, get name() { return now?.name ?? null; },
    /** Clothes or body have changed: measure again. */
    anew() { trunk = null; },
    /** Which pose is the first: a different one for each of many. From an odd one on all of them are mirrored, for one stands on the other leg then. */
    from(n) { start = poses ? Math.abs(Math.round(n)) % poses.length : 0; },
    /** Before anything is moved. room: stand.js armRoom; free: 0..1, how far the arms have nothing else to do */
    before(stance, free, room = 0) {
      wide = room;
      own.k = w = poses ? free : 0; if (!(w > 0.001)) return;
      if (!trunk || tick++ % 20 === 0) { const s = clothed(root).map((o) => o.id).join(); if (s !== seen) { seen = s; trunk = null; } } // clothes come a moment after they are chosen
      if (!trunk || !arms.size) { arms.measure(CURL.rest); trunk = measureTrunk(root, { middle: arms.size.hips.x }); }
      now = at(stance.count); next = at(stance.count + 1); over = stance.over;
      const h = (p) => p.head ?? [0, 0, 0], f = (p, s) => CURL[curl[p[s]] ?? 'rest'], mix = (a, b) => a.map((v, i) => v + (b[i] - v) * over);
      own.head = mix(h(now), h(next)).map((v) => v * w); for (const s of ['l', 'r']) own.fingers[s] = mix(f(now, s), f(next, s));
    },
    /** After the joints are set. busy: { l, r } 0..1, how far a gesture has that arm */
    after(busy) {
      if (!(w > 0.001) || !trunk) return; arms.turn();
      for (const [s, k] of [['l', 1], ['r', -1]]) {
        const free = w * (1 - busy[s]); if (!(free > 0.001)) continue;
        const put = (what, much) => { if (much > 0.001) arms.put(s, { part: 'palm', ...HANDS[!what || (what === 'elbow' && full()) ? 'hang' : what](s, k) }, much); };
        put(now[s], free); if (next[s] !== now[s]) put(next[s], over * free);
      }
    },
  };
}
