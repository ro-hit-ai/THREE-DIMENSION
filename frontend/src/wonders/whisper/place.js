// What one sees of the Whisper City (docs/WHISPER_CITY.md): a street of 2090 that floats over the clouds at night, and the words that hang in it. One stands at the middle of the scene; the street goes past. Metres; the street runs to -z, `s` is how far along it one is.
import * as THREE from 'three';
import { createKit, seeded, shine } from '../../places/kit.js';
import { AIR, CLOUDS, air, breathe, cloudSea, lights, nightSky, townKit } from '../../story/places/heights.js';
import { createWord } from './floating.js';
import { LONG } from './words.js';

const HALF = 2.5, FROM = 6, END = -(LONG + 5), LAMP = 8, SEEN = 21; // half the street's width; where it begins and ends; metres between lamps; how near a word is written, further off it is a small light
const NEON = ['#ff8fb8', '#8fd8ff', '#ffd27a', '#b7a2ff', '#8ff0cf'], WALL = ['#3a3558', '#2f3a5c', '#443453', '#33405a'];
const smooth = (t) => t * t * (3 - 2 * t);

function build(kit, u) {
  const r = seeded(29), posts = []; for (let z = 0, i = 0; z >= END; z -= LAMP, i++) posts.push([i % 2 ? 2.2 : -2.2, z]);
  const floor = kit.place(new THREE.PlaneGeometry(2 * HALF, FROM - END, 12, Math.round((FROM - END) * 1.6)), { at: [0, 0, (FROM + END) / 2], turn: [-Math.PI / 2, 0, 0] }); kit.bake(floor, '#4a4668', { floor: false });
  const stone = new THREE.MeshBasicMaterial({ vertexColors: true }); shine(stone, { low: '#5a4a86', high: '#1a2148', lamps: posts.map(([x, z]) => [x * 0.8, 2.7, z]), glow: '#ffb56a', power: 0.5, wide: 7 }); kit.mesh(floor, stone, 'floor').renderOrder = -3;
  for (const x of [-HALF, HALF]) { kit.add(kit.box(0.16, 0.34, FROM - END), '#57527c', { at: [x + Math.sign(x) * 0.08, -0.12, (FROM + END) / 2], floor: false }).add(kit.box(0.035, 0.02, FROM - END), '#ffc77c', { at: [x + Math.sign(x) * 0.02, 0.055, (FROM + END) / 2], glow: 1.15 }); }
  for (const z of [FROM, END]) kit.add(kit.box(2 * HALF + 0.3, 0.34, 0.16), '#57527c', { at: [0, -0.12, z], floor: false }); kit.add(new THREE.PlaneGeometry(2 * HALF, FROM - END).rotateX(Math.PI / 2), '#2a2845', { at: [0, -0.3, (FROM + END) / 2], floor: false });
  for (const [x, z] of posts) { // a stem that bends over the way and carries a ball of light
    const s = -Math.sign(x), top = [x + s * 0.44, 2.7, z]; kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x, 0, z], [x, 1.5, z], [x + s * 0.03, 2.45, z], [x + s * 0.24, 2.92, z], [x + s * 0.44, 2.86, z]].map((p) => new THREE.Vector3(...p))), 20, 0.026, 7), '#6d6794').add(kit.ball(0.1, 16), '#ffe6bb', { at: top, glow: 1.5 }).halo(top, 1.5, '#ffb765', 0.55).under(x, z, 0.5);
  }
  let k = 0; for (let z = 0; z > END + 6; z -= 8.6) for (const side of [-1, 1]) { // small shops on their own floating floors, one step away from the street
    const n = k++, w = 2.6 + 0.7 * r(), h = 2.7 + 1.5 * r(), at = z - 2 - (side > 0 ? 3.4 : 0) - r(), x = side * (HALF + 1.75), neon = NEON[n % NEON.length], face = -side, out = x + face * 1.12; if (n % 5 === 4) { tree(kit, side * 3.1, at); continue; }
    kit.add(kit.block(3, 0.3, w + 1.2, 0.1), '#4b4670', { at: [x + side * 0.2, -0.18, at], floor: false }).add(kit.block(2.2, h, w, 0.16), WALL[n % 4], { at: [x, h / 2, at] }).add(kit.block(2.4, 0.12, w + 0.3, 0.05), '#5b5684', { at: [x, h, at] });
    for (const d of [-0.27, 0.27]) kit.add(kit.block(0.05, 1.35, w * 0.44, 0.02), n % 2 ? '#ffcf90' : '#ffdfb4', { at: [out, 1.32, at + d * w], glow: 0.82 }).add(kit.box(0.07, 1.35, 0.03), '#3a3558', { at: [out + face * 0.01, 1.32, at + d * w] }).add(kit.box(0.07, 0.03, w * 0.44), '#3a3558', { at: [out + face * 0.01, 1.5, at + d * w] });
    for (let i = 0; i < 4; i++) kit.add(kit.ball(0.07 + 0.05 * r(), 8), ['#8a4f6a', '#4f6a8a', '#8a7a4f'][i % 3], { at: [out + face * 0.02, 0.76, at + (i - 1.5) * w * 0.22], glow: 0.5 });
    kit.add(kit.block(0.5, 0.05, w * 0.98, 0.02), neon, { at: [out + face * 0.2, 2.12, at], turn: [0, 0, face * -0.24], glow: 0.62 }); const high = Math.min(h - 0.32, 2.62), sign = [out + face * 0.06, high, at]; // its sign: a shape, no name
    const shape = n % 3 === 0 ? new THREE.TorusGeometry(0.19, 0.022, 7, 26) : n % 3 === 1 ? new THREE.TorusGeometry(0.2, 0.022, 7, 5) : new THREE.TorusGeometry(0.2, 0.022, 7, 22, 4.1); kit.add(shape, neon, { at: sign, turn: [0, Math.PI / 2, 0], glow: 1.3 }).halo(sign, 1.3, neon, 0.32);
  }
  for (let z = -6; z > END; z -= 17) for (const x of [-1.95, 1.95]) kit.add(kit.block(0.42, 0.07, 1.5, 0.03), '#75698f', { at: [x, 0.44, z - x] }).add(kit.block(0.3, 0.4, 0.1, 0.02), '#4d476e', { at: [x, 0.2, z - x - 0.5] }).add(kit.block(0.3, 0.4, 0.1, 0.02), '#4d476e', { at: [x, 0.2, z - x + 0.5] }).under(x, z - x, 0.9, 2);
  for (const z of [3.4, END + 1.4]) { const ring = new THREE.TorusGeometry(2.45, 0.07, 10, 60); kit.add(ring, '#6f679c', { at: [0, 1.35, z] }).add(new THREE.TorusGeometry(2.38, 0.014, 6, 60), '#ffc77c', { at: [0, 1.35, z], glow: 1.3 }); } // a round gate at each end
  // the towers round about, and other cars far off
  const town = townKit(), feet = []; for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1, z = 20 - i * 9 - 5 * r(), x = s * (17 + 62 * r() ** 1.4), top = -3 + 30 * r(), w = 4 + 4 * r(), y0 = CLOUDS - 16, tall = top - y0, row = (t, a) => [y0 + tall * t, w * a, w * 0.62 * a, 0.5 * (i % 3) * t]; town.leaf(x, z, i % 3 ? [0, 0.3, 0.55, 0.75, 0.9, 1].map((t) => row(t, 1.05 - 0.4 * t)) : [row(0, 1.15), row(0.4, 1.06), row(0.7, 0.86), row(0.9, 0.5), row(1, 0.06)], WALL[i % 4], Math.floor(r() * 9) / 9); if (i % 4 === 0) feet.push({ at: [x, top + 1, z], colour: '#ff5a48', size: 1.5 }); }
  town.mesh(kit, u, 'towers'); for (const [x, y, speed, colour] of [[-34, 3, 9, '#ffd9a8'], [-37, 5, -12, '#ff6a58'], [40, 8, 11, '#ffd9a8']]) for (let i = 0; i < 8; i++) feet.push({ at: [x, y + r(), -i * 45 * r()], colour, size: 1.3, speed }); lights(kit, u, feet);
}
function tree(kit, x, z) { const r = seeded(Math.round(z * 7) + 99); kit.add(kit.tube(0.42, 0.34, 0.42, 18), '#5b5684', { at: [x, 0.05, z], floor: false }).add(kit.tube(0.035, 0.06, 1.5, 7), '#5a4a5c', { at: [x, 0.9, z] }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.42 * Math.sqrt(i / 9), at = [x + d * Math.cos(a), 1.75 + 0.45 * r() + 0.3 * (1 - i / 9), z + d * Math.sin(a)]; kit.add(kit.ball(0.3 + 0.1 * r(), 10), i % 2 ? '#b57ba8' : '#8a6aa8', { at, thin: true }); if (i % 3 === 0) kit.halo([at[0], at[1] + 0.1, at[2] + 0.3], 0.28, '#ffd49a', 0.8); } }

export function whisperPlace({ calm = () => false } = {}) {
  const lamps = []; for (let z = 0, i = 0; z >= END; z -= LAMP, i++) lamps.push({ at: [i % 2 ? 1.76 : -1.76, 2.7, z], colour: '#ffb468', power: 1.5, reach: 1.7 });
  const kit = createKit({ sky: '#8088c0', soil: '#46365c', all: 0.62, sun: { from: [-0.45, 0.6, 0.66], colour: '#b8c0ee', power: 0.35 }, lamps, shadow: 0.35 }), u = air(), sky = nightSky(kit, { moon: [-0.16, 0.13] }); cloudSea(kit, u); breathe(u, sky, AIR.clear); build(kit, u);
  const far = lights(kit, u, Array.from({ length: 48 }, () => ({ colour: '#ffcf86', size: 0.5 })), { loose: true, name: 'far words' }); kit.done(); const shade = kit.group.getObjectByName('shadow');
  const outer = new THREE.Group(); outer.name = 'whisper street'; outer.add(kit.group); const near = new Map(), leaving = new Set(); let hung = [], at = 0, time = 0, now = null, room = 3, fresh = null; const goal = new THREE.Vector3();

  function drop(n, quick) { near.delete(n.h.w.id); for (const a of n.answers.values()) a.dispose(); n.answers.clear(); if (quick) n.word.dispose(); else leaving.add(n.word); }
  /** The words that hang there (words.js hang). */
  function set(list) { hung = list; for (const [id, n] of near) { const h = hung.find((x) => x.w.id === id); if (h) n.h = h; else drop(n); } }
  const fit = (word) => Math.min(1, room / word.wide);
  function answersOf(n, on, dt) { // those to the one before us stand over it, the newest lowest
    const list = on ? n.h.w.answers.slice(room < 2.6 ? -2 : -3).reverse() : []; for (const [id, a] of n.answers) if (!list.some((x) => x.id === id)) { a.much = a.much - dt * 2; if (a.much <= 0) { a.dispose(); n.answers.delete(id); } }
    list.forEach((x, i) => { let a = n.answers.get(x.id); if (!a) { a = createWord(x.text, 'answer'); a.much = 0; kit.group.add(a.mesh); n.answers.set(x.id, a); } a.much = Math.min(1, a.much + dt * 1.5); const k = 0.62 * Math.min(1, room / (a.wide * 0.62)); a.mesh.scale.setScalar(k); a.mesh.position.set(n.word.mesh.position.x, n.word.mesh.position.y + 0.42 + 0.32 * i, n.word.mesh.position.z); a.update(dt, calm()); });
  }
  const place = {
    group: outer, background: '#10142a', fog: ['#42385c', 60, 200], light: { key: 0.84, keyTint: 0xffd8ac, front: 4.2, frontTint: 0xffd6ac, rim: 3.0, rimTint: 0xb0bcf4, room: 1 },
    set, /** which one is read now, and how many metres a word may be wide */ show(h, wide = 3) { now = h?.w.id ?? null; room = wide; },
    /** Someone whispers: the word comes from the lips and floats down the street. */
    say(text) { fresh?.word.dispose(); const word = createWord(text, 'fresh'); kit.group.add(word.mesh); fresh = { word, at: 0, s: at, from: at, way: null, k: 0 }; },
    /** What becomes of it: 'left', with the one that hangs there now, or 'gone'. */
    end(way, h = null) { if (!fresh) return; if (way === 'left' && h) { fresh.way = 'left'; fresh.to = h; } else fresh.way = 'gone'; fresh.k = 0; fresh.start = fresh.word.mesh.position.clone(); },
    get fresh() { return fresh; }, get near() { return near.size; },
    /** s: where on the street one is. */
    walk(s) { at = s; outer.position.z = s; shade.position.z = -s; u.sea = u.gone; },
    update(dt) {
      time += dt; if (!calm()) u.time.value = time; const ease = 1 - Math.exp(-3.2 * dt);
      for (let i = 0; i < 48; i++) { const h = hung[i], d = h ? Math.abs(h.s - at) : 0; far.set(i, h?.x ?? 0, h?.y ?? 0, h ? -h.s : 0, h && d > SEEN - 5 ? 0.8 * Math.min(1, (d - SEEN + 5) / 5) : 0); }
      for (const h of hung) if (!near.has(h.w.id) && Math.abs(h.s - at) < SEEN && fresh?.to?.w.id !== h.w.id && near.size < 14) { const word = createWord(h.w.text, h.w.mine ? 'mine' : 'theirs'); word.much = 0; word.mesh.position.set(h.x, h.y, -h.s); word.mesh.scale.setScalar(0.8); kit.group.add(word.mesh); near.set(h.w.id, { h, word, answers: new Map() }); }
      for (const n of [...near.values()]) {
        const { h, word } = n, d = Math.abs(h.s - at), on = now === h.w.id, bob = calm() ? 0 : 0.05 * Math.sin(time * 0.7 + h.w.id); if (d > SEEN + 2) { drop(n, true); continue; }
        goal.set(on ? 0 : h.x, on ? 2.32 : h.y + bob, on ? -(at + 1.5) : -h.s); word.mesh.position.lerp(goal, ease); const k = on ? fit(word) : 0.8 * Math.min(1, 1.9 / word.wide); word.mesh.scale.setScalar(word.mesh.scale.x + (k - word.mesh.scale.x) * ease);
        const passed = h.s < at - 0.2 && !on ? Math.max(0, 1 - (at - h.s) / 2) : 1, much = (on ? 1 : now !== null && d < 4 ? 0.25 : 0.8) * Math.min(1, (SEEN - d) / 5) * passed * (fresh && fresh.way === null ? 0.3 : 1); word.much = word.much + (Math.max(0, much) - word.much) * ease; word.update(dt, calm()); answersOf(n, on, dt);
      }
      for (const w of [...leaving]) { w.mesh.position.y += dt * 0.6; w.much = w.much - dt * 0.8; w.update(dt, calm()); if (w.much <= 0) { w.dispose(); leaving.delete(w); } }
      if (fresh) { // from the mouth, on and up; then it waits for what becomes of it
        const f = fresh, m = f.word.mesh; f.at += dt; f.word.update(dt, calm()); if (f.way === null) { const t = smooth(Math.min(1, f.at / (calm() ? 0.6 : 3.2))); m.position.set(0, 1.55 + 0.8 * t, -(at + 0.3 + 2.2 * t)); m.scale.setScalar(fit(f.word) * (0.12 + 0.88 * t)); }
        else { f.k += dt / (calm() ? 0.5 : 1.6); const t = smooth(Math.min(1, f.k)); if (f.way === 'gone') { m.position.y = f.start.y + 1.4 * t; m.position.z = f.start.z - 5 * t; f.word.much = 1 - t; } else m.position.lerpVectors(f.start, goal.set(0, 2.32, -(at + 1.5)), t); if (f.k >= 1) { const h = f.to; fresh = null; if (h && !near.has(h.w.id)) { const word = createWord(h.w.text, 'mine'); word.update(9, false); word.mesh.position.copy(m.position); word.mesh.scale.copy(m.scale); kit.group.add(word.mesh); near.set(h.w.id, { h, word, answers: new Map() }); } f.word.dispose(); } }
      }
    },
    dispose() { for (const n of [...near.values()]) drop(n, true); for (const w of leaving) w.dispose(); leaving.clear(); fresh?.word.dispose(); fresh = null; kit.dispose(); outer.removeFromParent(); },
  };
  place.walk(0); place.update(0.001); return place;
}
