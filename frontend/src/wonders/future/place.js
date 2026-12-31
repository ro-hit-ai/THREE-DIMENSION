// What one sees on the other side of the portal (docs/FUTURE_SELF.md): a round floor that floats over the clouds of the future, the towers of its city round about, the portal one came through, and the things the older one asks for.
// Three places (mission.js PLACES) are built from the same parts, in their own colours. Metres; the middle of the floor is the middle of the scene.
import * as THREE from 'three';
import { FINISH, createKit, paint, seeded, shine, soft } from '../../places/kit.js';
import { CLOUDS, air, breathe, cloudSea, lights, nightSky, townKit } from '../../story/places/heights.js';
import { ELDER, PLATE, PORTAL } from './mission.js';

const EDGE = PLATE + 0.55; // the floor's own edge, a little beyond where one may walk

/** The portal: a ring of light with a swirl in it, that is open (1) or shut (0). */
function portal(kit, colour) {
  const u = { time: { value: 0 }, open: { value: 1 }, tint: { value: new THREE.Color(colour) } }, g = new THREE.Group(), turn = Math.atan2(-PORTAL[0], -PORTAL[1]); g.name = 'portal'; g.position.set(PORTAL[0], 0, PORTAL[1]); g.rotation.y = turn; // it faces the middle
  kit.add(new THREE.TorusGeometry(1.32, 0.09, 14, 72), '#6f679c', { at: [PORTAL[0], 1.45, PORTAL[1]], turn: [0, turn, 0] }).add(new THREE.TorusGeometry(1.24, 0.022, 8, 72), colour, { at: [PORTAL[0], 1.45, PORTAL[1]], turn: [0, turn, 0], glow: 1.4 }).add(kit.block(1.1, 0.16, 0.5, 0.04), '#57527c', { at: [PORTAL[0], 0.08, PORTAL[1]], turn: [0, turn, 0] }).under(PORTAL[0], PORTAL[1], 2.4, 0.9, 0.4, turn);
  const face = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(1.24, 64)), kit.keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec2 p; void main() { p = position.xy / 1.24; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, open; uniform vec3 tint; varying vec2 p; void main() { float d = length(p), a = atan(p.y, p.x), s = sin(a * 3.0 + d * 9.0 - time * 2.2) * 0.5 + 0.5, t = sin(a * 5.0 - d * 14.0 + time * 1.3) * 0.5 + 0.5;
      vec3 c = mix(tint * 0.45, vec3(1.0, 0.96, 0.9), pow(s * t, 2.0) * 0.8) + tint * (1.0 - d) * 0.9; float al = open * (0.35 + 0.65 * smoothstep(1.0, 0.2, d)) * smoothstep(1.0, 0.92, d); gl_FragColor = vec4(c, al); ${FINISH} }`,
  }))); face.name = 'portal face'; face.position.y = 1.45; face.renderOrder = 5; g.add(face); kit.group.add(g); return u;
}

function build(kit, u, place) {
  const r = seeded(17 + place.year), [n0, n1, n2] = place.neon;
  // the floor, polished, and its glowing edge
  const floor = kit.place(new THREE.CircleGeometry(EDGE, 72, 0, Math.PI * 2).rotateX(-Math.PI / 2)); kit.bake(floor, place.floor, { floor: false, tint: (c, p) => { const d = Math.hypot(p.x, p.z); if (Math.abs(d - 4.2) < 0.05 || Math.abs(d - 1.4) < 0.04) c.multiplyScalar(1.5); } });
  const stone = new THREE.MeshBasicMaterial({ vertexColors: true }); shine(stone, { low: place.towers[0], high: place.air.dark, power: 0.5, wide: 7 }); kit.mesh(floor, stone, 'floor').renderOrder = -3;
  kit.add(new THREE.CylinderGeometry(EDGE, EDGE - 1.4, 0.9, 72, 1, true), place.towers[1], { at: [0, -0.45, 0], floor: false }).add(new THREE.TorusGeometry(EDGE, 0.05, 8, 96).rotateX(Math.PI / 2), place.rim, { at: [0, 0.03, 0], glow: 1.2 });
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, x = EDGE * Math.sin(a) * 0.985, z = EDGE * Math.cos(a) * 0.985; if (Math.hypot(x - PORTAL[0], z - PORTAL[1]) < 1.6) continue; kit.add(kit.tube(0.025, 0.025, 0.95, 6), '#6d6794', { at: [x, 0.47, z] }).add(kit.ball(0.05, 8), n0, { at: [x, 0.97, z], glow: 1.3 }); }
  kit.add(new THREE.TorusGeometry(EDGE * 0.985, 0.02, 6, 120).rotateX(Math.PI / 2), '#8a84b8', { at: [0, 0.95, 0], glow: 0.9 });
  // where the older one waits: a round step with a light
  kit.add(new THREE.CylinderGeometry(0.95, 1.05, 0.12, 40), '#5b5684', { at: [ELDER[0], 0.06, ELDER[1]] }).add(new THREE.TorusGeometry(0.98, 0.02, 6, 60).rotateX(Math.PI / 2), place.rim, { at: [ELDER[0], 0.13, ELDER[1]], glow: 1.3 });
  for (const s of [-1, 1]) { const top = [ELDER[0] + s * 1.6, 2.6, ELDER[1] - 0.4]; kit.add(kit.tube(0.04, 0.06, 2.6, 10), '#6d6794', { at: [top[0], 1.3, top[2]] }).add(kit.ball(0.13, 14), '#ffe6bb', { at: top, glow: 1.5 }).halo(top, 1.6, n2, 0.5).under(top[0], top[2], 0.6); }
  // what grows or stands about: lamps, trees, or the masts of a harbour
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5, x = (EDGE - 0.9) * Math.sin(a), z = (EDGE - 0.9) * Math.cos(a); if (Math.hypot(x - PORTAL[0], z - PORTAL[1]) < 2.5) continue;
    if (place.props === 'trees') { kit.add(kit.tube(0.5, 0.42, 0.45, 18), '#5b5684', { at: [x, 0.22, z] }).add(kit.tube(0.05, 0.08, 1.7, 7), '#5a4a5c', { at: [x, 1.1, z] }); for (let k = 0; k < 9; k++) { const b = k * 2.4, d = 0.5 * Math.sqrt(k / 9), at = [x + d * Math.cos(b), 2.0 + 0.5 * r(), z + d * Math.sin(b)]; kit.add(kit.ball(0.34 + 0.12 * r(), 10), k % 2 ? n2 : n1, { at, thin: true }); } kit.halo([x, 2.2, z], 1.2, n1, 0.35).under(x, z, 1.1); }
    else if (place.props === 'masts') { kit.add(kit.tube(0.05, 0.08, 4.2, 8), '#8aa0b8', { at: [x, 2.1, z] }).add(new THREE.TorusGeometry(0.4, 0.03, 6, 30), n0, { at: [x, 3.6, z], turn: [Math.PI / 2, 0, 0], glow: 1.3 }).halo([x, 3.6, z], 1.4, n0, 0.45).under(x, z, 0.5); }
    else { const top = [x * 0.97, 2.9, z * 0.97]; kit.add(kit.tube(0.03, 0.05, 2.9, 8), '#6d6794', { at: [x, 1.45, z] }).add(kit.ball(0.11, 14), '#ffe6bb', { at: top, glow: 1.5 }).halo(top, 1.5, '#ffb765', 0.55).under(x, z, 0.5); }
  }
  // the towers of the city all round, and lights on them and in the air
  const town = townKit(), feet = [];
  for (let i = 0; i < 36; i++) {
    const a = -1.45 + (i / 35) * 2.9, d = 22 + 70 * r() ** 1.3, x = d * Math.sin(a), z = -d * Math.cos(a) + 6, top = -2 + 34 * r(), w = 3.5 + 4 * r(), y0 = CLOUDS - 16, tall = top - y0, row = (t, k) => [y0 + tall * t, w * k, w * 0.62 * k, 0.5 * (i % 3) * t];
    town.leaf(x, z, i % 3 ? [0, 0.3, 0.55, 0.75, 0.9, 1].map((t) => row(t, 1.05 - 0.4 * t)) : [row(0, 1.15), row(0.4, 1.06), row(0.7, 0.86), row(0.9, 0.5), row(1, 0.06)], place.towers[i % 4], Math.floor(r() * 9) / 9);
    if (i % 4 === 0) feet.push({ at: [x, top + 1, z], colour: n0, size: 1.4 });
  }
  town.mesh(kit, u, 'towers'); for (const [x, y, speed, colour] of [[-30, 4, 8, n1], [-36, 7, -11, n0], [34, 9, 10, n2]]) for (let i = 0; i < 8; i++) feet.push({ at: [x, y + r(), -i * 40 * r()], colour, size: 1.2, speed }); lights(kit, u, feet);
}

/** The things to find: a letter, a seed, a note of light or a lamp, by the mission. */
function thingOf(kind, colour, own) {
  const g = new THREE.Group(), m = (c) => own(new THREE.MeshBasicMaterial({ color: c })), halo = own(new THREE.SpriteMaterial({ map: own(paint(64, 64, (q) => soft(q, 32, 32, 32, '255,255,255', 1))), color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), glow = new THREE.Sprite(halo); glow.scale.setScalar(1.5);
  if (kind === 'letters') { const e = new THREE.Mesh(own(new THREE.BoxGeometry(0.5, 0.32, 0.02)), m('#f4ead6')), flap = new THREE.Mesh(own(new THREE.CircleGeometry(0.17, 3)), m('#d8c8a8')); flap.position.set(0, 0.07, 0.012); flap.rotation.z = -Math.PI / 2; g.add(e, flap); }
  else if (kind === 'seeds') { const s = new THREE.Mesh(own(new THREE.SphereGeometry(0.16, 18, 12)), m(colour)); s.scale.set(0.8, 1.15, 0.8); g.add(s); }
  else if (kind === 'notes') g.add(new THREE.Mesh(own(new THREE.OctahedronGeometry(0.2)), m(colour)));
  else { const post = new THREE.Mesh(own(new THREE.CylinderGeometry(0.03, 0.05, 1.1, 8)), m('#6d6794')), bulb = new THREE.Mesh(own(new THREE.SphereGeometry(0.11, 16, 12)), own(new THREE.MeshBasicMaterial({ color: '#444058' }))); post.position.y = -0.55; bulb.name = 'bulb'; g.add(post, bulb); glow.scale.setScalar(0.35); }
  g.add(glow); g.userData.glow = glow; return g;
}

/** visit: mission.js pickVisit. */
export function futurePlace({ calm = () => false, visit }) {
  const place = visit.place, kind = visit.mission.id, lamps = [[ELDER[0] - 1.6, 2.6, ELDER[1] - 0.4], [ELDER[0] + 1.6, 2.6, ELDER[1] - 0.4], [PORTAL[0], 1.5, PORTAL[1]]].map((at) => ({ at, colour: '#ffb468', power: 1.2, reach: 2.2 }));
  const kit = createKit({ sky: place.air.bright, soil: place.air.dark, all: 0.66, sun: { from: [-0.45, 0.6, 0.66], colour: '#c8ccee', power: 0.38 }, lamps, shadow: 0.35 }), u = air(), sky = nightSky(kit, { moon: [-0.2, 0.16] }); cloudSea(kit, u); breathe(u, sky, place.air); build(kit, u, place);
  const gate = portal(kit, place.neon[1]); kit.done(); const shade = kit.group.getObjectByName('shadow'), own = new Set(), keep = (x) => { own.add(x); return x; };
  const mark = keep(new THREE.TorusGeometry(0.55, 0.03, 6, 48).rotateX(Math.PI / 2)), things = visit.things.map((t, i) => { const o = thingOf(kind, place.neon[i % 3], keep), spot = new THREE.Mesh(mark, keep(new THREE.MeshBasicMaterial({ color: place.neon[i % 3], transparent: true, opacity: 0.8, depthWrite: false }))); spot.position.set(t.at[0], 0.02, t.at[1]); spot.name = 'spot'; kit.group.add(spot); o.position.set(t.at[0], kind === 'lamps' ? 1.15 : 1.05, t.at[1]); kit.group.add(o); return { t, o, spot, k: 0, gone: 0 }; });
  const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.32, 0.32, 6, 24, 1, true)), keep(new THREE.MeshBasicMaterial({ color: place.neon[2], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))); beam.name = 'goal'; beam.position.y = 3; kit.group.add(beam);
  let time = 0, aim = null, open = 1, wantOpen = 1;
  return {
    group: kit.group, background: place.air.dark, fog: [place.air.haze, 60, 200], light: { key: 0.86, keyTint: 0xffd8ac, front: 4.2, frontTint: 0xffd6ac, rim: 3.0, rimTint: 0xb0bcf4, room: 1 },
    /** Where the thing stands, for a mark over it. */
    where(i, out = new THREE.Vector3()) { return things[i] ? out.copy(things[i].o.position) : null; },
    /** The goal's light: [x, z], or null. */
    goal(at) { aim = at; },
    /** The portal: shut (0) or open (1), eased. */
    portal(k) { wantOpen = k; },
    /** The floor's shadow under the one walking. */
    follow(x, z) { shade.position.set(x, shade.position.y, z); },
    update(dt) {
      time += dt; if (!calm()) { u.time.value = time; gate.time.value = time; } const ease = 1 - Math.exp(-4 * dt); open += (wantOpen - open) * (1 - Math.exp(-2 * dt)); gate.open.value = open;
      for (const x of things) {
        const { t, o } = x; x.spot.visible = !t.taken; const bob = calm() ? 0 : 0.06 * Math.sin(time * 1.6 + t.at[0]); if (kind === 'lamps') { x.k += ((t.taken ? 1 : 0) - x.k) * ease; const b = o.getObjectByName('bulb'); b.material.color.set(t.taken ? '#ffe6bb' : '#444058'); o.userData.glow.scale.setScalar(0.35 + 1.4 * x.k); o.userData.glow.material.opacity = 0.45 + 0.55 * x.k; continue; }
        if (t.taken) { x.gone = Math.min(1, x.gone + dt * 1.4); o.position.y = 1.05 + 1.6 * x.gone; o.scale.setScalar(Math.max(0.001, 1 - x.gone)); o.visible = x.gone < 1; } else { o.position.y = 1.05 + bob; if (!calm()) o.rotation.y += dt * 0.9; }
      }
      beam.visible = !!aim; if (aim) { beam.position.x += (aim[0] - beam.position.x) * (1 - Math.exp(-6 * dt)); beam.position.z += (aim[1] - beam.position.z) * (1 - Math.exp(-6 * dt)); beam.material.opacity = calm() ? 0.2 : 0.16 + 0.06 * Math.sin(time * 2.5); }
    },
    dispose() { own.forEach((x) => x.dispose()); own.clear(); kit.dispose(); },
  };
}
