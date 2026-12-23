// Renders the realistic body in headless Chrome and saves screenshots, so its look can be checked without a computer with a screen
// (used by .github/workflows/render.yml). Only the drawn test faces are used: never a photo of a real person.
//   node tools/render-shots.mjs http://localhost:5190 shots
// Needs the `playwright` package and its Chromium, which the workflow installs outside the project's own dependencies.
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:5190', out = 'shots', only = '', herOnly = ''] = process.argv.slice(2); // only: a comma list of the faces to render (default all); herOnly: the same for Character > Female (HER below; 'none' for none)
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1 });
const log = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { log.push(`${m.type()}: ${m.text()}`); console.log(`page ${m.type()}: ${m.text().slice(0, 400)}`); } });
page.on('pageerror', (e) => { log.push(`pageerror: ${e.message}`); console.log(`pageerror: ${e.message}`); });
await page.goto(`${base}/body-test.html`);
await page.waitForFunction(() => window.bodyTest, null, { timeout: 120000 });
await page.addStyleTag({ content: '#fps, aside { display: none !important; } body { grid-template-columns: 1fr !important; }' });
await page.evaluate(() => { window.bodyTest.pause(); window.bodyTest.avatar.setReducedMotion(true); window.dispatchEvent(new Event('resize')); });

// what hair.py reads from a photo of dark hair combed back with grey in it (the sample in test/hair.test.js; numbers only, no photo)
const COMBED = { line: [1.11, 1.15, 1.13, 0.98], outline: [1.15, 1.19, 1.2, null, 1.1, 1.22, 1.19], volume: 1, side: 1.15, low: 0.18, soft: 0.1, color: [21, 3.6, 5.7], light: 18.6, comb: [72, -37, -40, 12, null], contrast: 6.4 };
// the outline of a typical narrow face as the landmark model reads it (the sample in test/headfit.test.js; numbers only, no photo)
const OVAL = { rows: [-0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4], half: [1.01, 1.03, 1.04, 1.03, 1.01, 0.98, 0.93, 0.85, 0.72], chin: 1.81, top: 0.75 };
// two faces made by the 3D face model itself (identity weights; computer-made, not real people): a round one and a long one. Each is rendered with the
// outline fit alone (its outline read off its own 3D points, as the backend reads a photo) and with the face model fitted to its 3D points.
const PERSONS = {"round":[0.77,0.96,0.2,-1.06,-1.15,-1.08,-2,-0.59,-0.52,0.79,1.51,1.95,-0.87,-1.84,-0.02,0.46,-0.81,0.32,1.12,-0.56,-0.16,0,-0.55,2,1.34,0.04,0.61,-1.11,-0.97,-0.27,0.6,-0.27,0.85,-0.25,-0.73,0.45,-0.46,0.45,1.05,0.67,-1.2,1.36,-0.11,1.47,0.22,-0.29,1.91,-0.79,1.68,-0.33],"long":[0.44,1.73,-0.51,1.83,-0.57,0.92,1.2,0.1,-0.21,-0.92,-1.19,-1,-1.43,0.26,-0.91,-0.79,0.8,0.47,-1.51,-0.19,1.07,-0.89,1.64,-0.96,-1.83,0.8,0.03,-0.42,-0.48,1.34,-0.63,0,0.33,-1.21,0.04,-1.52,-1.16,-0.43,-0.46,0.61,0.52,-0.13,0.81,-0.4,-0.87,-0.87,0.16,-0.67,0.05,0.43]};
const OVAL_POINTS = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
/** The face outline as backend/tools/oval_worker.py measures it, from 3D points in eye distances (x right, y down). */
function ovalOf(mesh) {
  const rows = OVAL.rows, poly = OVAL_POINTS.map((i) => mesh[i]), half = [];
  for (const y of rows) {
    const xs = [];
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a[1] - y) * (b[1] - y) < 0) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }
    half.push(xs.length >= 2 ? (Math.max(...xs) - Math.min(...xs)) / 2 : null);
  }
  return { rows, half, chin: mesh[152][1], top: -mesh[10][1] };
}
const FACES = { shipped: null, combed: { hair: COMBED }, test: { hard: false }, hard: { hard: true }, fitted: { hard: true, fit: OVAL }, round: { hard: true, fit: OVAL, baseline: { face_ratio: 0.86 } }, short: { hard: true, fit: { ...OVAL, chin: 1.55 } }, ...Object.fromEntries(Object.keys(PERSONS).flatMap((p) => [[`${p}-outline`, { hard: true, person: p }], [`${p}-model`, { hard: true, person: p, model: true }]])) }; // short: the same face read with a short chin // round: the same face measured as round (width / height 0.86) in the photo
const VIEWS = { front: 'Face front', three: 'Face three-quarter', side: 'Face side', body: 'Front', close: [0, 0.3], 'close-three': [35, 0.3], back: [150, 0.45] };
FACES.wavy = { hard: true, style: 'wavy' }; // a built-in style with long ribbons
// hair lying close to the head and hair that is full at the sides, as hair.py would read them (drawn numbers, the same as in test/hairvolume.test.js)
const HAIR_BASE = { line: [1.1, 1.1, 1.0, 0.85], top: 1.82, low: -0.5, soft: 0.08, light: 15, color: [24, 4, 6] };
FACES['flat-hair'] = { hair: { ...HAIR_BASE, volume: 1.0, side: 1.14, outline: [1.2, 1.25, 1.25, 1.25, 1.25, 1.25, 1.2] } };
FACES['full-hair'] = { hair: { ...HAIR_BASE, volume: 1.35, side: 1.45, outline: [1.55, 1.58, 1.5, 1.45, 1.5, 1.58, 1.55] } };
// women, with the drawn woman's face (testFace.js) and hair as hair.py would read it at three lengths: short (ends above the ears), to the chin, and long
// (beside the face down to where the photo's window ends, 1.6 eye distances below the eyes); `spec` is more of the spec (figure: the body's shape)
const WOMAN_HAIR = { line: [1.02, 0.98, 0.9, 0.74], top: 1.84, soft: 0.07, light: 14, color: [22, 5, 8], volume: 1.12, side: 1.26, outline: [1.32, 1.36, 1.3, 1.26, 1.3, 1.36, 1.32], contrast: 4 };
const WOMAN = { woman: true, spec: { figure: 'female' } };
Object.assign(FACES, {
  'woman-long': { ...WOMAN, hair: { ...WOMAN_HAIR, low: 1.58 } }, 'woman-chin': { ...WOMAN, hair: { ...WOMAN_HAIR, low: 1.05 } }, 'woman-short': { ...WOMAN, hair: { ...WOMAN_HAIR, low: 0.25, volume: 1.02, side: 1.16, outline: [1.22, 1.26, 1.24, 1.2, 1.24, 1.26, 1.22] } },
  'woman-styled': { ...WOMAN, style: 'long' }, 'woman-wavy': { ...WOMAN, style: 'longwavy' }, 'woman-ponytail': { ...WOMAN, style: 'ponytail' }, 'woman-body': { body: true, spec: { figure: 'female', hair_style: 'long' } },
});
const WOMAN_VIEWS = { 'woman-long': ['front', 'three', 'side', 'body', 'back', 'close-three'], 'woman-chin': ['front', 'three', 'side', 'back'], 'woman-short': ['front', 'three', 'side'],
  'woman-styled': ['front', 'three', 'side', 'body', 'back'], 'woman-wavy': ['front', 'three', 'back'], 'woman-ponytail': ['three', 'side'], 'woman-body': ['body', 'side', 'three'] };
Object.assign(VIEWS, { pores: [28, 0.17], 'hair-close': [65, 0.3, 0.07] }); // pores: the cheek and nose up close; hair-close: the side of the hair from above the ear
const shapes = [];
for (const [face, given] of Object.entries(FACES)) {
  if (only && !only.split(',').includes(face)) continue;
  let opts = given;
  if (given?.person) { // the made-up face's 3D points, and its outline read from them
    const mesh = await page.evaluate((id) => window.bodyTest.meshOf(id), PERSONS[given.person]);
    opts = { hard: true, fit: ovalOf(mesh), faceMesh: given.model ? mesh : null };
  }
  await page.evaluate((o) => {
    document.getElementById('face').checked = !!o && (!o.hair || !!o.woman) && !o.body;
    document.getElementById('hard').checked = !!o?.hard;
    document.getElementById('woman').checked = !!o?.woman;
    const t = window.bodyTest;
    t.fit = o?.fit ?? null;
    t.faceMesh = o?.faceMesh ?? null;
    t.baseline = o?.baseline ?? null;
    t.spec = o?.spec ?? null;
    t.rig.setPhotoHair?.(o?.hair ?? null);
    t.look();
    if (o?.hair || o?.style) t.rig.applySpec({ ...(o.spec ?? {}), skin_tone: document.getElementById('skin').value, hair_style: o.style ?? 'photo', hair_color: '#2b211c' });
  }, opts);
  if (given?.person) { // whether the face model shaped the head, for the record next to the pictures
    const state = await page.evaluate(() => { const s = window.bodyTest.faceShape(); return s && { used: s.used, reason: s.reason ?? null, rms: s.fit?.rms ?? null, yaw: s.fit?.yaw ?? null }; });
    shapes.push(`${face}: ${JSON.stringify(state)}`);
  }
  for (const [name, view] of Object.entries(VIEWS)) {
    if (WOMAN_VIEWS[face]) { if (!WOMAN_VIEWS[face].includes(name)) continue; } else if (['body', 'back', 'close-three'].includes(name) && !['shipped', 'combed'].includes(face) && !face.endsWith('-hair')) continue;
    if ((['fitted', 'round', 'short'].includes(face) || FACES[face]?.person) && !['front', 'three', 'side', 'close'].includes(name)) continue;
    if ((face === 'combed' || face.endsWith('-hair')) && ['close', 'body'].includes(name)) continue;
    if (name === 'pores' && !['shipped', 'hard'].includes(face)) continue;
    if (name === 'hair-close' && !['shipped', 'combed', 'wavy'].includes(face) && !face.endsWith('-hair')) continue;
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
      const t0 = Date.now();
      await page.locator('#stage').screenshot({ path: file, timeout: 180000 }); // software drawing: long hair takes a while
      if (Date.now() - t0 > 10000) console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      console.log('saved', file);
    }
  }
}
// ---- Character > Female (body-test.html?body=female): her own hair, the built styles hung on her, and Dress up. Her head is lower than his: the
// close views look 7 cm lower. `look`: a Dress-up look (wardrobe.js); `woman`: the drawn woman's face as the photo face.
const DRESS = { layer: 'jacket', layerColor: '#2f4f7a', hat: 'beanie', hatColor: '#c0392b', necklace: 'pearls', earrings: 'hoops', bottom: 'skirt', bottomColor: '#3b2a4a', legs: 'bare', shoeColor: '#8a1c2b', wrist: 'bangles' };
const DRESS2 = { topColor: '#e8e1d0', topPattern: 'stripes', topColor2: '#1f3b73', bottomColor: '#24262b', shoeColor: '#f2f2f2', hat: 'cap', hatColor: '#18b59b', eyewear: 'round', eyeColor: '#1b1d22', wrist: 'watch', rings: 'band', print: 'HELLO' };
const HER = {
  'her-own': { views: ['front', 'three', 'side', 'back', 'body'] }, 'her-long': { style: 'long', views: ['front', 'three', 'side', 'back', 'body', 'body-back'] },
  'her-longwavy': { style: 'longwavy', views: ['three', 'back', 'body'] }, 'her-bob': { style: 'bob', views: ['front', 'three', 'side', 'back'] },
  'her-photo-long': { style: 'long', woman: true, views: ['front', 'three'] }, 'her-dress': { style: 'long', look: DRESS, views: ['body', 'body-three', 'body-back', 'three'] },
  'her-dress2': { look: DRESS2, views: ['body', 'body-three', 'front', 'close-three'] }, 'her-hoodie': { look: { layer: 'hoodie', layerColor: '#4cc46a', bottom: 'longskirt', bottomColor: '#5a3825', neckwear: 'scarf' }, views: ['body', 'body-three'] },
};
const HER_VIEWS = { front: [0, 0.62], three: [40, 0.62], side: [90, 0.62], back: [150, 0.45], 'close-three': [35, 0.3], body: 'Front', 'body-three': 'Three-quarter', 'body-back': 'Back' };
const herScenes = Object.keys(HER).filter((k) => herOnly !== 'none' && (!herOnly ? !only : herOnly.split(',').includes(k)));
if (herScenes.length) {
  await page.goto(`${base}/body-test.html?body=female`);
  await page.waitForFunction(() => window.bodyTest, null, { timeout: 120000 });
  await page.addStyleTag({ content: '#fps, aside { display: none !important; } body { grid-template-columns: 1fr !important; }' });
  await page.evaluate(() => { window.bodyTest.pause(); window.bodyTest.avatar.setReducedMotion(true); window.dispatchEvent(new Event('resize')); });
}
for (const name of herScenes) {
  const o = HER[name];
  await page.evaluate((o) => {
    const t = window.bodyTest;
    document.getElementById('face').checked = !!o.woman; document.getElementById('woman').checked = !!o.woman; document.getElementById('hard').checked = false;
    t.spec = { hair_style: o.style ?? 'ponytail', hair_color: '#2b211c' };
    t.look();
    t.rig.wear(o.look ?? {});
  }, o);
  for (const view of o.views) {
    for (const side of view === 'side' ? [1, -1] : [1]) {
      await page.evaluate(([v, s]) => {
        const t = window.bodyTest, c = t.stage.camera, ctl = t.stage.controls;
        if (Array.isArray(v)) { const [az, d] = v, a = az * s * Math.PI / 180; c.near = 0.01; c.updateProjectionMatrix(); ctl.target.set(0, 1.6, 0.08); c.position.set(d * Math.sin(a), 1.61, 0.08 + d * Math.cos(a)); ctl.update(); }
        else t.setView(t.VIEWS[v]);
        for (let i = 0; i < 6; i++) t.step(1 / 30);
        t.draw();
      }, [HER_VIEWS[view], side]);
      await page.waitForTimeout(300);
      const file = `${out}/${name}-${view}${side < 0 ? '-other' : ''}.png`, t0 = Date.now();
      await page.locator('#stage').screenshot({ path: file, timeout: 180000 });
      if (Date.now() - t0 > 10000) console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      console.log('saved', file);
    }
  }
}
fs.writeFileSync(`${out}/console.txt`, log.join('\n') || 'no errors or warnings');
fs.writeFileSync(`${out}/face-shape.txt`, shapes.join('\n'));
console.log(log.length ? log.join('\n') : 'no console errors');
await browser.close();
