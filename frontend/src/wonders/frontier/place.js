// What one sees at the Dustwater frontier (docs/ZOMBIE_FRONTIER.md): the one street of a small cowboy town at sundown, its barricade, the desert it runs out into, and what comes walking in from there.
// Also the town's helpers (lanterns, Hattie on the forge roof, the chapel bell), one's friends of the posse, and the flash and dust of a shot. Metres; the barricade runs across the street at z = 0, the desert is towards -z.
import * as THREE from 'three';
import { createKit, dome, fade, paint, seeded, soft } from '../../places/kit.js';
import { LINE, START, STREET } from './waves.js';

const SIDE = STREET + 0.7, SKY = '#3a2448', SAND = '#c98a58', DUST = '#d9a878';
const SIGNS = [['SALOON', '#7a3a2a'], ['GENERAL STORE', '#3a4a5a'], ['HOTEL', '#5a3a4a'], ['SHERIFF', '#4a4030'], ['FORGE', '#3a3a3a'], ['BANK', '#3a5040']];
const text = (words, colour) => paint(512, 96, (g, w, h) => { g.fillStyle = colour; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8d2a0'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#f2dfb0'; g.font = 'bold 54px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words, w / 2, h / 2 + 3); });

function sky(kit) {
  return dome(kit, paint(1024, 512, (g, w, h, r) => {
    g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#1a1430'], [0.3, '#4a2a52'], [0.44, '#c2566a'], [0.49, '#ffa060'], [0.5, '#ffcf88'], [0.52, '#a05a48'], [1, '#6a3a38']]); g.fillRect(0, 0, w, h);
    soft(g, w * 0.5, h * 0.48, 140, '255,200,120', 0.6); g.fillStyle = '#ffe2a8'; g.beginPath(); g.arc(w * 0.5, h * 0.485, 22, 0, 7); g.fill(); // the sun, low, straight down the street
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,240,220,${0.4 * r() ** 3})`; g.fillRect(r() * w, r() * h * 0.3, 1.5, 1.5); }
    g.fillStyle = '#4a2a34'; for (let i = 0; i < 9; i++) { const x = r() * w, a = 30 + 70 * r(), t = 12 + 26 * r(); g.fillRect(x - a / 2, h * 0.5 - t, a, t + 2); g.beginPath(); g.moveTo(x - a / 2 - 10, h * 0.5 + 1); g.lineTo(x - a / 2, h * 0.5 - t); g.lineTo(x + a / 2, h * 0.5 - t); g.lineTo(x + a / 2 + 10, h * 0.5 + 1); g.fill(); } // mesas
  }, { seed: 13 }), 60);
}

function town(kit, r) {
  kit.add(new THREE.PlaneGeometry(140, 140, 30, 30).rotateX(-Math.PI / 2), SAND, { at: [0, -0.01, -50], floor: false, tint: (c, p) => c.multiplyScalar(0.9 + 0.12 * Math.sin(p.x * 0.7) * Math.sin(p.z * 0.5)) });
  kit.add(new THREE.PlaneGeometry(2 * STREET + 1, 60, 6, 40).rotateX(-Math.PI / 2), '#a06a46', { at: [0, 0, -24], floor: false, tint: (c, p) => { if (Math.abs(Math.abs(p.x) - 1.1) < 0.12) c.multiplyScalar(0.82); c.multiplyScalar(1 - 0.25 * Math.max(0, (-p.z - 30) / 30)); } });
  // the fronts of the town, both sides, facing the street
  SIGNS.forEach(([name, colour], i) => {
    const s = i % 2 ? 1 : -1, z = 2.5 - Math.floor(i / 2) * 5.2, high = 3.6 + 1.4 * r(), x = s * (SIDE + 3.4), face = -s; // its front a metre back from the street, the porch before it
    kit.add(kit.box(4.8, high, 4.8), colour, { at: [x, high / 2, z] }).add(kit.box(0.12, high + 0.9, 4.9), colour, { at: [x + face * 2.4, (high + 0.9) / 2, z] }).add(kit.box(0.16, 0.12, 5), '#e8d2a0', { at: [x + face * 2.45, high + 0.85, z] });
    kit.add(kit.box(1.0, 0.14, 4.8), '#6a4a30', { at: [s * (SIDE + 0.5), 0.12, z] }).add(kit.box(1.2, 0.06, 4.9), '#5a3a28', { at: [s * (SIDE + 0.55), 2.55, z], turn: [0, 0, s * 0.1] }); // the porch and its roof
    for (const dz of [-2.2, 2.2]) kit.add(kit.tube(0.05, 0.05, 2.45, 6), '#6a4a30', { at: [s * (SIDE + 0.05), 1.3, z + dz] });
    for (const dz of [-1.2, 1.2]) kit.add(kit.box(0.04, 1.1, 0.8), '#ffcf88', { at: [x + face * 2.43, 1.6, z + dz], glow: 1.25 }); kit.add(kit.box(0.04, 1.9, 0.9), '#2a1a14', { at: [x + face * 2.43, 0.95, z] });
    kit.sheet(new THREE.PlaneGeometry(3.6, 0.68), text(name, colour), { at: [x + face * 2.52, high - 0.3, z], turn: [0, face * Math.PI / 2, 0], name: 'sign' });
  });
  // the chapel with its tower, further down on the left
  kit.add(kit.box(4, 4.2, 5), '#d8c8b0', { at: [-(SIDE + 2.2), 2.1, -13] }).add(kit.box(1.8, 3, 1.8), '#d8c8b0', { at: [-(SIDE + 1), 5.7, -13] }).add(kit.cone(1.4, 1.6, 4), '#6a4030', { at: [-(SIDE + 1), 8, -13], turn: [0, Math.PI / 4, 0] }).add(kit.box(0.05, 1.2, 0.8), '#2a1a14', { at: [-(SIDE + 0.18), 6, -13] });
  // the barricade: wagons' wheels, planks, barrels
  for (let x = -STREET; x <= STREET; x += 1.1) kit.add(kit.box(0.14, 1.15, 0.14), '#6a4a30', { at: [x, 0.58, 0] }); for (const y of [0.35, 0.8]) kit.add(kit.box(2 * STREET + 0.3, 0.16, 0.06), '#7a5638', { at: [0, y, -0.06], turn: [0, 0, y > 0.5 ? 0.02 : -0.015] });
  for (const x of [-STREET - 0.2, STREET + 0.2]) kit.add(kit.tube(0.3, 0.3, 0.8, 14), '#7a4a2a', { at: [x, 0.4, 0.25] }).under(x, 0.25, 0.8);
  // cactus, rocks and a lone tree out in the desert
  for (let i = 0; i < 26; i++) { const x = (r() < 0.5 ? -1 : 1) * (STREET + 2 + 30 * r()), z = -16 - 40 * r(); if (i % 3) { const h = 1 + 1.6 * r(); kit.add(kit.tube(0.18, 0.22, h, 8), '#5a7a44', { at: [x, h / 2, z] }); if (i % 2) kit.add(kit.tube(0.12, 0.12, 0.6, 7), '#5a7a44', { at: [x + 0.3, h * 0.6, z], turn: [0, 0, 0.9] }); } else kit.add(kit.ball(0.6 + r(), 7), '#8a6048', { at: [x, 0.2, z], size: [1.4, 0.6, 1] }); }
  for (const z of [-20, -26, -32]) for (const s of [-1, 1]) kit.add(kit.tube(0.06, 0.06, 1.1, 5), '#5a4030', { at: [s * (STREET + 0.8), 0.55, z] }); // a fence along the trail
}

/** A walking dead one, from shared shapes: a body, a head with two lights for eyes, arms held forward, two legs. */
function walker(parts, big, r) {
  const g = new THREE.Group(), m = parts.cloth[Math.floor(r() * parts.cloth.length)], add = (geo, mat, at) => { const x = new THREE.Mesh(geo, mat); x.position.set(...at); g.add(x); return x; };
  const body = add(parts.body, m, [0, 1.15, 0]), head = add(parts.head, parts.skin, [0, 1.68, 0.04]); add(parts.eye, parts.eyes, [-0.05, 1.71, 0.16]); add(parts.eye, parts.eyes, [0.05, 1.71, 0.16]);
  const legs = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.1, 0.78, 0); const l = new THREE.Mesh(parts.leg, parts.pants); l.position.y = -0.39; p.add(l); g.add(p); return p; });
  const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.25, 1.42, 0); const a = new THREE.Mesh(parts.arm, parts.skin); a.position.set(0, 0, 0.26); a.rotation.x = Math.PI / 2; p.add(a); g.add(p); return p; });
  g.scale.setScalar(big ? 1.22 : 0.95 + 0.1 * r()); g.userData = { body, head, legs, arms }; return g;
}
/** A friend of the posse: a cowboy in their shirt's colour, with a hat. */
function friend(parts, shirt) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: shirt }), add = (geo, mat, at) => { const x = new THREE.Mesh(geo, mat); x.position.set(...at); g.add(x); return x; }; g.userData.own = m;
  add(parts.body, m, [0, 1.15, 0]); add(parts.head, parts.face, [0, 1.66, 0]); add(parts.brim, parts.hat, [0, 1.8, 0]); add(parts.crown, parts.hat, [0, 1.9, 0]); for (const s of [-1, 1]) { const l = add(parts.leg, parts.pants, [s * 0.1, 0.39, 0]); l.name = 'leg'; } const arm = add(parts.arm, m, [-0.25, 1.42, 0.2]); arm.rotation.x = Math.PI / 2; return g;
}
/** A name over someone's head. */
function tag(words) { const map = paint(256, 64, (g, w, h) => { g.fillStyle = 'rgba(20,12,10,0.6)'; g.fillRect(0, 8, w, h - 16); g.fillStyle = '#fff2d8'; g.font = '600 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words, w / 2, h / 2); }), s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })); s.scale.set(0.8, 0.2, 1); s.position.y = 2.25; s.renderOrder = 10; return s; }

export function frontierPlace({ calm = () => false } = {}) {
  const r = seeded(21), kit = createKit({ sky: '#e0a080', soil: '#6a3a38', all: 0.72, sun: { from: [0.15, 0.32, -0.94], colour: '#ffb070', power: 0.75 }, lamps: [], shadow: 0.35 }); sky(kit); town(kit, r); kit.done();
  const own = new Set(), keep = (x) => { own.add(x); return x; }, m = (c, o = {}) => keep(new THREE.MeshBasicMaterial({ color: c, ...o }));
  const parts = { body: keep(new THREE.BoxGeometry(0.42, 0.62, 0.26)), head: keep(new THREE.SphereGeometry(0.15, 12, 10)), eye: keep(new THREE.SphereGeometry(0.026, 6, 5)), leg: keep(new THREE.BoxGeometry(0.14, 0.78, 0.16)), arm: keep(new THREE.BoxGeometry(0.1, 0.55, 0.1)), brim: keep(new THREE.CylinderGeometry(0.28, 0.28, 0.025, 18)), crown: keep(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 14)),
    skin: m('#8aa070'), eyes: m('#ffe46a'), pants: m('#3a3440'), cloth: ['#6a5a4a', '#5a4a6a', '#4a5a4a', '#7a4a3a', '#5a5a5a'].map((c) => m(c)), face: m('#e0b08c'), hat: m('#5a3a24') };
  const dead = new Map(), people = new Map(), puffs = [], tracers = [];
  // helpers: the lanterns on the barricade, Hattie on the forge roof, the chapel's bell
  const lanterns = new THREE.Group(), halo = keep(new THREE.SpriteMaterial({ map: keep(paint(64, 64, (g) => soft(g, 32, 32, 32, '255,255,255', 1))), color: '#ffb050', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); lanterns.name = 'lanterns'; lanterns.visible = false;
  for (let x = -STREET; x <= STREET + 0.01; x += 2.2) { const l = new THREE.Mesh(keep(new THREE.BoxGeometry(0.14, 0.2, 0.14)), m('#ffd88a')); l.position.set(x, 1.28, 0); const s = new THREE.Sprite(halo); s.scale.setScalar(1.6); s.position.copy(l.position); lanterns.add(l, s); }
  const smith = friend(parts, '#7a3a2a'); smith.name = 'smith'; smith.position.set(-(SIDE + 0.55), 2.6, -7.9); smith.rotation.y = 2.76; /* on the porch roof of the forge, looking down the street */ smith.visible = false; smith.add(tag('Hattie'));
  const bell = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.12, 0.3, 0.42, 16, 1, true)), m('#c49a4a', { side: THREE.DoubleSide })); bell.name = 'bell'; bell.position.set(-(SIDE + 1), 6.1, -13); bell.geometry.translate(0, -0.21, 0);
  const smoke = new THREE.BufferGeometry(), dusty = new Float32Array(3 * 240); smoke.setAttribute('position', new THREE.BufferAttribute(dusty, 3)); keep(smoke); const puff = new THREE.Points(smoke, keep(new THREE.PointsMaterial({ color: DUST, size: 0.16, map: halo.map, transparent: true, depthWrite: false, opacity: 0.75 }))); puff.frustumCulled = false; puff.name = 'dust';
  const extra = new THREE.Group(); extra.name = 'frontier things'; extra.add(lanterns, smith, bell, puff); kit.group.add(extra); let time = 0, swing = 0, sunset = 0;
  const ray = new THREE.Ray(), at = new THREE.Vector3();

  return {
    group: kit.group, background: SKY, fog: ['#c07a60', 30, 90], light: { key: 1.0, keyTint: 0xffc890, front: 3.8, frontTint: 0xffc49a, rim: 3.4, rimTint: 0xff9a70, room: 0.85 },
    /** The dead as the frontier has them: [{ id, x, z, hp, big, dust }]. */
    sync(list) {
      const seen = new Set(); for (const z of list) { seen.add(z.id); let d = dead.get(z.id); if (!d) { d = { g: walker(parts, z.big, seeded(z.id * 7 + 3)), was: z.z, puffed: false, hit: 0, hp: z.hp }; d.g.position.set(z.x, 0, z.z); extra.add(d.g); dead.set(z.id, d); } d.target = z; if (z.hp < d.hp) d.hit = 1; d.hp = z.hp; }
      for (const [id, d] of dead) if (!seen.has(id)) { d.g.removeFromParent(); dead.delete(id); }
    },
    /** Which of them a ray from the camera goes through: its id, or null. */
    pick(from, way) { ray.set(from, way); let best = null, near = Infinity; for (const [id, d] of dead) { if (d.target.dust) continue; at.set(d.g.position.x, 1.1 * d.g.scale.y, d.g.position.z); const t = ray.distanceSqToPoint(at), far = at.distanceTo(from); if (t < (0.45 * d.g.scale.y) ** 2 + (far * 0.012) ** 2 && far < near) { near = far; best = id; } } return best; },
    /** Where one of them is, to aim at. */ where(id, out = new THREE.Vector3()) { const d = dead.get(id); return d ? out.set(d.g.position.x, 1.2 * d.g.scale.y, d.g.position.z) : null; },
    /** A shot from there to there. */
    shot(a, b) { const geo = keep(new THREE.BufferGeometry().setFromPoints([a, b])), line = new THREE.Line(geo, keep(new THREE.LineBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.9 }))); extra.add(line); tracers.push({ line, k: 1 }); },
    /** The others of the posse: id -> { x, name, shirt, aim, fired } ; null: nobody. */
    friends(all) {
      for (const [id, p] of people) if (!all?.has(id)) { p.g.removeFromParent(); p.g.userData.own.dispose(); p.g.traverse((x) => x.isSprite && (x.material.map?.dispose(), x.material.dispose())); people.delete(id); }
      for (const [id, f] of all ?? []) { let p = people.get(id); if (!p || p.shirt !== f.shirt || p.name !== f.name) { if (p) { p.g.removeFromParent(); p.g.userData.own.dispose(); } p = { g: friend(parts, f.shirt), shirt: f.shirt, name: f.name }; p.g.add(tag(f.name || 'Friend')); p.g.position.set(f.x, 0, 1.1); extra.add(p.g); people.set(id, p); } p.want = f; }
    },
    /** helpers: the frontier's list of who has joined. */
    helpers(list) { lanterns.visible = list.includes('lanterns'); smith.visible = list.includes('smith'); },
    ring() { swing = 1; }, smithAt: () => smith.position.clone().add(new THREE.Vector3(-0.3, 1.4, 0.2)),
    /** 0: sundown, 1: dawn. */ dawn(k) { sunset = k; },
    update(dt) {
      time += dt; const t = calm() ? 0 : time, e = 1 - Math.exp(-10 * dt);
      for (const d of dead.values()) {
        const z = d.target, g = d.g; g.position.x += (z.x - g.position.x) * e; g.position.z += (z.z - g.position.z) * e; g.rotation.y = Math.atan2(-g.position.x * 0.05, 1) + 0.1 * Math.sin(t * 1.3 + z.id); const { legs, arms, body } = g.userData, w = z.dust ? 0 : Math.sin(t * 4 * (z.big ? 0.8 : 1) + z.id);
        legs[0].rotation.x = 0.45 * w; legs[1].rotation.x = -0.45 * w; arms[0].rotation.x = -0.1 + 0.15 * w; arms[1].rotation.x = -0.1 - 0.15 * w; body.rotation.z = 0.08 * w; d.hit = Math.max(0, d.hit - dt * 5); g.scale.x = g.scale.z = (z.big ? 1.22 : 1) * (1 + 0.15 * d.hit);
        if (z.dust) { const k = Math.min(1, z.dust / 0.9); g.position.y = -1.6 * k * k; g.rotation.x = -0.9 * k; if (!d.puffed) { d.puffed = true; puffs.push({ x: g.position.x, z: g.position.z, k: 0, seed: z.id }); if (puffs.length > 8) puffs.shift(); } }
      }
      for (let i = 0; i < 240; i++) { const p = puffs[i % 8 > puffs.length - 1 ? -1 : i % 8], q = i >> 3; if (!p) { dusty.set([0, -9, 0], 3 * i); continue; } const a = q * 2.4 + p.seed, d = 0.2 + p.k * (0.6 + 0.4 * Math.sin(q * 3.1)); dusty.set([p.x + d * Math.cos(a), 0.2 + p.k * (0.4 + 1.2 * ((q * 0.37) % 1)), p.z + d * Math.sin(a)], 3 * i); } for (const p of puffs) p.k = Math.min(1.5, p.k + dt * 0.8); while (puffs.length && puffs[0].k >= 1.5) puffs.shift(); smoke.attributes.position.needsUpdate = true;
      for (const x of [...tracers]) { x.k -= dt * 6; x.line.material.opacity = Math.max(0, x.k); if (x.k <= 0) { x.line.removeFromParent(); x.line.geometry.dispose(); x.line.material.dispose(); own.delete(x.line.geometry); own.delete(x.line.material); tracers.splice(tracers.indexOf(x), 1); } }
      for (const p of people.values()) { const f = p.want; p.g.position.x += (f.x - p.g.position.x) * e; p.g.rotation.y = Math.PI + f.aim; }
      swing = Math.max(0, swing - dt * 0.35); bell.rotation.z = calm() ? 0 : 0.6 * swing * Math.sin(time * 7); lanterns.children.forEach((x, i) => { if (x.isSprite) x.material.opacity = calm() ? 0.8 : 0.7 + 0.15 * Math.sin(time * 5 + i); });
      kit.group.getObjectByName('sky').material.color.setRGB(1 - 0.3 * sunset, 1 - 0.1 * sunset, 1 + 0.2 * sunset);
    },
    get count() { return dead.size; }, get line() { return LINE; }, get start() { return START; },
    dispose() { for (const p of people.values()) p.g.userData.own.dispose(); smith.userData.own.dispose(); for (const g of [...people.values()].map((p) => p.g).concat(smith)) g.traverse((x) => x.isSprite && (x.material.map?.dispose(), x.material.dispose())); people.clear(); dead.clear(); own.forEach((x) => x.dispose()); own.clear(); kit.dispose(); },
  };
}
