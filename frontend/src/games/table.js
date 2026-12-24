// Tic-tac-toe on the stage (docs/GAMES.md): a café table with the board on it, two chairs, both sitting there, and the camera over the board. Built when it is
// first needed and kept. The rules are in tictactoe.js.
import * as THREE from 'three';
import { createKit } from '../places/kit.js';
import { chair } from '../places/things.js';
import { SEAT } from '../world/seats.js';
import { fitCamera } from './fit.js';

const TOP = 0.76, CELL = 0.115, FROM = 0.6, YAW = 1.3; // the table's top; between two fields; how far from the board one sits, and how one is turned: a little toward the camera
const SEATS = [-1, 1].map((s) => ({ x: s * FROM * Math.sin(YAW), z: -FROM * Math.cos(YAW), yaw: -s * YAW, spot: { side: s < 0 ? -1 : 1, gap: 0.42, ahead: 0.16 } }));
/** Where field `cell` is on the table; the first is at the back on the left, as both see it on their screen. */
export const fieldAt = (cell) => [((cell % 3) - 1) * CELL, (Math.floor(cell / 3) - 1) * CELL];
/** Where that is for whoever sits on the left (0) or the right (1): for avatar.play('reach'). */
export function reachTo(cell, seat) {
  const p = SEATS[seat], [x, z] = fieldAt(cell), dx = x - p.x, dz = z - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  return { ahead: dx * s + dz * c, side: dx * c - dz * s, high: TOP + 0.03 };
}

function build() {
  const kit = createKit({ sky: '#fff8ee', soil: '#c9a27c', all: 0.86, shadow: 0 }), wood = '#a56f42';
  kit.under(0, 0, 1.5, 1.5, 0.5).add(kit.tube(0.4, 0.4, 0.035, 40), wood, { at: [0, TOP - 0.0175, 0] }).add(kit.tube(0.385, 0.36, 0.02, 40), '#6d4425', { at: [0, TOP - 0.04, 0] }).add(kit.tube(0.028, 0.034, 0.7, 12), '#23211f', { at: [0, 0.37, 0] })
    .add(kit.turned([[0.001, 0.05], [0.06, 0.045], [0.22, 0.015], [0.23, 0], [0.001, 0]], 24), '#23211f');
  const wide = CELL * 3 + 0.03; kit.add(kit.box(wide, 0.014, wide), '#f3e3c3', { at: [0, TOP + 0.007, 0] });
  for (const d of [-0.5, 0.5]) kit.add(kit.box(CELL * 2.9, 0.004, 0.007), '#5b3a22', { at: [0, TOP + 0.016, d * CELL] }).add(kit.box(0.007, 0.004, CELL * 2.9), '#5b3a22', { at: [d * CELL, TOP + 0.016, 0] });
  for (const p of SEATS) chair(kit, p.x, p.z, p.yaw + Math.PI);
  kit.done(); kit.group.name = 'game-table'; kit.group.getObjectByName('shadow').visible = false; // the place has one already
  return kit;
}

/**
 * @param cover () -> what lies over the picture, see fit.js; onField (cell): one was pointed at
 */
export function createTable({ stage, remote, getAvatar, cover, onField }) {
  let kit = null, pieces = [], glow = null, on = false, shown = '', time = 0, won = null, down = null;
  const canvas = stage.renderer.domElement, ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + 0.014)), hit = new THREE.Vector3();
  const place = (id) => SEATS[id === 'me' ? 0 : 1];
  function make() {
    kit = build();
    const bar = new THREE.BoxGeometry(CELL * 0.86, 0.016, 0.02), ring = new THREE.TorusGeometry(CELL * 0.31, 0.0095, 10, 32).rotateX(Math.PI / 2), red = new THREE.MeshStandardMaterial({ color: '#d8452f', roughness: 0.45 }), blue = new THREE.MeshStandardMaterial({ color: '#2468b8', roughness: 0.45 }); kit.keep(bar, ring, red, blue);
    for (let i = 0; i < 9; i++) {
      const [x, z] = fieldAt(i), cross = new THREE.Group(), o = new THREE.Mesh(ring, blue); for (const a of [1, -1]) { const m = new THREE.Mesh(bar, red); m.rotation.y = (a * Math.PI) / 4; cross.add(m); }
      const p = { cross, ring: o, at: null }; for (const m of [cross, o]) { m.position.set(x, 0, z); m.visible = false; kit.group.add(m); } pieces.push(p);
    }
    glow = new THREE.Mesh(new THREE.PlaneGeometry(CELL * 0.92, CELL * 0.92).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, opacity: 0.45, depthWrite: false })); glow.visible = false; kit.keep(glow.geometry, glow.material); kit.group.add(glow);
  }
  const field = (e) => {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), stage.camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    const x = Math.round(hit.x / CELL) + 1, y = Math.round(hit.z / CELL) + 1; return x >= 0 && x < 3 && y >= 0 && y < 3 ? y * 3 + x : null;
  };
  const press = (e) => { down = e.isPrimary && !e.button ? [e.clientX, e.clientY] : null; }, let_go = (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return; const f = field(e); if (f !== null) onField(f); }, over = (e) => { if (e.pointerType === 'mouse') api.point(field(e)); };
  let free = () => false;
  const api = {
    get on() { return on; },
    /** may (cell) -> whether one may put something there now */
    begin(may) {
      if (on) return; if (!kit) make();
      on = true; free = may; shown = ''; stage.scene.add(kit.group); remote.ride(place, { pets: true });
      canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointerup', let_go); canvas.addEventListener('pointermove', over);
    },
    end(theirs = null) {
      if (!on) return; on = false; kit.group.removeFromParent(); api.clear(); api.point(null); getAvatar().setSit?.(null); theirs?.setSit?.(null); stage.standAt(null); remote.ride(null);
      canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointerup', let_go); canvas.removeEventListener('pointermove', over);
    },
    point(cell) { if (!glow) return; const may = cell !== null && free(cell); glow.visible = may; canvas.style.cursor = may ? 'pointer' : ''; if (may) { const [x, z] = fieldAt(cell); glow.position.set(x, TOP + 0.0165, z); } },
    /** A piece comes down after `wait` seconds, when the hand is there. */
    put(cell, cross, wait) { const p = pieces[cell]; p.at = time + wait; p.now = cross ? p.cross : p.ring; },
    /** The three that won, or null. */
    win(line) { won = line && { line, at: time + 1 }; },
    clear() { won = null; for (const p of pieces) { p.at = null; p.cross.visible = p.ring.visible = false; } },
    tick(dt, theirs, calm) {
      if (!on) return; time += dt; shown = fitCamera(stage, cover(), { wide: 2.05, high: 1.6, at: 0.86, tilt: Math.PI / 6, more: 0.3 }, shown); getAvatar().setSit?.(SEAT); theirs?.setSit?.(SEAT);
      pieces.forEach((p, i) => {
        if (p.at === null) return;
        const t = time - p.at, m = p.now; m.visible = t >= 0; if (t < 0) return;
        const wins = won && time > won.at && won.line.includes(i), hop = wins && !calm ? Math.max(0, Math.sin((time - won.at) * 5 - won.line.indexOf(i) * 0.7)) : 0;
        m.position.y = TOP + 0.025 + 0.05 * Math.max(0, 1 - t / 0.12) + 0.022 * hop; m.scale.setScalar(wins ? 1.12 : 1);
      });
    },
  };
  return api;
}
