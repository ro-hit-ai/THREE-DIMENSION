// Magic Mirror's pieces as three.js objects: the shapes from items.js in their materials. Metal and stones get their shine from the environment
// map (scene.environment); the strength of that and of the lamps follows the room (scene.js).
import * as THREE from 'three';
import { buildAurel, buildLyra, buildMira, LYRA, MIRA } from './items.js';
import { softBlob } from './realism.js';

const METAL = {
  gold: { color: 0xe9c47c, roughness: 0.2, metalness: 1 },
  rose: { color: 0xeab79c, roughness: 0.2, metalness: 1 },
  silver: { color: 0xe7e9ee, roughness: 0.16, metalness: 1 },
  black: { color: 0x1d1d21, roughness: 0.42, metalness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.35 },
};
const TIP = { gold: 0x4b2716, rose: 0x5a2f22, silver: 0x2d3036, black: 0x121215 }; // the ear ends: tortoise brown with gold, grey with silver
const STONE = {
  emerald: { color: 0x1fa36d, attenuationColor: 0x0d7a4f, ior: 1.58 },
  ruby: { color: 0xe0234d, attenuationColor: 0xa30a2e, ior: 1.77 },
  sapphire: { color: 0x3561e0, attenuationColor: 0x13308f, ior: 1.77 },
};

function geometry(part, { colors = null } = {}) {
  const g = new THREE.BufferGeometry();
  if (part.flat) { // every triangle on its own: facets
    g.setAttribute('position', new THREE.Float32BufferAttribute(part.position, 3));
  } else {
    g.setAttribute('position', new THREE.Float32BufferAttribute(part.position, 3));
    g.setIndex(part.index);
  }
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** A cut stone's material. lite: no light through it (no extra drawing pass), for the avatar's stage where many people stand. */
export function stoneMaterial(name, { lite = false } = {}) {
  const s = STONE[name] ?? STONE.emerald;
  if (lite) return new THREE.MeshPhysicalMaterial({ color: s.color, metalness: 0.1, roughness: 0.04, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0, ior: s.ior, emissive: s.attenuationColor, emissiveIntensity: 0.12, envMapIntensity: 2.6, flatShading: true });
  return new THREE.MeshPhysicalMaterial({ color: s.color, metalness: 0, roughness: 0, transmission: 0.62, dispersion: 0.4, /* a little colour fire */ thickness: 0.55, ior: s.ior, attenuationColor: s.attenuationColor, attenuationDistance: 0.7, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 3.4, flatShading: true });
}
export function metalMaterial(name) { return new THREE.MeshPhysicalMaterial({ ...METAL[name] ?? METAL.gold, envMapIntensity: 1.25 }); }

/** Moves every point of a part (items.js { position, index }) with `warp`, a function of [x, y, z]. */
function warped(part, warp) {
  if (!warp) return part;
  const position = part.position.slice();
  for (let i = 0; i < position.length; i += 3) { const [x, y, z] = warp([position[i], position[i + 1], position[i + 2]]); position[i] = x; position[i + 1] = y; position[i + 2] = z; }
  return { ...part, position };
}

/**
 * Aurel glasses for an item of the catalog; a Group in the canonical face's centimetres. warp: moves the shape's points first (the avatar's
 * head, avatar/mirrorWear.js); shades: the soft touch shadows on the nose (only on a camera picture).
 */
export function makeGlasses(item, { warp = null, shades = true } = {}) {
  const raw = buildAurel(), group = new THREE.Group();
  const shape = warp ? { ...raw, ...Object.fromEntries(['front', 'temples', 'tip', 'pad', 'lens'].map((k) => [k, warped(raw[k], warp)])) } : raw;
  group.name = item.id;
  const metalStuff = metalMaterial(item.metal);
  const front = new THREE.Mesh(geometry(shape.front), metalStuff), temples = new THREE.Mesh(geometry(shape.temples), metalStuff);
  front.castShadow = true; // only the front: a temple's shadow falls on the side of the head, not on the face
  const tip = new THREE.Mesh(geometry(shape.tip), new THREE.MeshPhysicalMaterial({ color: TIP[item.metal] ?? TIP.gold, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }));
  const pad = new THREE.Mesh(geometry(shape.pad), new THREE.MeshPhysicalMaterial({ color: 0xf3eee6, roughness: 0.3, transparent: true, opacity: 0.55, depthWrite: false }));
  // the lens: a clear layer that reflects the room (with a faint blue-green coating), and for sun lenses a brown tint under it, dark at the top
  const lensGeo = geometry(shape.lens);
  const lens = new THREE.Mesh(lensGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: item.lens === 'sun' ? 0.12 : 0.1, roughness: 0.03, metalness: 0, envMapIntensity: item.lens === 'sun' ? 0.9 : 1.2, iridescence: item.lens === 'sun' ? 0.2 : 0.7, iridescenceIOR: 1.5, side: THREE.DoubleSide, depthWrite: false }));
  lens.renderOrder = 4; pad.renderOrder = 2;
  group.add(front, temples, tip, pad, lens);
  // a soft shade on the nose where each pad rests (light cannot get in between)
  const touch = shades && new THREE.MeshBasicMaterial({ color: 0x2a160c, alphaMap: softBlob(), transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (shades) for (const s of [1, -1]) {
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.0), touch), n = new THREE.Vector3(s * shape.padN[0], shape.padN[1], shape.padN[2]);
    shade.position.set(s * shape.padAt[0], shape.padAt[1] - 0.04, shape.padAt[2]).addScaledVector(n, -0.09);
    shade.lookAt(shade.position.clone().add(n)); shade.renderOrder = 1; shade.userData.onSkin = true; group.add(shade);
  }
  if (item.lens === 'sun') {
    const p = shape.lens.position, ys = p.filter((_, i) => i % 3 === 1), lo = Math.min(...ys), hi = Math.max(...ys), colors = [];
    for (let i = 0; i < p.length; i += 3) { const t = (p[i + 1] - lo) / (hi - lo || 1); colors.push(0.05, 0.026, 0.013, 0.5 + 0.42 * t); } // linear: a deep brown
    const tint = new THREE.Mesh(geometry(shape.lens, { colors }), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    tint.renderOrder = 3; group.add(tint);
  }
  return group;
}

/**
 * Mira earrings for an item: studs (one Group to put in the face's coordinates, both ears) and two drops to hang in the camera's space
 * (scene.js swings them). Each drop's origin is its pivot; it hangs down -y with its stone's face towards +z.
 */
export function makeEarrings(item, { lite = false } = {}) {
  const shape = buildMira(), metal = metalMaterial(item.metal), stone = stoneMaterial(item.stone, { lite });
  const studs = new THREE.Group(), drops = [];
  const studGeo = geometry(shape.stud.metal), dropMetal = geometry(shape.drop.metal), dropStone = geometry(shape.drop.stone);
  for (const side of [1, -1]) {
    const stud = new THREE.Mesh(studGeo, metal); // earrings cast no shadow: it would fall on the neck, which is not drawn
    stud.position.set(side * MIRA.lobe[0], MIRA.lobe[1], MIRA.lobe[2]);
    stud.rotation.y = side * 1.2; // facing out from the ear lobe, a little forwards
    studs.add(stud);
    const drop = new THREE.Group(); drop.name = `drop-${side > 0 ? 'left' : 'right'}`; // the face's own left / right
    const m = new THREE.Mesh(dropMetal, metal), g = new THREE.Mesh(dropStone, stone); g.userData.stone = true;
    drop.add(m, g); drop.userData.side = side;
    drops.push(drop);
  }
  return { studs, drops, pivot: shape.pivot, link: MIRA.link };
}

/**
 * Lyra for an item: the chain (a Group in the neck's coordinates, pose.js bodyMatrix), split into the half in front of the neck and the half
 * behind it, with a faint shade under the front half where it lies on the skin; and the pendant, to hang in the camera's space (scene.js swings
 * it), its origin at the bail's top, hanging down -y, its face towards +z.
 */
export function makeNecklace(item) {
  const shape = buildLyra(), metal = metalMaterial(item.metal);
  const chain = new THREE.Group(); chain.name = item.id;
  const ring = new THREE.TorusGeometry(LYRA.link * 0.5, LYRA.wire, 5, 10); ring.scale(1.3, 0.85, 1); // one oval link, its length along x
  const halves = [shape.links.filter((l) => l.at[2] >= LYRA.neck.z), shape.links.filter((l) => l.at[2] < LYRA.neck.z)];
  const m = new THREE.Matrix4(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  halves.forEach((links, i) => {
    const mesh = new THREE.InstancedMesh(ring, metal, links.length);
    links.forEach((l, j) => { x.fromArray(l.along); y.fromArray(l.across); z.crossVectors(x, y); m.makeBasis(x, y, z).setPosition(...l.at); mesh.setMatrixAt(j, m); });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.userData.half = i ? 'back' : 'front';
    chain.add(mesh);
  });
  // the shade: a soft, wider line just under the front of the chain, towards the neck and a little down
  const front = shape.path.filter((p) => p[2] > LYRA.neck.z + 1).map(([px, py, pz]) => { const o = new THREE.Vector3(px, 0, pz - LYRA.neck.z).normalize(); return [px - o.x * 0.12, py - 0.12, pz - o.z * 0.12]; });
  const order = front.map((p, i) => [Math.atan2(p[0], p[2] - LYRA.neck.z), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => front[i]); // left to right
  const shade = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(order.map((p) => new THREE.Vector3(...p))), 160, 0.16, 5, false), new THREE.MeshBasicMaterial({ color: 0x1b0f0a, transparent: true, opacity: 0.16, depthWrite: false }));
  shade.renderOrder = 1; shade.userData.onSkin = true; chain.add(shade);
  return { chain, pendant: makePendant(item, { shape, metal }), hang: shape.hang };
}

/** Lyra's pendant alone: its origin at the bail's top, hanging down -y, its face towards +z (centimetres). */
export function makePendant(item, { shape = buildLyra(), metal = metalMaterial(item.metal), lite = false } = {}) {
  const pendant = new THREE.Group(); pendant.name = 'pendant';
  const stone = new THREE.Mesh(geometry(shape.pendant.stone), stoneMaterial(item.stone, { lite })); stone.userData.stone = true;
  pendant.add(new THREE.Mesh(geometry(shape.pendant.metal), metal), stone);
  return pendant;
}

export function dispose(object) {
  object?.traverse?.((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); });
}
