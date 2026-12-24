// An avatar for the card built by hand (src/dating/build.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { OUTFITS, anyLook, change, outfitOf } from '../src/dating/build.js';
import { hairFor, lookFromStage, lookToAvatar, sameLook } from '../src/dating/look.js';

const start = (gender = 'woman') => lookFromStage({ kind: 'male', spec: {}, look: {} }, gender);
test('every change arrives on the avatar and nothing else changes', () => {
  const l = start(), a = lookToAvatar(change.skin(l, '#85532f'));
  assert.equal(a.spec.skin_tone, '#85532f'); assert.deepEqual({ ...a.spec, skin_tone: 0 }, { ...lookToAvatar(l).spec, skin_tone: 0 });
  assert.equal(lookToAvatar(change.hair(l, 'bob')).spec.hair_style, 'bob');
  assert.equal(lookToAvatar(change.bottom(l, '#27324a')).wear.bottomColor, '#27324a');
  assert.equal(l.skin_tone, start().skin_tone, 'the look before is not touched');
});
test('the colour goes to what is seen: the shirt, or the jacket over it', () => {
  const l = change.top(start(), '#a4243b'); assert.equal(l.wear.topColor, '#a4243b');
  const j = change.top(change.over(l, 'jacket'), '#1b1d22'); assert.deepEqual([j.wear.topColor, j.wear.layerColor], ['#a4243b', '#1b1d22']);
});
test('a woman has no beard and only her hair styles', () => {
  const l = change.body(change.beard(change.hair(start('man'), 'mohawk'), 'beard'), 'female');
  assert.equal(l.facial_hair, 'none'); assert.ok(hairFor('female').includes(l.hair_style));
});
test('outfits are recognised, and carry no words and no place', () => {
  OUTFITS.forEach((o, i) => { const l = change.outfit(start(), i); assert.equal(outfitOf(l), i, o.name); assert.ok(!('print' in l.wear) && !('backdrop' in l.wear)); });
  assert.equal(outfitOf(start()), 0); assert.equal(outfitOf(change.top(start(), '#e58fb1')), -1);
});
test('a surprise fits the body and keeps it', () => {
  for (const g of ['woman', 'man']) for (let i = 0; i < 50; i++) { const l = anyLook(start(g)); assert.equal(l.kind, start(g).kind); assert.ok(hairFor(l.kind).includes(l.hair_style)); if (g === 'woman') assert.equal(l.facial_hair, 'none'); }
  assert.ok(lookToAvatar(anyLook(start(), () => 1)));
});
test('the same look is the same, whatever its defaults', () => {
  const l = start(); assert.ok(sameLook(l, { ...l, wear: {} })); assert.ok(!sameLook(l, change.hair(l, 'bob')));
});
