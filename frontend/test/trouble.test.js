import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OFFLINE, plainTrouble } from '../src/ui/trouble.js';

const TECHNICAL = /backend|sudo|apt |espeak|ollama|docs\/|\.env|http|npm/i;
const RAW = ['The eSpeak NG voices were not found. Install them (Ubuntu: sudo apt install espeak-ng) and restart the backend.', 'Ollama does not answer at http://127.0.0.1:11434. Is it running?', 'The backend did not answer', 'It is not set up. See docs/TALKING_PHOTO.md.'];

test('a technical message becomes a plain sentence, and is kept for whoever can use it', () => {
  for (const raw of RAW) { const r = plainTrouble(raw, false); assert.doesNotMatch(r.text, TECHNICAL, raw); assert.equal(r.detail, raw); }
  assert.match(plainTrouble(RAW[0], false).text, /No voice is installed on this computer yet/);
});
test('invited friends get no instructions, and nothing about "this computer"', () => {
  for (const raw of RAW) { const r = plainTrouble(raw, true); assert.doesNotMatch(r.text, TECHNICAL, raw); assert.doesNotMatch(r.text, /this computer/); assert.equal(r.detail, ''); }
});
test('a plain message stays as it is', () => {
  for (const said of ['Say or type something first.', 'Upload a photo first.', OFFLINE, '']) assert.deepEqual(plainTrouble(said, false), { text: said, detail: '' });
});
