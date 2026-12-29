// Noor's other years (docs/STORY.md): The Lamplighter (1934) and The Last Roar (2049), next to The Last Circus (2090). Each played every way, alone and by two.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { PAUSE, createTale, needs, those, waysThrough } from '../src/story/tale.js';
import { STORIES, actOf, realIn, storyOf, yearOf } from '../src/story/stories.js';
import { LAMPLIGHTER } from '../src/story/lamplighter.js';
import { LAST_ROAR } from '../src/story/lastRoar.js';
import { LAST_CIRCUS } from '../src/story/lastCircus.js';
import { invitedToStory, storyInvitation } from '../src/dating/talk.js';

/** What each place can play (its scenes in the first story), and what is done there: places/, cast.js. */
const ACTS = { terrace: ['call', 'free'], skyroad: ['crossing', 'flight'], circus: ['ring', 'news', 'home'], oldcity: ['below', 'noor', 'light', 'answer'] };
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
