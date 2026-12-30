// Meeting Noor (docs/STORY.md, "A scene one plays"): the rules played by hand, and what the page and the street do with them.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { FAST, LEAST, LIPS, READY, SHY, WAY, createBlow, createMeeting, readFor } from '../src/story/meeting.js';
import { LAST_CIRCUS } from '../src/story/lastCircus.js';
import { LAST_ROAR } from '../src/story/lastRoar.js';
import { castOf } from '../src/story/stories.js';
import { PAUSE, createTale } from '../src/story/tale.js';

const H = LAST_CIRCUS.scenes.noor.heard, DT = 1 / 30;
function meet(o = {}) { const got = [], m = createMeeting({ words: { ...H, lost: H.lost.whistle }, onHere: () => got.push('here'), onWish: (id) => got.push(id), onReach: () => got.push('reach'), ...o }); return { m, got, run(s, v = 0) { for (let t = 0; t < s; t += DT) { if (v) m.stir(typeof v === 'function' ? v(t) : v); m.tick(DT); } } }; }
const near = () => { const x = meet(); x.run(14); assert.ok(x.m.here); return x; };

test('who keeps still sees him come, all the way, in about ten seconds; looking round slowly does not scare him', () => {
  const a = meet(); assert.equal(a.m.left, WAY); a.run(6); assert.ok(a.m.left < 5 && a.m.left > 2); a.run(7); assert.deepEqual([a.m.here, a.m.left, a.m.shied, a.got], [true, 0, 0, ['here']]);
  const b = meet(); b.run(8, FAST * 0.4); assert.equal(b.m.shied, 0); assert.ok(b.m.left < 4);
});

test('moving fast makes him back off a little, and then he comes again; Zoya says why, then a hint does', () => {
  const { m, run } = meet(); run(5); const was = m.left; run(0.6, 1.5); assert.equal(m.state, 'backs'); assert.equal(m.line.text, H.shy.text); run(1.2); assert.ok(m.left > was + 1 && m.left <= was + SHY + 0.1); assert.equal(m.hint, '');
  run(5); assert.equal(m.state, 'comes'); run(1, 2); assert.equal(m.hint, H.still); run(16); assert.ok(m.here); assert.equal(m.hint, '');
});

test('whoever cannot keep still meets him too, and his light gets weak but never goes out', () => {
  const { m, run } = meet(); run(80, () => 1.4); assert.ok(m.here, `${m.left} m`); run(400); assert.ok(Math.abs(m.light - LEAST) < 1e-9); assert.equal(m.decided, null, 'nobody decides for us');
});

test('what one says passes by itself and can be read; after some seconds of nothing there is a hint, and it goes when something is touched', () => {
  const { m, run } = meet(), said = new Set(); while (!m.here) run(DT); run(DT); assert.equal(m.line.text, H.here[0].text); for (let i = 0; i < 40; i++) { if (m.line) said.add(m.line.text); run(0.5); } assert.deepEqual([...said], H.here.map((l) => l.text)); assert.equal(m.line, null);
  assert.equal(m.hint, H.lost.whistle); m.press('home'); assert.equal(m.hint, ''); for (const l of H.here) assert.ok(readFor(l.text) >= l.text.length / 17, 'slow enough to read');
});

test('a thing is held to its end; let go before, it goes back, and a tap says so', () => {
  const { m, run, got } = near(); m.press('home'); run(0.3); m.release(); assert.equal(m.hint, H.short); assert.ok(m.far('home') > 0.2); run(1); assert.equal(m.far('home'), 0);
  m.press('light'); run(0.6); m.press('free'); run(1.2); assert.deepEqual(got, ['here', 'free']); assert.equal(m.far('light'), 0); run(3); assert.equal(m.far('free'), 1, 'it stays, as a wish'); m.press('home'); run(0.3); m.release(); run(1); assert.deepEqual([m.far('free'), m.far('home'), m.wish.me], [1, 0, 'free'], 'also when something else is only touched'); m.press('home'); run(1.2); assert.deepEqual(got.slice(1), ['free', 'home'], 'one can change one’s mind'); assert.ok(m.far('free') < 1);
  m.decide('home'); m.press('free'); run(2); assert.deepEqual([m.far('home'), m.far('free'), m.line, m.held], [1, 0, null, null]);
  const early = meet(); early.m.press('free'); early.run(1.2); assert.deepEqual(early.got, [], 'not before he is here');
});

test('the whistle: at the lips the microphone is asked for once; blowing does it; without one, holding does; nobody blows: it is off again', () => {
  const a = near(); a.m.press('call'); a.run(2); assert.deepEqual(a.got, ['here', 'reach']); assert.ok(Math.abs(a.m.far('call') - LIPS) < 1e-9); a.m.release(); a.run(1); assert.ok(a.m.far('call') > 0.5, 'while the browser asks'); a.m.ears(true); assert.ok(a.m.listens); a.run(1); a.m.blown(); assert.deepEqual(a.got, ['here', 'reach', 'call']);
  const b = near(); b.m.press('call'); b.run(1); b.m.release(); b.m.ears(false); assert.equal(b.m.hint, H.noears); b.run(2); assert.equal(b.m.far('call'), 0); b.m.press('call'); b.run(1.3); assert.deepEqual(b.got, ['here', 'reach', 'call']);
  const c = near(); c.m.press('call'); c.run(1); c.m.release(); c.m.ears(true); c.run(READY + 1.5); assert.deepEqual([c.m.listens, c.m.far('call')], [false, 0]); c.m.press('call'); c.run(1); assert.equal(c.got.filter((x) => x === 'reach').length, 2, 'and again when it is lifted again');
  const d = near(); d.m.blown(); assert.deepEqual(d.got, ['here'], 'no blowing without the whistle at the lips');
});

test('blowing is a rush over some time: not a knock, not a loud room, not the click when it comes on', () => {
  const heard = (list) => { const b = createBlow(); return list.some((v) => b.hear(v, 0.02).blown); }, of = (v, s) => Array(Math.round(s / 0.02)).fill(v), room = of(0.008, 1);
  assert.ok(heard([...room, ...of(0.25, 0.6)])); assert.ok(!heard([...room, ...of(0.6, 0.12), ...room])); assert.ok(!heard(of(0.12, 5)), 'music that is always there'); assert.ok(!heard([...of(0.5, 0.1), ...room])); assert.ok(!heard(of(0.02, 5)));
  assert.ok(heard([...of(0.05, 2), ...of(0.4, 0.6)]), 'also in a room that is not quiet');
});

test('all four things lead to their ends, by the same rules as the buttons; for two, what one wants shows itself to the other', () => {
  for (const [take, fate, end] of [['lamp', 'light', 'light'], ['whistle', 'call', 'answer'], ['lamp', 'home', 'home'], ['whistle', 'free', 'free']]) {
    const t = createTale({ story: LAST_CIRCUS, from: { name: 'noor', picks: { take } }, onPick: (_, o) => x.m.decide(o) }), x = meet({ onHere: () => t.find('near'), onWish: (id) => t.vote(id) }); assert.equal(t.now.step, 'do'); x.run(14); assert.equal(t.now.step, 'choose');
    x.m.press(fate); x.run(1.3); if (fate === 'call') { x.m.ears(false); x.m.press('call'); x.run(1.3); } assert.equal(x.m.decided, fate); t.tick(PAUSE); assert.equal(LAST_CIRCUS.scenes[t.scene].end, end);
  }
  const late = meet(); late.run(2); late.m.hurry(); late.run(11, 2); assert.ok(late.m.here, 'the other one has him already'); const two = near(); two.m.them('home'); assert.ok(two.m.far('home') > 0.4); two.m.them(null); assert.equal(two.m.far('home'), 0);
});

test('only this scene is played so; the microphone is asked for nowhere else, unfiltered, and only its loudness is looked at', () => {
  assert.equal(castOf(LAST_CIRCUS, 'noor'), 'meet'); assert.equal(castOf(LAST_ROAR, 'noor'), 'noor'); assert.equal(LAST_ROAR.scenes.noor.heard, undefined);
  const read = (f) => fs.readFileSync(new URL(`../src/story/${f}`, import.meta.url), 'utf8'), ears = read('ears.js'), page = read('index.js');
  assert.match(ears, /echoCancellation: false, noiseSuppression: false, autoGainControl: false/); assert.doesNotMatch(ears, /MediaRecorder|fetch\(|WebSocket|destination/); assert.match(ears, /getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\)/);
  assert.equal(page.match(/openEars\(\)/g).length, 1); assert.match(/function leave\(\) \{[\s\S]*?\n  \}/.exec(page)[0], /shutEars\(\)/); assert.match(page, /'Choose with buttons'/);
});

test('in the street: he comes out of the dark, backs off facing us, goes to the car, or runs past us; the lamp stays in the hand until the phone needs it', async () => {
  const { createCast } = await import('../src/story/cast.js'), { oldcity } = await import('../src/story/places/oldcity.js'), THREE = await import('three');
  for (const fate of ['home', 'free', 'light']) {
    let carried = null; const avatar = { object3d: new THREE.Group(), bones: {}, bone: () => null, setCarry(c) { carried = c; }, setLookAt() {} }, set = oldcity(), cast = createCast({ avatar }), { m, run } = meet(); set.when('noor', { take: 'lamp' }); cast.begin('meet', set, { meeting: m, keeps: 'lamp' });
    const at = () => cast.actors.get('lion').object3d, go = (s, v) => { for (let t = 0; t < s; t += 0.05) { run(DT, v); m.tick(0.02); set.meet(m.here && !m.decided, (id) => m.far(id), m.light); cast.update(0.05, { step: 'do' }, false); cast.late(0.05); set.update(0.05); } };
    assert.ok(at().position.z < -11); go(5); const z = at().position.z; assert.ok(z > -9); go(1.5, 2); assert.ok(at().position.z < z + 1 && Math.cos(at().rotation.y) > 0.9, 'he looks at us while he backs off'); go(16); assert.ok(at().position.distanceTo(new THREE.Vector3(...set.spots.lion.slice(0, 3))) < 0.05);
    assert.ok(carried?.k > 0.99, 'the lamp is in the hand'); m.press(fate); go(0.6); if (fate === 'home') assert.ok(set.group.getObjectByName('way of light').visible); m.press(fate); go(1.2); m.decide(fate); go(2.4);
    if (fate === 'home') assert.ok(at().position.x < -0.4 && at().position.z < -4); if (fate === 'free') assert.ok(at().position.z > 1); if (fate === 'light') { cast.begin('light', set, { keeps: 'lamp' }); cast.update(0.05, { step: 'read', by: null }, false); assert.ok(carried); for (let i = 0; i < 40; i++) { cast.update(0.05, { step: 'read', by: 'Zoya' }, false); cast.late(0.05); } assert.notEqual(carried?.grip?.[0], 0.75, 'the phone has the hand'); assert.ok(carried); }
    cast.dispose(); set.dispose(); assert.equal(carried, null);
  }
});

test('a body that comes before the first scene gets the lamp too', async () => {
  const { createCast } = await import('../src/story/cast.js'), { oldcity } = await import('../src/story/places/oldcity.js'), THREE = await import('three');
  const who = () => { const a = { object3d: new THREE.Group(), bones: {}, bone: () => null, has: null, setCarry(c) { a.has = c; }, setLookAt() {} }; return a; }, first = who(), own = who(), set = oldcity(), cast = createCast({ avatar: first });
  cast.wears(own); cast.begin('below', set, { keeps: 'lamp' }); for (let i = 0; i < 40; i++) { cast.update(0.05, { step: 'read', by: null }, false); cast.late(0.05); } assert.ok(own.has?.k > 0.99); assert.equal(first.has, null); cast.dispose(); set.dispose();
});

test('a body that is loaded late holds what the first one held; the lamp comes into the hand after the phone without being taken away again', async () => {
  const { createCast } = await import('../src/story/cast.js'), { oldcity } = await import('../src/story/places/oldcity.js'), THREE = await import('three');
  const who = () => { const a = { object3d: new THREE.Group(), bones: {}, bone: () => null, has: null, setCarry(c) { a.has = c; }, setLookAt() {} }; return a; }, first = who(), own = who(), set = oldcity(), cast = createCast({ avatar: first }), run = (n, now) => { for (let i = 0; i < n; i++) { cast.update(0.05, now, false); cast.late(0.05); } };
  cast.begin('news', { group: new THREE.Group(), spots: {} }); run(60, { step: 'read', by: 'Zoya' }); const phone = first.has; assert.ok(phone); cast.begin('below', set, { keeps: 'lamp' }); run(80, { step: 'read', by: null }); assert.ok(first.has && first.has !== phone && first.has.k > 0.99, 'the lamp');
  cast.wears(own); run(40, { step: 'read', by: null }); assert.equal(first.has, null); assert.ok(own.has?.k > 0.99); cast.dispose(); assert.equal(own.has, null); set.dispose();
});

test('the page: a body that comes before the first scene is given to the cast as well', () => {
  const page = fs.readFileSync(new URL('../src/story/index.js', import.meta.url), 'utf8'); assert.match(page, /body = getAvatar\(\); cast = createCast\(\{ avatar: body,/); assert.match(page, /function stand\(\) \{ const now = getAvatar\(\); if \(now !== body\) cast\.wears\(now\); body = now;/);
});

test('the page: the camera gets its limits when the meeting is already there, and no comment swallows code', () => {
  const page = fs.readFileSync(new URL('../src/story/index.js', import.meta.url), 'utf8'), begin = /function begin\(name\) \{[\s\S]*?\n  \}/.exec(page)[0]; assert.ok(begin.indexOf('meeting = startMeeting') < begin.indexOf('aim();'));
  for (const f of ['index.js', 'cast.js', 'meeting.js', 'ears.js', 'holo/keepsake.js', 'places/meetingPlace.js']) for (const l of fs.readFileSync(new URL(`../src/story/${f}`, import.meta.url), 'utf8').split('\n')) { const c = / \/\/ (.*)$/.exec(l)?.[1]; if (c) assert.doesNotMatch(c, /;\s*(const |let |if \(|for \(|\w+\.\w+)|\w = .*;/, `${f}: ${c}`); }
});
