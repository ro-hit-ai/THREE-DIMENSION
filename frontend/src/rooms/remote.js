// Live rooms: everyone else's avatar on our stage, one for each person in the room. Each is built from what their page sends (body,
// colours, clothes, the photo face when they allow it), every part checked the way the app checks its own (spec.js normalizeSpec,
// wardrobe.js normalizeLook). All stand on a shallow arc (group.js placeAll): ours first on the left, the others in the order they came.
// Two stand side by side turned toward each other, as before. Whoever talks is looked at (setLookAt, when the avatars have it); a small
// name tag floats over each of theirs once there are three or more of us. Talks to the avatars only through their interface (avatar/index.js).
import * as THREE from 'three';
import { createAvatar, createStyledAvatar } from '../avatar/index.js';
import { startTheirHair } from '../avatar/hairAhead.js';
import { buildInSteps } from '../avatar/inSteps.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { normalizeSpec } from '../avatar/spec.js';
import { normalizeLook } from '../avatar/wardrobe.js';
import { TURN, createCompanion } from '../pets/companion.js';
import { ANIMALS, LOVE } from '../pets/pet.js';
import { pickFront, PAIR, byArrival, frameFor, keepBoth, looksFor, panFor, petAside, petSpot, placeAll } from './group.js';

export const PLACE = PAIR;
const LOOK_SHARE = 0.45, MAX_YAW = 0.8;
export const EYE_HEIGHT = 1.686; // eye height of the man at standard height; viewScale scales it
const ME = 'me', BEFORE = { side: -1, gap: 0.16, ahead: 0.66 }; // where someone else's pet comes to be stroked: before one, as one's own is at one's side

/** Where each one stands in a room of two: ours on the left as we see it (-x), theirs on the right. */
export const placeFor = (side) => ({ x: side * PAIR.gap, yaw: -side * PAIR.turn });

/** How far one at `from` (body turned by `bodyYaw`) turns the head to look at `to`: { yaw, pitch, eyes } for avatar.setLookAt. */
export function lookToward(from, bodyYaw, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  const c = Math.cos(bodyYaw), s = Math.sin(bodyYaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
  const full = [Math.atan2(lx, lz), -Math.atan2(dy, Math.hypot(lx, lz))];
  const yaw = Math.max(-MAX_YAW, Math.min(MAX_YAW, full[0] * LOOK_SHARE)), pitch = full[1] * LOOK_SHARE;
  return { yaw, pitch, eyes: [full[0] - yaw, full[1] - pitch] };
}

/** A texture from the photo face they sent (a base64 JPEG). */
async function photoTexture(b64, renderer) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    return tex;
  } finally { URL.revokeObjectURL(url); }
}

/** A name over a head: plain text drawn on a canvas (never HTML), always facing the camera. */
export function nameTag(text) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), font = '600 44px system-ui, sans-serif';
  ctx.font = font;
  c.width = Math.min(1024, Math.ceil(ctx.measureText(text).width) + 48); c.height = 72;
  ctx.font = font;
  ctx.fillStyle = 'rgba(20, 28, 40, 0.72)';
  ctx.beginPath(); ctx.roundRect?.(0, 0, c.width, c.height, 36); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(0.16 * (c.width / c.height), 0.16, 1);
  sprite.renderOrder = 10;
  sprite.userData.text = text;
  return sprite;
}
export function dropTag(tag) { if (!tag) return; tag.removeFromParent(); tag.material.map?.dispose(); tag.material.dispose(); }

/** A body of its own of this kind: one loaded model cannot be shown twice. */
const hairThread = () => new Worker(new URL('../avatar/hair.worker.js', import.meta.url), { type: 'module' });
let nextPose = Math.floor(Math.random() * 4);
const standing = (a) => { a.standAs(nextPose++); return a; }; // people beside each other do not all stand alike
export async function buildBody(kind, spec, renderer) {
  await startTheirHair(kind, spec.hair_style, hairThread);
  // a piece at a time, so the page goes on moving while others come into view (inSteps.js)
  if (kind === 'male') { const assets = await loadMaleBody(); return standing(await buildInSteps((s) => createAvatar(buildMaleRig(assets, { renderer, spec: s })), spec)); }
  if (kind === 'female') { const assets = await loadFemaleBody(); return standing(await buildInSteps((s) => createAvatar(buildFemaleRig(assets, { renderer, spec: s })), spec)); }
  if (kind === 'styled') return createStyledAvatar(spec);
  return createAvatar();
}

/**
 * @param stage createStage's
 * @param reducedMotion () -> boolean; pets () -> pets/index.js or null: our own pet, which stands with us here
 */
export function createRemoteStage({ stage, reducedMotion = () => false, pets = () => null }) {
  const them = new Map(); // id -> { avatar, kind, texture, textureId, wanted, label, tag, pet, gesture }
  const visits = new Map(); // whose pet ('me' or an id) -> who strokes it: it goes to them and comes back
  let laying = null, riding = null, ridePets = false, framedFor = '', ours = null, front = [], turn = 0;
  const spoke = new Map(); // id -> when they last talked, for who stands on the stage
  let covered = { right: 0, bottom: 0 }; // pixels of the picture under a panel: the group stands in the middle of the rest
  const tall = () => stage.camera.aspect < 0.8, most = () => (tall() ? 3 : 5); // others on the stage at once; everyone is heard

  const ownPet = () => { const p = pets()?.own; return p?.object3d.parent ? p : null; }, petOf = (id) => (riding && !ridePets ? null : id === ME ? ownPet() : them.get(id)?.pet ?? null);
  /** Someone has a pet here, so the picture goes down to the ground. */
  const withPets = () => [ME, ...front].some(petOf);

  const build = (k, spec) => buildBody(k, spec, stage.renderer);

  /** Ids in their places: ours first, then the others in the order they came into the room. Only the ones whose avatar is up. */
  const order = (speaker = null) => {
    front = pickFront([...them.keys()].filter((id) => them.get(id).avatar).sort(byArrival), front, { speaker, spoke, most: most() });
    for (const [id, t] of them) if (t.avatar) { t.avatar.object3d.visible = front.includes(id); if (t.pet) t.pet.object3d.visible = t.avatar.object3d.visible && (!riding || ridePets); }
    return [ME, ...front];
  };

  function frame() {
    if (riding) return; // whoever drives them about has the camera
    const n = order().length, low = n > 1 && withPets();
    const { clientWidth: w, clientHeight: h } = stage.renderer.domElement, { right, bottom } = covered, off = n > 1 && (right || bottom) && w && h;
    const key = `${n} ${tall()} ${low} ${right} ${bottom} ${off || low ? `${w} ${h}` : ''}`;
    if (key === framedFor) { if (off && !stage.camera.view?.enabled) stage.camera.setViewOffset(w, h, right / 2, bottom / 2, w, h); return; } // the stage drops it when it changes the picture's quality, and after a photo
    framedFor = key; aside = { x: 0, z: 0 };
    if (off) stage.camera.setViewOffset(w, h, right / 2, bottom / 2, w, h); else if (stage.camera.view?.enabled) stage.camera.clearViewOffset();
    if (low) { // all in view with their pets, from head to paw, above whatever lies over the picture below
      const half = Math.tan((stage.camera.fov * Math.PI) / 360), wide = Math.max(...placeAll(n).map((p) => p.x)) + (n === 2 && !tall() ? 1.0 : 0.5), up = Math.min(0.55, off && h ? bottom / h : 0);
      const back = 0.8 + Math.max(2.25 / 2 / half / (1 - up), wide / (half * stage.camera.aspect * (off ? 1 - right / w : 1)));
      stage.controls.target.set(0, 0.96, 0); stage.camera.position.set(0, 1.5, back); stage.controls.update();
    } else if (n > 1) { // all in view, from the knees up
      const f = frameFor(n);
      stage.controls.target.set(...f.target);
      const wide = Math.max(...placeAll(n).map((p) => p.x)) + 0.45, back = wide / (Math.tan((stage.camera.fov * Math.PI) / 360) * stage.camera.aspect * (off ? 1 - right / w : 1)); // on a narrow screen further back, so nobody is cut off
      stage.camera.position.set(f.position[0], f.position[1], n > 2 ? Math.max(f.position[2], back) : f.position[2]);
      stage.controls.update();
    } else stage.resetView();
  }

  let aside = { x: 0, z: 0 }; // how far the picture went aside and back for two who sit, upright on a phone
  function follow(dt, places) {
    const { camera, controls } = stage, f = frameFor(2).position[2], to = places && places.length === 2 && tall() ? keepBoth(places, Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, f) : { x: 0, z: 0 };
    if (!to.x && !to.z && Math.hypot(aside.x, aside.z) < 1e-3) return;
    const k = 1 - Math.exp(-3 * dt), dx = (to.x - aside.x) * k, dz = (to.z - aside.z) * k; aside.x += dx; aside.z += dz;
    controls.target.x += dx; camera.position.x += dx; camera.position.z += dz;
  }

  /** With pets or a bigger group the camera steps back out of the room (the places' front walls are 5 metres from the middle): what is there, a door, the pictures on the wall, is not drawn. */
  const sharp = stage.camera.near;
  function lens(all = true) { const { camera } = stage, near = all && camera.position.z > 4.8 ? camera.position.z - 4.7 : sharp; if (Math.abs(near - camera.near) > 1e-4) { camera.near = near; camera.updateProjectionMatrix(); } }

  function stand(a, place) { a.object3d.position.x = place.x; a.object3d.position.z = place.z; a.object3d.rotation.y = place.yaw; }
  function release(a) { if (!a) return; a.object3d.position.x = 0; a.object3d.position.z = 0; a.object3d.rotation.y = 0; a.setLookAt?.(null); if (laying) { a.setSit?.(null); a.setWalk?.(0); } }
  function remove(id) {
    const t = them.get(id);
    if (!t) return;
    t.wanted++;
    if (t.avatar) stage.scene.remove(t.avatar.object3d);
    dropTag(t.tag); t.pet?.dispose(); visits.delete(id);
    t.texture?.dispose();
    them.delete(id); spoke.delete(id);
  }
  function tagFor(t, label, count) {
    const want = count >= 3 && label ? label : null; // two: everyone knows who the other one is
    if ((t.tag?.userData.text ?? null) === want && (!t.tag || t.tag.parent === t.avatar?.object3d)) return;
    dropTag(t.tag); t.tag = null;
    if (want && t.avatar) { t.tag = nameTag(want); t.tag.position.set(0, EYE_HEIGHT + 0.32, 0); t.avatar.object3d.add(t.tag); }
  }

  /** Their pet, as they have it now. */
  function lead(t, pet) {
    if (t.pet && t.pet.rig.animal !== pet?.animal) { t.pet.dispose(); t.pet = null; }
    if (!pet) return;
    if (t.pet) t.pet.apply(pet); else { t.pet = createCompanion(pet, { named: true }); stage.scene.add(t.pet.object3d); }
  }

  const api = {
    /** While others say where everyone is, as in a car (world/rideView.js) or at a game (games/): fn (id, i, n) -> { x, z, yaw, ahead: eyes on the road, spot: where a pet waits, or pet (by) -> { x, z, yaw, speed }: where it is, by: who strokes it, an id or null (home/pets.js) }, id 'me' or theirs;
     * null = everyone stands in their place again. Pets stay behind, unless `pets`. */
    ride(fn, { pets: along = false } = {}) { const own = pets()?.own; if (own) own.object3d.visible = !fn || along; riding = fn; ridePets = along; framedFor = ''; lens(false); if (!fn && ours) release(ours); },
    /** Someone does something with a pet: a trick of their own, or stroking one. who, of: 'me' or an id. */
    pet(who, act, of) {
      const pet = petOf(of), a = who === ME ? ours : them.get(who)?.avatar;
      if (!pet || !a) return;
      if (who === ME && of === ME) { pets().show(act); return; }
      if (act !== LOVE) { pet.act(act); return; }
      if (who === of) visits.delete(of); else visits.set(of, who);
      pet.act(LOVE, { own: true, seconds: who === of ? undefined : 5 });
      setTimeout(() => { if (a.object3d.parent) a.play('stroke', { low: ANIMALS[pet.rig.animal].low, turn: who === of ? -TURN : 0 })?.catch?.(() => {}); }, who === of ? 0 : 500); // it is on its way
    },
    /** Whose pet a ray meets: { id, far }, or null. */
    petOn(ray) { let on = null; for (const id of front) { const far = petOf(id)?.touched(ray) ?? null; if (far !== null && (!on || far < on.far)) on = { id, far }; } return on; },
    /** For a photo: the pets without their names. */
    plainPets(on) { for (const id of [ME, ...front]) petOf(id)?.plain(on); },
    hasPet: (id) => !!petOf(id),
    get withPets() { return front.length > 0 && withPets(); },
    get riding() { return !!riding; },
    /** When someone sits (world/sitting.js): fn (dt, ids, places) -> { x, z, yaw, speed, sit: height | null } for each, and home: { x, z, yaw, seat: 0 | 1 } where the pet waits meanwhile; null = everyone stands in their place. */
    lay(fn) { if (laying && !fn) for (const a of [ours, ...[...them.values()].map((t) => t.avatar)]) { a?.setSit?.(null); a?.setWalk?.(0); } laying = fn; },
    /** How much of the picture a panel lies over, in pixels. */
    cover(right = 0, bottom = 0) { covered = { right: Math.round(right), bottom: Math.round(bottom) }; frame(); },
    /** Their avatar, or null while it is not built yet. */
    avatarOf: (id) => them.get(id)?.avatar ?? null,
    /** The first other avatar (a room of two: the other one), for the test page. */
    get avatar() { const id = order()[1]; return id ? them.get(id).avatar : null; },
    get ids() { return order().slice(1); },
    /** Whether someone's photo face is on their avatar here (no id: everyone's). */
    photoShown(id) {
      const ids = id ? [id] : order().slice(1);
      return ids.length > 0 && ids.every((x) => { const t = them.get(x); return !!(t?.avatar && t.texture && t.textureId); });
    },
    /** Shows (or updates) someone's avatar. photo: base64 JPEG of their photo face, or null. */
    async show(id, profile, photo, label = '') {
      let t = them.get(id);
      if (!t) them.set(id, (t = { avatar: null, kind: null, texture: null, textureId: null, wanted: 0, label, tag: null, pet: null, gesture: null }));
      const ask = ++t.wanted;
      t.label = label;
      const spec = normalizeSpec(profile.spec);
      if (!t.avatar || t.kind !== profile.kind) {
        const next = await build(profile.kind, spec);
        if (ask !== t.wanted || them.get(id) !== t) return; // a newer look came while this one loaded, or they left
        if (t.avatar) stage.scene.remove(t.avatar.object3d);
        dropTag(t.tag); t.tag = null;
        t.avatar = next; t.kind = profile.kind;
        t.avatar.setReducedMotion(reducedMotion());
        stage.scene.add(t.avatar.object3d);
        t.textureId = null;
      }
      const a = t.avatar;
      try { a.setPhotoHair?.(profile.hair?.kind === 'hair' ? profile.hair : null); } catch (e) { console.warn('rooms: their hair', e); }
      a.applySpec(spec);
      a.wear(normalizeLook(profile.look));
      if (profile.photo && photo) {
        if (t.textureId !== profile.photo.id) {
          const tex = await photoTexture(photo, stage.renderer).catch(() => null);
          if (ask !== t.wanted || a !== t.avatar || them.get(id) !== t) { tex?.dispose(); return; }
          t.texture?.dispose(); t.texture = tex; t.textureId = tex ? profile.photo.id : null;
        }
        try { a.setPhotoFace(t.texture ? { ...profile.photo.options, texture: t.texture } : null); } catch (e) { console.warn('rooms: their photo face', e); a.setPhotoFace(null); }
      } else a.setPhotoFace(null);
      lead(t, profile.pet ?? null);
      frame();
    },
    hide(id) {
      remove(id);
      if (!order().slice(1).length && ours) { release(ours); ours = null; }
      frame();
    },
    hideAll() { visits.clear(); for (const id of [...them.keys()]) remove(id); if (ours) { release(ours); ours = null; } frame(); lens(false); },
    /** -1..1: from which side of the picture someone's voice comes (where their avatar stands). */
    panOf(id) { const ids = order(), i = ids.indexOf(id); return i < 0 ? 0 : panFor(placeAll(ids.length)[i].x, ids.length); },
    /** Every frame: their avatars move on; everyone stands in their place and looks at whoever talks. focus: { speaker, previous } (group.js). */
    update(dt, mine, focus = {}) {
      if (focus.speaker && them.has(focus.speaker)) spoke.set(focus.speaker, ++turn);
      const ids = order(focus.speaker);
      if (ids.length < 2) return;
      frame();
      if (ours && ours !== mine) release(ours); // our body changed
      ours = mine;
      const usual = placeAll(ids.length), places = (!riding && laying?.(dt, ids, usual)) || usual, byId = new Map(); if (!riding) { follow(dt, places === usual ? null : places); lens(); }
      ids.forEach((id, i) => {
        const a = id === ME ? mine : them.get(id).avatar;
        if (!a) return;
        stand(a, riding?.(id, i, ids.length) ?? places[i]); if (laying && !riding) { a.setWalk?.(places[i].speed ?? 0); a.setSit?.(places[i].sit ?? null); }
        byId.set(id, a);
        if (id !== ME) tagFor(them.get(id), them.get(id).label, ids.length);
      });
      const head = (a) => [a.object3d.position.x, EYE_HEIGHT * a.viewScale, a.object3d.position.z];
      for (const [id, target] of looksFor([...byId.keys()], focus)) {
        const a = byId.get(id), to = target && byId.get(target);
        a.setLookAt?.(to && !riding?.(id, ids.indexOf(id), ids.length)?.ahead ? lookToward(head(a), a.object3d.rotation.y, head(to)) : null);
      }
      for (const id of ids.slice(1)) { const a = them.get(id).avatar; a.setReducedMotion(reducedMotion()); a.update(dt); }
      const at = (id) => { const o = byId.get(id)?.object3d; return o && { x: o.position.x, z: o.position.z, yaw: o.rotation.y, speed: places[ids.indexOf(id)]?.speed ?? 0 }; };
      ids.forEach((id, i) => {
        const pet = petOf(id), t = them.get(id); if (!pet) return;
        if (!pet.follow.called) visits.delete(id);
        pet.rig.setReducedMotion(reducedMotion()); pet.rig.listen(!!focus.speaker);
        if (t) { const g = t.avatar.gesture ?? null; if (g !== t.gesture) { t.gesture = g; if (g) pet.react(g); } } // our own sees to that itself (pets/index.js)
        const led = riding?.(id, i, ids.length)?.pet; if (led) { pet.update(dt, { ...at(id), at: led(pet.follow.called ? visits.get(id) ?? id : null) }); return; }
        const host = at(visits.get(id)), home = places[ids.indexOf(id)]?.home; pet.update(dt, host ? { ...host, hand: BEFORE } : home ? { ...home, speed: 0, spot: petSpot(home.seat, 2, tall()) } : { ...at(id), spot: riding?.(id, i, ids.length)?.spot ?? (places === usual ? petSpot(i, ids.length, tall()) : petAside(i, places)) });
      });
    },
  };
  return api;
}
