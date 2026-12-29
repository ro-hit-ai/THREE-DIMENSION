// Magic Mirror, step 2: what makes the pieces look real on the camera picture.
//  - Reflections of your own room: the metal and the stones mirror a blurred copy of the camera picture (its colours and its brightness), with
//    the lamps measured on the face (pose.js lightFrom) as bright patches in it, rebuilt about once a second (pose.js roomMap).
//  - Sparkle: a cut stone flashes when one of its facets mirrors a lamp into the camera (pose.js facetGlints); a small star is drawn there.
//  - A soft touch shadow under each nose pad.
// The picture is only ever drawn into small canvases here; nothing is kept or sent.
import * as THREE from 'three';
import { facetGlints, roomMap } from './pose.js';

/**
 * The environment the pieces reflect, made from the camera picture (pose.js roomMap), with the measured lamps in it. update(picture, light)
 * about once a second returns the new environment map. Small on purpose: reflections on thin metal are blurred anyway, and it costs little.
 */
export function createRoomReflections(renderer, { w = 128, h = 64 } = {}) {
  const small = Object.assign(document.createElement('canvas'), { width: 32, height: 18 }), gs = small.getContext('2d', { willReadFrequently: true });
  const half = new Uint16Array(w * h * 4);
  const tex = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace; tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target = null;
  return {
    /** picture: what the camera saw (ImageBitmap, canvas or video); light: from lightFrom, with keyWorld (its direction in the camera's space) */
    update(picture, { keyWorld, keyPower, around, tint }) {
      gs.drawImage(picture, 0, 0, small.width, small.height);
      const lamps = [{ dir: keyWorld, power: 3 + 3 * keyPower, colour: tint, width: 0.28 }, { dir: [0, 0.94, 0.33], power: 0.8 + 1.6 * around, colour: tint, width: 0.6 }];
      const map = roomMap(gs.getImageData(0, 0, small.width, small.height).data, small.width, small.height, lamps, w, h);
      for (let i = 0; i < map.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, map[i]));
      tex.needsUpdate = true;
      // into the same target each time: the materials keep the same environment texture, so nothing has to be set up again for them
      target = pmrem.fromEquirectangular(tex, target);
      return target.texture;
    },
    dispose() { target?.dispose(); pmrem.dispose(); tex.dispose(); },
  };
}

/** A small four-pointed star with a soft middle, for glints. */
function starTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d');
  const glow = g.createRadialGradient(32, 32, 0, 32, 32, 14); glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.35, 'rgba(255,255,255,0.55)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
  for (const [len, wide, turn] of [[31, 2.2, 0], [31, 2.2, Math.PI / 2], [15, 1.3, Math.PI / 4], [15, 1.3, -Math.PI / 4]]) {
    g.save(); g.translate(32, 32); g.rotate(turn);
    const ray = g.createLinearGradient(-len, 0, len, 0); ray.addColorStop(0, 'rgba(255,255,255,0)'); ray.addColorStop(0.5, 'rgba(255,255,255,1)'); ray.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = ray; g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, -wide); g.lineTo(len, 0); g.lineTo(0, wide); g.closePath(); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** The facets of a flat-faceted stone geometry (non-indexed: three corners per facet): centres and normals, in its own coordinates. */
export function facetsOf(geometry) {
  const p = geometry.attributes.position.array, centres = [], normals = [];
  for (let i = 0; i < p.length; i += 9) {
    const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], c = [p[i + 6], p[i + 7], p[i + 8]];
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    if (l < 1e-9) continue;
    centres.push(a.map((v, k) => (v + b[k] + c[k]) / 3)); normals.push(n.map((v) => v / l));
  }
  return { centres, normals };
}

/**
 * Glints on the stones. update(stones, lights, scale, time): stones = [{ mesh, facets }], lights in the camera's space. Up to `most` stars per stone,
 * drawn just in front of the facet, hidden like everything else when the head is in front, twinkling a little.
 */
export function createSparkles(scene, { most = 2, size = 1.15 } = {}) {
  const map = starTexture(), stars = [];
  const take = (i) => {
    while (stars.length <= i) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
      s.renderOrder = 20; s.visible = false; scene.add(s); stars.push(s);
    }
    return stars[i];
  };
  const m = new THREE.Matrix4();
  return {
    update(stones, lights, scale, time) {
      let n = 0;
      for (const { mesh, facets, tint } of stones) {
        if (!mesh.visible || !mesh.parent?.visible) continue;
        mesh.updateWorldMatrix(true, false); m.copy(mesh.matrixWorld);
        for (const g of facetGlints(facets.centres, facets.normals, m.elements, lights, { most })) {
          const s = take(n++), k = Math.min(1, g.strength), toward = Math.hypot(...g.at);
          s.position.set(...g.at.map((c) => c - (c / toward) * 0.2)); // a little nearer the camera than the facet, so the stone does not hide it
          const twinkle = 0.75 + 0.25 * Math.sin(time * 9 + n * 2.1);
          s.scale.setScalar(size * scale * (0.45 + 0.75 * k) * twinkle);
          s.material.rotation = 0.3 * Math.sin(time * 1.7 + n);
          s.material.opacity = Math.min(1, 0.55 + k) * twinkle;
          s.material.color.set(tint ?? 0xffffff).lerp(new THREE.Color(0xffffff), 0.6);
          s.visible = true;
        }
      }
      for (let i = n; i < stars.length; i++) stars[i].visible = false;
      return n;
    },
    hide() { for (const s of stars) s.visible = false; },
  };
}

let blob = null;
/** A soft round shadow (alpha map), for where something touches the skin. */
export function softBlob() {
  if (blob) return blob;
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#888'); r.addColorStop(1, '#000');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  blob = new THREE.CanvasTexture(c); return blob;
}
