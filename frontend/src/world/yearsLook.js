// A year's street lights on the place that stands now (years.js): a bright patch round every lamp (hard rays for white LED), the lamps' pools on the
// road and the small glows in their colour, the haze far off, neon signs on or off, and a flame's waver. It is laid over the place as built and taken
// off again exactly: the place keeps its own colours underneath. The picture's colour goes with body[data-year] (world.css).
import * as THREE from 'three';
import { lampColour } from './years.js';

/** A soft round patch of light; with rays: a hard bright core and a four-pointed star, as a white lamp shows in the eye. */
export function glareMap({ rays = false, size = 128 } = {}) {
  const data = new Uint8Array(size * size * 4), c = (size - 1) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x - c) / c, dy = (y - c) / c, d = Math.hypot(dx, dy);
    let v = Math.max(0, 1 - d) ** 2.2 * 0.85 + Math.max(0, 1 - d * 4) ** 2 * 0.6;
    if (rays) v += 0.9 * Math.max(0, 1 - d) ** 1.5 * (Math.exp(-Math.abs(dx) * 38) + Math.exp(-Math.abs(dy) * 38)) + 0.35 * Math.max(0, 1 - d * 1.3) * Math.exp(-Math.abs(Math.abs(dx) - Math.abs(dy)) * 30);
    const k = 4 * (y * size + x); data[k] = data[k + 1] = data[k + 2] = 255; data[k + 3] = Math.round(255 * Math.min(1, v));
  }
  const t = new THREE.DataTexture(data, size, size); t.needsUpdate = true; return t;
}

export function createYearLook() {
  let on = null, year = null, glare = null, time = 0; // on: the place it is laid over
  const maps = {};
  const mapFor = (rays) => (maps[rays] ??= glareMap({ rays }));

  function off() {
    if (!on) return;
    const { group, kept } = on;
    if (glare) { glare.removeFromParent(); glare.geometry.dispose(); glare.material.dispose(); glare = null; }
    for (const [what, back] of kept) back(what);
    group.userData.year = null; on = null;
  }
  function lay(group, y) {
    off(); if (!group || !y) return;
    const kept = [], scene = group.parent;
    const glow = group.children.find((o) => o.name === 'glow'), pools = group.children.find((o) => o.name === 'pools'), names = group.children.filter((o) => o.name === 'names');
    if (glow?.geometry.attributes.color) { // the small glows take the lamps' colour
      const col = glow.geometry.attributes.color, was = Float32Array.from(col.array), to = new THREE.Color(y.lamp[0]), c = new THREE.Color();
      for (let i = 0; i < col.count; i++) { c.fromArray(was, 3 * i); const bright = Math.max(c.r, c.g, c.b); c.lerp(to.clone().multiplyScalar(bright), y.tint).toArray(col.array, 3 * i); }
      col.needsUpdate = true; kept.push([col, (a) => { a.array.set(was); a.needsUpdate = true; }]);
    }
    if (pools) { const was = pools.material.color.clone(); pools.material.color.set(y.pool); kept.push([pools.material, (m) => m.color.copy(was)]); }
    for (const n of names) { const was = n.visible; n.visible = y.neon; kept.push([n, (o) => { o.visible = was; }]); }
    if (scene?.fog) { const was = scene.fog.color.clone(); scene.fog.color.lerp(new THREE.Color(y.fog), 0.7); kept.push([scene.fog, (f) => f.color.copy(was)]); }
    const lamps = group.userData.lamps ?? [];
    if (lamps.length) {
      const g = new THREE.BufferGeometry(), at = [], col = [], size = [];
      lamps.forEach((p, i) => { at.push(...p); new THREE.Color(lampColour(y, i)).multiplyScalar(y.glare[1]).toArray(col, 3 * i); size.push(y.glare[0]); });
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
      g.userData.colour = Float32Array.from(col);
      const m = new THREE.PointsMaterial({ map: mapFor(y.star), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, size: 1 });
      m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('uniform float size;', 'attribute float size;'); };
      glare = new THREE.Points(g, m); glare.name = 'year-glare'; glare.renderOrder = 4; glare.frustumCulled = false; group.add(glare);
    }
    group.userData.year = y.id; on = { group, kept }; year = y;
  }
  return {
    /** Every frame: the place shown now (null: none, or not in the World), and the year chosen (null: as it is). */
    tick(dt, group, y) {
      if (!group || !y) { off(); year = y; return; }
      if (on?.group !== group || year !== y) lay(group, y);
      if (glare && y.flicker) { // a flame wavers, each lamp on its own
        time += dt; const c = glare.geometry.attributes.color, was = glare.geometry.userData.colour;
        for (let i = 0; i < c.count; i++) { const k = 1 - y.flicker * (0.5 + 0.5 * Math.sin(time * 9.1 + i * 2.7) * Math.sin(time * 5.3 + i * 1.3)); for (let j = 0; j < 3; j++) c.array[3 * i + j] = was[3 * i + j] * k; }
        c.needsUpdate = true;
      }
    },
    get year() { return on ? year?.id ?? null : null; },
    off,
  };
}
