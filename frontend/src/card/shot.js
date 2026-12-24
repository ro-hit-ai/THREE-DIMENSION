// A picture of the avatar alone, cut out: drawn once on black and once on white. What differs between the two is what one sees through, so
// single hairs and soft edges come out right, whatever the shaders do. docs/SHARE_CARD.md.
import * as THREE from 'three';

/** The poses on offer: a gesture and the moment of it that makes a good picture (s). */
export const POSES = [
  { id: 'relaxed', label: 'Relaxed', icon: '🙂' },
  { id: 'wave', label: 'Wave', icon: '👋', play: 'wave', at: 1.15 },
  { id: 'cheer', label: 'Cheer', icon: '🙌', play: 'success', at: 1.3 },
  { id: 'think', label: 'Think', icon: '🤔', play: 'think', at: 1.7, calm: true },
  { id: 'dance', label: 'Dance', icon: '🕺', play: 'dance', at: 2.2 },
  { id: 'point', label: 'Point', icon: '👉', play: 'point_l', at: 0.9 },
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
  return posed(avatar, pose, () => stage.picture(width, height, (renderer, scene) => {
    const hidden = scene.children.filter((o) => o !== avatar.object3d && o.visible && !o.isLight && !o.getObjectByProperty('isLight', true));
    const read = (colour) => {
      scene.background = new THREE.Color(colour); renderer.render(scene, camera);
      const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(renderer.domElement, 0, 0); return { c, g, image: g.getImageData(0, 0, width, height) };
    };
    hidden.forEach((o) => { o.visible = false; }); // the fog begins behind the avatar: left on, or every material would be made anew
    try {
      const black = read(0x000000), white = read(0xffffff);
      cutOut(black.image.data, white.image.data); black.g.putImageData(black.image, 0, 0);
      return { canvas: black.c, box: filled(black.image.data, width, height) ?? { left: 0, top: 0, right: width, bottom: height }, unit: height / (high - low) };
    } finally { hidden.forEach((o) => { o.visible = true; }); }
  }));
}

/** The 3D place behind the avatar as a picture, seen as in a portrait, without anyone in it: for the Polaroid. */
export function placePicture(stage, place, { width = 900, height = 900 } = {}) {
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 60); camera.position.set(0.55, 1.5, 4.6); camera.lookAt(0, 1.45, 0); camera.updateMatrixWorld();
  return stage.picture(width, height, (renderer, scene) => {
    const hidden = scene.children.filter((o) => o !== place && o.visible && !o.isLight); hidden.forEach((o) => { o.visible = false; });
    try { renderer.render(scene, camera); const c = Object.assign(document.createElement('canvas'), { width, height }); c.getContext('2d').drawImage(renderer.domElement, 0, 0); return c; } finally { hidden.forEach((o) => { o.visible = true; }); }
  });
}
