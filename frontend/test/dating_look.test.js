import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hairFor, lookFromStage, lookToAvatar, withKind } from '../src/dating/look.js';
import { DEFAULT_LOOK } from '../src/avatar/wardrobe.js';
import { DEFAULT_SPEC, FEMALE_HAIR } from '../src/avatar/spec.js';

test('the card gets no measured face, photo hair, words or place', () => {
  const l = lookFromStage({ kind: 'male', spec: { ...DEFAULT_SPEC, hair_style: 'photo', face_ratio: 0.95 }, look: { ...DEFAULT_LOOK, print: 'call me', hat: 'cap', backdrop: 'beach' } }, 'man');
  assert.equal(l.kind, 'male'); assert.equal(l.hair_style, 'short'); assert.equal(l.wear.hat, 'cap');
  for (const k of ['face_ratio', 'eye_spacing', 'mouth_width', 'jaw_width', 'chin', 'nose_width']) assert.equal(k in l, false, k);
  assert.equal('print' in l.wear || 'backdrop' in l.wear || Object.values(l.wear).includes(null), false);
});
test('the body follows the gender they gave, and can be changed', () => {
  const now = { kind: 'male', spec: DEFAULT_SPEC, look: {} };
  const her = lookFromStage(now, 'woman');
  assert.deepEqual([her.kind, her.hair_style, her.hair_color], ['female', 'ponytail', FEMALE_HAIR]);
  assert.equal(lookFromStage(now, 'nonbinary').kind, 'male'); assert.equal(lookFromStage({ ...now, kind: 'styled' }, 'woman').kind, 'female'); assert.equal(lookToAvatar({ ...lookFromStage(now, 'man'), kind: 'styled' }).kind, 'styled', 'an older card keeps its picture');
  assert.equal(lookFromStage({ ...now, kind: 'head3d' }, '').kind, 'male');
  assert.equal(withKind(her, 'male').hair_color, DEFAULT_SPEC.hair_color);
  assert.equal(withKind({ ...her, hair_color: '#112233' }, 'male').hair_color, '#112233', 'a colour of their own stays');
});
test('what comes from someone else is checked', () => {
  assert.equal(lookToAvatar(null), null); assert.equal(lookToAvatar({ kind: 'dragon' }), null);
  const a = lookToAvatar({ kind: 'female', skin_tone: 'red', hair_style: 'mohawk', height: 9, wear: { hat: 'bomb', topColor: '#ABCDEF', print: 'hi' } });
  assert.deepEqual([a.spec.skin_tone, a.spec.hair_style, a.spec.height, a.wear.hat, a.wear.topColor, a.wear.print], [DEFAULT_SPEC.skin_tone, 'ponytail', 1.15, 'none', '#abcdef', '']);
  for (const k of ['male', 'female', 'styled']) assert.equal(hairFor(k).includes('photo'), false);
});
test('the backend keeps the same clothes as the wardrobe has', () => {
  const py = readFileSync(new URL('../../backend/app/dating_look.py', import.meta.url), 'utf8');
  const names = [...py.slice(py.indexOf('WEAR = ('), py.indexOf('def clean_look')).matchAll(/"(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(names.sort(), Object.keys(DEFAULT_LOOK).filter((k) => k !== 'print' && k !== 'backdrop').sort());
});
