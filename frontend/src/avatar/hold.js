// Something to drink in the right hand while sitting at a table (docs/WORLD.md, things to do together): it stands on the table, is taken, lifted to the mouth and put back.
//
//   avatar.setHold(cup, { rest, meet, rim })   // cup: an Object3D, its origin where one takes it (the handle); it stays where it hangs, only its place and turn are set
//                                              //   rest: where it stands, { position, quaternion } or a position, as cup.position; without it: where it is now
//                                              //   meet: a Vector3 in the scene where two cups touch (play('toast')); without it: in front of oneself
//                                              //   rim: { x, z, y, r }: the middle and the height of the rim and its radius, in the cup's own space; without it: from its shape
//                                              //   straw: its tip in the cup's own space; then one drinks from there and hardly tilts the cup
//   avatar.play('sip' | 'raise' | 'toast' | 'lower')   // resolves when it is done; MOMENTS says when what happens
//   avatar.play('toast', { touch })             // seconds from now until the cups touch (at least avatar.toTouch): the quicker one waits before the chest, so give both the longer of the two
//   avatar.setBite(tool, { tip, food })         // to eat with, also in the right hand: a fork, or nothing but a bite between the fingers. Its origin is where one takes it and +z points at the food,
//                                              //   tip: where the food is on it, in its own space; food: where one takes it from, as tool.position; a part named 'morsel' is seen on the way to the mouth only
//   avatar.play('bite')                        // about as long as a sip. One hand does it all: a raised cup is put down first, and the fork before a cup is taken (toTouch knows)
//   avatar.setHold(null)                       // lets go; the cup stands on the table again and belongs to whoever gave it
import * as THREE from 'three';

export const HOLD_MOVES = ['sip', 'raise', 'toast', 'lower', 'bite'];
const REACH = 0.55, LIFT = 0.7, DRINK = 0.6, LOWER = 0.7, LET_GO = 0.45, RAISE = 0.6, MEET = 0.4, TOUCH = 0.22;
const GRAB = 0.45, DIP = 0.35, SCOOP = 0.12, FEED = 0.65, EAT = 0.3, BACK = 0.6, AWAY = 0.4, CHEW = 1.8; // a bite: to the fork, to the food, take some, to the mouth, in it, back, let go; and how long one chews
/** Seconds after play() until one drinks, and until two cups touch: both when they were raised before (toast) and when the cup stood on the table (toastFromTable). */
export const MOMENTS = { sip: REACH + LIFT + DRINK / 2, toast: MEET, toastFromTable: REACH + RAISE + MEET };
const GRIP = [0.35, 0.8, 0.85, 0.95, 1, 0.5], OPEN = [0.05, 0.3, 0.32, 0.38, 0.42, 0.25];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); }; // gentle: a full cup
const ELBOW = V(-0.5, -1, -0.15); // the elbow stays low and a little outside

/** The middle, the height and the radius of a cup's rim, and where one takes it, from its shape; steam and other things without a surface do not count. */
function shapeOf(cup, rim, straw) {
  let r = rim;
  if (!r) {
    cup.updateMatrixWorld(true); const back = cup.matrixWorld.clone().invert(), box = new THREE.Box3(), one = new THREE.Box3();
    cup.traverse((o) => { if (!o.isMesh || !o.geometry?.attributes.position || o.material?.depthWrite === false) return; o.geometry.computeBoundingBox(); box.union(one.copy(o.geometry.boundingBox).applyMatrix4(back.clone().multiply(o.matrixWorld))); });
    if (box.isEmpty()) box.set(V(-0.03, -0.04, -0.03), V(0.03, 0.04, 0.03));
    const rad = Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2, mid = box.getCenter(V()), far = Math.hypot(mid.x, mid.z), long = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const k = far > 1e-4 ? (far + long - rad) / far : 0; r = { x: mid.x * k, z: mid.z * k, y: box.max.y, r: rad };
  }
  const to = V(r.x, 0, r.z), far = to.length(), dir = far > 1e-4 ? to.clone().divideScalar(far) : V(1, 0, 0);
  return { ...r, dir, straw, take: far > 0.8 * r.r ? V() : V(r.x, 0, r.z).addScaledVector(dir, -r.r) }; // a glass without a handle is taken at its side
}

export function createHold({ root, arms, ctx }) {
  let cup = null, shape = null, rest = null, meet = null, steps = [], w = 0, on = false, up = false, pose = null, from = null, done = null, fresh = false, drinks = 0, lifted = 0;
  let tool = null, forked = false, tooling = false, eats = 0, chews = 0, bites = 0;
  const own = { bite: 0, rot: { neck: [0, 0, 0], head: [0, 0, 0] }, fingers: [...OPEN], k: 0, look: 1, face: 0 };
  /** The space of the avatar from that of the scene, and the cup's own scale in it. */
  const back = () => root.matrixWorld.clone().invert();
  const inHere = (m) => { const p = V(), q = Q(), s = V(); back().multiply(m).decompose(p, q, s); return { p, q, s: s.x }; };
  const standing = () => { const m = new THREE.Matrix4().compose(rest.p, rest.q, cup.scale); if (cup.parent) { cup.parent.updateWorldMatrix(true, false); m.premultiply(cup.parent.matrixWorld); } return inHere(m); };
  const lies = () => { const m = new THREE.Matrix4().compose(tool.rest.p, tool.rest.q, tool.object.scale), up = tool.object.parent; if (up) { up.updateWorldMatrix(true, false); m.premultiply(up.matrixWorld); } return inHere(m); };
  /** The fork with its tip at `at`, pointing along `d`. */
  const points = (at, d, faces, fingers) => { const { s } = lies(), z = d.normalize(), x = V().crossVectors(UP, z).normalize(), q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)); return { p: at.sub(local(tool.tip.x, tool.tip.y, tool.tip.z, s).applyQuaternion(q)), q, s, faces, fingers }; };
  const yaw = (dir) => Q().setFromAxisAngle(UP, Math.atan2(dir.x, dir.z) - Math.atan2(shape.dir.x, shape.dir.z));
  const local = (x, y, z, s) => V(x, y, z).multiplyScalar(s);
  /** Where the cup is and how it is turned at each station; k: how far one drinks. */
  const STATIONS = {
    rest: () => standing(),
    fork: () => ({ ...lies(), faces: V(0.75, -0.65, 0.1), fingers: V(0.55, -0.3, 0.8) }),
    food: () => { const f = tool.food.clone(); f.x += 0.018 * Math.sin(bites * 2.4); f.z += 0.018 * Math.cos(bites * 2.4); if (tool.object.parent) f.applyMatrix4(tool.object.parent.matrixWorld); return points(f.applyMatrix4(back()), V(0.4, -0.85, 0.6), V(0.8, -0.45, -0.1), V(0.45, -0.6, 0.65)); },
    bite: () => { const ahead = V(0, 0, 1).applyQuaternion(arms.W.head).setY(0).normalize(), left = V().crossVectors(UP, ahead); return points(arms.mouth().addScaledVector(ahead, 0.012 - 0.012 * eats), left.clone().multiplyScalar(0.62).addScaledVector(ahead, -0.75).addScaledVector(UP, 0.12), left.clone().multiplyScalar(0.55).addScaledVector(ahead, -0.8), left.clone().multiplyScalar(0.7).addScaledVector(ahead, -0.35).addScaledVector(UP, 0.5)); },
    chest: () => { const { s } = standing(), b = arms.shoulder('r').lerp(arms.shoulder('l'), 0.5), q = yaw(V(0.93, 0, 0.36).normalize()); return { p: V(-0.09, b.y - (ctx.reduced ? 0.16 : 0.09), b.z + 0.33), q, s }; },
    mouth: (k = 0) => {
      const { s } = standing(), ahead = V(0, 0, 1).applyQuaternion(arms.W.head).setY(0).normalize(), left = V().crossVectors(UP, ahead), m = arms.mouth().addScaledVector(ahead, ctx.reduced ? 0.022 : 0.006); if (ctx.reduced) m.y -= 0.02;
      const turn = yaw(left.clone().multiplyScalar(0.86).addScaledVector(ahead, -0.5).normalize()), q = Q().setFromAxisAngle(left.clone().negate(), (shape.straw ? 0.1 : ctx.reduced ? 0.3 : 0.62) * k + 0.08).multiply(turn);
      const near = ahead.clone().negate().applyQuaternion(turn.clone().invert()).multiplyScalar(shape.r * 0.94); // the point of the rim at the lips, in the cup's own space
      if (shape.straw) return { p: m.sub(local(shape.straw.x, shape.straw.y, shape.straw.z, s).applyQuaternion(q)), q, s };
      return { p: m.sub(local(shape.x + near.x, shape.y, shape.z + near.z, s).applyQuaternion(q)), q, s };
    },
    meet: () => {
      const { s } = standing(), b = arms.shoulder('r').lerp(arms.shoulder('l'), 0.5), at = meet ? meet.clone().applyMatrix4(back()) : V(0, b.y - 0.06, b.z + 0.5), to = at.clone().sub(b).setY(0).normalize();
      const q = yaw(V().crossVectors(UP, to).multiplyScalar(0.8).addScaledVector(to, 0.6).normalize()); // the handle away from the other cup
      return { p: at.addScaledVector(to, -shape.r * s).sub(local(shape.x, shape.y * 0.7, shape.z, s).applyQuaternion(q)), q, s };
    },
  };
  /** From one station to the next: first up and then across, and the other way round going down, so it goes round the edge of the table and not through it. */
  function between(a, b, k) {
    const down = b.p.y < a.p.y, high = down ? 1 - soft((1 - k) * 1.3) : soft(k * 1.3), flat = down ? soft(k * 1.2) : soft((k - 0.17) / 0.83);
    const p = V().lerpVectors(a.p, b.p, flat); p.y = a.p.y + (b.p.y - a.p.y) * high; return { p, q: a.q.clone().slerp(b.q, flat), s: b.s, ...(a.faces && b.faces ? { faces: a.faces.clone().lerp(b.faces, flat).normalize(), fingers: a.fingers.clone().lerp(b.fingers, flat).normalize() } : null) };
  }
  const step = (seconds, each, end) => ({ seconds: seconds * (ctx.reduced ? 0.8 : 1), t: 0, each, end });
  const reach = (w0 = w) => { return step(REACH * (1 - w0) + 0.01, (k) => { w = w0 + (1 - w0) * k; pose = STATIONS.rest(); }, () => { on = true; }); };
  const go = (to, seconds) => step(seconds, (k, first) => { if (first) from = pose; pose = between(from, STATIONS[to](), k); lifted = to === 'rest' || to === 'fork' || to === 'food' ? Math.min(lifted, 1 - k) : Math.max(lifted, k); });
  const letGo = () => step(LET_GO, (k) => { on = false; w = 1 - k; pose = STATIONS.rest(); }, () => { w = 0; });
  const morsel = (seen) => { const m = tool?.object.getObjectByName('morsel'); if (m) m.visible = seen; };
  const drop = (w0 = 1) => step(AWAY * w0, (k) => { forked = false; w = w0 * (1 - k); pose = STATIONS.fork(); }, () => { w = 0; tooling = false; });
  /** Until the hand is free of the fork, or of the cup. */
  const free = () => (forked ? [go('fork', BACK * 0.7), drop()] : tooling ? [drop(w)] : []);
  const down = () => (on ? [go('rest', LOWER), letGo()] : w > 0 ? [step(LET_GO * w, ((w0) => (k) => { w = w0 * (1 - k); })(w))] : []);
  const grab = (w0) => step(GRAB * (1 - w0) + 0.01, (k) => { tooling = true; w = w0 + (1 - w0) * k; pose = STATIONS.fork(); }, () => { forked = true; });
  const eat = () => [grab(tooling ? w : 0), go('food', DIP), step(SCOOP, () => { pose = STATIONS.food(); }, () => { morsel(true); }), go('bite', FEED), step(EAT, (k) => { eats = Math.sin(Math.PI * k); if (k > 0.5) { morsel(false); chews = CHEW; } pose = STATIONS.bite(); }, () => { eats = 0; bites++; }), go('fork', BACK), drop()];
  const drink = () => step(DRINK, (k) => { drinks = Math.sin(Math.PI * k) ** 0.7; pose = STATIONS.mouth(drinks); }, () => { drinks = 0; });
  const finish = () => { const d = done; done = null; d?.(); };
  const set = (o, p) => { // into the space it hangs in
    const m = new THREE.Matrix4().compose(p.p, p.q, V(p.s, p.s, p.s)).premultiply(root.matrixWorld); if (o.parent) m.premultiply(o.parent.matrixWorld.clone().invert());
    const s = V(); m.decompose(o.position, o.quaternion, s);
  };
  const lay = () => { tool.object.position.copy(tool.rest.p); tool.object.quaternion.copy(tool.rest.q); };
  const stand = () => { cup.position.copy(rest.p); cup.quaternion.copy(rest.q); };
  return {
    own,
    get active() { return w > 0 || steps.length > 0; },
    /** Seconds until the cup could touch another one, if play('toast') came now. */
    get toTouch() { return (ctx.reduced ? 0.8 : 1) * ((forked ? BACK * 0.7 + AWAY : tooling ? AWAY * w : 0) + (on ? 0 : REACH * (1 - (tooling ? 0 : w)) + 0.01) + (up ? 0 : RAISE) + MEET); },
    /** 'up' while the cup is held before the chest. */
    get state() { return up ? 'up' : steps.length ? 'moves' : 'rest'; },
    set(object, { rest: r = null, meet: m = null, rim = null, straw = null } = {}) {
      if (tool) { lay(); morsel(false); tool = null; forked = tooling = false; eats = 0; }
      if (cup) { if (on) stand(); steps = w > 0 ? [step(LET_GO * w, ((w0) => (k) => { w = w0 * (1 - k); })(w), () => { w = 0; })] : []; on = up = false; drinks = lifted = 0; finish(); }
      cup = object ?? null; if (!cup) return;
      const p = r?.position ?? r ?? cup.position, q = r?.quaternion ?? cup.quaternion; rest = { p: Array.isArray(p) ? V(...p) : V(p.x, p.y, p.z), q: q.clone() }; meet = m?.isVector3 ? m.clone() : Array.isArray(m) ? V(...m) : null; stand(); shape = shapeOf(cup, rim, straw);
    },
    /** What one eats with; it goes with the cup: a new cup, or none, takes it away. */
    setTool(object, { tip, food } = {}) {
      if (tool) { lay(); morsel(false); if (tooling) { steps = [step(LET_GO * w, ((w0) => (k) => { w = w0 * (1 - k); })(w), () => { w = 0; })]; forked = tooling = false; eats = 0; finish(); } }
      tool = object ? { object, tip: tip.clone(), food: food.clone(), rest: { p: object.position.clone(), q: object.quaternion.clone() } } : null; morsel(false);
    },
    /** Without a cup nothing happens. A second drink while one is drinking is left out. */
    play(name, { touch = 0 } = {}) {
      if (name === 'bite') {
        if (!tool || !cup || (steps.length && !up)) return Promise.resolve();
        const first = down(); fresh = true; finish(); up = false; steps = [...first, ...eat(), step(0, () => {}, finish)];
        return new Promise((resolve) => { done = resolve; });
      }
      if (!cup || (name === 'lower' && !up) || (name === 'raise' && up)) return Promise.resolve();
      if (steps.length && !up && done && name === 'sip') return Promise.resolve();
      const still = Math.max(0, touch - this.toTouch), start = () => { fresh = true; const f = free(); return on ? [] : [...f, reach(f.length ? 0 : w)]; }, high = up; finish(); up = false;
      if (name === 'raise') steps = [...start(), go('chest', RAISE), step(0, () => {}, () => { up = true; finish(); })];
      else {
        const way = name === 'sip' ? [go('mouth', LIFT), drink()] : name === 'toast' ? [...(high ? [] : [go('chest', RAISE)]), ...(still > 0 ? [{ seconds: still, t: 0, each: () => { pose = STATIONS.chest(); } }] : []), go('meet', MEET), step(TOUCH, () => { pose = STATIONS.meet(); })] : [];
        steps = [...start(), ...way, go('rest', LOWER), letGo(), step(0, () => {}, finish)];
      }
      return new Promise((resolve) => { done = resolve; });
    },
    /** Before the joints are set: what else moves with it. */
    before(dt) {
      if (fresh || (this.active && !arms.size)) { fresh = false; arms.measure(GRIP); }
      this.dt = dt; if (chews > 0) chews = Math.max(0, chews - dt); own.bite = Math.max(0.55 * eats, chews > 0 ? 0.13 * (0.5 - 0.5 * Math.cos(chews * 11)) * Math.min(1, 3 * chews) : 0); const k = soft(w), near = lifted * (up ? 0.3 : 1);
      own.k = k; own.look = 1 - 0.65 * near * k; own.face = drinks; own.rot.head[0] = k * (0.16 * (1 - lifted) - 0.12 * drinks * (ctx.reduced ? 0.3 : 1)); own.rot.neck[0] = own.rot.head[0] * 0.4;
      for (let i = 0; i < 6; i++) own.fingers[i] = OPEN[i] + (GRIP[i] - OPEN[i]) * (on || forked ? 1 : clamp((w - 0.7) / 0.3, 0, 1));
    },
    /** After the joints are set: the arm, and the cup in the hand. */
    after(joints) {
      if (!this.active || !arms.size) return;
      root.updateWorldMatrix(true, false); arms.turn();
      let left = this.dt; if (up && cup) pose = STATIONS.chest();
      while (steps.length) {
        const s = steps[0], first = s.t === 0; s.t += left; s.each(s.seconds > 0 ? Math.min(1, s.t / s.seconds) : 1, first);
        if (s.t < s.seconds) break;
        left = Math.max(0, s.t - s.seconds); steps.shift(); s.end?.(); if (up) break;
      }
      if (tool && !forked) lay();
      if (!(w > 0) || !pose) { if (cup && !on) stand(); if (!(w > 0)) pose = null; return; }
      const much = soft(w), dir = shape.dir.clone().applyQuaternion(pose.q).setY(0).normalize(), faces = pose.faces ?? (dir.x > 0.2 ? dir : V(0.93, 0, 0.36)), point = pose.p.clone(); if (!pose.faces) point.add(shape.take.clone().multiplyScalar(pose.s).applyQuaternion(pose.q));
      // what the arm cannot reach, the back does
      const wrist = arms.size.r.pinch.length(), reaches = arms.length('r') * 0.94 + wrist * 0.8, spine = joints.spine.rotation, was = spine.x; let lo = 0, hi = 0.6;
      const far = (lean) => { spine.x = was + lean; arms.turn(); return arms.shoulder('r').distanceTo(point) - reaches; };
      if (far(0) > 0) { for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (far(mid) > 0) lo = mid; else hi = mid; } } else hi = 0;
      const lean = hi * much; spine.x = was + lean; joints.neck.rotation.x -= 0.35 * lean; joints.head.rotation.x -= 0.35 * lean; arms.turn();
      this.missed = arms.put('r', { point, faces, fingers: pose.fingers?.clone() ?? V(0.25, 0.05, 1), straight: 0.72, pole: ELBOW }, much);
      if (cup) { if (on) set(cup, pose); else stand(); }
      if (tool && forked) set(tool.object, pose);
    },
  };
}
