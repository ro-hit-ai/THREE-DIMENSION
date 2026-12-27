// A picture of the avatar alone, cut out: drawn once on black and once on white. What differs between the two is what one sees through, so
// single hairs and soft edges come out right, whatever the shaders do. docs/SHARE_CARD.md.
import * as THREE from 'three';
import { petBody } from '../pets/companion.js';
import { ANIMALS, isLight } from '../pets/pet.js';

/** The poses on offer: a gesture and the moment of it that makes a good picture (s); pet: what a pet beside it does, and the moment of that. */
export const POSES = [
  { id: 'relaxed', label: 'Relaxed', pet: ['sit', 1.4] },
  { id: 'wave', label: 'Wave', play: 'wave', at: 1.15, pet: ['paw', 1.5] },
  { id: 'cheer', label: 'Cheer', play: 'success', at: 1.3, pet: ['beg', 1.5] },
  { id: 'think', label: 'Think', play: 'think', at: 1.7, calm: true, pet: ['sit', 1.4] },
  { id: 'dance', label: 'Dance', play: 'dance', at: 2.2, pet: ['beg', 1.5] },
  { id: 'point', label: 'Point', play: 'point_l', at: 0.9, pet: ['paw', 1.5] },
];
const STEP = 1 / 30;

/** From the picture on black and the one on white (RGBA bytes): the colours with what is see-through in the last byte, written into `black`. */
export function cutOut(black, white) {
  for (let i = 0; i < black.length; i += 4) {
    const seen = (white[i] - black[i] + white[i + 1] - black[i + 1] + white[i + 2] - black[i + 2]) / 3, a = Math.max(0, Math.min(255, 255 - seen));
    if (a < 3) { black[i] = black[i + 1] = black[i + 2] = black[i + 3] = 0; continue; }
    for (let k = 0; k < 3; k++) black[i + k] = Math.min(255, Math.round((black[i + k] * 255) / a));
    black[i + 3] = Math.round(a);
  }
  return black;
}

/** The part of a picture that is not empty: { left, top, right, bottom } in pixels, or null. */
export function filled(data, width, height, least = 40) {
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] >= least) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; bottom = y; }
  return right < 0 ? null : { left, top, right: right + 1, bottom: bottom + 1 };
}

/** Puts the avatar in a pose, calls take(), and lets it stand as before. Nothing of this is seen: it happens between two frames. */
export function posed(avatar, pose, take) {
  const step = (seconds) => { for (let t = 0; t < seconds; t += STEP) avatar.update(STEP); };
  const mood = avatar.mood ?? null; // a friendly face, unless one was chosen
  avatar.setStill?.(true);
  try {
    avatar.stop?.(); step(0.7);
    if (!pose.calm && !mood) avatar.setMood?.('happy', { gesture: false });
    step(0.7);
    if (pose.play) avatar.play(pose.play).catch(() => {});
    step(pose.at ?? 0.6);
    return take();
  } finally { avatar.stop?.(); if (!mood) avatar.setMood?.(null); step(1); avatar.setStill?.(false); }
}

/**
 * @param part 'bust' | 'half' | 'whole': how much of the body; what is below is cut by the picture's edge
 * @returns { canvas, box, unit }: box: where the avatar is in it; unit: pixels to one metre of a body of standard height
 */
export function takeShot(stage, avatar, { pose, part = 'half', turn = 0.12, height = 1500 }) {
  const size = avatar.viewScale || 1, low = { bust: 1.12, half: 0.78, whole: -0.06 }[part], high = 2.32, tall = (high - low) * size, width = Math.round(height * Math.min(1.35, 1.9 / (high - low)));
  const far = 5.2, camera = new THREE.PerspectiveCamera((2 * Math.atan(tall / 2 / far) * 180) / Math.PI, width / height, 0.1, 40), mid = ((high + low) / 2) * size;
  camera.position.set(Math.sin(turn) * far, mid, Math.cos(turn) * far); camera.lookAt(0, mid, 0); camera.updateMatrixWorld(); // from afar, like a portrait lens
  return posed(avatar, pose, () => ({ ...cutFrom(stage, avatar.object3d, camera, width, height), unit: height / (high - low) }));
}

/** Only this object, cut out: { canvas, box }. */
function cutFrom(stage, only, camera, width, height) {
  return stage.picture(width, height, (renderer, scene) => {
    const hidden = scene.children.filter((o) => o !== only && o.visible && !o.isLight && !o.getObjectByProperty('isLight', true));
    const read = (colour) => {
      scene.background = new THREE.Color(colour); renderer.render(scene, camera);
      const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(renderer.domElement, 0, 0); return { c, g, image: g.getImageData(0, 0, width, height) };
    };
    hidden.forEach((o) => { o.visible = false; }); // the fog begins behind the avatar: left on, or every material would be made anew
    try {
      const black = read(0x000000), white = read(0xffffff);
      cutOut(black.image.data, white.image.data); black.g.putImageData(black.image, 0, 0);
      return { canvas: black.c, box: filled(black.image.data, width, height) ?? { left: 0, top: 0, right: width, bottom: height } };
    } finally { hidden.forEach((o) => { o.visible = true; }); }
  });
}

/** The pet for the same card, sitting (or up, with a paw) and looking at us, cut out by itself. The one on the stage is left alone. */
export function takePetShot(stage, pet, { pose, height = 900 }) {
  const rig = petBody(pet); if (rig.now && !rig.now()) { rig.dispose(); return null; } // an animal of light whose code is not here yet (panel.js asks again)
  const size = 1.25, camera = new THREE.PerspectiveCamera((2 * Math.atan(size / 2 / 4) * 180) / Math.PI, 1, 0.1, 40), [trick, at] = pose.pet;
  camera.position.set(0, 0.75, 4); camera.lookAt(0, size / 2 - 0.08, 0); camera.updateMatrixWorld(); stage.scene.add(rig.object3d); rig.object3d.rotation.y = -0.42; if (rig.high > 1) rig.object3d.position.y = 0.92 - rig.high; /* one that floats: into the picture */ // turned a little to its owner
  try {
    rig.setReducedMotion(true); rig.lookAt({ yaw: 0.3, pitch: -0.1 }); rig.do(isLight(pet.animal) && !ANIMALS[pet.animal].tricks[trick] ? 'happy' : trick).catch(() => {}); for (let t = 0; t < at; t += STEP) rig.update(STEP);
    for (let i = 0; !rig.awake && i < 10; i++) rig.update(STEP);
    return { ...cutFrom(stage, rig.object3d, camera, height, height), animal: pet.animal };
  } finally { rig.dispose(); }
}

/** The 3D place behind the avatar as a picture, seen as in a portrait, without anyone in it: for the Polaroid. */
export function placePicture(stage, place, { width = 900, height = 900 } = {}) {
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 60); camera.position.set(0.55, 1.5, 4.6); camera.lookAt(0, 1.45, 0); camera.updateMatrixWorld();
  return stage.picture(width, height, (renderer, scene) => {
    const hidden = scene.children.filter((o) => o !== place && o.visible && !o.isLight); hidden.forEach((o) => { o.visible = false; });
    try { renderer.render(scene, camera); const c = Object.assign(document.createElement('canvas'), { width, height }); c.getContext('2d').drawImage(renderer.domElement, 0, 0); return c; } finally { hidden.forEach((o) => { o.visible = true; }); }
  });
}
