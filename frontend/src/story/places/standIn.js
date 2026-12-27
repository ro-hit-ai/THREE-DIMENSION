// A plain stand-in for a place of a story that is not built yet (docs/STORY.md): a dark floor, something at every spot, and all that a place has to give. For trying the story out.
import * as THREE from 'three';
import { tiltOf } from '../flight.js';

const LOOKS = {
  terrace: { sky: '#0d1430', floor: '#1c2036', spots: { lion: [2.5, 0, -5, 0.4] } },
  skyroad: { sky: '#101a3c', floor: null, spots: {} },
  circus: { sky: '#120c1c', floor: '#1a1420', spots: { paw: [-1.3, 0.05, -1.4], ticket: [1.5, 0.05, -2.2], radio: [0.4, 0.5, -4], lion: [0, 0, -3.2, 0], whale: [0, 5, -9, 1.2], elephants: [[-4.5, 0, -7, 0.6], [0, 0, -8.5, 0], [4.5, 0, -7, -0.6]] } },
  oldcity: { sky: '#0b0f16', floor: '#15181c', spots: { l1: [-2.4, 2.9, -2.5], l2: [2.4, 2.9, -4.5], l3: [-2.4, 2.9, -7], l4: [2.4, 2.9, -9.5], lion: [0.3, 0, -3.6, 0], eyes: [0.6, 0.7, -14] } },
};

export const standIn = (name) => () => {
  const look = LOOKS[name], group = new THREE.Group(), kept = [], glow = new Map(), add = (geometry, color, at, parent = group) => { const material = new THREE.MeshStandardMaterial({ color, roughness: 0.8 }), m = new THREE.Mesh(geometry, material); m.position.set(...at); parent.add(m); kept.push(geometry, material); return m; };
  if (look.floor) add(new THREE.CircleGeometry(16, 40), look.floor, [0, 0, 0]).rotation.x = -Math.PI / 2;
  for (const [id, at] of Object.entries(look.spots)) if (typeof at[0] === 'number' && at.length === 3) glow.set(id, add(new THREE.SphereGeometry(0.09, 12, 8), '#30343c', at).material);
  const sky = name === 'skyroad', car = new THREE.Group(), road = new THREE.Group(), sparks = [];
  if (sky) {
    group.add(car, road); add(new THREE.BoxGeometry(1.8, 0.35, 3.8), '#6b2737', [0, 0.1, 0], car);
    for (let i = 0; i < 24; i++) { const h = 8 + (i * 7) % 13; add(new THREE.BoxGeometry(3, h, 3), '#26304e', [(i % 2 ? 1 : -1) * (10 + (i * 5) % 9), h / 2 - 12, -i * 14], road); }
    for (let i = 0; i < 3; i++) { const s = add(new THREE.SphereGeometry(0.5, 16, 10), '#ffc861', [0, 0, 0]); s.material.emissive.set('#d89a30'); sparks.push(s); }
  }
  return {
    group, background: look.sky, fog: [look.sky, 12, 60], light: { key: 1.1, keyTint: '#ffe0b8', fill: 0.5, rim: 2, rimTint: '#8fa8ff' },
    spots: { me: sky ? [-0.42, 0, 0] : [-0.5, 0, 0.5], them: sky ? [0.42, 0, 0] : [0.5, 0, -0.5], eye: sky ? [0, 2.3, 6.4] : [0, 1.75, 4.4], at: sky ? [0, 0.9, -4] : [0, 1.35, -1], ...(sky && { seats: { me: [-0.42, -0.35, 0.1, Math.PI], them: [0.42, -0.35, 0.1, Math.PI] } }), run: [[-8, 3, -14], [0, 4, -16], [9, 6, -18]], ...look.spots },
    when() { for (const m of glow.values()) m.emissive.set('#000000'); },
    lit(id) { glow.get(id)?.emissive.set('#ffb84a'); },
    fly(at, ahead) { car.position.set(at.x, at.y, 0); car.rotation.set(...tiltOf(at)); road.position.z = at.s % 28; sparks.forEach((s, i) => { const p = ahead[i]; s.visible = !!p; if (p) s.position.set(p.x, p.y + 0.8, at.s - p.s); }); },
    update() {}, dispose() { for (const k of kept) k.dispose(); },
  };
};
