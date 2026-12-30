// From the Magic Mirror's photo to a moment in the jar (docs/MEMORY_JAR.md). Runs on the mirror's page, on this device; nothing is sent.
import { createJar } from './keep.js';
import { H, W, cropOf, shapeOf } from './shape.js';

/** photo: a canvas as the person saw it; marks: the tracker's points in its pixels, z too. -> { ok, id } or { ok: false, why } */
export async function putInJar(photo, marks, jar = createJar()) {
  const part = marks && cropOf(photo.width, photo.height, marks); if (!part) return { ok: false, why: 'No face was seen in this photo, so it has no depth. Take one with your face in it.' };
  const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = small.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(photo, part.x, part.y, part.w, part.h, 0, 0, W, H); const k = W / part.w, points = marks.map((p) => ({ x: (p.x - part.x) * k, y: (p.y - part.y) * k, z: p.z * k })), { mask, depth } = shapeOf(g.getImageData(0, 0, W, H).data, points, part.tall);
  const c = Object.assign(document.createElement('canvas'), { height: Math.min(1024, Math.round(part.h)) }); c.width = Math.round((c.height * 3) / 4); c.getContext('2d').drawImage(photo, part.x, part.y, part.w, part.h, 0, 0, c.width, c.height);
  const picture = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)); return jar.add({ tall: part.tall, from: 'mirror', picture, mask, depth });
}
