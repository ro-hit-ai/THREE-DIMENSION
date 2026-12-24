// Makes the pictures of the characters, hair styles and beards in public/ui from the avatars themselves (src/ui/pictures.js shows them).
// Run it again after the avatars or the studio light change:  node tools/make-pictures.mjs http://localhost:5173/ [chrome] [more flags for it]
// On Linux without a screen Chrome may need --use-angle=gl-egl to have 3D graphics.
// PICTURES=wear in front makes only the clothes; PICTURES=home only the scenes on the home screen (src/ui/features.js).
// It drives Google Chrome directly (no packages), with a fresh profile, so nothing of yours is in the pictures.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WARDROBE } from '../src/avatar/wardrobe.js';

const [, , url = 'http://localhost:5173/', chrome = 'google-chrome', ...flags] = process.argv;
const out = new URL('../public/ui/', import.meta.url), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
fs.mkdirSync(out, { recursive: true });
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--ignore-gpu-blocklist', ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const end = async (code) => { browser.kill(); await sleep(700); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); };
setTimeout(() => { console.error('took too long'); end(1); }, process.env.PICTURES === 'home' ? 900000 : 240000); // without a graphics chip the places take a while

const address = await new Promise((r) => { let said = ''; browser.stderr.on('data', (d) => { said += d; const m = said.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const target = (await (await fetch(`http://127.0.0.1:${new URL(address).port}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); };
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const { result: r } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };

await send('Emulation.setDeviceMetricsOverride', { width: 600, height: 600, deviceScaleFactor: 1, mobile: false });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
if (process.env.PICTURES === 'home') { // two voices that never finish a word, so the pair can be drawn on a computer without any
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const real = window.fetch; window.fetch = (u, o) => (String(u) === '/api/speech/voices' ? Promise.resolve(Response.json({ voices: [{ id: 'm', name: 'Him', gender: 'Male', culture: 'en' }, { id: 'f', name: 'Her', gender: 'Female', culture: 'en' }] })) : String(u) === '/api/speech' ? new Promise(() => {}) : real(u, o)); delete window.SpeechRecognition?.available; delete window.webkitSpeechRecognition?.available; localStorage.setItem('studioWelcomed', 'yes'); })()` });
}
await send('Page.navigate', { url });
const ready = async () => { for (let i = 0; i < 200; i++) { if (await run("document.readyState === 'complete' && !!document.querySelector('.picture-choices') && !document.getElementById('spec-status').textContent.includes('Loading')")) return sleep(1500); await sleep(200); } throw new Error('the avatar did not load'); };
await ready();
await run("document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > :not(#stage) { visibility: hidden !important; } #stage { inset: 0 !important; } #living { display: none; }' }))");
/** clip: [x, y, w, h] of the 600 x 600 stage; width: of the picture. */
async function shoot(name, [x, y, width, height], to) {
  const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 82, clip: { x, y, width, height, scale: to / width } });
  fs.writeFileSync(new URL(`${name}.webp`, out), Buffer.from(result.data, 'base64'));
  console.log(name);
}
const choose = (label, value) => run(`(() => { const c = [...document.querySelectorAll('#spec-controls .spec-row')].find((r) => r.querySelector('span').textContent === '${label}').querySelector('select'); c.value = '${value}'; for (const t of ['input', 'change']) c.dispatchEvent(new Event(t, { bubbles: true })); })()`);
const styles = () => run("[...document.querySelectorAll('.picture-choices')][0].querySelectorAll('button').length ? [...[...document.querySelectorAll('.picture-choices')][0].children].map((b) => b.dataset.value).filter((v) => v !== 'photo') : []");

// clothes, on the man and on the woman: what is worn over the shirt, and trousers or a skirt
async function clothes() {
  for (const kind of ['male', 'female']) {
    await run(`document.getElementById('kind-${kind}').click()`);
    await ready();
    await run("document.getElementById('dress-panel').hidden && document.getElementById('dress-toggle').click(); [...document.querySelectorAll('.dress-tab')].find((b) => b.title === 'Clothes').click()");
    await sleep(900);
    for (const [what, label, clip] of [['layer', 'layer', [198, 96, 204, 204]], ['bottom', 'bottom', [165, 265, 270, 270]]]) {
      const tiles = await run(`[...document.querySelectorAll('.dress-grid[aria-label="${label}"] button')].map((b) => b.title)`), values = WARDROBE[what].map(([v]) => v);
      for (let i = 0; i < values.length; i++) { await run(`document.querySelectorAll('.dress-grid[aria-label="${label}"] button')[${i}].click()`); await sleep(600); await shoot(`wear-${kind}-${what}-${values[i]}`, clip, 132); }
      if (tiles.length !== values.length) throw new Error(`${label}: ${tiles.length} tiles for ${values.length} choices`);
      await run(`document.querySelectorAll('.dress-grid[aria-label="${label}"] button')[0].click()`);
    }
  }
}
// the home screen: one scene for each feature, as it looks when you use it
async function home() {
  const click = (sel) => run(`document.querySelector(${JSON.stringify(sel)}).click()`), W = 1200, H = 750;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); // dancing
  await run("document.getElementById('film-camera').getAttribute('aria-pressed') === 'true' && document.getElementById('film-camera').click()"); // the camera stays where it is put
  const body = async (kind) => { await click(`#kind-${kind}`); await ready(); await sleep(800); };
  const dress = async (tab, tile) => { await run(`document.getElementById('dress-panel').hidden && document.getElementById('dress-toggle').click(); [...document.querySelectorAll('.dress-tab, .dress-tabs button')].find((b) => b.title === '${tab}').click(); [...document.querySelectorAll('.dress-page button')].find((b) => b.title === '${tile}').click()`); await sleep(6000); }; // the confetti comes down
  const face = async (on) => { await run(`(document.getElementById('face-view').getAttribute('aria-pressed') === 'true') !== ${on} && document.getElementById('face-view').click()`); await sleep(2500); };
  const press = async (row, name, wait) => { await run(`[...document.querySelectorAll('#${row} button')].find((b) => b.textContent === '${name}').click()`); await sleep(wait); };
  const wide = [0, 0, W, H], near = [240, 60, 720, 450];
  const hair = async (style, colour) => { await choose('Hair style', style); await run(`(() => { const c = [...document.querySelectorAll('#spec-controls .spec-row')].find((r) => r.querySelector('span').textContent === 'Hair').querySelector('input'); c.value = '${colour}'; for (const t of ['input', 'change']) c.dispatchEvent(new Event(t, { bubbles: true })); })()`); };
  const clean = async (style) => { await dress('Looks', 'Me'); await hair(style, '#3b2417'); await dress('Party', 'Studio'); };
  await body('male'); await face(true); await press('moods', 'Happy', 2300); await shoot('home-photo', near, 480);
  await press('moods', 'Surprised', 1500); await dress('Party', 'Candy'); await face(true); await shoot('home-mirror', near, 480);
  await press('moods', 'Happy', 500); await dress('Party', 'Stage'); await face(false); await press('gestures', 'Wave', 1600); await shoot('home-speak', near, 480);
  await dress('Looks', 'Rockstar'); await press('gestures', 'Disco', 2600); await shoot('home-moves', near, 480);
  await dress('Looks', 'Beach'); await face(false); await shoot('home-places', wide, 480);
  await body('female'); await dress('Looks', 'Pop star'); await shoot('home-dress', near, 480);
  await clean('longwavy'); await press('moods', 'Happy', 500); await dress('Party', 'Café'); await face(true); await shoot('home-chat', near, 480); await face(false);
  await dress('Party', 'Festival'); await press('gestures', 'Dance', 2600); await shoot('home-record', near, 480);
  // the two together: the voices are never made, so they stand there
  for (const [name, place] of [['talk', 'Rooftop'], ['friends', 'Café'], ['rooms', 'Disco']]) {
    await dress('Party', place); await click('#talk-play'); await sleep(7000); await shoot(`home-${name}`, near, 480); await click('#talk-stop'); await sleep(800);
  }
  await body('male'); await hair('short', '#3b2417'); await dress('Looks', 'Hip-hop'); await click('#card-open'); await sleep(4000);
  fs.writeFileSync(new URL('home-card.webp', out), Buffer.from((await run("(() => { const from = document.querySelector('#share-card canvas'), c = Object.assign(document.createElement('canvas'), { width: 480, height: 300 }), h = from.width * 0.625; c.getContext('2d').drawImage(from, 0, from.height * 0.08, from.width, h, 0, 0, 480, 300); return c.toDataURL('image/webp', 0.82).split(',')[1]; })()")), 'base64')); console.log('home-card');
  await click('.card-close');
  await clean('short'); await click('#nav-present'); await sleep(5000); await shoot('home-present', wide, 480);
  await click('#drawer-close'); await sleep(1500); await click('#nav-world'); await sleep(12000); await shoot('home-world', wide, 480);
}
if (process.env.PICTURES === 'home') { await home(); await end(0); }
if (process.env.PICTURES === 'wear') { await clothes(); await end(0); }
for (const kind of ['male', 'female', 'styled', 'mannequin']) {
  await run(`document.getElementById('kind-${kind}').click()`);
  await ready();
  await run("(() => { const b = document.getElementById('face-view'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); })()");
  await sleep(900);
  await shoot(`kind-${kind}`, [84, 30, 432, 540], 176);
  if (kind === 'mannequin') continue;
  const first = await run("[...document.querySelectorAll('.picture-choices')][0].querySelector('[aria-pressed=true]').dataset.value");
  for (const style of await styles()) { await choose('Hair style', style); await sleep(700); await shoot(`hair-${kind}-${style}`, [75, 40, 450, 450], 132); }
  await choose('Hair style', first);
  if (kind === 'male') { for (const b of ['none', 'stubble', 'moustache', 'beard']) { await choose('Facial hair', b); await sleep(600); await shoot(`beard-${b}`, [150, 190, 300, 300], 132); } await choose('Facial hair', 'none'); }
}
await clothes();
end(0);
