// The camera for a game (docs/GAMES.md): everything that matters stands in the part of the picture no panel lies over.
/**
 * @param cover { left, right, bottom }: pixels of the picture under panels; wide, high: metres to be seen; at: the height of their middle; tilt: radians from above; more: metres further back
 * Returns a word for what it did, to be given back as `was`: nothing happens while nothing changed, so one can still look about.
 */
export function fitCamera(stage, cover, { wide, high, at, tilt = 0, more = 0 }, was = '') {
  const { clientWidth: w, clientHeight: h } = stage.renderer.domElement, { left = 0, right = 0, bottom = 0 } = cover, key = [w, h, left, right, bottom, wide, high, at].join(' ');
  if (key === was || !w || !h || stage.gliding) return was;
  const freeW = Math.max(0.3, 1 - (left + right) / w), freeH = Math.max(0.35, 1 - bottom / h), half = Math.tan((stage.camera.fov * Math.PI) / 360), far = Math.max(wide / 2 / (half * (w / h) * freeW), high / 2 / (half * freeH)) + more;
  stage.standAt({ x: (left - right) / 2 / w, y: -bottom / 2 / h });
  const { camera, controls } = stage; controls.minDistance = 1.2; controls.maxDistance = Math.max(8, far + 1); controls.target.set(0, at, 0); camera.position.set(0, at + far * Math.sin(tilt), far * Math.cos(tilt)); controls.update();
  return key;
}
