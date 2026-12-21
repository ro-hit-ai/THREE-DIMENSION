// Draws a .gshead head with three.js: one instanced quad per splat, see-through, sorted far to near every time the view or the
// face changes. The mesh moves on the CPU (a few thousand triangles); each splat is moved with its triangle on the GPU.
import * as THREE from 'three';
import { blendVertices, bounds, faceFrames, localCovariances, splatCenters } from './deform.js';
import { sortBackToFront, viewChanged } from './sort.js';
import { weightsDiffer } from './expression.js';

const SPLAT_W = 2048; // texture width for per-splat data
const FACE_W = 1024; // texture width for per-triangle frames (3 texels each)

const vertexShader = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D uCenter;   // x y z (in the triangle's frame), triangle index
uniform sampler2D uCovA;     // covariance xx xy xz yy (triangle frame)
uniform sampler2D uCovB;     // covariance yz zz, -, -
uniform sampler2D uColor;    // r g b opacity
uniform sampler2D uFrames;   // per triangle, 3 texels: column k of M in xyz, centre component k in w
uniform vec2 uViewport;      // drawing buffer size, pixels
uniform vec2 uFocal;         // focal length, pixels
uniform float uSizeScale;    // 1 = as trained

in vec3 position;            // quad corner, -2..2
in float splatIndex;

out vec4 vColor;
out vec2 vUv;

ivec2 at(int i, int w) { return ivec2(i % w, i / w); }

void main() {
  int i = int(splatIndex + 0.5);
  vec4 cp = texelFetch(uCenter, at(i, ${SPLAT_W}), 0);
  int f = int(cp.w + 0.5) * 3;
  vec4 c0 = texelFetch(uFrames, at(f, ${FACE_W}), 0);
  vec4 c1 = texelFetch(uFrames, at(f + 1, ${FACE_W}), 0);
  vec4 c2 = texelFetch(uFrames, at(f + 2, ${FACE_W}), 0);
  mat3 M = mat3(c0.xyz, c1.xyz, c2.xyz);
  vec3 p = M * cp.xyz + vec3(c0.w, c1.w, c2.w);

  vec4 cam = modelViewMatrix * vec4(p, 1.0);
  float z = -cam.z;
  vec4 clip = projectionMatrix * cam;
  if (z < 0.01 || abs(clip.x) > 1.3 * clip.w || abs(clip.y) > 1.3 * clip.w) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }

  vec4 a = texelFetch(uCovA, at(i, ${SPLAT_W}), 0);
  vec4 b = texelFetch(uCovB, at(i, ${SPLAT_W}), 0);
  mat3 S = mat3(a.x, a.y, a.z, a.y, a.w, b.x, a.z, b.x, b.y) * (uSizeScale * uSizeScale);
  mat3 W = mat3(modelViewMatrix) * M;
  mat3 Sv = W * S * transpose(W);
  // perspective, linearised at the splat (the camera looks down -z)
  mat3 J = mat3(uFocal.x / z, 0.0, 0.0,
                0.0, uFocal.y / z, 0.0,
                uFocal.x * cam.x / (z * z), uFocal.y * cam.y / (z * z), 0.0);
  mat3 C = J * Sv * transpose(J);
  float cxx = C[0][0] + 0.3, cxy = C[0][1], cyy = C[1][1] + 0.3; // + 0.3: the same blur as in training

  float mid = 0.5 * (cxx + cyy);
  float rad = length(vec2(0.5 * (cxx - cyy), cxy));
  float l1 = mid + rad, l2 = max(mid - rad, 0.1);
  vec2 v1 = abs(cxy) > 1e-7 ? normalize(vec2(cxy, l1 - cxx)) : (cxx >= cyy ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  vec2 v2 = vec2(-v1.y, v1.x);
  vec2 major = min(sqrt(2.0 * l1), 1024.0) * v1;
  vec2 minor = min(sqrt(2.0 * l2), 1024.0) * v2;

  vColor = texelFetch(uColor, at(i, ${SPLAT_W}), 0);
  vUv = position.xy;
  vec2 offset = (position.x * major + position.y * minor) * 2.0 / uViewport;
  gl_Position = vec4(clip.xy / clip.w + offset, clip.z / clip.w, 1.0);
}
`;

const fragmentShader = /* glsl */ `
precision highp float;
in vec4 vColor;
in vec2 vUv;
out vec4 fragColor;
void main() {
  float A = -dot(vUv, vUv);
  if (A < -4.0) discard;
  float alpha = exp(A) * vColor.a;
  if (alpha < 1.0 / 255.0) discard;
  fragColor = vec4(vColor.rgb * alpha, alpha); // premultiplied, drawn far to near
}
`;

function dataTexture(data, width, count, format, type) {
  const height = Math.max(1, Math.ceil(count / width));
  const channels = 4;
  const Arr = type === THREE.FloatType ? Float32Array : Uint8Array;
  const full = new Arr(width * height * channels);
  full.set(data.subarray(0, Math.min(data.length, full.length)));
  const tex = new THREE.DataTexture(full, width, height, format, type);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * @param head the object parseHead (format.js) or syntheticHead returns
 * @returns { object3d, setWeights(weights), dispose(), splatCount, bounds }
 *   object3d's origin is the head's pivot (where it turns on the neck).
 */
export function createSplatHead(head) {
  const { vertices, faces, shapes, splats } = head;
  const N = splats.binding.length, F = faces.length / 3;

  // static per-splat data
  const center = new Float32Array(N * 4), covA = new Float32Array(N * 4), covB = new Float32Array(N * 4);
  const cov = localCovariances(splats.scale, splats.rotation);
  for (let i = 0; i < N; i++) {
    center[4 * i] = splats.position[3 * i]; center[4 * i + 1] = splats.position[3 * i + 1]; center[4 * i + 2] = splats.position[3 * i + 2];
    center[4 * i + 3] = splats.binding[i];
    covA[4 * i] = cov[6 * i]; covA[4 * i + 1] = cov[6 * i + 1]; covA[4 * i + 2] = cov[6 * i + 2]; covA[4 * i + 3] = cov[6 * i + 3];
    covB[4 * i] = cov[6 * i + 4]; covB[4 * i + 1] = cov[6 * i + 5];
  }
  const colorTex = dataTexture(splats.color, SPLAT_W, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  const centerTex = dataTexture(center, SPLAT_W, N, THREE.RGBAFormat, THREE.FloatType);
  const covATex = dataTexture(covA, SPLAT_W, N, THREE.RGBAFormat, THREE.FloatType);
  const covBTex = dataTexture(covB, SPLAT_W, N, THREE.RGBAFormat, THREE.FloatType);

  // per-triangle frames, rewritten when the face moves
  const verts = new Float32Array(vertices.length);
  const frames = new Float32Array(F * 12);
  const frameTexels = new Float32Array(FACE_W * Math.max(1, Math.ceil((F * 3) / FACE_W)) * 4);
  const framesTex = new THREE.DataTexture(frameTexels, FACE_W, frameTexels.length / 4 / FACE_W, THREE.RGBAFormat, THREE.FloatType);
  framesTex.minFilter = framesTex.magFilter = THREE.NearestFilter;
  framesTex.generateMipmaps = false;
  const centers = new Float32Array(N * 3);
  const pivot = head.header.pivot ?? [0, 0, 0];

  function rebuild(weights) {
    blendVertices(vertices, shapes, weights, verts);
    faceFrames(verts, faces, frames);
    for (let f = 0; f < F; f++) {
      for (let k = 0; k < 3; k++) {
        const t = 4 * (3 * f + k), o = 12 * f;
        frameTexels[t] = frames[o + 3 * k]; frameTexels[t + 1] = frames[o + 3 * k + 1]; frameTexels[t + 2] = frames[o + 3 * k + 2];
        frameTexels[t + 3] = frames[o + 9 + k];
      }
    }
    framesTex.needsUpdate = true;
    splatCenters(frames, splats.position, splats.binding, centers);
  }
  rebuild({});
  const box = bounds(centers);

  // geometry: a quad, drawn once per splat, in the sorted order
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const order = new Uint32Array(N);
  for (let i = 0; i < N; i++) order[i] = i;
  const orderAttr = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  orderAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('splatIndex', orderAttr);
  geometry.instanceCount = N;

  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: `uniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\n${vertexShader}`,
    fragmentShader,
    uniforms: {
      uCenter: { value: centerTex }, uCovA: { value: covATex }, uCovB: { value: covBTex }, uColor: { value: colorTex }, uFrames: { value: framesTex },
      uViewport: { value: new THREE.Vector2(1, 1) }, uFocal: { value: new THREE.Vector2(1, 1) }, uSizeScale: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; // the quads are placed in the shader
  mesh.renderOrder = 10; // after the solid things, which the head can hide behind
  mesh.position.set(-pivot[0], -pivot[1], -pivot[2]);
  const object3d = new THREE.Group();
  object3d.name = 'splat-head';
  object3d.add(mesh);

  const mv = new THREE.Matrix4(), size = new THREE.Vector2();
  let lastMv = null, dirty = true, current = {};
  const scratch = {};
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(size);
    material.uniforms.uViewport.value.copy(size);
    const p = camera.projectionMatrix.elements;
    material.uniforms.uFocal.value.set(p[0] * size.x / 2, p[5] * size.y / 2);
    mv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    if (dirty || viewChanged(lastMv, mv.elements)) {
      sortBackToFront(centers, mv.elements, order, scratch);
      const dst = orderAttr.array;
      for (let i = 0; i < N; i++) dst[i] = order[i];
      orderAttr.needsUpdate = true;
      lastMv = mv.elements.slice();
      dirty = false;
    }
  };

  return {
    object3d,
    splatCount: N,
    /** The head's extent around its pivot at rest: { min, max } in metres. */
    bounds: { min: box.min.map((v, k) => v - pivot[k]), max: box.max.map((v, k) => v - pivot[k]) },
    /** Shape strengths, e.g. { jawOpen: 0.4, blink: 1 }. Cheap when nothing changed. */
    setWeights(weights) {
      if (!weightsDiffer(current, weights)) return;
      current = { ...weights };
      rebuild(current);
      dirty = true;
    },
    /** The shape strengths in use. */
    get weights() { return { ...current }; },
    /** For checking: draw every splat this much bigger or smaller (1 = as trained). */
    setSizeScale(s) { material.uniforms.uSizeScale.value = s; },
    dispose() {
      geometry.dispose(); material.dispose();
      for (const t of [colorTex, centerTex, covATex, covBTex, framesTex]) t.dispose();
    },
  };
}
