// Test page for the pets (pet-test.html): a sheet of them in the poses asked for. window.sheet(cells, columns) -> draws; each cell { pet, trick, at, view, look, walk }.
import * as THREE from 'three';
import { addStudioLights, studioEnvironment, useSoftHighlights } from '../studio.js';
import { createDrawing } from '../avatar/drawing.js';
import { petBody } from './companion.js'; import { loadLight } from './light/stand.js';
import { ANIMALS, FURRED, OF_LIGHT, PATTERN_NAMES, standardPet } from './pet.js';

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(); useSoftHighlights(renderer); renderer.shadowMap.enabled = true;
scene.background = new THREE.Color('#8b93a6'); scene.environment = studioEnvironment(renderer); scene.environmentIntensity = 0.45; const lamps = addStudioLights(scene), drawing = createDrawing(scene);
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshStandardMaterial({ color: '#7f8798', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const VIEWS = { front: 0.35, side: 1.5, three: 0.8, back: 2.6, ahead: 0 };
window.sheet = (cells, columns = 4, size = 300) => {
  if (window.evening) { scene.background = new THREE.Color('#2b2a3c'); floor.material.color.set('#4a4048'); } const rows = Math.ceil(cells.length / columns); renderer.setSize(columns * size, rows * size); renderer.setScissorTest(true);
  cells.forEach((c, i) => {
    const p = petBody({ ...standardPet(c.animal ?? 'dog'), ...c.pet }); p.now?.(); scene.add(p.object3d); drawing.set(c.look ?? 'realistic'); lamps.setLook(drawing.name);
    if (c.walk) p.setWalk(c.walk); if (c.trick) p.do(c.trick); for (let t = 0; t < (c.at ?? 0.5); t += 1 / 60) p.update(1 / 60);
    const cam = new THREE.PerspectiveCamera(c.close ? 16 : 26, 1, 0.1, 30), a = VIEWS[c.view ?? 'three'], y = p.bones.head.getWorldPosition(new THREE.Vector3()), big = p.animal === 'dog' || p.high, far = 2.3, mid = c.close ? y.y + 0.04 : p.high ? (c.animal === 'whale' ? 1.3 : p.high * 0.5) : big ? 0.34 : 0.26, d = c.tile && c.animal === 'whale' ? 1.75 : c.tile && p.high ? 2.2 : big ? far : far * 0.76;
    cam.position.set(Math.sin(a) * d, mid + 0.35, Math.cos(a) * d); cam.lookAt(0, mid, c.close ? y.z : c.tile && p.high ? 0.12 : 0); if (c.tile && p.high) cam.fov = 28, cam.updateProjectionMatrix();
    const x = (i % columns) * size, r = rows - 1 - Math.floor(i / columns); renderer.setViewport(x, r * size, size, size); renderer.setScissor(x, r * size, size, size); renderer.render(scene, cam); renderer.render(scene, cam); p.dispose();
  });
  return renderer.info.programs.length;
};
/** The pictures on the tiles of the Pet panel (public/ui/pet-*.webp): { name: data URL }. */
window.pictures = (size = 168) => {
  const out = {}, put = (name, pet) => { floor.visible = false; scene.background = new THREE.Color('#343a49'); window.sheet([{ animal: pet.animal, pet, view: 'three', at: 0.6, tile: true }], 1, size); out[name] = renderer.domElement.toDataURL('image/webp', 0.86); };
  for (const a of OF_LIGHT) put(a, { animal: a });
  for (const a of FURRED) { put(a, { animal: a }); for (const pattern of PATTERN_NAMES) put(`${a}-${pattern}`, { animal: a, pattern, ...(pattern === 'mask' && { coat: '#ead2a8', second: '#6a4329' }), ...(pattern === 'spots' && { coat: '#f4efe8', second: '#4a4d55' }) }); }
  return out;
};
window.lights = ANIMALS; loadLight().then(() => { window.ready = true; });
