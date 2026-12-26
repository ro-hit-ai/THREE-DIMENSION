// Checks mirror mode end to end in headless Chrome (used by .github/workflows/render-mirror.yml). No real person's face and no real camera:
//  1. mirror-test.html: a rendered face (the Male body's own shipped face) takes known poses; the real face tracker reads its picture and drives a
//     Male and a Character > Female avatar. Screenshots of each pose, the numbers in results.json, and checks of every direction and side.
//  2. The app itself (index.html), with Chrome's fake camera playing a short video made of those rendered pictures: press "Mirror me", see it follow.
// Both pages may only load from this server: any request elsewhere fails the check (the tracker must not phone home).
//   node tools/render-mirror.mjs http://localhost:5190 mirror-shots
// Needs the `playwright` package and its Chromium, which the workflow installs outside the project's own dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'mirror-shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const origin = new URL(base).origin;
const outside = [], log = [];
function watch(page, label) {
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(`${label}: ${u}`); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { log.push(`${label} ${m.type()}: ${m.text()}`); console.log(`${label} ${m.type()}: ${m.text().slice(0, 300)}`); } });
  page.on('pageerror', (e) => { log.push(`${label} pageerror: ${e.message}`); console.log(`${label} pageerror: ${e.message}`); });
}

// ---- 1. the rendered face, tracked ----
const browser = await chromium.launch({ args: ARGS });
const page = await browser.newPage({ viewport: { width: 1590, height: 470 }, deviceScaleFactor: 1 });
watch(page, 'test page');
await page.goto(`${base}/mirror-test.html`);
await page.waitForFunction(() => window.mirrorTest?.ready || window.mirrorTest?.error, null, { timeout: 240000 });
const err = await page.evaluate(() => window.mirrorTest.error ?? null);
if (err) { console.error(err); process.exit(1); }
console.log('tracker delegate:', await page.evaluate(() => window.mirrorTest.delegate));
await page.exposeFunction('shot', async (name) => { await page.screenshot({ path: path.join(out, `pose-${name}.png`) }); });
const results = await page.evaluate(() => window.mirrorTest.run((name) => window.shot(name)));
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));

// the fake webcam's video: the rendered face at rest, turning, blinking, smiling and opening its mouth (320 x 240, 15 frames a second, y4m)
const SCRIPT = [['rest', 22], ['turn-own-left', 14], ['rest', 8], ['blink', 4], ['rest', 8], ['smile', 12], ['mouth-open', 12], ['rest', 10]];
const frames = [];
for (const [pose, n] of SCRIPT) for (let i = 0; i < n; i++) frames.push(Buffer.from(await page.evaluate(([p]) => window.mirrorTest.frameRGBA(p, 1), [pose]), 'base64'));
await browser.close();
const W = 320, H = 240, video = [Buffer.from(`YUV4MPEG2 W${W} H${H} F15:1 Ip A1:1 C420jpeg\n`)];
for (const rgba of frames) {
  const y = Buffer.alloc(W * H), u = Buffer.alloc(W * H / 4), v = Buffer.alloc(W * H / 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = 4 * (j * W + i); y[j * W + i] = Math.round(0.299 * rgba[k] + 0.587 * rgba[k + 1] + 0.114 * rgba[k + 2]); }
  for (let j = 0; j < H / 2; j++) for (let i = 0; i < W / 2; i++) {
    let r = 0, g = 0, b = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = 4 * ((2 * j + dy) * W + 2 * i + dx); r += rgba[k]; g += rgba[k + 1]; b += rgba[k + 2]; }
    r /= 4; g /= 4; b /= 4;
    u[j * W / 2 + i] = Math.max(0, Math.min(255, Math.round(128 - 0.168736 * r - 0.331264 * g + 0.5 * b)));
    v[j * W / 2 + i] = Math.max(0, Math.min(255, Math.round(128 + 0.5 * r - 0.418688 * g - 0.081312 * b)));
  }
  video.push(Buffer.from('FRAME\n'), y, u, v);
}
const y4m = path.resolve(out, 'fake-webcam.y4m');
fs.writeFileSync(y4m, Buffer.concat(video));

// ---- 2. the app, with the fake webcam ----
const app = await chromium.launch({ args: [...ARGS, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
const ctx = await app.newContext({ viewport: { width: 1320, height: 860 }, deviceScaleFactor: 1, permissions: ['camera'] });
const appPage = await ctx.newPage();
watch(appPage, 'app');
await appPage.addInitScript(() => localStorage.setItem('studioWelcomed', 'yes')); // without the first-visit steps
await appPage.goto(`${base}/index.html`);
await appPage.waitForSelector('#mirror-toggle', { state: 'attached', timeout: 120000 });
await appPage.waitForFunction(() => !document.getElementById('spec-status')?.textContent.includes('Loading'), null, { timeout: 180000 }).catch(() => {});
await appPage.waitForTimeout(3000);
await appPage.click('#nav-me'); await appPage.click('#nav-avatar'); await appPage.click('#nav-moves'); // mirror mode is in the Moves panel
await appPage.click('#mirror-toggle');
const appStates = [];
for (let i = 0; i < 40; i++) {
  await appPage.waitForTimeout(1000);
  const st = await appPage.evaluate(() => document.getElementById('mirror-status')?.dataset.state ?? null);
  appStates.push(st);
  if (i === 6 || i === 12) await appPage.screenshot({ path: path.join(out, `app-mirror-${i}s.png`) });
  if (i >= 12 && st === 'following') break;
}
await appPage.screenshot({ path: path.join(out, 'app-mirror.png') });
await appPage.click('#mirror-toggle');
await appPage.waitForTimeout(800);
const afterStop = await appPage.evaluate(() => ({ state: document.getElementById('mirror-status').dataset.state, pressed: document.getElementById('mirror-toggle').getAttribute('aria-pressed'), video: !!document.getElementById('mirror-video').srcObject }));
await appPage.screenshot({ path: path.join(out, 'app-stopped.png') });
await app.close();

// ---- the checks ----
const by = Object.fromEntries(results.map((r) => [r.pose, r]));
const checks = [];
const check = (what, ok, detail) => checks.push({ what, ok: !!ok, detail });
const f = (n) => (n == null ? 'null' : n.toFixed(2));
for (const r of results) check(`${r.pose}: a face was found`, r.foundShare >= 0.8, `found in ${(100 * r.foundShare).toFixed(0)}% of the frames read`);
const rest = by.rest.same;
check('at rest the head is straight', Math.max(Math.abs(rest.head.yaw), Math.abs(rest.head.pitch), Math.abs(rest.head.roll)) < 0.08, JSON.stringify(rest.head));
check('at rest the eyes are open and the mouth closed', rest.face.eyeBlinkLeft < 0.25 && rest.face.eyeBlinkRight < 0.25 && rest.face.jawOpen < 0.2, `blink ${f(rest.face.eyeBlinkLeft)} ${f(rest.face.eyeBlinkRight)}, jaw ${f(rest.face.jawOpen)}`);
check('a turn to its own left is copied to the same side', by['turn-own-left'].same.head.yaw > 0.2, `yaw ${f(by['turn-own-left'].same.head.yaw)} (posed 0.40)`);
check('in a mirror that turn goes to the avatar\'s right', by['turn-own-left'].mirrored.head.yaw < -0.2, `yaw ${f(by['turn-own-left'].mirrored.head.yaw)}`);
check('a turn to its own right is copied', by['turn-own-right'].same.head.yaw < -0.2, `yaw ${f(by['turn-own-right'].same.head.yaw)} (posed -0.40)`);
check('looking down is copied', by['look-down'].same.head.pitch > 0.12, `pitch ${f(by['look-down'].same.head.pitch)} (posed 0.30)`);
check('looking up is copied', by['look-up'].same.head.pitch < -0.12, `pitch ${f(by['look-up'].same.head.pitch)} (posed -0.30)`);
check('a head tilt is copied', by.tilt.same.head.roll > 0.12, `roll ${f(by.tilt.same.head.roll)} (posed 0.30)`);
check('in a mirror the tilt goes the other way', by.tilt.mirrored.head.roll < -0.12, `roll ${f(by.tilt.mirrored.head.roll)}`);
check('a blink closes both eyes', by.blink.same.face.eyeBlinkLeft > 0.6 && by.blink.same.face.eyeBlinkRight > 0.6, `${f(by.blink.same.face.eyeBlinkLeft)} ${f(by.blink.same.face.eyeBlinkRight)}`);
const wink = by['wink-morph-left'];
check('a wink is read on the right eye (tracker sides match the rig, TRACKER_LEFT_IS_OWN_LEFT)', wink.tracked.eyeBlinkLeft > wink.tracked.eyeBlinkRight + 0.08 && wink.same.face.eyeBlinkLeft - wink.same.face.eyeBlinkRight > 0.1, `left ${f(wink.same.face.eyeBlinkLeft)}, right ${f(wink.same.face.eyeBlinkRight)}; tracker read left ${f(wink.tracked.eyeBlinkLeft)}, right ${f(wink.tracked.eyeBlinkRight)}`);
check('in a mirror the wink is on the other eye', wink.mirrored.face.eyeBlinkRight - wink.mirrored.face.eyeBlinkLeft > 0.1, `left ${f(wink.mirrored.face.eyeBlinkLeft)}, right ${f(wink.mirrored.face.eyeBlinkRight)}`);
check('a smile is copied', (by.smile.same.face.mouthSmileLeft + by.smile.same.face.mouthSmileRight) / 2 > 0.35, `${f(by.smile.same.face.mouthSmileLeft)} ${f(by.smile.same.face.mouthSmileRight)}`);
const half = by['smile-morph-left'].same.face;
check('a smile on one side stays on that side', half.mouthSmileLeft > half.mouthSmileRight + 0.05, `left ${f(half.mouthSmileLeft)}, right ${f(half.mouthSmileRight)}`);
check('an open mouth is copied', by['mouth-open'].same.face.jawOpen > 0.4, `jaw ${f(by['mouth-open'].same.face.jawOpen)}`);
// the rendered face's own kiss shape is too slight for the tracker to see (it reads 0): reported, not checked
const note = [`kiss (not checked: the rendered face's pucker is too slight to read): tracker pucker ${f(by.kiss.tracked.mouthPucker)}, funnel ${f(by.kiss.tracked.mouthFunnel)}, width ${f(by.kiss.same.widthFactor)}`];
check('the app\'s Mirror me starts the camera and follows the face', appStates.includes('following'), appStates.join(' '));
check('Stop mirror turns the camera off', afterStop.pressed === 'false' && !afterStop.video && afterStop.state === 'idle', JSON.stringify(afterStop));
check('nothing is loaded from outside this computer', outside.length === 0, outside.slice(0, 10).join(' | ') || 'none');

const lines = [...checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'}  ${c.what}  [${c.detail}]`), ...note];
lines.push('', 'Per pose (same side, not mirrored): head yaw/pitch/roll; tracker blink L/R, jaw, smile L/R', ...results.map((r) => `${r.pose.padEnd(18)} ${f(r.same.head.yaw)} ${f(r.same.head.pitch)} ${f(r.same.head.roll)} | ${f(r.tracked.eyeBlinkLeft)} ${f(r.tracked.eyeBlinkRight)} ${f(r.tracked.jawOpen)} ${f(r.tracked.mouthSmileLeft)} ${f(r.tracked.mouthSmileRight)} | raw ${f(r.rawHead.yaw)} ${f(r.rawHead.pitch)} ${f(r.rawHead.roll)}`));
lines.push('', 'Console:', ...log.slice(0, 80));
fs.writeFileSync(path.join(out, 'checks.txt'), `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
if (checks.some((c) => !c.ok)) process.exitCode = 1;
