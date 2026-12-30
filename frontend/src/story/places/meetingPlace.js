// What stands in the old city for the meeting with Noor (docs/STORY.md): Zoya's car, which opens for him with a way of light, and the trail he would take past us. Each shows by itself that it can be used.
import * as THREE from 'three';
import { FINISH } from '../../places/kit.js';
import { createFlyer } from './flyer.js';

const CAR = [-1.28, 0.3, -6.7, 0.16], DOOR = [-0.75, 0.42, -4.75], FEET = [0.2, 0.03, -3.35]; // where it hovers; the way of light, from the car down to Noor
const TRAIL = [[0.42, -1.5], [0.28, -0.95], [0.5, -0.4], [0.34, 0.15], [0.56, 0.7], [0.4, 1.25], [0.62, 1.8], [0.46, 2.4]]; // paw prints, past us

export function meetingPlace(kit, { calm = () => false } = {}) {
  const flyer = createFlyer(), car = new THREE.Group(); car.name = 'car'; car.add(flyer.group); car.position.set(CAR[0], CAR[1], CAR[2]); car.rotation.y = CAR[3]; kit.group.add(car); flyer.night(0.9);
  const own = { much: { value: 0 }, time: { value: 0 } }, w = 0.42, across = new THREE.Vector3(FEET[2] - DOOR[2], 0, DOOR[0] - FEET[0]).normalize().multiplyScalar(w), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([DOOR, FEET].flatMap((p) => [-1, 1].flatMap((s) => [p[0] + s * across.x, p[1], p[2] + s * across.z])), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]);
  const way = kit.mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: own, vertexShader: 'varying vec2 on; void main() { on = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float much, time; varying vec2 on; void main() { float x = abs(on.x * 2.0 - 1.0), come = 1.0 - smoothstep(much * 1.25 - 0.25, much * 1.25, on.y); vec3 k = vec3(1.0, 0.72, 0.34) * come * (0.32 * (1.0 - x * x) + 0.75 * smoothstep(0.86, 0.93, x) * (1.0 - smoothstep(0.95, 1.0, x)) + 0.16 * smoothstep(0.7, 1.0, fract(on.y * 5.0 - time * 0.5))); gl_FragColor = vec4(k * min(1.0, much * 3.0), 1.0); ${FINISH} }` }), 'way of light'); way.renderOrder = 12;
  // the prints: one square each, with how far along the trail it is
  const at = [], uv = [], nth = [], index = []; TRAIL.forEach(([x, z], i) => { const s = 0.13; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { at.push(x + s * a, 0.02, z + s * b); uv.push(a, b); nth.push(i); } const k = i * 4; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); });
  const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); t.setAttribute('nth', new THREE.Float32BufferAttribute(nth, 1)); t.setIndex(index); const free = { much: { value: 0 }, ready: { value: 0 }, time: own.time };
  const trail = kit.mesh(t, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: free, vertexShader: 'attribute float nth; varying vec2 on; varying float n; void main() { on = uv; n = nth; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float much, ready, time; varying vec2 on; varying float n;
      float spot(vec2 c, vec2 r) { return 1.0 - smoothstep(0.72, 1.0, length((on - c) / r)); }
      void main() { float a = max(spot(vec2(0.0, -0.32), vec2(0.5, 0.42)), max(max(spot(vec2(-0.56, 0.22), vec2(0.2, 0.27)), spot(vec2(0.56, 0.22), vec2(0.2, 0.27))), max(spot(vec2(-0.2, 0.56), vec2(0.2, 0.28)), spot(vec2(0.2, 0.56), vec2(0.2, 0.28)))));
        float walks = 0.5 + 0.5 * sin(time * 1.5 - n * 0.8), k = ready * (0.16 + 0.2 * walks) + 0.95 * smoothstep(n - 0.5, n + 0.5, much * ${TRAIL.length.toFixed(1)}); gl_FragColor = vec4(vec3(1.0, 0.7, 0.3) * a * min(1.0, k), 1.0); ${FINISH} }` }), 'trail'); trail.renderOrder = 12;
  let time = 0, on = 0, wantOn = 0, home = 0, go = 0; const want = { home: 0, free: 0 };
  return {
    spots: { home: [CAR[0] + 0.62, 1.12, CAR[2] + 0.9], free: [0.38, 0.03, -1.5], car: [CAR[0] + 0.25, 0, CAR[2] + 1.7] }, group: car,
    /** Whether they can be used now; how far each is, 0 to 1. */
    ready(k) { wantOn = k ? 1 : 0; }, far(id, k) { if (id in want) want[id] = k; },
    update(dt) {
      time += dt; const near = (a, b, by) => a + (b - a) * (1 - Math.exp(-by * dt)); on = near(on, wantOn, 1.5); home = near(home, want.home, 9); go = near(go, want.free, 9);
      own.time.value = calm() ? 0 : time; own.much.value = home; free.much.value = go; free.ready.value = on; way.visible = home > 0.01; trail.visible = on > 0.01 || go > 0.01;
      flyer.warm(0.25 + on * (calm() ? 0.2 : 0.2 + 0.12 * Math.sin(time * 1.5)) + 0.6 * home); flyer.open(home); car.position.y = CAR[1] + (calm() ? 0 : 0.03 * Math.sin(time * 0.9)) - 0.12 * home;
    },
    dispose() { flyer.dispose(); },
  };
}
