// Something to do for two: two pages against each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THINGS, createDoing } from '../src/world/doing.js';

function two(scene) {
  const steps = { a: [], b: [] }; let a, b; const wire = (to) => (d) => to().take(JSON.parse(JSON.stringify(d)));
  a = createDoing({ send: wire(() => b), onStep: (...s) => steps.a.push(s.filter(Boolean).join(' ')) }); b = createDoing({ send: wire(() => a), onStep: (...s) => steps.b.push(s.filter(Boolean).join(' ')) });
  a.at(scene); b.at(scene); return { a, b, steps };
}
test('a coffee: asked, agreed, each picks, both drink, and the cups meet', () => {
  const { a, b, steps } = two('cafe'); a.ask(); assert.deepEqual([a.state.phase, b.state.phase], ['asked', 'asks']); b.answer(true); a.choose('tea'); assert.equal(a.state.mine, null); a.choose('chai');
  assert.deepEqual([a.state.phase, b.state.theirs], ['choose', 'chai']); b.choose('espresso'); assert.deepEqual([a.state.phase, b.state.phase, a.state.theirs], ['on', 'on', 'espresso']);
  a.sip(); assert.ok(b.state.full.them < 1 && b.state.full.me === 1); a.cheers(); assert.ok(b.state.up.them); a.cheers(); b.cheers(); assert.ok(!a.state.up.me && !b.state.up.me);
  assert.deepEqual(steps.a, ['begin', 'sip me', 'raise me', 'raise them', 'toast']); assert.deepEqual(steps.b, ['begin', 'sip them', 'raise them', 'raise me', 'toast']);
  for (let i = 0; i < 9; i++) { a.sip(); b.sip(); } assert.deepEqual([a.state.full, b.state.full], [{ me: 0, them: 0 }, { me: 0, them: 0 }]); assert.equal(steps.a.filter((s) => s === 'empty').length, 1);
  b.stop(); assert.deepEqual([a.state.phase, b.state.phase, steps.a.at(-1)], ['none', 'none', 'end']);
});
test('a no is a no for a while; a raised cup is put down again; asking at once is two yeses', () => {
  const { a, b } = two('cafe'); a.ask(); b.answer(false); assert.equal(a.can, false); a.ask(); assert.equal(b.state.phase, 'none'); a.tick(21); assert.ok(a.can);
  a.ask(); b.answer(true); a.choose('iced'); b.choose('iced'); a.cheers(); a.tick(7); b.tick(7); assert.ok(!a.state.up.me && !b.state.up.them);
  const line = []; const c = createDoing({ send: (d) => line.push(d) }); c.at('cafe'); c.ask(); c.take({ doing: { is: 'coffee', ask: true } }); assert.equal(c.state.phase, 'choose');
});
test('the sunset goes down by itself for both, and ends when they leave', () => {
  const { a, b, steps } = two('beach'); b.ask(); a.answer(true); for (let i = 0; i < 80; i++) { a.tick(1); b.tick(1); } assert.deepEqual([a.state.k, b.state.k], [1, 1]); assert.deepEqual(steps.a, ['begin', 'dark']);
  a.sip(); a.cheers(); assert.equal(steps.a.length, 2, 'nothing to drink here'); a.at(null); assert.equal(steps.a.at(-1), 'end'); b.alone(); assert.equal(b.state.phase, 'none');
});
test('nonsense changes nothing', () => {
  const { a } = two('cafe'); for (const d of [null, 5, {}, { doing: 1 }, { doing: { is: 'sunset', ask: true } }, { doing: { is: 'coffee', yes: true } }, { doing: { is: 'coffee', sip: true } }, { doing: { is: 'coffee', choice: 'constructor' } }]) a.take(d);
  assert.equal(a.state.phase, 'none'); a.at('streets'); assert.equal(a.can, false); assert.ok(THINGS.cafe.choices.chai);
});
test('the panel has words for every moment, and both see the same question', async () => {
  const { talkOf, wordsOf } = await import('../src/world/doingWords.js'), { a, b } = two('cafe'), of = (x, n) => wordsOf(x.state, n, x.can), does = (x, n) => of(x, n).does.map((d) => d[0]).join();
  const press = (x, n, words) => { const d = of(x, n).does.find((y) => y[0] === words); assert.ok(d, words); x[d[1]](d[2]); };
  press(a, 'Ravi', 'Have a coffee'); assert.match(of(a, 'Ravi').says, /Waiting for Ravi/); assert.equal(of(b, 'Asha').says, 'Asha would like to have a coffee with you.'); press(b, 'Asha', 'Yes'); press(a, 'Ravi', 'Masala chai'); assert.match(of(a, 'Ravi').says, /Ravi is still choosing/); press(b, 'Asha', 'Espresso');
  assert.equal(does(a, 'Ravi'), 'Take a sip,Cheers,Get up');
  a.cheers(); for (const [x, n] of [[a, 'Ravi'], [b, 'Asha']]) { const w = of(x, n); assert.ok(w.says && w.ask, 'always a line, so the panel keeps its height'); assert.equal(w.does.length, 3, 'and Get up stays where it is'); } assert.equal(of(a, 'Ravi').does[1][4], true); assert.equal(of(b, 'Asha').does[1][3], true); a.tick(7); b.tick(7); const seen = new Set();
  for (let i = 0; i < 6; i++) { press(a, 'Ravi', 'Take a sip'); assert.equal(talkOf(a.state), talkOf(b.state)); press(b, 'Asha', 'Take a sip'); seen.add(talkOf(a.state)); } assert.ok(seen.size >= 4); assert.match(of(a, 'Ravi').says, /empty/); press(a, 'Ravi', 'Get up'); assert.equal(does(b, 'Asha'), 'Have a coffee');
  const none = createDoing({ send() {} }); assert.equal(wordsOf(none.state, 'x', none.can), null);
});
test('dinner has its own words', async () => {
  const { wordsOf } = await import('../src/world/doingWords.js'), { a, b } = two('rooftop'), of = () => wordsOf(a.state, 'Ravi', a.can);
  assert.equal(of().does[0][0], 'Have dinner'); a.ask(); b.answer(true); assert.equal(of().does.length, 5); a.choose('dosa'); assert.match(of().says, /^Masala dosa, coming/); b.choose('pasta');
  assert.equal(of().does.map((d) => d[0]).join(), 'Take a bite,Cheers,Get up'); b.cheers(); assert.match(of().says, /raises a glass/); for (let i = 0; i < 8; i++) { a.sip(); b.sip(); } assert.match(of().says, /Both plates are empty/);
});
