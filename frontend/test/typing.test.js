// Writing on a phone: what counts as the keyboard (src/ui/typing.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createKeyboard, initTyping, isField, keepsWriting } from '../src/ui/typing.js';

test('the keyboard is there when the page got much lower while one writes', () => {
  const k = createKeyboard();
  assert.equal(k(412, 768, true), false); assert.equal(k(412, 712, true), false, 'only the address row');
  assert.equal(k(412, 468, true), true); assert.equal(k(412, 468, false), false, 'nobody writes');
  assert.equal(k(768, 412, true), false, 'turned round'); assert.equal(k(768, 200, true), true);
});

test('a slider, a tick box and a button are no fields to write in', () => {
  assert.ok(isField({ tagName: 'TEXTAREA' })); assert.ok(isField({ tagName: 'INPUT', type: 'text' }));
  for (const el of [null, { tagName: 'BUTTON' }, { tagName: 'INPUT', type: 'range' }, { tagName: 'INPUT', type: 'checkbox' }]) assert.ok(!isField(el));
});

test('nothing moves when only the focus goes, and all is back when the page is high again', () => {
  const said = []; let on; const doc = { addEventListener() {}, querySelectorAll: () => [], activeElement: { tagName: 'TEXTAREA' }, body: { classList: { toggle: (n, v) => said.push(v) } } };
  const win = { innerWidth: 412, innerHeight: 768, addEventListener: (name, f) => { assert.equal(name, 'resize'); on = f; } };
  initTyping({ doc, win }); win.innerHeight = 468; on(); doc.activeElement = null; win.innerHeight = 768; on();
  assert.deepEqual(said, [false, true, false]);
  assert.match(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /interactive-widget=resizes-content/);
});

test('Send keeps the keyboard; another button, and a field that is no message, do not', () => {
  const form = {}, field = { enterKeyHint: 'send', form }, button = (b) => ({ closest: () => b });
  assert.ok(keepsWriting(field, button({ form, type: 'submit' })));
  assert.ok(!keepsWriting(field, button({ form, type: 'button' }))); assert.ok(!keepsWriting(field, button(null))); assert.ok(!keepsWriting(field, button({ form: {}, type: 'submit' })));
  assert.ok(!keepsWriting({ enterKeyHint: '', form }, button({ form, type: 'submit' }))); assert.ok(!keepsWriting(null, button({ form, type: 'submit' })));
});
