// Bakes a front-view face picture into a copy of the body's skin texture.
// The head triangles are drawn at their UV positions (the skin texture is the "screen"), each pixel looking up the picture
// through the five-landmark warp. The edge fades with an oval, and where the surface turns away from the front.
import * as THREE from 'three';
import { LANDMARK_NAMES, thinPlateWarp } from '../avatar/warp.js';

// Part of the skin texture that holds the front of the face (the MakeHuman base mesh always uses the same UVs).
export const FACE_UV = { u0: 0.74, u1: 0.99, v0: 0.36, v1: 0.67 };
// The same oval the app already uses for face crops (backend/app/texture.py).
const ELLIPSE = [0.5, 0.575, 0.385, 0.43];
// Plain skin on this mesh, seen from the front (metres): where the two skin colours are compared.
const SKIN_POINTS = [[0, 1.69], [-0.036, 1.604], [0.036, 1.604], [-0.025, 1.556], [0.025, 1.556]];

/** The five points on the mesh in its bind pose: [x, y] in metres, from the front. The avatar's right is -x. */
export function meshLandmarks(body, model) {
  const bone = (n) => { const v = model.getObjectByName(n).getWorldPosition(new THREE.Vector3()); return [v.x, v.y]; };
  const p = body.geometry.attributes.position, uv = body.geometry.attributes.uv;
  const inFace = (i) => uv.getX(i) > FACE_UV.u0 && uv.getX(i) < FACE_UV.u1 && uv.getY(i) > FACE_UV.v0 && uv.getY(i) < FACE_UV.v1;
  let tip = -1;
  for (let i = 0; i < p.count; i++) if (inFace(i) && (tip < 0 || p.getZ(i) > p.getZ(tip))) tip = i;
  // mouth corners: measured on this file (the outer ends of the lip line)
  return {
    right_eye: bone('RightEye'), left_eye: bone('LeftEye'), nose: [p.getX(tip), p.getY(tip)],
    mouth_right: [-0.0262, 1.5815], mouth_left: [0.0262, 1.5815],
  };
}

const bakeVertex = /* glsl */`
  attribute vec2 photoUv; varying vec2 vPhoto; varying vec2 vUv2; varying vec3 vN;
  void main() { vPhoto = photoUv; vUv2 = uv; vN = normal; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const bakeFragment = /* glsl */`
  uniform sampler2D skin, photo; uniform vec4 oval, box; uniform vec3 gain; uniform vec2 feather, turn; uniform float amount; uniform bool copy;
  varying vec2 vPhoto, vUv2; varying vec3 vN;
  void main() {
    vec3 base = texture2D(skin, vUv2).rgb;
    if (copy) { gl_FragColor = vec4(base, 1.0); return; }
    if (vUv2.x < box.x || vUv2.x > box.y || vUv2.y < box.z || vUv2.y > box.w) discard;
    float edge = 1.0 - smoothstep(feather.x, feather.y, length((vPhoto - oval.xy) / oval.zw));
    float facing = smoothstep(turn.x, turn.y, normalize(vN).z);
    vec3 face = texture2D(photo, vec2(vPhoto.x, 1.0 - vPhoto.y)).rgb * gain;
    gl_FragColor = vec4(mix(base, clamp(face, 0.0, 1.0), edge * facing * amount), 1.0);
  }`;

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function patchMean(ctx, x, y, r) {
  const d = ctx.getImageData(Math.max(0, Math.round(x - r)), Math.max(0, Math.round(y - r)), 2 * r, 2 * r).data;
  const m = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += toLinear(d[i + k] / 255);
  return m.map((v) => v / (d.length / 4));
}

export function createFaceBaker(renderer, body, model) {
  const skin = body.material.map;
  const landmarks = meshLandmarks(body, model);
  const size = skin.image.width;
  const target = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 4, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  const src = body.geometry;
  const geo = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'uv']) geo.setAttribute(a, src.attributes[a]);
  geo.setIndex(src.index);
  const photoUv = new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2);
  geo.setAttribute('photoUv', photoUv);
  const uniforms = {
    skin: { value: skin }, photo: { value: null }, copy: { value: false }, amount: { value: 1 },
    oval: { value: new THREE.Vector4(...ELLIPSE) }, box: { value: new THREE.Vector4(FACE_UV.u0, FACE_UV.u1, FACE_UV.v0, FACE_UV.v1) },
    feather: { value: new THREE.Vector2(0.62, 1) }, turn: { value: new THREE.Vector2(0.15, 0.6) }, gain: { value: new THREE.Vector3(1, 1, 1) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: bakeVertex, fragmentShader: bakeFragment, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  quad.geometry.setAttribute('photoUv', quad.geometry.attributes.uv);
  const cam = new THREE.Camera();

  const skinCtx = (() => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(skin.image, 0, 0); return g;
  })();
  /** skin texture pixel under a point of the face seen from the front */
  const skinPixel = (x, y) => {
    const p = src.attributes.position, n = src.attributes.normal, uv = src.attributes.uv;
    let best = 0, bd = Infinity;
    for (let i = 0; i < p.count; i++) {
      if (n.getZ(i) < 0.3 || uv.getX(i) < FACE_UV.u0 || uv.getY(i) < FACE_UV.v0 || uv.getY(i) > FACE_UV.v1) continue;
      const d = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return [uv.getX(best) * size, uv.getY(best) * size];
  };

  let photoTex = null;
  return {
    landmarks, size,
    facePixels: [Math.round((FACE_UV.u1 - FACE_UV.u0) * size), Math.round((FACE_UV.v1 - FACE_UV.v0) * size)],
    /** @param canvas front-view picture  @param points {name: [x, y]} fractions, y down  @param opts {feather, hardEdge, match, amount} */
    bake(canvas, points, { hardEdge = false, match = 1, amount = 1 } = {}) {
      const t0 = performance.now();
      const warp = thinPlateWarp(LANDMARK_NAMES.map((n) => landmarks[n]), LANDMARK_NAMES.map((n) => points[n]));
      const p = src.attributes.position;
      for (let i = 0; i < p.count; i++) photoUv.setXY(i, ...warp(p.getX(i), p.getY(i)));
      photoUv.needsUpdate = true;
      photoTex?.dispose();
      photoTex = new THREE.CanvasTexture(canvas);
      photoTex.colorSpace = THREE.SRGBColorSpace;
      photoTex.anisotropy = 4;
      uniforms.photo.value = photoTex;
      uniforms.feather.value.set(hardEdge ? 0.97 : 0.62, hardEdge ? 0.98 : 1);
      uniforms.turn.value.set(hardEdge ? 0.02 : 0.15, hardEdge ? 0.03 : 0.6);
      uniforms.amount.value = amount;
      // bring the picture's skin colour to the model's: forehead, both cheeks, both sides of the chin
      const g = canvas.getContext('2d', { willReadFrequently: true }), a = [0, 0, 0], b = [0, 0, 0];
      for (const [x, y] of SKIN_POINTS) {
        const [px, py] = warp(x, y);
        patchMean(g, px * canvas.width, py * canvas.height, 14).forEach((v, k) => { a[k] += v / SKIN_POINTS.length; });
        patchMean(skinCtx, ...skinPixel(x, y), 14).forEach((v, k) => { b[k] += v / SKIN_POINTS.length; });
      }
      uniforms.gain.value.fromArray(a.map((v, k) => (b[k] / Math.max(v, 1e-3)) ** match));

      const prev = renderer.getRenderTarget(), auto = renderer.autoClear;
      renderer.setRenderTarget(target);
      renderer.autoClear = false;
      uniforms.copy.value = true; renderer.render(quad, cam);
      uniforms.copy.value = false; renderer.render(mesh, cam);
      renderer.setRenderTarget(prev);
      renderer.autoClear = auto;
      body.material.map = target.texture;
      body.material.needsUpdate = true;
      return { ms: performance.now() - t0, gain: uniforms.gain.value.toArray() };
    },
    remove() { body.material.map = skin; body.material.needsUpdate = true; },
  };
}
