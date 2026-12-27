// Ready faces (faces.js), body shapes (build.js) and the rounder heads and bodies (refine.js), on the shipped bodies.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BUILDS, COUNTERPART } from '../src/avatar/build.js';
import { FACES, faceOf, faceOnBody, standardSpec, startOf } from '../src/avatar/faces.js';
import { parseFaceMap } from '../src/avatar/femaleFace.js';
import { parseFaceModel } from '../src/avatar/faceModel.js';
import { buildFemaleRig } from '../src/avatar/femaleRig.js';
import { beardColour, buildMaleRig } from '../src/avatar/maleRig.js';
import { FIT_MORPH } from '../src/avatar/headFit.js';
import { planRefine, spread } from '../src/avatar/refine.js';
import { BODY_SHAPES, DEFAULT_SPEC, FEMALE_HAIR_STYLES, MALE_HAIR_STYLES, READY_FACES, normalizeSpec } from '../src/avatar/spec.js';
import { change } from '../src/dating/build.js';
import { lookFromStage, lookToAvatar, withKind } from '../src/dating/look.js';
import { understand } from '../src/living/understand.js';

const load = async (name) => { const f = fs.readFileSync(new URL(`../public/models/${name}/${name}.glb`, import.meta.url)); return (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '')).scene; };
const read = (f) => { const b = fs.readFileSync(new URL(`../public/models/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const faceModel = parseFaceModel(JSON.parse(Buffer.from(read('face-model/face-model.json')).toString('utf8')), read('face-model/face-model.bin')), faceMap = parseFaceMap(read('female01/face-map.bin'));
const RIGS = { male: async () => buildMaleRig({ model: await load('male08'), faceModel }), female: async () => buildFemaleRig({ model: await load('female01'), faceModel, faceMap }) };
const shown = (mesh) => { // where each vertex is drawn: rest position plus the fit morph
  const k = mesh.morphTargetDictionary[FIT_MORPH], w = mesh.morphTargetInfluences[k], m = mesh.geometry.morphAttributes.position[k].array;
  return Float32Array.from(mesh.geometry.attributes.position.array, (v, i) => v + w * m[i]);
};
const width = (r, bone) => { // how far the body reaches round a bone, as drawn
  r.root.updateMatrixWorld(true); const b = r.parts.body, v = new THREE.Vector3(), i = b.skeleton.bones.findIndex((x) => x.name.endsWith(bone)), { skinIndex: si, skinWeight: sw, position: p } = b.geometry.attributes, m = new THREE.Matrix4(); b.skeleton.update(); m.fromArray(b.skeleton.boneMatrices, 16 * i);
  const box = new THREE.Box3(); for (let k = 0; k < p.count; k++) if (si.getX(k) === i && sw.getX(k) > 0.6) box.expandByPoint(v.fromBufferAttribute(p, k).applyMatrix4(b.bindMatrix).applyMatrix4(m)); return box.getSize(new THREE.Vector3());
};

test('the lists agree: spec.js, the page and the backend know the same faces and builds, and each start is one the body can show', () => {
  assert.deepEqual(READY_FACES, ['', ...FACES.male, ...FACES.female].map((f) => f.id ?? f));
  for (const [kind, hair] of [['male', MALE_HAIR_STYLES], ['female', FEMALE_HAIR_STYLES]]) {
    assert.deepEqual(BODY_SHAPES[kind], ['standard', ...Object.keys(BUILDS[kind])]);
    for (const f of [...FACES[kind], { id: '' }]) { const s = startOf(kind, f.id); assert.ok(hair.includes(s.hair_style), `${f.id} ${s.hair_style}`); assert.deepEqual({ ...normalizeSpec(s), ...s }, normalizeSpec(s)); }
    for (const f of [...FACES[kind].map((x) => `face-${x.id}`), `face-classic-${kind}`, ...BODY_SHAPES[kind].map((s) => `shape-${kind}-${s}`)]) assert.ok(fs.existsSync(new URL(`../public/ui/${f}.webp`, import.meta.url)), f);
  }
  const py = fs.readFileSync(new URL('../../backend/app/spec.py', import.meta.url), 'utf8'), list = (n) => JSON.parse(py.match(new RegExp(`${n} = Literal(\\[.*?\\])`))[1]);
  assert.deepEqual(list('ReadyFace'), READY_FACES);
  assert.deepEqual(new Set(list('BodyShape')), new Set([...BODY_SHAPES.male, ...BODY_SHAPES.female]));
});

test('an avatar saved before there were ready faces keeps its face; what is not known is not kept', () => {
  assert.equal(normalizeSpec({ skin_tone: '#aabbcc' }).ready_face, ''); assert.equal(normalizeSpec({}).body_shape, 'standard');
  assert.equal(normalizeSpec({ ready_face: 'nobody' }).ready_face, ''); assert.equal(normalizeSpec({ body_shape: ['slim'] }).body_shape, 'standard');
});

for (const kind of ['male', 'female']) {
  test(`${kind}: every ready face is its own, close to a real head, and the classic one comes back exactly`, async () => {
    const r = await RIGS[kind](), at = () => Float32Array.from(shown(r.parts.head)), shipped = at(), seen = [];
    for (const f of FACES[kind]) {
      r.applySpec({ ...DEFAULT_SPEC, ready_face: f.id }); const now = at(); let most = 0;
      for (let i = 0; i < now.length; i++) { assert.ok(Number.isFinite(now[i])); most = Math.max(most, Math.abs(now[i] - shipped[i])); }
      assert.ok(most > 0.002 && most < 0.03, `${f.id} moves by ${most} m`);
      for (const other of seen) assert.ok(now.some((v, i) => Math.abs(v - other[i]) > 0.001), f.id);
      seen.push(now);
    }
    r.applySpec(DEFAULT_SPEC); assert.deepEqual(at(), shipped);
  });
  test(`${kind}: the builds differ, hands stay as they are, and the standard one comes back`, async () => {
    const r = await RIGS[kind](), arm = width(r, 'R_UpperArm').length(), hand = width(r, 'R_Hand').length(), size = {};
    for (const s of BODY_SHAPES[kind]) { r.applySpec({ ...DEFAULT_SPEC, body_shape: s }); size[s] = width(r, 'L_Thigh').z; assert.ok(Math.abs(width(r, 'R_Hand').length() - hand) < 0.012, `${s} hand`); }
    assert.ok(size.slim < size.standard && size.standard < size.athletic && size.athletic < size.full, JSON.stringify(size));
    r.applySpec(DEFAULT_SPEC); assert.ok(Math.abs(width(r, 'R_UpperArm').length() - arm) < 1e-6);
  });
}

test('on the other body the matching face comes, with its hair and skin unless they were changed by hand', () => {
  const him = standardSpec('male'), her = faceOnBody(him, 'female');
  assert.deepEqual(her, { ...him, ...standardSpec('female'), facial_hair: him.facial_hair }); assert.deepEqual(faceOnBody(her, 'male'), him);
  const own = faceOnBody({ ...him, skin_tone: '#123456' }, 'female'); assert.equal(own.skin_tone, '#123456'); assert.equal(own.hair_style, standardSpec('female').hair_style);
  assert.equal(faceOnBody(DEFAULT_SPEC, 'female').ready_face, '');
  const card = withKind({ kind: 'male', ...him, body_shape: 'strong', wear: {} }, 'female'); assert.ok(faceOf('female', card.ready_face)); assert.equal(card.body_shape, COUNTERPART.strong);
});

test('friends see the face and the build: they are on the card', () => {
  const look = lookFromStage({ kind: 'female', spec: { ...standardSpec('female'), body_shape: 'curvy' }, look: {} }), a = lookToAvatar(look);
  assert.equal(a.spec.ready_face, 'meera'); assert.equal(a.spec.body_shape, 'curvy');
  assert.equal(change.face(look, 'yuna').skin_tone, startOf('female', 'yuna').skin_tone); assert.equal(change.shape(look, 'slim').body_shape, 'slim');
});

test('"make me athletic": a build can be asked for', () => {
  const now = { kind: 'male', canWear: true, hairStyles: MALE_HAIR_STYLES.map((h) => [h, h]), spec: DEFAULT_SPEC, look: {} };
  assert.equal(understand('make me athletic', now).spec.body_shape, 'athletic'); assert.equal(understand('I want to be slimmer', now).spec.body_shape, 'slim');
  assert.equal(understand('a muscular body', { ...now, kind: 'female' }).spec.body_shape, 'curvy'); assert.equal(understand('a full beard', now).spec.body_shape, undefined);
});

test('who kept clothes or hair before there were ready faces keeps the classic face; a new visitor starts with a ready one, also after changing clothes', async () => {
  const { startsFresh } = await import('../src/dressUp.js'), storage = (o) => { const m = new Map(Object.entries(o)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  for (const k of ['look', 'hair', 'figure', 'body', 'looks']) assert.equal(startsFresh(storage({ [`avatar-studio-${k}`]: '{}' })), false, k);
  const s = storage({}); assert.equal(startsFresh(s), true);
  // somebody new starts dressed for the evening, on each body; what they put on themselves stays, and whoever came before keeps the body's own clothes
  const { startLook } = await import('../src/dressUp.js'), { START_LOOKS, normalizeLook } = await import('../src/avatar/wardrobe.js');
  for (const kind of ['male', 'female']) { assert.equal(startLook(s, kind), START_LOOKS[kind]); assert.deepEqual(startLook(storage({ 'avatar-studio-fresh': 'true' }), kind), {}); const full = normalizeLook(START_LOOKS[kind]); for (const [k, v] of Object.entries(START_LOOKS[kind])) assert.equal(full[k], v, `${kind} ${k}`); }
  s.setItem('avatar-studio-look', '{}'); assert.equal(startsFresh(s), true); assert.deepEqual(startLook(s, 'male'), {});
});

test('dyed hair leaves the beard its own colour', () => {
  for (const c of ['#ff4fa3', '#8b3ff2', '#2f7de0', '#3f9a52']) assert.equal(beardColour(c), DEFAULT_SPEC.hair_color, c);
  for (const c of ['#17120f', '#a8431f', '#d6b370', '#9c9c9c', '#6b4a2e', '#ececec']) assert.equal(beardColour(c), c);
});

test('rounding: a bent edge is split once, the corners keep their numbers, and a flat sheet is left alone', () => {
  const g = new THREE.SphereGeometry(0.1, 8, 6), a = { position: g.attributes.position.array, normal: g.attributes.normal.array, index: g.index.array }, plan = planRefine(a);
  const out = spread(a.position, 3, plan); assert.deepEqual(out.slice(0, a.position.length), a.position); assert.ok(out.length > a.position.length); assert.ok(plan.index.length > a.index.length && Math.max(...plan.index) < out.length / 3);
  const flat = new THREE.PlaneGeometry(1, 1, 4, 4), none = planRefine({ position: flat.attributes.position.array, normal: flat.attributes.normal.array, index: flat.index.array });
  assert.equal(none?.index?.length ?? flat.index.count, flat.index.count);
});
