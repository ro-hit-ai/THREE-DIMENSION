// An invited friend's photo (friendPhotos.js): sent once, made smaller first; what came of it stays in this browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_SIDE, MOST_BYTES, createFriendPhotos, smaller } from '../src/friendPhotos.js';
import { CONSENT_FRIENDS } from '../src/upload.js';

const answer = () => ({ image: { width: 900, height: 1200 }, faces: [{ box: [1, 2, 3, 4] }], checks: [{ name: 'face', status: 'ok' }], spec: { skin_tone: '#aa8866' }, notes: ['n'], measurements: { face_ratio_raw: 0.8 },
  face: { size: 512, landmarks: { mouth: [0.5, 0.7] }, skin_median: '#aa8866', notes: [], picture: 'data:image/webp;base64,AA' } });
function browser({ keeps = true, reply = () => ({ ok: true, status: 200, body: answer() }), store = new Map(), local = {} } = {}) {
  let n = 0; const sent = [];
  const keep = { get: async (k) => store.get(k), put: async (k, v) => { if (keeps) store.set(k, structuredClone(v)); return keeps; }, remove: async (k) => { store.delete(k); return true; } };
  const storage = { getItem: (k) => local[k] ?? null, setItem(k, v) { local[k] = v; }, removeItem(k) { delete local[k]; } };
  const p = createFriendPhotos({ post: async (b) => { sent.push(b); return reply(); }, keep, storage, shrink: async (f) => f.small ?? null, newId: () => `id${store.size}${n++}` });
  return { p, sent, store, local, again: () => browser({ store, local }).p };
}
const file = { small: 'small', name: 'IMG_1.jpg' };

test('one message, then every step is answered from this browser', async () => {
  const b = browser(), r = await b.p.send(file), { id } = r.body;
  assert.equal(r.status, 201); assert.deepEqual(b.sent, ['small']); assert.equal(r.body.photo_url, undefined, 'the photo itself is kept nowhere'); assert.equal(r.body.faces.length, 1);
  assert.deepEqual((await b.p.spec(id)).body, { spec: answer().spec, notes: ['n'], measurements: { face_ratio_raw: 0.8 } });
  const face = (await b.p.face(id)).body; assert.equal(face.url, answer().face.picture); assert.deepEqual(face.landmarks, answer().face.landmarks);
  const info = (await b.p.info(id)).body; assert.deepEqual(info.faces, []); assert.equal(info.photo_url, answer().face.picture);
  assert.equal(b.sent.length, 1); assert.doesNotMatch(JSON.stringify([...b.store]), /IMG_1|small/);
});
test('next time it is there again as it was left', async () => {
  const b = browser(), { id } = (await b.p.send(file)).body; assert.equal(await b.p.last(), null, 'not on the stage yet');
  b.p.onStage(id); await b.p.change(id, { kind: 'female', spec: { skin_tone: '#111111' }, on: false });
  const r = await b.again().last(); assert.equal(r.id, id); assert.equal(r.kept.kind, 'female'); assert.equal(r.kept.on, false); assert.equal(r.spec.skin_tone, '#aa8866', 'the measured values stay, for Reset');
  b.p.onStage(null); assert.equal(await b.again().last(), null);
});
test('removed is removed, and earlier faces go unless a saved avatar has them', async () => {
  const b = browser(), ids = []; for (let i = 0; i < 3; i++) ids.push((await b.p.send(file)).body.id);
  b.p.onStage(ids[2]); await b.p.tidy(new Set([ids[0], ids[2], undefined])); assert.deepEqual([...b.store.keys()], [`face:${ids[0]}`, `face:${ids[2]}`]);
  assert.equal((await b.p.info(ids[1])).status, 404); assert.equal((await b.p.remove(ids[2])).status, 204); assert.equal(await b.again().last(), null); assert.equal((await b.p.face(ids[2])).status, 404);
});
test('a refusal is handed on, and a private window still shows the avatar', async () => {
  const no = browser({ reply: () => ({ ok: false, status: 422, body: { error: { message: 'No face' }, checks: [] } }) }), r = await no.p.send(file); assert.equal(r.status, 422); assert.equal(no.store.size, 0);
  assert.equal((await no.p.send({})).status, 415); assert.equal(no.sent.length, 1, 'what cannot be opened is not sent');
  const shy = browser({ keeps: false }), { id } = (await shy.p.send(file)).body; assert.equal((await shy.p.spec(id)).ok, true);
});
test('the photo is drawn anew, no larger than needed', async () => {
  const seen = [], doc = { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage: (...a) => seen.push(a.slice(3)) }), toBlob(done, type, q) { done({ size: q > 0.9 ? MOST_BYTES + 1 : 1000, type, q }); } }) };
  const b = await smaller({}, { doc, open: async () => ({ width: 4000, height: 3000 }) }); assert.deepEqual(seen, [[MAX_SIDE, MAX_SIDE * 0.75]]); assert.equal(b.type, 'image/jpeg'); assert.equal(b.q, 0.8);
  await smaller({}, { doc, open: async () => ({ width: 800, height: 600 }) }); assert.deepEqual(seen[1], [800, 600], 'never larger');
  assert.equal(await smaller({}, { doc, open: async () => { throw new Error('heic'); } }), null);
});
test('the friends page has the Photo tab, says where the photo goes, and shows the face to nobody else', () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), css = read('friends.css'), main = read('main.js');
  assert.doesNotMatch(css, /#nav-photo|#upload-panel|#photo-face/); for (const id of ['#side-row', '#head-panel', '.room-photo', '.dating-photos', '.dating-video']) assert.ok(css.includes(id), id);
  assert.match(CONSENT_FRIENDS, /not kept there/); assert.match(CONSENT_FRIENDS, /internet/);
  assert.match(main, /photo: !FRIENDS && photo\.on/); assert.match(main, /storedPhoto = \(\) => \(FRIENDS \? null/); assert.equal(main.match(/=> linkedAvatarId\b/g), null, 'nobody is given the number of a photo directly');
});
