// What the furniture is made of (docs/MY_PLACE.md): one small shader for every piece. The light is worked out per corner by places/kit.js; this adds what one sees
// close by: the weave of linen, the sheen of velvet, the grain of wood, the veins of marble, and the window's light on what is polished. No lamps, no pictures to load.
import * as THREE from 'three';
import { ROOM } from './plan.js';

const KINDS = ['plain', 'linen', 'boucle', 'velvet', 'leather', 'metal', 'stone', 'glaze', 'leaf', 'woodx', 'woody', 'woodz'];
export const codeOf = (stuff) => Math.max(0, KINDS.indexOf(stuff));
/** Where the window is, for everything that mirrors it: from x, from y, to x, to y. */
export const PANE = new THREE.Vector4(ROOM.window[0], ROOM.window[1], ROOM.window[0] + ROOM.window[2], ROOM.window[1] + ROOM.window[3]);

export const NOISE = `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** Shared by all pieces of one flat. uniforms: shift = where the flat stands on the stage; glow = the colour of the window's light; lamp = that of the room's. */
export function furnitureMaterial(uniforms) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float stuff; varying float vStuff; varying vec3 vAt, vRoom, vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = stuff; vAt = position; vRoom = (modelMatrix * vec4(position, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 glow, lamp; varying float vStuff; varying vec3 vAt, vRoom, vOut;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vOut) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(cameraPosition - vRoom); float ndv = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - ndv, 3.0), k = floor(vStuff + 0.5);
        float near = 1.0 - smoothstep(0.0012, 0.0045, length(fwidth(vAt))); // what is finer than a pixel is left out, or it would flicker
        vec3 a = normalize(vec3(-0.15, 0.55, -1.0)), b = normalize(vec3(0.5, 1.0, 0.7)); float ha = max(dot(n, normalize(a + v)), 0.0), hb = max(dot(n, normalize(b + v)), 0.0);
        vec3 c = diffuseColor.rgb, add = vec3(0.0);
        if (k == 1.0) { float slub = noise3(vAt * vec3(46.0, 300.0, 46.0)) + noise3(vAt * vec3(300.0, 40.0, 300.0)); c *= 0.95 + 0.07 * noise3(vAt * 9.0) + near * 0.22 * (slub - 1.0); }
        else if (k == 2.0) { float curl = noise3(vAt * 95.0) * 0.6 + noise3(vAt * 210.0) * 0.4; c *= 0.97 + 0.08 * (noise3(vAt * 16.0) - 0.5) + mix(0.12, 0.62, near) * (curl - 0.5) + 0.22 * rim; }
        else if (k == 3.0) { float nap = noise3(vAt * vec3(7.0, 5.0, 7.0)); c *= 0.7 + 0.34 * nap; add = c * (2.6 * rim + 0.25 * pow(ha, 3.0)); }
        else if (k == 4.0) { c *= 0.86 + 0.2 * noise3(vAt * 11.0) + near * 0.12 * (noise3(vAt * 170.0) - 0.5); add = glow * (0.16 * pow(ha, 18.0) + 0.1 * rim) + lamp * 0.12 * pow(hb, 14.0); }
        else if (k == 5.0) { c *= 0.75; add = c * 0.7 * rim + (glow * 0.3 * pow(ha, 40.0) + lamp * 0.75 * pow(hb, 30.0)) * (0.15 + c); }
        else if (k == 6.0) { float w = noise3(vAt * 3.1) * 2.0 + noise3(vAt * 8.0), line = 1.0 - abs(sin(5.0 * (vAt.x + 0.6 * vAt.z + 0.3 * vAt.y) + 3.4 * w)); c *= 0.94 + 0.08 * w * 0.5; c = mix(c, c * 0.62 + 0.1 * dot(c, vec3(0.33)), 0.75 * pow(line, 9.0)); add = glow * (0.2 * pow(ha, 40.0) + 0.16 * rim) + lamp * 0.22 * pow(hb, 50.0); }
        else if (k == 7.0) { add = glow * (0.4 * pow(ha, 50.0) + 0.12 * rim) + lamp * 0.35 * pow(hb, 60.0); }
        else if (k == 8.0) { c *= 0.85 + 0.35 * noise3(vAt * 60.0); add = glow * 0.08 * pow(ha, 10.0) * c * 4.0; }
        else if (k > 8.5) { vec3 q = k == 9.0 ? vAt.yzx : k == 10.0 ? vAt.zxy : vAt; float ring = noise3(vec3(q.xy * 14.0, q.z * 0.9)), grain = noise3(vec3(q.xy * 170.0, q.z * 5.0)); c *= 0.84 + 0.3 * ring - 0.16 * pow(abs(sin(22.0 * ring)), 8.0) + near * 0.2 * (grain - 0.5); add = glow * (0.05 * pow(ha, 24.0) + 0.05 * rim) + lamp * 0.04 * pow(hb, 20.0); }
        diffuseColor.rgb = c + add; }`);
  };
  m.customProgramCacheKey = () => 'my-place-furniture';
  return m;
}

/** The floor's gloss: it mirrors the window, softer the further away. gloss: 0 to 1. */
export function shine(material, uniforms, gloss) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { gloss: { value: gloss }, pane: { value: PANE } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 glow, shift; uniform vec4 pane; uniform float gloss; varying vec3 vRoom;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 way = normalize(vRoom - cameraPosition); float up = -way.y; way.y = up; vec3 at = vRoom - shift;
        if (way.z < -0.01) { float t = (${(-ROOM.z).toFixed(2)} - at.z) / way.z; vec3 hit = at + way * t; float soft = 0.1 + 0.16 * t;
          float seen = smoothstep(pane.x - soft, pane.x + soft, hit.x) * (1.0 - smoothstep(pane.z - soft, pane.z + soft, hit.x)) * smoothstep(pane.y - soft, pane.y + soft, hit.y) * (1.0 - smoothstep(pane.w - soft, pane.w + soft, hit.y));
          diffuseColor.rgb += glow * gloss * seen * (0.08 + 0.6 * pow(1.0 - clamp(up, 0.0, 1.0), 4.0)) * (0.55 + 0.45 * smoothstep(0.2, 2.0, hit.y)); } }`);
  };
  material.customProgramCacheKey = () => 'my-place-floor';
}

/** What is behind the window is drawn only where one looks through it: from outside the room it would stand beside the walls. */
export function throughWindow(material, uniforms) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { pane: { value: PANE } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 shift; uniform vec4 pane; varying vec3 vRoom;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 from = cameraPosition - shift, to = vRoom - shift; float t = (${(-ROOM.z).toFixed(2)} - from.z) / (to.z - from.z); vec2 hit = mix(from, to, t).xy; if (from.z < ${(-ROOM.z).toFixed(2)} || hit.x < pane.x || hit.x > pane.z || hit.y < pane.y || hit.y > pane.w) discard; }`);
  };
  material.customProgramCacheKey = () => 'my-place-view';
}
