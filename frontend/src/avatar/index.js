// Avatar module - the ONLY thing the rest of the app talks to.
//
//   const avatar = createAvatar();
//   scene.add(avatar.object3d);            // add to a Three.js scene
//   avatar.jointNames                      // ['hips', 'spine', ...] named joints
//   avatar.gestureNames                    // ['wave', 'nod', 'think', 'success', 'dance', ...]
//   avatar.play('wave')                    // Promise, resolves when the avatar is back at idle
//   avatar.setReducedMotion(true)          // honour prefers-reduced-motion
//   avatar.update(dtSeconds)               // call every frame
//   avatar.setLookAt({yaw, pitch, eyes?} | null)  // turn the head (with neck and spine) by these radians, eased, and the eyes [yaw, pitch] further: to look at someone (conversation/)
//   avatar.applySpec(spec)                 // styled rigs only: live-update colours and proportions
//   avatar.setPhotoFace({texture, landmarks} | null)  // styled rigs only: project the photo face
//   avatar.faceShape()                     // realistic body: { used, reason } of the 3D face model fitted to the photo, or null
//   avatar.setSpeaking(on)                 // talking: small head movement (eased in/out)
//   avatar.setMouth({open, widthFactor, shape})  // 0..1 mouth opening from the audio; the face follows (styled rigs)
//   avatar.play(name, {strength, quiet})   // talking beats: 'beat_r' | 'beat_l' | 'beat_both'; quiet = never interrupt
//   avatar.play('point_l' | 'point_r')     // the arm out to something beside it (its own left or right); acting.js has the other gestures that go with words
//   avatar.play('stroke', {low})          // crouches and strokes a pet in front of it (stroke.js); low: 0..1, how small the animal is
//   avatar.play('reach', {ahead, side, high}) // while sitting: puts the right hand on something on the table (reach.js)
//   avatar.play('sketch')                  // draws on a board at the right hand (sketch.js)
//   avatar.play('ballhold' | 'ballthrow' | 'ballreach') // with a ball before the chest (ballplay.js)
//   avatar.setHold(cup, {rest, meet}); avatar.play('sip' | 'raise' | 'toast' | 'lower' | 'bite') // while sitting: a cup in the right hand (hold.js)
//   avatar.setDance({ name, role, clock, scales, turn }) // 'slow' or 'lively', for two on one clock; null stops (dance.js)
//   avatar.setLean(on)                     // while sitting: leans back on both hands and looks ahead, now and then to where setLookAt points (lean.js)
//   avatar.feel('glad' | 'sorry', seconds) // the face of one sentence; a chosen mood stays as it is
//   avatar.setMirror(state | null)         // mirror mode: copy a face from the webcam (state from mirror.js createMirror().update); null = own life
//   avatar.setPhotoMatch(0..1)             // styled rigs: how far the photo's skin colour is moved to the body skin tone
//   avatar.wear(look)                      // realistic body: clothes, hats, jewellery, dyed hair (wardrobe.js); avatar.canWear says whether it can
//   avatar.kind                            // 'mannequin' | 'styled' | 'male' | 'female' (maleRig.js, femaleRig.js, loaded from files)
//   avatar.viewScale                       // how high the face is, 1 = the man at standard height: where the face view looks
//   avatar.moodNames                       // ['happy', 'surprised', 'angry', 'thinking'] (moods.js)
//   avatar.setMood(name | null, {gesture}) // a face, posture and gaze that stay until changed, blended in; plays a short matching gesture unless gesture: false
//   avatar.mood                            // the mood chosen last, or null
//   avatar.reactionNames                   // ['wave', 'laugh']: one-off gestures with a face; avatar.play(name) plays them
//
// To swap the stand-in for a photo-based avatar, return the same shape from another
// factory (object3d + joints for JOINT_NAMES + rest). The gestures and animator stay as is.
import { buildRig, JOINT_NAMES } from './rig.js';
import { walkPose } from './walk.js';
import { sitPose } from './sit.js';
import { REST_FINGERS, armRoom, createStance, standPose } from './stand.js';
import { createPosing } from './posing.js';
import { mirrorJoints } from './mirror.js';
import { GESTURES, GESTURE_NAMES, idle } from './gestures.js';
import { ACT_GESTURES, FEELINGS } from './acting.js';
import { stroke } from './stroke.js';
import { reach } from './reach.js';
import { sketch } from './sketch.js';
import { ballhold, ballreach, ballthrow } from './ballplay.js';
import { createArms } from './arm.js';
import { createDance } from './dance.js';
import { HOLD_MOVES, createHold } from './hold.js';
import { createLean } from './lean.js';
import { easeInOutCubic, lerp } from './ease.js';
import { buildStyledRig } from './styledRig.js';
import { GAZE_LIMIT, createBlinker, createGaze, talkingHead } from './faceAnim.js';
import { MOODS, MOOD_GESTURES, MOOD_NAMES, REACTION_NAMES, createMoodMixer, gestureFace } from './moods.js';

const ALL_GESTURES = { ...GESTURES, ...MOOD_GESTURES, ...ACT_GESTURES, stroke, reach, sketch, ballhold, ballreach, ballthrow };
const FEEL_FADE = 0.4; // seconds a feeling takes to come and to go
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Convenience: an avatar with the stylised rig built from a spec. */
export const createStyledAvatar = (spec) => createAvatar(buildStyledRig(spec));

const INTERRUPT_FADE = 0.3;
const GLANCE_BLINK = 0.4; // share of glances away that come with a blink

export function createAvatar(rig = buildRig()) {
  const { root, joints, rest } = rig;
  const ctx = { reduced: false };
  const lookAt = { want: [0, 0], now: [0, 0], eyes: [0, 0] }; // setLookAt: yaw and pitch the head is turned to, on top of everything else; eyes: how much further the eyes look
  let time = 0;
  let layers = [];
  // mirror mode (setMirror): the face from the webcam, and how far it has taken over (0..1, eased in and out by the mirror itself)
  let mirror = null, mk = 0;
  if (rig.setExpression) { // the lids, eyes and mouth follow the webcam instead of the blinker, the gaze and the lip sync
    const own = rig.setExpression;
    rig.setExpression = (e) => {
      if (!(mk > 0)) return own(e);
      const mix = (a, b) => a + (b - a) * mk, m = mirror;
      return own({ ...e, blink: mix(e.blink ?? 0, Math.max(m.face?.eyeBlinkLeft ?? 0, m.face?.eyeBlinkRight ?? 0)),
        gaze: [mix(e.gaze?.[0] ?? 0, m.gaze?.[0] ?? 0), mix(e.gaze?.[1] ?? 0, m.gaze?.[1] ?? 0)],
        open: mix(e.open ?? 0, m.open ?? 0), widthFactor: mix(e.widthFactor ?? 1, m.widthFactor ?? 1), exact: true, mirror: { weights: m.face ?? {}, k: mk } });
    };
  }

  const talk = { target: 0, k: 0, mouth: { open: 0, widthFactor: 1, shape: 0 } };
  const walk = { speed: 0, gone: 0, k: 0 }; // setWalk()
  const sit = { on: false, height: 0.47, k: 0, wheel: null }; // setSit()
  const arms = createArms(rig), hold = createHold({ root, arms, ctx }), lean = createLean({ arms, ctx }), dance = createDance({ arms, ctx }); let shifted = 0; // metres the hips have gone to the side
  let carry = null; // setCarry()
  let still = false; // for a picture: the eyes stay open
  let feeling = null; // { face, t, seconds }: see feel()
  const blinker = createBlinker(), gaze = createGaze(), moods = createMoodMixer(), stance = createStance(), posing = createPosing({ root, arms, ctx, kind: rig.bones ? rig.kind : null }); let room = 0; // what the clothes need between arm and hip

  function play(name, opts = {}) {
    if (HOLD_MOVES.includes(name)) return hold.play(name, opts);
    const gesture = ALL_GESTURES[name];
    if (!gesture) return Promise.reject(new Error(`Unknown gesture "${name}"`));
    const quiet = !!opts.quiet;
    // a talking beat does not cut off a gesture that goes with the words either
    if (quiet && !gesture.act && layers.some((l) => l.gesture.act && l.state !== 'out')) return Promise.resolve();
    // a quiet gesture (a talking beat) never cuts off a gesture the user asked for; it is simply skipped
    if (quiet && layers.some((l) => !l.quiet && l.state !== 'out')) return Promise.resolve();
    for (const l of layers) {
      if (l.state !== 'out') { l.state = 'out'; l.outRate = 1 / (quiet ? 0.2 : INTERRUPT_FADE); l.interrupted = true; }
    }
    return new Promise((resolve) => {
      layers.push({ name, gesture, pose: rig.poses?.[name] ?? gesture.pose, opts, quiet, t: 0, k: 0, state: 'in', outRate: 1 / gesture.fadeOut, interrupted: false, resolve });
    });
  }

  // setLookAt: the eyes hold the one looked at as they would hold the viewer (they take the turned head and lookAt.eyes as their front)
  const ownGaze = gaze.update, attends = () => hold.own.look * lean.own.look; // less while the eyes are on a cup, or on the sea
  gaze.update = (dt, head, reduced) => { const k = attends(); return ownGaze(dt, [head[0] - k * (lookAt.now[0] + lookAt.eyes[0]), head[1] - k * (lookAt.now[1] + lookAt.eyes[1])], reduced); };

  function advance(layer, dt) {
    const g = layer.gesture;
    layer.t += dt;
    if (layer.state === 'in') {
      layer.k += dt / g.fadeIn;
      if (layer.k >= 1) { layer.k = 1; layer.state = 'hold'; }
    }
    if ((layer.state === 'in' || layer.state === 'hold') && layer.t >= g.duration - g.fadeOut) {
      layer.state = 'out';
    }
    if (layer.state === 'out') layer.k -= dt * layer.outRate;
  }

  function update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    time += dt;
    hold.before(dt); lean.before(dt, hold.active ? 0 : sit.k, talk.k); // first: they measure the body as it was left
    if (carry?.fresh) { arms.measure(carry.grip); carry.fresh = false; carry.taken?.(arms.size.r); }
    dance.before(dt, room, shifted); posing.before(stance, (1 - walk.k) * (1 - easeInOutCubic(sit.k)) * (1 - dance.own.k) * (1 - hold.own.k) * (1 - lean.own.k) * (1 - mk), room);

    const side = stance.update(dt, ctx.reduced);
    const base = idle(time, ctx);
    // standing (stand.js), as far as one does: not while walking, sitting, or in a gesture that has its own legs
    const legs = layers.reduce((most, l) => Math.max(most, l.legs ? easeInOutCubic(clamp(l.k, 0, 1)) : 0), 0), stands = (1 - walk.k) * (1 - easeInOutCubic(sit.k)) * (1 - legs) * (1 - dance.own.k), stand = standPose(side, room, rig.kind);
    for (const n in stand.rot) if (n !== 'spine' && n !== 'neck') { const b = (base.rot[n] ??= [0, 0, 0]); for (let i = 0; i < 3; i++) b[i] += stands * stand.rot[n][i]; }
    shifted = stands * stand.shift + dance.own.k * dance.own.shift; rig.shift?.(shifted);
    const rot = {};
    for (const n of JOINT_NAMES) rot[n] = base.rot[n] ? [...base.rot[n]] : [0, 0, 0];
    let rootY = stands * stand.rootY * root.scale.y;
    const fingers = { l: [...REST_FINGERS.l], r: [...REST_FINGERS.r] }, busy = { l: 0, r: 0 };
    if (posing.own.k > 0) { for (const s of ['l', 'r']) for (let i = 0; i < 6; i++) fingers[s][i] = lerp(fingers[s][i], posing.own.fingers[s][i], posing.own.k); for (let i = 0; i < 3; i++) rot.head[i] += posing.own.head[i]; }

    // the mood: a posture added to the idle one, and its face (below)
    const mood = moods.update(dt, time, ctx);
    for (const n in mood.rot) if (rot[n]) for (let i = 0; i < 3; i++) rot[n][i] += mood.rot[n][i];
    const face = { ...mood.face }, atRest = (1 - Object.values(moods.shares).reduce((a, b) => a + b, 0)) * (1 - mk) * (1 - 0.5 * talk.k); // the trace of a smile belongs to a face without a mood; in mirror mode the face is the person's own
    if (atRest > 0.001) for (const c in base.face) face[c] = (face[c] ?? 0) + atRest * base.face[c];

    if (feeling) {
      feeling.t += dt;
      const w = moods.mood ? 0 : easeInOutCubic(clamp(Math.min(feeling.t, feeling.seconds + FEEL_FADE - feeling.t) / FEEL_FADE, 0, 1));
      for (const c in feeling.face) face[c] = lerp(face[c] ?? 0, feeling.face[c], w);
      if (feeling.t >= feeling.seconds + FEEL_FADE) feeling = null;
    }

    walk.k += ((walk.speed > 0.05 ? 1 : 0) - walk.k) * (1 - Math.exp(-dt / 0.12));
    if (walk.k > 0.005) { // under the gestures: one can wave while walking
      walk.gone += walk.speed * dt / root.scale.y;
      const step = walkPose(walk.gone, walk.k, ctx.reduced, rig.kind);
      for (const n in step.rot) for (let i = 0; i < 3; i++) rot[n][i] += step.rot[n][i];
      rootY += step.rootY * root.scale.y;
    } else if (walk.speed <= 0.05) walk.gone = 0;

    // sitting: the arms rest under the gestures, so one can wave; the legs and the height come after them, so nothing lifts one off the seat
    sit.k = clamp(sit.k + (sit.on ? dt : -dt) / 0.7, 0, 1);
    const seated = sit.k > 0 ? sitPose(sit.height, root.scale.y, ctx.reduced ? 0 : time, sit.wheel) : null, sw = easeInOutCubic(sit.k);
    const rest_ = (pose) => { for (const n in pose) for (let i = 0; i < 3; i++) rot[n][i] = lerp(rot[n][i], pose[n][i], sw); };
    if (seated) rest_(seated.arms);
    if (dance.own.pose) { // over the standing, under the gestures, so one can still wave
      const { k, pose } = dance.own; for (const n in pose.rot) for (let i = 0; i < 3; i++) rot[n][i] = lerp(rot[n][i], pose.rot[n][i], k);
      rootY = lerp(rootY, pose.rootY * root.scale.y, k); face.smile = Math.max(face.smile ?? 0, dance.own.smile); face.cheek = Math.max(face.cheek ?? 0, dance.own.smile * 0.8);
    }

    // talking: head movement, eased in and out
    talk.k += (talk.target - talk.k) * (1 - Math.exp(-dt / 0.25));
    const th = talkingHead(time, talk.k < 0.01 ? 0 : talk.k, talk.mouth.open, ctx.reduced);
    if (th) for (const n in th) for (let i = 0; i < 3; i++) rot[n][i] += th[n][i];
    // mirror mode: the person's head turn takes the place of the head's own movements (gestures still play over it; the body keeps breathing)
    mk = mirror ? Math.max(0, Math.min(1, mirror.strength ?? 0)) : 0;
    if (mk > 0) {
      const mj = mirrorJoints(mirror.head, mk);
      for (const n in mj) for (let i = 0; i < 3; i++) rot[n][i] = rot[n][i] * (1 - mk) + mj[n][i];
      const f = mirror.face ?? {}; // and the person's own face that of the mood: brows, wide eyes, and the cheeks that go with a real smile (the lids and the mouth: rig.setExpression above)
      const own = { browUp: 0, browUpL: f.browUpLeft, browUpR: f.browUpRight, browDown: f.browDown, eyeWide: f.eyeWide, cheek: 0.45 * ((f.mouthSmileLeft ?? 0) + (f.mouthSmileRight ?? 0)), smile: 0.5 * ((f.mouthSmileLeft ?? 0) + (f.mouthSmileRight ?? 0)) };
      for (const c of new Set([...Object.keys(face), ...Object.keys(own)])) face[c] = lerp(face[c] ?? 0, own[c] ?? 0, mk);
    }

    for (const layer of layers) {
      advance(layer, dt);
      const w = easeInOutCubic(Math.max(0, Math.min(1, layer.k)));
      const pose = layer.pose(layer.t, ctx, layer.opts);
      layer.legs = !!(pose.rot.hip_l || pose.rot.hip_r || pose.rot.hips);
      for (const n in pose.rot) {
        const target = pose.rot[n];
        const cur = rot[n];
        if (!cur) continue;
        cur[0] = lerp(cur[0], target[0], w);
        cur[1] = lerp(cur[1], target[1], w);
        cur[2] = lerp(cur[2], target[2], w);
      }
      for (const s of ['l', 'r']) if (pose.rot[`shoulder_${s}`] || pose.rot[`elbow_${s}`] || pose.rot[`wrist_${s}`]) busy[s] = Math.max(busy[s], w);
      for (const s of ['l', 'r']) if (pose.fingers?.[s] || pose.rot[`shoulder_${s}`] || pose.rot[`elbow_${s}`] || pose.rot[`wrist_${s}`]) for (let i = 0; i < 6; i++) fingers[s][i] = lerp(fingers[s][i], pose.fingers?.[s]?.[i] ?? 0, w); // a nod leaves the hands at rest
      if (pose.rootY !== undefined) rootY = lerp(rootY, pose.rootY, w);
      const gf = gestureFace(layer.gesture, layer.t); // a gesture with a face of its own (a laugh, a wave) takes over from the mood while it plays
      if (gf) {
        const mix = w * (layer.gesture.faceMix ?? 1);
        for (const c of new Set([...Object.keys(face), ...Object.keys(gf)])) face[c] = lerp(face[c] ?? 0, gf[c] ?? 0, mix);
      }
    }

    for (const layer of layers) {
      if (layer.state === 'out' && layer.k <= 0) layer.resolve();
    }
    layers = layers.filter((l) => !(l.state === 'out' && l.k <= 0));

    for (const o of [hold.own, lean.own]) if (o.k > 0) {
      for (const n in o.rot) for (let i = 0; i < 3; i++) rot[n][i] += o.rot[n][i];
      for (const s of o === hold.own ? ['r'] : ['l', 'r']) for (let i = 0; i < 6; i++) fingers[s][i] = lerp(fingers[s][i], o.fingers[i], o.k);
    }
    if (carry?.k > 0) { for (let i = 0; i < 6; i++) fingers.r[i] = lerp(fingers.r[i], carry.grip[i], carry.k); for (let i = 0; i < 3; i++) rot.head[i] += carry.head[i] * carry.k; }
    if (hold.own.face > 0) { face.open = Math.max(face.open ?? 0, 0.16 * hold.own.face); face.round = Math.max(face.round ?? 0, hold.own.face); face.smile = (face.smile ?? 0) * (1 - 0.8 * hold.own.face); } // the lips at the rim
    if (hold.own.bite > 0) face.open = Math.max(face.open ?? 0, hold.own.bite); // a bite, and then chewing
    if (lean.own.smile > 0) { face.smile = Math.max(face.smile ?? 0, lean.own.smile); face.cheek = Math.max(face.cheek ?? 0, lean.own.smile * 0.8); }

    if (seated) { if (lean.own.legs > 0) for (const [s, out] of [['l', 0.34], ['r', 0.16]]) { seated.legs[`knee_${s}`][0] -= out * lean.own.legs; seated.legs[`ankle_${s}`][0] += out * 0.6 * lean.own.legs; } rest_(seated.legs); rootY = lerp(rootY, seated.rootY, sw); }

    for (const n of ['spine', 'neck']) for (let i = 0; i < 3; i++) rot[n][i] += stands * stand.rot[n][i]; // evens out the tipped hips, under a gesture too
    // looking at someone: added after the gestures, so a talking beat does not turn the head back to the front
    lookAt.now = lookAt.now.map((v, i) => v + (lookAt.want[i] - v) * (1 - Math.exp(-dt / 0.3)));
    const [ly, lp] = lookAt.now.map((v) => v * attends());
    if (Math.abs(ly) + Math.abs(lp) > 1e-5) {
      rot.spine[1] += 0.2 * ly; rot.neck[1] += 0.3 * ly; rot.head[1] += 0.5 * ly;
      rot.neck[0] += 0.4 * lp; rot.head[0] += 0.6 * lp;
    }

    for (const n of JOINT_NAMES) {
      const r = rest[n];
      const v = rot[n];
      joints[n].rotation.set(r[0] + v[0], r[1] + v[1], r[2] + v[2]);
    }
    root.position.y = rootY;
    if (posing.own.k > 0) posing.after(busy);
    if (dance.own.hands > 0) { for (const s of ['l', 'r']) for (let i = 0; i < 6; i++) fingers[s][i] = lerp(fingers[s][i], dance.own.fingers[s][i], dance.own.hands); dance.after(rootY, root.scale.y, shifted); }
    hold.after(joints); if (seated) lean.after((sit.height - rootY) / root.scale.y);
    if (carry?.k > 0 && arms.size) { arms.turn(); arms.put('r', carry.where(arms), carry.k); }
    rig.setFingers?.(fingers);
    const turned = (i) => ['spine', 'neck', 'head'].reduce((sum, n) => sum + rot[n][i], stands * stand.rot.hips[i]); // with the hips of the stance, which the spine evens out
    const look = gaze.update(dt, [turned(1), turned(0)], ctx.reduced).map((v, i) => clamp(v + mood.gaze[i], -GAZE_LIMIT[i], GAZE_LIMIT[i]));
    if (gaze.jumped && Math.random() < GLANCE_BLINK) blinker.trigger(); // a glance away often comes with a blink
    // the face's own mouth opening (surprise, a laugh) gives way to speech, so the lips still shape the words
    const faceOpen = clamp(face.open ?? 0, 0, 1) * (1 - 0.75 * talk.k), mouth = { ...talk.mouth };
    if (faceOpen > mouth.open) { mouth.open = faceOpen; mouth.widthFactor = lerp(mouth.widthFactor, 0.72, clamp(face.round ?? 0, 0, 1)); } // "oh"
    rig.setExpression?.({ blink: blinker.update(dt) * (still ? 0 : 1), gaze: look, ...mouth, talk: talk.k * (0.5 + 0.5 * Math.sin(time * 1.7) * Math.sin(time * 0.6)), face });
  }

  update(0);

  return {
    object3d: root,
    joints,
    jointNames: [...JOINT_NAMES],
    gestureNames: [...GESTURE_NAMES],
    moodNames: [...MOOD_NAMES],
    reactionNames: [...REACTION_NAMES],
    /** Chooses a mood (or null: none). The face and posture blend over moods.FADE; the mood's gesture plays once unless gesture is false. */
    setMood(name, { gesture = true } = {}) {
      const before = moods.mood;
      moods.set(name);
      return gesture && name && name !== before ? play(MOODS[name].gesture) : Promise.resolve();
    },
    get mood() { return moods.mood; },
    /** A short feeling in the face (acting.js FEELINGS) for so many seconds; null ends it. It gives way to a mood. */
    feel(name, seconds = 2) { if (name) feeling = FEELINGS[name] && { face: FEELINGS[name], t: 0, seconds }; else if (feeling) feeling.seconds = Math.min(feeling.seconds, feeling.t); },
    play,
    update,
    /** Walks on the spot at so many metres a second; whoever moves the avatar over the ground says how fast (world/). 0: stands. */
    setWalk(speed) { walk.speed = Math.max(0, speed); },
    /** Sits down on a seat so many metres high, or stands up again (null). Whoever moves the avatar puts it on the seat. wheel: a steering wheel in its hands, turned so far (sit.js). */
    setSit(height, wheel = null, at_once = false) { sit.on = Number.isFinite(height); if (at_once && sit.on) sit.k = 1; sit.wheel = wheel; if (sit.on) sit.height = height; },
    /** A cup on the table before one who sits, or null (hold.js). */
    setHold(object, opts) { hold.set(object, opts); },
    /** What one eats with, beside the plate, or null; after setHold (hold.js). */
    setBite(object, opts) { hold.setTool(object, opts); },
    /** 'up' while it is held before the chest, 'moves', or 'rest'. */
    get holding() { return hold.state; },
    /** Seconds until the cup could touch another one, if play('toast') came now. */
    get toTouch() { return hold.toTouch; },
    /** Something carried in the right hand, standing, walking or sitting, or null: { fresh: true, k: 0..1 how far the arm has it, grip: how the fingers are bent, head: added to the head, where(arms) -> as arm.js put, taken(size.r): hang it on the hand } (story/holo/phone.js). */
    setCarry(c) { carry = c; },
    /** Leans back on both hands and looks ahead (lean.js). Only while sitting. */
    setLean(on) { lean.set(on); },
    /** Dances with someone, or null: stops (dance.js). Whoever places the avatars takes the places from danceSpots. */
    setDance(d) { dance.set(d); },
    get dancing() { return dance.active; },
    /** For a picture: no blink while on. */
    setStill(on) { still = !!on; },
    setReducedMotion(v) { ctx.reduced = !!v; },
    kind: rig.kind ?? (rig.applySpec ? 'styled' : 'mannequin'),
    applySpec(spec) { rig.applySpec?.(spec); posing.anew(); },
    /** Per-channel linear gains (the colour cast correction at the chosen share) for the photo's face and eyes; null = none. */
    /** The hair measured in the photo (measurements.hair) for hair style 'photo'; null: none. */
    setPhotoHair(m) { rig.setPhotoHair?.(m); },
    setPhotoCast(gains) { rig.setPhotoCast?.(gains); },
    setPhotoFace(opts) { rig.setPhotoFace?.(opts); },
    /** Dress-up (wardrobe.js, realistic body only): clothes, hats, jewellery. */
    wear(look) { rig.wear?.(look); room = armRoom(look); posing.anew(); },
    /** Which standing pose comes first (posing.js), so that many people do not stand alike. */
    standAs(n) { posing.from(n); },
    get standing() { return posing.name; },
    canWear: !!rig.wear,
    setLookAt(angles) { lookAt.want = angles ? [angles.yaw ?? 0, angles.pitch ?? 0] : [0, 0]; lookAt.eyes = angles?.eyes ?? [0, 0]; },
    get viewScale() { return root.scale.y * (rig.faceHeight ?? 1); },
    /** Whether the 3D face model shapes the head ({ used, reason }), or null when there is no photo face (realistic body only). */
    faceShape() { return rig.faceShape?.() ?? null; },
    setPhotoMatch(strength) { rig.setPhotoMatch?.(strength); },
    setSpeaking(on) { talk.target = on ? 1 : 0; },
    /** Mirror mode (mirror.js): the head, eyes, lids and mouth follow the webcam's face; null gives the avatar its own life back. */
    setMirror(state) { mirror = state ?? null; if (!mirror) mk = 0; },
    setMouth(m) { talk.mouth = { open: m.open ?? 0, widthFactor: m.widthFactor ?? 1, shape: m.shape ?? 0, exact: !!m.exact }; },
    /** Ends the gesture that is playing, softly. */
    stop() { for (const l of layers) if (!l.quiet && l.state !== 'out') { l.state = 'out'; l.outRate = 1 / INTERRUPT_FADE; l.interrupted = true; } },
    /** The gesture playing now, or null; talking beats do not count. */
    get gesture() { return layers.find((l) => !l.quiet && l.state !== 'out')?.name ?? null; },
    get isPlaying() { return layers.some((l) => !l.quiet); },
  };
}
