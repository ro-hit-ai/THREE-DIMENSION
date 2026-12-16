// The 3D stage: renderer, soft lighting, ground with shadow, camera and OrbitControls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BG = 0xe9eef5;
const TARGET = new THREE.Vector3(0, 0.95, 0);
const HOME = new THREE.Vector3(0, 1.3, 3.25); // the whole body, shoes included, fits the stage at its default size

// Face view: head and shoulders, turning around the head. Heights are for a body of standard height and scale with it.
const FACE_Y = 1.64, FACE_DISTANCE = 0.9, MOVE_SECONDS = 0.5;

/** Camera place, orbit centre and zoom limits for a view. `scale` is the body's height scale. */
export function viewPose(view, scale = 1) {
  if (view !== 'face') return { position: HOME.clone(), target: TARGET.clone(), min: 1.5, max: 8 };
  const target = new THREE.Vector3(0, FACE_Y * scale, 0.02);
  return { position: target.clone().add(new THREE.Vector3(0, 0.03, FACE_DISTANCE)), target, min: 0.3, max: 2.5 };
}

export function createStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 8, 20);

  // Soft light: sky/ground bounce + one shadow-casting key light + a gentle fill from the other side.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb7c2d0, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2.5, 5, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 });
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.6);
  fill.position.set(-3, 2, -2);
  scene.add(fill);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(12, 64),
    new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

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

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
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
    scene, camera, controls, renderer,
    setAutoRotate(on) { controls.autoRotate = on; },
    get view() { return view; },
    setView,
    /** The body became taller or shorter: keep the face in the middle without touching angle or zoom. */
    followHeight(scale) {
      if (view !== 'face' || glide || scale === height) return;
      height = scale;
      const y = viewPose('face', scale).target.y - controls.target.y;
      controls.target.y += y; camera.position.y += y;
    },
    resetView() { setView('body', { instant: true }); },
    render() {
      const now = performance.now(), dt = Math.min(0.1, (now - then) / 1000);
      then = now;
      if (glide) stepGlide(dt);
      controls.update(); renderer.render(scene, camera);
    },
  };
}
