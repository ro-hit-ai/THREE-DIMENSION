// Dancing for two: the slow dance needs both, either one may go apart or stop at once, both screens keep step; where the two stand; the music.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TURN as MOVES, danceSpots } from '../src/avatar/dance.js';
import { TURN, createDoing } from '../src/world/doing.js';
import { createDoingStage } from '../src/world/doingStage.js';
import { wordsOf } from '../src/world/doingWords.js';
import { createDanceMusic, notesOf } from '../src/world/danceMusic.js';

function two() { let a, b; const steps = []; a = createDoing({ send: (d) => b.take(d), onStep: (...s) => steps.push(s.join(' ').trim()) }); b = createDoing({ send: (d) => a.take(d) }); a.at('disco'); b.at('disco'); return { a, b, steps, go: (s) => { for (let i = 0; i < s * 10; i++) { a.tick(0.1); b.tick(0.1); } } }; }
const does = (x) => wordsOf(x.state, 'Ravi', x.can).does.map((d) => d[0]).join();
test('lively at once, slow only when both want it, and apart as soon as one does', () => {
  assert.equal(TURN, MOVES); const { a, b, steps, go } = two(); a.ask(); assert.equal(a.state.dance, null); b.answer(true); assert.deepEqual([a.state.dance, b.state.dance], ['lively', 'lively']); assert.equal(does(a), 'Slow dance,Music off,Stop');
  go(3); a.spin(); assert.equal(b.state.turn, null); a.askSlow(); assert.equal(a.state.dance, 'lively'); assert.equal(does(b), 'Not now,Yes,Stop'); b.answerSlow(false); assert.equal(a.state.slow, null); assert.ok(a.state.shy); a.askSlow(); assert.equal(b.state.slow, null, 'no asking again at once'); go(21);
  a.askSlow(); b.answerSlow(true); assert.deepEqual([a.state.dance, b.state.dance, a.state.clock], ['slow', 'slow', 0]); assert.equal(does(a), 'Turn,Apart,Music off,Stop'); go(2); b.spin(); a.spin(); assert.ok(Math.abs(a.state.turn - 2) < 0.01 && a.state.turn === b.state.turn); go(5); a.spin(); assert.ok(b.state.turn > 6.9);
  b.lively(); assert.deepEqual([a.state.dance, a.state.turn], ['lively', null]); const alone = createDoing({ send() {} }); alone.at('disco'); alone.ask(); alone.take({ doing: { is: 'dance', yes: true } }); alone.askSlow(); alone.take({ doing: { is: 'dance', slow: 'ask' } }); assert.equal(alone.state.dance, 'slow', 'both asked at the same moment: two yeses'); b.stop(); assert.deepEqual([a.state.phase, a.state.dance], ['none', null]); assert.equal(steps.at(-1), 'end');
});
test('a no counts no longer once they have danced slowly after all', () => { const { a, b, go } = two(); a.ask(); b.answer(true); a.askSlow(); b.answerSlow(false); go(1); b.askSlow(); a.answerSlow(true); b.lively(); assert.equal(a.state.shy, false); assert.ok(!wordsOf(a.state, 'Ravi', false).does[0][4]); });
test('what makes no sense is ignored', () => { const { a } = two(); for (const d of [{ slow: 'yes' }, { slow: 'ask' }, { turn: true }, { lively: true }]) a.take({ doing: { is: 'dance', ...d } }); assert.equal(a.state.phase, 'none'); a.ask(); a.take({ doing: { is: 'dance', yes: true } }); a.take({ doing: { is: 'dance', slow: 'yes' } }); a.take({ doing: { is: 'dance', slow: 5 } }); assert.equal(a.state.dance, 'lively'); });
test('on the floor: both screens put the two on the same spots, softly, and back again', () => {
  const { a, b, go } = two(), usual = [{ x: -0.5, z: 0, yaw: 0.4 }, { x: 0.5, z: 0, yaw: -0.4 }], person = (viewScale) => ({ viewScale, d: null, setDance(x) { this.d = x; } });
  const page = (doing, first, all) => { const moods = [], s = createDoingStage({ doing, ground: () => new THREE.Group(), avatars: () => all, first: () => first, sit() { assert.fail('nobody sits'); }, mood: (m) => moods.push(m) }); return { s, moods, all }; };
  const A = page(a, true, { me: person(1.05), them: person(0.95) }), B = page(b, false, { me: person(0.95), them: person(1.05) }), draw = () => { A.s.draw('disco'); B.s.draw('disco'); }; draw(); assert.equal(A.s.lay(0.1, ['me', 'b'], usual), null);
  a.ask(); b.answer(true); draw(); assert.ok(A.s.on); assert.deepEqual([A.all.me.d.role, A.all.them.d.role, B.all.me.d.role], [0, 1, 1]); assert.deepEqual(A.all.me.d.scales, B.all.me.d.scales);
  const first = A.s.lay(0.05, ['me', 'b'], usual); assert.ok(Math.abs(first[0].x + 0.5) < 0.02, 'no jump'); const both = () => [A.s.lay(0.1, ['me', 'b'], usual), B.s.lay(0.1, ['me', 'a'], usual)]; for (let i = 0; i < 20; i++) both();
  a.askSlow(); b.answerSlow(true); draw(); go(2); for (let i = 0; i < 20; i++) both(); const [p, q] = both(), at = danceSpots('slow', a.state.clock, { scales: [1.05, 0.95] }); assert.ok(Math.abs(p[0].x - at[0].x) < 1e-9 && Math.abs(q[0].x - at[1].x) < 1e-9 && Math.abs(q[1].yaw - at[0].yaw) < 1e-9); assert.equal(p[0].speed, 0); assert.ok(p[0].home.seat === 0 && q[0].home.seat === 1 && p[0].home.x === -0.5, 'a pet waits at the side');
  a.stop(); draw(); assert.equal(A.all.me.d, null); assert.deepEqual(A.moods, ['lively', 'slow', null]); let last; for (let i = 0; i < 12; i++) last = A.s.lay(0.1, ['me', 'b'], usual); assert.equal(last, null); assert.equal(A.s.on, false);
});
test('whoever stands the other way round on their page walks round the other one, not through', () => {
  const { a, b, go } = two(), usual = [{ x: -0.45, z: 0, yaw: 0.4 }, { x: 0.45, z: 0, yaw: -0.4 }], person = () => ({ viewScale: 1, setDance() {} }), all = { me: person(), them: person() }, s = createDoingStage({ doing: b, ground: () => new THREE.Group(), avatars: () => all, first: () => false, sit() {} }); s.draw('disco');
  let last = usual, near = 9; const walk = (n) => { for (let i = 0; i < n; i++) { go(0.1); const now = s.lay(0.05, ['me', 'a'], usual) ?? usual; near = Math.min(near, Math.hypot(now[0].x - now[1].x, now[0].z - now[1].z)); for (const j of [0, 1]) assert.ok(Math.hypot(now[j].x - last[j].x, now[j].z - last[j].z) < 0.09, 'no jump'); last = now; } };
  a.ask(); b.answer(true); s.draw('disco'); walk(40); assert.ok(last[0].x > 0.5 && last[1].x < -0.5); a.stop(); s.draw('disco'); walk(40); assert.ok(last === usual && near > 0.7, `${near}`);
});
test('the music: something on every beat, in step with the clock, and silent when it is off', () => {
  for (const n of ['lively', 'slow']) for (let b = 0; b < 64; b++) for (const x of notesOf(n, b)) assert.ok(x.long > 0 && x.at >= 0 && x.at < 1 && (x.notes ?? []).every((m) => m > 24 && m < 90)); assert.ok(notesOf('lively', 5).some((x) => x.kind === 'kick'));
  const starts = []; let now = 0; const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }), node = () => ({ gain: param(), frequency: param(), connect() {}, disconnect() {}, start(t) { starts.push(t); }, stop() {} });
  const ctx = { state: 'running', sampleRate: 8000, get currentTime() { return now; }, destination: {}, createBuffer: () => ({ getChannelData: () => new Float32Array(8) }), createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node };
  const m = createDanceMusic({ make: () => ctx }); m.tick(null); assert.equal(starts.length, 0); for (let i = 0; i < 40; i++) { m.tick('lively', now); now += 0.1; } assert.ok(starts.length > 20 && starts.every((t) => Math.abs(t * 4 - Math.round(t * 4)) < 1e-6)); const n = starts.length; m.tick(null); assert.equal(m.playing, null); m.tick(null); assert.equal(starts.length, n);
  const none = createDanceMusic({ make() { throw new Error('no sound'); } }); none.tick('slow', 0); assert.equal(none.playing, null);
});
