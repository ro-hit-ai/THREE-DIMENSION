// Head-shape morphs, hair styles and facial hair on the realistic body, and the spec values behind them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildMaleRig } from '../src/avatar/maleRig.js';
import { SHAPE_NAMES, shapeDeltas } from '../src/avatar/headShape.js';
import { UNLISTED_HAIR, DEFAULT_SPEC, FACIAL_HAIR, MALE_HAIR_STYLES, HAIR_STYLES, normalizeSpec, shapeWeights, skinNearPhoto } from '../src/avatar/spec.js';

const DIR = new URL('../public/models/male08/', import.meta.url);
const file = fs.readFileSync(new URL('male08.glb', DIR));
const rig = async (spec) => buildMaleRig({ model: (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene }, { spec });
const influence = (m, name) => m.morphTargetInfluences[m.morphTargetDictionary[name]];
const widthAt = (m, y0, y1) => {
  // the head's own morph: its largest |x| between two heights, with the influences as set now
  const pos = m.geometry.attributes.position, deltas = m.geometry.morphAttributes.position;
  let w = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); if (y < y0 || y > y1) continue;
    let x = pos.getX(i);
    for (const [name, k] of Object.entries(m.morphTargetDictionary)) x += (m.morphTargetInfluences[k] || 0) * deltas[k].getX(i);
    w = Math.max(w, Math.abs(x));
  }
  return w;
};

test('the default spec leaves the head as shipped (all shape weights 0), and the sliders move the weights both ways', () => {
  for (const w of Object.values(shapeWeights(DEFAULT_SPEC))) assert.equal(w, 0);
  const w = shapeWeights({ ...DEFAULT_SPEC, face_ratio: 0.95, jaw_width: 0.85, chin: 1.15, eye_spacing: 0.4, mouth_width: 0.45, nose_width: 1.2 });
  assert.ok(w.shape_width > 0 && w.shape_jaw < 0 && w.shape_chin > 0 && w.shape_eyes < 0 && w.shape_mouth > 0 && w.shape_nose > 0);
  for (const v of Object.values(shapeWeights({ ...DEFAULT_SPEC, face_ratio: 1.1, eye_spacing: 0.6, mouth_width: 0.6, jaw_width: 1.2, chin: 1.2, nose_width: 1.2 }))) assert.ok(Math.abs(v) <= 1.7, `weight ${v}`);
  // values beyond the range are clamped, not extrapolated
  assert.deepEqual(shapeWeights({ ...DEFAULT_SPEC, jaw_width: 9 }), shapeWeights({ ...DEFAULT_SPEC, jaw_width: 1.2 }));
});

test('a mouth that the photo fit already widened is not widened twice', () => {
  const spec = { ...DEFAULT_SPEC, mouth_width: 0.46 };
  assert.ok(shapeWeights(spec).shape_mouth > 0.5);
  assert.equal(shapeWeights(spec, { mouth_width: 0.46 }).shape_mouth, 0);
});

test('new spec fields are filled and clamped like the others', () => {
  const s = normalizeSpec({ facial_hair: 'beard', jaw_width: 5, chin: 'x', nose_width: 0.1 });
  assert.equal(s.facial_hair, 'beard'); assert.equal(s.jaw_width, 1.2); assert.equal(s.chin, 1); assert.equal(s.nose_width, 0.8);
  assert.equal(normalizeSpec({ facial_hair: 'goatee' }).facial_hair, 'none');
  assert.deepEqual(FACIAL_HAIR, ['none', 'stubble', 'moustache', 'beard']);
  for (const h of MALE_HAIR_STYLES) assert.ok(HAIR_STYLES.includes(h));
});

test('shape targets move only the intended region and nothing at the neck or back of the head', async () => {
  const r = await rig();
  const head = r.parts.head, pos = head.geometry.attributes.position.array;
  assert.ok(SHAPE_NAMES.every((n) => n in head.morphTargetDictionary));
  const moved = (name) => { const d = shapeDeltas(pos, name); const ys = []; for (let i = 0; i < d.length; i += 3) if (Math.hypot(d[i], d[i + 1], d[i + 2]) > 1e-4) ys.push(pos[i + 1]); return ys; };
  for (const n of SHAPE_NAMES) assert.ok(moved(n).length > 5, `${n} moves some vertices`);
  assert.ok(Math.min(...moved('shape_width')) > 1.49, 'width does not touch the neck'); // the neck ends below 1.5
  const mouth = moved('shape_mouth'); assert.ok(Math.min(...mouth) > 1.57 && Math.max(...mouth) < 1.67);
  const nose = moved('shape_nose'); assert.ok(Math.min(...nose) > 1.6 && Math.max(...nose) < 1.69);
  // the biggest single move stays small: width 15 % of a vertex x (< 1.5 cm), others a few mm
  for (const n of SHAPE_NAMES) { const d = shapeDeltas(pos, n); assert.ok(Math.max(...d.map(Math.abs)) < 0.021, n); }
});

test('applying a spec sets the morph influences, widens the head and its hair, and a default spec puts everything back', async () => {
  const r = await rig();
  const head = r.parts.head, hair = r.parts.hair;
  const base = widthAt(head, 1.6, 1.75);
  r.applySpec({ ...DEFAULT_SPEC, face_ratio: 1.0, jaw_width: 1.2 });
  assert.ok(influence(head, 'shape_width') > 0.5 && influence(hair, 'shape_width') === influence(head, 'shape_width'));
  assert.ok(widthAt(head, 1.6, 1.75) > base + 0.004, 'the head is wider');
  const narrow = widthAt(head, 1.5, 1.6);
  r.applySpec({ ...DEFAULT_SPEC, face_ratio: 0.65, jaw_width: 0.8 });
  assert.ok(widthAt(head, 1.6, 1.75) < base - 0.004 && widthAt(head, 1.5, 1.6) < narrow);
  r.applySpec(DEFAULT_SPEC);
  for (const n of SHAPE_NAMES) assert.equal(influence(head, n), n === 'shape_length' ? 0.1 / 2 : 0); // the default chin is shortened 1 mm (0.1 cm of 2 cm per weight)
  r.applySpec({ ...DEFAULT_SPEC, chin_shorten: 0.5 });
  assert.equal(influence(head, 'shape_length'), 0.25); // at most 5 mm
  r.applySpec({ ...DEFAULT_SPEC, chin_shorten: 0 });
  assert.equal(influence(head, 'shape_length'), 0);
});

test('hair styles are built once and kept on the head bone; the shipped hair mesh is not shown', async () => {
  const r = await rig();
  const group = (n) => r.bones.head.children.find((c) => c.name === `hair-${n}`);
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'short' });
  assert.equal(r.parts.hair.visible, false); assert.equal(group('short').visible, true); assert.equal(group('wavy'), undefined);
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'wavy', hair_color: '#c8a050' });
  assert.equal(r.parts.hair.visible, false); assert.equal(group('wavy').visible, true);
  const first = group('wavy');
  const c = first.children[1].material.color; // strands: the wanted colour, vertex shades do the rest
  assert.equal(c.getHexString(), new THREE.Color('#c8a050').getHexString());
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'quiff' });
  assert.equal(group('wavy').visible, false); assert.equal(group('quiff').visible, true);
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'wavy' });
  assert.equal(group('wavy'), first, 'built once');
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'bald' });
  assert.ok(!r.parts.hair.visible && r.bones.head.children.filter((x) => x.name.startsWith('hair-')).every((x) => !x.visible));
});

test('procedural hair follows the head width and turns with the head', async () => {
  const r = await rig(), a = (await import('../src/avatar/index.js')).createAvatar(r);
  r.applySpec({ ...DEFAULT_SPEC, hair_style: 'wavy', face_ratio: 1.0 });
  const g = r.bones.head.children.find((c) => c.name === 'hair-wavy');
  r.root.updateMatrixWorld(true);
  const x0 = new THREE.Box3().setFromObject(g.children[1]);
  const before = new THREE.Vector3(); x0.getCenter(before);
  a.setJoint?.('head', [0, 0.6, 0]);
  r.bones.head.rotation.y += 0.6; r.root.updateMatrixWorld(true);
  const after = new THREE.Vector3(); new THREE.Box3().setFromObject(g.children[1]).getCenter(after);
  assert.ok(before.distanceTo(after) > 0.005, 'hair moved with the head bone');
  g.updateMatrixWorld(true);
});

test('skin near the photo uses the measured skin as the anchor', () => {
  assert.equal(skinNearPhoto('#c98d66', '#c78d68'), '#c98d66');
  const darkPhotoPick = skinNearPhoto('#c98d66', '#593f2f'); // far from raw dark pixels: pulled towards them
  assert.notEqual(darkPhotoPick, '#c98d66');
  assert.equal(skinNearPhoto('#c98d66', '#c98d66'), '#c98d66');
});

test('stubble and swept-back hair are choices of the male body', () => {
  assert.ok(FACIAL_HAIR.includes('stubble') && MALE_HAIR_STYLES.includes('swept'));
  const s = normalizeSpec({ facial_hair: 'stubble', hair_style: 'swept' });
  assert.equal(s.facial_hair, 'stubble'); assert.equal(s.hair_style, 'swept');
});

test('cropped hair is a choice of the male body', () => {
  assert.ok(MALE_HAIR_STYLES.includes('cropped'));
  assert.equal(normalizeSpec({ hair_style: 'cropped' }).hair_style, 'cropped');
});

test('styles that are not offered any more still work for whoever wears one', () => {
  for (const s of UNLISTED_HAIR) { assert.ok(MALE_HAIR_STYLES.includes(s)); assert.equal(normalizeSpec({ ...DEFAULT_SPEC, hair_style: s }).hair_style, s); }
});

test('his curls and afro are round: no tuft on the crown, and as far to one side as to the other', async () => {
  const { buildCurls } = await import('../src/avatar/curls.js');
  for (const [style, top] of [['curly', 1.885], ['afro', 1.905], ['curlytop', 1.885]]) {
    const p = buildCurls(style).positions; let high = 0, left = 0, right = 0;
    for (let i = 0; i < p.length; i += 3) { high = Math.max(high, p[i + 1]); left = Math.min(left, p[i]); right = Math.max(right, p[i]); }
    assert.ok(high < top, `${style}: ${high}`); assert.ok(Math.abs(left + right) < 0.02, `${style}: ${left} ${right}`);
  }
});
