// Magic Mirror's drawing: the camera picture and the pieces on it, in one WebGL canvas.
//  - The picture is the very frame the tracker read (it comes back from the tracker with the face's place), so the pieces never lag behind it.
//  - A camera with the tracker's field of view (pose.js FOV_DEGREES), cropped as the picture is to fill the screen, draws the pieces where the
//    face is; the face's transform carries them from the canonical face's centimetres onto it.
//  - The face (MediaPipe's canonical mesh), an egg for the rest of the head, the ears and the neck are drawn into depth only, so glasses
//    temples and earrings go behind the face and the ears when the head turns. The face also catches the pieces' soft shadows.
//  - The lamps and the reflections follow the light measured on the face (pose.js lightFrom).
// Nothing here keeps or sends the picture.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CANON } from './faceCanon.js';
import { FOV_DEGREES, apply, bodyMatrix, coverCrop, createSwing, lightFrom } from './pose.js';
import { HEAD, LYRA, MIRA, SOL, TIDE, tideDial } from './items.js';
import { handsAt } from './hand.js';
import { makeEarrings, makeGlasses, makeNecklace, makeRing, makeWatch, dispose } from './pieces.js';
import { createRoomReflections, createSparkles, facetsOf } from './realism.js';

const BACKGROUND_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const BACKGROUND_FRAG = /* glsl */`uniform sampler2D map; uniform vec4 crop; varying vec2 vUv;
void main() {
  vec2 p = mix(crop.xy, crop.zw, vec2(vUv.x, 1.0 - vUv.y));
  gl_FragColor = texture2D(map, p);
  #include <colorspace_fragment>
}`;

/**
 * @param canvas the WebGL canvas (the page shows it mirrored when the view is a mirror; this draws the camera's own view)
 * @returns { setPicture(picture, w, h), setFace(matrix|null, dt), setLight(samples), wear(kind, item|null), split(x|null), render(), size(), capture(), thumbnail(item) }
 */
export function createTryOnScene(canvas, { pixelRatio = Math.min(globalThis.devicePixelRatio || 1, 2), glints = true, shadows = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; // for the pieces; the picture is shown as it is
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment(); scene.environment = pmrem.fromScene(room, 0.03).texture; dispose(room); pmrem.dispose(); // until the camera's room is known
  const reflections = createRoomReflections(renderer), sparkles = createSparkles(scene);
  const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 4 / 3, 2, 3000); // centimetres

  // the picture, behind everything
  const pictureTex = new THREE.Texture(); pictureTex.colorSpace = THREE.SRGBColorSpace; pictureTex.flipY = false; pictureTex.generateMipmaps = false; pictureTex.minFilter = THREE.LinearFilter;
  const background = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: pictureTex }, crop: { value: new THREE.Vector4(0, 0, 1, 1) } }, vertexShader: BACKGROUND_VERT, fragmentShader: BACKGROUND_FRAG, depthTest: false, depthWrite: false, toneMapped: false }));
  background.frustumCulled = false; background.renderOrder = -1000; scene.add(background);

  // the face: everything on it moves with this
  const face = new THREE.Group(); face.matrixAutoUpdate = false; face.visible = false; scene.add(face);
  const faceGeo = new THREE.BufferGeometry(); faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(CANON.points, 3)); faceGeo.setIndex(CANON.triangles.slice()); faceGeo.computeVertexNormals();
  const hidden = new THREE.MeshBasicMaterial({ colorWrite: false });
  const occluders = new THREE.Group();
  occluders.add(new THREE.Mesh(faceGeo, hidden));
  const egg = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), hidden); egg.position.fromArray(HEAD.centre); egg.scale.fromArray(HEAD.radii); occluders.add(egg);
  for (const s of [1, -1]) { // the ears, as flat ovals standing out from the head behind the face's edge
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hidden); ear.position.set(s * 7.95, 1.25, -4.5); ear.scale.set(0.35, 2.7, 1.55); ear.rotation.y = s * 0.25; occluders.add(ear);
  }
  occluders.traverse((o) => { o.renderOrder = -10; }); face.add(occluders);
  // the neck: it hides the back of a chain and an earring behind it; it turns only partly with the head (pose.js bodyMatrix)
  const body = new THREE.Group(); body.matrixAutoUpdate = false; body.visible = false; scene.add(body);
  const N = LYRA.neck, neck = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.06, N.top - N.bottom, 28, 1, false), hidden);
  neck.scale.set(N.rx, 1, N.rz); neck.position.set(N.x, (N.top + N.bottom) / 2, N.z); neck.renderOrder = -10; body.add(neck);
  // the hand (step 5): the ring on its finger and the watch on the wrist, each with what hides its back (hand.js places them)
  const ringHolder = new THREE.Group(), wristHolder = new THREE.Group();
  for (const g of [ringHolder, wristHolder]) { g.matrixAutoUpdate = false; g.visible = false; scene.add(g); }
  const finger = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), hidden); finger.scale.set(SOL.inner * 0.985, 6, SOL.inner * 0.985); finger.position.y = 0.9; ringHolder.add(finger);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40), hidden); arm.scale.set(TIDE.ax * 0.985, 17, TIDE.az * 0.985); arm.position.y = -6; wristHolder.add(arm);
  const besides = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), hidden); m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = -10; scene.add(m); return m; }); // the middle and little fingers next to the ring
  for (const o of [finger, arm]) o.renderOrder = -10;
  const catcher = new THREE.Mesh(faceGeo, new THREE.ShadowMaterial({ opacity: 0.26, depthWrite: false })); catcher.receiveShadow = true; catcher.renderOrder = 1; face.add(catcher);

  // the lamps
  const around = new THREE.HemisphereLight(0xffffff, 0x8a7a70, 0.8); scene.add(around);
  const key = new THREE.DirectionalLight(0xffffff, 2); key.castShadow = true;
  key.shadow.mapSize.set(256, 256); key.shadow.radius = 3; // coarse and filtered: a thin wire's shadow is a soft, faint shade, as in life
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 5, far: 120 });
  scene.add(key, key.target);
  let light = lightFrom({ left: [0.2, 0.15, 0.12], right: [0.2, 0.15, 0.12], top: [0.2, 0.15, 0.12], bottom: [0.2, 0.15, 0.12], all: [0.2, 0.2, 0.2] });

  // what is worn
  const worn = { glasses: null, earrings: null, necklaces: null, rings: null, watches: null };
  let ringScale = 1;
  let drops = null; const swings = [createSwing(), createSwing()], pendantSwing = createSwing();
  let picture = null, pictureSize = [4, 3], splitAt = null, faceMatrix = null, faceScale = 1, lower = 0;
  const v = new THREE.Vector3(), out = new THREE.Vector3(), basis = new THREE.Matrix4();

  function wear(kind, item) {
    const was = worn[kind];
    if (kind === 'rings' || kind === 'watches') {
      if (was) { was.group.parent?.remove(was.group); dispose(was.group); }
      worn[kind] = null; if (!item) return;
      if (kind === 'rings') { const group = makeRing(item), stone = group.children.find((c) => c.userData.stone); ringHolder.add(group); worn.rings = { item, group, stones: [{ mesh: stone, facets: facetsOf(stone.geometry), tint: stone.material.color.getHex() }] }; }
      else { const w = makeWatch(item); wristHolder.add(w.group); worn.watches = { item, ...w }; }
      return;
    }
    if (was?.chain) { body.remove(was.chain); scene.remove(was.pendant); dispose(was.chain); dispose(was.pendant); } else if (was) { face.remove(was.group ?? was.studs); dispose(was.group ?? was.studs); if (was.drops) for (const d of was.drops) { scene.remove(d); dispose(d); } }
    worn[kind] = null;
    key.castShadow = shadows && (kind === 'glasses' ? !!item : !!worn.glasses); // only the glasses cast a shadow on the face: no shadow work without them
    if (!item) { if (kind === 'earrings') drops = null; return; }
    if (kind === 'glasses') { const group = makeGlasses(item); face.add(group); worn.glasses = { item, group }; }
    if (kind === 'earrings') {
      const e = makeEarrings(item); face.add(e.studs); for (const d of e.drops) { d.visible = false; scene.add(d); }
      const stone = e.drops[0].children.find((c) => c.userData.stone), facets = stone ? facetsOf(stone.geometry) : null;
      worn.earrings = { item, ...e, stones: facets ? e.drops.map((d) => ({ mesh: d.children.find((c) => c.userData.stone), facets, tint: stone.material.color.getHex() })) : [] };
      drops = e; for (const s of swings) s.reset();
    }
    if (kind === 'necklaces') {
      const n = makeNecklace(item); body.add(n.chain); n.pendant.visible = false; scene.add(n.pendant);
      const stone = n.pendant.children.find((c) => c.userData.stone);
      worn.necklaces = { item, ...n, stones: [{ mesh: stone, facets: facetsOf(stone.geometry), tint: stone.material.color.getHex() }] };
      pendantSwing.reset();
    }
  }

  function size() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    const crop = coverCrop(pictureSize[0] / pictureSize[1], w / h, lower);
    background.material.uniforms.crop.value.set(...crop);
    camera.aspect = pictureSize[0] / pictureSize[1];
    const W = 10000, H = W / camera.aspect;
    camera.setViewOffset(W, H, crop[0] * W, crop[1] * H, (crop[2] - crop[0]) * W, (crop[3] - crop[1]) * H);
    camera.updateProjectionMatrix();
    return { w, h, crop };
  }

  /** The frame the tracker read. The previous one is closed once this one is drawn. */
  let toClose = null;
  function setPicture(next, w, h) {
    if (!next) return;
    toClose?.close?.(); toClose = picture; picture = next;
    pictureTex.image = next; pictureTex.needsUpdate = true;
    if (w !== pictureSize[0] || h !== pictureSize[1]) { pictureSize = [w, h]; size(); }
  }

  function setFace(matrix, dt) {
    faceMatrix = matrix;
    face.visible = body.visible = !!matrix;
    if (!matrix) { for (const s of swings) s.reset(); pendantSwing.reset(); if (drops) for (const d of drops.drops) d.visible = false; if (worn.necklaces) worn.necklaces.pendant.visible = false; return; }
    face.matrix.fromArray(matrix); face.matrixWorldNeedsUpdate = true;
    const bm = bodyMatrix(matrix); body.matrix.fromArray(bm); body.matrixWorldNeedsUpdate = true;
    if (worn.necklaces) hangPendant(bm, dt);
    faceScale = Math.cbrt(Math.abs(face.matrix.determinant()));
    // the main lamp, from the side the face is lit from, aimed at the face
    const dir = v.fromArray(light.key).transformDirection(face.matrix);
    key.target.position.set(matrix[12], matrix[13], matrix[14]);
    key.position.copy(key.target.position).addScaledVector(dir, 50);
    key.target.updateMatrixWorld();
    if (drops) hang(matrix, dt);
  }

  /**
   * The hand: hand.js's frames, smoothed by app.js. { ring: 4x4|null, watch: 4x4|null, wrist: { across, deep } (cm), besides: [4x4, 4x4]|null }
   * or null when no hand is seen.
   */
  function setHand(h) {
    ringHolder.visible = !!(h?.ring && worn.rings); wristHolder.visible = !!(h?.watch && worn.watches);
    if (ringHolder.visible) { ringHolder.matrix.fromArray(h.ring); ringHolder.matrixWorldNeedsUpdate = true; ringScale = Math.cbrt(Math.abs(ringHolder.matrix.determinant())); }
    if (wristHolder.visible) {
      wristHolder.matrix.fromArray(h.watch); wristHolder.matrixWorldNeedsUpdate = true;
      if (h.wrist) { worn.watches.fit({ across: h.wrist.across * 1.04, deep: h.wrist.deep * 1.04 }); arm.scale.set(h.wrist.across * 0.985, 17, h.wrist.deep * 0.985); } // a strap lies a little loose on the skin // the strap round this wrist, and the arm that hides its back
    }
    besides.forEach((m, i) => { m.visible = ringHolder.visible && !!h?.besides?.[i]; if (m.visible) { m.matrix.fromArray(h.besides[i]); m.matrixWorldNeedsUpdate = true; } });
  }

  // each drop hangs from its stud and swings in the camera's space; its stone faces out from the head, a little forwards
  function hang(matrix, dt) {
    for (let i = 0; i < 2; i++) {
      const d = drops.drops[i], side = d.userData.side;
      const pivot = apply(matrix, [side * MIRA.lobe[0], MIRA.lobe[1] + drops.pivot[1], MIRA.lobe[2]]);
      const bob = swings[i].step(pivot, dt, drops.link * faceScale);
      const up = new THREE.Vector3(pivot[0] - bob[0], pivot[1] - bob[1], pivot[2] - bob[2]).normalize();
      const facing = out.set(side * 0.8, 0, 0.6).transformDirection(face.matrix);
      const z = facing.addScaledVector(up, -facing.dot(up)).normalize(), x = new THREE.Vector3().crossVectors(up, z);
      basis.makeBasis(x, up, z).scale(v.set(faceScale, faceScale, faceScale)).setPosition(pivot[0], pivot[1], pivot[2]);
      d.matrixAutoUpdate = false; d.matrix.copy(basis); d.matrixWorldNeedsUpdate = true; d.visible = true;
    }
  }

  // the pendant hangs from the chain's lowest point and swings in the camera's space; its face looks forwards from the chest
  function hangPendant(bm, dt) {
    const n = worn.necklaces, pivot = apply(bm, n.hang), bob = pendantSwing.step(pivot, dt, (0.32 + LYRA.stoneLength / 2) * faceScale);
    const up = new THREE.Vector3(pivot[0] - bob[0], pivot[1] - bob[1], pivot[2] - bob[2]).normalize();
    const facing = out.set(bm[8], bm[9], bm[10]).normalize();
    const z = facing.addScaledVector(up, -facing.dot(up)).normalize(), x = new THREE.Vector3().crossVectors(up, z);
    basis.makeBasis(x, up, z).scale(v.set(faceScale, faceScale, faceScale)).setPosition(pivot[0], pivot[1], pivot[2]);
    n.pendant.matrixAutoUpdate = false; n.pendant.matrix.copy(basis); n.pendant.matrixWorldNeedsUpdate = true; n.pendant.visible = true;
  }

  function setLight(samples) {
    const next = lightFrom(samples), k = 0.25; // eased, so the light does not flicker with the picture's noise
    light = { key: light.key.map((c, i) => c + (next.key[i] - c) * k), keyPower: light.keyPower + (next.keyPower - light.keyPower) * k, around: light.around + (next.around - light.around) * k, tint: light.tint.map((c, i) => c + (next.tint[i] - c) * k), exposure: light.exposure + (next.exposure - light.exposure) * k };
    const tint = new THREE.Color(...light.tint);
    key.color.copy(tint); key.intensity = light.keyPower;
    around.color.copy(tint); around.groundColor.copy(tint).multiplyScalar(0.55); around.intensity = light.around;
    scene.environmentIntensity = roomKnown ? 1.15 : light.exposure;
  }

  // the main lamp's direction in the camera's space (it is measured in the face's own)
  const keyWorld = () => { const d = v.fromArray(light.key); if (faceMatrix) d.transformDirection(face.matrix); return d.toArray(); };
  let roomKnown = false;
  /** The reflections from the camera picture (call about once a second; app.js does). */
  function setRoom(picture) {
    scene.environment = reflections.update(picture, { ...light, keyWorld: keyWorld() });
    roomKnown = true; scene.environmentIntensity = 1.15;
  }

  function render() {
    const stones = [...(face.visible ? [...(worn.earrings?.stones ?? []), ...(worn.necklaces?.stones ?? [])] : []), ...(ringHolder.visible ? worn.rings?.stones ?? [] : [])];
    if (worn.watches && wristHolder.visible) worn.watches.setTime(handsAt());
    if (glints && stones.length) {
      const k = keyWorld(), top = new THREE.Vector3(0, 1, 0.35).normalize().toArray();
      sparkles.update(stones, [{ dir: k, power: 0.5 * light.keyPower }, { dir: top, power: 0.7 * light.around }, { dir: [0, 0, 1], power: 0.45 }], face.visible ? faceScale : ringScale, performance.now() / 1000); // the main lamp, the light overhead, the screen in front
    } else sparkles.hide();
    renderer.setScissorTest(false);
    renderer.render(scene, camera);
    if (splitAt != null && splitAt > 0) { // the part before: the picture alone
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const extras = [...(drops?.drops ?? []), ...(worn.necklaces ? [worn.necklaces.pendant] : []), body, ringHolder, wristHolder];
      const shown = [face.visible, ...extras.map((d) => d.visible)];
      face.visible = false; for (const d of extras) d.visible = false;
      const glints = scene.children.filter((o) => o.isSprite && o.visible); for (const g of glints) g.visible = false;
      renderer.setScissorTest(true); renderer.setScissor(0, 0, splitAt * w, h); renderer.setViewport(0, 0, w, h);
      renderer.render(scene, camera);
      renderer.setScissorTest(false);
      face.visible = shown[0]; extras.forEach((d, i) => { d.visible = shown[i + 1]; }); for (const g of glints) g.visible = true;
    }
    if (toClose) { toClose.close?.(); toClose = null; }
  }

  let probe = null;
  /**
   * For the checks (tools/render-tryon.mjs): the watch as drawn against the arm in the picture, along a line square to the arm through the
   * dial. Draws the frame with the watch and without it; where they differ is the watch, and where the picture without it stops being skin
   * is the arm's edge. Returns { radius: the case's (pixels of a `width` wide copy), sides: [{ watch, arm }, { watch, arm }] (how far each
   * reaches from the dial's middle, either way) }, or null.
   */
  function watchSeen(width = 360) {
    if (!worn.watches || !wristHolder.visible) return null;
    const c = renderer.domElement, W = width, H = Math.round((width * c.height) / Math.max(1, c.width));
    probe ??= document.createElement('canvas'); Object.assign(probe, { width: W, height: H });
    const g = probe.getContext('2d', { willReadFrequently: true }), grab = () => { g.clearRect(0, 0, W, H); g.drawImage(c, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
    render(); const on = grab();
    wristHolder.visible = false; render(); const off = grab(); wristHolder.visible = true; render();
    const head = worn.watches.group.getObjectByName('case'), dz = tideDial()[2];
    const px = (v) => { const p = v.clone().project(camera); return [((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H]; };
    const mid = px(head.localToWorld(new THREE.Vector3(0, 0, dz))), rim = px(head.localToWorld(new THREE.Vector3(TIDE.case, 0, dz))), rim2 = px(head.localToWorld(new THREE.Vector3(0, TIDE.case, dz)));
    const o = new THREE.Vector3().setFromMatrixPosition(wristHolder.matrix), up = new THREE.Vector3().setFromMatrixColumn(wristHolder.matrix, 1).normalize();
    const a0 = px(o), a1 = px(o.clone().add(up)), l = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1, dir = [-(a1[1] - a0[1]) / l, (a1[0] - a0[0]) / l];
    const radius = Math.max(Math.hypot(rim[0] - mid[0], rim[1] - mid[1]), Math.hypot(rim2[0] - mid[0], rim2[1] - mid[1]));
    const at = (data, t) => { const x = Math.round(mid[0] + dir[0] * t), y = Math.round(mid[1] + dir[1] * t); if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = 4 * (y * W + x); return [data[i], data[i + 1], data[i + 2]]; };
    const skin = (p) => p && p[0] > 60 && p[0] > p[1] && p[1] > p[2] && (p[0] - p[2]) / (p[0] + 1) > 0.28;
    const sides = [1, -1].map((sign) => {
      let watch = 0, gap = 0, arm = null, out = 0;
      for (let t = 0; t < radius * 5; t++) {
        const a = at(on, sign * t), b = at(off, sign * t); if (!a || !b) break;
        if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 24) { watch = t; gap = 0; } else if (++gap > 5 && t > radius) { if (arm != null) break; }
        if (arm == null) { out = skin(b) ? 0 : out + 1; if (out === 3 && t > 3) arm = t - 2; }
      }
      return { watch, arm };
    });
    return { radius, sides };
  }

  /** Pictures of the pieces for the picker, as image URLs (drawn on this canvas before the camera starts; the canvas is sized back afterwards). */
  function thumbnails(items, [w, h] = [360, 270]) {
    const shop = new THREE.Scene(); shop.environment = scene.environment; shop.environmentIntensity = 0.95;
    shop.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc6, 1.4));
    const lamp = new THREE.DirectionalLight(0xffffff, 2.2); lamp.position.set(-30, 50, 60); shop.add(lamp);
    const look = new THREE.PerspectiveCamera(30, w / h, 1, 500);
    renderer.setSize(w, h, false); renderer.setClearColor(0x4a4550, 1); // darkish, as the picker: metal shows its shine against it
    const urls = [];
    for (const item of items) {
      const holder = new THREE.Group(); shop.add(holder);
      if (item.kind === 'glasses') {
        const g = makeGlasses(item); g.rotation.set(0.12, -0.55, 0); g.traverse((o) => { if (o.userData.onSkin) o.visible = false; }); holder.add(g);
        look.position.set(0, 4.5, 34); look.lookAt(0, 2.4, 0); look.fov = 28;
      } else if (item.kind === 'necklaces') {
        const n = makeNecklace(item); n.chain.traverse((o) => { if (o.userData.onSkin || o.userData.half === 'back') o.visible = false; });
        n.pendant.position.fromArray(n.hang); holder.add(n.chain, n.pendant);
        look.position.set(0, -16.5, 34); look.lookAt(0, -18.6, 0); look.fov = 23;
      } else if (item.kind === 'rings') {
        const r = makeRing(item); r.rotation.set(-1.05, 0, 0.18); holder.add(r); // standing up, a little turned, the stone towards the camera and up
        look.position.set(0, 0.9, 11); look.lookAt(0, 0.55, 0); look.fov = 19;
      } else if (item.kind === 'watches') {
        const w = makeWatch(item); w.setTime({ hour: (10 / 12 + 10 / 720) * 2 * Math.PI, minute: (10 / 60) * 2 * Math.PI, second: (32 / 60) * 2 * Math.PI }); // ten past ten, as watches are shown
        w.group.rotation.set(-0.5, 0, Math.PI / 2); holder.add(w.group); // 12 o'clock up, tipped back a little
        look.position.set(0, 0.6, 20); look.lookAt(0, -0.2, 2.6); look.fov = 22;
      } else {
        const e = makeEarrings(item);
        e.drops.forEach((d, i) => {
          const x = i ? -1.35 : 1.35, stud = e.studs.children[i].clone(); stud.position.set(x, 0, 0); stud.rotation.set(0, 0, 0);
          d.position.set(x, e.pivot[1], 0); d.rotation.y = i ? 0.35 : -0.35; holder.add(stud, d);
        });
        look.position.set(0, -1.1, 10.5); look.lookAt(0, -1.35, 0); look.fov = 25;
      }
      look.aspect = w / h; look.updateProjectionMatrix();
      renderer.render(shop, look);
      urls.push(canvas.toDataURL('image/jpeg', 0.9));
      shop.remove(holder); dispose(holder);
    }
    renderer.setClearColor(0x000000, 1); size();
    return urls;
  }

  return { renderer, scene, camera, face, worn, setPicture, setFace, setHand, setLight, setRoom, wear, size, render, thumbnails, watchSeen,
    /** null: no before/after; else the share of the canvas, from its left, that shows the picture without the pieces. */
    split(x) { splitAt = x == null ? null : Math.max(0, Math.min(1, x)); },
    /** 0: the picture centred; 1: as low as it goes, so the neck and chest show above the picker (for necklaces). */
    lower(k) { if (k !== lower) { lower = k; size(); } },
    get light() { return light; }, get faceMatrix() { return faceMatrix; },
    dispose() { for (const k of Object.keys(worn)) wear(k, null); reflections.dispose(); renderer.dispose(); },
  };
}
