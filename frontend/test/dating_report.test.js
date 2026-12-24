// Reports and dates without recording (src/dating/report.js, src/record/hooks.js, docs/DATING_SAFETY.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { linesOf } from '../src/dating/report.js';
import { forbidRecording, onForbidden, resetHooks, whyNoRecording } from '../src/record/hooks.js';

test('a report takes the last things the two said, in order, and no notes of the room', () => {
  const log = [{ who: 'room', text: 'Ravi came in', at: 1 }, { who: 'them-said', text: 'Hi', at: 2 }, { who: 'them', text: 'typed', at: 5 }, { who: 'them', text: ' ', at: 6 }];
  assert.deepEqual(linesOf(log, [{ who: 'me-said', text: 'Hello', at: 2 }]), [{ mine: false, text: 'Hi' }, { mine: true, text: 'Hello' }, { mine: false, text: 'typed' }]);
  const many = Array.from({ length: 50 }, (_, i) => ({ who: 'them', text: `${i}`.padEnd(400, '.'), at: i }));
  assert.equal(linesOf(many).length, 20); assert.match(linesOf(many)[0].text, /^30\.+$/); assert.equal(linesOf(many)[0].text.length, 300);
  assert.deepEqual(linesOf(undefined), []);
});
test('no recording until everyone who switched it off allows it again', () => {
  resetHooks();
  const told = []; onForbidden((why) => told.push(why));
  const a = forbidRecording('a date'), b = forbidRecording('another');
  a(); assert.equal(whyNoRecording(), 'another');
  a(); b(); b(); assert.equal(whyNoRecording(), null);
  assert.deepEqual(told, ['a date', 'another', 'another', null]);
  resetHooks();
});
