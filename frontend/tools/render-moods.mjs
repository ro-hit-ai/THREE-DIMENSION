// Renders each mood and reaction (src/avatar/moods.js) on both realistic bodies in headless Chrome, so the faces can be checked without a
// computer with a screen (used by .github/workflows/render-moods.yml). Drawn test faces only: never a photo of a real person.
//   node tools/render-moods.mjs http://localhost:5190 shots
// Needs the `playwright` package and its Chromium, which the workflow installs outside the project's own dependencies.
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 1 });
const log = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { log.push(`${m.type()}: ${m.text()}`); console.log(`page ${m.type()}: ${m.text().slice(0, 400)}`); } });
page.on('pageerror', (e) => { log.push(`pageerror: ${e.message}`); console.log(`pageerror: ${e.message}`); });

const FACES = [['neutral', 0], ['happy', 0], ['surprised', 0], ['angry', 0], ['thinking', 0], ['laugh', 0.567]]; // laugh: a picture on a "ha"
// the gesture that goes with each, part way through (seconds), seen whole
const BODY = [['happy', 'mood_happy', 0.55], ['surprised', 'mood_surprised', 0.45], ['angry', 'mood_angry', 0.5], ['thinking', 'think', 1.6], ['laugh', 'laugh', 0.567], ['wave', 'wave', 1.25]];

async function open(body) {
  await page.goto(`${base}/body-test.html${body === 'female' ? '?body=female' : ''}`);
  await page.waitForFunction(() => window.bodyTest, null, { timeout: 120000 });
  await page.addStyleTag({ content: '#fps, aside { display: none !important; } body { grid-template-columns: 1fr !important; }' });
  await page.evaluate(() => {
    const t = window.bodyTest, own = t.rig.setExpression;
    t.pause(); t.avatar.setReducedMotion(false);
    t.rig.setExpression = (e) => own({ ...e, blink: 0 }); // no random blink in a picture
    window.dispatchEvent(new Event('resize'));
  });
}
async function shot(file) {
  await page.waitForTimeout(250);
  await page.locator('#stage').screenshot({ path: `${out}/${file}.png`, timeout: 180000 });
  console.log('saved', file);
}
/** Back to no mood and no gesture, then the mood (or the reaction played to `at` seconds). */
async function pose(name, at, gesture) {
  await page.evaluate(([name, at, gesture]) => {
    const t = window.bodyTest, a = t.avatar;
    a.setMood(null, { gesture: false });
    for (let i = 0; i < 150; i++) t.step(1 / 30); // everything played out and blended away
    if (gesture) { if (name in { happy: 1, surprised: 1, angry: 1, thinking: 1 }) a.setMood(name, { gesture: false }); a.play(gesture); for (let i = 0; i < Math.round(at * 30); i++) t.step(1 / 30); }
    else if (name === 'laugh') { a.play('laugh'); for (let i = 0; i < Math.round(at * 30); i++) t.step(1 / 30); }
    else { a.setMood(name === 'neutral' ? null : name, { gesture: false }); for (let i = 0; i < 30; i++) t.step(1 / 30); }
  }, [name, at, gesture]);
}
async function camera(body, view) {
  await page.evaluate((view) => { // the face up close: [azimuth in degrees, distance in metres] around a point just below and behind the eyes, wherever the posture put the head
    const t = window.bodyTest, cam = t.stage.camera, ctl = t.stage.controls;
    if (view === 'body') t.setView(t.VIEWS.Front);
    else {
      const [az, d] = view, a = az * Math.PI / 180, sk = t.rig.parts.head.skeleton;
      t.stage.scene.updateMatrixWorld(true);
      const l = sk.getBoneByName('Bip01_LEye').getWorldPosition(cam.position.clone()), r = sk.getBoneByName('Bip01_REye').getWorldPosition(cam.position.clone());
      const c = l.add(r).multiplyScalar(0.5);
      cam.near = 0.01; cam.updateProjectionMatrix(); ctl.target.set(c.x, c.y - 0.02, c.z - 0.035); cam.position.set(c.x + d * Math.sin(a), c.y - 0.01, c.z - 0.035 + d * Math.cos(a)); ctl.update();
    }
    t.draw();
  }, view);
}

for (const body of ['male', 'female']) {
  await open(body);
  for (const photo of [false, true]) { // their own face, and the drawn test face as the photo face
    await page.evaluate(([photo, female]) => {
      document.getElementById('face').checked = photo; document.getElementById('woman').checked = photo && female; document.getElementById('hard').checked = false;
      window.bodyTest.look();
    }, [photo, body === 'female']);
    for (const [name, at] of FACES) {
      if (photo && name === 'thinking') continue;
      await pose(name, at, null);
      for (const [view, v] of photo ? [['front', [0, 0.32]]] : [['front', [0, 0.32]], ['three', [35, 0.34]]]) {
        await camera(body, v);
        await shot(`${body}${photo ? '-photo' : ''}-${name}-${view}`);
      }
    }
  }
  await page.evaluate(() => { document.getElementById('face').checked = false; window.bodyTest.look(); });
  for (const [name, gesture, at] of BODY) {
    await pose(name, at, gesture);
    await camera(body, 'body');
    await shot(`${body}-body-${name}`);
  }
}
fs.writeFileSync(`${out}/console.txt`, log.join('\n') || 'no errors or warnings');
console.log(log.length ? log.join('\n') : 'no console errors');
await browser.close();
