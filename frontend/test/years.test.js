// The World in other years (world/years.js, world/yearsLook.js): each year's lamps, colour and few lines, kept in this browser, laid over the place and
// taken off again exactly. No graphics chip needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { YEARS, YEAR_IDS, keepYear, keptYear, lampColour, yearOf } from '../src/world/years.js';
import { createYearLook, glareMap } from '../src/world/yearsLook.js';

const HEX = /^#[0-9a-f]{6}$/;
const store = () => { const m = {}; return { m, getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };

test('five years, newest first, each with its own lamps and a few lines of its own', () => {
  assert.deepEqual(YEAR_IDS, ['2026', '2010', '1990', '1950', '1934']);
  for (const y of YEARS) {
    assert.ok(y.title && y.story.length > 120 && y.story.length < 400, y.id);
    assert.ok([...y.lamp, y.pool, y.fog].every((c) => HEX.test(c)), y.id);
    assert.ok(y.glare[0] > 0 && y.glare[1] > 0 && y.tint >= 0 && y.tint <= 1 && y.flicker >= 0 && y.flicker < 0.3, y.id);
  }
  assert.equal(new Set(YEARS.map((y) => y.story)).size, 5);
  const warm = (c) => { const k = new THREE.Color(c); return k.r - k.b; };
  assert.ok(warm(yearOf('2026').lamp[0]) < 0.05 && yearOf('2026').star, 'white LED: no warmth, hard rays');
  assert.ok(warm(yearOf('2010').lamp[0]) > 0.6, 'sodium: deep orange');
  assert.equal(new Set(yearOf('1990').lamp).size, 2, '1990: two kinds of lamp, one after the other'); assert.notEqual(lampColour(yearOf('1990'), 0), lampColour(yearOf('1990'), 1));
  assert.ok(yearOf('1934').flicker > yearOf('1950').flicker && yearOf('2026').flicker === 0, 'only flames waver');
  assert.ok(!yearOf('1934').neon && yearOf('2010').neon);
  assert.ok(yearOf('2026').glare[0] > yearOf('2010').glare[0] && yearOf('2010').glare[0] > yearOf('1934').glare[0], 'the newer, the bigger the glare');
});

test('a year is kept in this browser; anything else stored means the World as it is', () => {
  const s = store(); assert.equal(keptYear(s), null);
  keepYear(s, '1950'); assert.equal(keptYear(s), '1950'); keepYear(s, null); assert.equal(keptYear(s), null);
  s.m.worldYear = '1888'; assert.equal(keptYear(s), null); assert.equal(keptYear({ getItem() { throw new Error('private'); } }), null);
});

test('each year colours the picture in the World only, and the old ones darken its edges', () => {
  const css = fs.readFileSync(new URL('../src/world/world.css', import.meta.url), 'utf8');
  for (const id of YEAR_IDS) assert.match(css, new RegExp(`body\\.in-world:not\\(\\.in-story\\)\\[data-year='${id}'\\] #stage canvas \\{ filter: [^}]+\\}`), id);
  assert.match(css, /data-year='1950'\], \[data-year='1934'\]\) #stage::after/); assert.doesNotMatch(css, /body\.in-world\[data-year/, 'not in a story');
});

function place() {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#5a5070', 24, 100);
  const group = new THREE.Group(); scene.add(group); group.userData.lamps = [[7, 2.6, 0], [0, 2.6, 7], [-7, 2.6, 0], [0, 2.6, -7]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 1, 1, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 0.6, 0.3, 0.5, 0.3, 0.15], 3));
  const glow = new THREE.Points(g, new THREE.PointsMaterial()); glow.name = 'glow';
  const pools = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ color: '#b87a46' })); pools.name = 'pools';
  const names = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial()); names.name = 'names';
  group.add(glow, pools, names); return { scene, group, glow, pools, names };
}

test('a year is laid over the place: a glare at every lamp, its colours on the glows and the road, neon on or off; and taken off exactly', () => {
  const p = place(), look = createYearLook(), before = { glow: Array.from(p.glow.geometry.attributes.color.array), pool: p.pools.material.color.getHex(), fog: p.scene.fog.color.getHex(), kids: p.group.children.length };
  look.tick(0.016, p.group, yearOf('2026'));
  const glare = p.group.getObjectByName('year-glare'); assert.ok(glare); assert.equal(glare.geometry.attributes.position.count, 4); assert.equal(look.year, '2026');
  assert.equal(p.pools.material.color.getHexString(), 'c8d4ea'); assert.notDeepEqual(Array.from(p.glow.geometry.attributes.color.array), before.glow);
  const c = p.glow.geometry.attributes.color.array; assert.ok(Math.abs(c[0] - c[2]) < Math.abs(before.glow[0] - before.glow[2]), 'the small glows go whiter under LED');
  assert.ok(p.names.visible); assert.notEqual(p.scene.fog.color.getHex(), before.fog);
  look.tick(0.016, p.group, yearOf('1934')); assert.ok(!p.names.visible, 'no neon in 1934'); assert.equal(p.group.children.filter((o) => o.name === 'year-glare').length, 1, 'one glare, not one per year picked');
  const a = Array.from(p.group.getObjectByName('year-glare').geometry.attributes.color.array); look.tick(0.2, p.group, yearOf('1934'));
  assert.notDeepEqual(Array.from(p.group.getObjectByName('year-glare').geometry.attributes.color.array), a, 'gas light wavers');
  look.tick(0.016, p.group, null);
  assert.equal(p.group.children.length, before.kids); assert.deepEqual(Array.from(p.glow.geometry.attributes.color.array), before.glow); assert.equal(p.pools.material.color.getHex(), before.pool);
  assert.equal(p.scene.fog.color.getHex(), before.fog); assert.ok(p.names.visible); assert.equal(look.year, null);
  const q = place(); look.tick(0.016, p.group, yearOf('1990')); look.tick(0.016, q.group, yearOf('1990')); // a new place: off the old one, onto the new
  assert.equal(p.group.getObjectByName('year-glare'), undefined); assert.ok(q.group.getObjectByName('year-glare'));
  const cols = q.group.getObjectByName('year-glare').geometry.attributes.color.array; assert.notDeepEqual([cols[0], cols[1], cols[2]], [cols[3], cols[4], cols[5]], '1990: lamps of two colours');
  look.tick(0.016, null, yearOf('1990')); assert.equal(q.group.getObjectByName('year-glare'), undefined, 'out of the World: off');
});

test('the glare of a white lamp has rays; the others are round', () => {
  const at = (t, x, y) => t.image.data[4 * (y * 128 + x) + 3];
  const star = glareMap({ rays: true }), round = glareMap();
  assert.ok(at(star, 64, 24) > at(round, 64, 24) + 30, 'a ray straight up'); assert.ok(at(round, 64, 64) > 200 && at(round, 0, 0) === 0);
});

test('the places say where their lamps are', () => {
  for (const f of ['plaza', 'streets']) assert.match(fs.readFileSync(new URL(`../src/places/${f}.js`, import.meta.url), 'utf8'), /kit\.group\.userData\.lamps = /, f);
});

test('no year turns the colours round: skin stays skin and trees stay green', async () => {
  const { readFile } = await import('node:fs/promises'), css = await readFile(new URL('../src/world/world.css', import.meta.url), 'utf8');
  for (const id of YEAR_IDS) { const f = new RegExp(`\\[data-year='${id}'\\] #stage canvas \\{ filter: ([^}]+);`).exec(css)[1], turn = Number(/hue-rotate\((-?\d+)deg\)/.exec(f)?.[1] ?? 0); assert.ok(Math.abs(turn) <= 20, `${id}: ${f}`); }
});
