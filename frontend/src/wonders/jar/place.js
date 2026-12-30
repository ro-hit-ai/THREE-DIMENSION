// What one sees of the Memory Jar (docs/MEMORY_JAR.md): a table by a window at night, on it a glass jar with every kept moment in it, small and in 3D; and the inside of one of them. Metres.
import * as THREE from 'three';
import { FINISH, createKit, paint, soft } from '../../places/kit.js';
import { WIDE } from './shape.js';
import { buildMoment, reliefLook, reliefShape } from './moment.js';

export const JAR = [0, 0.8, 0.42], TALL = 0.62, FAR = [40, 1.5, 0]; // where the jar stands and how high it is; where the inside of a moment is, well away from the room
const R = 0.235, SMALL = 0.105, BIG = 0.215, GLASS = [[0.001, 0.004], [0.19, 0.004], [0.225, 0.03], [R, 0.08], [R, 0.4], [0.225, 0.455], [0.165, 0.51], [0.15, 0.53], [0.15, 0.575], [0.162, 0.585]], WOOD = '#8a5a3a', DARK = '#4b2f22';

function room(kit) {
  const wall = kit.place(new THREE.PlaneGeometry(8, 3.6, 60, 30), { at: [0, 1.8, -1.05] }); kit.bake(wall, '#4d5a78', { floor: false }); kit.mesh(wall, new THREE.MeshBasicMaterial({ vertexColors: true }), 'wall');
  const night = paint(256, 256, (g, w, h, q) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#0d1536'); f.addColorStop(0.75, '#2c3c78'); f.addColorStop(1, '#5a5590'); g.fillStyle = f; g.fillRect(0, 0, w, h); for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(235,240,255,${0.25 + 0.75 * q()})`; const s = 0.8 + 1.4 * q(); g.fillRect(q() * w, q() * h * 0.85, s, s); } soft(g, 176, 70, 60, '215,225,255', 0.45); g.fillStyle = '#f6efdb'; g.beginPath(); g.arc(176, 70, 15, 0, 7); g.fill(); g.fillStyle = '#141b38'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h - 22 - 12 * Math.sin(x / 23) - 9 * Math.sin(x / 9 + 1)); g.lineTo(w, h); g.fill(); });
  kit.sheet(new THREE.PlaneGeometry(1.7, 1.5), night, { at: [0, 1.95, -1.03], glow: 0.95, name: 'night' }); for (const [x, y, w, h] of [[-0.88, 1.95, 0.09, 1.68], [0.88, 1.95, 0.09, 1.68], [0, 2.74, 1.85, 0.09], [0, 1.95, 0.045, 1.5], [0, 1.95, 1.7, 0.045]]) kit.add(kit.box(w, h, 0.07), '#c9c2b4', { at: [x, y, -1.0] }); kit.add(kit.block(2.05, 0.06, 0.3, 0.015), '#d6cebf', { at: [0, 1.15, -0.9] });
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.62, 2.35, 30, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.045 * Math.sin(p.getX(i) * 44) * (1.1 - 0.25 * p.getY(i))); g.computeVertexNormals(); kit.add(g, '#a5505c', { at: [s * 1.25, 1.75, -0.86] }); } kit.add(kit.tube(0.018, 0.018, 3.3, 10), DARK, { at: [0, 2.94, -0.86], turn: [0, 0, Math.PI / 2] });
  kit.add(new THREE.PlaneGeometry(9, 7, 20, 20).rotateX(-Math.PI / 2), '#5d4236', { at: [0, 0, 1.5], floor: false });
  // the table, and what is on it
  kit.add(kit.turned([[0.001, JAR[1] - 0.045], [0.6, JAR[1] - 0.045], [0.625, JAR[1] - 0.03], [0.625, JAR[1] - 0.012], [0.61, JAR[1]], [0.001, JAR[1]]], 56), WOOD, { at: [0, 0, JAR[2]] }).add(kit.turned([[0.3, 0], [0.28, 0.04], [0.07, 0.09], [0.05, 0.3], [0.075, 0.5], [0.06, 0.7], [0.2, JAR[1] - 0.045]], 28), DARK, { at: [0, 0, JAR[2]] }).under(0, JAR[2], 1.1);
  kit.add(kit.block(0.24, 0.035, 0.17, 0.008), '#46607a', { at: [-0.41, JAR[1] + 0.018, 0.5], turn: [0, 0.5, 0] }).add(kit.block(0.21, 0.03, 0.15, 0.008), '#b0644c', { at: [-0.4, JAR[1] + 0.051, 0.5], turn: [0, 0.25, 0] });
  const lamp = [0.44, JAR[1], 0.36]; kit.add(kit.turned([[0.001, 0], [0.055, 0], [0.05, 0.02], [0.012, 0.03], [0.012, 0.045]], 20), '#b98d4a', { at: lamp }).add(kit.tube(0.022, 0.024, 0.09, 16), '#f3e4c4', { at: [lamp[0], lamp[1] + 0.085, lamp[2]], glow: 0.85 }).add(kit.ball(0.012, 10), '#ffcf7a', { at: [lamp[0], lamp[1] + 0.153, lamp[2]], size: [0.7, 1.7, 0.7], glow: 1.6 }).halo([lamp[0], lamp[1] + 0.15, lamp[2]], 0.6, '#ffb45c', 0.7);
}
/** Where the n-th of them floats: round about the chosen one, which is in the middle, and behind it. */
export const spot = (i) => { const a = i * 2.4 + 0.5; return [0.145 * Math.cos(a), 0.27 + 0.17 * Math.sin(a), -0.04 - 0.02 * (i % 3)]; };

export function jarPlace({ calm = () => false } = {}) {
  const kit = createKit({ sky: '#55618c', soil: '#4a3a38', all: 0.42, lamps: [{ at: [0, 1.15, 0.75], colour: '#ffc884', power: 1.15, reach: 1.1 }, { at: [0.45, 1.1, 0.45], colour: '#ffb060', power: 0.8, reach: 0.8 }], shadow: 0.2 }); room(kit); kit.done(); const night = '#0d1020', inside = new THREE.Color('#030308');
  const jar = new THREE.Group(); jar.position.set(...JAR); jar.name = 'jar'; kit.group.add(jar); const glow = kit.keep(paint(64, 64, (g) => soft(g, 32, 32, 32, '255,255,255', 1)));
  const shell = kit.keep(new THREE.LatheGeometry(GLASS.map(([x, y]) => new THREE.Vector2(x, y)), 64)), shine = kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { warm: { value: 0 } }, vertexShader: 'varying vec3 n, v, p; void main() { p = position; vec4 w = modelViewMatrix * vec4(position, 1.0); v = -normalize(w.xyz); n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * w; }',
    fragmentShader: `uniform float warm; varying vec3 n, v, p; void main() { float f = 1.0 - abs(dot(normalize(n), normalize(v))), rim = pow(f, 3.0), a = atan(p.x, p.z); float line = smoothstep(0.07, 0.0, abs(a + 0.75)) * smoothstep(0.06, 0.13, p.y) * smoothstep(0.45, 0.36, p.y) + 0.5 * smoothstep(0.03, 0.0, abs(a + 0.58)) * smoothstep(0.1, 0.16, p.y) * smoothstep(0.42, 0.34, p.y); if (!gl_FrontFacing) line = 0.0; vec3 c = mix(vec3(0.62, 0.74, 0.95), vec3(1.0, 0.8, 0.5), 0.35 + 0.4 * warm); gl_FragColor = vec4(c, 0.035 + 0.55 * rim + 0.42 * line); ${FINISH} }` })), glass = new THREE.Mesh(shell, shine); glass.name = 'glass'; glass.renderOrder = 6; jar.add(glass);
  { const g = kit.turned([[0.001, 0.545], [0.142, 0.545], [0.148, 0.6], [0.144, 0.625], [0.001, 0.625]], 32); const c = new THREE.Mesh(kit.keep(g), kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true }))); kit.place(g, { at: JAR }); kit.bake(g, '#b98a5c', { floor: false }); kit.place(g, { at: JAR.map((x) => -x) }); c.name = 'cork'; jar.add(c); }
  const light = new THREE.Sprite(kit.keep(new THREE.SpriteMaterial({ map: glow, color: '#ffbe6a', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }))); light.scale.set(0.8, 0.95, 1); light.position.y = 0.27; light.renderOrder = 1; jar.add(light);
  const small = new Map(); let chosen = null, time = 0, tilt = 0, moment = null, deep = 0; const v = new THREE.Vector3();
  function mini(t) {
    const g = new THREE.Group(), person = new THREE.Mesh(reliefShape(t.m, 1, 4), reliefLook(t, 0.12)), disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ map: t.back, toneMapped: false, color: '#c8c8c8', transparent: true /* after its halo, which would cut through it */ })), ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.018, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffd48a', transparent: true })), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffc873', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    const uv = disc.geometry.attributes.uv, p = disc.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (p.getX(i) / 0.62) * 0.5, 0.5 + (p.getY(i) / 0.62) * 0.5 * WIDE); disc.position.z = ring.position.z = -0.16; person.position.set(0, 0.02, -0.12); halo.scale.setScalar(2); halo.position.z = -0.2; person.renderOrder = 4; disc.renderOrder = ring.renderOrder = 3; halo.renderOrder = 2; g.add(halo, disc, ring, person); g.scale.setScalar(0.001); jar.add(g);
    return { t, g, person, ring, halo, size: 0.001, at: new THREE.Vector3(), dispose() { for (const x of [person, disc, ring]) { x.geometry.dispose(); x.material.dispose(); } halo.material.dispose(); t.dispose(); g.removeFromParent(); } };
  }
  const place = {
    group: kit.group, background: night, fog: [night, 14, 50], light: { key: 0.7, keyTint: 0xbfcaff, front: 2.1, frontTint: 0xffcf98, rim: 1.7, rimTint: 0x93a8f0, room: 0.6 },
    /** What is in the jar: of readMoment (small), the oldest first. Those that stay keep where they are. */
    fill(list) { const ids = new Set(list.map((t) => t.m.id)); for (const [id, s] of small) if (!ids.has(id)) { s.dispose(); small.delete(id); } list.forEach((t, i) => { let s = small.get(t.m.id); if (!s) { small.set(t.m.id, (s = mini(t))); s.at.set(0, 0.6, 0); } s.i = i; }); },
    has: (id) => small.has(id), choose(id) { chosen = id; }, /** The jar is shaken. */ rattle() { tilt = 1; },
    /** Where a moment is on the way through the jar, for the finger. */
    where(id) { const s = small.get(id); return s ? s.g.getWorldPosition(v) : null; },
    /** Into one of them (t: of readMoment), or out again (null). */
    enter(t) { moment?.dispose(); moment = null; jar.visible = !t; for (const o of kit.group.children) o.visible = !t; if (t) { moment = buildMoment(t); moment.group.position.set(...FAR); kit.group.add(moment.group); } }, get moment() { return moment; }, get inside() { return inside; },
    /** 0: before the jar, 1: the eye is at the glass */ dive(k) { deep = k; },
    update(dt) {
      time += dt; if (moment) { const d = typeof innerHeight === 'number' ? innerHeight * Math.min(2, devicePixelRatio || 1) : 800; moment.update(calm() ? 0 : time, d); return; } const all = small.size, still = calm(), quick = 1 - Math.exp(-(still ? 12 : 4.5) * dt); tilt = Math.max(0, tilt - dt * 1.1); jar.rotation.z = still ? 0 : 0.09 * tilt * Math.sin(time * 30); shine.uniforms.warm.value = Math.min(1, all / 6); light.material.opacity = (all ? 0.32 + 0.02 * Math.min(12, all) : 0.12) + (still ? 0 : 0.03 * Math.sin(time * 1.3));
      for (const [id, s] of small) { const is = id === chosen, [x, y, z] = is ? [0, 0.27, 0.1] : spot(s.i), bob = still ? 0 : 0.008 * Math.sin(time * 0.9 + s.i * 2.1); v.set(x, y + bob, z); if (tilt > 0 && !still) v.add(new THREE.Vector3(0.05 * Math.sin(time * 23 + s.i * 3), 0.05 * Math.sin(time * 19 + s.i * 5), 0.03 * Math.sin(time * 21 + s.i)).multiplyScalar(tilt)); s.at.lerp(v, quick); s.g.position.copy(s.at); const size = is ? BIG * (1 + 0.5 * deep) : SMALL * (chosen ? 0.86 : 1); s.size += (size - s.size) * quick; s.g.scale.setScalar(s.size); s.g.rotation.y = still ? 0 : (is ? 0.28 : 0.5) * Math.sin(time * 0.55 + s.i * 1.7); s.halo.material.opacity = is ? 0.6 : 0.28; s.ring.material.color.set(is ? '#ffe2a6' : '#c99a58'); s.person.material.uniforms.lit.value = is ? 1 : 0.8; for (const o of s.g.children) o.renderOrder = (is ? 10 : 0) + ({ Sprite: 1 }[o.type] ?? (o === s.person ? 4 : 3)); }
      glass.renderOrder = 20;
    },
    dispose() { moment?.dispose(); for (const s of small.values()) s.dispose(); small.clear(); kit.dispose(); },
  };
  place.update(0.001); return place;
}
