// The friends' page (src/friends.js, docs/FRIENDS_ONLINE.md): what is agreed to, and that the ordinary page stays as it is.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { FRIENDS, HEALTH_SECONDS, consentText, keptWhere, storedOn } from '../src/friends.js';

test('friends agree to where it is really stored; the ordinary page says what it said', () => {
  assert.equal(FRIENDS, false); assert.equal(HEALTH_SECONDS, 5);
  assert.match(consentText(true), /friend who invited me.*can read them.*report.*last messages/); assert.match(consentText(true), /passes through ngrok/); assert.match(consentText(true), /see when I was last on this page/); assert.doesNotMatch(consentText(false), /last on this page/); assert.doesNotMatch(consentText(true), /this computer/);
  assert.equal(consentText(), 'I agree that my profile and answers are stored on this computer for the friends test. I can delete them here at any time.');
  assert.equal(storedOn(), 'this computer');
  assert.match(keptWhere(true), /over the internet/); assert.doesNotMatch(keptWhere(true), /nothing goes online|this computer/); assert.match(keptWhere(), /nothing goes online/);
});

test('what the friends\' page leaves out is still called that in the page', () => {
  const css = fs.readFileSync(new URL('../src/friends.css', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const made = ['src/chat/panel.js', 'src/dating/photos.js', 'src/dating/panel.js', 'src/dating/video.js', 'src/dating/revealView.js', 'src/rooms/panel.js'].map((f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('');
  for (const [, kind, name] of css.match(/:is\((.*?)\)/)[1].matchAll(/([#.])([\w-]+)/g)) assert.ok(html.includes(`id="${name}"`) || new RegExp(`'(?:[\\w-]+ )*${name}'`).test(made), kind + name);
});

test('the look choice shows the same face in both looks, for a man and a woman', async () => {
  const { lookPicture } = await import('../src/ui/pictures.js'), html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const kind of ['male', 'female', 'styled']) for (const look of ['realistic', 'stylized']) assert.ok(fs.existsSync(new URL(`../public${lookPicture(look, kind)}`, import.meta.url)), `${kind} ${look}`);
  for (const look of ['realistic', 'stylized']) assert.ok(html.includes(`src="${lookPicture(look, 'male')}"`));
});

test('Magic Mirror\'s button is on the friends\' page, so its page is built there too, and says nothing about "this computer"', async () => {
  const { default: config } = await import('../vite.config.js'), html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="tryon-open"[^>]*magic-mirror\.html/);
  for (const mode of ['production', 'friends']) assert.equal(config({ mode, command: 'build' }).build.rolldownOptions.input['magic-mirror'], 'magic-mirror.html', mode);
  assert.doesNotMatch(fs.readFileSync(new URL('../src/friends.css', import.meta.url), 'utf8'), /tryon-open/);
  assert.doesNotMatch(fs.readFileSync(new URL('../magic-mirror.html', import.meta.url), 'utf8'), /this computer/);
});
