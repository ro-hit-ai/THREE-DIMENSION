// Stylised character built from an AvatarSpec. Same joint names, same joint positions and same rest pose as the
// mannequin in rig.js, so every gesture works unchanged. Only meshes differ.
//
//   const rig = buildStyledRig(spec);   // { root, joints, rest, applySpec(spec) }
//   rig.applySpec(newSpec);             // live update: colours, face proportions, hair, body thickness, size
//
// Conventions as in rig.js: faces +Z, left is +X, metres, limbs hang along -Y from their pivot.
import * as THREE from 'three';
import { JOINT_NAMES } from './rig.js';
import { DEFAULT_SPEC, HEAD_HEIGHT, normalizeSpec, specToColors, specToProportions } from './spec.js';
import { colorGains, createFaceCanvas, hexToRgb } from './faceCanvas.js';
import { FEATURE_Y, buildPatchGeometry, makePatchMapping, makePhotoMaterial, nosePlacement } from './facePatch.js';

const SKULL_R = { y: HEAD_HEIGHT / 2, z: 0.115 }; // skull ellipsoid radii (x comes from face_ratio)
const SKULL_CY = HEAD_HEIGHT / 2; // skull centre above the head pivot

const mat = (color, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

function capsuleDown(length, radius, material) {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(length - 2 * radius, 0.001), 6, 14);
  geo.translate(0, -length / 2, 0);
  return shadowed(new THREE.Mesh(geo, material));
}

/** z of the skull surface at (x, y) in head-pivot coordinates; features sit on it. */
export function skullSurfaceZ(x, y, halfWidth) {
  const u = x / halfWidth;
  const v = (y - SKULL_CY) / SKULL_R.y;
  return SKULL_R.z * Math.sqrt(Math.max(0, 1 - u * u - v * v));
}

export function buildStyledRig(initialSpec = DEFAULT_SPEC) {
  const m = {
    skin: mat(0xe0b08c, 0.6), hair: mat(0x2b1f1a, 0.55), shirt: mat(0x3b6ea5), pants: mat(0x34405a),
    shoe: mat(0x22252b, 0.5), brow: mat(0x2b1f1a, 0.7), iris: mat(0x4a3322, 0.4),
    white: mat(0xf4f4f0, 0.35), pupil: mat(0x0b0b0b, 0.3), mouth: mat(0x9c4a46, 0.5), sole: mat(0xe8e8e8, 0.6),
  };
  m.hair.side = THREE.DoubleSide;
  m.shirt.side = THREE.DoubleSide; // the lathe-turned shirt is an open shell

  const root = new THREE.Group();
  root.name = 'avatar-root';
  const joints = {};
  const thick = []; // [mesh, base x scale, base z scale] - scaled by `build`
  const joint = (name, parent, x, y, z) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    joints[name] = g;
    return g;
  };
  const addThick = (mesh, sx, sz) => { // remember the mesh's own x/z scale as the base that `build` multiplies
    if (sx !== undefined) mesh.scale.x = sx;
    if (sz !== undefined) mesh.scale.z = sz;
    thick.push([mesh, mesh.scale.x, mesh.scale.z]);
    return mesh;
  };

  // ---- pelvis, spine, torso (T-shirt) ----
  const hips = joint('hips', root, 0, 0.97, 0);
  const pelvis = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m.pants));
  pelvis.position.y = -0.05;
  pelvis.scale.set(0.165, 0.1, 0.1); // ellipsoid
  hips.add(addThick(pelvis));
  const spine = joint('spine', hips, 0, 0.08, 0);
  // One lathe-turned shirt body: hem at the hips, straight sides, sloping shoulders, neck opening.
  const profile = [[0.172, -0.1], [0.172, 0.05], [0.166, 0.2], [0.172, 0.33], [0.162, 0.42], [0.125, 0.482], [0.092, 0.512], [0.08, 0.524]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const torso = shadowed(new THREE.Mesh(new THREE.LatheGeometry(profile, 40), m.shirt));
  spine.add(addThick(torso, 1, 0.64));
  // T-shirt neckline: a flat rib band round the neck, tilted so the front dips lower than the back (a crew neck).
  m.rib = mat(0x2f5886, 0.8);
  m.rib.side = THREE.DoubleSide;
  const rib = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.072, 0.017, 32, 1, true), m.rib));
  rib.rotation.x = 0.2;
  rib.position.set(0, 0.512, 0.002);
  spine.add(rib);

  // ---- neck and head ----
  const neck = joint('neck', spine, 0, 0.5, 0);
  const neckMesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.11, 20), m.skin));
  neckMesh.position.y = 0.035;
  neck.add(neckMesh);
  const head = joint('head', neck, 0, 0.09, 0);

  const skull = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m.skin));
  head.add(skull);
  const faceParts = {
    eyes: [], brows: [], ears: [],
    mouth: shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1, 4, 8), m.mouth)),
    nose: shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), m.skin)),
  };
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 16, 12), m.white);
    white.scale.set(1, 0.8, 0.5);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 14, 10), m.iris);
    iris.scale.z = 0.4; iris.position.z = 0.0042;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 10, 8), m.pupil);
    pupil.scale.z = 0.4; pupil.position.z = 0.0068;
    eye.add(white, iris, pupil);
    head.add(eye);
    faceParts.eyes.push([eye, s]);
    const brow = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.0065, 0.009), m.brow));
    brow.rotation.z = s * 0.1; // outer ends lower: friendly, not worried
    head.add(brow);
    faceParts.brows.push([brow, s]);
    const ear = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), m.skin));
    ear.scale.set(0.35, 1, 0.7);
    head.add(ear);
    faceParts.ears.push([ear, s]);
  }
  faceParts.mouth.rotation.z = Math.PI / 2; // capsule axis -> x, so scale.y becomes the width
  head.add(faceParts.mouth, faceParts.nose);
  const hairGroup = new THREE.Group();
  hairGroup.name = 'hair';
  head.add(hairGroup);

  // ---- arms: sleeve + upper arm, forearm, hand with fingers ----
  for (const [side, s] of [['l', 1], ['r', -1]]) {
    const shoulder = joint(`shoulder_${side}`, spine, s * 0.23, 0.42, 0);
    shoulder.add(shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), m.shirt)));
    shoulder.add(addThick(capsuleDown(0.3, 0.04, m.skin)));
    const sleeve = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.14, 18), m.shirt));
    sleeve.position.y = -0.07;
    shoulder.add(addThick(sleeve));
    const elbow = joint(`elbow_${side}`, shoulder, 0, -0.3, 0);
    elbow.add(shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), m.skin)));
    elbow.add(addThick(capsuleDown(0.27, 0.036, m.skin)));
    const wrist = joint(`wrist_${side}`, elbow, 0, -0.27, 0);
    const palm = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.085, 0.03), m.skin));
    palm.position.y = -0.047;
    wrist.add(palm);
    for (let i = 0; i < 4; i++) {
      const len = [0.042, 0.048, 0.045, 0.036][i];
      const finger = capsuleDown(len, 0.0085, m.skin);
      finger.position.set(-0.027 + i * 0.018, -0.088, 0);
      finger.rotation.x = -0.12; // relaxed, slightly curled
      wrist.add(finger);
    }
    const thumb = capsuleDown(0.04, 0.0095, m.skin); // thumb on the body side
    thumb.position.set(-s * 0.043, -0.03, 0.004);
    thumb.rotation.set(-0.35, 0, -s * 0.5);
    wrist.add(thumb);
  }

  // ---- legs: trousers, shoes ----
  for (const [side, s] of [['l', 1], ['r', -1]]) {
    const hip = joint(`hip_${side}`, hips, s * 0.09, -0.05, 0);
    hip.add(addThick(capsuleDown(0.45, 0.066, m.pants)));
    const knee = joint(`knee_${side}`, hip, 0, -0.45, 0);
    knee.add(addThick(capsuleDown(0.42, 0.052, m.pants)));
    const ankle = joint(`ankle_${side}`, knee, 0, -0.42, 0);
    const shoe = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.05, 0.2), m.shoe));
    shoe.position.set(0, -0.025, 0.045);
    const toe = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 10), m.shoe));
    toe.scale.set(1, 0.55, 0.9);
    toe.position.set(0, -0.025, 0.12);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.008, 0.24), m.sole);
    sole.position.set(0, -0.046, 0.06);
    ankle.add(shoe, toe, sole);
  }

  // Rest pose identical to the mannequin (A-pose).
  joints.shoulder_l.rotation.z = 0.08;
  joints.shoulder_r.rotation.z = -0.08;
  const rest = {};
  for (const name of JOINT_NAMES) {
    if (!joints[name]) throw new Error(`styled rig is missing joint ${name}`);
    const r = joints[name].rotation;
    rest[name] = [r.x, r.y, r.z];
  }

  // ---- hair ----
  function disposeChildren(group) {
    for (const c of [...group.children]) {
      group.remove(c);
      c.geometry?.dispose();
    }
  }
  function buildHair(style, halfWidth) {
    disposeChildren(hairGroup);
    if (style === 'bald') return;
    const a = halfWidth, by = SKULL_R.y, bz = SKULL_R.z;
    const TILT = 0.66; // how far the cap is tilted back: smaller = the hairline sits lower on the forehead
    // A cap of an ellipsoid, tilted back so the hairline sits on the forehead and drops low behind the ears.
    const cap = (grow, tilt, theta) => {
      const geo = new THREE.SphereGeometry(1, 32, 22, 0, Math.PI * 2, 0, theta);
      geo.rotateX(-tilt);
      const mesh = shadowed(new THREE.Mesh(geo, m.hair));
      mesh.scale.set(a * grow, by * grow, bz * grow);
      mesh.position.set(0, SKULL_CY + 0.003, -0.004);
      return mesh;
    };
    // A point on the grown cap: psi = angle from the cap's pole (0 = crown, pi/2 = the rim), az = around it (0 = front).
    const AXIS_X = new THREE.Vector3(1, 0, 0);
    const onCap = (psi, az, grow, tilt = TILT) => {
      const d = new THREE.Vector3(Math.sin(psi) * Math.sin(az), Math.cos(psi), Math.sin(psi) * Math.cos(az)).applyAxisAngle(AXIS_X, -tilt);
      return new THREE.Vector3(d.x * a * grow, SKULL_CY + 0.003 + d.y * by * grow, -0.004 + d.z * bz * grow);
    };
    // A lump of hair (flattened ellipsoid) lying on the cap and facing outwards: the wavy look of textured hair.
    const lump = (pos, size, stretch = 1, roll = 0) => {
      const mesh = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), m.hair));
      mesh.position.copy(pos);
      const out = pos.clone().sub(new THREE.Vector3(0, SKULL_CY, 0)).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out); // local z points outwards
      mesh.rotateZ(roll);
      mesh.scale.set(size * stretch, size * 0.9, size * 0.7);
      return mesh;
    };
    const jitter = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1; // fixed pseudo-random 0..1 per index
    if (style === 'buzz') {
      hairGroup.add(cap(1.018, 0.85, Math.PI / 2));
      return;
    }
    if (style === 'wavy') {
      hairGroup.add(cap(1.075, TILT, Math.PI / 2));
      let n = 0;
      for (const [psi, count, size] of [[0.3, 5, 0.034], [0.62, 10, 0.033], [0.92, 15, 0.032], [1.18, 21, 0.031], [1.4, 26, 0.03], [1.55, 30, 0.03]]) {
        for (let k = 0; k < count; k++) {
          const az = ((k + 0.5 * jitter(n)) / count) * Math.PI * 2 - Math.PI;
          const front = Math.abs(az) < 0.5; // keep the forehead open; a few small curls form the fringe instead
          if (front && psi > 1.2) { n++; continue; }
          const j = jitter(n++);
          hairGroup.add(lump(onCap(psi + 0.06 * (j - 0.5), az, 1.1), size * (0.9 + 0.3 * j), 1.35, (az > 0 ? 1 : -1) * 0.7));
        }
      }
      for (const az of [-0.42, -0.2, 0, 0.2, 0.42]) hairGroup.add(lump(onCap(1.2 - 0.05 * Math.abs(az), az, 1.09), 0.024, 1.4, az * 2.2)); // fringe
      // ear-length curls at the back and sides
      const geo = new THREE.CylinderGeometry(1, 1, 0.1, 28, 1, true, Math.PI / 2 + 0.5, Math.PI - 1.0);
      const back = shadowed(new THREE.Mesh(geo, m.hair));
      back.scale.set(a * 1.085, 1, bz * 1.085);
      back.position.set(0, 0.05, -0.004);
      hairGroup.add(back);
      return;
    }
    if (style === 'quiff') {
      hairGroup.add(cap(1.075, TILT + 0.04, Math.PI / 2));
      const swoop = (y, z, rx, ry, rz, tilt, side = 0) => {
        const g = new THREE.SphereGeometry(1, 24, 16);
        const mesh = shadowed(new THREE.Mesh(g, m.hair));
        mesh.scale.set(rx, ry, rz);
        mesh.position.set(side, y, z);
        mesh.rotation.x = -tilt; // negative: the front end rises
        mesh.rotation.z = side * -3;
        return mesh;
      };
      hairGroup.add(swoop(SKULL_CY + by * 0.86, bz * 0.5, a * 0.86, 0.045, 0.09, 0.32));        // the swept-up wave
      hairGroup.add(swoop(SKULL_CY + by * 0.76, bz * 0.9, a * 0.66, 0.03, 0.042, 0.12));         // rolled front edge, sits on the forehead
      hairGroup.add(swoop(SKULL_CY + by * 0.9, bz * 0.3, a * 0.5, 0.04, 0.075, 0.45, 0.02));     // swept tip
      return;
    }
    hairGroup.add(cap(1.07, TILT, Math.PI / 2));
    if (style === 'long') {
      const geo = new THREE.CylinderGeometry(1, 1, 0.32, 28, 1, true, Math.PI / 2, Math.PI);
      const curtain = shadowed(new THREE.Mesh(geo, m.hair));
      curtain.scale.set(a * 1.08, 1, bz * 1.08);
      curtain.position.set(0, 0.0, -0.004);
      hairGroup.add(curtain);
    } else if (style === 'bun') {
      const bun = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), m.hair));
      bun.position.set(0, SKULL_CY + 0.1, -0.075);
      hairGroup.add(bun);
    }
  }

  // ---- expression: blinking and talking (modelled face, or the canvas photo face) ----
  const expr = { blink: 0, open: 0, widthFactor: 1, shape: 0 };
  let mouthWidth = 0.05;
  const LIP = new THREE.Color(0x9c4a46), INSIDE = new THREE.Color(0x2a0d10);
  let modelledKey = '';
  function setExpression(e, force = false) {
    Object.assign(expr, e);
    if (faceCanvas) {
      if (faceCanvas.set(expr) || force) canvasTexture.needsUpdate = true;
      return;
    }
    if (photo) return; // photo face without a canvas (no DOM): nothing to animate
    const key = `${Math.round(expr.blink * 20)}|${Math.round(expr.open * 40)}|${Math.round(expr.widthFactor * 20)}`;
    if (key === modelledKey && !force) return;
    modelledKey = key;
    for (const [eye] of faceParts.eyes) eye.scale.y = 1 - 0.92 * expr.blink; // eyelids: the eye squashes shut
    const o = expr.open;
    faceParts.mouth.scale.set(0.0075 + 0.017 * o, (mouthWidth / 2) * expr.widthFactor * (1 - 0.1 * o), 0.006 + 0.004 * o);
    m.mouth.color.copy(LIP).lerp(INSIDE, Math.min(1, o * 1.6));
  }

  // ---- photo face: a texture patch following the front of the skull ----
  let photo = null; // { texture, landmarks, lighting } while the photo face is on
  let patch = null;
  let lastProps = null;
  const hideModelledFace = (on) => {
    for (const [eye] of faceParts.eyes) eye.visible = !on;
    for (const [brow] of faceParts.brows) brow.visible = !on;
    faceParts.mouth.visible = !on;
  };
  // the photo face is drawn into a canvas so it can blink and talk (see faceCanvas.js); null when there is no DOM
  let faceCanvas = null, canvasTexture = null;
  function dropCanvas() {
    canvasTexture?.dispose(); faceCanvas?.dispose(); canvasTexture = faceCanvas = null;
  }
  // "match patch to skin": gains that move the photo's median skin colour towards the avatar's skin tone
  let skinHex = DEFAULT_SPEC.skin_tone;
  const currentGains = () => (photo?.skinMedian ? colorGains(hexToRgb(photo.skinMedian), hexToRgb(skinHex), photo.match ?? 1) : [1, 1, 1]);
  function setPhotoMatch(strength) {
    if (!photo) return;
    photo.match = strength;
    if (faceCanvas) { faceCanvas.setGains(currentGains()); canvasTexture.needsUpdate = true; }
  }
  function makeFaceTexture(src) {
    const makeCanvas = src.makeCanvas ?? (typeof document !== 'undefined' ? () => document.createElement('canvas') : null);
    const image = src.texture.image;
    if (!makeCanvas || !image || !(image.width > 0 || image.videoWidth > 0)) return null;
    try {
      faceCanvas = createFaceCanvas({ image, landmarks: src.landmarks, makeCanvas, gains: currentGains() });
    } catch { faceCanvas = null; return null; } // no 2D context etc.: fall back to the still photo
    canvasTexture = new THREE.CanvasTexture(faceCanvas.canvas);
    canvasTexture.colorSpace = src.texture.colorSpace;
    canvasTexture.anisotropy = src.texture.anisotropy;
    return canvasTexture;
  }
  function refreshPhoto() {
    if (patch) { head.remove(patch); patch.geometry.dispose(); patch.material.dispose(); patch = null; }
    dropCanvas();
    if (!photo || !lastProps) { hideModelledFace(false); faceParts.nose.scale.set(0.9, 1.25, 1.1); return; }
    const a = lastProps.headWidth / 2;
    let mapping;
    try {
      mapping = makePatchMapping(photo.landmarks, a, lastProps.eyeX);
    } catch {
      photo = null; hideModelledFace(false); return; // unusable landmarks: stay with the modelled face
    }
    patch = new THREE.Mesh(buildPatchGeometry(mapping), makePhotoMaterial(makeFaceTexture(photo) ?? photo.texture, photo.lighting, photo.emissive));
    setExpression(expr, true);
    patch.name = 'photo-face';
    patch.renderOrder = 2;
    head.add(patch);
    hideModelledFace(true);
    // keep a sensible nose: smaller and at the photo nose's height, so it adds a profile without hiding the photo
    const n = nosePlacement(mapping, photo.landmarks);
    faceParts.nose.position.set(n.x, n.y, skullSurfaceZ(n.x, n.y, a) + 0.008);
    faceParts.nose.scale.set(0.8, 1.0, 0.8);
  }
  function setPhotoFace(opts) {
    photo = opts && opts.texture && opts.landmarks ? { lighting: undefined, ...opts } : null;
    refreshPhoto();
  }

  // ---- live update ----
  let currentStyle = null;
  let currentHalfWidth = null;
  function applySpec(input) {
    const spec = normalizeSpec(input);
    const c = specToColors(spec);
    const p = specToProportions(spec);
    m.skin.color.set(c.skin);
    skinHex = c.skin;
    m.hair.color.set(c.hair);
    m.brow.color.set(c.hair).multiplyScalar(0.8);
    m.shirt.color.set(c.shirt);
    m.rib.color.set(c.shirt).multiplyScalar(0.8);
    m.pants.color.set(c.trousers);

    const a = p.headWidth / 2;
    skull.scale.set(a, SKULL_R.y, SKULL_R.z);
    skull.position.y = SKULL_CY;
    for (const [eye, s] of faceParts.eyes) {
      const x = s * p.eyeX, y = FEATURE_Y.eyes;
      eye.position.set(x, y, skullSurfaceZ(x, y, a) - 0.004);
    }
    for (const [brow, s] of faceParts.brows) {
      const x = s * p.eyeX, y = 0.172;
      brow.position.set(x, y, skullSurfaceZ(x, y, a) + 0.001);
    }
    for (const [ear, s] of faceParts.ears) ear.position.set(s * (a + 0.002), 0.118, -0.006);
    faceParts.nose.position.set(0, 0.1, skullSurfaceZ(0, 0.1, a) + 0.011);
    faceParts.nose.scale.set(0.9, 1.25, 1.1);
    faceParts.mouth.position.set(0, FEATURE_Y.mouth, skullSurfaceZ(0, FEATURE_Y.mouth, a) - 0.001);
    mouthWidth = p.mouthWidth;
    modelledKey = ''; // the mouth is rebuilt from the spec; setExpression re-applies the opening below
    faceParts.mouth.scale.set(0.0075, p.mouthWidth / 2, 0.006); // capsule is 2 units long: y scale = half the width
    if (spec.hair_style !== currentStyle || a !== currentHalfWidth) {
      buildHair(spec.hair_style, a);
      currentStyle = spec.hair_style;
      currentHalfWidth = a;
    }
    lastProps = p;
    refreshPhoto();
    setExpression(expr, true);
    for (const [mesh, sx, sz] of thick) { mesh.scale.x = sx * p.build; mesh.scale.z = sz * p.build; }
    root.scale.setScalar(p.scale);
  }
  applySpec(initialSpec);

  return { root, joints, rest, applySpec, setPhotoFace, setPhotoMatch, setExpression, hairGroup, materials: m, faceParts, get photoMesh() { return patch; }, get faceCanvas() { return faceCanvas; } };
}
