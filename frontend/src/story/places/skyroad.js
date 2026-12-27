// The road through the sky (docs/STORY.md): Zoya's car from behind, clouds below, the towers of 2090 far and near. `crossing`: it glides along by itself; `flight`: fly() says where it is.
// The car is moved in the place, the page takes the camera along (index.js), and the city slides past: only the depth, not the place, runs with the way. x to the right, y up, ahead is -z.
import * as THREE from 'three';
import { createKit, seeded } from '../../places/kit.js';
import { tiltOf } from '../flight.js';
import { createFlyer } from './flyer.js';
import { AIR, CLOUDS, LOOP, air, banks, breathe, cloudSea, lights, nightSky, townKit } from './heights.js';

const SLOW = 6; // metres a second while nobody flies
const GOLD = '#ffc05a', SPARKS = 3, TAILS = 5, BURST = 16;
const WALLS = ['#2b3049', '#3a2f45', '#26304a', '#3f3648'];

/** The towers. near: only on the way between them. */
function city(kit, u) {
  const r = seeded(61), far = townKit(), near = townKit(), beacons = [], feet = [];
  const tower = (to, x, z, top, w, kind, k) => {
    const colour = WALLS[k % 4], turn = 0.6 * (r() - 0.5), y0 = CLOUDS - 16, tall = top - y0, row = (t, a, b = a) => [y0 + tall * t, w * a, w * 0.62 * b, turn + (kind === 1 ? 0.7 * t : 0)];
    to.leaf(x, z, kind === 0 ? [row(0, 1.15), row(0.35, 1.08), row(0.62, 0.94), row(0.82, 0.72), row(0.94, 0.42), row(1, 0.06)] : [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1].map((t) => row(t, 1.05 - 0.38 * t)), colour, Math.floor(r() * 9) / 9);
    if (kind === 1) { const g = new THREE.CylinderGeometry(w * 0.7, w * 0.7, 0.4, 20); g.scale(1, 1, 0.66).rotateY(-turn - 0.7).translate(x, top, 0); to.add(g, colour, z); }
    if (kind === 2) { const a = kit.tube(w * 1.02, w * 0.8, 1.5, 24); a.translate(x, top - tall * 0.13, 0); to.add(a, colour, z); const rim = new THREE.TorusGeometry(w * 1.03, 0.07, 5, 32).rotateX(Math.PI / 2); rim.translate(x, top - tall * 0.13 + 0.55, 0); to.add(rim, '#ffc684', z, { glow: 1.1 }); }
    for (const s of [-1, 1]) feet.push([x + s * w * 0.8, CLOUDS + 1.5 + 2 * r(), z + w * 0.8, w * (0.9 + 0.4 * r())]);
    if (k % 3 === 0) { const g = kit.tube(0.05, 0.16, 7, 6); g.translate(x, top + 3, 0); to.add(g, '#57536e', z); beacons.push({ at: [x, top + 6.6, z], colour: '#ff5a48', size: 1.6 }); }
  };
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, z = -(i + 0.5 * r()) * (LOOP / 22); tower(far, s * (24 + 80 * r() ** 1.5), z, -4 + 34 * r(), 6 + 5 * r(), i % 3, i); }
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, z = -(i + 0.3 * r()) * (LOOP / 12); tower(near, s * (15.5 + 4 * r()), z, 12 + 22 * r(), 4.2 + 1.6 * r(), (i + 1) % 3, i + 1); }
  for (const [z, y, bend] of [[-100, 9.5, 2.2], [-265, 12, -1.5]]) { // two foot bridges over the way
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => { const t = i / 3 - 1; return new THREE.Vector3(t * 21, y + bend * (1 - t * t), 0); })), g = new THREE.TubeGeometry(line, 24, 0.75, 8); g.scale(1, 1, 1.5); near.add(g, '#3b3f5c', z);
    const under = new THREE.TubeGeometry(line, 24, 0.05, 4); under.translate(0, -0.72, 1.0); near.add(under, '#ffc684', z, { glow: 1.1 });
  }
  return { far: far.mesh(kit, u, 'towers'), near: near.mesh(kit, u, 'near towers'), beacons, feet };
}

function rainfall(kit, u) {
  const n = 420, r = seeded(8), at = [], end = []; for (let i = 0; i < n; i++) { const p = [r(), r(), r()]; at.push(...p, ...p); end.push(0, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('end', new THREE.Float32BufferAttribute(end, 1));
  const eye = { value: new THREE.Vector2() }, fall = { value: 0 }, much = { value: 0 }, o = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { fall, much, gone: u.gone, eye },
    vertexShader: `attribute float end; uniform float fall, gone; uniform vec2 eye; varying float a;
      void main() { vec3 p = vec3(mod(position.x * 18.0 - eye.x, 18.0) - 9.0 + eye.x, mod(position.y * 14.0 - fall * (0.85 + 0.3 * position.x) - eye.y, 14.0) - 4.5 + eye.y, mod(position.z * 26.0 + gone * 0.6, 26.0) - 21.0); p += end * vec3(0.03, 0.42, -0.24);
        vec4 v = modelViewMatrix * vec4(p, 1.0); a = (0.06 + 0.2 * smoothstep(24.0, 6.0, -v.z)) * smoothstep(1.2, 3.5, -v.z) * (1.0 - end); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform float much; varying float a; void main() { gl_FragColor = vec4(0.62, 0.7, 0.88, a * much); }',
  })); o.name = 'rain'; o.frustumCulled = false; o.renderOrder = 15; kit.keep(g, o.material); kit.group.add(o); return { mesh: o, fall, much, eye };
}

export function skyroad({ calm = () => false } = {}) {
  const kit = createKit({ sky: '#8c98cc', soil: '#2c2a44' }), u = air(), sky = nightSky(kit), sea = cloudSea(kit, u), town = city(kit, u), r = seeded(17);
  banks(kit, u, [...town.feet, ...Array.from({ length: 16 }, (_, i) => { const s = i % 2 ? 1 : -1; return [s * (13 + 55 * r()), CLOUDS + 3 + 5 * r(), -(i + r()) * (LOOP / 16), 6 + 8 * r()]; })].sort((a, b) => a[2] - b[2]));
  const lanes = []; for (const [x, y, speed, count, colour] of [[-46, -1, 9, 9, '#ffd9a8'], [-49, 1.5, -13, 8, '#ff6a58'], [52, 7, 11, 9, '#ffd9a8'], [56, 9.5, -12, 7, '#ff6a58']]) for (let i = 0; i < count; i++) lanes.push({ at: [x + 3 * r(), y + 0.8 * r(), -(i + 0.7 * r()) * (LOOP / count)], colour, size: 1.5, speed }); // other cars, far off
  lights(kit, u, [...town.beacons, ...lanes]);
  const loose = [...Array.from({ length: SPARKS }, () => [{ colour: GOLD, size: 3.3, ring: 1 }, { colour: '#ffd48a', size: 1.7 }, ...Array.from({ length: TAILS }, (_, i) => ({ colour: GOLD, size: 0.46 - 0.05 * i }))]).flat(), ...Array.from({ length: BURST }, (_, i) => ({ colour: GOLD, size: 0.3 + 0.03 * (i % 5) })), ...[9, 6.5, 5, 3.6, 2.4].map((size) => ({ colour: '#ffb648', size }))];
  const gold = lights(kit, u, loose, { loose: true, name: 'gold' }), first = SPARKS * (2 + TAILS), runner = first + BURST, rain = rainfall(kit, u);
  kit.done(); { const shade = kit.group.getObjectByName('shadow'); shade.geometry.dispose(); shade.material.dispose(); kit.group.remove(shade); } // nothing to stand on
  const flyer = createFlyer(), car = new THREE.Group(); car.name = 'car'; car.add(flyer.group); kit.group.add(car);

  let time = 0, scene = 'crossing', storm = 0, wantStorm = 0, caught = 0, glow = 0, burst = 9, flown = 9, bolt = 4, last = 0; const near = { x: 0, y: 0, lean: 0, rise: 0 }, from = [0, 0, 0];
  breathe(u, sky, AIR.clear); town.near.visible = false; rain.mesh.visible = false;
  /** Where the car is and how it leans: as the page has it for the two in it. */
  const TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), tilt = new THREE.Euler();
  function stand() { car.position.set(near.x, near.y, 0); car.quaternion.setFromEuler(tilt.set(...tiltOf(near))).multiply(TURN); flyer.steer(-0.5 * near.lean); rain.eye.value.set(near.x, near.y); }
  const place = {
    group: kit.group, background: '#10142a', fog: ['#42385c', 60, 200], light: { key: 0.8, keyTint: 0xc4d0ff, front: 4.2, frontTint: 0xffd9b4, rim: 3.0, rimTint: 0xb4c4ff, room: 1 },
    /** Of the seats over the car's floor, for avatar.setSit; the driver, `me`, is on the right and has the wheel in the hands: setSit(sit, -0.5 * lean). */
    sit: flyer.sit, flyer,
    spots: { eye: [0, 2.35, 7.0], at: [0, 0.55, -3], me: [0, 0, 0], them: [0, 0, 0], seats: { me: [-flyer.seats[0].x, flyer.floor, -flyer.seats[0].z, Math.PI], them: [-flyer.seats[1].x, flyer.floor, -flyer.seats[1].z, Math.PI] } },
    when(name, picks = {}) {
      scene = name; caught = 0; flown = 9; wantStorm = name === 'flight' && picks.way === 'storm' ? 1 : 0; town.near.visible = name === 'flight' && picks.way === 'towers'; time = name === 'crossing' ? 0 : time; if (name === 'crossing') storm = 0;
      for (let i = 0; i < loose.length; i++) gold.set(i, 0, 0, 0, 0);
    },
    lit() { caught++; burst = 0; from[0] = car.position.x; from[1] = car.position.y + 0.8; },
    fly(at, ahead = []) {
      flown = 0; const s = Number.isFinite(at?.s) ? at.s : 0; u.gone.value = (s + 1000 * LOOP) % LOOP; Object.assign(near, { x: at.x || 0, y: at.y || 0, lean: at.lean || 0, rise: at.rise || 0 });
      for (let i = 0; i < SPARKS; i++) {
        const p = ahead[i], o = i * (2 + TAILS), k = p ? [1, 0.6, 0.35][i] * Math.min(1, 1 + (s + 125 - p.s) / 25) : 0, far = p ? p.s - s : 0, x = p ? p.x : 0, y = p ? p.y + 0.8 : 0; // the car's middle is 0.8 over its keel
        gold.set(o, x, y, -far, k * 0.6); gold.set(o + 1, x, y, -far, k);
        for (let t = 0; t < TAILS; t++) { const a = (calm() ? 0 : time * 0.9) + t * 1.2566; gold.set(o + 2 + t, x + 0.55 * Math.cos(a), y + 0.55 * Math.sin(a), -far, k * 0.8); }
      }
    },
    update(dt) {
      time += dt; flown += dt; burst += dt; if (!calm()) u.time.value = time;
      if (flown > 0.4) { u.gone.value = (u.gone.value + dt * (calm() ? SLOW * 0.4 : SLOW)) % LOOP; const k = 1 - Math.exp(-1.5 * dt); for (const n of ['x', 'y', 'lean', 'rise']) near[n] -= near[n] * k; }
      storm += (wantStorm - storm) * (1 - Math.exp(-0.9 * dt)); if (Math.abs(wantStorm - storm) < 0.002) storm = wantStorm; if (last !== storm) { last = storm; breathe(u, sky, AIR.clear, AIR.storm, storm); flyer.night(1 - 0.45 * storm); }
      rain.mesh.visible = storm > 0.05; rain.much.value = storm * (calm() ? 0.6 : 1); rain.fall.value = (rain.fall.value + dt * (calm() ? 3 : 15)) % 1400;
      // lightning far off behind the clouds: it swells and fades for seconds, and never flashes
      bolt += dt; if (bolt > 11) bolt = 0; u.flash.value = storm * (calm() ? 0.12 : 0.85 * Math.sin(Math.PI * Math.min(1, bolt / 3.4)) ** 2);
      glow += (Math.min(1, caught / 8) + 0.7 * Math.max(0, 1 - burst / 1.2) - glow) * (1 - Math.exp(-5 * dt)); flyer.warm(glow); stand();
      for (let i = 0; i < BURST; i++) { const t = burst / (calm() ? 1.8 : 1.1), a = i * 2.4, d = 0.4 + 1.5 * t * (0.6 + 0.4 * ((i * 7) % 5) / 4); gold.set(first + i, from[0] + d * Math.cos(a), from[1] + 0.6 * d * Math.sin(a), 0.5 + 3.0 * t, t < 1 ? (1 - t) ** 1.5 : 0); }
      // something golden runs along the edge of a cloud, and is gone
      const run = (time % 15) - 3.5, on = scene === 'crossing' && run > 0 && run < 5;
      for (let i = 0; i < 5; i++) { const t = (run - 0.09 * i) / 5, x = -26 + 40 * t, hop = Math.abs(Math.sin(t * 27)) * 1.5 * (calm() ? 0 : 1); gold.set(runner + i, x, CLOUDS + 10.5 + 3 * Math.sin(t * 3) + hop, -105 - 20 * t, on && t > 0 ? Math.min(1, t * 6, (1 - t) * 5) * 0.95 : 0); }
    },
    dispose() { flyer.dispose(); kit.dispose(); },
  };
  void sea; place.update(0.001); return place;
}
