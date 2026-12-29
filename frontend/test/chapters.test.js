// Noor's other years (docs/STORY.md): The Lamplighter (1934) and The Last Roar (2049), next to The Last Circus (2090). Each played every way, alone and by two.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { PAUSE, createTale, needs, those, waysThrough } from '../src/story/tale.js';
import { STORIES, actOf, castOf, placeOf, realIn, storyOf, yearOf } from '../src/story/stories.js';
import { LAMPLIGHTER } from '../src/story/lamplighter.js';
import { LAST_ROAR } from '../src/story/lastRoar.js';
import { LAST_CIRCUS } from '../src/story/lastCircus.js';
import { invitedToStory, storyInvitation } from '../src/dating/talk.js';

/** What each place can play (its scenes in the first story), and what is done there: places/, cast.js. */
const ACTS = { terrace: ['call', 'free'], skyroad: ['crossing', 'flight'], circus: ['ring', 'news', 'home'], oldcity: ['below', 'noor', 'light', 'answer', 'dawn'] };
const TASKS = { below: ['light', ['l1', 'l2', 'l3', 'l4']], ring: ['find', ['paw', 'ticket', 'radio']], flight: ['fly', ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']] };
const ACTORS = ['lion', 'whale', 'elephant0', 'elephant1', 'elephant2'];
const NEW = [LAMPLIGHTER, LAST_ROAR];

function play(story, t, want) { for (let i = 0; i < 9 && t.now.step === 'read'; i++) t.next(); if (t.now.step === 'do') for (const id of story.scenes[t.scene].task.ids) t.find(id); if (t.now.step === 'choose') t.vote(want[story.scenes[t.scene].choice.id]); }

test('three stories with Noor, in the order of their years, each its own', () => {
  assert.deepEqual(STORIES.map(yearOf), ['1934', '2049', '2090']);
  assert.equal(new Set(STORIES.map((s) => s.id)).size, 3); assert.equal(storyOf('last-roar'), LAST_ROAR); assert.equal(storyOf('nope'), null);
  for (const s of STORIES) {
    assert.ok(s.scenes[s.first].says[0].includes(`The year is ${yearOf(s)}.`), `${s.id} says its year first`);
    assert.match(s.title, /^[A-Za-z ]{1,40}$/, 'an invitation can carry the title'); assert.equal(invitedToStory(storyInvitation('k7p2qx', s.title)), 'K7P2QX');
    assert.ok(s.about.length < 110 && s.soon);
  }
  assert.equal(LAMPLIGHTER.phone, false, 'nobody has a phone in 1934'); assert.notEqual(LAST_ROAR.phone, false);
});

for (const story of NEW) {
  test(`${story.title}: every way comes to an end, every end and every scene is reached, alone`, () => {
    const ways = waysThrough(story);
    assert.deepEqual([...new Set(ways.map((w) => w.end))].sort(), Object.keys(story.ends).sort());
    assert.deepEqual([...new Set(ways.flatMap((w) => w.path))].sort(), Object.keys(story.scenes).sort());
    for (const w of ways) {
      const t = createTale({ story }), path = [t.scene];
      for (let i = 0; i < 40 && !t.end; i++) { play(story, t, w.picks); const was = t.scene; t.tick(PAUSE); if (t.scene !== was) path.push(t.scene); }
      assert.deepEqual([path, t.end, t.picks], [w.path, w.end, w.picks]);
    }
  });

  test(`${story.title}: short words, places that can play each scene, and things to do that are there`, () => {
    for (const [name, s] of Object.entries(story.scenes)) {
      const act = actOf(story, name);
      assert.ok(ACTS[s.place]?.includes(act), `${name}: ${s.place} cannot play ${act}`); assert.ok(s.says.length >= 2, name);
      for (const l of s.says) assert.ok((l.text ?? l).length <= 130, `${name}: ${l.text ?? l}`);
      for (const o of s.choice?.options ?? []) assert.ok(o.words.length <= 34, o.words);
      if (s.task) { const [kind, ids] = TASKS[act] ?? []; assert.equal(s.task.kind, kind, name); assert.ok(s.task.ids.every((id) => ids.includes(id)), name); for (const w of waysThrough(story)) assert.ok(needs(s.task, w.picks) <= s.task.ids.length); }
      if (s.found) assert.deepEqual(Object.keys(s.found), s.task.ids);
      for (const id of [...realIn(story, name), ...(story.hide ?? [])]) assert.ok(ACTORS.includes(id), id);
    }
  });

  test(`${story.title}: two play it together, and see the same end`, () => {
    for (const w of waysThrough(story)) {
      const lines = [[], []], make = (i) => createTale({ story, two: true, leader: i === 0, random: () => 0.9, send: (d) => lines[1 - i].push(JSON.parse(JSON.stringify(d))) }), two = [make(0), make(1)];
      for (let i = 0; i < 80 && !(two[0].end && two[1].end); i++) { for (const t of two) play(story, t, w.picks); for (let k = 0; k < 8; k++) { for (const p of two) p.tick(0.5); for (const j of [0, 1]) for (const d of lines[j].splice(0)) two[j].take(d); } }
      assert.deepEqual(two.map((t) => t.end), [w.end, w.end]); assert.deepEqual(two[0].picks, two[1].picks);
    }
  });
}

test('the new stories use only cues that somebody waits for, and every scene has music', async () => {
  const cast = fs.readFileSync(new URL('../src/story/cast.js', import.meta.url), 'utf8'), { BEATS, musicFor } = await import('../src/story/sound.js');
  for (const story of NEW) for (const name of Object.keys(story.scenes)) {
    for (const l of story.scenes[name].says) if (l.cue) assert.ok(cast.includes(`'${l.cue}'`), l.cue);
    assert.ok(BEATS[musicFor(actOf(story, name), { way: 'storm' })], name);
  }
});

test('the stories hang together: the lamp of 1934 burns in 2090, and the whistle answered in 2049 is silent for forty years', () => {
  const all = (s) => Object.values(s.scenes).flatMap((x) => x.says.map((l) => l.text ?? l)).join(' ');
  assert.match(all(LAMPLIGHTER), /lamp will still be burning/); assert.match(all(LAST_CIRCUS), /That lamp is older than the city/);
  assert.match(all(LAST_ROAR), /forty years/); assert.match(all(LAST_CIRCUS), /Nobody has answered it for forty years/); assert.equal(2090 - 2049, 41);
  assert.ok(realIn(LAST_ROAR, 'noor').includes('lion') && !realIn(LAST_ROAR, 'record').includes('lion'), 'the real Noor, then the one of light');
});

test('each story is shown in the colours of its year; a year picked in the World stays out of a story', () => {
  const css = fs.readFileSync(new URL('../src/story/story.css', import.meta.url), 'utf8'), world = fs.readFileSync(new URL('../src/world/world.css', import.meta.url), 'utf8');
  for (const s of NEW) assert.match(css, new RegExp(`body\\.in-story\\[data-era='${s.era}'\\] #stage canvas \\{ filter: [^}]+\\}`), s.era);
  assert.doesNotMatch(world, /body\.in-world\[data-year/);
  const page = fs.readFileSync(new URL('../src/story/index.js', import.meta.url), 'utf8');
  assert.match(page, /story: story\.id/, 'the one who invites says which story'); assert.match(page, /storyOf\(data\?\.story\)/, 'the one who comes plays that one');
  assert.match(page, /story\.phone === false/);
});

test('a place stands as it was in the year of the story, and somebody plays every scene', async () => {
  const { STORY_PLACES } = await import('../src/story/places/index.js'), cast = fs.readFileSync(new URL('../src/story/cast.js', import.meta.url), 'utf8'), plays = /const SCENES = \{([\s\S]*?)\n  \};/.exec(cast)[1];
  assert.equal(placeOf(LAMPLIGHTER, 'oldcity'), 'oldcity-1934'); assert.equal(placeOf(LAST_ROAR, 'circus'), 'circus', 'the circus of 2090 is already made of light'); assert.equal(placeOf(LAST_CIRCUS, 'oldcity'), 'oldcity');
  for (const s of STORIES) for (const [name, x] of Object.entries(s.scenes)) { assert.ok(STORY_PLACES[placeOf(s, x.place)], `${s.id} ${name}`); if (x.cast) assert.match(plays, new RegExp(`\\n    ${castOf(s, name)}\\(`), name); }
  const all = STORIES.flatMap((s) => Object.values(s.scenes).flatMap((x) => x.says.map((l) => l.text ?? l))).join(' '); assert.doesNotMatch(all, /nobody alive has seen|has ever seen one\. Now/, 'Noor was in the zoo until 41 years before');
});

test('the music of a scene begins with its first beat, also when the browser holds the sound back at first', async () => {
  const { createStorySound } = await import('../src/story/sound.js'), begun = [], node = () => new Proxy({}, { get: (t, k) => t[k] ?? (k === 'connect' ? (x) => x : ['gain', 'frequency'].includes(k) ? { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const ctx = { state: 'suspended', currentTime: 5, sampleRate: 100, destination: {}, resume: async () => {}, createBuffer: () => ({ getChannelData: () => new Float32Array(100) }), createBufferSource: node, createBiquadFilter: node, createGain: node, createOscillator: () => { const o = node(); o.start = (t) => begun.push(t); return o; } };
  const was = globalThis.window; globalThis.window = { AudioContext: function () { return ctx; } };
  try {
    const s = createStorySound({ storage: null }); for (let i = 0; i < 60; i++) s.tick(0.05, 'night'); assert.equal(begun.length, 0); ctx.state = 'running'; s.tick(0.05, 'night'); assert.equal(begun.length, 3, 'the three notes of the opening chord'); assert.ok(begun.every((t) => t < 5.1), 'at once');
    s.tick(0.05, 'below'); assert.equal(begun.length, 6, 'and so with every new piece'); s.turn(false); s.tick(0.05, 'below'); s.turn(true); s.tick(0.05, 'below'); assert.equal(begun.length, 9);
  } finally { globalThis.window = was; }
});

test('what the real lions do is what the words say', async () => {
  const { createCast } = await import('../src/story/cast.js'), THREE = await import('three'), root = new THREE.Group(), avatar = { object3d: root, bones: {}, bone: () => null, setCarry() {}, setLookAt() {} };
  const place = (spots) => ({ group: new THREE.Group(), spots: { lion: [0.42, 0, -2.7, -0.12], eyes: [0.3, 0.7, -25], ...spots } }), say = (cue) => ({ step: 'read', by: null, cue });
  const run = (c, cue, s) => { for (let t = 0; t < s; t += 0.05) c.update(0.05, say(cue), true); }, at = (c, id = 'lion') => c.actors.get(id).object3d.position;
  const c = createCast({ avatar }), street = place(); c.begin('noor', street); assert.ok(at(c).z < -11, 'out of the dark'); run(c, 'hears', 12); const near = at(c).clone(); assert.ok(near.z > -2.8);
  c.begin('noor', street); assert.ok(at(c).distanceTo(near) < 0.01, 'he does not come a second time');
  const { eyes, maw } = c.actors.get('lion').bones; run(c, 'roars', 1); assert.ok(maw.scale.y > 0.95, 'he opens his mouth'); run(c, 'roars', 4); assert.ok(maw.scale.y < 0.01, 'once'); assert.ok(eyes.scale.y > 0.99); run(c, 'lies', 4); assert.ok(eyes.scale.y < 0.2, 'and closes his eyes');
  c.begin('away', street); assert.ok(at(c).z > 0.5, 'behind us'); let z = at(c).z; for (let i = 0; i < 20; i++) { run(c, null, 1); assert.ok(at(c).z <= z); z = at(c).z; } assert.ok(z < -14 && Math.cos(c.actors.get('lion').object3d.rotation.y) < -0.95, 'and does not look back');
  const roof = place({ lion: [0.05, 0, -1.7, 0], round: [[0.05, 0, -1.7], [2.9, 0, 0.3], [0, 0, 2.7], [-3.1, 0, 0.4], [0.05, 0, -1.7]] }); c.begin('roof', roof); run(c, null, 2); assert.equal(at(c).z, -1.7, 'very still'); let far = 0; for (let i = 0; i < 40; i++) { run(c, 'runs', 0.2); assert.equal(at(c).y, 0, 'on the ground'); far = Math.max(far, at(c).distanceTo(new THREE.Vector3(0.05, 0, -1.7))); } assert.ok(far > 3);
  const slim = createCast({ avatar, narrow: () => true }), small = place({ ...roof.spots, close: [[0.05, 0, -1.7], [1.35, 0, -1.5], [0, 0, -0.7], [-1.35, 0, -1.5], [0.05, 0, -1.7]] }); slim.begin('roof', small); for (let i = 0; i < 40; i++) { run(slim, 'runs', 0.2); const p = at(slim); assert.ok(Math.abs(p.x) < 1.6 && p.z < -0.5, 'on a phone he stays in front of us'); } slim.clear();
  run(c, 'midnight', 12); const stood = at(c).clone(); run(c, 'midnight', 1); assert.ok(stood.distanceTo(at(c)) < 0.01 && stood.z < -1.5, 'he comes back and stands');
  const bench = place({ beside: [-0.95, -1.7, 0.25], far: [0.3, -33] }); c.begin('dawn', bench); run(c, null, 8); assert.ok(Math.hypot(at(c).x + 0.95, at(c).z + 1.7) < 0.05, 'beside us'); assert.equal(c.actors.get('father').object3d.visible, false);
  run(c, 'answers', 6); assert.ok(c.actors.get('father').object3d.visible); run(c, 'leaves', 14); for (const id of ['lion', 'father']) assert.ok(at(c, id).z < -9, `${id} goes`); c.clear();
});
