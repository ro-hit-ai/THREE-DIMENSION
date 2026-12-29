// Pictures of the screens people see first, the same each time, for a before and after (used by .github/workflows/render-screens.yml):
// Home, the World (and one of its years), Magic Mirror before and with the camera, and the story card. A desktop window and a phone-sized one.
// Rendered faces only, Chrome's fake camera; no real person. node tools/render-screens.mjs http://localhost:5190 screens
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'screens'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], log = [];
const watch = (page, label) => { page.on('pageerror', (e) => log.push(`${label} pageerror: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('502') && !m.text().includes('Failed to load resource')) log.push(`${label}: ${m.text()}`); }); };
const shot = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`), timeout: 120000 }).catch((e) => log.push(`no picture ${name}: ${e.message.split('\n')[0]}`));
const OPEN = { waitUntil: 'domcontentloaded', timeout: 180000 }; // a slow software-drawn runner can take more than the usual 30 s to load a page, so wait for the page itself and longer
const SIZES = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };

// a short video of a rendered face, for the camera
const maker = await chromium.launch({ args: ARGS }), mp = await maker.newPage({ viewport: { width: 1140, height: 1000 } });
await mp.goto(`${base}/tryon-test.html`); await mp.waitForFunction(() => window.tryonTest?.ready || window.tryonTest?.error, null, { timeout: 240000 });
const parts = []; let w = 0, h = 0;
for (let i = 0; i < 90; i++) { const f = await mp.evaluate(() => window.tryonTest.frame('male', 15, { still: false, noise: 2 })); w = f.w; h = f.h; parts.push(Buffer.from('FRAME\n'), Buffer.from(f.yuv, 'base64')); }
const video = path.resolve(out, 'camera.y4m'); fs.writeFileSync(video, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F15:1 Ip A1:1 C420jpeg\n`), ...parts])); await maker.close();

const browser = await chromium.launch({ args: [...ARGS, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] });
for (const [size, o] of Object.entries(SIZES)) {
  const ctx = await browser.newContext({ ...o, permissions: ['camera'] }), page = await ctx.newPage(); watch(page, size);
  await page.addInitScript(() => localStorage.setItem('studioWelcomed', 'yes'));
  // Home
  await page.goto(`${base}/index.html`, OPEN); await page.waitForSelector('#nav-world', { timeout: 120000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('#still:not(.gone)'), null, { timeout: 180000 }).catch(() => {}); await page.waitForTimeout(5000);
  await shot(page, `${size}-1-home`);
  // the World, and its year card
  await page.click('#nav-world').catch(() => {}); await page.waitForFunction(() => document.body.classList.contains('in-world'), null, { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(6000);
  await shot(page, `${size}-2-world`);
  await page.click('#world .world-years-open').catch(() => {}); await page.click('#world .world-years-pick [data-year="2010"]').catch(() => {}); await page.waitForTimeout(3000);
  await shot(page, `${size}-3-world-2010`);
  await page.click('#world .world-years-pick [data-year=""]').catch(() => {}); await page.click('#world .world-years-head .world-x').catch(() => {});
  // the story card
  await page.evaluate(() => document.dispatchEvent(new Event('open-story'))); await page.waitForSelector('#story .story-pick', { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(3000);
  await shot(page, `${size}-4-story`);
  // Magic Mirror: before the camera, then with it
  await page.goto(`${base}/magic-mirror.html`, OPEN); await page.waitForSelector('#mm-cards .card img', { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(1500);
  await shot(page, `${size}-5-mirror-start`);
  await page.click('#mm-start').catch(() => {}); await page.waitForFunction(() => document.body.dataset.state === 'following', null, { timeout: 180000 }).catch(() => {}); await page.waitForTimeout(4000);
  await shot(page, `${size}-6-mirror-glasses`);
  await page.click('#mm-tabs [data-kind="earrings"]').catch(() => {}); await page.click('#mm-cards .card[data-id="mira-emerald"]').catch(() => {}); await page.waitForTimeout(3000);
  await shot(page, `${size}-7-mirror-earrings`);
  await ctx.close();
}
await browser.close(); fs.rmSync(video, { force: true });
fs.writeFileSync(path.join(out, 'log.txt'), log.join('\n') || 'no errors');
console.log(log.join('\n') || 'no errors');
