// What one sees of the Gravity Ring (docs/GRAVITY_RING.md): a great ring that floats over the clouds at night, with its walls, lamps and bars, and what falls in it. The rules are in fall.js. Metres; the ring's middle is at [0, MIDDLE, 0].
import * as THREE from 'three';
import { createKit, paint, soft } from '../../places/kit.js';
import { AIR, air, breathe, cloudSea, nightSky } from '../../story/places/heights.js';
import { createFlyer } from '../../story/places/flyer.js';
import { CAR, R, cageOf, onRing, rad } from './fall.js';

export const MIDDLE = 0.95;
const DEEP = 0.5, BAND = 0.13, LIGHT = { sky: '#8088c0', soil: '#46365c', all: 0.62, sun: { from: [-0.45, 0.6, 0.66], colour: '#ffdcae', power: 0.62 }, shadow: 0.3 }, STONE = '#6a5f93', EDGE = '#ffc572', DARK = '#3a3556';

/** A piece of the ring from one angle to another (degrees). */
function band(a, b) {
  const s = new THREE.Shape(); s.absarc(0, 0, R + BAND, rad(a), rad(b), false); s.absarc(0, 0, R, rad(b), rad(a), true);
  return new THREE.ExtrudeGeometry(s, { depth: DEEP, bevelEnabled: false, curveSegments: Math.max(6, Math.round((b - a) / 3)) }).translate(0, 0, -DEEP / 2);
}
/** What of the ring is left beside its holes: [from, to] in degrees. */
export function piecesOf(gaps = []) {
  if (!gaps.length) return [[0, 360]]; const g = [...gaps].sort((a, b) => a[0] - b[0]); return g.map(([d, half], i) => { const next = g[(i + 1) % g.length]; let to = next[0] - next[1]; const from = d + half; while (to <= from) to += 360; return [from, to]; });
}

export function ringPlace({ calm = () => false } = {}) {
  const kit = createKit(LIGHT), u = air(), sky = nightSky(kit, { moon: [0.2, 0.2] }), drift = u.sea = { value: 40 }; cloudSea(kit, u); breathe(u, sky, AIR.clear);
  kit.add(new THREE.CylinderGeometry(0.3, 0.26, 0.05, 40), STONE, { at: [0, -0.026, 0], floor: false }).add(new THREE.TorusGeometry(0.3, 0.008, 8, 48).rotateX(Math.PI / 2), EDGE, { at: [0, -0.004, 0], glow: 1 }); kit.done(); // what one stands on
  const halo = kit.keep(paint(64, 64, (g) => soft(g, 32, 32, 32, '255,255,255', 1))), own = new Set(), keep = (x) => { own.add(x); return x; };
  const shine = (colour, size) => { const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: halo, color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); s.scale.setScalar(size); return s; };
  const ball = kit.keep(new THREE.SphereGeometry(0.075, 24, 16)), glass = kit.keep(new THREE.SphereGeometry(0.12, 28, 18)), clear = kit.keep(new THREE.MeshBasicMaterial({ color: '#8fa0dc', transparent: true, opacity: 0.22, depthWrite: false })), white = kit.keep(new THREE.MeshBasicMaterial({ color: '#fff1cf' })), bar = kit.keep(new THREE.MeshBasicMaterial({ color: '#c49a5c' }));
  let room = null, now = null, time = 0; const flyer = createFlyer(); flyer.night(1); flyer.warm(1); flyer.group.traverse((x) => { if (x.material?.color && !x.material.transparent) x.material.color.multiplyScalar(2.6); }); // so small a car is seen by its paint

  /** Builds a room; f: its createFall. */
  function build(data, f) {
    clear_(); const g = createKit(LIGHT), O = { floor: false }; g.group.position.y = MIDDLE; kit.group.add(g.group);
    for (const [a, b] of piecesOf(data.gaps)) { g.add(band(a, b), STONE, O); for (const z of [-1, 1]) g.add(new THREE.TorusGeometry(R + 0.012, 0.012, 8, Math.max(12, Math.round((b - a) / 3)), rad(b - a)), EDGE, { at: [0, 0, (z * DEEP) / 2], turn: [0, 0, rad(a)], glow: 1 }); }
    for (const [d, long] of data.fins ?? []) { const [x, y] = onRing(d, R - long / 2); g.add(new THREE.BoxGeometry(long, 0.07, DEEP * 0.92), STONE, { at: [x, y, 0], turn: [0, 0, rad(d)], ...O }).add(new THREE.BoxGeometry(0.02, 0.075, DEEP * 0.94), EDGE, { at: [...onRing(d, R - long), 0], turn: [0, 0, rad(d)], glow: 1 }); }
    for (const l of f.lamps) g.add(new THREE.CylinderGeometry(0.075, 0.1, 0.06, 24), '#c79a58', { at: [...onRing(l.deg, R - 0.03), 0], turn: [0, 0, rad(l.deg) + Math.PI / 2], ...O });
    g.done(); for (const o of g.group.children) if (o.name === 'shadow') o.visible = false;
    const things = f.things.map((t) => { const o = new THREE.Group(); if (t.kind === 'spark') { o.add(new THREE.Mesh(ball, white), shine('#ffb24e', 0.62)); } else { const turnIt = new THREE.Group(); flyer.group.scale.setScalar((2.7 * CAR) / 5.2); flyer.group.position.y = -CAR * 0.8; turnIt.add(flyer.group); o.add(turnIt); o.userData.inner = turnIt; } o.position.set(t.x, t.y, 0); g.group.add(o); return { t, o, turn: 0, side: 1, dim: 1 }; });
    const lamps = f.lamps.map((l) => { const o = new THREE.Group(), s = shine('#ffb24e', 1.5), rim = shine('#93a6ff', 0.5); o.add(new THREE.Mesh(glass, clear), s, rim); o.position.set(...l.at, 0); g.group.add(o); return { l, s, rim, ball: o.children[0], k: 0 }; });
    const cages = f.lamps.filter((l) => l.caged).map((l) => { const o = new THREE.Group(); for (const [[ax, ay], [bx, by]] of cageOf(l.deg)) for (let i = 0; i < 4; i++) { const long = Math.hypot(bx - ax, by - ay), m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.011, 0.011, long, 8)), bar); m.position.set((ax + bx) / 2, (ay + by) / 2, (i - 1.5) * 0.12); m.rotation.z = Math.atan2(by - ay, bx - ax) - Math.PI / 2; o.add(m); } g.group.add(o); return { o, l, k: 0 }; });
    let plate = null; if (f.plate) { const m = keep(new THREE.MeshBasicMaterial({ color: '#8f7bff' })), b = new THREE.Mesh(keep(new THREE.BoxGeometry(0.05, 0.5, DEEP * 0.8)), m), s = shine('#8f7bff', 0.9); const o = new THREE.Group(); o.add(b, s); o.position.set(...onRing(f.plate.deg, R - 0.02), 0); o.rotation.z = rad(f.plate.deg); g.group.add(o); plate = { o, m, s, b }; }
    room = { g, things, lamps, cages, plate }; now = f;
  }
  function clear_() { flyer.group.removeFromParent(); room?.g.dispose(); room = null; own.forEach((x) => x.dispose()); own.clear(); now = null; }

  return {
    group: kit.group, background: '#10142a', fog: ['#42385c', 60, 200], light: { key: 0.95, keyTint: 0xffdcb4, front: 4.6, frontTint: 0xffdcb4, rim: 3.2, rimTint: 0xa9b4ff, room: 1 }, build,
    update(dt) {
      time += dt; if (!calm()) { u.time.value += dt; drift.value += dt * 0.3; } if (!room) return; const f = now, ease = (k) => 1 - Math.exp(-k * dt), want = Math.atan2(f.down[0], -f.down[1]);
      for (const x of room.things) {
        const { t, o } = x; o.visible = !t.gone; if (t.lit !== null) { const l = f.lamps[t.lit].at; o.position.x += (l[0] - o.position.x) * ease(12); o.position.y += (l[1] - o.position.y) * ease(12); } else o.position.set(t.x, t.y, 0);
        if (t.kind === 'car') { x.turn += Math.atan2(Math.sin(want - x.turn), Math.cos(want - x.turn)) * ease(5); o.rotation.z = x.turn; const v = t.vx * Math.cos(x.turn) + t.vy * Math.sin(x.turn); if (Math.abs(v) > 0.25) x.side = Math.sign(v); const inner = o.userData.inner; inner.rotation.y += ((x.side * Math.PI) / 2 - inner.rotation.y) * ease(6); }
      }
      for (const x of room.lamps) { x.k += ((x.l.lit ? 1 : 0) - x.k) * ease(3); x.ball.visible = x.k < 0.5; x.s.material.opacity = x.k * (calm() ? 0.95 : 0.9 + 0.07 * Math.sin(time * 2)); x.rim.material.opacity = (1 - x.k) * (calm() ? 0.5 : 0.42 + 0.2 * Math.sin(time * 2.4)); }
      for (const c of room.cages) { c.k += ((f.plate?.down ? 1 : 0) - c.k) * ease(3); c.o.visible = c.k < 0.98; c.o.position.z = -0.8 * c.k; c.o.scale.setScalar(1 - 0.15 * c.k); }
      if (room.plate) { const on = f.plate.down; room.plate.m.color.set(on ? '#ffc572' : '#8f7bff'); room.plate.s.material.color.set(on ? '#ffb24e' : '#8f7bff'); room.plate.s.material.opacity = on ? 0.35 : 0.6; room.plate.b.position.x = on ? 0.025 : 0; }
    },
    dispose() { clear_(); flyer.dispose(); kit.dispose(); },
  };
}
