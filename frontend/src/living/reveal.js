// The photo reveal: while an avatar is built, the person's photo stands in front of the avatar's head with its eyes on the avatar's eyes; the
// points that were measured in it light up and turn, so their depth shows; then a line of light goes down and the photo becomes the avatar.
// Nothing here is for show only: the photo is the stored one, the points are measurements.face_mesh. docs/LIVING_STAGE.md.
import * as THREE from 'three';

const CARD = { width: 0.54, above: 0.27, below: 0.36, corner: 0.035 }; // metres round the middle between the eyes
export const TIMES = { arrive: 0.9, points: 1.5, shape: 1.4, settle: 0.5, sweep: 1.9, after: 3.2 };
const NEXT = { arrive: 'read', points: 'shape', settle: 'sweep', sweep: 'after', after: null };

/**
 * How the photo is laid on the head. eyes: [right, left] in pixels of the photo (the person's own right, so the left one in the picture).
 * @param apart metres between the avatar's eyes
 * @returns { mid, turn: the head's tilt in the picture, metres: per pixel, rect: [left, bottom, right, top] of the card, in metres from the middle } or null
 */
export function layPhoto(eyes, size, apart) {
  const [r, l] = eyes ?? [], dx = l?.[0] - r?.[0], dy = l?.[1] - r?.[1], pixels = Math.hypot(dx, dy);
  if (!(pixels > 4) || !(size?.width > 0) || !(size?.height > 0)) return null;
  const metres = apart / pixels, mid = [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2];
  return { mid, metres, turn: Math.atan2(dy, dx), rect: [
    Math.max(-CARD.width / 2, -mid[0] * metres), Math.max(-CARD.below, -(size.height - mid[1]) * metres),
    Math.min(CARD.width / 2, (size.width - mid[0]) * metres), Math.min(CARD.above, mid[1] * metres),
  ] };
}

/** The measured points in metres from the middle between the eyes (x right, y up, z towards the camera), or null. mesh: see tools/oval_worker.py. */
export function cloud(mesh, apart) {
  if (!Array.isArray(mesh) || mesh.length < 100 || !mesh.every((p) => p?.length >= 3 && p.every(Number.isFinite))) return null;
  const lids = [33, 133, 362, 263].filter((i) => i < mesh.length), depth = lids.reduce((s, i) => s + mesh[i][2], 0) / lids.length;
  return Float32Array.from(mesh.flatMap(([x, y, z]) => [x * apart, -y * apart, -(z - depth) * apart]));
}

/** Lines between each point and its nearest ones, every line once: pairs of point numbers. */
export function links(points, each = 3) {
  const n = points.length / 3, out = [], seen = new Set();
  for (let i = 0; i < n; i++) {
    const near = [];
    for (let j = 0; j < n; j++) if (j !== i) near.push([(points[3 * i] - points[3 * j]) ** 2 + (points[3 * i + 1] - points[3 * j + 1]) ** 2 + (points[3 * i + 2] - points[3 * j + 2]) ** 2, j]);
    near.sort((a, b) => a[0] - b[0]);
    for (const [, j] of near.slice(0, each)) { const key = Math.min(i, j) * n + Math.max(i, j); if (!seen.has(key)) { seen.add(key); out.push(i, j); } }
  }
  return Uint16Array.from(out);
}

const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

const PHOTO = {
  vertex: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragment: /* glsl */`
    uniform sampler2D photo; uniform vec4 rect; uniform vec2 mid, size, tilt; uniform float metres, corner, show, dim, cut, scan; varying vec2 vAt;
    void main() {
      vec2 half_ = (rect.zw - rect.xy) / 2.0, p = abs(vAt - (rect.xy + rect.zw) / 2.0) - half_ + corner;
      float edge = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - corner, soft = max(fwidth(edge), 1e-5);
      float a = (1.0 - smoothstep(-soft, soft, edge)) * show * (1.0 - smoothstep(cut - 0.006, cut + 0.006, vAt.y));
      vec2 d = vec2(vAt.x, -vAt.y) / metres, at = mid + vec2(d.x * tilt.x - d.y * tilt.y, d.x * tilt.y + d.y * tilt.x);
      vec3 c = texture2D(photo, vec2(at.x / size.x, 1.0 - at.y / size.y)).rgb * dim;
      float line = exp(-pow((vAt.y - scan) / 0.012, 2.0)), under = exp(-max(0.0, vAt.y - scan) / 0.05) * step(scan, vAt.y);
      c += vec3(0.42, 0.33, 0.85) * (0.5 * line + 0.16 * under);
      float rim = smoothstep(-0.0022 - soft, -0.0022, edge);
      c = mix(c, vec3(0.62, 0.55, 0.9), 0.5 * rim);
      gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }`,
};
const DOTS = {
  vertex: /* glsl */`
    attribute float far; uniform float grown, size, cut; varying float vLight;
    void main() {
      vLight = smoothstep(0.0, 0.03, grown - far) * (1.0 + 1.6 * exp(-pow((position.y - cut) / 0.018, 2.0))) * (1.0 - 0.8 * smoothstep(0.01, 0.05, position.y - cut)); // brightest at the line, faint where the avatar already shows
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * (0.7 + 0.5 * min(vLight, 2.0));
    }`,
  fragment: /* glsl */`
    uniform float show; uniform bool dots; varying float vLight;
    void main() {
      float a = dots ? 0.8 * (1.0 - smoothstep(0.25, 0.5, length(gl_PointCoord - 0.5))) : 0.13;
      gl_FragColor = vec4(mix(vec3(0.74, 0.67, 1.0), vec3(1.0), clamp(vLight - 1.0, 0.0, 1.0)), a * show * min(vLight, 1.6));
    }`,
};

/**
 * @param stage { scene, camera, renderer }, root: an element over the stage for the words
 * @param getAvatar() the avatar on the stage, reducedMotion(), onStart()
 */
export function createReveal({ stage, root, getAvatar, reducedMotion = () => false, allowed = () => true, onStart = () => {} }) {
  const words = Object.assign(document.createElement('div'), { id: 'living-reveal', hidden: true });
  words.innerHTML = '<span role="status"></span><button type="button">Skip</button>';
  root.append(words);
  const text = words.firstElementChild;
  const say = (t) => { if (text.textContent !== t) text.textContent = t; };

  let run = null; // { phase, t, group, card, dots, lines, ... }
  const eye = [new THREE.Vector3(), new THREE.Vector3()], at = new THREE.Vector3();
  /** The middle between the avatar's eyes and how far they are apart. */
  function eyes() {
    const avatar = getAvatar(), bones = ['Bip01_REye', 'Bip01_LEye'].map((n) => avatar.object3d.getObjectByName(n));
    if (bones[0] && bones[1]) { bones.forEach((b, i) => b.getWorldPosition(eye[i])); return { mid: at.addVectors(eye[0], eye[1]).multiplyScalar(0.5), apart: eye[0].distanceTo(eye[1]) }; }
    return { mid: at.set(0, 1.69 * (avatar.viewScale ?? 1), 0.09), apart: 0.068 };
  }
  const layer = { transparent: true, depthTest: false, depthWrite: false };

  function end() {
    if (!run) return;
    stage.scene.remove(run.group);
    run.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    run.texture.dispose();
    if (run.smiled && getAvatar().mood === 'happy') getAvatar().setMood(run.mood, { gesture: false });
    run = null; words.hidden = true;
  }
  words.lastElementChild.addEventListener('click', end);
  const go = (phase) => { run.phase = phase; run.t = 0; };

  function addPoints(mesh) {
    const p = cloud(mesh, run.apart);
    if (!p) return 0;
    const g = new THREE.BufferGeometry(), n = p.length / 3, far = new Float32Array(n); // how far a point is from the nose: they light up from there
    for (let i = 0; i < n; i++) far[i] = Math.hypot(p[3 * i], p[3 * i + 1] + 0.045);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('far', new THREE.BufferAttribute(far, 1));
    const g2 = g.clone(); g2.setIndex(new THREE.BufferAttribute(links(p), 1));
    const make = (dots) => new THREE.ShaderMaterial({ ...layer, blending: THREE.AdditiveBlending, uniforms: { ...run.dotted, dots: { value: dots } }, vertexShader: DOTS.vertex, fragmentShader: DOTS.fragment });
    const points = new THREE.Points(g, make(true)), lines = new THREE.LineSegments(g2, make(false));
    run.cloud = new THREE.Group(); run.cloud.add(lines, points);
    for (const o of [points, lines]) { o.frustumCulled = false; o.renderOrder = 21; }
    run.group.add(run.cloud);
    return n;
  }

  return {
    /** What the film camera is to show, or null. */
    get scene() { return !run ? null : run.phase === 'after' ? 'revealed' : 'reveal'; },
    get phase() { return run?.phase ?? null; },
    /**
     * The photo is being measured. image: the photo, loaded; landmarks: { right_eye, left_eye } in pixels of `size` { width, height }.
     * @returns whether it is shown
     */
    begin({ image, landmarks, size }) {
      end();
      if (reducedMotion() || !allowed() || !image?.naturalWidth) return false;
      const { mid, apart } = eyes(), laid = layPhoto([landmarks?.right_eye, landmarks?.left_eye], size, apart);
      if (!laid) return false;
      const texture = new THREE.Texture(image); texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
      const [l, b, r, t] = laid.rect, g = new THREE.PlaneGeometry(r - l, t - b); g.translate((l + r) / 2, (b + t) / 2, 0);
      const u = { photo: { value: texture }, rect: { value: new THREE.Vector4(l, b, r, t) }, mid: { value: new THREE.Vector2(...laid.mid) }, size: { value: new THREE.Vector2(size.width, size.height) },
        tilt: { value: new THREE.Vector2(Math.cos(laid.turn), Math.sin(laid.turn)) }, metres: { value: laid.metres }, corner: { value: CARD.corner }, show: { value: 0 }, dim: { value: 1 }, cut: { value: 9 }, scan: { value: 9 } };
      const card = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...layer, uniforms: u, vertexShader: PHOTO.vertex, fragmentShader: PHOTO.fragment })), group = new THREE.Group();
      card.renderOrder = 20; card.frustumCulled = false; group.add(card); group.position.copy(mid); group.name = 'living-reveal';
      stage.scene.add(group);
      run = { phase: 'arrive', t: 0, clock: 0, group, card, u, texture, apart, top: t, bottom: b, mood: getAvatar().mood ?? null, dotted: { grown: { value: 0 }, show: { value: 1 }, size: { value: 4 }, cut: { value: 9 } } };
      words.hidden = false; say('Reading your photo');
      onStart();
      return true;
    },
    /** The measurements are there. mesh: measurements.face_mesh, or null when the points could not be measured. */
    measured(mesh) { if (run) run.mesh = mesh ?? []; },
    /** The avatar wears the photo's face. */
    ready() { if (run) run.done = true; },
    /** Stops at once and shows the avatar as it is. */
    end,
    /** After the avatar moved and before the picture is drawn. */
    update(dt) {
      if (!run) return;
      if (!allowed()) { end(); return; }
      dt = Math.min(dt, 0.05); // building the head can stop the page for a moment: go on from there, do not jump
      const r = run, { u, dotted } = r;
      r.t += dt; r.clock += dt;
      const now = eyes();
      r.group.position.lerp(now.mid, 1 - Math.exp(-dt * 4));
      dotted.size.value = 2.9 * stage.renderer.getPixelRatio();
      const height = r.top - r.bottom, reading = r.phase === 'arrive' || r.phase === 'read';
      if (r.phase === 'arrive') u.show.value = smooth(r.t / 0.6);
      u.scan.value = reading ? r.top - height * (0.5 - 0.5 * Math.cos(r.clock * 2.1)) : 9;
      if (r.phase === 'read' && r.mesh) {
        const n = addPoints(r.mesh);
        if (n) { say(`${n} points measured on your face`); go('points'); } else { say('Shaping your avatar'); go('shape'); }
      } else if (r.phase === 'points') dotted.grown.value = 0.2 * smooth(r.t / 1.2);
      else if (r.phase === 'shape') { if (r.t > 0.2) say('Shaping your avatar'); if (r.done && (!r.cloud || r.t > TIMES.shape)) go('settle'); }
      // the photo steps back while the points turn to show their depth, and both are in place again for the change
      const turning = r.cloud && r.phase === 'shape';
      u.dim.value += ((turning ? 0.38 : 1) - u.dim.value) * (1 - Math.exp(-dt * 5));
      if (r.cloud) {
        if (turning) r.spin = Math.min(1, (r.spin ?? 0) + dt * 1.5); else if (r.phase !== 'points') r.spin = Math.max(0, (r.spin ?? 0) - dt * 2.4);
        if (turning) r.angle = (r.angle ?? 0) + dt * 1.9;
        r.cloud.rotation.y = 0.5 * Math.sin(r.angle ?? 0) * smooth(r.spin ?? 0);
      }
      if (r.phase === 'sweep') { const y = r.top + 0.02 - (height + 0.04) * smooth(r.t / TIMES.sweep); u.cut.value = u.scan.value = dotted.cut.value = y; }
      if (r.phase === 'after') {
        r.card.visible = false; dotted.cut.value = -9; dotted.show.value = 1 - smooth(r.t / 0.9);
        if (r.cloud) r.cloud.scale.setScalar(1 + 0.12 * smooth(r.t / 0.9));
        if (!r.smiled) { r.smiled = true; getAvatar().setMood?.('happy', { gesture: false }); say('Here you are'); }
      }
      if (TIMES[r.phase] && r.phase !== 'shape' && r.t >= TIMES[r.phase]) { if (NEXT[r.phase]) go(NEXT[r.phase]); else end(); }
    },
  };
}
