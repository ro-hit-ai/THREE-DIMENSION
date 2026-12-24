import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../src/living/history.js';
import { createAvatar } from '../src/avatar/index.js';

function world() {
  const w = { state: { kind: 'male', spec: { height: 1 }, look: { hat: 'none' } }, away: false };
  w.set = (patch) => { w.state = { ...w.state, ...patch }; };
  w.h = createHistory({ read: () => (w.away ? null : w.state), write: async (s) => { w.state = { ...s, spec: { ...s.spec }, look: { ...s.look } }; } });
  w.run = (s = 1) => { for (let i = 0; i < s * 30; i++) w.h.update(1 / 30); };
  w.run(0.2); return w;
}

test('a change is a step, wherever it came from; undo and redo go through them', async () => {
  const w = world(); assert.equal(w.h.canUndo, false); assert.equal(await w.h.undo(), false);
  w.set({ look: { hat: 'cap' } }); w.run(); w.set({ spec: { height: 1.1 } }); w.run(); assert.equal(w.h.steps, 2);
  await w.h.undo(); assert.equal(w.state.spec.height, 1); assert.equal(w.state.look.hat, 'cap');
  await w.h.undo(); assert.equal(w.state.look.hat, 'none'); assert.equal(w.h.canUndo, false);
  w.run(2); assert.equal(w.h.canRedo, true, 'what undo itself changed is no new step');
  await w.h.redo(); await w.h.redo(); assert.equal(w.state.spec.height, 1.1); assert.equal(w.h.canRedo, false);
});

test('a dragged slider is one step, and the same values again are none', () => {
  const w = world();
  for (let i = 0; i < 40; i++) { w.set({ spec: { height: 1 + i / 400 } }); w.h.update(1 / 30); } w.run(); assert.equal(w.h.steps, 1);
  w.set({ look: { hat: 'none' } }); w.run(); assert.equal(w.h.steps, 1);
});

test('undo right after a change takes that change back, and a new change ends redo', async () => {
  const w = world(); w.set({ look: { hat: 'crown' } }); await w.h.undo(); assert.equal(w.state.look.hat, 'none');
  w.set({ look: { hat: 'cap' } }); w.run(); assert.equal(w.h.canRedo, false);
});

test('nothing is counted while a body loads; the body is part of the step; a new photo starts afresh', async () => {
  const w = world(); w.away = true; w.set({ kind: 'female', spec: { height: 1.05 } }); w.run(); assert.equal(w.h.steps, 0);
  w.away = false; w.run(); assert.equal(w.h.steps, 1); await w.h.undo(); assert.equal(w.state.kind, 'male');
  w.set({ look: { hat: 'cap' } }); w.run(); w.h.forget(); assert.equal(w.h.canUndo, false); assert.equal(w.h.canRedo, false);
});

test('two presses at once are one, and a failed step does not block the next', async () => {
  const w = world(); w.set({ look: { hat: 'cap' } }); w.run(); w.set({ look: { hat: 'crown' } }); w.run();
  const [a, b] = await Promise.all([w.h.undo(), w.h.undo()]); assert.deepEqual([a, b], [true, false]); assert.equal(w.state.look.hat, 'cap');
});

test('avatar.stop ends a gesture softly', async () => {
  const a = createAvatar(), done = a.play('dance'); for (let i = 0; i < 30; i++) a.update(1 / 30); assert.equal(a.gesture, 'dance');
  a.stop(); assert.equal(a.gesture, null); for (let i = 0; i < 30; i++) a.update(1 / 30); await done; assert.equal(a.isPlaying, false);
});
