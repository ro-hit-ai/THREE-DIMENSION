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

const FACES = { shipped: null, test: { hard: false }, hard: { hard: true } };
const VIEWS = { front: 'Face front', three: 'Face three-quarter', side: 'Face side', body: 'Front' };
for (const [face, opts] of Object.entries(FACES)) {
  await page.evaluate((o) => {
    document.getElementById('face').checked = !!o;
    document.getElementById('hard').checked = !!o?.hard;
    window.bodyTest.look();
  }, opts);
  for (const [name, view] of Object.entries(VIEWS)) {
    if (name === 'body' && face !== 'shipped') continue;
    for (const side of name === 'side' ? [1, -1] : [1]) {
      await page.evaluate(([v, s]) => {
        const t = window.bodyTest, [az, close] = t.VIEWS[v];
        t.setView([az * s, close]);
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
