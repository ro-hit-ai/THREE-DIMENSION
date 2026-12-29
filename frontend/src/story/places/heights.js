// What the floating city of 2090 is made of (docs/STORY.md), for the sky road and the terrace: night sky, a sea of clouds, towers, small lights. All of it can slide past: `gone` metres.
// The stage's camera sees 60 metres far. What is further away is drawn nearer and as much smaller, so it looks the same and the camera stays as it is (FAR_GLSL).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FINISH, dome, fade, paint, seeded, soft } from '../../places/kit.js';

export const LOOP = 360, BEHIND = 40; // metres after which the towers come again, and how far behind the camera they go before that
export const CLOUDS = -15; // how high the clouds lie
const FAR_GLSL = `
  vec4 far_(vec3 v) { float d = -v.z, c = d > 46.0 ? 46.0 + 10.0 * (1.0 - exp((46.0 - d) / 110.0)) : d; return projectionMatrix * vec4(d > 46.0 ? v * (c / d) : v, 1.0); }
  float slid(float z) { return mod(z + gone + ${(LOOP - BEHIND).toFixed(1)}, ${LOOP.toFixed(1)}) - ${(LOOP - BEHIND).toFixed(1)}; }`;

/** The clouds' height over the ground plan and their colour there: the towers fade into the very cloud they stand in. sea: how far the clouds have moved. */
const CLOUD_GLSL = `
  uniform sampler2D hills; uniform vec3 dark, bright; uniform float flash, time;
  float top_(float high) { return ${CLOUDS.toFixed(1)} + (high - 0.5) * 22.0; }
  vec3 cloud_(vec2 on, float away, float beside) {
    vec3 a = texture2D(hills, on).rgb, b = texture2D(hills, on * 3.7 + vec2(time * 0.0011, 0.3)).rgb, c = texture2D(hills, on * 11.0 - vec2(0.2, time * 0.002)).rgb;
    vec2 steep = (a.rg - 0.5) * 1.7 + (b.rg - 0.5) * 0.62 + (c.rg - 0.5) * 0.2; float up = a.b * 0.62 + b.b * 0.3 + c.b * 0.08;
    float lit = clamp(0.5 + dot(steep, vec2(0.75, 1.5)), 0.0, 1.4) * smoothstep(0.3, 0.62, up); // the sides towards the moon
    vec3 k = mix(dark, bright, lit * 0.8) + bright * 0.16 * pow(max(0.0, lit - 0.6), 2.0);
    k += vec3(0.62, 0.68, 0.9) * flash * smoothstep(0.62, 0.3, up) * (0.25 + 0.75 * exp(-away * 0.004)) * 0.5;
    float to = beside + 0.11; return k + vec3(0.5, 0.53, 0.66) * (1.0 - flash) * bright * exp(-to * to * 26.0) * (0.25 + lit) * smoothstep(12.0, 90.0, away) * 0.8; // under the moon
  }`, OVER_GLSL = 'vec2 over_(vec3 p) { return vec2(p.x, p.z - sea) * 0.0042 + vec2(time * 0.0006, 0.0); }';

/** The colours of the air, shared by all: change them here and everything follows. flash: far lightning behind the clouds, 0 to 1; awake: how brightly the windows are lit. */
export const air = (gone = { value: 0 }) => ({ gone, sea: gone, hills: { value: null }, time: { value: 0 }, haze: { value: new THREE.Color() }, dark: { value: new THREE.Color() }, bright: { value: new THREE.Color() }, clear: { value: 170 }, flash: { value: 0 }, flashAt: { value: -0.3 }, tall: { value: 800 }, awake: { value: 1 } });
export const AIR = {
  clear: { haze: '#42385c', dark: '#10142a', bright: '#8088b8', clear: 250, moon: 1 },
  storm: { haze: '#20263b', dark: '#0a0e1b', bright: '#46526f', clear: 74, moon: 0.12 },
};
/** Sets the air; k: how far from `a` to `b`. */
export function breathe(u, sky, a, b = a, k = 0) {
  for (const n of ['haze', 'dark', 'bright']) u[n].value.set(a[n]).lerp(new THREE.Color(b[n]), k);
  u.clear.value = a.clear + (b.clear - a.clear) * k; if (sky) sky.userData.moon.opacity = a.moon + (b.moon - a.moon) * k; if (sky) { const c = new THREE.Color(AIR.clear.haze), h = u.haze.value; sky.material.color.setRGB(h.r / c.r, h.g / c.g, h.b / c.b); } // so that sky and haze stay one
}

/** Drawn as if it were further away than everything else, in every direction. */
const behindAll = (m) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n gl_Position.z = gl_Position.w * 0.99999;'); }; m.customProgramCacheKey = () => 'behind all'; };
export function nightSky(kit, { moon = [-0.105, 0.1] } = {}) { // moon: how far from straight ahead to the right, and how high, in radians
  const o = dome(kit, paint(2048, 1024, (g, w, h, r) => {
    g.fillStyle = fade(g, 0, 0, 0, h, [[0, '#04060f'], [0.28, '#0a1128'], [0.42, '#1b2347'], [0.485, '#3b355a'], [0.505, '#42385c'], [1, '#42385c']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) { const y = h * 0.47 * r() ** 0.8; g.fillStyle = `rgba(${222 + 30 * r()},${226 + 20 * r()},255,${(0.2 + 0.7 * r() ** 4) * (1 - y / (h * 0.5))})`; g.beginPath(); g.arc(r() * w, y, 0.5 + r() ** 5, 0, 7); g.fill(); }
    for (const [much, tone, high] of [[46, '#332f54', 0.036], [40, '#2b2a4c', 0.026]]) for (let i = 0; i < much; i++) { // the furthest towers, only outlines and a few lights
      const a = 4 + 6 * r(), t = h * high * (0.3 + r() ** 2), c = r() * w, y0 = h * 0.503; g.fillStyle = tone; g.beginPath(); g.moveTo(c - a / 2, y0 + 9); g.quadraticCurveTo(c - a / 2, y0 - t * 0.75, c, y0 - t); g.quadraticCurveTo(c + a / 2, y0 - t * 0.75, c + a / 2, y0 + 9); g.fill();
      for (let k = 0; k < t / 4; k++) { g.fillStyle = `rgba(255,${200 + 30 * r()},150,${0.25 + 0.5 * r()})`; g.fillRect(c + (r() - 0.5) * a * 0.5, y0 - r() * t * 0.8, 0.8, 0.8); }
    }
    g.fillStyle = fade(g, 0, h * 0.465, 0, h * 0.505, [[0, 'rgba(66,56,92,0)'], [1, 'rgba(66,56,92,1)']]); g.fillRect(0, h * 0.465, w, h * 0.05);
    for (let i = 0; i < 20; i++) { const cx = r() * w, cy = h * (0.4 + 0.075 * r()), balls = Array.from({ length: 9 }, () => [r(), r(), r()]), l = 120 + 200 * r(); for (const off of [-w, 0, w]) for (const [a, b, c] of balls) { g.save(); g.translate(cx + off + (a - 0.5) * l, cy + b * 6); g.scale(4.2, 1); soft(g, 0, 0, 7 + 8 * c, '120,132,184', 0.1); g.restore(); } } // thin clouds
  }, { seed: 5 }), 48); behindAll(o.material);
  o.frustumCulled = false; o.onBeforeRender = (_, __, camera) => { o.position.setFromMatrixPosition(camera.matrixWorld).sub(o.parent.getWorldPosition(new THREE.Vector3())); o.updateMatrixWorld(); o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld); };
  const disk = paint(256, 256, (g, w) => {
    const c = w / 2, s = w * 0.052; soft(g, c, c, c, '176,184,236', 0.42); soft(g, c, c, s * 3.4, '244,236,220', 0.42); g.fillStyle = '#f1eadb'; g.beginPath(); g.arc(c, c, s, 0, 7); g.fill();
    g.save(); g.clip(); for (const [a, b, d] of [[-0.3, -0.25, 0.42], [0.25, 0.1, 0.33], [-0.1, 0.45, 0.28], [0.45, -0.4, 0.2]]) soft(g, c + a * s, c + b * s, d * s * 1.5, '160,158,172', 0.5); g.restore();
  }), face = kit.mesh(new THREE.PlaneGeometry(17, 17).translate(0, 0, -45).rotateX(moon[1]).rotateY(-moon[0]), new THREE.MeshBasicMaterial({ map: disk, transparent: true, depthWrite: false, fog: false }), 'moon'); behindAll(face.material); face.renderOrder = 11; face.frustumCulled = false; o.add(face); o.userData.moon = face.material;
  return o;
}

/** Heights that fit together at all edges: red, green = how steep, blue = how high. */
export function hills(n = 256) {
  const h = new Float32Array(n * n), data = new Uint8Array(4 * n * n), r = seeded(3);
  for (let cells = 4, power = 0.5; cells <= 64; cells *= 2, power *= 0.52) {
    const v = Float32Array.from({ length: cells * cells }, () => r());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const a = (x / n) * cells, b = (y / n) * cells, i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, s = u * u * (3 - 2 * u), t = w * w * (3 - 2 * w), at = (p, q) => v[(q % cells) * cells + (p % cells)];
      h[y * n + x] += power * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
    }
  }
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; data.set([byte(0.5 + dx * 7), byte(0.5 + dy * 7), byte(h[i]), 255], 4 * i); }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** The clouds from above, in the light of a moon that stands ahead on the left. */
export function cloudSea(kit, u) {
  u.hills.value = kit.keep(hills()); const rows = 54, across = 40, at = [], index = [];
  for (let j = 0; j <= rows; j++) { const z = 34 - 460 * (j / rows) ** 2.1; for (let i = 0; i <= across; i++) { const x = (2 * i) / across - 1; at.push(x * (60 + (34 - z) * 0.95), 0, z); if (i < across && j < rows) { const a = j * (across + 1) + i, b = a + across + 1; index.push(a, a + 1, b, a + 1, b + 1, b); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
  const o = kit.mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: u,
    vertexShader: `uniform sampler2D hills; uniform float gone, sea, time; varying vec2 on; varying float away, beside; ${FAR_GLSL} ${OVER_GLSL}
      void main() { vec3 p = position; on = over_(p); p.y = ${CLOUDS.toFixed(1)} + (textureLod(hills, on, 0.0).b - 0.5) * 22.0;
        vec4 v = modelViewMatrix * vec4(p, 1.0); away = -v.z; beside = v.x / max(1.0, away); gl_Position = far_(v.xyz); }`,
    fragmentShader: `uniform vec3 haze; uniform float clear; varying vec2 on; varying float away, beside; ${CLOUD_GLSL}
      void main() {
        vec3 k = cloud_(on, away, beside);
        k = mix(k, haze, 1.0 - exp(-pow(away / clear, 1.7))); gl_FragColor = vec4(k, 1.0); ${FINISH}
      }`,
  }), 'clouds'); o.frustumCulled = false; o.renderOrder = 4; return o;
}

/** Soft banks of cloud that stand up: [x, y, z, size] each; they slide past with the towers. */
export function banks(kit, u, list) {
  const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); g.instanceCount = list.length;
  const map = paint(256, 256, (q, w, h, r) => { for (let i = 0; i < 46; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * w * 0.27, s = w * (0.09 + 0.12 * r()); soft(q, w / 2 + d * Math.cos(a) * 1.25, h / 2 + d * Math.sin(a) * 0.62, s, '255,255,255', 0.34); } }, { seed: 21 });
  const o = kit.mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...u, map: { value: kit.keep(map) } },
    vertexShader: `attribute vec4 spot; uniform float gone; varying vec2 on; varying float away; ${FAR_GLSL}
      void main() { on = position.xy * 0.5 + 0.5; vec4 v = modelViewMatrix * vec4(spot.xy, slid(spot.z), 1.0); v.xy += position.xy * vec2(1.7, 1.0) * spot.w; away = -v.z; gl_Position = far_(v.xyz); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 haze, dark, bright; uniform float clear, flash; varying vec2 on; varying float away;
      void main() { float a = texture2D(map, on).a, b = texture2D(map, on + vec2(0.05, -0.07)).a; vec3 k = mix(dark, bright, clamp(0.42 + (a - b) * 1.5 + 0.25 * (on.y - 0.5), 0.0, 1.0)) + vec3(0.62, 0.68, 0.9) * flash * 0.3;
        k = mix(k, haze, 1.0 - exp(-pow(away / clear, 1.7))); gl_FragColor = vec4(k, a * 0.62 * smoothstep(6.0, 17.0, away) * (1.0 - smoothstep(${(LOOP - BEHIND - 90).toFixed(1)}, ${(LOOP - BEHIND - 10).toFixed(1)}, away))); if (gl_FragColor.a < 0.004) discard; ${FINISH} }`,
  }), 'banks'); o.frustumCulled = false; o.renderOrder = 12; return o;
}

/** Rooms with a light on; everything else black: it is added to the wall. */
const rooms = (g, w, h, r) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const a = w / 32, b = h / 64;
  for (let j = 0; j < 64; j++) { const floor = r(); for (let i = 0; i < 32; i++) if (r() < (floor > 0.9 ? 0.6 : floor < 0.35 ? 0.04 : 0.17)) { g.globalAlpha = 0.25 + 0.75 * r() ** 1.6; g.fillStyle = ['#ffcf8e', '#ffbe74', '#ffe6c2', '#ffdca8', '#c9d6f4'][Math.floor(r() * 5)]; g.fillRect((i + 0.16) * a, (j + 0.3) * b, a * (r() < 0.3 ? 1.6 : 0.68), b * 0.42); } }
  g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, 2 * a, 2 * b); // a dark corner, for what has no windows
};
const MOONLIGHT = new THREE.Vector3(-0.5, 0.45, -0.74).normalize();
/** Shapes with the light worked out on them; `z` is where they stand, so that each slides past as a whole. */
export function townKit() {
  const all = [], n = new THREE.Vector3(), c = new THREE.Color();
  function add(g, colour, z, { glow = 0, rooms = false } = {}) {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); const m = g.attributes.position.count, colours = new Float32Array(3 * m), base = new Float32Array(m).fill(z), nor = g.attributes.normal;
    for (let i = 0; i < m; i++) { n.fromBufferAttribute(nor, i); c.set(colour).multiplyScalar(glow || 0.34 + 0.26 * n.y + 1.5 * Math.max(0, n.dot(MOONLIGHT)) + 0.5 * Math.max(0, n.z) ** 2); colours.set([c.r, c.g, c.b], 3 * i); }
    if (!rooms) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * m).fill(0.012), 2)); g.setAttribute('color', new THREE.BufferAttribute(colours, 3)); g.setAttribute('base', new THREE.BufferAttribute(base, 1)); all.push(g);
  }
  return {
    add,
    /** A tower whose outline is a leaf: two bent walls that meet in two edges. rows: [y, half its width, half its depth, turned] from below to above; fine: how much smaller its windows are. */
    leaf(x, z, rows, colour, shift = 0, fine = 1) {
      const N = 18, at = [], uv = [], index = [];
      rows.forEach(([y, w, d, turn], j) => { for (let i = 0; i <= N; i++) { const a = (i / N) * 2 * Math.PI, lx = w * Math.cos(a), lz = d * Math.sin(a) * (0.55 + 0.45 * Math.abs(Math.sin(a))); at.push(x + lx * Math.cos(turn) - lz * Math.sin(turn), y, lx * Math.sin(turn) + lz * Math.cos(turn)); uv.push(shift + (i / N) * Math.round(w * 3.2 * fine) * 2 / 32, (y * fine) / 0.72 / 64 + shift); if (i < N && j < rows.length - 1) { const p = j * (N + 1) + i, q = p + N + 1; index.push(p, q, p + 1, p + 1, q, q + 1); } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); add(g, colour, z, { rooms: true });
    },
    mesh(kit, u, name) {
      const g = mergeGeometries(all); all.forEach((x) => x.dispose()); all.length = 0; g.deleteAttribute('normal'); u.rooms ??= { value: kit.keep(paint(512, 1024, rooms, { repeat: [1, 1], seed: 31 })) };
      const o = kit.mesh(g, new THREE.ShaderMaterial({
        side: THREE.DoubleSide, vertexColors: true, uniforms: u,
        vertexShader: `attribute float base; uniform float gone, sea, time; varying vec3 colour_; varying vec2 on, ground; varying float away, low, beside; ${FAR_GLSL} ${OVER_GLSL}
          void main() { colour_ = color; on = uv; low = position.y; vec3 p = vec3(position.xy, slid(base) + position.z); ground = over_(p); vec4 v = modelViewMatrix * vec4(p, 1.0); away = -v.z; beside = v.x / max(1.0, away); gl_Position = far_(v.xyz); }`,
        fragmentShader: `uniform sampler2D rooms; uniform vec3 haze; uniform float clear, awake; varying vec3 colour_; varying vec2 on, ground; varying float away, low, beside; ${CLOUD_GLSL}
          void main() { vec3 k = colour_ * (1.0 + flash * 1.4) + texture2D(rooms, on).rgb * 1.1 * awake; k *= 1.0 - 0.3 * smoothstep(0.62, 0.8, abs(fract(on.y * 64.0) - 0.5) * 2.0) * exp(-away * 0.014) * step(0.02, on.y + on.x);
            float over = low - top_(texture2D(hills, ground).b); k = mix(k, cloud_(ground - vec2(0.0, max(0.0, over) * 0.0042), away, beside), 1.0 - smoothstep(1.5, 14.0, over)); // mist, and at its foot the cloud itself
            k = mix(k, haze, 1.0 - exp(-pow(away / clear, 1.7))); k = mix(k, haze, smoothstep(${(LOOP - BEHIND - 60).toFixed(1)}, ${(LOOP - BEHIND - 5).toFixed(1)}, away)); gl_FragColor = vec4(k, 1.0); ${FINISH} }`,
      }), name); o.frustumCulled = false; o.renderOrder = 2; return o;
    },
  };
}

/** Small lights. list: { at: [x, y, z], colour, size, speed (metres a second, 0: stands), ring } ; loose: they are moved by set(i, x, y, z, much), others slide past with the towers. */
export function lights(kit, u, list, { loose = false, name = 'lights' } = {}) {
  const n = list.length, g = new THREE.BufferGeometry(), at = new Float32Array(list.flatMap((l) => l.at ?? [0, 0, 0])), c = new THREE.Color(), much = new Float32Array(n).fill(loose ? 0 : 1);
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(list.flatMap((l) => c.set(l.colour).toArray())), 3)); g.setAttribute('what', new THREE.BufferAttribute(new Float32Array(list.flatMap((l) => [l.size, l.speed ?? 0, l.ring ? 1 : 0])), 3)); g.setAttribute('much', new THREE.BufferAttribute(much, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u, vertexColors: true,
    vertexShader: `attribute vec3 what; attribute float much; uniform float gone, time, tall, clear; varying vec4 light; varying float ring; ${FAR_GLSL}
      void main() { vec4 v = modelViewMatrix * vec4(position.xy, ${loose ? 'position.z' : 'slid(position.z + what.y * time)'}, 1.0); float d = -v.z; ring = what.z; gl_Position = far_(v.xyz); gl_PointSize = d < 0.5 ? 0.0 : max(2.0, what.x * projectionMatrix[1][1] * tall / d);
        light = vec4(color, much * smoothstep(3.0, ring > 0.5 ? 13.0 : 7.0, d) * exp(-pow(d / (clear * 1.5), 2.0))); }`,
    fragmentShader: `varying vec4 light; varying float ring;
      void main() { float r = length(gl_PointCoord - 0.5) * 2.0, soft = pow(max(0.0, 1.0 - r), 2.6) + 0.9 * smoothstep(0.17, 0.06, r), line = smoothstep(0.05, 0.0, abs(r - 0.92)) * 0.7; gl_FragColor = vec4(light.rgb * (ring > 0.5 ? line : soft) * light.a, 1.0); ${FINISH} }`,
  }), o = new THREE.Points(g, m); o.name = name; o.frustumCulled = false; o.renderOrder = 14; kit.keep(g, m); kit.group.add(o); const size = new THREE.Vector2();
  o.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(size); u.tall.value = size.y / 2; m.uniformsNeedUpdate = true; };
  return { mesh: o, set(i, x, y, z, k = 1) { at[3 * i] = x; at[3 * i + 1] = y; at[3 * i + 2] = z; much[i] = k; g.attributes.position.needsUpdate = g.attributes.much.needsUpdate = true; } };
}
