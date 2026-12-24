import test from 'node:test';
import assert from 'node:assert/strict';
import { introProblem, emptyDraft, fromProfile, toBody } from '../src/dating/profile.js';
import { pickVoice } from '../src/dating/intro.js';

const VOICES = [{ id: 'm1', gender: 'Male' }, { id: 'f1', gender: 'Female' }, { id: 'f2', gender: 'Female' }];
test('the voice is the one they picked, else one that fits', () => {
  assert.equal(pickVoice(VOICES, { wanted: 'f2', kind: 'male' }), 'f2');
  assert.equal(pickVoice(VOICES, { wanted: 'gone', kind: 'female' }), 'f1');
  assert.equal(pickVoice(VOICES, { kind: 'styled', gender: 'woman' }), 'f1');
  assert.equal(pickVoice(VOICES, { gender: 'man' }), 'm1');
  assert.equal(pickVoice(VOICES, { gender: 'nonbinary' }), 'm1');
  assert.equal(pickVoice([], {}), null);
});
test('a hello has words, is short and gives no way to reach someone', () => {
  for (const good of ['', 'Hi, I’m Asha!', 'నమస్తే', 'Born in 1999, 24 treks since 2015!']) assert.equal(introProblem(good), null, good);
  for (const bad of ['x'.repeat(161), '98765 43210', '+91 (987) 654-3210', 'a@b.in', 'I am @asha', 'https://x.y', 'WWW.x.y', '!!']) assert.ok(introProblem(bad), bad);
});
test('the hello is sent and comes back', () => {
  const none = { questions: [], sensitive: [] }, d = { ...emptyDraft(), intro: ' Hi! ', intro_voice: 'f1' }, b = toBody(d, none);
  assert.deepEqual([b.intro, b.intro_voice], ['Hi!', 'f1']);
  assert.equal(toBody(emptyDraft(), none).intro_voice, null);
  const back = fromProfile({ ...b, answers: [], sensitive: [] });
  assert.deepEqual([back.intro, back.intro_voice], ['Hi!', 'f1']);
  assert.equal(fromProfile({ ...b, intro: undefined, intro_voice: undefined }).intro, '', 'a profile from before');
});
