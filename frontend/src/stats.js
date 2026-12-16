// What the page reports about the model and about speed.

const inTriangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

export function modelReport(model) {
  const meshes = [], bones = new Set(), textures = new Map();
  model.traverse((o) => {
    if (o.isBone) bones.add(o.name);
    if (!o.isMesh) return;
    const mats = [o.material].flat();
    meshes.push({ name: o.name, triangles: inTriangles(o.geometry), vertices: o.geometry.attributes.position.count, morphs: Object.keys(o.morphTargetDictionary ?? {}), material: mats.map((m) => m.name).join() });
    for (const m of mats) for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
      const t = m[slot];
      if (t) textures.set(t, { name: t.name || t.source?.data?.name || '(no name)', slot, width: t.image.width, height: t.image.height });
    }
  });
  const list = [...textures.values()];
  return {
    meshes, bones: [...bones], textures: list,
    triangles: meshes.reduce((s, m) => s + m.triangles, 0),
    // uncompressed RGBA plus its smaller copies (mipmaps): what the graphics chip has to hold
    textureMB: list.reduce((s, t) => s + t.width * t.height * 4 * (4 / 3), 0) / 2 ** 20,
  };
}

/** Frame times over the last few seconds. */
export function createFpsMeter(windowMs = 5000) {
  let frames = []; // [time, gap]
  let last = null;
  return {
    frame(now) {
      if (last !== null) frames.push([now, now - last]);
      last = now;
      while (frames.length && frames[0][0] < now - windowMs) frames.shift();
    },
    /** A tab in the background stops drawing; forget that gap. */
    reset() { frames = []; last = null; },
    read() {
      if (frames.length < 2) return null;
      const gaps = frames.map((f) => f[1]), total = gaps.reduce((a, b) => a + b, 0);
      const recent = frames.filter((f) => f[0] > frames.at(-1)[0] - 1000).map((f) => f[1]);
      const sorted = [...gaps].sort((a, b) => b - a);
      return {
        now: 1000 / (recent.reduce((a, b) => a + b, 0) / recent.length),
        average: 1000 / (total / gaps.length),
        slow: 1000 / sorted[Math.floor(sorted.length * 0.05)], // 95% of frames are at least this fast
        worstMs: sorted[0],
      };
    },
  };
}

export function graphicsName(renderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return { name, software: /swiftshader|llvmpipe|software|basic render/i.test(name) };
}
