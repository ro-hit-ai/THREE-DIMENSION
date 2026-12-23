// Live rooms: the other person's avatar on our stage. Built from what their page sends (body, colours, clothes, the photo face when they
// allow it), every part checked the way the app checks its own (spec.js normalizeSpec, wardrobe.js normalizeLook). Both avatars then stand
// side by side, ours on the left, turned toward each other; when the avatars can turn their heads to someone (setLookAt), they look at
// each other. Talks to the avatars only through their interface (avatar/index.js).
import * as THREE from 'three';
import { createAvatar, createStyledAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { normalizeSpec } from '../avatar/spec.js';
import { normalizeLook } from '../avatar/wardrobe.js';

export const PLACE = { gap: 0.45, turn: 0.35 }; // metres from the middle; radians each turns toward the other
const LOOK_SHARE = 0.45, MAX_YAW = 0.8, EYE_HEIGHT = 1.686; // eye height of the man at standard height; viewScale scales it

/** Where each one stands: ours on the left as we see it (-x), theirs on the right. */
export const placeFor = (side) => ({ x: side * PLACE.gap, yaw: -side * PLACE.turn });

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

/**
 * @param stage createStage's
 * @param reducedMotion () -> boolean
 */
export function createRemoteStage({ stage, reducedMotion = () => false }) {
  let avatar = null, kind = null, texture = null, textureId = null, wanted = 0, framed = false, ours = null;

  async function build(k, spec) {
    if (k === 'male') return createAvatar(buildMaleRig(await loadMaleBody(), { renderer: stage.renderer, spec })); // a body of its own: one loaded model cannot be shown twice
    if (k === 'female') return createAvatar(buildFemaleRig(await loadFemaleBody(), { renderer: stage.renderer, spec }));
    if (k === 'styled') return createStyledAvatar(spec);
    return createAvatar();
  }

  function frame(on) {
    if (on === framed) return;
    framed = on;
    if (on) { // both in view, from the knees up
      stage.controls.target.set(0, 1.2, 0);
      stage.camera.position.set(0, 1.42, 3.3);
      stage.controls.update();
    } else stage.resetView();
  }

  function stand(a, side) {
    const p = placeFor(side);
    a.object3d.position.x = p.x; a.object3d.position.z = 0; a.object3d.rotation.y = p.yaw;
  }

  return {
    get avatar() { return avatar; },
    /** Whether their photo face is on their avatar here. */
    get photoShown() { return !!(avatar && texture && textureId); },
    /** Shows (or updates) their avatar. photo: base64 JPEG of their photo face, or null. */
    async show(profile, photo) {
      const ask = ++wanted;
      const spec = normalizeSpec(profile.spec);
      if (!avatar || kind !== profile.kind) {
        const next = await build(profile.kind, spec);
        if (ask !== wanted) return; // a newer look came while this one loaded
        if (avatar) stage.scene.remove(avatar.object3d);
        avatar = next; kind = profile.kind;
        avatar.setReducedMotion(reducedMotion());
        stand(avatar, 1);
        stage.scene.add(avatar.object3d);
        textureId = null;
      }
      const a = avatar;
      try { a.setPhotoHair?.(profile.hair?.kind === 'hair' ? profile.hair : null); } catch (e) { console.warn('rooms: their hair', e); }
      a.applySpec(spec);
      a.wear(normalizeLook(profile.look));
      if (profile.photo && photo) {
        if (textureId !== profile.photo.id) {
          const tex = await photoTexture(photo, stage.renderer).catch(() => null);
          if (ask !== wanted || a !== avatar) { tex?.dispose(); return; }
          texture?.dispose(); texture = tex; textureId = tex ? profile.photo.id : null;
        }
        try { a.setPhotoFace(texture ? { ...profile.photo.options, texture } : null); } catch (e) { console.warn('rooms: their photo face', e); a.setPhotoFace(null); }
      } else a.setPhotoFace(null);
      frame(true);
    },
    hide() {
      wanted++;
      if (avatar) stage.scene.remove(avatar.object3d);
      avatar?.setLookAt?.(null);
      avatar = null; kind = null;
      texture?.dispose(); texture = null; textureId = null;
      if (ours) { ours.object3d.position.x = 0; ours.object3d.rotation.y = 0; ours.setLookAt?.(null); ours = null; }
      frame(false);
    },
    /** Every frame: their avatar moves on; both stand in their places and look at each other. */
    update(dt, mine) {
      if (!avatar) return;
      if (ours && ours !== mine) { ours.object3d.position.x = 0; ours.object3d.rotation.y = 0; ours.setLookAt?.(null); } // our body changed
      ours = mine;
      if (mine) stand(mine, -1);
      const head = (a) => [a.object3d.position.x, EYE_HEIGHT * a.viewScale, a.object3d.position.z];
      if (mine) {
        mine.setLookAt?.(lookToward(head(mine), mine.object3d.rotation.y, head(avatar)));
        avatar.setLookAt?.(lookToward(head(avatar), avatar.object3d.rotation.y, head(mine)));
      }
      avatar.setReducedMotion(reducedMotion());
      avatar.update(dt);
    },
  };
}
