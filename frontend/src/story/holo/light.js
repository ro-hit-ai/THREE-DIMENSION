// What a hologram looks like (docs/STORY.md): light one sees through, brighter at its edges, with fine lines that rise slowly. One look for all of them; only the colour differs.
import * as THREE from 'three';

/** Warm gold for Noor, pale ivory and a little blue for the others, and the phone. core: where one looks straight at it; edge: along its rim. */
export const LIGHTS = { noor: { core: '#f07a08', edge: '#ffbe4a' }, pale: { core: '#8fb0cf', edge: '#f2ead8' }, phone: { core: '#a9c4d8', edge: '#fff3dc' } };

// A leaf of hair parts into locks towards its tip. holoHair: across it (-1 … 1) and along it (0 … 1); 0, 0 where there is no hair.
// Where a lock is hardly wider than a dot of the screen the leaf ends in one point instead of two: finer, it would only be rough.
const LOCKS = 'float holoFar = saturate( fwidth( vHair.x ) * 4.0 - 0.4 ), holoLock = mix( abs( fract( vHair.x * 2.0 + 0.5 ) - 0.5 ) * 2.0, abs( vHair.x ), holoFar ); if ( vHair.y > 0.0 && holoLock > 1.25 - 0.95 * vHair.y ) discard;\n';
const VERTEX = '\nvHolo = position; vec4 holoAt = vec4( transformed, 1.0 ); vHoloY = ( modelMatrix * holoAt ).y; vHair = holoHair;';
const HEAD = 'uniform vec3 holoCore, holoEdge; uniform float holoMood, holoSolid, holoTime, holoStrength, holoLines; varying vec3 vHolo; varying float vHoloY; varying vec2 vHair;\n';
// The colour of the shape (vertex colours, lit by the place) is what it is when it is real; as light only its brightness counts.
const SHINE = `
  float holoFacing = saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ), holoRim = pow( 1.0 - holoFacing, 2.2 );
  float holoTone = dot( diffuseColor.rgb, vec3( 0.30, 0.59, 0.11 ) ), holoForm = 0.5 + 0.5 * dot( normal, normalize( vec3( -0.35, 0.8, 0.5 ) ) );
  float holoFine = 0.5 + 0.5 * sin( vHoloY * holoLines + holoTime * 1.4 ), holoBand = pow( 0.5 + 0.5 * sin( vHoloY * 2.6 - holoTime * 0.55 ), 14.0 );
  holoFine = mix( 0.5, holoFine, saturate( 1.6 - fwidth( vHoloY * holoLines ) ) ); // far away the lines would only shimmer
  // going out: it gets thin from the ground up and in small patches, and never flickers fast
  float holoGrain = sin( vHolo.x * 23.0 + sin( vHolo.y * 17.0 ) * 2.0 ) * sin( vHolo.z * 19.0 + vHolo.y * 13.0 + holoTime * 0.6 ), holoThin = smoothstep( 0.0, 0.55, holoMood * 1.5 - 0.25 - 0.3 * holoGrain );
  float holoBody = ( 0.05 + 1.25 * holoTone * ( 0.12 + 0.88 * holoForm * holoForm ) ) * ( 0.72 + 0.28 * holoFine ) + 0.95 * holoRim + 0.10 * holoBand;
  if ( vHair.y > 0.0 ) holoBody *= 1.12 - 0.55 * holoLock * ( 0.4 + 0.6 * vHair.y );
  float holoShine = saturate( holoBody * holoStrength ) * mix( 0.35, 1.0, holoMood ) * holoThin;
  vec3 holoLight = mix( holoCore, holoEdge, saturate( holoRim * 1.1 + holoTone * holoForm * 0.75 ) );
  // real: the skin is painted pale, for light; under the strong lamps of a place it is held back, so that it is fur and hide and not plaster
  vec3 holoReal = outgoingLight * 0.5; holoReal /= 1.0 + 0.55 * dot( holoReal, vec3( 0.30, 0.59, 0.11 ) ); outgoingLight = mix( holoLight, holoReal, holoSolid );
  float holoCover = mix( holoShine, 1.0, holoSolid );
`;

/**
 * The material of a hologram. colour: a name of LIGHTS or { core, edge }; strength: how bright; lines: how many fine ones (radians a metre).
 * userData.holo: { mood 0 … 1 from going out to strong, solid 0 … 1 from light to real, tick (dt) }
 */
export function holoMaterial({ colour = 'pale', strength = 1, lines = 420, side = THREE.FrontSide, roughness = 0.9 } = {}) {
  const c = LIGHTS[colour] ?? colour, u = { holoCore: { value: new THREE.Color(c.core) }, holoEdge: { value: new THREE.Color(c.edge) }, holoMood: { value: 1 }, holoSolid: { value: 0 }, holoTime: { value: 0 }, holoStrength: { value: strength }, holoLines: { value: lines } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side, transparent: true, depthWrite: true, fog: false });
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 holoHair; varying vec3 vHolo; varying float vHoloY; varying vec2 vHair;').replace('#include <project_vertex>', `#include <project_vertex>${VERTEX}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${LOCKS}`).replace('#include <opaque_fragment>', `${SHINE}\n#include <opaque_fragment>`)
      .replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor = vec4( gl_FragColor.rgb * holoCover, mix( 0.62 * holoShine, 1.0, holoSolid ) );'); // light is added, and takes a little of what is behind it
  };
  m.customProgramCacheKey = () => 'holo';
  m.userData.holo = {
    get mood() { return u.holoMood.value; }, set mood(v) { u.holoMood.value = v; }, get solid() { return u.holoSolid.value; }, set solid(v) { u.holoSolid.value = v; }, tick(dt) { u.holoTime.value += dt; },
    colour(name) { const l = LIGHTS[name] ?? name; u.holoCore.value.set(l.core); u.holoEdge.value.set(l.edge); },
  };
  return m;
}

/** A mesh in its light: first only its depth, so that one sees the wall behind it but not its own far side. mesh: Mesh or SkinnedMesh with a holoMaterial. */
export function withDepth(mesh) {
  const first = new THREE.MeshBasicMaterial({ colorWrite: false, side: mesh.material.side }), o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, first) : new THREE.Mesh(mesh.geometry, first);
  if (mesh.isSkinnedMesh) o.bind(mesh.skeleton, mesh.bindMatrix);
  first.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 holoHair; varying vec2 vHair;').replace('#include <project_vertex>', '#include <project_vertex>\nvHair = holoHair;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHair;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${LOCKS}`);
  }; first.customProgramCacheKey = () => 'holo-depth';
  first.transparent = true; o.renderOrder = 3; mesh.renderOrder = 4; o.frustumCulled = mesh.frustumCulled; o.name = `${mesh.name}-depth`; // after the solid things, before the light
  return o;
}
