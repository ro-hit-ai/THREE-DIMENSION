// What one sees of the Second Shadow (docs/SECOND_SHADOW.md): a room under a roof at night with one lantern, things on the wall, and a shadow there that does what it likes. The rules are in tale.js, the pictures of the shadow in film.js. Metres; the wall is at z = WALL.
import * as THREE from 'three';
import { FINISH, createKit, paint, seeded, soft } from '../../places/kit.js';
import { TALL, WIDE } from './film.js';
import { THINGS } from './tale.js';

export const WALL = -1.15, HOME = 0.52; // where the shadow falls when it is good: to the right of the one who casts it
const STANDS = [-0.98, 0.15], LAMP = [-0.4, 0.62, 2.2], HALF = 3.4, HIGH = 3.3, SHADE = 1.13; // where the lantern stands, and where its light is taken from; half the wall's width, its height; how much larger than life a shadow is
const PLASTER = '#c7a182', WOOD = '#7a5238', DARK = '#4a3226', BRASS = '#c79a4e';

function room(kit) {
  const r = seeded(12), wall = kit.place(new THREE.PlaneGeometry(2 * HALF, HIGH, 68, 34), { at: [0, HIGH / 2, WALL] }); kit.bake(wall, PLASTER, { floor: false, tint: (c, p) => { const k = 0.93 + 0.1 * Math.sin(p.x * 3.1 + 2 * Math.sin(p.y * 2.3)) * Math.sin(p.y * 4.1 + p.x); c.multiplyScalar(k); } });
  kit.mesh(wall, new THREE.MeshBasicMaterial({ vertexColors: true, map: paint(512, 256, (g, w, h, q) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { g.fillStyle = q() < 0.5 ? `rgba(60,30,10,${0.05 * q()})` : `rgba(255,255,255,${0.2 * q()})`; g.fillRect(q() * w, q() * h, 1 + 5 * q(), 1 + 2 * q()); } g.strokeStyle = 'rgba(70,40,20,0.13)'; for (let i = 0; i < 5; i++) { let x = q() * w, y = q() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x += 14 * (q() - 0.4), y += 12 * (q() - 0.3)); g.stroke(); } }) }), 'wall');
  for (let i = 0; i < 16; i++) { const g = new THREE.PlaneGeometry(0.42, 8, 3, 40).rotateX(-Math.PI / 2); kit.add(g, i % 3 ? '#86583a' : '#7b4f34', { at: [(i - 7.5) * 0.43, 0, 2.85], floor: false }); }
  kit.add(kit.box(2 * HALF, 0.15, 0.04, 40), WOOD, { at: [0, 0.075, WALL + 0.02] }).add(kit.box(2 * HALF, 0.025, 0.055), '#93684a', { at: [0, 0.155, WALL + 0.025] });
  for (const x of [-2.55, 2.55]) { const g = new THREE.BoxGeometry(0.16, HIGH, 0.12, 1, 20, 1); kit.add(g, DARK, { at: [x, HIGH / 2, WALL + 0.05] }); } { const g = new THREE.BoxGeometry(2 * HALF, 0.2, 0.2, 40, 1, 1); kit.add(g, DARK, { at: [0, HIGH - 0.02, WALL + 0.1] }); }
  for (const s of [-1, 1]) kit.add(new THREE.PlaneGeometry(3.6, 5, 10, 10), '#8d6b56', { at: [s * 3.5, 2.2, 0.6], turn: [0, -s * Math.PI / 2, 0] }); // the sides
  // a round window with the night in it
  const night = paint(128, 128, (g, w, h, q) => { g.fillStyle = '#1b2550'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(230,236,255,${0.3 + 0.7 * q()})`; g.fillRect(q() * w, q() * h, 1.4, 1.4); } soft(g, 82, 44, 40, '200,214,255', 0.5); g.fillStyle = '#f3ecd8'; g.beginPath(); g.arc(82, 44, 12, 0, 7); g.fill(); });
  kit.sheet(new THREE.CircleGeometry(0.34, 36), night, { at: [-1.98, 2.1, WALL + 0.012], glow: 0.9, name: 'night' }); kit.add(new THREE.TorusGeometry(0.35, 0.035, 8, 40), WOOD, { at: [-1.98, 2.1, WALL + 0.02] }).add(kit.box(0.02, 0.68, 0.02), WOOD, { at: [-1.98, 2.1, WALL + 0.02] }).add(kit.box(0.68, 0.02, 0.02), WOOD, { at: [-1.98, 2.1, WALL + 0.02] });
  // shelves and what stands about
  for (const [x, y, w] of [[-1.14, 1.3, 0.5], [1.16, 1.34, 0.46], [1.06, 0.42, 0.42]]) kit.add(kit.block(w, 0.035, 0.17, 0.008), WOOD, { at: [x, y, WALL + 0.09] }).add(kit.box(0.03, 0.1, 0.12), DARK, { at: [x - w * 0.36, y - 0.06, WALL + 0.06] }).add(kit.box(0.03, 0.1, 0.12), DARK, { at: [x + w * 0.36, y - 0.06, WALL + 0.06] });
  kit.add(kit.block(0.72, 0.4, 0.42, 0.03), '#6a4a5c', { at: [1.98, 0.2, WALL + 0.3] }).add(kit.block(0.76, 0.08, 0.46, 0.03), '#7d5a6b', { at: [1.98, 0.43, WALL + 0.3] }).add(kit.box(0.09, 0.12, 0.02), BRASS, { at: [1.98, 0.36, WALL + 0.53] }).under(1.98, WALL + 0.32, 1.1, 0.8);
  let y = 0.47; for (const [w, c] of [[0.4, '#8a4a3e'], [0.36, '#46607a'], [0.31, '#8a7440']]) { kit.add(kit.block(w, 0.06, 0.26, 0.008), c, { at: [1.95, y + 0.03, WALL + 0.3], turn: [0, 0.3 * (r() - 0.5), 0] }); y += 0.062; }
  kit.add(kit.turned([[0.001, 0], [0.13, 0], [0.17, 0.12], [0.12, 0.3], [0.075, 0.36], [0.09, 0.4]], 22), '#567083', { at: [-1.86, 0, WALL + 0.3] }).under(-1.86, WALL + 0.3, 0.6); for (let i = 0; i < 5; i++) { const a = i * 1.3; kit.add(kit.tube(0.005, 0.006, 0.55, 5), '#8f7a4c', { at: [-1.86 + 0.07 * Math.cos(a), 0.62, WALL + 0.3 + 0.06 * Math.sin(a)], turn: [0.2 * Math.sin(a), 0, -0.22 * Math.cos(a)] }).add(kit.ball(0.03, 8), '#d6b27a', { at: [-1.86 + 0.14 * Math.cos(a), 0.88, WALL + 0.3 + 0.12 * Math.sin(a)] }); }
}
/** Each thing round [0, 0, 0], a hand wide. */
const SHAPES = {
  clock: (a) => { a(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 32).rotateX(Math.PI / 2), WOOD); a(new THREE.CircleGeometry(0.108, 32).translate(0, 0, 0.022), '#efe2c4'); a(new THREE.BoxGeometry(0.012, 0.075, 0.004).translate(0, 0.035, 0.026), DARK); a(new THREE.BoxGeometry(0.01, 0.055, 0.004).translate(0, 0.027, 0).rotateZ(-2.1).translate(0, 0, 0.028), DARK); for (let i = 0; i < 12; i++) a(new THREE.CircleGeometry(i % 3 ? 0.004 : 0.008, 8).translate(0.09 * Math.sin(i * 0.5236), 0.09 * Math.cos(i * 0.5236), 0.025), DARK); },
  moth: (a) => { for (const s of [-1, 1]) { const w = new THREE.Shape(); w.moveTo(0, 0.02); w.quadraticCurveTo(s * 0.06, 0.13, s * 0.17, 0.1); w.quadraticCurveTo(s * 0.15, 0.01, s * 0.05, -0.01); w.quadraticCurveTo(s * 0.12, -0.05, s * 0.07, -0.11); w.quadraticCurveTo(s * 0.02, -0.08, 0, -0.03); a(new THREE.ShapeGeometry(w, 10).rotateY(-s * 0.35).translate(0, 0, 0.02), '#ead9b8'); a(new THREE.CircleGeometry(0.016, 14).translate(s * 0.1, 0.06, 0.066), '#9a6a4c'); } a(new THREE.CapsuleGeometry(0.012, 0.07, 4, 8).translate(0, -0.005, 0.025), '#8d7355'); },
  key: (a) => { a(new THREE.TorusGeometry(0.042, 0.011, 8, 24).translate(0, 0.075, 0.02), BRASS); a(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8).translate(0, -0.05, 0.02), BRASS); for (const y of [-0.085, -0.118]) a(new THREE.BoxGeometry(0.045, 0.016, 0.012).translate(0.026, y, 0.02), BRASS); a(new THREE.SphereGeometry(0.009, 8, 6).translate(0, 0.125, 0.015), DARK); },
  boat: (a) => { const s = new THREE.Shape([[-0.16, 0], [-0.1, -0.075], [0.1, -0.075], [0.16, 0], [0.05, -0.015], [0, 0.085], [-0.05, -0.015]].map((p) => new THREE.Vector2(...p))); a(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).translate(0, 0, 0.06), '#e9e0cd'); a(new THREE.PlaneGeometry(0.2, 0.004).rotateZ(0.0).translate(0, -0.03, 0.092), '#a99a80'); },
  bell: (a) => { a(new THREE.LatheGeometry([[0.001, 0.09], [0.03, 0.085], [0.045, 0.04], [0.055, -0.03], [0.085, -0.07], [0.08, -0.075]].map((p) => new THREE.Vector2(...p)), 24).translate(0, -0.02, 0.09), BRASS); a(new THREE.TorusGeometry(0.018, 0.006, 6, 14).translate(0, 0.088, 0.09), BRASS); a(new THREE.SphereGeometry(0.018, 10, 8).translate(0, -0.095, 0.09), DARK); },
  marble: (a) => { a(new THREE.SphereGeometry(0.055, 24, 16).translate(0, -0.007, 0.1), '#5c78c8'); a(new THREE.SphereGeometry(0.014, 10, 8).translate(-0.02, 0.02, 0.143), '#e8f0ff'); a(new THREE.TorusGeometry(0.04, 0.014, 8, 20).rotateX(Math.PI / 2).translate(0, -0.056, 0.1), WOOD); },
  feather: (a) => { const s = new THREE.Shape(); s.moveTo(0, -0.17); s.quadraticCurveTo(0.075, -0.02, 0.012, 0.17); s.quadraticCurveTo(-0.06, 0.03, 0, -0.17); a(new THREE.ShapeGeometry(s, 14).rotateZ(-0.5).translate(0, 0, 0.02), '#d9e2ec'); a(new THREE.CylinderGeometry(0.003, 0.004, 0.38, 5).translate(0, -0.015, 0.024).rotateZ(-0.5), '#8c8f96'); },
};

/** The shadow: darkness on the wall, from two pictures of a film, moved, stretched and turned, and an arm that it grows when it points. */
function shade(kit) {
  const W2 = 2 * HALF, none = kit.keep(new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat)); none.needsUpdate = true;
  const u = { film: { value: none }, film2: { value: none }, blend: { value: 0 }, at: { value: new THREE.Vector2(HOME, 0) }, size: { value: new THREE.Vector2(1, 1) }, lean: { value: 0 }, much: { value: 0 }, armFrom: { value: new THREE.Vector2() }, armTo: { value: new THREE.Vector2() }, arm: { value: 0 }, eyes: { value: 0 }, head: { value: new THREE.Vector2(0.5, 0.7) }, look: { value: new THREE.Vector2() }, blur: { value: 0.01 }, time: { value: 0 }, sway: { value: 0 } };
  const o = kit.mesh(new THREE.PlaneGeometry(W2, HIGH).translate(0, HIGH / 2, WALL + 0.006), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    vertexShader: 'varying vec2 on; void main() { on = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D film, film2; uniform float blend, lean, much, arm, eyes, blur, time, sway; uniform vec2 at, size, armFrom, armTo, head, look; varying vec2 on;
      float shape(vec2 p) { vec2 q = p - at; q.x += sway * 0.09 * sin(q.y * 3.0 - time * 2.2) * smoothstep(0.1, 1.6, abs(q.y)); float c = cos(lean), s = sin(lean); q = mat2(c, -s, s, c) * q; q /= size; vec2 v = vec2(q.x / ${WIDE.toFixed(3)} + 0.5, q.y / ${TALL.toFixed(3)}); if (v.x < 0.0 || v.x > 1.0 || v.y < 0.0 || v.y > 1.0) return 0.0; return mix(texture2D(film, v).r, texture2D(film2, v).r, blend); }
      float limb(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 d = b - a; float t = clamp(dot(p - a, d) / max(1e-5, dot(d, d)), 0.0, 1.0); return smoothstep(0.022, -0.012, length(p - a - d * t) - mix(ra, rb, t)); }
      void main() {
        float k = shape(on) * 0.28; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; k += shape(on + blur * vec2(cos(a), sin(a))) * 0.12; } k = smoothstep(0.22, 0.78, k);
        if (arm > 0.01) { vec2 to = mix(armFrom, armTo, arm), way = normalize(to - armFrom + 1e-5), side = vec2(-way.y, way.x), bend = mix(armFrom, to, 0.5) - vec2(0.0, 0.05 * arm), hand = to - way * 0.1; float l = max(limb(on, armFrom, bend, 0.075, 0.056), limb(on, bend, hand, 0.056, 0.04)); l = max(l, limb(on, hand, hand + way * 0.03, 0.052, 0.045)); l = max(l, limb(on, hand + side * 0.018, to + side * 0.018, 0.015, 0.01)); k = max(k, l * smoothstep(0.0, 0.2, arm)); }
        vec2 e = vec2(head.x * size.x, head.y * size.y); float c = cos(-lean), s = sin(-lean); e = mat2(c, -s, s, c) * e; e.x -= sway * 0.09 * sin(e.y * 3.0 - time * 2.2) * smoothstep(0.1, 1.6, abs(e.y)); e += at + look * 0.02; float n = abs(size.y); vec2 l1 = (on - e - vec2(0.045, 0.0) * n) / n, l2 = (on - e + vec2(0.045, 0.0) * n) / n; float lit = eyes * (smoothstep(1.0, 0.55, length(l1 / vec2(0.019, 0.027))) + smoothstep(1.0, 0.55, length(l2 / vec2(0.019, 0.027))));
        float a = k * much * 0.84; vec3 dark = vec3(0.034, 0.013, 0.012); gl_FragColor = vec4(mix(dark, vec3(1.0, 0.86, 0.56), min(1.0, lit)), max(a, lit * much)); if (gl_FragColor.a < 0.004) discard; ${FINISH} }`,
  }), 'shadow that lives'); o.renderOrder = 1; return u;
}

export function shadowPlace({ calm = () => false } = {}) {
  const kit = createKit({ sky: '#5a4a68', soil: '#5a3a2c', all: 0.34, lamps: [{ at: LAMP, colour: '#ffb871', power: 2.6, reach: 2.3 }], shadow: 0.42 }); room(kit);
  { const at = (y) => [STANDS[0], y, STANDS[1]]; kit.add(kit.tube(0.075, 0.09, 0.04, 20), DARK, { at: at(0.02) }).add(kit.tube(0.058, 0.058, 0.17, 20), '#ffd796', { at: at(0.125), glow: 1.25 }).add(kit.tube(0.02, 0.085, 0.06, 20), DARK, { at: at(0.24) }).add(kit.ring(0.045, 0.006, 20), DARK, { at: at(0.31) }).halo(at(0.13), 0.9, '#ffb05c', 0.6); for (let i = 0; i < 4; i++) kit.add(kit.tube(0.005, 0.005, 0.19, 5), DARK, { at: [STANDS[0] + 0.066 * Math.cos(i * 1.571 + 0.6), 0.125, STANDS[1] + 0.066 * Math.sin(i * 1.571 + 0.6)] }); }
  kit.done(); const foot = kit.group.getObjectByName('shadow'); foot.geometry.dispose(); foot.material.dispose(); foot.geometry = kit.keep(new THREE.PlaneGeometry(0.8, 0.55).rotateX(-Math.PI / 2)); foot.material = kit.keep(new THREE.MeshBasicMaterial({ map: kit.keep(paint(64, 64, (g) => soft(g, 32, 32, 32, '20,8,4', 0.75))), transparent: true, depthWrite: false })); foot.position.x = -0.42; foot.name = 'foot'; foot.receiveShadow = false; const u = shade(kit); // the lantern makes the only shadow here, and that one is ours
  const things = new Map(), halo = kit.keep(paint(64, 64, (g) => soft(g, 32, 32, 32, '255,255,255', 1))); for (const t of THINGS) {
    const g = new THREE.Group(), body = new THREE.Group(); g.position.set(t.at[0], t.at[1], WALL); body.name = t.id; g.add(body); SHAPES[t.id]((shape, colour) => { shape.applyMatrix4(new THREE.Matrix4().makeTranslation(...t.at, WALL)); kit.bake(shape, colour, { floor: false }); shape.applyMatrix4(new THREE.Matrix4().makeTranslation(-t.at[0], -t.at[1], -WALL)); const m = new THREE.Mesh(kit.keep(shape), kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); body.add(m); });
    const s = new THREE.Sprite(kit.keep(new THREE.SpriteMaterial({ map: halo, color: '#ffc873', transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }))); s.scale.setScalar(0.75); s.position.z = 0.05; g.add(s); kit.group.add(g); things.set(t.id, { t, body, s, lit: false, k: 0, shake: 0 });
  }
  const way = new THREE.Vector2(); let time = 0, blink = 3; const now = { x: HOME, y: 0, w: SHADE, h: SHADE, lean: 0, arm: 0, eyes: 0, sway: 0, much: 0 }, want = { ...now, much: 1 };
  const place = {
    group: kit.group, background: '#1a1118', fog: ['#1a1118', 20, 60], light: { key: 0.9, keyTint: 0xffc890, front: 3.0, frontTint: 0xffc48a, rim: 1.2, rimTint: 0x8c9ad8, room: 0.7 }, want, now,
    /** The pictures it is made of now: one, or two and how far between them. */
    film(a, b = a, k = 0) { if (!a) return; u.film.value = a.tex; u.film2.value = (b ?? a).tex; u.blend.value = k; u.head.value.set((a.head[0] - 0.5) * WIDE, a.head[1] * TALL); },
    /** It grows an arm towards a point of the wall, or lets it go (null). */
    point(to, low = 0.27) { want.arm = to ? 1 : 0; if (to) { place.to = to; place.low = low; } }, // low: how far under the middle of the head the arm begins
    /** Of a camera (coarse, and nobody stands in the room), or of the avatar. */
    own(yes) { u.blur.value = yes ? 0.021 : 0.01; foot.visible = !yes; },
    /** At once where it should be, for a place it slips to unseen. */
    jump(at) { Object.assign(now, at); }, lit(id) { things.get(id).lit = true; }, shake(id) { const t = things.get(id); if (t) t.shake = 1; }, dim() { for (const t of things.values()) t.lit = false; },
    /** Where the middle of the shadow is on the wall. */
    get middle() { return [now.x, now.y + 0.95 * now.h]; },
    update(dt) {
      time += dt; u.time.value = calm() ? 0 : time; const quick = 1 - Math.exp(-(calm() ? 9 : 5) * dt); for (const k of Object.keys(now)) now[k] += (want[k] - now[k]) * quick;
      u.at.value.set(now.x, now.y); u.size.value.set(now.w, now.h); u.lean.value = now.lean; u.much.value = now.much; u.arm.value = now.arm; u.sway.value = calm() ? 0 : now.sway; blink -= dt; if (blink < 0) blink = 2.4 + 2.6 * Math.random(); u.eyes.value = now.eyes * (blink < 0.13 ? 0 : 1);
      if (place.to) { const side = Math.sign(place.to[0] - now.x) || 1, up = u.head.value.y * now.h; u.armFrom.value.set(now.x + u.head.value.x * now.w + side * 0.13 * Math.abs(now.w), now.y + up - place.low * now.h); const d = way.set(...place.to).sub(u.armFrom.value), l = d.length(); u.armTo.value.copy(u.armFrom.value).addScaledVector(d, Math.max(0.2, l - 0.2) / (l || 1)); u.look.value.copy(d.normalize()).multiplyScalar(now.arm); }
      for (const t of things.values()) { t.k += ((t.lit ? 1 : 0) - t.k) * (1 - Math.exp(-3 * dt)); t.s.material.opacity = t.k * (0.5 + (calm() ? 0 : 0.08 * Math.sin(time * 2))); t.shake = Math.max(0, t.shake - dt * 1.6); t.body.rotation.z = calm() ? 0 : 0.12 * t.shake * Math.sin(time * 26) + (t.t.id === 'bell' && t.k > 0.05 ? 0.12 * t.k * Math.sin(time * 5) : 0); t.body.position.y = t.t.id === 'feather' ? 0.5 * t.k * (calm() ? 0.3 : 1) : 0; const c = 1 + 0.5 * t.k; for (const m of t.body.children) m.material.color.setScalar(c); }
    },
    dispose() { kit.dispose(); },
  };
  place.update(0.001); return place;
}
