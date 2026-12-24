// The friends' page (src/friends.js, docs/FRIENDS_ONLINE.md): the invite, what is agreed to, and that the ordinary page stays as it is.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { FRIENDS, consentText, dropInvite, keptInvite, storedOn, takeInvite } from '../src/friends.js';
import { signUpProfile } from '../src/api.js';

const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('the invite is taken out of the address and kept until the profile is made', () => {
  const storage = box(), went = [], history = { replaceState: (...a) => went.push(a[2]) };
  assert.equal(takeInvite({ location: { hash: '#invite=abc_DEF-0123456789xyz', pathname: '/' }, history, storage }), 'abc_DEF-0123456789xyz');
  assert.deepEqual(went, ['/']);
  assert.equal(takeInvite({ location: { hash: '', pathname: '/' }, history, storage }), 'abc_DEF-0123456789xyz', 'after a reload');
  for (const hash of ['#invite=short', '#invite=<b>aaaaaaaaaaaaaaaa</b>', '#other']) takeInvite({ location: { hash, pathname: '/' }, history, storage });
  assert.equal(went.length, 1); assert.equal(keptInvite(storage), 'abc_DEF-0123456789xyz');
  dropInvite(storage); assert.equal(keptInvite(storage), null);
});

test('friends agree to where it is really stored; the ordinary page says what it said', () => {
  assert.equal(FRIENDS, false);
  assert.match(consentText(true), /friend who invited me.*can read them.*report.*last messages/); assert.doesNotMatch(consentText(true), /this computer/);
  assert.equal(consentText(), 'I agree that my profile and answers are stored on this computer for the friends test. I can delete them here at any time.');
  assert.equal(storedOn(), 'this computer');
});

test('signing up sends the invite only when there is one', async (t) => {
  const sent = []; t.mock.method(globalThis, 'fetch', async (url, o) => { sent.push(o.headers); return new Response('{}'); });
  await signUpProfile({}); await signUpProfile({}, 'code');
  assert.equal('X-Invite' in sent[0], false); assert.equal(sent[1]['X-Invite'], 'code');
});

test('what the friends\' page leaves out is still called that in the page', () => {
  const css = fs.readFileSync(new URL('../src/friends.css', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const made = ['src/chat/panel.js', 'src/dating/photos.js', 'src/dating/panel.js', 'src/dating/video.js'].map((f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('');
  for (const [, kind, name] of css.match(/:is\((.*?)\)/)[1].matchAll(/([#.])([\w-]+)/g)) assert.ok(html.includes(`id="${name}"`) || made.includes(`'${name}'`), kind + name);
});
