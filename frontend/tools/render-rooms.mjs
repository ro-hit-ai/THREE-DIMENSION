// Live rooms (docs/ROOMS.md) in two real browsers: two pages meet in a room on the room server (backend/app/rooms.py, started by the
// workflow), connect directly (WebRTC), and each checks what arrives from the other: the avatar, its photo face, a chat line, a gesture, the
// voice (a made-up tone, then Chrome's stand-in microphone) and the lips moving with it. A second pair has no WebRTC, so everything goes
// through the room server. Then a group of three pages in one room: each connects directly to both others, hears each voice from the side
// its avatar stands on, and sees who is talking. Screenshots of what each sees. Drawn test faces only. Used by .github/workflows/render-rooms.yml.
//   node tools/render-rooms.mjs http://localhost:5190 127.0.0.1:8001 shots
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', server = '127.0.0.1:8001', out = 'shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ ...(process.env.FULL_CHROME && { channel: 'chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const checks = [], outside = new Set();
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
const until = async (page, fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(() => true, () => false);

async function open(name, query) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 1, permissions: ['microphone'] });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`${name} ${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => console.log(`${name} pageerror: ${e.message}`));
  page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1', ''].includes(u.hostname) && !['blob:', 'data:'].includes(u.protocol)) outside.add(u.hostname); });
  await page.goto(`${base}/rooms-test.html${query}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.roomsTest, null, { timeout: 180000 });
  await page.evaluate((addr) => { // the room server of the test, as a person would type it in Connection settings
    const input = document.querySelector('#rooms-panel details input');
    input.value = addr; input.dispatchEvent(new Event('change'));
    document.querySelector('#rooms-panel .consent input').checked = true; // show the photo face
  }, server);
  return page;
}
const button = (page, text) => page.locator('#rooms-panel button', { hasText: text }).first().click();
// drawing in software is slow: between screenshots the pages draw only now and then, so the room's own work (20 frames a second) keeps its pace
const fast = (pages, on) => Promise.all(pages.map((p) => p.evaluate((v) => { window.roomsTest.full = v; }, !on)));
const shot = async (page, name) => { await fast([page], false); await page.waitForTimeout(800); await page.screenshot({ path: `${out}/${name}.png` }); await fast([page], true); };

async function meet(a, b) {
  await button(a, 'Start a room');
  const got = await until(a, () => window.roomsTest.view()?.room);
  const code = got ? await a.evaluate(() => window.roomsTest.view().room) : null;
  check('a room is made and has a code', code, code ?? '');
  await b.fill('#rooms-code-in', code.toLowerCase().replace(/(...)/, '$1 '));
  await button(b, 'Join');
  return code;
}

// ---- a man and a woman, directly ----
const a = await open('A', '?body=male'), b = await open('B', '?body=female');
await fast([a, b], true);
await meet(a, b);
for (const [p, n] of [[a, 'A'], [b, 'B']]) check(`${n}: connected directly`, await until(p, () => window.roomsTest.view()?.link === 'direct', null, 90000), await p.evaluate(() => window.roomsTest.view()?.link)); // slow pages can miss the first handshake: the retry is part of the check
check('A sees the woman', await until(a, () => window.roomsTest.remoteKind() === 'female', null, 180000));
check('B sees the man', await until(b, () => window.roomsTest.remoteKind() === 'male', null, 180000));
check('A sees her photo face', await until(a, () => window.roomsTest.rooms.debug.remote.photoShown(), null, 30000));
check('B sees his photo face', await until(b, () => window.roomsTest.rooms.debug.remote.photoShown(), null, 30000));
await a.waitForTimeout(1500);
await shot(a, '1-a-sees-both'); await shot(b, '1-b-sees-both');

await a.fill('#rooms-chat input', 'Hello from A');
await a.locator('#rooms-chat button').click();
check('a chat line arrives', await until(b, () => window.roomsTest.view().log.some((l) => l.who === 'them' && l.text === 'Hello from A'), null, 5000));

await a.evaluate(() => window.roomsTest.avatar.play('wave'));
check("A's wave plays on B's copy of him", await until(b, () => window.roomsTest.seen.plays.includes('wave'), null, 5000));
await b.waitForTimeout(600); await shot(b, '2-b-sees-him-wave');

await b.evaluate(() => { window.roomsTest.seen.mouth = 0; window.roomsTest.seen.level = 0; });
await a.evaluate(() => window.roomsTest.speak());
await b.waitForTimeout(1300);
console.log('A while talking:', JSON.stringify(await a.evaluate(() => window.roomsTest.diag())));
await shot(b, '3-b-hears-him-talk');
await b.waitForTimeout(2200);
console.log('A sound:', JSON.stringify(await a.evaluate(() => window.roomsTest.diag())));
console.log('B sound:', JSON.stringify(await b.evaluate(() => window.roomsTest.diag())));
const heard = await b.evaluate(() => ({ ...window.roomsTest.seen, plays: undefined, lag: window.roomsTest.lag() }));
check("B hears A's speech on the voice line", heard.level > 0.005, `loudest ${heard.level.toFixed(4)}`);
check("B sees A's lips move with it", heard.mouth > 0.3, `widest ${heard.mouth.toFixed(2)}`);
check('the voice delay is read from WebRTC', heard.lag !== null && heard.lag > 0 && heard.lag < 0.6, `${heard.lag === null ? 'none' : `${Math.round(heard.lag * 1000)} ms`}`);

await a.evaluate(() => { window.roomsTest.seen.mouth = 0; window.roomsTest.seen.level = 0; });
await button(b, 'Talk with my microphone');
await a.waitForTimeout(3500);
console.log('B sound (mic):', JSON.stringify(await b.evaluate(() => window.roomsTest.diag())));
console.log('A sound (mic):', JSON.stringify(await a.evaluate(() => window.roomsTest.diag())));
const mic = await a.evaluate(() => ({ ...window.roomsTest.seen, plays: undefined }));
check("A hears B's microphone (Chrome's stand-in beeps)", mic.level > 0.005, `loudest ${mic.level.toFixed(4)}`);
check("B's lips follow her microphone on A's screen", mic.mouth > 0.1, `widest ${mic.mouth.toFixed(2)}`);
await shot(a, '4-a-sees-her-talk');

await button(b, 'Leave the room');
check("B leaving takes her avatar off A's stage", await until(a, () => window.roomsTest.remoteKind() === null, null, 8000));
await shot(a, '5-a-alone-again');

// ---- no WebRTC: everything but the voice through the room server ----
await a.context().close(); await b.context().close(); // four pages drawing in software at once are too slow to load
const c = await open('C', '?body=male&noRtc'), d = await open('D', '?body=male&noRtc');
await fast([c, d], true);
await meet(c, d);
check('C and D go through the room server', await until(c, () => window.roomsTest.view()?.link === 'relay' && window.roomsTest.view()?.peer));
check('D sees C without a direct connection', await until(d, () => window.roomsTest.remoteKind() === 'male', null, 180000));
await c.fill('#rooms-chat input', 'Through the server');
await c.locator('#rooms-chat button').click();
check('chat through the room server', await until(d, () => window.roomsTest.view().log.some((l) => l.text === 'Through the server'), null, 15000));
await c.evaluate(() => window.roomsTest.avatar.play('nod'));
check('a gesture through the room server', await until(d, () => window.roomsTest.seen.plays.includes('nod'), null, 15000));
await shot(d, '6-relay-d-sees-c');

// ---- a group of three: everyone connected to everyone, each voice from its own avatar ----
await c.context().close(); await d.context().close();
const g = [await open('G1', '?body=mannequin&fps=6&name=Asha'), await open('G2', '?body=mannequin&fps=6&name=Ben'), await open('G3', '?body=mannequin&fps=6&name=Chitra')];
await fast(g, true);
const gid = async (p) => p.evaluate(() => window.roomsTest.view()?.me);
const groupCode = await meet(g[0], g[1]);
await g[2].fill('#rooms-code-in', groupCode);
await button(g[2], 'Join');
for (const [i, p] of g.entries()) {
  check(`group ${i + 1}: directly connected to both others`, await until(p, () => { const v = window.roomsTest.view(); return v?.peers.length === 2 && v.peers.every((x) => x.link === 'direct'); }, null, 60000),
    JSON.stringify(await p.evaluate(() => window.roomsTest.view()?.peers)));
  check(`group ${i + 1}: sees both other avatars`, await until(p, () => window.roomsTest.remoteIds().length === 2, null, 60000));
}
check('names arrive', await until(g[0], () => window.roomsTest.view().peers.map((x) => x.label).join() === 'Ben,Chitra', null, 10000), JSON.stringify(await g[0].evaluate(() => window.roomsTest.view().peers.map((x) => x.label))));
const [id1, , id3] = [await gid(g[0]), await gid(g[1]), await gid(g[2])];
await g[0].waitForTimeout(1500);
for (const [i, p] of g.entries()) await shot(p, `7-group-${i + 1}-sees-all`);

await g[0].fill('#rooms-chat input', 'Hello both');
await g[0].locator('#rooms-chat button').click();
for (const p of g.slice(1)) check('a chat line reaches everyone, with the name', await until(p, () => window.roomsTest.view().log.some((l) => l.who === 'them' && l.name === 'Asha' && l.text === 'Hello both'), null, 8000));
await g[0].evaluate(() => window.roomsTest.avatar.play('wave'));
for (const p of g.slice(1)) check("Asha's wave plays on her avatar on each other page", await until(p, (id) => window.roomsTest.seen.by[id]?.plays.includes('wave'), id1, 8000));

for (const p of g) await p.evaluate(() => { window.roomsTest.resetSeen(); window.roomsTest.seen.mouth = 0; window.roomsTest.seen.level = 0; });
await g[0].evaluate(() => window.roomsTest.speak());
const turned = await Promise.all(g.slice(1).map((p) => until(p, (id) => window.roomsTest.speaker() === id, id1, 6000)));
check('while Asha talks, the others see her as the one talking', turned.every(Boolean));
const heads = await g[1].evaluate((id) => ({ chitra: window.roomsTest.seen.by[id]?.look ?? null, own: window.roomsTest.seen.ownLook ?? null }), id3);
check("on Ben's page, Chitra's avatar and his own turn their heads toward Asha", heads.chitra && heads.own && Math.abs(heads.chitra.yaw) > 0.05 && Math.abs(heads.own.yaw) > 0.05, JSON.stringify(heads));
await g[1].waitForTimeout(3500);
for (const [i, p] of g.slice(1).entries()) {
  const heard = await p.evaluate((id) => ({ level: window.roomsTest.seen.by[id]?.level ?? 0, mouth: window.roomsTest.seen.by[id]?.mouth ?? 0 }), id1);
  check(`group ${i + 2}: hears Asha on her own voice line`, heard.level > 0.005, `loudest ${heard.level.toFixed(4)}`);
  check(`group ${i + 2}: her lips move with it`, heard.mouth > 0.3, `widest ${heard.mouth.toFixed(2)}`);
}
await shot(g[1], '8-group-2-hears-asha');

for (const p of g) await p.evaluate(() => { window.roomsTest.resetSeen(); });
await button(g[2], 'Talk with my microphone');
await g[0].waitForTimeout(3500);
const fromRight = await g[0].evaluate((id) => ({ level: window.roomsTest.seen.by[id]?.level ?? 0, voice: window.roomsTest.rooms.debug.voice.debug().remote.find((r) => r.id === id) }), id3);
check("Asha hears Chitra's microphone", fromRight.level > 0.005, `loudest ${fromRight.level.toFixed(4)}`);
check("Chitra's voice comes from the right on Asha's page, where her avatar stands", fromRight.voice?.pan > 0.3 && fromRight.voice?.muted === true, JSON.stringify(fromRight.voice));
const mid = await g[1].evaluate((id) => window.roomsTest.rooms.debug.voice.debug().remote.find((r) => r.id === id), id3);
check("... and from the right on Ben's page too", mid?.pan > 0.3, JSON.stringify(mid));
await shot(g[0], '9-group-1-hears-chitra');

await button(g[1], 'Leave the room');
check("Ben leaving takes only his avatar off Asha's stage", await until(g[0], () => window.roomsTest.remoteIds().length === 1 && window.roomsTest.view().peers[0]?.label === 'Chitra', null, 8000));
await shot(g[0], '10-group-1-after-ben-left');

check('nothing was asked of any computer outside this one', outside.size === 0, [...outside].join(', '));
fs.writeFileSync(`${out}/checks.json`, JSON.stringify(checks, null, 2));
await browser.close();
const failed = checks.filter((x) => !x.ok);
console.log(`${checks.length - failed.length} of ${checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
