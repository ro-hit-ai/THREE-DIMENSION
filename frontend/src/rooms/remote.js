// Live rooms: everyone else's avatar on our stage, one for each person in the room. Each is built from what their page sends (body,
// colours, clothes, the photo face when they allow it), every part checked the way the app checks its own (spec.js normalizeSpec,
// wardrobe.js normalizeLook). All stand on a shallow arc (group.js placeAll): ours first on the left, the others in the order they came.
// Two stand side by side turned toward each other, as before. Whoever talks is looked at (setLookAt, when the avatars have it); a small
// name tag floats over each of theirs once there are three or more of us. Talks to the avatars only through their interface (avatar/index.js).
import * as THREE from 'three';
import { createAvatar, createStyledAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { normalizeSpec } from '../avatar/spec.js';
import { normalizeLook } from '../avatar/wardrobe.js';
import { pickFront, PAIR, byArrival, frameFor, looksFor, panFor, placeAll } from './group.js';

export const PLACE = PAIR;
const LOOK_SHARE = 0.45, MAX_YAW = 0.8, EYE_HEIGHT = 1.686; // eye height of the man at standard height; viewScale scales it
const ME = 'me';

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
export async function buildBody(kind, spec, renderer) {
  if (kind === 'male') return createAvatar(buildMaleRig(await loadMaleBody(), { renderer, spec }));
  if (kind === 'female') return createAvatar(buildFemaleRig(await loadFemaleBody(), { renderer, spec }));
  if (kind === 'styled') return createStyledAvatar(spec);
  return createAvatar();
}

/**
 * @param stage createStage's
 * @param reducedMotion () -> boolean
 */
export function createRemoteStage({ stage, reducedMotion = () => false }) {
  const them = new Map(); // id -> { avatar, kind, texture, textureId, wanted, label, tag }
  let riding = null, framedFor = '', ours = null, front = [], turn = 0;
  const spoke = new Map(); // id -> when they last talked, for who stands on the stage
  let covered = { right: 0, bottom: 0 }; // pixels of the picture under a panel: the group stands in the middle of the rest
  const tall = () => stage.camera.aspect < 0.8, most = () => (tall() ? 3 : 5); // others on the stage at once; everyone is heard

  const build = (k, spec) => buildBody(k, spec, stage.renderer);

  /** Ids in their places: ours first, then the others in the order they came into the room. Only the ones whose avatar is up. */
  const order = (speaker = null) => {
    front = pickFront([...them.keys()].filter((id) => them.get(id).avatar).sort(byArrival), front, { speaker, spoke, most: most() });
    for (const [id, t] of them) if (t.avatar) t.avatar.object3d.visible = front.includes(id);
    return [ME, ...front];
  };

  function frame() {
    if (riding) return; // whoever drives them about has the camera
    const n = order().length;
    const { clientWidth: w, clientHeight: h } = stage.renderer.domElement, { right, bottom } = covered, off = n > 1 && (right || bottom) && w && h;
    const key = `${n} ${tall()} ${right} ${bottom} ${off ? `${w} ${h}` : ''}`;
    if (key === framedFor) return;
    framedFor = key;
    if (off) stage.camera.setViewOffset(w, h, right / 2, bottom / 2, w, h); else if (stage.camera.view?.enabled) stage.camera.clearViewOffset();
    if (n > 1) { // all in view, from the knees up
      const f = frameFor(n);
      stage.controls.target.set(...f.target);
      const wide = Math.max(...placeAll(n).map((p) => p.x)) + 0.45, back = wide / (Math.tan((stage.camera.fov * Math.PI) / 360) * stage.camera.aspect * (off ? 1 - right / w : 1)); // on a narrow screen further back, so nobody is cut off
      stage.camera.position.set(f.position[0], f.position[1], n > 2 ? Math.max(f.position[2], back) : f.position[2]);
      stage.controls.update();
    } else stage.resetView();
  }

  function stand(a, place) { a.object3d.position.x = place.x; a.object3d.position.z = place.z; a.object3d.rotation.y = place.yaw; }
  function release(a) { if (!a) return; a.object3d.position.x = 0; a.object3d.position.z = 0; a.object3d.rotation.y = 0; a.setLookAt?.(null); }
  function remove(id) {
    const t = them.get(id);
    if (!t) return;
    t.wanted++;
    if (t.avatar) stage.scene.remove(t.avatar.object3d);
    dropTag(t.tag);
    t.texture?.dispose();
    them.delete(id); spoke.delete(id);
  }
  function tagFor(t, label, count) {
    const want = count >= 3 && label ? label : null; // two: everyone knows who the other one is
    if ((t.tag?.userData.text ?? null) === want && (!t.tag || t.tag.parent === t.avatar?.object3d)) return;
    dropTag(t.tag); t.tag = null;
    if (want && t.avatar) { t.tag = nameTag(want); t.tag.position.set(0, EYE_HEIGHT + 0.32, 0); t.avatar.object3d.add(t.tag); }
  }

  const api = {
    /** While both sit in a car (world/rideView.js): fn (id) -> { x, z, yaw, ahead: eyes on the road }, id 'me' or theirs; null = everyone stands in their place again. */
    ride(fn) { riding = fn; framedFor = ''; if (!fn && ours) release(ours); },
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
      if (!t) them.set(id, (t = { avatar: null, kind: null, texture: null, textureId: null, wanted: 0, label, tag: null }));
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
      frame();
    },
    hide(id) {
      remove(id);
      if (!order().slice(1).length && ours) { release(ours); ours = null; }
      frame();
    },
    hideAll() { for (const id of [...them.keys()]) remove(id); if (ours) { release(ours); ours = null; } frame(); },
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
      const places = placeAll(ids.length), byId = new Map();
      ids.forEach((id, i) => {
        const a = id === ME ? mine : them.get(id).avatar;
        if (!a) return;
        stand(a, riding?.(id) ?? places[i]);
        byId.set(id, a);
        if (id !== ME) tagFor(them.get(id), them.get(id).label, ids.length);
      });
      const head = (a) => [a.object3d.position.x, EYE_HEIGHT * a.viewScale, a.object3d.position.z];
      for (const [id, target] of looksFor([...byId.keys()], focus)) {
        const a = byId.get(id), to = target && byId.get(target);
        a.setLookAt?.(to && !riding?.(id)?.ahead ? lookToward(head(a), a.object3d.rotation.y, head(to)) : null);
      }
      for (const id of ids.slice(1)) { const a = them.get(id).avatar; a.setReducedMotion(reducedMotion()); a.update(dt); }
    },
  };
  return api;
}
