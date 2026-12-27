// Makes public/ui/first-avatar.webp and, with ?woman, first-avatar-woman.webp: the picture the page starts with (docs/LOADING.md): the standard avatar as the stage shows it, cut out.
// Make it again when the standard look, the stage's lamps or its camera change: open /still-test.html (npx vite --config vite.meshtest.config.js) and save the picture.
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { standardSpec } from '../avatar/faces.js';
import { START_LOOKS } from '../avatar/wardrobe.js';
import { loadTailored } from '../avatar/tailored.js';

const stage = createStage(document.getElementById('stage')), { renderer, scene, camera } = stage, W = 600, H = 1000;
const avatar = createAvatar(location.search === '?woman' ? buildFemaleRig(await loadFemaleBody(), { renderer, spec: standardSpec('female') }) : buildMaleRig(await loadMaleBody(), { renderer, spec: standardSpec('male') }));
await loadTailored('blazer-him'); avatar.wear(START_LOOKS[avatar.kind]); // as somebody new starts
scene.add(avatar.object3d); avatar.setReducedMotion(true); avatar.update(1 / 30);
stage.lights.ground.visible = false; stage.setOutput({ width: W, height: H }); stage.controls.update();
const pixels = (colour) => {
  scene.background = new THREE.Color(colour); renderer.render(scene, camera); renderer.render(scene, camera);
  const g = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d'); g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, W, H);
};
const black = pixels('#000000'), white = pixels('#ffffff'), d = black.data; // what the background shines through by is how clear a pixel is
for (let i = 0; i < d.length; i += 4) {
  const a = 1 - Math.max(0, Math.min(1, (white.data[i + 1] - d[i + 1]) / 255));
  for (let k = 0; k < 3; k++) d[i + k] = a > 0.004 ? Math.min(255, d[i + k] / a) : 0;
  d[i + 3] = 255 * a;
}
const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); c.getContext('2d').putImageData(black, 0, 0);
window.picture = c.toDataURL('image/webp', 0.85);
document.body.append(Object.assign(new Image(), { src: window.picture }));
