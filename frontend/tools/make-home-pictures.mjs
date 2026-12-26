// The pictures on the Home screen, from the app itself: public/ui/home-*.webp. Run it with `npx vite --port 5188` going; raise ?v= in index.html afterwards.
//   node tools/make-home-pictures.mjs <folder to write to> [names, with commas]      SOFTWARE=1 without a graphics card
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out = '.', names = 'avatar,world,friends,talk,place'] = process.argv, only = names.split(',');
// a phone shows only the middle 60 % of each picture
const CAST = { // ready faces with their own hair and skin (faces.js)
  sofia: ['female', {}, { topColor: '#5a1f2b' }],
  idris: ['male', { body_shape: 'athletic' }, { topColor: '#e8e4da', bottomColor: '#2b2f36', shoeColor: '#4a3222', layer: 'blazer', layerColor: '#7a6650', layerColor2: '#5e4d3b' }],
  meera: ['female', {}, { topColor: '#efe8da', bottomColor: '#efe8da', layer: 'anarkali', layerColor: '#14595a', layerColor2: '#d0a04e', earrings: 'jhumka' }],
  mateo: ['male', {}, { topColor: '#e9e6df', bottomColor: '#23262c', shoeColor: '#6b4a32', layer: 'denim', layerColor: '#3f5f86', layerColor2: '#c98f4a' }],
  ananya: ['female', {}, { topColor: '#b4573c', bottomColor: '#2b2f36' }],
}; // and "me": the avatar a new visitor starts with
const SHOTS = { // place, who stands where [x, z, turned], what the camera looks at and from where, size
  avatar: ['studio', { me: [0, 0.15, 0], sofia: [-0.46, 0, 0.2], idris: [0.46, 0, -0.2] }, [0, 1.44, 0], [0, 1.5, 1.6]],
  world: ['plaza', { me: [-0.85, 1.9, 0.7], sofia: [-0.42, 2.1, 0], idris: [0.42, 1.9, 0], meera: [0.85, 2.1, -0.7] }, [0, 1.33, 1], [0, 1.55, 4.3]],
  friends: ['rooftop', { meera: [-0.36, 0, 0.8], mateo: [0.36, 0, -0.8] }, [0, 1.4, 0], [0.4, 1.46, 1.7]],
  talk: ['candle', { me: [0, 0, 0.12] }, [0, 1.5, 0], [0.1, 1.56, 1.35]],
  // a wide strip: only the middle 40 to 60 % of its height shows, so her head is there
  place: ['flat', { ananya: [0, -0.1, -0.1] }, [-0.4, 1.45, -1], [-0.4, 1.7, 2.9], [900, 320]],
};
const b = await chromium.launch(process.env.SOFTWARE ? { args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] } : { channel: 'chrome', args: ['--use-angle=gl', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 900, height: 560 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addInitScript(() => { for (const k of ['makerSeen', 'helloOff', 'studioWelcomed']) localStorage.setItem(k, 'yes'); });
await p.route((u) => u.pathname === '/src/main.js', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: await x.text() + '\n;Object.assign(window,{A:()=>avatar,S:stage,PA:party,RM:rooms});' }); });
await p.goto('http://127.0.0.1:5188/'); await p.waitForFunction(() => window.A?.()?.kind === 'male', null, { timeout: 60000 }); await p.waitForTimeout(2000);
await p.addStyleTag({ content: 'body>*:not(#stage),#stage>*:not(canvas){visibility:hidden!important} #stage{inset:0!important}' });
const wanted = new Set(only.flatMap((n) => Object.keys(SHOTS[n][1])));
for (const [id, [kind, spec, look]] of Object.entries(CAST)) if (wanted.has(id)) await p.evaluate(async ([id, kind, spec, look]) => {
  const { startOf } = await import('/src/avatar/faces.js'); await RM.debug.remote.show(id, { kind, spec: { ready_face: id, ...startOf(kind, id), ...spec }, look, hair: null, photo: null }, null, '');
}, [id, kind, spec, look]);
await p.waitForTimeout(5000);
for (const name of only) {
  const [place, who, target, from, [w, h] = [460, 200]] = SHOTS[name];
  if (place === 'flat') { await p.evaluate(() => document.querySelector('[data-go="place"]').click()); await p.waitForFunction(() => !document.getElementById('my-place')?.hidden, null, { timeout: 40000 }); await p.waitForTimeout(3500); }
  else await p.evaluate((place) => PA.backdrop(place), place);
  await p.evaluate(([t, f, talks]) => { S.controls.target.set(...t); S.camera.position.set(...f); S.controls.update(); if (talks) A().setMouth({ open: 0.4 }); }, [target, from, name === 'talk']);
  await p.waitForTimeout(1500);
  const d = await p.evaluate(([who, w, h, t, f]) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    for (const id of ['me', ...RM.debug.remote.ids]) { const a = id === 'me' ? A() : RM.debug.remote.avatarOf(id), q = who[id]; a.object3d.visible = !!q; if (q) { a.object3d.position.x = q[0]; a.object3d.position.z = q[1]; a.object3d.rotation.y = q[2]; } }
    S.picture(w * 2, h * 2, (r, scene) => { const k = S.camera.clone(); k.clearViewOffset(); k.aspect = w / h; k.position.set(...f); k.lookAt(...t); k.updateProjectionMatrix(); r.render(scene, k); c.getContext('2d').drawImage(r.domElement, 0, 0, w, h); });
    return c.toDataURL('image/webp', 0.82);
  }, [who, w, h, target, from]);
  fs.writeFileSync(path.join(out, `home-${name}.webp`), Buffer.from(d.split(',')[1], 'base64')); console.log(name);
}
await b.close();
