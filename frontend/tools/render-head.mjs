// Renders the 3D head test page (head-test.html, the drawn test head) in headless Chrome and saves screenshots, so the splat viewer
// can be checked without a computer with a screen or a graphics card. Used by .github/workflows/render-head.yml.
//   node tools/render-head.mjs http://localhost:5190 shots-head
// Needs the `playwright` package and its Chromium, which the workflow installs outside the project's own dependencies.
// Exits with an error when a picture comes out empty (no head drawn) or the page logs an error.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { syntheticHead } from '../src/heads/synthetic.js';
import { writeHead } from '../src/heads/format.js';

const [base = 'http://localhost:5190', out = 'shots-head'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });
const log = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
await page.goto(`${base}/head-test.html`);
await page.waitForFunction(() => window.headTest?.rig, null, { timeout: 120000 });
await page.addStyleTag({ content: '#fps, aside { display: none !important; } body { grid-template-columns: 1fr !important; }' });
await page.evaluate(() => { const t = window.headTest; t.pause(); t.avatar.setReducedMotion(true); window.dispatchEvent(new Event('resize')); });

const SHOTS = [
  ['front', 'Front', {}],
  ['three-quarter', 'Three-quarter', {}],
  ['side', 'Side', {}],
  ['back', 'Back', {}],
  ['close', 'Close', {}],
  ['jaw-open', 'Front', { open: 0.8 }],
  ['lips-round', 'Front', { open: 0.3, widthFactor: 0.68 }],
  ['lips-wide', 'Front', { open: 0.3, widthFactor: 1.18 }],
  ['blink', 'Close', { blink: 1 }],
];
const results = {};
let failed = false;
for (const [name, view, face] of SHOTS) {
  const r = await page.evaluate(([v, f]) => {
    const t = window.headTest;
    for (const k of Object.keys(t.manual)) delete t.manual[k];
    Object.assign(t.manual, f);
    t.setView(t.VIEWS[v]);
    for (let i = 0; i < 4; i++) t.step(1 / 30);
    const t0 = performance.now();
    t.draw();
    const ms = performance.now() - t0;
    return { coverage: t.coverage(), ms };
  }, [view, face]);
  await page.waitForTimeout(200);
  const file = `${out}/${name}.png`;
  await page.locator('#stage').screenshot({ path: file });
  results[name] = r;
  console.log('saved', file, JSON.stringify(r));
  if (!(r.coverage > 0.03)) { failed = true; console.error(`${name}: the head is missing from the picture (coverage ${r.coverage})`); }
}
// a few frames of the talk demo, as a strip
for (const t of [0.15, 0.4, 0.65, 0.9]) {
  await page.evaluate((time) => {
    const h = window.headTest;
    for (const k of Object.keys(h.manual)) delete h.manual[k];
    h.setView(h.VIEWS.Front);
    h.talkAt(time);
    h.step(1 / 30);
    h.draw();
  }, t);
  await page.waitForTimeout(150);
  await page.locator('#stage').screenshot({ path: `${out}/talk-${t.toFixed(2)}.png` });
}
const info = await page.evaluate(() => document.getElementById('info').textContent);

// The app itself: the 3D head panel lists a built head and shows it on the stage. The backend is not running here, so the two
// head routes are answered by this script (with the drawn test head); everything else the page asks the backend fails, as offline.
const app = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1 });
const appLog = [];
app.on('pageerror', (e) => appLog.push(`pageerror: ${e.message}`));
const headBytes = Buffer.from(writeHead({ ...syntheticHead({ splats: 60000 }), info: { angles: { jawOpen: 0.25, gazeYaw: 0.2, gazePitch: 0.2 },
  licence_note: 'Drawn test head (not a person).', source: { method: 'synthetic' } } }));
const listed = { id: 'a'.repeat(32), created_at: '2026-12-21T10:00:00+00:00', status: 'ready', capture: null,
  model: { splats: 60000, faces: 5888, vertices: 3008, shapes: [], method: 'synthetic', licence_note: 'Drawn test head (not a person).', size_mb: 2.9, report: {}, uploaded_at: '2026-12-21T10:00:00+00:00' },
  model_url: `/api/heads/${'a'.repeat(32)}/model` };
await app.route('**/api/heads', (r) => r.fulfill({ json: { heads: [listed] } }));
await app.route(`**/api/heads/${'a'.repeat(32)}/model`, (r) => r.fulfill({ body: headBytes, contentType: 'application/octet-stream' }));
await app.addInitScript(() => localStorage.setItem('studioWelcomed', 'yes')); // without the first-visit steps
await app.goto(`${base}/index.html`);
await app.click('#nav-me'); await app.click('#nav-avatar'); await app.click('#nav-photo'); // the head panel is in Photo
await app.click('#head-panel summary');
await app.waitForSelector('#head-list button');
await app.getByRole('button', { name: 'Show', exact: true }).click();
await app.waitForFunction(() => document.getElementById('head-status').dataset.kind === 'ok', null, { timeout: 60000 });
await app.waitForTimeout(1500);
await app.screenshot({ path: `${out}/app-head.png` });
const appStatus = await app.evaluate(() => document.getElementById('head-status').textContent);
console.log('app:', appStatus);
await app.getByRole('button', { name: 'Back to the body' }).click();
await app.waitForTimeout(1500);
await app.screenshot({ path: `${out}/app-back-to-body.png` });
if (appLog.length) { failed = true; console.error(appLog.join('\n')); }
log.push(...appLog);
fs.writeFileSync(`${out}/results.json`, JSON.stringify({ info, results, appStatus }, null, 2));
fs.writeFileSync(`${out}/console.txt`, log.join('\n') || 'no errors or warnings');
console.log(info);
console.log(log.length ? log.join('\n') : 'no console errors');
await browser.close();
if (failed || log.some((l) => l.startsWith('pageerror') || l.startsWith('error'))) process.exit(1);
