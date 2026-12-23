// One-time conversion of a Rocketbox character (FBX) to the small GLB the app loads. Uses only Three.js, no new package.
//   node tools/convert-rocketbox.mjs <Male_Adult_08_facial.fbx> <out.glb>
// Textures are prepared separately by tools/convert-rocketbox-textures.py. See docs/MALE_BODY.md.
import fs from 'node:fs';
import path from 'node:path';

// FBXLoader and GLTFExporter expect a few browser objects; no picture is loaded here.
globalThis.window = globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((r) => { this.result = r; this.onloadend(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((r) => { this.result = `data:${blob.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend(); }); }
};
const THREE = await import('three');
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');

// Rocketbox shape -> the ARKit name used by faceMorphs.js. The other 166 shapes are left out.
const MORPHS = {
  AK_09_EyeBlinkLeft: 'eyeBlinkLeft', AK_10_EyeBlinkRight: 'eyeBlinkRight', AK_25_JawOpen: 'jawOpen',
  AK_38_MouthPucker: 'mouthPucker', AK_32_MouthFunnel: 'mouthFunnel',
  AK_46_MouthStretchLeft: 'mouthStretchLeft', AK_47_MouthStretchRight: 'mouthStretchRight',
  AK_44_MouthSmileLeft: 'mouthSmileLeft', AK_45_MouthSmileRight: 'mouthSmileRight',
};
const PARTS = ['body', 'head', 'hair']; // material 0, 1, 2

const [src, out] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/convert-rocketbox.mjs <in.fbx> <out.glb>'); process.exit(1); }
const file = fs.readFileSync(src);
const fbx = new FBXLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
fbx.updateMatrixWorld(true);
let mesh;
fbx.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
const pelvis = fbx.getObjectByName('Bip01_Pelvis'), chest = fbx.getObjectByName('Bip01_Spine2');

// Rocketbox hangs the thighs on the spine and the collar bones on the neck. Put them where bodies have them.
for (const s of ['L', 'R']) {
  pelvis.attach(fbx.getObjectByName(`Bip01_${s}_Thigh`));
  chest.attach(fbx.getObjectByName(`Bip01_${s}_Clavicle`));
}
// centimetres -> metres
const top = fbx.getObjectByName('Bip01');
top.traverse((b) => b.position.multiplyScalar(0.01));
const scene = new THREE.Scene();
scene.name = path.basename(out, '.glb');
scene.add(top);
scene.updateMatrixWorld(true);
const skeleton = new THREE.Skeleton(mesh.skeleton.bones);

const g = mesh.geometry, toMetres = mesh.matrixWorld.clone().premultiply(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01));
const turn = new THREE.Matrix3().setFromMatrix4(toMetres); // morph offsets: rotate and scale, no shift
const dict = Object.fromEntries(Object.entries(mesh.morphTargetDictionary).map(([k, v]) => [k.split('.').pop(), v]));

PARTS.forEach((name, part) => {
  const pick = g.groups.filter((x) => x.materialIndex === part).flatMap((x) => Array.from({ length: x.count }, (_, i) => x.start + i));
  const take = (a, Type = Float32Array) => {
    const arr = new Type(pick.length * a.itemSize);
    pick.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.array[v * a.itemSize + c]; });
    return new THREE.BufferAttribute(arr, a.itemSize);
  };
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', take(g.attributes.position).applyMatrix4(toMetres));
  geo.setAttribute('normal', take(g.attributes.normal).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(toMetres)));
  geo.setAttribute('uv', take(g.attributes.uv));
  geo.setAttribute('skinIndex', take(g.attributes.skinIndex, Uint16Array));
  geo.setAttribute('skinWeight', take(g.attributes.skinWeight));
  const names = [];
  let largestDropped = 0;
  for (const [from, to] of Object.entries(MORPHS)) {
    const d = take(g.morphAttributes.position[dict[from]]).applyMatrix3(turn);
    const size = d.array.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    if (part === 0) { largestDropped = Math.max(largestDropped, size); continue; } // the body does not move with the face
    (geo.morphAttributes.position ??= []).push(d);
    names.push(to);
  }
  if (part === 0) console.log(`body: face shapes left out, largest movement ${(largestDropped * 1000).toFixed(2)} mm`);
  geo.morphTargetsRelative = true;
  geo = mergeVertices(geo, 1e-5);
  const material = new THREE.MeshStandardMaterial({ name, roughness: 0.8, metalness: 0 });
  const m = new THREE.SkinnedMesh(geo, material);
  m.name = name;
  if (names.length) { m.updateMorphTargets(); m.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i])); m.morphTargetInfluences = names.map(() => 0); }
  scene.add(m);
  m.bind(skeleton, new THREE.Matrix4());
  console.log(name, geo.index.count / 3, 'triangles', geo.attributes.position.count, 'vertices', names.length, 'shapes');
});
scene.updateMatrixWorld(true);

// check: the new, posed mesh is where the original was
const v = new THREE.Vector3();
const box = (objs, k) => { const b = new THREE.Box3(); for (const o of objs) for (let i = 0; i < o.geometry.attributes.position.count; i += 3) { o.getVertexPosition(i, v); b.expandByPoint(v.applyMatrix4(o.matrixWorld).multiplyScalar(k)); } return b; };
const b = box(scene.children.filter((c) => c.isSkinnedMesh), 1);
console.log('size in metres', b.min.toArray().map((x) => +x.toFixed(3)), b.max.toArray().map((x) => +x.toFixed(3)));

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
fs.writeFileSync(out, Buffer.from(glb));
console.log(out, fs.statSync(out).size, 'bytes');
