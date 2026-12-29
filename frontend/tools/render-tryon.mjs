// Checks Magic Mirror (magic-mirror.html) end to end in headless Chrome (used by .github/workflows/render-tryon.yml). No real person and no real camera:
//  1. tryon-test.html renders moving faces (the Male with the drawn test face, the Character > Female); their frames become y4m videos.
//  2. Chrome's fake camera plays each video to the real page: the real face tracker reads it, glasses and earrings are put on, the picture is
//     compared before and after, a photo is taken, and on a phone-sized window a swipe changes the glasses. Screenshots of each.
//  Step 5: a rendered left hand, seen from its back, is the camera for rings and watches: Sol on the ring finger, Tide on the wrist.
//  3. The numbers: how well the tracker's transform lands on its own landmarks (the drawing relies on it), how often a face was found, frame times,
//     and that nothing was fetched from outside this computer.
//   node tools/render-tryon.mjs http://localhost:5190 tryon-shots
// Needs the `playwright` package and its Chromium, which the workflow installs outside the project's own dependencies.
// Frame rates here are those of software drawing on a cloud computer (SwiftShader), far slower than a phone's graphics chip.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { apply, createPoseFilter, jitter, project } from '../src/tryon/pose.js';

const [base = 'http://localhost:5190', out = 'tryon-shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const origin = new URL(base).origin;
const outside = [], log = [];
function watch(page, label) {
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(`${label}: ${u}`); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { log.push(`${label} ${m.type()}: ${m.text()}`); console.log(`${label} ${m.type()}: ${m.text().slice(0, 300)}`); } });
  page.on('pageerror', (e) => { log.push(`${label} pageerror: ${e.message}`); console.log(`${label} pageerror: ${e.message}`); });
}
// HAND_ONLY=1: only step 5's hand (the rings and watches), for quicker tries; every check runs without it
const HAND_ONLY = !!process.env.HAND_ONLY;
const checks = [];
const check = (what, ok, detail) => { checks.push({ what, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}  [${detail}]`); };

// ---- 1. the videos ----
const maker = await chromium.launch({ args: ARGS });
const mp = await maker.newPage({ viewport: { width: 1140, height: 1000 }, deviceScaleFactor: 1 });
watch(mp, 'faces');
await mp.goto(`${base}/tryon-test.html`);
await mp.waitForFunction(() => window.tryonTest?.ready || window.tryonTest?.error, null, { timeout: 240000 });
const err = await mp.evaluate(() => window.tryonTest.error ?? null);
if (err) { console.error(err); process.exit(1); }
const videos = {};
for (const [name, view, still, seconds] of [['male', 'male', false, 12], ['female', 'female', false, 12], ['portrait', 'portrait', false, 12], ['still', 'male', true, 8], ['hand', 'hand', false, 10]].filter(([name]) => !HAND_ONLY || name === 'hand')) {
  const fps = 15, n = Math.round(seconds * fps), parts = [];
  let w = 0, h = 0;
  for (let i = 0; i < n; i++) { // every video has a webcam's grain; the still one a little more, as a dim room gives
    const f = await mp.evaluate(([nm, st]) => window.tryonTest.frame(nm, 15, { still: st, noise: st ? 5 : 2.5 }), [view, still]);
    w = f.w; h = f.h; parts.push(Buffer.from('FRAME\n'), Buffer.from(f.yuv, 'base64'));
    if (i === 0) await mp.screenshot({ path: path.join(out, `face-${name}.png`) });
    if (name === 'hand' && i === 0) await mp.screenshot({ path: path.join(out, 'hand-camera.png'), clip: { x: 0, y: 980, width: 640, height: 480 } }).catch(() => {});
  }
  const file = path.resolve(out, `camera-${name}.y4m`);
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F${fps}:1 Ip A1:1 C420jpeg\n`), ...parts]));
  videos[name] = { file, w, h };
  console.log(`video ${name}: ${w}x${h}, ${n} frames`);
}
await maker.close();

// ---- 2. the page, with each video as its camera ----
async function open(video, viewport, extra = {}) {
  const browser = await chromium.launch({ args: [...ARGS, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video.file}`] });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, permissions: ['camera'], ...extra });
  const page = await ctx.newPage();
  watch(page, `mirror ${viewport.width}x${viewport.height}`);
  await page.goto(`${base}/magic-mirror.html?debug`);
  await page.waitForSelector('#mm-cards .card img', { timeout: 120000 }).catch(() => {});
  return { browser, page };
}
const shot = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`), timeout: 120000 }).catch((e) => console.log(`no picture ${name}: ${e.message.split('\n')[0]}`)); // the World's square draws slowly here: a missed picture is reported, it does not stop the checks
/** A close-up of the face (and below it, for earrings) at the size the screen shows it. */
async function closeup(page, name, { below = 0.35 } = {}) {
  const b = await page.evaluate(() => window.magicMirror.faceBox()), vp = page.viewportSize();
  if (!b) return;
  const x = Math.max(0, b.left - b.width * (0.45 + below * 0.25)), y = Math.max(0, b.top - b.height * 0.1), w = Math.min(vp.width - x, b.width * (1.9 + below * 0.5)), h = Math.min(vp.height - y, b.height * (1.1 + below));
  await page.screenshot({ path: path.join(out, `${name}.png`), clip: { x, y, width: w, height: h } });
}
async function startCamera(page) {
  await shot(page, `${page.viewportSize().width < 600 ? 'phone' : 'desktop'}-start`);
  await page.click('#mm-start');
  const t0 = Date.now();
  await page.waitForFunction(() => document.body.dataset.state === 'following', null, { timeout: 180000 }).catch(() => {});
  return { state: await page.evaluate(() => document.body.dataset.state), seconds: (Date.now() - t0) / 1000 };
}
const statsOf = (page) => page.evaluate(() => {
  const s = window.magicMirror.stats, a = s.align.map((x) => x.ofEyes).sort((p, q) => p - q), px = s.align.map((x) => x.px).sort((p, q) => p - q);
  return { frames: s.frames, found: s.found, fps: s.fps, trackMs: s.trackMs, drawMs: s.drawMs, alignOfEyes: a[Math.floor(a.length / 2)] ?? null, alignOfEyes90: a[Math.floor(a.length * 0.9)] ?? null, alignPx: px[Math.floor(px.length / 2)] ?? null, light: window.magicMirror.light, wearing: window.magicMirror.state.wearing };
});
const results = {};
const f = (n, d = 2) => (n == null ? 'null' : n.toFixed(d));

if (!HAND_ONLY) { // the faces (all but step 5)
// desktop, the Male: glasses in each finish, before / after, a photo
{
  const { browser, page } = await open(videos.male, { width: 1280, height: 800 });
  const started = await startCamera(page);
  check('desktop: the camera starts and the face is followed', started.state === 'following', `${started.state} after ${started.seconds.toFixed(0)} s`);
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(1200); await shot(page, `desktop-glasses-gold-${i}`); await closeup(page, `close-glasses-gold-${i}`, { below: 0 }); }
  for (const id of ['aurel-silver', 'aurel-black', 'aurel-sun']) { await page.click(`#mm-cards .card[data-id="${id}"]`); await page.waitForTimeout(2500); await shot(page, `desktop-${id}`); await closeup(page, `close-${id}`, { below: 0 }); }
  await page.click('#mm-cards .card[data-id="aurel-gold"]');
  await page.click('#mm-compare'); await page.waitForTimeout(2500); await shot(page, 'desktop-before-after');
  await page.click('#mm-compare');
  await page.click('#mm-shutter'); await page.waitForSelector('#mm-photo:not([hidden])', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800); await shot(page, 'desktop-photo');
  const photo = await page.evaluate(async () => { const b = window.magicMirror.photo; if (!b) return null; const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return { size: b.size, type: b.type, data: btoa(s) }; });
  if (photo) fs.writeFileSync(path.join(out, 'photo-taken.jpg'), Buffer.from(photo.data, 'base64'));
  check('a photo is made when the shutter is pressed', photo && photo.size > 20000 && photo.type === 'image/jpeg', photo ? `${photo.size} bytes, ${photo.type}` : 'none');
  await page.click('#mm-photo-close');
  results.desktopMale = await statsOf(page);
  await page.click('#mm-stop'); await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({ live: document.body.classList.contains('live'), video: !!document.getElementById('mm-video').srcObject }));
  check('turning the camera off stops it', !off.live && !off.video, JSON.stringify(off));
  await browser.close();
}

// desktop, the Female: earrings (and sunglasses with them)
{
  const { browser, page } = await open(videos.female, { width: 1280, height: 800 });
  const started = await startCamera(page);
  check('desktop (second face): followed', started.state === 'following', `${started.state} after ${started.seconds.toFixed(0)} s`);
  await page.click('#mm-tabs [data-kind="earrings"]'); await page.click('#mm-cards .card[data-id="mira-emerald"]');
  await page.click('#mm-tabs [data-kind="glasses"]'); await page.click('#mm-cards .card[data-id=""]');
  await page.click('#mm-tabs [data-kind="earrings"]');
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(1200); await shot(page, `desktop-earrings-${i}`); await closeup(page, `close-earrings-${i}`); }
  for (const id of ['mira-ruby', 'mira-sapphire']) { await page.click(`#mm-cards .card[data-id="${id}"]`); await page.waitForTimeout(2500); await shot(page, `desktop-${id}`); await closeup(page, `close-${id}`); }
  results.sparkles = await page.evaluate(() => window.magicMirror.scene.scene.children.filter((o) => o.isSprite).length);
  await page.click('#mm-tabs [data-kind="glasses"]'); await page.click('#mm-cards .card[data-id="aurel-sun"]'); await page.waitForTimeout(2500); await shot(page, 'desktop-earrings-and-sun');
  // necklaces: Lyra in each finish, with the Mira earrings, and the glasses off
  await page.click('#mm-cards .card[data-id=""]');
  await page.click('#mm-tabs [data-kind="necklaces"]');
  await page.click('#mm-cards .card[data-id="lyra-emerald"]'); await page.waitForTimeout(2500); await shot(page, 'desktop-necklace-picker');
  await page.mouse.click(640, 300); await page.waitForTimeout(1500); // a tap on the picture puts the picker away
  const away = await page.evaluate(() => document.body.classList.contains('sheet-hidden'));
  check('a tap on the picture puts the picker away', away, String(away));
  for (const id of ['lyra-emerald', 'lyra-ruby', 'lyra-sapphire']) {
    await page.evaluate((i) => window.magicMirror.put('necklaces', i), id);
    for (let i = 0; i < 3; i++) { await page.waitForTimeout(1800); await shot(page, `desktop-${id}-${i}`); await closeup(page, `close-${id}-${i}`, { below: 1.7 }); }
  }
  await page.evaluate(() => window.magicMirror.showPicker(true));
  await page.waitForFunction(() => window.magicMirror.scene.worn.necklaces?.pendant.visible, null, { timeout: 15000 }).catch(() => {}); // a frame now and then without the face found hides it for that moment
  results.necklace = await page.evaluate(() => ({ wearing: window.magicMirror.state.wearing.necklaces, pendant: !!window.magicMirror.scene.worn.necklaces?.pendant.visible }));
  check('a necklace is worn and its pendant shown', results.necklace.wearing === 'lyra-sapphire' && results.necklace.pendant, JSON.stringify(results.necklace));
  results.desktopFemale = await statsOf(page);
  await browser.close();
}

// a phone held upright, with an upright camera picture: the picker, a swipe across the picture, the photo
{
  const { browser, page } = await open(videos.portrait, { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  const started = await startCamera(page);
  check('phone: followed', started.state === 'following', `${started.state} after ${started.seconds.toFixed(0)} s`);
  await page.waitForTimeout(3000); await shot(page, 'phone-glasses');
  const before = await page.evaluate(() => window.magicMirror.state.wearing.glasses);
  // a swipe to the left across the picture (pointer events, as a finger makes)
  await page.evaluate(() => {
    const st = document.getElementById('mm-stage'), at = (type, x) => st.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 380, pointerId: 7, pointerType: 'touch', bubbles: true }));
    at('pointerdown', 320); at('pointermove', 240); at('pointermove', 140); at('pointerup', 90);
  });
  await page.waitForTimeout(2500); await shot(page, 'phone-after-swipe');
  const after = await page.evaluate(() => window.magicMirror.state.wearing.glasses);
  check('phone: a swipe across the picture changes the glasses', before !== after, `${before} -> ${after}`);
  await page.click('#mm-tabs [data-kind="earrings"]'); await page.click('#mm-cards .card[data-id="mira-ruby"]'); await page.waitForTimeout(3000); await shot(page, 'phone-earrings');
  await page.click('#mm-compare'); await page.waitForTimeout(2500); await shot(page, 'phone-before-after'); await page.click('#mm-compare');
  await page.click('#mm-tabs [data-kind="necklaces"]'); await page.click('#mm-cards .card[data-id="lyra-ruby"]'); await page.waitForTimeout(3000); await shot(page, 'phone-necklace');
  results.phone = await statsOf(page);
  await browser.close();
}

// step 4, "Wear it in the world": what is worn in the mirror goes onto the avatar, and the app opens the World with it on
{
  const { browser, page } = await open(videos.male, { width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('studioWelcomed', 'yes')); // the app, when it opens: without the first-visit steps
  const started = await startCamera(page);
  check('world: followed', started.state === 'following', `${started.state} after ${started.seconds.toFixed(0)} s`);
  for (const k of ['glasses', 'earrings', 'necklaces', 'rings', 'watches']) await page.evaluate((kind) => window.magicMirror.put(kind, null), k);
  const offWhenBare = await page.evaluate(() => document.getElementById('mm-world').disabled);
  for (const [k, id] of [['glasses', 'aurel-gold'], ['earrings', 'mira-emerald'], ['necklaces', 'lyra-emerald'], ['rings', 'sol-ruby'], ['watches', 'tide-navy']]) await page.evaluate(([kind, i]) => window.magicMirror.put(kind, i), [k, id]);
  const onWhenWorn = await page.evaluate(() => !document.getElementById('mm-world').disabled);
  check('world: the button waits until something is on', offWhenBare && onWhenWorn, `with nothing on: ${offWhenBare ? 'off' : 'on'}; with Aurel, Mira and Lyra: ${onWhenWorn ? 'on' : 'off'}`);
  await page.waitForTimeout(2500); await shot(page, 'world-1-mirror');
  const fromHere = outside.length;
  await page.click('#mm-world');
  await page.waitForURL((u) => !u.pathname.includes('magic-mirror'), { timeout: 60000 }).catch(() => {});
  const t0 = Date.now();
  await page.waitForFunction(() => document.body.classList.contains('in-world'), null, { timeout: 240000 }).catch(() => {});
  results.world = await page.evaluate(() => { let look = null; try { look = JSON.parse(localStorage.getItem('avatar-studio-look')); } catch { /* none */ } return { inWorld: document.body.classList.contains('in-world'), url: location.pathname + location.search, note: localStorage.getItem('avatar-studio-from-mirror'), look: look && { eyewear: look.eyewear, earrings: look.earrings, necklace: look.necklace, rings: look.rings, wrist: look.wrist } }; });
  results.world.seconds = (Date.now() - t0) / 1000;
  check('world: the app opens the World by itself', results.world.inWorld, `${results.world.inWorld ? 'in the World' : 'not in the World'} after ${results.world.seconds.toFixed(0)} s, at ${results.world.url}`);
  check('world: the avatar\'s look has the pieces from the mirror', results.world.look?.eyewear === 'aurel-gold' && results.world.look?.earrings === 'mira-emerald' && results.world.look?.necklace === 'lyra-emerald' && results.world.look?.rings === 'sol-ruby' && results.world.look?.wrist === 'tide-navy', JSON.stringify(results.world.look));
  check('world: the note is used once, and a reload does not walk in again', results.world.note === null && !results.world.url.includes('go=world'), `note ${results.world.note}, at ${results.world.url}`);
  for (let i = 0; i < 2; i++) { await page.waitForTimeout(3000); await shot(page, `world-2-square-${i}`); }
  // the World in other years (world/years.js): each picked from the Year button, a picture of each
  results.world.years = {};
  await page.click('#world .world-years-open', { timeout: 30000 }).catch((e) => console.log(`no Year button: ${e.message.split('\n')[0]}`));
  for (const id of ['2026', '2010', '1990', '1950', '1934', '']) {
    await page.click(`#world .world-years-pick [data-year="${id}"]`, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500); await shot(page, `world-year-${id || 'as-it-is'}`);
    results.world.years[id || 'as it is'] = await page.evaluate(() => ({ year: document.body.dataset.year ?? null, filter: getComputedStyle(document.querySelector('#stage canvas')).filter, pressed: document.querySelector('#world .world-years-pick [aria-pressed="true"]')?.dataset.year ?? null, story: document.querySelector('#world .world-years-story')?.textContent.slice(0, 40) }));
  }
  const ys = results.world.years;
  check('world: each year can be picked, colours the picture and tells its story', ['2026', '2010', '1990', '1950', '1934'].every((id) => ys[id]?.year === id && ys[id].pressed === id && ys[id].filter !== 'none' && ys[id].story) && ys['as it is']?.year === null && ys['as it is'].filter === 'none', JSON.stringify(ys));
  // Noor's other years (src/story/stories.js): The Lamplighter (1934) and The Last Roar (2049), played through from the World's Story button
  results.stories = {};
  for (const [id, want] of [['lamplighter', { way: 'street', fate: 'lamp' }], ['last-roar', { take: 'recorder', way: 'towers', fate: 'record' }]]) {
    await page.evaluate(() => document.dispatchEvent(new Event('open-story'))); // what the World's Story button does
    await page.waitForSelector('#story .story-pick', { timeout: 120000 }).catch(() => {});
    await shot(page, `story-${id}-0-pick`);
    const year = await page.evaluate((i) => { const s = window.__story?.story && [...document.querySelectorAll('#story .story-pick')].find((b) => b.textContent.includes(i === 'lamplighter' ? '1934' : '2049')); s?.click(); return !!s; }, id);
    const seen = [];
    for (let k = 0; k < 90; k++) {
      await page.waitForTimeout(1500);
      const st = await page.evaluate(() => { const t = window.__story?.tale?.(); return t ? { scene: t.scene, step: t.now.step, end: t.end ?? null, story: window.__story.story().id, era: document.body.dataset.era ?? null, filter: getComputedStyle(document.querySelector('#stage canvas')).filter } : null; });
      if (!st) continue;
      if (seen.at(-1)?.scene !== st.scene) { seen.push(st); await page.waitForTimeout(2500); await shot(page, `story-${id}-${seen.length}-${st.scene}`); }
      if (st.end) break;
      if (st.step === 'read') await page.click('#story .story-does .primary', { timeout: 10000 }).catch(() => {});
      else if (st.step === 'do') await page.evaluate(() => { const t = window.__story.tale(), s = window.__story.story().scenes[t.scene]; for (const i of s.task.ids) t.find(i); });
      else if (st.step === 'choose') await page.evaluate((w) => { const t = window.__story.tale(), c = window.__story.story().scenes[t.scene].choice; t.vote(w[c.id] ?? t.now.options[0].id); }, want);
    }
    results.stories[id] = { picked: year, path: seen.map((x) => x.scene), end: seen.at(-1)?.end ?? null, era: seen[0]?.era, filter: seen[0]?.filter, story: seen[0]?.story };
    await page.click('#story .story-out:not(.story-loud)', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(3000);
  }
  const so = results.stories;
  check('stories: The Lamplighter is played through in 1934, in its colours, to the end chosen', so.lamplighter?.story === 'lamplighter' && so.lamplighter.era === '1934' && so.lamplighter.filter !== 'none' && so.lamplighter.end === 'lamp', JSON.stringify(so.lamplighter));
  check('stories: The Last Roar is played through in 2049, in its colours, to the end chosen', so['last-roar']?.story === 'last-roar' && so['last-roar'].era === '2049' && so['last-roar'].filter !== 'none' && so['last-roar'].end === 'record', JSON.stringify(so['last-roar']));
  const ctx = page.context(); await page.close(); // the square, drawn in software, would slow the studio's pictures
  results.world.outside = outside.splice(fromHere); // the app's own requests are reported, not checked here (this check is about Magic Mirror)
  // closer: the avatar in the studio, Style > Extras shows the face, Jewellery stays there
  const app = await ctx.newPage(); watch(app, 'app');
  await app.goto(`${base}/index.html`);
  await app.waitForSelector('#dress-toggle', { timeout: 120000 }).catch(() => {});
  await app.waitForFunction(() => !document.querySelector('#still:not(.gone)'), null, { timeout: 180000 }).catch(() => {});
  await app.waitForTimeout(4000); await shot(app, 'world-3-studio');
  // My avatar, then its Style tab (Dress up); each pressed only when it is not open yet, since a second press closes it
  if (!(await app.isVisible('#dress-toggle'))) await app.click('#nav-avatar', { timeout: 30000 }).catch((e) => console.log(`no My avatar: ${e.message.split('\n')[0]}`));
  await app.waitForSelector('#dress-toggle', { state: 'visible', timeout: 30000 }).catch(() => {});
  if ((await app.getAttribute('#dress-toggle', 'aria-expanded').catch(() => null)) !== 'true') await app.click('#dress-toggle', { timeout: 30000 }).catch((e) => console.log(`no Style: ${e.message.split('\n')[0]}`));
  await app.waitForSelector('#dress-panel .dress-tab', { state: 'visible', timeout: 30000 }).catch(() => {});
  await app.locator('#dress-panel .dress-tab', { hasText: 'Extras' }).click({ timeout: 30000 }).catch(() => {});
  await app.waitForTimeout(3500); await shot(app, 'world-4-face');
  results.world.pressed = await app.evaluate(() => [...document.querySelectorAll('#dress-panel [aria-pressed="true"]')].map((b) => b.textContent.trim()).filter(Boolean));
  await app.locator('#dress-panel .dress-tab', { hasText: 'Jewellery' }).click({ timeout: 30000 }).catch(() => {});
  await app.waitForTimeout(3000); await shot(app, 'world-5-jewellery');
  results.world.pressed.push(...await app.evaluate(() => [...document.querySelectorAll('#dress-panel [aria-pressed="true"]')].map((b) => b.textContent.trim()).filter(Boolean)));
  check('world: Dress up shows them as chosen', ['Aurel gold', 'Mira emerald', 'Lyra emerald'].every((n) => results.world.pressed.some((t) => t.includes(n))), results.world.pressed.join(', '));
  results.world.outside.push(...outside.splice(fromHere));
  await browser.close();
}

// a still face, with a webcam's grain: how much the glasses shake as drawn, against how much the tracker's own reading shakes
{
  const { browser, page } = await open(videos.still, { width: 1280, height: 800 });
  const started = await startCamera(page);
  check('still face: followed', started.state === 'following', `${started.state} after ${started.seconds.toFixed(0)} s`);
  await page.waitForTimeout(4000); await page.evaluate(() => { window.magicMirror.stats.bridge.length = 0; });
  for (let i = 0; i < 40 && (await page.evaluate(() => window.magicMirror.stats.bridge.length)) < 70; i++) await page.waitForTimeout(1000);
  const s = await page.evaluate(() => window.magicMirror.shake(70));
  // the same readings again through the smoothing at a phone's 30 frames a second (here the tracker reads only a few a second, which smooths less)
  const readings = await page.evaluate(() => window.magicMirror.stats.bridge.slice(-70).map((b) => ({ m: b.matrix, size: b.size })));
  const filter = createPoseFilter(), at = (m, [w, h]) => project(apply(m, [0, 3.9, 5.84]), w / h).map((c, k) => c * (k ? h : w));
  const replay = readings.map((r) => at(filter.update(r.m, 1 / 30), r.size)).slice(10), rawPts = readings.map((r) => at(r.m, r.size)).slice(10);
  s.at30 = jitter(replay); s.raw30 = jitter(rawPts);
  results.still = { ...(await statsOf(page)), shake: s };
  await closeup(page, 'close-still', { below: 0 });
  check('still face: at 30 frames a second the glasses shake at most half as much as the tracker reads, and under half a pixel', s.at30 != null && s.at30 <= 0.5 * s.raw30 && s.at30 < 0.5, `drawn ${f(s.at30, 3)} px, tracker ${f(s.raw30, 3)} px a frame (${readings.length} real readings)`);
  check('still face: here, at this computer\'s few frames a second, the drawn glasses shake less than the reading', s.drawn != null && s.drawn < s.raw, `drawn ${f(s.drawn, 3)} px, tracker ${f(s.raw, 3)} px a frame`);
  await browser.close();
}

// what each part of step 2 costs here: the same still face with all of it, and without each part (?off=)
results.cost = {};
for (const off of ['', 'room', 'shadow', 'glints', 'room,shadow,glints']) {
  const browser = await chromium.launch({ args: [...ARGS, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${videos.still.file}`] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, permissions: ['camera'] })).newPage();
  watch(page, `cost ${off || 'all'}`);
  await page.goto(`${base}/magic-mirror.html?debug&off=${off}`);
  await page.click('#mm-start');
  await page.waitForFunction(() => document.body.dataset.state === 'following', null, { timeout: 120000 }).catch(() => {});
  await page.click('#mm-tabs [data-kind="earrings"]'); await page.click('#mm-cards .card[data-id="mira-emerald"]');
  await page.waitForTimeout(4000);
  const before = await page.evaluate(() => ({ frames: window.magicMirror.stats.frames, at: performance.now() }));
  await page.waitForTimeout(15000);
  results.cost[off || 'all'] = await page.evaluate((b) => ({ fps: (1000 * (window.magicMirror.stats.frames - b.frames)) / (performance.now() - b.at), trackMs: window.magicMirror.stats.trackMs, drawMs: window.magicMirror.stats.drawMs, roomMs: window.magicMirror.stats.roomMs, rooms: window.magicMirror.stats.rooms }), before);
  await browser.close();
}

} // the faces

// step 5: rings and watches on a rendered left hand, seen from its back
/** The watch against the arm, a few frames apart (scene.js watchSeen). */
async function watchFit(page, n = 6) {
  const out = [];
  for (let i = 0; i < n; i++) { out.push(await page.evaluate(() => window.magicMirror.watchSeen(360)).catch(() => null)); await page.waitForTimeout(450); }
  return out;
}
async function handCloseup(page, name) {
  const b = await page.evaluate(() => window.magicMirror.handBox()), vp = page.viewportSize();
  if (!b) return;
  const x = Math.max(0, b.left - b.width * 0.35), y = Math.max(0, b.top - b.height * 0.3), w = Math.min(vp.width - x, b.width * 1.7), h = Math.min(vp.height - y, b.height * 1.6);
  await page.screenshot({ path: path.join(out, `${name}.png`), clip: { x, y, width: w, height: h } }).catch(() => {});
}
for (const [size, viewport, extra] of [['desktop', { width: 1280, height: 800 }, {}], ['phone', { width: 390, height: 844 }, { isMobile: true, hasTouch: true }]]) {
  const { browser, page } = await open(videos.hand, viewport, extra), fits = [];
  await page.evaluate(() => { window.magicMirror.put('glasses', null); window.magicMirror.showKind('rings'); window.magicMirror.put('rings', 'sol-diamond'); });
  await page.click('#mm-start'); const t0 = Date.now();
  await page.waitForFunction(() => window.magicMirror.handStats.found > 5, null, { timeout: 240000 }).catch(() => {});
  const seen = (Date.now() - t0) / 1000;
  check(`hand (${size}): the hand tracker starts and finds the hand`, await page.evaluate(() => window.magicMirror.handStats.found > 5), `${await page.evaluate(() => window.magicMirror.handStats.found)} frames with a hand after ${seen.toFixed(0)} s`);
  await page.waitForTimeout(3000); await shot(page, `${size}-ring-diamond`); await handCloseup(page, `close-${size}-ring-diamond`);
  if (size === 'desktop') {
    for (const id of ['sol-ruby', 'sol-sapphire']) { await page.evaluate((i) => window.magicMirror.put('rings', i), id); await page.waitForTimeout(2500); await handCloseup(page, `close-ring-${id}`); }
    await page.evaluate(() => window.magicMirror.showKind('watches'));
    for (const id of ['tide-navy', 'tide-cream', 'tide-black']) { await page.evaluate((i) => window.magicMirror.put('watches', i), id); await page.waitForTimeout(2500); await shot(page, `desktop-watch-${id}`); await handCloseup(page, `close-watch-${id}`); fits.push(...await watchFit(page, 8)); }
    await page.evaluate(() => window.magicMirror.setSplit(0.5)); await page.waitForTimeout(1500); await shot(page, 'desktop-hand-before-after'); await page.evaluate(() => window.magicMirror.setSplit(null));
  } else { await page.evaluate(() => { window.magicMirror.showKind('watches'); window.magicMirror.put('watches', 'tide-cream'); }); await page.waitForTimeout(3000); await shot(page, 'phone-watch-and-ring'); fits.push(...await watchFit(page, 16)); }
  const h = await page.evaluate(() => { const s = window.magicMirror.handStats, l = s.log.slice(5), med = (a) => { const b = [...a].sort((p, q) => p - q); return b[Math.floor(b.length / 2)] ?? null; };
    return { found: s.found, frames: s.frames, n: l.length, off: med(l.map((x) => x.off)), off90: [...l.map((x) => x.off)].sort((p, q) => p - q)[Math.floor(l.length * 0.9)] ?? null, wrist: med(l.map((x) => x.wrist)), up: med(l.map((x) => x.up)), stone: l.filter((x) => x.stoneBack > 0.6 && x.stone > 0).length, dial: l.filter((x) => x.dial > 0.6).length, twelve: l.filter((x) => x.twelve > 0).length, left: l.filter((x) => x.left).length, sparkles: window.magicMirror.scene.scene.children.filter((o) => o.isSprite).length }; });
  results[`hand-${size}`] = h;
  check(`hand (${size}): found in most frames`, h.found / Math.max(1, h.frames) > 0.75, `${h.found} of ${h.frames}`);
  check(`hand (${size}): it is seen as a left hand`, h.n && h.left / h.n > 0.8, `${h.left} of ${h.n} frames`);
  check(`hand (${size}): the ring is drawn on the ring finger (median within 15% of the palm's length)`, h.off != null && h.off < 0.15, `median ${f(h.off, 3)}, 90% ${f(h.off90, 3)}`);
  check(`hand (${size}): the watch is drawn on the wrist, just up the arm from the wrist point (median 3% to 30% of the palm's length up it, within 30% of it)`, h.wrist != null && h.wrist < 0.3 && h.up > 0.03 && h.up < 0.3, `median ${f(h.wrist, 3)} from it, ${f(h.up, 3)} up the arm`);
  // the watch against the arm in the picture (scene.js watchSeen): its strap down to the arm's edge on both sides, not out past it, the case
  // on the arm's middle, two thirds of its width
  const fit = fits.filter((x) => x && x.fresh && x.sides.every((d) => d.arm > 0)).map(({ radius, sides: [a, b] }) => { const half = (a.arm + b.arm) / 2; return { reach: Math.min(a.watch - a.arm, b.watch - b.arm) / half, past: Math.max(a.watch - a.arm, b.watch - b.arm) / half, centred: Math.abs(a.arm - b.arm) / 2 / half, size: radius / half }; });
  const share = (ok) => fit.filter(ok).length / Math.max(1, fit.length), medOf = (k) => { const v = fit.map((x) => x[k]).sort((p, q) => p - q); return v[Math.floor(v.length / 2)]; };
  results[`watch-fit-${size}`] = { samples: fits.length, measured: fit.length, fit, arm: await page.evaluate(() => window.magicMirror.handStats.armLog.slice(-40)) };
  check(`hand (${size}): the watch's strap goes round the wrist: seen down to the arm's edge on both sides (within 15% of its half width)`, fit.length >= 6 && share((x) => x.reach > -0.15) >= 0.75, `${fit.length} of ${fits.length} frames measured (by this check, and by the app in that frame); the shorter side ends ${f(medOf('reach'), 2)} of the half width from the edge (median), ${(100 * share((x) => x.reach > -0.15)).toFixed(0)}% of frames reach`);
  check(`hand (${size}): the watch's strap does not stick out past the arm (no more than 20% of its half width)`, fit.length >= 6 && share((x) => x.past < 0.2) >= 0.75, `the longer side ${f(medOf('past'), 2)} past the edge (median)`);
  check(`hand (${size}): the watch sits on the arm's middle (within 25% of its half width)`, fit.length >= 6 && share((x) => x.centred < 0.25) >= 0.75, `off by ${f(medOf('centred'), 2)} (median)`);
  check(`hand (${size}): the case is about two thirds of the wrist's width, as a 38 mm watch on an adult wrist (50% to 85%)`, fit.length >= 6 && share((x) => x.size > 0.5 && x.size < 0.85) >= 0.75, `${f(medOf('size'), 2)} (median)`);
  check(`hand (${size}): the ring's stone is on the back of the hand (a curled finger turns it from the camera; never away from it)`, h.n && h.stone / h.n > 0.8, `${h.stone} of ${h.n} frames`);
  check(`hand (${size}): the watch's dial is on the back of the wrist, 12 o'clock towards the little finger`, h.n && h.dial / h.n > 0.8 && h.twelve / h.n > 0.8, `dial ${h.dial}, 12 o'clock ${h.twelve}, of ${h.n} frames`);
  await browser.close();
}

// ---- 3. the numbers ----
if (!HAND_ONLY) check('earrings sparkle: glints were drawn on the stones', results.sparkles > 0, `${results.sparkles} glint stars made`);
for (const [name, r] of Object.entries(results)) {
  if (typeof r !== 'object' || r == null || r.frames == null || name.startsWith('hand-')) continue; // faces only: the hand has its own checks above
  check(`${name}: a face was found in most frames`, r.found / Math.max(1, r.frames) > 0.8, `${r.found} of ${r.frames}`);
  check(`${name}: the tracker's transform lands on its landmarks (median within 6% of the eyes' distance)`, r.alignOfEyes != null && r.alignOfEyes < 0.06, `median ${f(r.alignOfEyes, 3)}, 90% ${f(r.alignOfEyes90, 3)} of the eyes' distance (${f(r.alignPx, 1)} px)`);
}
check('nothing is loaded from outside this computer', outside.length === 0, outside.slice(0, 10).join(' | ') || 'none');
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
const lines = [...checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'}  ${c.what}  [${c.detail}]`), '', `The app (not Magic Mirror) asked outside this computer for: ${results.world?.outside?.slice(0, 10).join(' | ') || 'nothing'}`, '', 'Speed here (software drawing, not a phone):', ...Object.entries(results).filter(([, r]) => r?.frames != null).map(([k, r]) => `${k}: ${f(r.fps, 1)} frames a second, tracker ${f(r.trackMs, 0)} ms, drawing ${f(r.drawMs, 0)} ms`), '', 'What each part costs here (a still face, glasses and earrings; without: the parts turned off):', ...Object.entries(results.cost ?? {}).map(([k, r]) => `without ${k === 'all' ? 'nothing' : k}: ${f(r.fps, 2)} frames a second, tracker ${f(r.trackMs, 0)} ms, drawing ${f(r.drawMs, 0)} ms, room rebuilt ${r.rooms ?? 0} times (last ${f(r.roomMs, 0)} ms)`), '', 'Light read from the face:', ...Object.entries(results).filter(([, r]) => r?.frames != null).map(([k, r]) => `${k}: ${JSON.stringify(r.light)}`), '', 'Console:', ...log.slice(0, 80)];
fs.writeFileSync(path.join(out, 'checks.txt'), `${lines.join('\n')}\n`);
for (const name of Object.keys(videos)) fs.rmSync(videos[name].file, { force: true });
if (checks.some((c) => !c.ok)) process.exitCode = 1;
