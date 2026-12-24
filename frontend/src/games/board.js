// The big board on the stage for draw and guess (docs/GAMES.md): a white board on an easel, with everyone beside it, or under it on a phone. Its picture is
// painted only when a line comes in. The rules are in drawGuess.js.
import * as THREE from 'three';
import { createKit } from '../places/kit.js';
import { COLOURS, HIGH, WIDTHS } from './drawGuess.js';
import { fitCamera } from './fit.js';

const W = 1.9, H = (W * HIGH) / 1000, BACK = -0.5;
/** Where number k stands beside the board: whoever draws is 0, with the board at the right hand; then the others left and right of it in turn. */
export function besideBoard(k) { const s = k % 2 ? -1 : 1, i = k >> 1; return { x: s * (W / 2 + 0.42 + 0.6 * i), z: -0.12 + 0.36 * i, yaw: -s * (0.3 + 0.1 * i) }; }

/** Paints strokes on a canvas of any size, a part at a time. */
export function createPainter(canvas) {
  const g = canvas.getContext('2d'), k = canvas.width / 1000; let last = null, colour = 0, width = 0;
  const clear = () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height); last = null; };
  clear(); g.lineCap = g.lineJoin = 'round';
  return {
    clear,
    ink(list) {
      for (let i = 0; i < list.length;) {
        if (list[i] === -1) { colour = list[i + 1]; width = list[i + 2]; last = null; i += 3; continue; }
        const x = list[i] * k, y = list[i + 1] * k; g.strokeStyle = COLOURS[colour]; g.lineWidth = WIDTHS[width] * k; g.beginPath(); g.moveTo(...(last ?? [x, y])); g.lineTo(x + (last ? 0 : 0.01), y); g.stroke(); last = [x, y]; i += 2;
      }
    },
  };
}

/** @param drawer () -> 'me' or an id: who draws now; cover () see fit.js */
export function createBoard({ stage, remote, cover, drawer }) {
  let kit = null, painter = null, canvas = null, map = null, on = false, shown = '', hold = null;
  const tall = () => stage.camera.aspect < 0.8;
  const place = (id) => { if (tall()) return null; const ids = ['me', ...remote.ids], first = drawer(), row = ids.includes(first) ? [first, ...ids.filter((x) => x !== first)] : ids; return besideBoard(Math.max(0, row.indexOf(id))); };
  function make() {
    kit = createKit({ sky: '#fff8ee', soil: '#c9a27c', all: 0.9, shadow: 0 }); const wood = '#9a6539', c = Object.assign(document.createElement('canvas'), { width: 1000, height: HIGH }); painter = createPainter(canvas = c);
    for (const [w, h, x, y] of [[W + 0.12, 0.06, 0, H / 2 + 0.03], [W + 0.12, 0.06, 0, -H / 2 - 0.03], [0.06, H, W / 2 + 0.03, 0], [0.06, H, -W / 2 - 0.03, 0]]) kit.add(kit.box(w, h, 0.05), wood, { at: [x, y, 0], floor: false });
    kit.add(kit.box(W + 0.04, H + 0.04, 0.02), '#6d4425', { at: [0, 0, -0.02], floor: false }).add(kit.box(W * 0.7, 0.025, 0.09), wood, { at: [0, -H / 2 - 0.06, 0.05], floor: false });
    ['#e23b2e', '#2f7de1', '#3aa655'].forEach((colour, i) => kit.add(kit.tube(0.011, 0.011, 0.13, 8), colour, { at: [-0.25 + i * 0.2, -H / 2 - 0.035, 0.06], turn: [0, 0, Math.PI / 2], floor: false }));
    kit.done(); kit.group.name = 'game-board'; kit.group.getObjectByName('shadow').visible = false;
    map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false })); face.position.z = 0.006; face.name = 'drawing'; kit.keep(face.geometry, face.material, map); kit.group.add(face);
    const legs = hold = new THREE.Group(), leg = new THREE.CylinderGeometry(0.022, 0.026, 1, 8).translate(0, -0.5, 0), dark = new THREE.MeshStandardMaterial({ color: '#7b4d2a', roughness: 0.8 }); kit.keep(leg, dark);
    for (const [x, turn] of [[-0.6, -0.1], [0.6, 0.1]]) { const m = new THREE.Mesh(leg, dark); m.position.set(x, -H / 2, -0.04); m.rotation.z = turn; legs.add(m); } const m = new THREE.Mesh(leg, dark); m.position.set(0, -H / 2, -0.04); m.rotation.x = 0.35; legs.add(m); kit.group.add(legs);
  }
  return {
    get on() { return on; },
    get painter() { return painter; },
    begin() { if (on) return; if (!kit) make(); on = true; shown = ''; stage.scene.add(kit.group); remote.ride(place, { pets: true }); },
    end() { if (!on) return; on = false; kit.group.removeFromParent(); stage.standAt(null); remote.ride(null); },
    ink(list) { if (painter) { painter.ink(list); map.needsUpdate = true; } },
    wipe() { if (painter) { painter.clear(); map.needsUpdate = true; } },
    /** Something else on it than strokes: draw (g, width, height). */
    paint(draw) { if (!canvas) return; const g = canvas.getContext('2d'); g.save(); draw(g, canvas.width, canvas.height); g.restore(); map.needsUpdate = true; },
    /** Who draws has changed, or someone came. */
    tick(people) {
      if (!on) return;
      const up = tall(), y = up ? 1.95 + H / 2 : 0.82 + H / 2; kit.group.position.set(0, y, up ? -0.75 : BACK); hold.scale.y = y - H / 2;
      const side = Math.ceil(Math.min(people, 6) / 2), wide = up ? W + 0.15 : W + 1.75 + 1.2 * (side - 1);
      shown = fitCamera(stage, cover(), up ? { wide, high: 2.15, at: 2.3 } : { wide, high: 2.15, at: 1.12, tilt: 0.06, more: 0.35 }, shown);
    },
  };
}
