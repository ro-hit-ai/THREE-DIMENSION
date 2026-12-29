// Pictures and checks of the car's driver's view and its big screen (car-test.html), in headless Chrome with software drawing (used by
// .github/workflows/render-car.yml). No room server and no real person: the Male drives the World's own car on the streets.
//   node tools/render-car.mjs http://localhost:5190 car-shots
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'car-shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'], checks = [], log = [];
const check = (what, ok, detail) => { checks.push(`${ok ? 'PASS' : 'FAIL'}  ${what}  [${detail}]`); console.log(checks.at(-1)); };
const browser = await chromium.launch({ args: ARGS });
for (const [size, o] of Object.entries({ desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } })) {
  const page = await (await browser.newContext(o)).newPage();
  page.on('pageerror', (e) => log.push(`${size} pageerror: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') log.push(`${size} error: ${m.text()}`); });
  await page.goto(`${base}/car-test.html`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.carTest?.ready || window.carTest?.error, null, { timeout: 240000 }).catch(() => {});
  const err = await page.evaluate(() => window.carTest?.error ?? null); check(`${size}: the car test page starts`, !err && await page.evaluate(() => !!window.carTest?.ready), err ?? 'ready');
  if (err) continue;
  const shot = (name) => page.screenshot({ path: path.join(out, `${size}-${name}.png`), timeout: 120000 }).catch((e) => log.push(`no picture ${name}: ${e.message.split('\n')[0]}`));
  await page.waitForTimeout(8000); await shot('1-behind');
  await page.evaluate(() => window.carTest.look(true)); await page.waitForTimeout(3000); await shot('2-driver-screen-off');
  const front = await page.evaluate(() => window.carTest.state);
  check(`${size}: the driver's view is from the driver's seat, inside the car`, front.front && front.camera[1] > 0.8 && front.camera[1] < 1.6 && Math.hypot(front.camera[0], front.camera[2]) < 0.4, JSON.stringify(front.camera.map((v) => +v.toFixed(2))));
  check(`${size}: the whole big screen is in the picture, all four corners`, front.corners?.length === 4 && front.corners.flat().every((v) => Math.abs(v) <= 0.98), JSON.stringify(front.corners?.map((c) => c.map((v) => +v.toFixed(2)))));
  for (const [i, k] of [[3, 'map'], [4, 'sea'], [5, 'beat']]) { await page.evaluate((s) => window.carTest.show(s), k); await page.waitForTimeout(2500); await shot(`${i}-driver-${k}`); }
  const shown = await page.evaluate(() => window.carTest.state); check(`${size}: the screen shows what is chosen`, shown.show === 'beat' && shown.screenOn, JSON.stringify(shown));
  await page.evaluate(() => window.carTest.video()); const t0 = Date.now();
  await page.waitForFunction(() => window.carTest.state.videoLight > 20, null, { timeout: 45000, polling: 500 }).catch(() => {}); // software drawing is slow: the first pictures can take a while
  log.push(`${size}: the video's first pictures after ${((Date.now() - t0) / 1000).toFixed(1)} s`); await page.waitForTimeout(1500); await shot('6-driver-video');
  const v = await page.evaluate(() => window.carTest.state); check(`${size}: a video from the device plays on the screen, its pictures coming`, v.show === 'video' && v.video === 'A test video' && v.screenOn && v.videoLight > 20 && v.playing?.time > 0, JSON.stringify(v));
  await page.evaluate(() => { window.carTest.show(null); window.carTest.look(false); }); await page.waitForTimeout(2500); await shot('7-behind-again');
  const back = await page.evaluate(() => window.carTest.state); check(`${size}: back behind the car, and the screen off`, !back.front && !back.screenOn && Math.hypot(back.camera[0], back.camera[2]) > 2, JSON.stringify(back));
}
await browser.close();
fs.writeFileSync(path.join(out, 'checks.txt'), `${checks.join('\n')}\n\n${log.slice(0, 40).join('\n')}\n`);
if (checks.some((c) => c.startsWith('FAIL'))) process.exitCode = 1;
