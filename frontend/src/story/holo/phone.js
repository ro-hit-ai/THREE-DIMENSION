// The phone of 2090 (docs/STORY.md): a thin sheet of glass in the right hand. It glows softly when it rings; open, a pane of light stands over it. What is said is on the page, not on the pane.
import * as THREE from 'three';
import { LIGHTS } from './light.js';

const WIDE = 0.074, HIGH = 0.152, THIN = 0.0045, ROUND = 0.012, LEAN = 0.5; // metres; LEAN: how far the fingers lie across it, radians
const GRIP = [0.3, 0.12, 0.13, 0.15, 0.2, 0.55], PANE = [0.19, 0.25];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), soft = (t) => t * t * (3 - 2 * t), near = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));

function sheet(w, h, r) { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; }

// Light only: it is added to what is behind it. kind 0: the soft glow round the phone; 1: the screen; 2: the pane, with a voice as a quiet line.
const shine = (kind, colour) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { much: { value: 0 }, time: { value: 0 }, core: { value: new THREE.Color(colour.core) }, edge: { value: new THREE.Color(colour.edge) } }, defines: { KIND: kind },
  vertexShader: 'varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * ( KIND == 0 ? modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) + vec4( position.xy, 0.05, 0.0 ) : modelViewMatrix * vec4( position, 1.0 ) ); }', // the glow always faces the one who looks
  fragmentShader: `uniform float much, time; uniform vec3 core, edge; varying vec2 at;
    float line( float d, float w ) { return 1.0 - smoothstep( w, w + fwidth( d ) * 1.5, abs( d ) ); }
    void main() {
      vec3 c;
      #if KIND == 0
        float r = length( at ); c = mix( edge, core, r ) * pow( max( 0.0, 1.0 - r ), 2.4 ) * 0.5;
      #elif KIND == 1
        c = core * ( 0.10 + 0.10 * ( 1.0 - at.y ) ) + edge * 0.22 * exp( -dot( at * vec2( 1.0, 2.0 ), at * vec2( 1.0, 2.0 ) ) * 5.0 );
      #else
        vec2 q = abs( at ); float rim = max( q.x, q.y ), side = smoothstep( 0.80, 1.0, rim );
        float say = ( 0.10 + 0.12 * sin( time * 1.7 ) * sin( time * 0.6 ) ) * exp( -at.x * at.x * 5.0 ), wave = at.y + 0.12 - say * sin( at.x * 17.0 - time * 2.6 );
        float ring = line( length( ( at - vec2( 0.0, 0.42 ) ) * vec2( 0.76, 1.0 ) ) - 0.24, 0.008 ), body = 0.09 + 0.03 * sin( at.y * 62.0 + time * 1.1 ) + 0.10 * smoothstep( 1.0, -1.0, at.y );
        float lines = line( at.y + 0.52, 0.008 ) * step( q.x, 0.62 ) + line( at.y + 0.66, 0.008 ) * step( abs( at.x + 0.16 ), 0.46 );
        c = core * body + edge * ( 0.42 * side * side + 0.6 * ring + 0.7 * line( wave, 0.012 ) * step( q.x, 0.7 ) + 0.28 * lines );
        c *= 1.0 - smoothstep( 0.985, 1.0, rim );
      #endif
      gl_FragColor = vec4( c * much, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** A phone in the avatar's right hand: { ring(), open(), close(), update(dt), dispose(), object3d, state }. calm: nothing swells, it is simply there. */
export function createHoloPhone(avatar, { calm = false } = {}) {
  const colour = LIGHTS.phone, root = new THREE.Group(); root.name = 'holo-phone'; root.visible = false;
  const body = new THREE.ExtrudeGeometry(sheet(WIDE, HIGH, ROUND), { depth: THIN, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -THIN / 2);
  const glass = new THREE.Mesh(body, [new THREE.MeshStandardMaterial({ color: '#cfe0ea', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false }), new THREE.MeshStandardMaterial({ color: '#f4e9d2', roughness: 0.25, emissive: colour.edge, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 })]);
  const flat = (w, h, kind) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shine(kind, colour)); m.renderOrder = 5; return m; };
  const screen = flat(WIDE * 0.92, HIGH * 0.95, 1), glow = flat(0.46, 0.46, 0), pane = flat(...PANE, 2); screen.position.z = THIN / 2 + 0.0006; glow.position.z = -0.004;
  pane.geometry.translate(0, PANE[1] / 2, 0); pane.position.set(0, HIGH / 2 + 0.012, 0.004); pane.rotation.x = 0.5; root.add(glass, screen, glow, pane);
  for (const m of [glass, screen, glow, pane]) m.castShadow = m.receiveShadow = false;
  let state = 'closed', mine = false, time = 0, up = 0, lit = 0, wide = 0; // up: 0 the arm hangs, 1 low before the body (it rings), 2 before the chest
  const eye = V(), faces = V(), top = V(), side = V();
  const carry = {
    fresh: true, k: 0, grip: GRIP, head: [0.17, -0.05, 0],
    /** Low before the body when it rings, before the chest when open; the screen looks at the eyes. */
    where(arms) {
      const h = soft(Math.max(0, Math.min(1, up - 1))), from = arms.shoulder('r'), mid = arms.shoulder('l').lerp(from, 0.5), long = arms.length('r'), point = V(mid.x - 0.09 + 0.02 * h, from.y - long * (0.56 - 0.3 * h), from.z + long * (0.55 + 0.06 * h));
      eye.copy(arms.mouth()); eye.y += 0.07; faces.copy(eye).sub(point).normalize().lerp(V(0, 0.45, -0.9), 0.35).normalize(); top.set(0, 1, 0).addScaledVector(faces, -faces.y).normalize(); side.crossVectors(top, faces); // side: away from the thumb
      if (side.x < 0) side.negate();
      return { point, part: 'palm', faces, fingers: top.clone().multiplyScalar(Math.cos(LEAN)).addScaledVector(side, Math.sin(LEAN)), straight: 0.25, pole: V(-0.55, -1, -0.2) };
    },
    /** Hangs it on the hand: the screen away from the palm, the fingers across its back. */
    taken({ palm, hang }) {
      const z = V(1, 0, 0), y = V(0, -Math.cos(LEAN), Math.sin(LEAN)), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z));
      const p = palm.clone().add(V(0.031, 0, 0)).addScaledVector(y, 0.028);
      hang.bone.add(root); root.position.copy(p.applyQuaternion(hang.turn).multiplyScalar(hang.scale)); root.quaternion.copy(hang.turn).multiply(q); root.scale.setScalar(hang.scale);
    },
  };
  const take = () => { mine = true; carry.fresh = true; avatar.setCarry?.(carry); };
  return {
    object3d: root, get state() { return state; },
    /** It lights up, low in the hand. */
    ring() { if (state === 'closed') take(); state = 'rings'; },
    /** Up before the chest, with the pane of light over it. */
    open() { if (state === 'closed') take(); state = 'open'; },
    close() { state = 'closed'; },
    /** Away at once: something else is taken into the hand. */
    drop() { state = 'closed'; mine = false; up = wide = lit = carry.k = 0; root.visible = false; },
    update(dt) {
      time += dt; const goal = state === 'open' ? 2 : state === 'rings' ? 1 : 0;
      if (state === 'closed' && wide > 0.02) wide = near(wide, 0, dt / 0.3); // first the pane folds, then the arm goes down
      else up = near(up, goal, dt / 0.6); if (state !== 'closed') wide = near(wide, state === 'open' && up > 1.6 ? 1 : 0, dt / 0.55);
      lit = near(lit, goal ? 1 : 0, dt / 0.5); carry.k = soft(Math.min(1, up)); root.visible = carry.k > 0.12; if (mine && goal === 0 && up === 0 && carry.k === 0) { mine = false; avatar.setCarry?.(null); } // only ours: something else may be in the hand
      const swell = state === 'rings' && !calm ? 0.55 + 0.45 * Math.sin(time * 4.2) : 0.6, w = soft(wide); // less than once a second
      glow.material.uniforms.much.value = lit * (state === 'rings' ? swell : 0.35); screen.material.uniforms.much.value = lit * (0.55 + 0.6 * swell); pane.visible = w > 0.01; pane.scale.set(0.6 + 0.4 * w, Math.max(0.01, w), 1); pane.material.uniforms.much.value = w;
      for (const m of [glow, screen, pane]) m.material.uniforms.time.value = calm ? time * 0.4 : time;
    },
    dispose() { if (mine) avatar.setCarry?.(null); mine = false; root.removeFromParent(); for (const m of [glass, screen, glow, pane]) { m.geometry.dispose(); for (const one of [m.material].flat()) one.dispose(); } },
  };
}
