// Renders the conversation scene (conversation-test.html) in headless Chrome: the man with the drawn test face and the woman taking turns
// with made-up silent lines, so where they stand, where they look and whose mouth moves can be checked without a screen.
//   node tools/render-conversation.mjs http://localhost:5190 shots
// Needs the `playwright` package and its Chromium, which .github/workflows/render-conversation.yml installs outside the project's dependencies.
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1320, height: 860 }, deviceScaleFactor: 1 });
const log = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { log.push(`${m.type()}: ${m.text()}`); console.log(`page ${m.type()}: ${m.text().slice(0, 400)}`); } });
page.on('pageerror', (e) => { log.push(`pageerror: ${e.message}`); console.log(`pageerror: ${e.message}`); });
await page.goto(`${base}/conversation-test.html`);
await page.waitForFunction(() => window.pairTest, null, { timeout: 180000 });
await page.addStyleTag({ content: '#bar { display: none !important; }' });
await page.evaluate(() => { const t = window.pairTest; t.pause(); t.male.setReducedMotion(true); t.female.setReducedMotion(true); window.dispatchEvent(new Event('resize')); });

// camera places: [x, y, z] of the camera and of the point it looks at
const VIEWS = {
  pair: null, // the stage's own view for two ('pair')
  three: [[1.9, 1.55, 2.3], [0, 1.3, 0]],
  top: [[0, 3.3, 1.2], [0, 1.45, 0]], // from above: which way the heads point
  'close-him': [[0.05, 1.7, 0.75], [-0.42, 1.66, 0]], // his face, from in front and a little to her side
  'close-her': [[-0.05, 1.62, 0.75], [0.42, 1.58, 0]], // hers, from his side
};
async function shoot(name, views) {
  for (const v of views) {
    await page.evaluate((p) => {
      const t = window.pairTest, s = t.stage;
      if (!p) s.setView('pair', { instant: true });
      else { s.camera.near = 0.02; s.camera.updateProjectionMatrix(); s.camera.position.set(...p[0]); s.controls.target.set(...p[1]); s.controls.update(); }
      t.draw();
    }, VIEWS[v]);
    await page.waitForTimeout(300);
    const file = `${out}/${name}-${v}.png`, t0 = Date.now();
    await page.locator('#stage').screenshot({ path: file, timeout: 180000 });
    console.log('saved', file, `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
}
const run = (s) => page.evaluate((s) => window.pairTest.run(s), s);
const state = () => page.evaluate(() => window.pairTest.line);
const lines = [];

await run(1.5); // before anyone speaks: they turn to each other
await shoot('0-ready', ['pair', 'top']);
await page.evaluate(() => window.pairTest.play());
await run(1.0); lines.push(`him: line ${await state()}`);
await shoot('1-him-talking', ['pair', 'three', 'top', 'close-him', 'close-her']);
await run(2.2 + 1.4); lines.push(`her: line ${await state()}`); // his 3.2 s line ends, hers is 1.4 s in
await shoot('2-her-talking', ['pair', 'three', 'top', 'close-him', 'close-her']);
await run(1.2 + 1.5); lines.push(`him again: line ${await state()}`);
await shoot('3-him-again', ['pair']);
fs.writeFileSync(`${out}/lines.txt`, lines.join('\n'));
fs.writeFileSync(`${out}/console.txt`, log.join('\n') || 'no errors or warnings');
console.log(lines.join('\n'));
console.log(log.length ? log.join('\n') : 'no console errors');
await browser.close();
