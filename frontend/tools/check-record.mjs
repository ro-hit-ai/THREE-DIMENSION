// Checks the stage's Record button in the real app page in headless Google Chrome (used by .github/workflows/render-record.yml):
// it records live while three made-up sounds play (tones, no voices or photos), then reads the finished MP4 back in the page and checks
// that each tone is in the file at the right moment:
//   - "before": a sound file that was already playing when Record was pressed (taken in from that moment),
//   - "file":   a sound file started during the recording and reported to record/hooks.js, as the conversation's lines would be,
//   - "stream": a live MediaStream played by an element, as a live room's other voice is (taken in as it is heard).
//   node tools/check-record.mjs http://localhost:5191 shots
// Needs the `playwright` package and Google Chrome (H.264 and AAC encoders), which the workflow sets up outside the project's dependencies.
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:5191', out = 'shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }); // a made-up microphone, allowed without asking
const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1 });
const log = [], outside = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().startsWith('Failed to load resource')) { log.push(`${m.type()}: ${m.text()}`); console.log(`page ${m.type()}: ${m.text().slice(0, 300)}`); } }); // no backend runs: its calls fail
page.on('pageerror', (e) => { log.push(`pageerror: ${e.message}`); console.log(`pageerror: ${e.message}`); });
page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['blob:', 'data:'].includes(u.protocol)) outside.push(r.url()); });

const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };

await page.goto(`${base}/`);
await page.waitForSelector('#stage-record', { timeout: 60000 });
await page.waitForFunction(() => document.querySelector('#stage canvas'), null, { timeout: 60000 });
await page.waitForTimeout(8000); // the body loads
check('the browser can record', await page.evaluate(() => typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined'));

// the tones: a sound file of `seconds` at `hz` (WAV made in the page), and a live stream that is silent except for a beep
await page.evaluate(async () => {
  const wav = (hz, seconds, rate = 48000) => {
    const n = Math.round(seconds * rate), b = new DataView(new ArrayBuffer(44 + n * 2));
    const text = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 0.3 * 32767), true);
    return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  };
  const hooks = await import('/src/record/hooks.js');
  const t = (window.recordCheck = { hooks, times: {}, heard: [] });
  hooks.onRecording((on) => t.heard.push({ on, at: performance.now() })); // when the recording really begins and ends
  t.before = new Audio(wav(1700, 40)); // playing before Record is pressed (long enough to last past the encoder's start)
  await t.before.play();
  hooks.recordAudio(t.before, { label: 'before' });
  t.fileUrl = wav(500, 0.5);
  const ctx = new AudioContext(), osc = ctx.createOscillator(), gate = ctx.createGain(), dest = ctx.createMediaStreamDestination();
  osc.frequency.value = 1000; gate.gain.value = 0; osc.connect(gate); gate.connect(dest); osc.start();
  t.ctx = ctx; t.gate = gate;
  t.streamEl = Object.assign(document.createElement('audio'), { srcObject: dest.stream });
  document.body.appendChild(t.streamEl);
  await t.streamEl.play();
});

await page.click('#stage-record');
await page.waitForFunction(() => document.querySelector('#stage-record').getAttribute('aria-pressed') === 'true', null, { timeout: 30000 });
await page.evaluate(() => { const t = window.recordCheck; t.pressed = performance.now(); t.hooks.recordAudio(t.streamEl, { label: 'stream' }); });
check('the stage button shows that it records', await page.evaluate(() => window.recordCheck.hooks.isRecording()));
// 0.8 s in: the file; 1.8 s in: the stream beeps for 0.4 s (both measured from the same moment, so only the gap between them is checked)
await page.evaluate(async () => {
  const t = window.recordCheck, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(800);
  const a = new Audio(t.fileUrl);
  t.hooks.recordAudio(a, { label: 'file' });
  t.times.file = performance.now();
  await a.play();
  await wait(1000 - (performance.now() - t.times.file));
  const now = t.ctx.currentTime;
  t.gate.gain.setValueAtTime(0.9, now); t.gate.gain.setValueAtTime(0, now + 0.4); // with the 0.3 of the first sound: more than full loudness
  t.times.stream = performance.now();
});
await page.screenshot({ path: `${out}/recording.png` });
await page.waitForTimeout(1800);
const beforeNow = await page.evaluate(() => { const t = window.recordCheck; t.stopped = performance.now(); return { paused: t.before.paused, time: t.before.currentTime }; });
await page.click('#stage-record');
await page.waitForFunction(() => !document.getElementById('record-result').hidden || document.getElementById('record-status').dataset.kind === 'error', null, { timeout: 60000 });
const status = await page.evaluate(() => document.getElementById('record-status').textContent);
check('a video was made', await page.evaluate(() => !document.getElementById('record-result').hidden), status);
await page.screenshot({ path: `${out}/result.png` });
const finish = async () => {
  fs.writeFileSync(`${out}/checks.txt`, `${checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.name}${c.detail ? `: ${c.detail}` : ''}`).join('\n')}\n\nPage messages:\n${log.join('\n')}\n`);
  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  console.log(`${checks.length - failed.length} of ${checks.length} checks pass`);
  process.exit(failed.length ? 1 : 0);
};
if (!checks.at(-1).ok) await finish();

// read the file back: picture size and length, a picture from the middle, and when each tone starts and ends in its sound
const r = await page.evaluate(async () => {
  const t = window.recordCheck, video = document.getElementById('record-video');
  const bytes = await (await fetch(video.src)).arrayBuffer();
  const head = new TextDecoder().decode(new Uint8Array(bytes, 4, 8)), all = new TextDecoder('latin1').decode(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 200000)));
  const codec = all.includes('Opus') && all.includes('dOps') ? 'Opus' : all.includes('mp4a') ? 'AAC' : 'none';
  await new Promise((ok, no) => { if (video.readyState >= 1) ok(); else { video.onloadedmetadata = ok; video.onerror = () => no(new Error('the video does not open')); } });
  video.currentTime = 1.5; await new Promise((ok) => { video.onseeked = ok; });
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), g = c.getContext('2d');
  g.drawImage(video, 0, 0, 64, 36);
  const px = g.getImageData(0, 0, 64, 36).data; let lo = 255, hi = 0;
  for (let i = 0; i < px.length; i += 4) { const v = (px[i] + px[i + 1] + px[i + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.slice(0));
  const s = sound.getChannelData(0), rate = sound.sampleRate, win = Math.round(rate * 0.01);
  const hann = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (win - 1)));
  const power = (hz, at) => { // Goertzel over one 10 ms window, Hann-weighted so other tones do not leak in
    const k = 2 * Math.cos((2 * Math.PI * hz) / rate); let a = 0, b = 0;
    for (let i = 0; i < win; i++) { const x = s[at + i] * hann[i] + k * a - b; b = a; a = x; }
    return (2 * Math.sqrt(Math.max(0, a * a + b * b - k * a * b))) / win; // a full-scale tone reads about 0.5
  };
  const span = (hz) => { // the first stretch where the tone is heard (gaps of one window allowed)
    let first = null, last = null;
    for (let at = 0; at + win <= s.length; at += win) {
      if (power(hz, at) > 0.03) { first ??= at / rate; last = (at + win) / rate; } else if (first !== null && at / rate - last > 0.02) break;
    }
    return { first, last };
  };
  let peak = 0; for (const v of s) peak = Math.max(peak, Math.abs(v));
  return { head, codec, width: video.videoWidth, height: video.videoHeight, duration: video.duration, soundSeconds: sound.duration, spread: hi - lo, peak,
    tones: { before: span(1700), file: span(500), stream: span(1000) }, pressedFor: (t.heard.at(-1).at - t.heard[0].at) / 1000, heard: t.heard.map((h) => h.on), gap: (t.times.stream - t.times.file) / 1000, mb: bytes.byteLength / 1e6,
    share: !!document.getElementById('record-share'), placed: t.hooks.lastRecording()?.placed, firstPicture: t.hooks.lastRecording()?.first, playing: t.hooks.playingNow().map((x) => x.label) };
});
console.log(JSON.stringify(r, null, 1));
check('it is an MP4 file', r.head.startsWith('ftyp'), `${r.head}, sound ${r.codec}`);
check('1280 x 720 pictures', r.width === 1280 && r.height === 720, `${r.width} x ${r.height}`);
check('features hear the start and the end of the recording, once each', r.heard.join() === 'true,false', r.heard.join());
check('as long as the recording, from its first picture', Math.abs(r.duration - (r.pressedFor - r.firstPicture)) < 0.25, `${r.duration.toFixed(2)} s in the file, ${r.pressedFor.toFixed(2)} s from start to end, first picture after ${r.firstPicture.toFixed(2)} s`);
const live = r.placed?.find((p) => p.kind === 'stream');
if (live) console.log(`sound clock in this browser: ${(live.seconds / (r.duration - live.start)).toFixed(2)} x real time (1.00 with a real sound card; headless Chrome without one can run fast)`);
check('a picture from the middle shows the stage (not one colour)', r.spread > 20, `brightness ${r.spread.toFixed(0)} apart`);
check('the sound that was already playing is in from the start', r.tones.before.first !== null && r.tones.before.first < 0.1 && r.tones.before.last > r.duration - 0.3, JSON.stringify(r.tones.before));
check('the sound file started during the recording is in, for about its length', r.tones.file.first !== null && Math.abs(r.tones.file.last - r.tones.file.first - 0.5) < 0.08, JSON.stringify(r.tones.file));
check('the live stream is in, for about its length', r.tones.stream.first !== null && Math.abs(r.tones.stream.last - r.tones.stream.first - 0.4) < 0.08, JSON.stringify(r.tones.stream));
const gap = r.tones.stream.first - r.tones.file.first;
check('the stream comes where it was heard, after the file', r.tones.file.first !== null && r.tones.stream.first !== null && Math.abs(gap - r.gap) < 0.1, `${gap?.toFixed(3)} s in the file, ${r.gap.toFixed(3)} s in the page`);
check('two sounds louder together than full loudness are cut at the top (the encoder may ring a little past it; uncut they would reach 1.2)', r.peak <= 1.12, r.peak.toFixed(3));
check('a Share button is made (shown only where the browser can share files)', r.share);
check('the page asked nothing of any computer but this one', outside.length === 0, outside.slice(0, 3).join(' '));
check('no errors on the page', !log.some((l) => l.startsWith('pageerror')), log.filter((l) => l.startsWith('pageerror')).join(' | '));


// ---- part 2: the features' own sound, through their own code: a conversation line (conversation/panel.js openAudio), the other person's
// voice in a live room (rooms/voice.js playRemote, wrapped by rooms/record.js) and the microphone (voice.setMic; Chrome's made-up microphone)
await page.evaluate(async () => {
  const t = window.recordCheck;
  t.heard.length = 0;
  t.conversation = await import('/src/conversation/panel.js');
  const { createRoomVoice } = await import('/src/rooms/voice.js'), { recordRoomVoices } = await import('/src/rooms/record.js');
  t.voice = createRoomVoice(); recordRoomVoices(t.voice);
  t.before.pause();
  t.osc2 = t.ctx.createOscillator(); t.gate2 = t.ctx.createGain(); t.dest2 = t.ctx.createMediaStreamDestination();
  t.osc2.frequency.value = 1200; t.gate2.gain.value = 0; t.osc2.connect(t.gate2); t.gate2.connect(t.dest2); t.osc2.start();
  const n = Math.round(0.5 * 48000), b = new DataView(new ArrayBuffer(44 + n * 2)), text = (at, x) => [...x].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 48000, true); b.setUint32(28, 96000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 600 * i) / 48000) * 0.3 * 32767), true);
  t.lineUrl = URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
});
await page.click('#record-discard'); // the first video's box is in front of the button
await page.click('#stage-record');
await page.waitForFunction(() => document.querySelector('#stage-record').getAttribute('aria-pressed') === 'true', null, { timeout: 30000 });
const micOk = await page.evaluate(async () => {
  const t = window.recordCheck, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(600);
  t.times.line = performance.now();
  t.conversation.openAudio({ audio_url: t.lineUrl }, () => 0.02).play();
  await wait(1000 - (performance.now() - t.times.line));
  t.voice.playRemote(t.dest2.stream); // their voice comes in on the line
  const now = t.ctx.currentTime; t.gate2.gain.setValueAtTime(0.3, now + 0.1); t.gate2.gain.setValueAtTime(0, now + 0.5);
  t.times.remote = performance.now() + 100;
  await wait(900);
  let mic = 'on';
  try { await t.voice.setMic(true); } catch (e) { mic = `refused: ${e.name}`; }
  await wait(1200);
  return mic;
});
await page.click('#stage-record');
await page.waitForFunction(() => !document.getElementById('record-result').hidden || document.getElementById('record-status').dataset.kind === 'error', null, { timeout: 60000 });
check('part 2: a video was made', await page.evaluate(() => !document.getElementById('record-result').hidden), await page.evaluate(() => document.getElementById('record-status').textContent));
const r2 = await page.evaluate(async () => {
  const t = window.recordCheck, video = document.getElementById('record-video');
  const bytes = await (await fetch(video.src)).arrayBuffer();
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.slice(0));
  const s = sound.getChannelData(0), rate = sound.sampleRate, win = Math.round(rate * 0.01);
  const hann = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (win - 1)));
  const power = (hz, at) => { const k = 2 * Math.cos((2 * Math.PI * hz) / rate); let a = 0, b = 0; for (let i = 0; i < win; i++) { const x = s[at + i] * hann[i] + k * a - b; b = a; a = x; } return (2 * Math.sqrt(Math.max(0, a * a + b * b - k * a * b))) / win; };
  const span = (hz) => { let first = null, last = null; for (let at = 0; at + win <= s.length; at += win) { if (power(hz, at) > 0.03) { first ??= at / rate; last = (at + win) / rate; } else if (first !== null && at / rate - last > 0.02) break; } return { first, last }; };
  const playingBefore = t.hooks.playingNow().map((x) => x.label);
  await t.voice.setMic(false); t.voice.playRemote(null);
  return { line: span(600), remote: span(1200), gap: (t.times.remote - t.times.line) / 1000, placed: t.hooks.lastRecording()?.placed, playingBefore, playingAfter: t.hooks.playingNow().map((x) => x.label) };
});
console.log(JSON.stringify({ micOk, ...r2 }, null, 1));
log.unshift(JSON.stringify({ micOk, ...r2 }, null, 1));
check('part 2: the conversation line is in, for about its length', r2.line.first !== null && Math.abs(r2.line.last - r2.line.first - 0.5) < 0.08, JSON.stringify(r2.line));
check('part 2: the other person\'s voice in a live room is in, for about its length', r2.remote.first !== null && Math.abs(r2.remote.last - r2.remote.first - 0.4) < 0.08, JSON.stringify(r2.remote));
const gap2 = r2.remote.first - r2.line.first;
check('part 2: their voice comes where it was heard, after the line', r2.line.first !== null && r2.remote.first !== null && Math.abs(gap2 - r2.gap) < 0.12, `${gap2?.toFixed(3)} s in the file, ${r2.gap.toFixed(3)} s in the page`);
check('part 2: the microphone is in the video too (three live streams: part 1\'s, still playing, their voice and the microphone)', micOk === 'on' && r2.placed?.filter((p) => p.kind === 'stream').length === 3, `${micOk}; ${JSON.stringify(r2.placed)}`);
check('part 2: their voice and the microphone are let go when the call ends', !r2.playingAfter.some((l) => /^(voice of|microphone)/.test(l)) && r2.playingBefore.some((l) => l.startsWith('voice of')), `${r2.playingBefore.join(', ')} -> ${r2.playingAfter.join(', ') || 'nothing'}`);

log.unshift(JSON.stringify({ ...r, beforeNow }, null, 1));
console.log('first sound just before Stop:', JSON.stringify(beforeNow));
await finish();
