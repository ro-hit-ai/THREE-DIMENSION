// Small pictures of the furniture for the panel (docs/MY_PLACE.md), taken from the pieces themselves when a section is first opened. Kept while the page is open.
import * as THREE from 'three';
import { COVERS, PIECES } from './pieces.js';
import { buildPiece } from './shapes.js';
import { furnitureMaterial } from './stuff.js';

const W = 192, H = 160, LIGHT = { sky: '#fffaf2', soil: '#cdb9a4', all: 0.8, lamps: [{ at: [2, 3, 3], colour: '#ffffff', power: 0.5, reach: 4 }] }, kept = {};
const FIRST = { sofa: 0, loveseat: 5, lounge: 6, round: 2, pouf: 3, bed: 5, coffee: 0, low: 2, dining: 1, olive: 1, rug: 0, roundrug: 1, wide: 1 };
/** kinds -> { kind: address of its picture } */
export function picturesOf(stage, kinds) {
  const missing = kinds.filter((k) => !kept[k]);
  if (missing.length) stage.picture(W, H, (renderer) => {
    const v = (c) => ({ value: new THREE.Color(c) }), material = furnitureMaterial({ shift: { value: new THREE.Vector3() }, glow: v('#cfd6dc'), lamp: v('#fff2dc') }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 40), box = new THREE.Box3(), mid = new THREE.Vector3(), size = new THREE.Vector3(), c = document.createElement('canvas'); c.width = W; c.height = H; scene.background = new THREE.Color('#2b2723');
    for (const kind of missing) {
      const wall = PIECES[kind].on === 'wall', b = buildPiece({ id: 't', kind, cover: Math.min(FIRST[kind] ?? 0, COVERS[PIECES[kind].cover].length - 1), ...(wall ? { wall: 0, u: 0, y: 1.5 } : { x: 0, z: 0, turn: 0 }) }, { light: LIGHT, material, lit: false });
      const things = b.group.getObjectByName('things'); b.group.getObjectByName('under')?.removeFromParent(); scene.add(b.group); b.group.updateMatrixWorld(true); box.setFromObject(things); box.getCenter(mid); box.getSize(size);
      const far = (0.5 * Math.max(size.y + 0.35 * size.z, (size.x + 0.45 * size.z) / (W / H))) / Math.tan((12 * Math.PI) / 180) * 1.16 + size.z / 2, way = wall ? [0.25, 0.08, 1] : PIECES[kind].on === 'rug' ? [0.2, 1.1, 1] : kind === 'pendant' ? [0.3, -0.05, 1] : [0.5, 0.42, 1], l = Math.hypot(...way); cam.position.set(mid.x + (way[0] / l) * far, mid.y + (way[1] / l) * far, mid.z + (way[2] / l) * far); cam.lookAt(mid); cam.updateMatrixWorld();
      renderer.render(scene, cam); c.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H); kept[kind] = c.toDataURL('image/webp', 0.85); b.group.removeFromParent(); b.dispose();
    }
    material.dispose();
  });
  return kept;
}
