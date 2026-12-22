// Renders the realistic body in headless Chrome and saves screenshots, so its look can be checked without a computer with a screen
// (used by .github/workflows/render.yml). Only the drawn test faces are used: never a photo of a real person.
//   node tools/render-shots.mjs http://localhost:5190 shots
// Needs the `playwright` package and its Chromium, which the workflow installs outside the project's own dependencies.
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1 });
const log = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
await page.goto(`${base}/body-test.html`);
await page.waitForFunction(() => window.bodyTest, null, { timeout: 120000 });
await page.addStyleTag({ content: '#fps, aside { display: none !important; } body { grid-template-columns: 1fr !important; }' });
await page.evaluate(() => { window.bodyTest.pause(); window.bodyTest.avatar.setReducedMotion(true); window.dispatchEvent(new Event('resize')); });

// what hair.py reads from a photo of dark hair combed back with grey in it (the sample in test/hair.test.js; numbers only, no photo)
const COMBED = { line: [1.11, 1.15, 1.13, 0.98], outline: [1.15, 1.19, 1.2, null, 1.1, 1.22, 1.19], volume: 1, side: 1.15, low: 0.18, soft: 0.1, color: [21, 3.6, 5.7], light: 18.6, comb: [72, -37, -40, 12, null], contrast: 6.4 };
// the outline of a typical narrow face as the landmark model reads it (the sample in test/headfit.test.js; numbers only, no photo)
const OVAL = { rows: [-0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4], half: [1.01, 1.03, 1.04, 1.03, 1.01, 0.98, 0.93, 0.85, 0.72], chin: 1.81, top: 0.75 };
const FACES = { shipped: null, combed: { hair: COMBED }, test: { hard: false }, hard: { hard: true }, fitted: { hard: true, fit: OVAL }, round: { hard: true, fit: OVAL, baseline: { face_ratio: 0.86 } }, short: { hard: true, fit: { ...OVAL, chin: 1.55 } } }; // short: the same face read with a short chin // round: the same face measured as round (width / height 0.86) in the photo
const VIEWS = { front: 'Face front', three: 'Face three-quarter', side: 'Face side', body: 'Front', close: [0, 0.3], 'close-three': [35, 0.3], back: [150, 0.45] };
FACES.wavy = { hard: true, style: 'wavy' }; // a built-in style with long ribbons
Object.assign(VIEWS, { pores: [28, 0.17], 'hair-close': [65, 0.3, 0.07] }); // pores: the cheek and nose up close; hair-close: the side of the hair from above the ear
for (const [face, opts] of Object.entries(FACES)) {
  await page.evaluate((o) => {
    document.getElementById('face').checked = !!o && !o.hair;
    document.getElementById('hard').checked = !!o?.hard;
    const t = window.bodyTest;
    t.fit = o?.fit ?? null;
    t.baseline = o?.baseline ?? null;
    t.rig.setPhotoHair?.(o?.hair ?? null);
    t.look();
    if (o?.hair || o?.style) t.rig.applySpec({ skin_tone: document.getElementById('skin').value, hair_style: o.style ?? 'photo', hair_color: '#2b211c' });
  }, opts);
  for (const [name, view] of Object.entries(VIEWS)) {
    if (['body', 'back', 'close-three'].includes(name) && !['shipped', 'combed'].includes(face)) continue;
    if (['fitted', 'round', 'short'].includes(face) && !['front', 'three', 'side', 'close'].includes(name)) continue;
    if (face === 'combed' && ['close', 'body'].includes(name)) continue;
    if (name === 'pores' && !['shipped', 'hard'].includes(face)) continue;
    if (name === 'hair-close' && !['shipped', 'combed', 'wavy'].includes(face)) continue;
    if (face === 'wavy' && !['three', 'hair-close', 'back'].includes(name)) continue;
    for (const side of name === 'side' ? [1, -1] : [1]) {
      await page.evaluate(([v, s]) => {
        const t = window.bodyTest;
        if (Array.isArray(v)) { // a closer look: [azimuth in degrees, distance in metres] around the middle of the face
          const [az, d, up = 0] = v, a = az * s * Math.PI / 180, c = t.stage.camera, o = t.stage.controls; // up: metres higher, for the hair
          c.near = 0.01; c.updateProjectionMatrix();
          o.target.set(0, 1.665 + up, 0.06 - up / 2); c.position.set(d * Math.sin(a), 1.675 + 1.5 * up, 0.06 - up / 2 + d * Math.cos(a)); o.update();
        } else { const [az, close] = t.VIEWS[v]; t.setView([az * s, close]); }
        for (let i = 0; i < 6; i++) t.step(1 / 30);
        t.draw();
      }, [view, side]);
      await page.waitForTimeout(300);
      const file = `${out}/${face}-${name}${side < 0 ? '-other' : ''}.png`;
      await page.locator('#stage').screenshot({ path: file });
      console.log('saved', file);
    }
  }
}
fs.writeFileSync(`${out}/console.txt`, log.join('\n') || 'no errors or warnings');
console.log(log.length ? log.join('\n') : 'no console errors');
await browser.close();
