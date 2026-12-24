// The stage: a concert in the evening. A screen that moves with the show, lamps swinging on the truss, loudspeakers, a drum kit, and in front, when the
// view turns round, the crowd with its phones.
import * as THREE from 'three';
import { FINISH, createKit, dome, fade, grain, paint, seeded, soft, strip } from './kit.js';

const BACK = -4.9, SCREEN = [8.2, 3.6]; // the screen: wide, high
const LAMPS = [['#ff3fae', -4, -2.6], ['#4bc8ff', -2.4, -3.4], ['#8a5bff', -0.8, -3.4], ['#ff6a4d', 0.8, -3.4], ['#4bc8ff', 2.4, -3.4], ['#ff3fae', 4, -2.6]]; // on the truss: colour, x, z

function deck(g, w, h, r) { // black stage boards, worn, with marks of tape
  g.fillStyle = '#393748'; g.fillRect(0, 0, w, h); const n = 6;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = w / n; g.fillStyle = `rgba(255,255,255,${0.02 + 0.045 * r()})`; g.fillRect(i * d, j * d, d, d); g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3; g.strokeRect(i * d, j * d, d, d); }
  for (let i = 0; i < 130; i++) { g.strokeStyle = `rgba(255,255,255,${0.02 + 0.05 * r()})`; g.lineWidth = 1 + r(); const x = r() * w, y = r() * h, a = r() * 7, l = 20 + 90 * r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * Math.cos(a), y + l * Math.sin(a)); g.stroke(); }
  grain(g, w, h, r, 9000, 0.2, 0.06, 2);
}
const SHOW = `uniform float time; varying vec2 at;
  vec3 show(vec2 p) { // p: from 0 to 1 across and up; slow bands of light, rays from the middle, and bars like music along the bottom
    vec3 pink = vec3(1.0, 0.09, 0.42), blue = vec3(0.06, 0.38, 1.0), violet = vec3(0.24, 0.05, 0.72);
    vec2 q = (p - vec2(0.5, 0.52)) * vec2(2.28, 1.0); float d = length(q), a = atan(q.y, q.x);
    vec3 c = mix(violet, blue, 0.5 + 0.5 * sin(p.x * 3.0 + time * 0.35 + 1.4 * sin(p.y * 2.6 - time * 0.22)));
    c = mix(c, pink, 0.5 + 0.5 * sin(p.x * 2.1 - time * 0.27 + p.y * 3.3));
    c *= 0.34 + 0.5 * pow(0.5 + 0.5 * cos(a * 14.0 + time * 0.28), 3.0) * smoothstep(0.1, 0.5, d);
    c += vec3(1.0, 0.72, 0.9) * 0.6 * smoothstep(0.03, 0.0, abs(d - 0.36 - 0.012 * sin(time * 2.1))) + mix(pink, vec3(1.0, 0.8, 0.9), 0.5) * 0.35 * smoothstep(0.42, 0.0, d);
    float n = floor(p.x * 48.0), beat = 0.10 + 0.17 * pow(abs(sin(n * 1.7 + time * (1.1 + 0.4 * sin(n)))), 2.0) * (0.6 + 0.4 * sin(time * 3.9 + n * 0.3));
    c += mix(blue, pink, p.x) * 1.35 * step(p.y, beat) * step(0.18, fract(p.x * 48.0)) * step(0.25, fract(p.y * 34.0));
    return c;
  }`;

export function concert({ calm = () => false } = {}) {
  const lamps = [...LAMPS.map(([c, x, z]) => ({ at: [x, 3.7, z], colour: c, power: 0.75, reach: 1.6 })), { at: [-2.6, 2, BACK + 0.5], colour: '#7a4dff', power: 1, reach: 1.6 }, { at: [0, 2, BACK + 0.5], colour: '#ff3a9c', power: 0.9, reach: 1.6 }, { at: [2.6, 2, BACK + 0.5], colour: '#3f8dff', power: 1, reach: 1.6 }, { at: [0, 4.4, 1.4], colour: '#fff0dc', power: 1.1, reach: 2 }];
  const kit = createKit({ sky: '#5a5890', soil: '#3a3560', all: 0.3, lamps, shadow: 0.5 }), r = seeded(31);
  dome(kit, paint(2048, 1024, (g, w, h, q) => { // a dark hall: haze in the colours of the lamps, tiny lights high up
    g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#06060f'], [0.42, '#120e26'], [0.52, '#241640'], [1, '#0a0814']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) soft(g, q() * w, h * (0.36 + 0.16 * q()), 120 + 180 * q(), ['120,50,190', '40,80,190', '190,40,120'][i % 3], 0.16);
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(255,240,215,${0.15 + 0.5 * q()})`; g.beginPath(); g.arc(q() * w, h * (0.3 + 0.17 * q()), 1.1 + 1.2 * q(), 0, 7); g.fill(); }
  }), 40);

  const floor = new THREE.PlaneGeometry(12, 9, 60, 45).rotateX(-Math.PI / 2).translate(0, 0, -0.7);
  for (let i = 0, a = floor.attributes; i < a.position.count; i++) a.uv.setXY(i, a.position.getX(i) / 6, a.position.getZ(i) / 6);
  kit.sheet(floor, paint(1024, 1024, deck, { repeat: [1, 1] }), { name: 'floor' }).renderOrder = 5;
  kit.add(kit.box(12, 1.2, 0.1), '#15141f', { at: [0, -0.6, 3.78], floor: false }).add(kit.box(12, 0.03, 0.06), '#ff4fae', { at: [0, 0.0, 3.82], glow: 1.4 });

  // the screen and its light on the polished floor
  const time = { value: 0 }, screen = kit.mesh(new THREE.PlaneGeometry(...SCREEN), new THREE.ShaderMaterial({
    uniforms: { time }, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${SHOW} void main() { gl_FragColor = vec4(show(at), 1.0); ${FINISH} }`,
  }), 'screen'); screen.position.set(0, 0.55 + SCREEN[1] / 2, BACK);
  const shine = kit.mesh(new THREE.PlaneGeometry(SCREEN[0], 3.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${SHOW} void main() { vec3 c = vec3(0.0); for (int i = 0; i < 2; i++) c += show(vec2(at.x + (float(i) - 0.5) * 0.02, (1.0 - at.y) * 0.55 + 0.04 * float(i))); gl_FragColor = vec4(c * 0.5 * 0.34 * pow(at.y, 1.6) * smoothstep(0.0, 0.06, at.x) * smoothstep(1.0, 0.94, at.x), 1.0); ${FINISH} }`,
  }), 'shine'); shine.position.set(0, 0.006, BACK + 1.7); shine.renderOrder = -3;
  for (const [w, h, x, y] of [[SCREEN[0] + 0.2, 0.1, 0, 0.5], [SCREEN[0] + 0.2, 0.1, 0, 0.6 + SCREEN[1]], [0.1, SCREEN[1] + 0.2, -SCREEN[0] / 2 - 0.05, 0.55 + SCREEN[1] / 2], [0.1, SCREEN[1] + 0.2, SCREEN[0] / 2 + 0.05, 0.55 + SCREEN[1] / 2]]) kit.add(kit.box(w, h, 0.14), '#1a1a24', { at: [x, y, BACK] });
  kit.add(kit.box(12, 0.5, 0.2), '#17161f', { at: [0, 0.25, BACK - 0.02] });

  // the truss: four tubes with struts, across the top and down both sides
  const truss = (a, b) => { const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), long = dir.length(), n = Math.round(long / 0.42), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q), inside = { at: a, turn: [e.x, e.y, e.z] }, s = 0.14;
    for (const [x, z] of [[-s, -s], [s, -s], [s, s], [-s, s]]) kit.add(kit.tube(0.022, 0.022, long, 6), '#9a9db0', { at: [x, long / 2, z], inside });
    for (let i = 0; i < n; i++) { const y = ((i + 0.5) * long) / n, lean = Math.atan2(2 * s, long / n) * (i % 2 ? 1 : -1), l = Math.hypot(2 * s, long / n); for (const d of [-s, s]) kit.add(kit.tube(0.011, 0.011, l, 4), '#83869a', { at: [0, y, d], turn: [0, 0, lean], inside }).add(kit.tube(0.011, 0.011, l, 4), '#83869a', { at: [d, y, 0], turn: [lean, 0, 0], inside }); } };
  truss([-5, 0, -3.4], [-5, 4.4, -3.4]); truss([5, 0, -3.4], [5, 4.4, -3.4]); truss([-5.1, 4.4, -3.4], [5.1, 4.4, -3.4]); truss([-5, 4.4, -3.4], [-5, 4.4, 2.6]); truss([5, 4.4, -3.4], [5, 4.4, 2.6]);

  // loudspeakers, amplifiers, and the drums on their riser
  const box = (x, y, z, w, h, d, turn, cones) => { const inside = { at: [x, y, z], turn: [0, turn, 0] }; kit.add(kit.box(w, h, d), '#1e1d27', { at: [0, h / 2, 0], inside }); for (const [cy, rad] of cones) kit.add(kit.ring(rad, 0.018, 24), '#5a5c6e', { at: [0, h * cy, d / 2], inside }).add(kit.turned([[0.001, 0.02], [rad * 0.35, 0.03], [rad * 0.98, 0.0]], 24), '#34343f', { at: [0, h * cy, d / 2 + 0.005], turn: [Math.PI / 2, 0, 0], inside }).add(kit.ball(rad * 0.3, 12), '#4b4c5c', { at: [0, h * cy, d / 2], size: [1, 1, 0.4], inside }); };
  for (const s of [-1, 1]) { kit.under(s * 4.35, -1.9, 1.6, 1.6, 0.7); box(s * 4.35, 0, -1.9, 0.95, 0.9, 0.75, -s * 0.35, [[0.5, 0.33]]); box(s * 4.35, 0.92, -1.9, 0.95, 0.9, 0.75, -s * 0.35, [[0.5, 0.33]]); box(s * 4.35, 1.84, -1.9, 0.9, 0.62, 0.6, -s * 0.35, [[0.32, 0.17], [0.74, 0.1]]); }
  for (const x of [1.75, 2.75]) { kit.under(x, -3.6, 1.2, 0.9, 0.7); box(x, 0, -3.6, 0.8, 0.72, 0.36, -0.12, [[0.3, 0.13], [0.72, 0.13]]); box(x, 0.74, -3.6, 0.8, 0.24, 0.3, -0.12, []); for (let k = 0; k < 6; k++) kit.add(kit.ball(0.014, 6), '#ffd9a0', { at: [x - 0.25 + 0.1 * k, 0.86, -3.43 - 0.012 * (k - 2)], glow: 1.4 }); }
  const D = { at: [-2.35, 0.32, -3.5], turn: [0, 0.32, 0] }, shell = '#c2264f', rim = '#d9dbe6';
  kit.under(-2.35, -3.5, 3.2, 2.7, 0.7).add(kit.box(2.3, 0.32, 1.8), '#22212c', { at: [-2.35, 0.16, -3.5], turn: [0, 0.32, 0] }).add(kit.box(2.32, 0.02, 0.02), '#4bc8ff', { at: [0, -0.02, 0.905], inside: D, glow: 1.4 });
  const drum = (x, y, z, rad, h, turn) => { kit.add(kit.tube(rad, rad, h, 28), shell, { at: [x, y, z], turn, inside: D }); const q = new THREE.Vector3(0, h / 2, 0).applyEuler(new THREE.Euler(...turn)); for (const s of [1, -1]) kit.add(kit.tube(rad * 0.985, rad * 0.985, 0.006, 28), '#f3efe8', { at: [x + s * q.x, y + s * q.y, z + s * q.z], turn, inside: D }).add(kit.ring(rad, 0.011, 28), rim, { at: [x + s * q.x, y + s * q.y, z + s * q.z], turn: [turn[0] + Math.PI / 2, turn[1], turn[2]], inside: D }); };
  drum(0, 0.3, 0.12, 0.29, 0.42, [Math.PI / 2, 0, 0]); drum(-0.2, 0.74, 0.05, 0.15, 0.2, [0.3, 0, 0.1]); drum(0.2, 0.74, 0.05, 0.16, 0.22, [0.3, 0, -0.1]); drum(0.56, 0.36, -0.2, 0.2, 0.36, [0, 0, 0]); drum(-0.52, 0.52, -0.2, 0.18, 0.14, [0.1, 0, 0]);
  for (const [x, y, z, rad, lean] of [[-0.78, 0.86, 0.02, 0.2, 0.12], [-0.6, 1.18, 0.3, 0.24, -0.22], [0.66, 1.2, 0.26, 0.26, 0.25]]) kit.add(kit.turned([[0.001, 0.025], [0.04, 0.018], [rad, 0], [rad, -0.004], [0.001, 0.012]], 30), '#e0b24a', { at: [x, y, z], turn: [0.18, 0, lean], inside: D }).add(kit.tube(0.009, 0.012, y, 6), rim, { at: [x, y / 2, z], inside: D });
  // a microphone on its stand, wedges along the edge, cables
  kit.under(2.45, -1.1, 0.6, 0.6, 0.5).add(kit.tube(0.14, 0.15, 0.025, 24), '#23232d', { at: [2.45, 0.013, -1.1] }).add(kit.tube(0.009, 0.009, 1.45, 8), '#a9acbd', { at: [2.45, 0.74, -1.1] }).add(kit.tube(0.02, 0.013, 0.14, 12), '#2a2a34', { at: [2.45, 1.5, -1.07], turn: [0.9, 0, 0] }).add(kit.ball(0.033, 14), '#b9bccb', { at: [2.45, 1.55, -1.01] });
  for (const x of [-3.1, 3.1]) { kit.under(x, 2.9, 1.1, 0.8, 0.7); const g = new THREE.CylinderGeometry(0.3, 0.3, 0.62, 3); kit.add(g, '#23222d', { at: [x, 0.15, 2.9], turn: [0, 0.52, Math.PI / 2] }); }

  // the lamps: each head points where its light goes; the light itself is a cone in the haze
  const heads = [], ray = kit.keep(new THREE.CylinderGeometry(0.07, 0.66, 5.4, 48, 1, true).translate(0, -2.7, 0));
  const beam = kit.keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, uniforms: { colour: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 at; varying float edge, high; void main() { at = uv; high = (modelMatrix * vec4(position, 1.0)).y; vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); edge = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 colour; varying vec2 at; varying float edge, high; void main() { gl_FragColor = vec4(colour * (0.12 + 0.88 * pow(at.y, 1.5)) * pow(edge, 2.4) * smoothstep(0.0, 1.5, high) * 0.66, 1.0); ${FINISH} }`,
  }));
  LAMPS.forEach(([c, x, z]) => {
    const o = new THREE.Group(), m = kit.keep(beam.clone()); m.uniforms.colour.value.set(c); const cone = new THREE.Mesh(ray, m); cone.renderOrder = 2; cone.name = 'beam'; o.add(cone); o.position.set(x, 4.12, z); kit.group.add(o); heads.push(o);
    kit.add(kit.tube(0.11, 0.13, 0.26, 16), '#24242f', { at: [x, 4.12, z] }).add(kit.box(0.3, 0.08, 0.16), '#2c2c38', { at: [x, 4.27, z] }).add(kit.tube(0.1, 0.1, 0.02, 16), c, { at: [x, 3.985, z], glow: 1.8 }).halo([x, 3.95, z], 1.3, c, 0.6);
  });
  // two rows of warm lamps shining into the hall, over the screen
  for (let i = 0; i < 11; i++) { const x = -4 + 0.8 * i; kit.add(kit.ball(0.05, 10), '#ffe2b0', { at: [x, 4.22, -3.2], glow: 1.6 }).halo([x, 4.2, -3.15], 0.5, '#ffb45a', 0.4); }

  // the crowd, lower than the stage: heads and shoulders, some with their arms up, some with a phone
  const body = createKit({ sky: '#6a5cb0', soil: '#17122a', all: 0.28, lamps: [{ at: [0, 2.5, -4], colour: '#c06bff', power: 1.4, reach: 3 }] });
  body.add(body.ball(0.115, 10), '#4a4470', { at: [0, 1.6, 0], size: [0.88, 1.15, 0.95], floor: false }).add(body.tube(0.055, 0.07, 0.14, 8), '#4a4470', { at: [0, 1.46, 0] }).add(body.ball(0.24, 10), '#4a4470', { at: [0, 1.22, 0], size: [0.95, 0.85, 0.55], floor: false }).add(body.tube(0.2, 0.18, 0.8, 8), '#4a4470', { at: [0, 0.8, 0], size: [1, 1, 0.6] });
  const arms = createKit({ sky: '#6a5cb0', soil: '#17122a', all: 0.28, lamps: [{ at: [0, 2.5, -4], colour: '#c06bff', power: 1.4, reach: 3 }] });
  for (const s of [-1, 1]) arms.add(strip([[s * 0.2, 1.3, 0], [s * 0.3, 1.55, -0.1], [s * 0.24, 1.86, -0.12]], () => 0.075, [1, 0, 0]), '#4a4470', { floor: false }).add(arms.ball(0.05, 8), '#4a4470', { at: [s * 0.24, 1.9, -0.12], floor: false });
  const people = []; for (let row = 0; row < 11; row++) for (let k = 0; k < 24; k++) if (r() > 0.08) people.push([(k - 11.5) * (0.62 + 0.03 * row) + 0.3 * (r() - 0.5) + 0.3 * (row % 2), 5 + row * 0.72 + 0.25 * r(), 0.94 + 0.12 * r(), r()]);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = people.filter((q) => q[3] > 0.55);
  const crowd = [[body, people], [arms, up]].map(([k, list], i) => { const src = k.done().getObjectByName('things'); const o = new THREE.InstancedMesh(src.geometry, src.material, list.length); src.material.fog = true; kit.keep(o, src.geometry, src.material); const s = k.group.getObjectByName('shadow'); s.geometry.dispose(); s.material.dispose(); o.name = i ? 'arms' : 'crowd'; kit.group.add(o); return [o, list]; });
  const bounce = (t) => { for (const [o, list] of crowd) { list.forEach(([x, z, s, k], i) => o.setMatrixAt(i, M.compose(P.set(x + 0.02 * Math.sin(t * 1.9 + 9 * k), -1.2 + 0.05 * Math.abs(Math.sin(t * 2.6 + 2.2 * k)), z), Q, S.set(s, s, s)))); o.instanceMatrix.needsUpdate = true; } };
  people.filter((q) => q[3] > 0.9).forEach(([x, z, s]) => kit.halo([x + 0.24 * s, -1.2 + 1.98 * s, z - 0.14], 0.3, '#dfe9ff', 0.9));
  const ground = new THREE.PlaneGeometry(40, 24, 8, 8).rotateX(-Math.PI / 2).translate(0, -1.2, 15.8); kit.sheet(ground, paint(8, 8, (g) => { g.fillStyle = '#1a1628'; g.fillRect(0, 0, 8, 8); }), { name: 'hall' });

  kit.done(); let t = 0; const look = new THREE.Vector3();
  const swing = () => heads.forEach((o, i) => { o.rotation.z = (o.position.x / 9) * -0.7 + 0.34 * Math.sin(t * 0.55 + i * 1.05); o.rotation.x = -0.25 + 0.3 * Math.sin(t * 0.42 + i * 0.8); });
  bounce(0); swing(); for (const [o] of crowd) { o.computeBoundingSphere(); o.boundingSphere.radius += 0.2; }
  return {
    group: kit.group, background: '#0a0814', fog: ['#171030', 9, 24], light: { key: 1, keyTint: 0xfff0e2, rim: 3.4, rimTint: 0xc65bff, room: 1 }, dispose: kit.dispose,
    update(dt, camera) {
      if (camera) { const away = camera.position.z < 4.8 && camera.getWorldDirection(look).z < -0.6; for (const [o] of crowd) o.visible = !away; } // behind the viewer: not drawn
      if (calm()) return; t += dt; time.value = t; swing(); if (crowd[0][0].visible) bounce(t);
    },
  };
}
