// Backdrops behind the avatar and confetti. Drawn in code; nothing is loaded.
import * as THREE from 'three';
import { REAL_PLACES, WALK_PLACES, IN_STEPS } from './places/index.js';
import { createAhead, warm } from './places/ahead.js';
import { EVENING } from './places/plaza.js';

const W = 1024, H = 640;
const sky = (g, stops) => { const f = g.createLinearGradient(0, 0, 0, H); stops.forEach(([at, c]) => f.addColorStop(at, c)); g.fillStyle = f; g.fillRect(0, 0, W, H); };
const glow = (g, x, y, r, c) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, c); f.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function seeded(a) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

/** ground: the floor's colour, fog: what it fades into, draw: the picture behind. real: a place in 3D instead (places/). */
export const BACKDROPS = {
  sunset: { ground: '#d98a63', fog: '#ffb27a', draw(g) { sky(g, [[0, '#4b2a7b'], [0.35, '#c4487a'], [0.6, '#ff8a5c'], [1, '#ffd18a']]); glow(g, 700, 370, 260, 'rgba(255,240,190,0.9)'); dot(g, 700, 370, 62, '#fff1c4'); for (const [y, c, n] of [[430, '#a4466f', 3], [480, '#7c3464', 5], [540, '#552653', 4]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + 26 * Math.sin(x / 90 * n / 3 + n) + 12 * Math.sin(x / 31 + n)); g.lineTo(W, H); g.fill(); } } },
  home: { file: ['/ui/square-tall.webp?v=2', '/ui/square.webp?v=2'], fog: '#5a5070', light: EVENING }, // the first screen until the square itself is built (main.js)
  beach: { real: REAL_PLACES.beach }, cafe: { real: REAL_PLACES.cafe }, stage: { real: REAL_PLACES.stage }, rooftop: { real: REAL_PLACES.rooftop },
  disco: { real: REAL_PLACES.disco }, festival: { real: REAL_PLACES.festival },
  space: { ground: '#4a4f7a', fog: '#0c0b26', draw(g, r) { sky(g, [[0, '#05050f'], [1, '#1b1747']]); glow(g, 260, 200, 330, 'rgba(150,60,200,0.45)'); glow(g, 720, 420, 360, 'rgba(40,110,220,0.4)'); for (let i = 0; i < 420; i++) dot(g, r() * W, r() * H, r() ** 4 * 2.6 + 0.5, `rgba(255,255,${200 + 55 * r()},${0.4 + 0.6 * r()})`); const f = g.createRadialGradient(800, 130, 8, 830, 160, 90); f.addColorStop(0, '#ffdca8'); f.addColorStop(1, '#a34f6b'); dot(g, 825, 155, 66, f); g.strokeStyle = 'rgba(255,225,190,0.75)'; g.lineWidth = 9; g.beginPath(); g.ellipse(825, 155, 118, 24, -0.35, -0.35, 3.5); g.stroke(); } },
  forest: { ground: '#7fa86a', fog: '#cfe6cf', draw(g, r) { sky(g, [[0, '#a9dbe8'], [0.6, '#e8f6dc'], [1, '#9ccf86']]); for (const [n, y, s, c] of [[22, 420, 0.75, '#9cc7a4'], [17, 480, 1, '#5f9d72'], [12, 560, 1.35, '#2f6f4c']]) for (let i = 0; i < n; i++) { const x = (i + r()) * (W / n), h = s * (150 + 80 * r()); g.fillStyle = c; for (let k = 0; k < 3; k++) { const top = y - h + k * h * 0.26, half = s * (26 + 17 * k); g.beginPath(); g.moveTo(x, top); g.lineTo(x + half, top + h * 0.45); g.lineTo(x - half, top + h * 0.45); g.fill(); } g.fillRect(x - 5 * s, y - h * 0.1, 10 * s, 300); } } },
  candy: { ground: '#ffc4e1', fog: '#ffe3f1', draw(g, r) { sky(g, [[0, '#b9a7ff'], [0.5, '#ffb3dc'], [1, '#ffe9a8']]); for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H, s = 10 + 30 * r(); if (i % 3) dot(g, x, y, s, `hsla(${r() * 360},90%,82%,0.55)`); else { g.save(); g.translate(x, y); g.rotate(r() * 6); g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * 0.6283, d = k % 2 ? s * 0.45 : s; g.lineTo(d * Math.cos(a), d * Math.sin(a)); } g.fill(); g.restore(); } } } },
};

/** Only for dates (dating/date.js), not in Dress up. */
export const DATE_PLACES = {
  candle: { real: REAL_PLACES.candle }, mountains: { real: REAL_PLACES.mountains }, plaza: { real: WALK_PLACES.plaza }, streets: { real: WALK_PLACES.streets }, // the avatar world (world/)
};

/** calm() -> boolean: nothing in a place moves; onPlace(light | null): a 3D place has its own light. */
export function createParty({ scene, camera, renderer }, { calm = () => false, onPlace = () => {} } = {}) {
  const ground = scene.children.find((o) => o.geometry?.type === 'CircleGeometry'), plain = { background: scene.background, fog: scene.fog && { color: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far }, ground: ground?.material.color.clone() };
  let picture = null, real = null, shownName = null, coming = null; // coming: a place that is being built before it is shown
  const ahead = createAhead();
  /** Builds a big place while something else is shown; null: it is not needed after all. */
  function prepare(name) {
    if (!name) { coming?.job.drop(); coming = null; } else if (shownName !== name && coming?.name !== name && IN_STEPS[name]) { prepare(null); coming = { name, job: ahead.start(IN_STEPS[name]({ calm }), (p) => warm({ renderer, scene, camera }, p.group)) }; }
  }
  let waiting = null; // { name, then }: called when that place can be shown without the picture standing still
  /** then () is called when the place is built and with the graphics card, at once when there is nothing to wait for. Returns how to call it off. */
  function later(name, then) {
    if (!IN_STEPS[name] || shownName === name) { then(); return () => {}; }
    prepare(name); const w = waiting = { name, then };
    return () => { if (waiting !== w) return; waiting = null; if (coming?.name === name) prepare(null); };
  }
  function backdrop(name) {
    const b = BACKDROPS[name] ?? DATE_PLACES[name];
    if (b?.real && shownName === name) return; // it is standing already
    shownName = b ? name : null;
    picture?.dispose(); picture = null; real?.dispose(); real = null;
    if (scene.fog) Object.assign(scene.fog, { near: plain.fog.near, far: plain.fog.far });
    if (ground) { ground.visible = !b?.real; ground.material.transparent = !b; ground.material.needsUpdate = true; } // the studio's floor fades out; a backdrop's is whole; a place has its own
    if (!b) { scene.background = plain.background; scene.fog?.color.copy(plain.fog.color); ground?.material.color.copy(plain.ground); onPlace(null); return; }
    if (b.real) {
      if (coming?.name === name) { real = coming.job.take(); coming = null; } else real = b.real({ calm });
      scene.add(real.group); scene.background = new THREE.Color(real.background);
      if (scene.fog) { scene.fog.color.set(real.fog[0]); [, scene.fog.near, scene.fog.far] = real.fog; }
      onPlace(real.light); return;
    }
    if (b.file) { // a picture that is loaded: tall or wide, as the window is
      if (ground) ground.visible = false;
      const map = picture = new THREE.TextureLoader().load(b.file[globalThis.innerWidth < globalThis.innerHeight ? 0 : 1], () => { if (picture === map) scene.background = map; }); map.colorSpace = THREE.SRGBColorSpace;
      scene.background = new THREE.Color('#1f3468'); scene.fog?.color.set(b.fog); onPlace(b.light); return;
    }
    const c = document.createElement('canvas'); c.width = W; c.height = H; b.draw(c.getContext('2d'), seeded(name.length * 97));
    picture = new THREE.CanvasTexture(c); picture.colorSpace = THREE.SRGBColorSpace;
    scene.background = picture; scene.fog?.color.set(b.fog); ground?.material.color.set(b.ground); onPlace(null);
  }

  /** How far the sun is down (0 to 1) where the place has one that sets (the beach): its light, sky and haze go along. */
  function sunset(k) {
    if (!real?.sunset) return;
    real.sunset(k); scene.background.set(real.background); scene.fog?.color.set(real.fog[0]); onPlace(real.light);
  }
  /** How a place is lit that has moods (the disco: 'slow', 'lively'); null: as always. */
  function mood(name) { if (!real?.mood) return; real.mood(name); onPlace(real.light); }

  // ---- confetti: thrown up from both sides, tumbling down ----
  const COUNT = 220, pieces = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.022, 0.034), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), COUNT), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  pieces.visible = false; pieces.frustumCulled = false; pieces.name = 'confetti';
  for (let i = 0; i < COUNT; i++) pieces.setColorAt(i, new THREE.Color().setHSL((i * 0.618) % 1, 0.9, 0.58));
  scene.add(pieces);
  let time = Infinity, bits = [];
  function confetti() {
    time = 0; pieces.visible = true;
    bits = Array.from({ length: COUNT }, (_, i) => { const s = i % 2 ? 1 : -1; return { at: [s * 1.3, 0.3, 0.35 * Math.random()], v: [-s * (0.5 + 1.7 * Math.random()), 3.4 + 2.2 * Math.random(), 1.1 * (Math.random() - 0.4)], spin: 4 + 9 * Math.random(), turn: 6 * Math.random() }; });
  }
  /** The picture fills the window without being stretched. */
  function fill() {
    const i = picture?.image; if (!i?.width) return;
    const k = (camera?.aspect ?? W / H) / (i.width / i.height), [x, y] = k > 1 ? [1, 1 / k] : [k, 1];
    if (Math.abs(picture.repeat.x - x) + Math.abs(picture.repeat.y - y) > 1e-4) { picture.repeat.set(x, y); picture.offset.set((1 - x) / 2, (1 - y) / 2); }
  }
  function update(dt) {
    ahead.tick();
    if (waiting && (coming?.name !== waiting.name || coming.job.ready)) { const { name, then } = waiting; waiting = null; if (coming?.name === name || shownName === name) then(); }
    fill(); real?.update(dt, camera);
    if (time > 4.5) { pieces.visible = false; return; }
    time += dt;
    bits.forEach((b, i) => {
      for (let k = 0; k < 3; k++) b.at[k] += b.v[k] * dt;
      const drag = Math.exp(-1.5 * dt); b.v[0] *= drag; b.v[2] *= drag; b.v[1] = Math.max(-0.95, b.v[1] - 5.2 * dt);
      if (b.at[1] < 0.01) { b.at[1] = 0.01; b.v = [0, 0, 0]; b.spin = 0; }
      const a = b.turn + b.spin * time; M.compose(p.set(...b.at), q.setFromEuler(e.set(b.spin ? a : Math.PI / 2, b.turn, b.spin ? 0.7 * a : 0)), one); pieces.setMatrixAt(i, M);
    });
    pieces.instanceMatrix.needsUpdate = true;
  }
  return { backdrop, sunset, mood, prepare, later, ahead, confetti, update, /** The picture behind the avatar, or null. */ get picture() { return picture?.image ?? null; }, /** The 3D place it stands in, or null. */ get place() { return real?.group ?? null; } };
}
