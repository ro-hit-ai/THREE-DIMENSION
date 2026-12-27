// The 3D stage: renderer, soft lighting, ground with shadow, camera and OrbitControls.
import * as THREE from 'three';
import { createQuality } from './quality.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createDrawing } from './avatar/drawing.js';
import { addStudioLights, studioEnvironment, useSoftHighlights } from './studio.js';

const FOG = 0x3b3148; // what the floor fades into
const TARGET = new THREE.Vector3(0, 0.95, 0);
const HOME = new THREE.Vector3(0, 1.3, 3.25); // the whole body, shoes included, fits the stage at its default size

// Two avatars side by side, from the knees up
const PAIR_TARGET = new THREE.Vector3(0, 1.38, 0), PAIR_HOME = new THREE.Vector3(0, 1.55, 2.65);

// Face view: head and shoulders, turning around the head. Heights are for a body of standard height and scale with it.
const FACE_Y = 1.64, FACE_DISTANCE = 0.9, MOVE_SECONDS = 0.5;

/** Camera place, orbit centre and zoom limits for a view. `scale` is the body's height scale. */
export function viewPose(view, scale = 1) {
  if (view === 'pair') return { position: PAIR_HOME.clone(), target: PAIR_TARGET.clone(), min: 1.5, max: 8 }; // two avatars talking (conversation/)
  if (view !== 'face') return { position: HOME.clone(), target: TARGET.clone(), min: 1.5, max: 8 };
  const target = new THREE.Vector3(0, FACE_Y * scale, 0.02);
  return { position: target.clone().add(new THREE.Vector3(0, 0.03, FACE_DISTANCE)), target, min: 0.3, max: 2.5 };
}

// The wall behind the avatar while no place is chosen: an evening out of focus. From the top down, for each look (avatar/drawing.js), then the glow behind the avatar.
const BACKDROP = {
  realistic: { wall: [[0, '#1a2448'], [0.42, '#3d3a66'], [0.68, '#6a4a66'], [0.8, '#4b3850'], [1, '#231e36']], glow: 'rgb(255 190 140 / 0.5)' },
  stylized: { wall: [[0, '#232c56'], [0.42, '#4c4475'], [0.68, '#855a70'], [0.8, '#5c4259'], [1, '#2c2442']], glow: 'rgb(255 200 150 / 0.55)' },
};
const LAMPS = Array.from({ length: 34 }, (_, i) => { const a = (i * 0.618034) % 1, b = (i * 0.754878) % 1; return [a * 512, 205 + Math.sin(a * 9.4) * 26 + (b - 0.5) * 74, 3 + ((i * 7) % 5) * 1.9, i % 6 === 4 ? '#7fdcd6' : i % 3 ? '#ffc07a' : '#ff9d68']; }); // x, y, size in the picture of 512: the lights of a street far away
/** A soft light behind the avatar, so dark hair and clothes stand out, and darker toward the edges. */
function studioBackdrop() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  paintBackdrop(tex, 'realistic');
  return tex;
}
function paintBackdrop(tex, look) {
  const g = tex.image.getContext('2d');
  const { wall, glow } = BACKDROP[look] ?? BACKDROP.realistic, fill = (f, stops) => { for (const [at, colour] of stops) f.addColorStop(at, colour); g.fillStyle = f; g.fillRect(0, 0, 512, 512); };
  fill(g.createLinearGradient(0, 0, 0, 512), wall);
  for (const [x, y, r, colour] of LAMPS) { // a small disc and the shine around it, added to the wall
    g.globalCompositeOperation = 'lighter';
    fill(g.createRadialGradient(x, y, 0, x, y, r), [[0, `${colour}66`], [0.6, `${colour}55`], [1, `${colour}00`]]); fill(g.createRadialGradient(x, y, 0, x, y, r * 4), [[0, `${colour}20`], [1, `${colour}00`]]);
    g.globalCompositeOperation = 'source-over';
  }
  fill(g.createRadialGradient(256, 250, 0, 256, 250, 215), [[0, glow], [1, 'rgb(255 170 130 / 0)']]);
  fill(g.createRadialGradient(256, 240, 190, 256, 240, 400), [[0, 'rgb(12 12 30 / 0)'], [1, 'rgb(12 12 30 / 0.62)']]);
  tex.needsUpdate = true;
}
/** The floor is a pool of light: full under the feet, gone toward its rim, so it has no edge against the backdrop. */
function poolOfLight() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 256;
  const f = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, v] of [[0, 255], [0.08, 210], [0.2, 90], [0.38, 0]]) f.addColorStop(at, `rgb(${v},${v},${v})`);
  g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** Says on the page why the stage is empty. */
function showNoGraphics(container) {
  const p = document.createElement('p');
  p.className = 'no-graphics';
  p.setAttribute('role', 'alert');
  p.textContent = '3D graphics are turned off in this browser, so the avatar cannot be shown. Close the browser completely, open it again and reload this page. If that does not help, turn on graphics acceleration in the browser settings.';
  container.appendChild(p);
}

/** What is not shown of something: the topmost hidden parts (the outline of the other look, another hair). */
export function unseenIn(object, out = []) {
  for (const o of object.children) if (o.visible) unseenIn(o, out); else out.push(o);
  return out;
}

/** The part of the whole picture that is shown when the avatar stands at { x, y } from the middle (parts of the width and height) and zoom times as large: { x, y, size }, size: how much of it. */
export function partShown({ x = 0, y = 0, zoom = 1 }) { return { x: 0.5 - (0.5 + x) / zoom, y: 0.5 - (0.5 + y) / zoom, size: 1 / zoom }; }

export function createStage(container) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) { // the browser has 3D graphics (WebGL) off, for example after its graphics process crashed
    showNoGraphics(container);
    throw e;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  useSoftHighlights(renderer);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const backdrop = scene.background = studioBackdrop();
  scene.fog = new THREE.Fog(FOG, 8, 20);

  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.45; // with the lamps: skin facing the camera comes out as bright as its own colour (measured), not lighter
  const lamps = addStudioLights(scene);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(12, 64),
    new THREE.MeshStandardMaterial({ color: 0x9a8794, roughness: 1, alphaMap: poolOfLight(), transparent: true, depthWrite: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.renderOrder = -1; // before hair and other see-through parts
  scene.add(ground);

  const drawing = createDrawing(scene); // realistic or stylized: hooked to the scene, so every picture made of it follows
  drawing.onChange((name) => { lamps.setLook(name); paintBackdrop(backdrop, name); }); // the stylized studio is warm; the light that follows the mood (living/light.js) builds on it

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  camera.position.copy(HOME);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  // Full 360 degrees horizontally: the azimuth is deliberately left unlimited.
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = Math.PI * 0.495; // never go below the ground
  controls.minDistance = 1.5;
  controls.maxDistance = 8;
  controls.enablePan = false;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.2; // slow
  // Dev option for checking the face up close: ?faceCam=1 (no UI for it on purpose).
  if (new URLSearchParams(location.search).has('faceCam')) {
    controls.minDistance = 0.5;
    controls.target.set(0, 1.63, 0);
    camera.position.set(0, 1.65, 1.1);
  }
  controls.update();

  const quality = createQuality(Math.min(window.devicePixelRatio, 2)); // fewer pixels when the device cannot keep up (quality.js)
  let shift = null; // the avatar stands beside the middle, or larger: partShown
  let output = null; // while recording: the fixed size of the picture
  function resize() {
    const w = output?.width ?? (container.clientWidth || window.innerWidth);
    const h = output?.height ?? (container.clientHeight || window.innerHeight);
    quality.screen(Math.min(window.devicePixelRatio, 2));
    const ratio = output ? 1 : quality.value;
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (output && renderer.domElement.width === w && renderer.domElement.height === h) return; // setting the size clears the picture: not in the middle of a recording
    renderer.setSize(w, h, !output);
    camera.aspect = w / h;
    if (shift && !output) camera.setViewOffset(w, h, shift.x * w, shift.y * h, shift.size * w, shift.size * h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe(container); // the stage area changes when the speech dock opens or closes
  resize();

  // Moving between views: a half-second glide, during which dragging is off.
  let view = 'body', height = 1, glide = null, then = performance.now();
  function limits(pose) { controls.minDistance = pose.min; controls.maxDistance = pose.max; }
  function setView(next, { scale = 1, instant = false } = {}) {
    view = next; height = scale;
    const pose = viewPose(next, scale);
    if (instant) { glide = null; controls.enabled = true; camera.position.copy(pose.position); controls.target.copy(pose.target); limits(pose); controls.update(); return; }
    Object.assign(controls, { enabled: false, minDistance: 0, maxDistance: Infinity });
    glide = { pose, t: 0, from: camera.position.clone(), fromTarget: controls.target.clone() };
  }
  function stepGlide(dt) {
    glide.t = Math.min(1, glide.t + dt / MOVE_SECONDS);
    const k = glide.t * glide.t * (3 - 2 * glide.t);
    camera.position.lerpVectors(glide.from, glide.pose.position, k);
    controls.target.lerpVectors(glide.fromTarget, glide.pose.target, k);
    if (glide.t === 1) { limits(glide.pose); controls.enabled = true; glide = null; }
  }

  return {
    scene, camera, controls, renderer, drawing,
    lights: { ...lamps, ground, backdrop }, // for living/light.js
    /** Gives the picture a fixed size, shown whole inside the stage (for recording); null: as large as the stage again. */
    setOutput(size) {
      output = size ? { width: size.width, height: size.height } : null;
      container.classList.toggle('framed', !!output);
      if (output) renderer.domElement.style.width = renderer.domElement.style.height = '100%';
      resize();
    },
    /** A picture of another size, drawn between two frames: draw(renderer, scene) may render as often as it likes and must copy what it wants. */
    picture(width, height, draw) {
      const before = { ratio: renderer.getPixelRatio(), background: scene.background };
      try { renderer.setPixelRatio(1); renderer.setSize(width, height, false); return draw(renderer, scene); }
      finally {
        scene.background = before.background; renderer.setPixelRatio(before.ratio);
        renderer.setSize(output?.width ?? container.clientWidth, output?.height ?? container.clientHeight, !output); renderer.render(scene, camera);
      }
    },
    /** Before each picture: draws as sharp as the device can keep up with. free: false when pictures are left out on purpose, or the size is fixed. */
    keepUp(now, free = true) {
      if (!free || output) { quality.pause(); return; }
      if (quality.picture(now) !== renderer.getPixelRatio()) resize();
    },
    /** Where the avatar stands in the picture: { x, y } from the middle, in parts of the width and height (x: -0.2 is to the left), and zoom: so many times as large, as through a longer lens; null: the middle. Nothing more is drawn for it. */
    standAt(place) { shift = place && partShown(place); resize(); },
    setAutoRotate(on) { controls.autoRotate = on; },
    /** Gets the shaders of something that is about to come on the stage made in the background: drawn at once, they froze the page for seconds on a phone. */
    async getReady(object, most = 12000) {
      if (!object.parent) { scene.add(object); drawing.prepare(); scene.remove(object); } // the look first, or the shaders would be made twice
      const hidden = unseenIn(object), homes = hidden.map((o) => o.parent); // three.js would make theirs too, and the chip makes them one after the other
      let shaders;
      try { for (const o of hidden) o.removeFromParent(); shaders = renderer.compileAsync(object, camera, scene).catch(() => {}); } finally { hidden.forEach((o, i) => homes[i].add(o)); }
      let late; // a graphics chip that never answers must not keep the avatar away
      await Promise.race([shaders, new Promise((done) => { late = setTimeout(done, most); })]);
      clearTimeout(late);
    },
    get view() { return view; },
    /** Whether a view asked for with setView is being moved to. */
    get gliding() { return !!glide; },
    setView,
    /** The body became taller or shorter: keep the face in the middle without touching angle or zoom. */
    followHeight(scale) {
      if (view !== 'face' || glide || scale === height) return;
      height = scale;
      const y = viewPose('face', scale).target.y - controls.target.y;
      controls.target.y += y; camera.position.y += y;
    },
    resetView() { setView('body', { instant: true }); },
    /** step: seconds since the last picture, when they are not those of the clock (a video made frame by frame). */
    render(step) {
      const now = performance.now(), dt = step ?? Math.min(0.1, (now - then) / 1000);
      then = now;
      if (glide) stepGlide(dt);
      controls.update(step ?? null); renderer.render(scene, camera);
    },
  };
}
