// What one sees in the Lantern Academy (docs/SPELL_ACADEMY.md): a stone room of the Lantern Tower with lanterns on its walls, the door out, what stands in its way, the light of a spell, and the paper bird.
// One stands at the middle near the front; the door is in the far wall. Metres; the door is towards -z.
import * as THREE from 'three';
import { createKit, paint, seeded, soft } from '../../places/kit.js';

const W = 3.2, BACK = -4, FRONT = 3, HIGH = 4.2, DOOR = [1.3, 2.3]; // half the room's width; its walls; how high; the door's width and height
export const HAND = [-0.18, 1.35, 0.75]; // where a spell leaves from
export const COLOURS = { ember: '#ff8a3a', brook: '#5ab8ff', rise: '#f0f4ff', bloom: '#6fe27a', glimmer: '#ffd65a', hush: '#b49aff' };
const LIGHT = { sky: '#8a80a8', soil: '#2a2026', all: 0.4, sun: null, lamps: [[-W + 0.3, 2.4, -1.2], [W - 0.3, 2.4, -1.2], [-W + 0.3, 2.4, 1.6], [W - 0.3, 2.4, 1.6]].map((at) => ({ at, colour: '#ffb26a', power: 1.6, reach: 2.2 })), shadow: 0.35 };

function shell(kit) {
  const r = seeded(9), stones = paint(256, 256, (g, w, h, rr) => { g.fillStyle = '#3a3238'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const X = (x + (y % 2) * 0.5) * 64, Y = y * 32, v = 120 + 40 * rr(); g.fillStyle = `rgb(${v},${v * 0.9},${v * 0.86})`; g.fillRect(X + 2, Y + 2, 60, 28); g.fillStyle = `rgba(30,20,30,${0.15 * rr()})`; g.fillRect(X + 4 + 30 * rr(), Y + 4, 24, 20); } }, { repeat: [4, 3] });
  for (const s of [-1, 1]) kit.sheet(new THREE.PlaneGeometry(FRONT - BACK, HIGH, 12, 8), stones, { at: [s * W, HIGH / 2, (FRONT + BACK) / 2], turn: [0, -s * Math.PI / 2, 0], name: 'wall' });
  const back = new THREE.Shape([[-W, 0], [W, 0], [W, HIGH], [-W, HIGH]].map(([x, y]) => new THREE.Vector2(x, y))), hole = new THREE.Path(); hole.moveTo(-DOOR[0] / 2, 0); hole.lineTo(DOOR[0] / 2, 0); hole.lineTo(DOOR[0] / 2, DOOR[1] - 0.4); hole.absarc(0, DOOR[1] - 0.4, DOOR[0] / 2, 0, Math.PI, false); hole.lineTo(-DOOR[0] / 2, 0); back.holes.push(hole);
  const wall = new THREE.ShapeGeometry(back, 24); const uv = wall.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.4); kit.sheet(wall, stones, { at: [0, 0, BACK], name: 'back wall' });
  kit.add(new THREE.TorusGeometry(DOOR[0] / 2 + 0.06, 0.08, 8, 30, Math.PI), '#8a7a6a', { at: [0, DOOR[1] - 0.4, BACK + 0.02] }); for (const s of [-1, 1]) kit.add(kit.box(0.16, DOOR[1] - 0.4, 0.2), '#8a7a6a', { at: [s * (DOOR[0] / 2 + 0.06), (DOOR[1] - 0.4) / 2, BACK + 0.02] });
  kit.add(new THREE.PlaneGeometry(2 * W, FRONT - BACK, 8, 10).rotateX(-Math.PI / 2), '#5a4a48', { at: [0, 0, (FRONT + BACK) / 2], floor: false, tint: (c, p) => { if ((Math.floor(p.x * 1.4 + 10) + Math.floor(p.z * 1.4 + 10)) % 2) c.multiplyScalar(0.86); } });
  kit.add(new THREE.PlaneGeometry(1.4, FRONT - BACK - 0.6).rotateX(-Math.PI / 2), '#7a2e38', { at: [0, 0.006, (FRONT + BACK) / 2 + 0.3], floor: false });
  for (const [x, y, z] of LIGHT.lamps.map((l) => l.at)) { const s = Math.sign(x); kit.add(kit.box(0.04, 0.04, 0.3), '#3a3028', { at: [x + s * 0.12, y + 0.24, z] }).add(kit.block(0.2, 0.3, 0.2, 0.03), '#ffd08a', { at: [x, y, z], glow: 1.6 }).add(kit.cone(0.16, 0.14, 4), '#3a3028', { at: [x, y + 0.22, z], turn: [0, Math.PI / 4, 0] }).halo([x, y, z], 1.4, '#ffb26a', 0.7); }
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, z = BACK + 0.6 + r() * 5; kit.add(kit.block(0.3, 0.9 + 0.6 * r(), 0.9, 0.03), '#4a3628', { at: [s * (W - 0.18), 0.6, z] }); for (let k = 0; k < 4; k++) kit.add(kit.box(0.2, 0.24, 0.05 + 0.04 * r()), ['#6a3040', '#2f4a6a', '#4a6a30', '#6a5a30'][k], { at: [s * (W - 0.26), 1.2 + 0.05 * r(), z - 0.3 + k * 0.18] }); }
}

/** What stands in the way, for each room; open (k, time) moves it from shut (0) to gone (1). */
function blocker(id, keep) {
  const g = new THREE.Group(), mat = (c, o = {}) => keep(new THREE.MeshBasicMaterial({ color: c, ...o })), add = (geo, m, at, o) => { const x = new THREE.Mesh(keep(geo), m); x.position.set(...at); g.add(x); return x; }; g.name = `blocker ${id}`;
  const doorLeaf = new THREE.Group(); doorLeaf.position.set(-DOOR[0] / 2, id === 'stair' ? 1.9 : 0, BACK + 0.05); const leaf = add(new THREE.BoxGeometry(DOOR[0] - 0.04, DOOR[1] - 0.45, 0.07), mat('#6a4230'), [0, 0, 0]); doorLeaf.add(leaf); leaf.position.set(DOOR[0] / 2, (DOOR[1] - 0.45) / 2, 0); g.add(doorLeaf);
  let open = () => {};
  if (id === 'stair') add(new THREE.PlaneGeometry(DOOR[0] + 0.02, DOOR[1] - 0.38), mat('#5f5559'), [0, (DOOR[1] - 0.38) / 2, BACK + 0.02]); // the low doorway is walled up
  if (id === 'stair') { leaf.scale.setScalar(0.7); leaf.position.y *= 0.7; leaf.position.x *= 0.7; doorLeaf.position.x *= 0.7; const steps = [0, 1, 2, 3, 4].map((i) => add(new THREE.BoxGeometry(1.1, 0.38, 0.55), mat('#7a6a5a'), [0, -0.2, BACK + 2.4 - i * 0.5], {})); open = (k) => steps.forEach((s, i) => (s.position.y = -0.2 + (0.19 + 0.38 * i) * Math.min(1, Math.max(0, k * 1.4 - i * 0.08)))); }
  if (id === 'frost') { const ice = add(new THREE.BoxGeometry(DOOR[0] + 0.3, DOOR[1] + 0.1, 0.5, 4, 6, 2), mat('#9fd8ff', { transparent: true, opacity: 0.72, depthWrite: false }), [0, DOOR[1] / 2, BACK + 0.25]); open = (k) => { ice.scale.y = Math.max(0.001, 1 - k); ice.position.y = (DOOR[1] / 2) * (1 - k); ice.material.opacity = 0.72 * (1 - k); }; }
  if (id === 'fire') { const flames = Array.from({ length: 9 }, (_, i) => add(new THREE.ConeGeometry(0.16, 1, 8), mat(i % 2 ? '#ffb040' : '#ff5a20', { transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }), [-0.55 + i * 0.14, 0.5, BACK + 0.45])); open = (k, t) => flames.forEach((f, i) => { const h = Math.max(0.001, (1 - k) * (0.9 + 0.35 * Math.sin(t * 9 + i * 1.7))); f.scale.set(1 - 0.5 * k, h * 1.6, 1); f.position.y = 0.8 * h; }); }
  if (id === 'gap') { add(new THREE.BoxGeometry(2.4, 0.02, 1.6), mat('#050308'), [0, 0.01, BACK + 1.6]); const roots = Array.from({ length: 7 }, (_, i) => add(new THREE.CylinderGeometry(0.03, 0.015, 0.9, 5), mat('#5a4a30'), [-0.6 + i * 0.2, -0.3, BACK + 0.85])); const planks = Array.from({ length: 6 }, (_, i) => add(new THREE.BoxGeometry(1.2, 0.08, 0.26), mat(i % 2 ? '#4a9a40' : '#3a8a38'), [0, 0.04, BACK + 0.95 + i * 0.27])); open = (k) => { planks.forEach((p, i) => p.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.5 - i * 0.1)))); roots.forEach((r) => (r.scale.y = 1 + k)); }; }
  if (id === 'dark') { leaf.material.color.set('#3a2a20'); const books = ['#6a3040', '#2f4a6a', '#4a6a30', '#6a5a30', '#5a3a6a']; for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(keep(new THREE.BoxGeometry(0.15, 0.32, 0.06)), mat(books[(row + i) % 5])); b.position.set(-0.45 + i * 0.18, 0.3 + row * 0.47 - (DOOR[1] - 0.45) / 2, 0.05); leaf.add(b); } const edge = add(new THREE.BoxGeometry(DOOR[0] - 0.02, DOOR[1] - 0.43, 0.02), mat('#ffd65a', { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), [0, (DOOR[1] - 0.45) / 2, BACK + 0.02]); const spines = leaf.children.map((b) => [b, b.material.color.clone()]); open = (k) => { edge.material.opacity = 0.6 * Math.min(1, k * 3) * (1 - Math.max(0, k - 0.6) * 2.5); for (const [b, c] of spines) b.material.color.copy(c).multiplyScalar(0.3 + 0.7 * Math.min(1, k * 3)); }; } // a shelf like the others, until a light shows its outline
  if (id === 'owl') { const brass = mat('#c4963a'), owl = new THREE.Group(), body = new THREE.Mesh(keep(new THREE.SphereGeometry(0.3, 18, 14)), brass), head = new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 18, 14)), brass); body.scale.set(1, 1.2, 0.85); head.position.y = 0.42; owl.add(body, head); for (const s of [-1, 1]) { const ear = new THREE.Mesh(keep(new THREE.ConeGeometry(0.05, 0.16, 6)), brass); ear.position.set(s * 0.12, 0.62, 0); ear.rotation.z = -s * 0.35; const wing = new THREE.Mesh(keep(new THREE.SphereGeometry(0.16, 12, 10)), mat('#a87a2a')); wing.scale.set(0.35, 1, 0.8); wing.position.set(s * 0.27, -0.02, 0); const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.075, 0.015, 6, 20)), mat('#6a4a1a')); ring.position.set(s * 0.09, 0.45, 0.2); owl.add(ear, wing, ring); } const beak = new THREE.Mesh(keep(new THREE.ConeGeometry(0.03, 0.08, 5)), mat('#6a4a1a')); beak.rotation.x = Math.PI; beak.position.set(0, 0.36, 0.21); owl.add(beak); const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.065, 12, 10)), mat('#ffe060')); e.position.set(s * 0.09, 0.45, 0.19); const dot = new THREE.Mesh(keep(new THREE.SphereGeometry(0.025, 8, 6)), mat('#1a1208')); dot.position.z = 0.055; e.add(dot); owl.add(e); return e; }); owl.position.set(0, DOOR[1] + 0.25, BACK + 0.3); g.add(owl); open = (k, t) => { eyes.forEach((e) => { e.scale.y = Math.max(0.08, 1 - k); }); head.rotation.z = 0.5 * k; owl.position.x = -0.9 * Math.max(0, k - 0.4); owl.rotation.y = k < 0.05 ? 0.15 * Math.sin(t * 2.3) : 0; }; }
  return { g, update(k, t) { open(Math.min(1, k * 1.3), t); doorLeaf.rotation.y = -1.6 * Math.max(0, Math.min(1, (k - 0.55) / 0.45)); } };
}

/** The paper bird: two wings and a body, folded from one sheet. */
function bird(keep) {
  const g = new THREE.Group(), paper = keep(new THREE.MeshBasicMaterial({ color: '#f4efe6', side: THREE.DoubleSide })), wing = (s) => { const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.1, s * 0.22, 0.02, 0.02], 3)); const m = new THREE.Mesh(geo, paper); g.add(m); return m; };
  const body = new THREE.Mesh(keep(new THREE.ConeGeometry(0.03, 0.28, 4)), paper); body.rotation.x = Math.PI / 2; g.add(body); const wings = [wing(-1), wing(1)]; g.name = 'bird'; return { g, wings };
}

export function academyPlace({ calm = () => false } = {}) {
  const kit = createKit(LIGHT); shell(kit); kit.done(); const things = kit.group.getObjectByName('things'), lit = kit.group.children.filter((m) => m.isMesh && m.material.vertexColors && m.name !== 'under'), own = new Set(), keep = (x) => { own.add(x); return x; };
  const quill = bird(keep); kit.group.add(quill.g); let room = null, k = 0, wantOpen = 0, time = 0, perch = 0, dim = 1;
  // the light of a spell: points that fly from the hand to the door, or round the room when it does nothing there
  const n = 90, at = new Float32Array(3 * n), dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(at, 3)); keep(dots);
  const look = keep(new THREE.PointsMaterial({ size: 0.11, map: keep(paint(64, 64, (g) => soft(g, 32, 32, 32, '255,255,255', 1))), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffffff' })), spark = new THREE.Points(dots, look); spark.name = 'spell'; spark.visible = false; spark.frustumCulled = false; kit.group.add(spark);
  const seeds = Array.from({ length: n }, (_, i) => [Math.sin(i * 12.9898) * 0.5 + 0.5, Math.sin(i * 78.233) * 0.5 + 0.5, Math.sin(i * 39.425) * 0.5 + 0.5]); let flying = -1, hits = false;
  return {
    group: kit.group, background: '#120e1a', fog: ['#120e1a', 8, 30], light: { key: 0.8, keyTint: 0xffcf9a, front: 3.6, frontTint: 0xffd2a4, rim: 2.2, rimTint: 0x9a8ce0, room: 0.8 },
    /** A room: ROOMS' id. */
    build(id) { if (room) { room.g.removeFromParent(); room.g.traverse((x) => x.geometry && own.has(x.geometry) && (x.geometry.dispose(), own.delete(x.geometry))); } room = blocker(id, keep); kit.group.add(room.g); k = wantOpen = 0; dim = id === 'dark' ? 0.28 : 1; room.update(0, 0); },
    /** A spell is cast: right ones fly to the door and open it. */
    cast(name, right) { look.color.set(COLOURS[name] ?? '#fff'); flying = 0; hits = right; spark.visible = true; if (right) wantOpen = 1; if (name === 'glimmer') dim = Math.max(dim, 0.7); },
    /** The bird comes to one's shoulder (1) or flies about (0). */
    perch(yes) { perch = yes ? 1 : 0; }, get open() { return k; },
    update(dt) {
      time += dt; const t = calm() ? 0 : time; k += (wantOpen - k) * (1 - Math.exp(-1.4 * dt)); if (wantOpen && k > 0.999) k = 1; room?.update(k, t);
      if (room && kit.group.getObjectByName('blocker dark')) dim += ((k > 0.2 ? 1 : 0.28) - dim) * (1 - Math.exp(-1.2 * dt)); for (const m of lit) m.material.color.setScalar(dim);
      if (flying >= 0) { flying += dt / 1.3; const f = Math.min(1, flying); for (let i = 0; i < n; i++) { const [a, b, c] = seeds[i], q = Math.min(1, Math.max(0, f * 1.6 - a * 0.6)), to = hits ? [(b - 0.5) * 1.1, 0.4 + c * 1.8, BACK + 0.4] : [Math.sin(a * 6.3 + f * 3) * (1 + 1.6 * f), 0.6 + c * 2.4 * f, HAND[2] - 1.2 - 2 * b * f]; at.set([HAND[0] + (to[0] - HAND[0]) * q, HAND[1] + (to[1] - HAND[1]) * q + Math.sin(q * Math.PI) * 0.5 * (c - 0.3), HAND[2] + (to[2] - HAND[2]) * q], 3 * i); } dots.attributes.position.needsUpdate = true; look.opacity = 1 - Math.max(0, (flying - 0.7) / 0.3); if (flying >= 1) { flying = -1; spark.visible = false; } }
      const fly = [Math.sin(t * 0.6) * 1.8, 2.5 + 0.3 * Math.sin(t * 1.3), -0.6 + Math.cos(t * 0.6) * 1.2], sit = [-0.26, 1.62, 1.15], p = quill.g.position, e = 1 - Math.exp(-2.5 * dt); p.set(p.x + ((perch ? sit[0] : fly[0]) - p.x) * e, p.y + ((perch ? sit[1] : fly[1]) - p.y) * e, p.z + ((perch ? sit[2] : fly[2]) - p.z) * e);
      quill.g.rotation.y = perch ? Math.PI : Math.atan2(Math.cos(t * 0.6) * 1.8 * 0.6, -Math.sin(t * 0.6) * 1.2 * 0.6); const flap = perch ? 0.1 : 0.6 * Math.sin(t * 9); quill.wings[0].rotation.z = flap; quill.wings[1].rotation.z = -flap;
    },
    dispose() { own.forEach((x) => x.dispose()); own.clear(); kit.dispose(); },
  };
}
