// Backdrops behind the avatar and confetti. Drawn in code; nothing is loaded.
import * as THREE from 'three';
import { REAL_PLACES } from './places/index.js';

const W = 1024, H = 640;
const sky = (g, stops) => { const f = g.createLinearGradient(0, 0, 0, H); stops.forEach(([at, c]) => f.addColorStop(at, c)); g.fillStyle = f; g.fillRect(0, 0, W, H); };
const glow = (g, x, y, r, c) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, c); f.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function seeded(a) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

/** ground: the floor's colour, fog: what it fades into, draw: the picture behind. real: a place in 3D instead (places/). */
export const BACKDROPS = {
  sunset: { ground: '#d98a63', fog: '#ffb27a', draw(g) { sky(g, [[0, '#4b2a7b'], [0.35, '#c4487a'], [0.6, '#ff8a5c'], [1, '#ffd18a']]); glow(g, 700, 370, 260, 'rgba(255,240,190,0.9)'); dot(g, 700, 370, 62, '#fff1c4'); for (const [y, c, n] of [[430, '#a4466f', 3], [480, '#7c3464', 5], [540, '#552653', 4]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + 26 * Math.sin(x / 90 * n / 3 + n) + 12 * Math.sin(x / 31 + n)); g.lineTo(W, H); g.fill(); } } },
  beach: { real: REAL_PLACES.beach }, cafe: { real: REAL_PLACES.cafe }, stage: { real: REAL_PLACES.stage },
  disco: { ground: '#6b3fc4', fog: '#2a1050', draw(g, r) { sky(g, [[0, '#12042e'], [0.7, '#4a1480'], [1, '#8a2bb8']]); g.globalCompositeOperation = 'lighter'; ['#ff3d9a', '#2ad4ff', '#ffe04a', '#7bff6a', '#ff7a3d'].forEach((c, i) => { const x = 110 + i * 200, to = x + (i - 2) * -150; const f = g.createLinearGradient(x, 0, to, H); f.addColorStop(0, `${c}aa`); f.addColorStop(1, `${c}00`); g.fillStyle = f; g.beginPath(); g.moveTo(x - 8, 0); g.lineTo(x + 8, 0); g.lineTo(to + 130, H); g.lineTo(to - 130, H); g.fill(); }); for (let i = 0; i < 130; i++) dot(g, r() * W, r() * H, 2 + r() * 5, `hsla(${r() * 360},90%,75%,0.6)`); g.globalCompositeOperation = 'source-over'; } },
  space: { ground: '#4a4f7a', fog: '#0c0b26', draw(g, r) { sky(g, [[0, '#05050f'], [1, '#1b1747']]); glow(g, 260, 200, 330, 'rgba(150,60,200,0.45)'); glow(g, 720, 420, 360, 'rgba(40,110,220,0.4)'); for (let i = 0; i < 420; i++) dot(g, r() * W, r() * H, r() ** 4 * 2.6 + 0.5, `rgba(255,255,${200 + 55 * r()},${0.4 + 0.6 * r()})`); const f = g.createRadialGradient(800, 130, 8, 830, 160, 90); f.addColorStop(0, '#ffdca8'); f.addColorStop(1, '#a34f6b'); dot(g, 825, 155, 66, f); g.strokeStyle = 'rgba(255,225,190,0.75)'; g.lineWidth = 9; g.beginPath(); g.ellipse(825, 155, 118, 24, -0.35, -0.35, 3.5); g.stroke(); } },
  forest: { ground: '#7fa86a', fog: '#cfe6cf', draw(g, r) { sky(g, [[0, '#a9dbe8'], [0.6, '#e8f6dc'], [1, '#9ccf86']]); for (const [n, y, s, c] of [[22, 420, 0.75, '#9cc7a4'], [17, 480, 1, '#5f9d72'], [12, 560, 1.35, '#2f6f4c']]) for (let i = 0; i < n; i++) { const x = (i + r()) * (W / n), h = s * (150 + 80 * r()); g.fillStyle = c; for (let k = 0; k < 3; k++) { const top = y - h + k * h * 0.26, half = s * (26 + 17 * k); g.beginPath(); g.moveTo(x, top); g.lineTo(x + half, top + h * 0.45); g.lineTo(x - half, top + h * 0.45); g.fill(); } g.fillRect(x - 5 * s, y - h * 0.1, 10 * s, 300); } } },
  candy: { ground: '#ffc4e1', fog: '#ffe3f1', draw(g, r) { sky(g, [[0, '#b9a7ff'], [0.5, '#ffb3dc'], [1, '#ffe9a8']]); for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H, s = 10 + 30 * r(); if (i % 3) dot(g, x, y, s, `hsla(${r() * 360},90%,82%,0.55)`); else { g.save(); g.translate(x, y); g.rotate(r() * 6); g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * 0.6283, d = k % 2 ? s * 0.45 : s; g.lineTo(d * Math.cos(a), d * Math.sin(a)); } g.fill(); g.restore(); } } } },
  festival: { ground: '#c98a3c', fog: '#7a2b4a', draw(g, r) { sky(g, [[0, '#1d0f3d'], [0.6, '#6d1f56'], [1, '#d1693a']]); for (let k = 0; k < 4; k++) { const y0 = 20 + k * 34; g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, y0 + 60 * Math.abs(Math.sin((x / W) * Math.PI * (3 + k)))); g.stroke(); for (let x = 12; x < W; x += 34) { const y = y0 + 60 * Math.abs(Math.sin((x / W) * Math.PI * (3 + k))); glow(g, x, y, 20, 'rgba(255,200,90,0.6)'); dot(g, x, y, 4, '#fff0b8'); } } for (let i = 0; i < 26; i++) { const x = r() * W, y = 330 + r() * 260, s = 8 + 14 * r(); glow(g, x, y, s * 5, 'rgba(255,170,60,0.5)'); dot(g, x, y, s * 0.6, '#ffe9a0'); } } },
};

// a town at night: dark houses with lit windows along the bottom
function town(g, r, y, tall, house, lit) {
  for (let x = -20; x < W;) {
    const w = 46 + 60 * r(), h = tall * (0.45 + 0.55 * r());
    g.fillStyle = house; g.fillRect(x, y - h, w, H - y + h);
    for (let a = x + 8; a < x + w - 10; a += 13) for (let b = y - h + 10; b < y - 6; b += 17) if (r() < 0.42) { g.fillStyle = lit[Math.floor(r() * lit.length)]; g.fillRect(a, b, 6, 9); }
    x += w + 3;
  }
}
function lamps(g, y0, sag, n, size) {
  for (let k = 0; k < 3; k++) {
    const y = y0 + 34 * k, at = (t) => y + sag * (1 - (2 * ((t * 3) % 1) - 1) ** 2);
    g.strokeStyle = 'rgba(30,18,14,0.8)'; g.lineWidth = 2; g.beginPath(); for (let t = 0; t <= 1.0001; t += 0.01) g.lineTo(t * W, at(t)); g.stroke();
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; glow(g, t * W, at(t) + 5, size * 5, 'rgba(255,196,110,0.5)'); dot(g, t * W, at(t) + 5, size, '#fff0c8'); }
  }
}
/** Only for dates (dating/date.js), not in Dress up. */
export const DATE_PLACES = {
  candle: { real: REAL_PLACES.candle },
  rooftop: { ground: '#4a4660', fog: '#1b1a3a', draw(g, r) {
    sky(g, [[0, '#070a20'], [0.35, '#2a2358'], [0.55, '#7a3f6a'], [1, '#c8705a']]);
    for (let i = 0; i < 150; i++) dot(g, r() * W, r() * 300, 0.6 + 1.1 * r(), `rgba(255,255,255,${0.3 + 0.6 * r()})`);
    glow(g, 800, 130, 150, 'rgba(255,244,214,0.45)'); dot(g, 800, 130, 34, '#fff6dc');
    town(g, r, 350, 150, '#171634', ['#ffd98a', '#ffb25e', '#8fb8ff']); town(g, r, 385, 105, '#0c0c20', ['#ffe3a3', '#ffc070']);
    lamps(g, 26, 24, 18, 4);
  } },
};

/** calm() -> boolean: nothing in a place moves; onPlace(light | null): a 3D place has its own light. */
export function createParty({ scene, camera }, { calm = () => false, onPlace = () => {} } = {}) {
  const ground = scene.children.find((o) => o.geometry?.type === 'CircleGeometry'), plain = { background: scene.background, fog: scene.fog && { color: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far }, ground: ground?.material.color.clone() };
  let picture = null, real = null, shownName = null;
  function backdrop(name) {
    const b = BACKDROPS[name] ?? DATE_PLACES[name];
    if (b?.real && shownName === name) return; // it is standing already
    shownName = b ? name : null;
    picture?.dispose(); picture = null; real?.dispose(); real = null;
    if (scene.fog) Object.assign(scene.fog, { near: plain.fog.near, far: plain.fog.far });
    if (ground) { ground.visible = !b?.real; ground.material.transparent = !b; ground.material.needsUpdate = true; } // the studio's floor fades out; a backdrop's is whole; a place has its own
    if (!b) { scene.background = plain.background; scene.fog?.color.copy(plain.fog.color); ground?.material.color.copy(plain.ground); onPlace(null); return; }
    if (b.real) {
      real = b.real({ calm }); scene.add(real.group); scene.background = new THREE.Color(real.background);
      if (scene.fog) { scene.fog.color.set(real.fog[0]); [, scene.fog.near, scene.fog.far] = real.fog; }
      onPlace(real.light); return;
    }
    const c = document.createElement('canvas'); c.width = W; c.height = H; b.draw(c.getContext('2d'), seeded(name.length * 97));
    picture = new THREE.CanvasTexture(c); picture.colorSpace = THREE.SRGBColorSpace;
    scene.background = picture; scene.fog?.color.set(b.fog); ground?.material.color.set(b.ground); onPlace(null);
  }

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
    if (!picture) return;
    const k = (camera?.aspect ?? W / H) / (W / H), [x, y] = k > 1 ? [1, 1 / k] : [k, 1];
    if (Math.abs(picture.repeat.x - x) + Math.abs(picture.repeat.y - y) > 1e-4) { picture.repeat.set(x, y); picture.offset.set((1 - x) / 2, (1 - y) / 2); }
  }
  function update(dt) {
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
  return { backdrop, confetti, update, /** The picture behind the avatar, or null. */ get picture() { return picture?.image ?? null; }, /** The 3D place it stands in, or null. */ get place() { return real?.group ?? null; } };
}
