// The light of a small photo studio, built in code: a large soft lamp in front, a weaker one on the other side, a strip behind for an edge on
// hair and shoulders, all in a pale room. It is turned into an environment map once at the start; surfaces get soft light and the eyes
// get lamps to reflect. One directional key light on top casts the shadow.
import * as THREE from 'three';

// Only the highlights are rolled off, towards white, as on film. The ready-made curves either shift the photo's colours or push dark hair and
// beards to plain black, so this one only adds a little depth to the shadows and leaves the middle as it is.
export const SOFT_HIGHLIGHTS = /* glsl */`vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float low = min( color.r, min( color.g, color.b ) );
  color -= 0.45 * ( low < 0.08 ? low - 6.25 * low * low : 0.04 );
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak <= 0.72 ) return color;
  float mapped = 1.0 - 0.0784 / ( peak - 0.72 + 0.28 );
  color *= mapped / peak;
  return mix( color, vec3( mapped ), 1.0 - 1.0 / ( 0.15 * ( peak - mapped ) + 1.0 ) );
}`;
/** Call before the first picture is drawn. */
export function useSoftHighlights(renderer) {
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment, plain = /vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/;
  if (plain.test(chunk)) THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(plain, SOFT_HIGHLIGHTS);
  renderer.toneMapping = THREE.CustomToneMapping;
}

export function studioEnvironment(renderer) {
  const room = new THREE.Scene();
  const glow = (v, tint = 0xffffff) => new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(v), side: THREE.DoubleSide });
  room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), glow(0.3, 0xf4f6fa)));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9.5, 32), glow(0.42, 0xf9ece0));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -2; room.add(floor);
  const lamp = (w, h, pos, v, tint) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(v, tint));
    m.position.set(...pos); m.lookAt(0, 0, 0); room.add(m);
  };
  // The room itself is dimmer, so the lamps shape the face rather than light from everywhere evening it out.
  // the key softbox stands well to the side and above, the fill on the other side is weaker (about 1 to 3), so the face has shape:
  // a soft shadow beside the nose, under the brows and under the chin. Straight from the front the light was even and the face flat.
  lamp(3.6, 3.6, [5.2, 3.8, 2.6], 6.5, 0xfff3e6);
  lamp(3, 4, [-5.5, 1.5, 3.5], 1.7, 0xf8f6f6);
  lamp(1.4, 5, [-4, 2.5, -5], 8, 0xf4f8ff);
  lamp(1.4, 5, [4.5, 2.5, -4.5], 6, 0xffffff);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(room, 0.02, 0.1, 40).texture;
  pmrem.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return env;
}

// The lamps for each look (avatar/drawing.js): the stylized one is warmer and softer, with more light in the shade.
export const LOOK_LAMPS = {
  realistic: { key: 0xffefdf, power: 2.0, sky: 0xfffaf4, floor: 0xd8c4b4, around: 0.34 },
  stylized: { key: 0xffe9d0, power: 2.0, sky: 0xfff3e4, floor: 0xe0c3ab, around: 0.45 },
};

/** Returns { key, front, rims, setLook }: the main lamp, the soft one in front and the two behind, for the light that follows the mood (living/light.js); setLook(name) sets the lamps of a look.
 * Their order is fixed: shaders read them by number (avatar/drawing.js takes the two behind, dark hair the first). */
export function addStudioLights(scene) {
  const plain = LOOK_LAMPS.realistic, around = new THREE.HemisphereLight(plain.sky, plain.floor, plain.around);
  scene.add(around);
  const key = new THREE.DirectionalLight(plain.key, plain.power);
  key.position.set(3.4, 4.6, 2.4); // from the same side as the key softbox: about 55 degrees round and 50 up
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.005; // 0.02 (2 cm) moved the shadow test so far out that nose and brows cast no shadow on the face
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2, bottom: -2, near: 0.5, far: 14 }); // just the avatar: finer shadows on the face
  scene.add(key, key.target);
  key.target.position.set(0, 1, 0);
  const [front, ...rims] = [[0xe8eeff, 0.28, [-3, 2, 1.5]], [0xf2f6ff, 1.0, [-2.2, 3, -3.5]], [0xfff4e8, 0.6, [2.8, 2.6, -3]]].map(([colour, power, at]) => {
    const l = new THREE.DirectionalLight(colour, power);
    l.position.set(...at); scene.add(l);
    return l;
  });
  return {
    key, front, rims,
    setLook(name) {
      const l = LOOK_LAMPS[name] ?? plain;
      key.color.set(l.key); key.intensity = l.power; around.color.set(l.sky); around.groundColor.set(l.floor); around.intensity = l.around;
    },
  };
}
