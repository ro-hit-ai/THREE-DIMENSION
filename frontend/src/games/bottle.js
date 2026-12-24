// The bottle for truth or dare (docs/GAMES.md): it lies on the ground before the avatars, turns, and stops at whoever is next.
import * as THREE from 'three';
import { fitCamera } from './fit.js';

const Z = 1.2; // before the middle of the arc
/** How far a turn lasting `span` seconds has come after t: quick at first, then slower and slower. */
export const turned = (t, span) => 1 - (1 - Math.min(1, Math.max(0, t / span))) ** 3;

export function createBottle({ stage, cover, calm }) {
  let made = null, on = false, shown = '', from = 0, to = 0, t = 0, span = 0;
  function make() {
    const g = new THREE.Group(), glass = new THREE.MeshStandardMaterial({ color: '#2f8f5b', roughness: 0.18, metalness: 0.05 }), paper = new THREE.MeshStandardMaterial({ color: '#f6ead0', roughness: 0.8 }), cork = new THREE.MeshStandardMaterial({ color: '#e23b2e', roughness: 0.6 });
    const shape = [[0.001, -0.24], [0.066, -0.24], [0.074, -0.22], [0.074, 0.03], [0.06, 0.09], [0.028, 0.15], [0.026, 0.24], [0.001, 0.24]].map(([x, y]) => new THREE.Vector2(x, y));
    const add = (geo, m) => { const o = new THREE.Mesh(geo.rotateX(Math.PI / 2), m); o.castShadow = true; g.add(o); return o; };
    add(new THREE.LatheGeometry(shape, 24), glass); add(new THREE.CylinderGeometry(0.0755, 0.0755, 0.13, 24, 1, true).translate(0, -0.1, 0), paper); add(new THREE.CylinderGeometry(0.029, 0.029, 0.05, 14).translate(0, 0.25, 0), cork); // it points along +z
    const shade = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32).scale(0.24, 0.62, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })); shade.position.y = -0.066; g.add(shade);
    g.scale.setScalar(1.5); g.position.set(0, 0.112, Z); return g;
  }
  return {
    get on() { return on; },
    begin() { if (on) return; made ??= make(); on = true; shown = ''; stage.scene.add(made); },
    end() { if (!on) return; on = false; made.removeFromParent(); stage.standAt(null); },
    /** Turns, and stops toward x, z after so many seconds. */
    spin(x, z, seconds) { const aim = Math.atan2(x, z - Z), now = ((from + (to - from) * turned(t, span || 1)) % (2 * Math.PI)); from = now; to = now + ((aim - now) % (2 * Math.PI)) + (calm() ? 0 : 2 * Math.PI * 4); t = 0; span = seconds; },
    /** wide: metres the avatars take */
    tick(dt, wide) { if (!on) return; t += dt; made.rotation.y = from + (to - from) * turned(t, span || 1); shown = fitCamera(stage, cover(), { wide, high: 2.75, at: 0.68, tilt: 0.26, more: 0.75 }, shown); },
  };
}
