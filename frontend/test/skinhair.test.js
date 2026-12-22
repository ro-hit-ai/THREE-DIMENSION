// Fine skin (pores, lines, light under the skin) and hair drawn as single hairs: the parts that can be checked without a graphics card.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FLYAWAYS, HAIR_GAP, PROCEDURAL_STYLES, buildHair, setPhotoStyle } from '../src/avatar/hairStyles.js';
import { HAIR_LIGHT, SKIN_DETAIL, SKIN_DETAIL_GLSL, SKIN_LIGHT_GLSL, reliefFragment } from '../src/avatar/surface.js';

test('skin detail has real sizes: pores under a millimetre apart, larger on the nose and cheeks, lines a hundredth of a millimetre deep', () => {
  const [small, big] = SKIN_DETAIL.poreGap, [shallow, deep] = SKIN_DETAIL.poreDepth;
  assert.ok(small >= 0.0003 && big <= 0.0012 && small < big, 'pores 0.3 to 1.2 mm apart');
  assert.ok(shallow < deep && deep <= 0.0001, 'pores at most 0.1 mm deep');
  assert.ok(SKIN_DETAIL.lineGap > big && SKIN_DETAIL.lineDepth < deep, 'the lines are further apart and shallower than the deep pores');
  for (const name of ['skinDetail', 'skinBlotch', 'skinPore', 'skinNet', 'skinLips']) assert.ok(SKIN_DETAIL_GLSL.includes(name), name);
  assert.ok(!/texture2D|sampler2D/.test(SKIN_DETAIL_GLSL), 'built in code: no texture files');
});

test('the face\'s old pores are left out when it has the new ones; the picture\'s own detail stays', () => {
  const none = reliefFragment({ map: 'map', uv: 'vMapUv', pores: 520, poreDepth: 0, detailDepth: 0.0006 });
  const both = reliefFragment({ map: 'map', uv: 'vMapUv', pores: 900, poreDepth: 0.00005, detailDepth: 0.0016 });
  assert.ok(!none.includes('reliefPores') && none.includes('reliefDetail'));
  assert.ok(both.includes('reliefPores') && both.includes('reliefDetail'), 'the body keeps its own');
});

test('light under the skin wraps three.js\'s own direct light, whose text this needs', () => {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  assert.ok(chunk.includes('void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight )'), 'three.js changed RE_Direct_Physical: update SKIN_LIGHT_GLSL');
  assert.ok(/#define RE_Direct\s+RE_Direct_Physical/.test(chunk));
  assert.ok(THREE.ShaderLib.standard.fragmentShader.includes('#include <lights_physical_pars_fragment>') && THREE.ShaderLib.standard.fragmentShader.includes('#include <normal_fragment_maps>'));
  assert.ok(SKIN_LIGHT_GLSL.includes('#define RE_Direct RE_Direct_Skin') && SKIN_LIGHT_GLSL.includes('RE_Direct_Physical(directLight'));
  assert.ok(HAIR_LIGHT.includes('hairGlint'), 'hair highlights are broken up per hair');
});

test('every ribbon of hair says how many hairs it stands for: from its width, fewer towards the tip, one for a loose hair', () => {
  setPhotoStyle({ line: [1.11, 1.15, 1.13, 0.98], outline: [1.15, 1.19, 1.2, null, 1.1, 1.22, 1.19], volume: 1, side: 1.15, low: 0.18, soft: 0.1, color: [21, 3.6, 5.7], light: 18.6, comb: [72, -37, -40, 12, null], contrast: 6.4 });
  for (const s of PROCEDURAL_STYLES) {
    const h = buildHair(s), points = h.positions.length / 3;
    assert.equal(h.hairs.length, points, s);
    assert.ok(h.hairs.every((v) => Number.isFinite(v) && v >= 1 - 1e-6), `${s}: at least one hair`);
    const most = h.hairs.reduce((a, v) => Math.max(a, v), 0);
    assert.ok(most > 5 && most < 0.02 / HAIR_GAP, `${s}: ${most.toFixed(1)} hairs across the widest ribbon`);
    // along one ribbon (two points per step) the count falls from root to tip
    const n = h.hairs.length / 2 / h.strands;
    if (Number.isInteger(n) && s !== 'photo') assert.ok(h.hairs[0] > h.hairs[2 * (n - 1)], `${s}: fewer hairs at the tip`);
  }
  const h = buildHair('photo'), ones = h.hairs.filter((v) => v === 1).length;
  assert.ok(ones >= 2 * 0.5 * FLYAWAYS, `loose hairs are single hairs (${ones / 2} points)`);
  setPhotoStyle(null);
});
