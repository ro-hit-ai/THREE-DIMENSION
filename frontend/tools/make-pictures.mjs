// Makes the pictures of the characters, hair styles and beards in public/ui from the avatars themselves (src/ui/pictures.js shows them).
// Run it again after the avatars or the studio light change:  node tools/make-pictures.mjs http://localhost:5173/ [chrome] [more flags for it]
// On Linux without a screen Chrome may need --use-angle=gl-egl to have 3D graphics.
// PICTURES=wear in front makes only the clothes, PICTURES=look only the realistic and the stylized look, PICTURES=outfits the ready-made looks of Dress up,
// PICTURES=faces the ready faces and the builds, PICTURES=hair the characters, hair and beards; KIND=male or KIND=female: clothes and outfits on that body only, FROM=12 from the 13th on, NAMES=Office,Linen only these.
// It drives Google Chrome directly (no packages), with a fresh profile, so nothing of yours is in the pictures.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEMALE_HAIR } from '../src/avatar/spec.js';
import { LOOKS, WARDROBE } from '../src/avatar/wardrobe.js';

const [, , url = 'http://localhost:5173/', chrome = 'google-chrome', ...flags] = process.argv;
const out = new URL('../public/ui/', import.meta.url), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
fs.mkdirSync(out, { recursive: true });
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--ignore-gpu-blocklist', ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const end = async (code) => { browser.kill(); await sleep(700); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); };
setTimeout(() => { console.error('took too long'); end(1); }, 240000);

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
await send('Page.navigate', { url });
const ready = async () => { for (let i = 0; i < 200; i++) { if (await run("document.readyState === 'complete' && !!document.querySelector('.picture-choices') && !document.getElementById('spec-status').textContent.includes('Loading')")) return sleep(1500); await sleep(200); } throw new Error('the avatar did not load'); };
await ready();
await run("document.getElementById('nav-avatar').click()"); // off the home screen, which has a place of its own behind the avatar
await run("document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > :not(#stage) { visibility: hidden !important; } #stage { inset: 0 !important; } #living { display: none; }' }))");
/** clip: [x, y, w, h] of the 600 x 600 stage; width: of the picture. */
async function shoot(name, [x, y, width, height], to) {
  const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 82, clip: { x, y, width, height, scale: to / width } });
  fs.writeFileSync(new URL(`${name}.webp`, out), Buffer.from(result.data, 'base64'));
  console.log(name);
}
const choose = (label, value) => run(`(() => { const c = [...document.querySelectorAll('#spec-controls .spec-row')].find((r) => r.querySelector('span').textContent === '${label}').querySelector('select'); c.value = '${value}'; for (const t of ['input', 'change']) c.dispatchEvent(new Event(t, { bubbles: true })); })()`);
const styles = (of = 'Hair style') => run("[...document.querySelector('.picture-choices[aria-label=\"" + of + "\"]').children].map((b) => b.dataset.value).filter((v) => v !== 'photo')");

// clothes, on the man and on the woman: what is worn over the shirt, and trousers or a skirt
async function clothes() {
  for (const kind of ['male', 'female'].filter((k) => (process.env.KIND ?? k) === k)) {
    await run(`document.getElementById('kind-${kind}').click()`);
    await ready();
    await run("document.getElementById('dress-panel').hidden && document.getElementById('dress-toggle').click(); [...document.querySelectorAll('.dress-tab')].find((b) => b.title === 'Clothes').click()");
    await sleep(900);
    for (const [what, label, clip] of [['layer', 'layer', [198, 96, 204, 204]], ['bottom', 'bottom', [165, 265, 270, 270]]]) {
      const tiles = await run(`[...document.querySelectorAll('.dress-grid[aria-label="${label}"] button')].map((b) => b.title)`), values = WARDROBE[what].map(([v]) => v);
      for (let i = 0; i < values.length; i++) { await run(`document.querySelectorAll('.dress-grid[aria-label="${label}"] button')[${i}].click()`); await sleep(what === 'layer' ? 3000 : 600); await shoot(`wear-${kind}-${what}-${values[i]}`, clip, 132); }
      if (tiles.length !== values.length) throw new Error(`${label}: ${tiles.length} tiles for ${values.length} choices`);
      await run(`document.querySelectorAll('.dress-grid[aria-label="${label}"] button')[0].click()`);
    }
  }
}
// the ready-made looks, head to knee
async function outfits() {
  for (const kind of ['male', 'female'].filter((k) => (process.env.KIND ?? k) === k)) {
    await run(`document.getElementById('kind-${kind}').click()`);
    await ready();
    await run("document.getElementById('dress-panel').hidden && document.getElementById('dress-toggle').click()");
    const only = process.env.NAMES?.split(',');
    for (let i = Number(process.env.FROM ?? 0); i < LOOKS.length; i++) {
      if (only && !only.includes(LOOKS[i].name)) continue;
      await run("[...document.querySelectorAll('.dress-tab')].find((b) => b.title === 'Looks').click()");
      await run(`document.querySelectorAll('.dress-looks button')[${i}].click()`);
      await sleep(2600);
      await shoot(`outfit-${kind}-${LOOKS[i].name.toLowerCase().replace(/[^a-z]+/g, '')}`, [165, 30, 270, 360], 150);
    }
  }
}
// the ready faces, each with the skin and hair it starts with
async function faces() {
  for (const kind of ['male', 'female'].filter((k) => (process.env.KIND ?? k) === k)) {
    await run(`document.getElementById('kind-${kind}').click()`);
    await ready();
    await run("(() => { const b = document.getElementById('face-view'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); })()");
    const first = await run("document.querySelector('.picture-choices[aria-label=\"Ready face\"] [aria-pressed=true]').dataset.value");
    for (const id of await styles('Ready face')) {
      await choose('Ready face', id);
      await sleep(1500); await shoot(`face-${id || `classic-${kind}`}`, [75, 40, 450, 450], 180);
    }
    await choose('Ready face', first);
    await run("document.getElementById('face-view').click()"); await sleep(1500);
    for (const shape of await styles('Build')) { await choose('Build', shape); await sleep(900); await shoot(`shape-${kind}-${shape}`, [125, 72, 350, 350], 180); }
    await choose('Build', 'standard');
  }
}
if (process.env.PICTURES === 'faces') { await faces(); await end(0); }
if (process.env.PICTURES === 'outfits') { await outfits(); await end(0); }
// the same face in both looks, for the choice in Character
async function looks() {
  for (const kind of ['male', 'female']) {
    await run(`document.getElementById('kind-${kind}').click()`);
    await ready();
    await run("(() => { const b = document.getElementById('face-view'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); })()");
    for (const look of ['stylized', 'realistic']) { await run(`document.getElementById('drawing-${look}').click()`); await sleep(1200); await shoot(`look-${kind}-${look}`, [100, 90, 400, 260], 288); }
  }
}
if (process.env.PICTURES === 'look') { await looks(); await end(0); }
if (process.env.PICTURES === 'wear') { await clothes(); await end(0); }
for (const kind of ['male', 'female'].filter((k) => (process.env.KIND ?? k) === k)) {
  await run(`document.getElementById('kind-${kind}').click()`);
  await ready();
  if (kind === 'female') { await run(`(() => { const c = [...document.querySelectorAll('#spec-controls .spec-row')].find((r) => r.querySelector('span').textContent === 'Hair').querySelector('input[type=color]'); c.value = '${FEMALE_HAIR}'; for (const t of ['input', 'change']) c.dispatchEvent(new Event(t, { bubbles: true })); })()`); await sleep(500); } // her own colour, not the one he had
  await run("(() => { const b = document.getElementById('face-view'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); })()");
  await sleep(900);
  await shoot(`kind-${kind}`, [84, 30, 432, 540], 176);
  const first = await run("document.querySelector('.picture-choices[aria-label=\"Hair style\"] [aria-pressed=true]').dataset.value");
  for (const style of await styles()) { await choose('Hair style', style); await sleep(700); await shoot(`hair-${kind}-${style}`, [75, 40, 450, 450], 132); }
  await choose('Hair style', first);
  if (kind === 'male') { for (const b of ['none', 'stubble', 'moustache', 'beard']) { await choose('Facial hair', b); await sleep(600); await shoot(`beard-${b}`, [150, 190, 300, 300], 132); } await choose('Facial hair', 'none'); }
}
if (process.env.PICTURES === 'hair') await end(0);
await faces();
await clothes();
await looks();
await outfits();
end(0);
