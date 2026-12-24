import test from 'node:test';
import assert from 'node:assert/strict';
import { STICKERS, createTogether } from '../src/world/together.js';

function pair() {
  const got = { a: [], b: [] }, big = [], make = (me, other) => createTogether({ send: (d) => { big.push(JSON.stringify(d).length); other().take(JSON.parse(JSON.stringify(d))); }, onSticker: (who, s) => got[me].push([who, s]), onVoice: (v) => got[me].push(v), onPhoto: () => got[me].push('photo') });
  const p = { got, big }; p.a = make('a', () => p.b); p.b = make('b', () => p.a); p.run = (s) => { for (let i = 0; i < s * 60; i++) { p.a.tick(1 / 60); p.b.tick(1 / 60); } }; return p;
}
test('a selfie needs both', () => {
  const p = pair(); p.a.wantSelfie(); assert.deepEqual([p.a.selfie, p.b.selfie], ['asked', 'asks']); p.run(5); assert.deepEqual(p.got, { a: [], b: [] });
  p.b.noSelfie(); assert.deepEqual([p.a.selfie, p.b.selfie], ['none', 'none']);
  p.a.wantSelfie(); p.b.wantSelfie(); assert.equal(p.a.count, 3); p.run(1.5); assert.equal(p.b.count, 2); p.run(2); assert.deepEqual(p.got, { a: ['photo'], b: ['photo'] });
});
test('either can stop it while it counts, and a yes nobody asked for does nothing', () => {
  const p = pair(); p.a.wantSelfie(); p.b.wantSelfie(); p.run(1); p.a.noSelfie(); p.run(5); assert.deepEqual(p.got, { a: [], b: [] });
  p.a.take({ together: { selfie: 'yes' } }); p.run(5); assert.deepEqual(p.got.a, []);
});
test('a voice message arrives whole, in parts the line takes', () => {
  const p = pair(), data = 'QUJD'.repeat(20000); assert.ok(p.a.voice({ mime: 'audio/webm;codecs=opus', seconds: 12.4, data })); assert.ok(p.a.sending && !p.a.voice({ mime: 'audio/webm', seconds: 1, data })); p.run(4);
  assert.equal(p.got.b.length, 1); assert.equal(p.got.b[0].data, data); assert.equal(p.got.b[0].seconds, 12); assert.ok(Math.max(...p.big) < 4000); assert.equal(p.a.sending, false);
});
test('what is not right is not taken', () => {
  const p = pair(), v = { id: 1, i: 0, n: 1, mime: 'audio/webm', s: 1, d: 'QUJD' };
  for (const t of [{ sticker: '<b>' }, { voice: { ...v, mime: 'text/html' } }, { voice: { ...v, d: '<script>' } }, { voice: { ...v, n: 1e5 } }, { voice: { ...v, i: 1, n: 3 } }, { voice: { ...v, n: 0 } }, null, 5]) p.b.take({ together: t });
  assert.deepEqual(p.got.b, []); assert.equal(p.a.voice({ mime: 'audio/webm', seconds: 1, data: 'A'.repeat(1e6) }), false);
  p.run(1); p.a.sticker(STICKERS[0]); assert.deepEqual(p.got.b, [['them', STICKERS[0]]]);
});
