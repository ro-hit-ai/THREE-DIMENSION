// Building something big before it is needed (docs/PLACES.md), a little in every frame, so the picture does not stand still when it appears. A builder is a
// generator that stops after each small piece of work; whoever cannot wait takes it at once, and the rest is done then.
import * as THREE from 'three';

/** Runs a builder to its end. */
export function whole(steps) { let s; do s = steps.next(); while (!s.done); return s.value; }

/** @param budget milliseconds of a frame it may use; after (built) -> a second builder: what is only good to have done (warm), left out in a hurry */
export function createAhead({ budget = 9, now = () => performance.now() } = {}) {
  const jobs = [];
  return {
    start(steps, after = null) {
      const job = { built: undefined, done: false, ready: false };
      let then = null; const run = () => {
        if (!job.done) { const s = steps.next(); if (s.done) { job.built = s.value; job.done = true; then = after?.(job.built) ?? null; job.ready = !then; } } else if (then.next().done) job.ready = true;
      };
      job.run = run; const leave = () => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); };
      /** What was built, now. */
      job.take = () => { if (!job.done) { job.built = whole(steps); job.done = true; } leave(); return job.built; };
      job.drop = () => { leave(); job.built?.dispose?.(); };
      jobs.push(job); return job;
    },
    /** Every frame. */
    tick() { const end = now() + budget; while (jobs.length) { jobs[0].run(); if (jobs[0].ready) jobs.shift(); if (now() >= end) return; } },
    get busy() { return jobs.length > 0; },
  };
}

/** Gives what was built to the graphics card, one piece a time: its programs, its pictures, its shapes. Nothing of it is seen. */
export function* warm({ renderer, scene, camera }, group) {
  if (!renderer) return;
  const maps = new Set(), shapes = [], plain = new THREE.MeshBasicMaterial(), aside = new THREE.Scene(), tiny = new THREE.WebGLRenderTarget(1, 1), look = new THREE.PerspectiveCamera();
  // the programs first, the one used below too: a program made after the pictures were handed over stands still until the last of them has arrived
  let waits = true; const first = new THREE.Mesh(new THREE.PlaneGeometry(), plain), was0 = renderer.getRenderTarget(); aside.add(first);
  renderer.setRenderTarget(tiny); const small = renderer.compileAsync(first, look, aside); renderer.setRenderTarget(was0);
  Promise.all([small, renderer.compileAsync(group, camera, scene)]).catch(() => {}).finally(() => { waits = false; }); yield;
  for (let i = 0; waits && i < 600; i++) yield;
  renderer.setRenderTarget(tiny); renderer.render(aside, look); renderer.setRenderTarget(was0); aside.remove(first); first.geometry.dispose(); yield;
  group.traverse((o) => { if (o.geometry) shapes.push(o.geometry); for (const m of [o.material].flat()) if (m?.map) maps.add(m.map); });
  for (const m of maps) { renderer.initTexture(m); yield; }
  for (const g of new Set(shapes)) {
    const o = new THREE.Mesh(g, plain), was = renderer.getRenderTarget(); o.frustumCulled = false; aside.add(o);
    renderer.setRenderTarget(tiny); renderer.render(aside, look); renderer.setRenderTarget(was); aside.remove(o); yield;
  }
  plain.dispose(); tiny.dispose();
}
