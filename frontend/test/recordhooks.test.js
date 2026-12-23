import test from 'node:test';
import assert from 'node:assert/strict';
import { isRecording, onRecording, playingNow, recordAudio, recordStream, resetHooks, setControl, setSink, startLiveRecording, stopLiveRecording } from '../src/record/hooks.js';
import { joinChunks, streamStart } from '../src/record/capture.js';
import { limit } from '../src/record/recorder.js';
import { recordRoomVoices } from '../src/rooms/record.js';

/** Stand-ins for an audio element and a MediaStream: only what hooks.js uses. */
class FakeAudio extends EventTarget { constructor(src = 'blob:voice') { super(); this.src = src; this.srcObject = null; } }
class FakeTrack extends EventTarget { constructor() { super(); this.readyState = 'live'; } end() { this.readyState = 'ended'; this.dispatchEvent(new Event('ended')); } }
class FakeStream extends EventTarget { constructor(n = 1) { super(); this.tracks = Array.from({ length: n }, () => new FakeTrack()); } getAudioTracks() { return this.tracks; } }
/** A recording that writes down what it is given. */
function fakeSink() {
  const log = [];
  return { log, add: (x) => log.push(['add', x.kind, x.target, x.delay]), remove: (x) => log.push(['remove', x.kind, x.target]) };
}

test('a sound that starts during a recording goes in; one that was playing before goes in when Record is pressed', () => {
  resetHooks();
  const before = new FakeAudio('blob:before');
  recordAudio(before, { delay: 0.02, label: 'speech' });
  assert.equal(isRecording(), false);
  const sink = fakeSink();
  setSink(sink);
  assert.equal(isRecording(), true);
  assert.deepEqual(sink.log, [['add', 'audio', before, 0.02]], 'already playing: taken in from this moment');
  const line = new FakeAudio('blob:line'), delay = () => 0.05;
  recordAudio(line, { delay });
  assert.deepEqual(sink.log.at(-1), ['add', 'audio', line, delay], 'the delay can be read again at every picture');
  line.dispatchEvent(new Event('ended'));
  assert.deepEqual(sink.log.at(-1), ['remove', 'audio', line]);
  assert.equal(playingNow().length, 1, 'an ended sound is forgotten');
  setSink(null);
  const after = new FakeAudio('blob:after');
  recordAudio(after);
  assert.equal(sink.log.length, 3, 'nothing goes to a recording that has ended');
});

test('the same element twice is one sound; forget() takes it out; nothing given is no error', () => {
  resetHooks();
  const sink = fakeSink(); setSink(sink);
  const a = new FakeAudio();
  const forget = recordAudio(a, { delay: 0.1 });
  recordAudio(a, { delay: 0.2 });
  assert.equal(sink.log.filter(([k]) => k === 'add').length, 1);
  assert.equal(playingNow()[0].delay, 0.2, 'the newer lip timing counts');
  forget(); forget();
  assert.deepEqual(sink.log.at(-1), ['remove', 'audio', a]);
  assert.equal(sink.log.filter(([k]) => k === 'remove').length, 1);
  assert.doesNotThrow(() => { recordAudio(null)(); recordStream(null)(); recordStream({})(); });
});

test("a call's voice: an element that plays a stream is taken in as a live stream, and forgotten when its tracks end", () => {
  resetHooks();
  const sink = fakeSink(); setSink(sink);
  const stream = new FakeStream(), el = new FakeAudio('');
  el.srcObject = stream;
  recordAudio(el, { label: 'their voice' });
  assert.deepEqual(sink.log, [['add', 'stream', stream, 0]]);
  const mic = new FakeStream(2);
  recordStream(mic, { label: 'microphone' });
  mic.tracks[0].end();
  assert.equal(sink.log.length, 2, 'one track of two has ended: still heard');
  mic.tracks[1].end();
  assert.deepEqual(sink.log.at(-1), ['remove', 'stream', mic]);
  const late = new FakeTrack(); // a track that comes later is watched too
  stream.dispatchEvent(Object.assign(new Event('addtrack'), { track: late }));
  stream.tracks.push(late);
  stream.tracks[0].end();
  assert.equal(sink.log.length, 3);
  late.end();
  assert.deepEqual(sink.log.at(-1), ['remove', 'stream', stream]);
});

test('features hear when a recording starts and ends, once each, and can start and stop one themselves', async () => {
  resetHooks();
  const heard = [];
  const off = onRecording((on) => heard.push(on));
  setSink(fakeSink()); setSink(fakeSink()); setSink(null); setSink(null);
  assert.deepEqual(heard, [true, false]);
  off(); setSink(fakeSink()); setSink(null);
  assert.equal(heard.length, 2);
  await assert.rejects(startLiveRecording(), /cannot record/, 'no recorder on the page');
  const asked = [];
  setControl({ start: async (o) => { asked.push(['start', o.seconds]); }, stop: () => asked.push(['stop']) });
  await startLiveRecording({ seconds: 4 });
  stopLiveRecording();
  assert.deepEqual(asked, [['start', 4], ['stop']]);
  setControl(null); assert.doesNotThrow(stopLiveRecording);
});

test('a live stream is put where its first sample was heard, even when some chunks came late', () => {
  // chunks of 2048 samples at 48 kHz (42.7 ms); the stream began 1.5 s into the video; the page was busy for the third chunk
  const c = 2048 / 48000, readings = [1, 2, 3, 4].map((n) => ({ at: 1.5 + n * c + (n === 3 ? 0.2 : 0.004), count: n * 2048 }));
  assert.ok(Math.abs(streamStart(readings) - 1.504) < 1e-9);
  assert.equal(streamStart([]), null);
  assert.deepEqual([...joinChunks([new Float32Array([1, 2]), new Float32Array([]), new Float32Array([3])])], [1, 2, 3]);
});

test('two loud voices together are cut at full loudness, not wrapped round', () => {
  assert.deepEqual([...limit(new Float32Array([0.5, 1.6, -2, -0.25]))], [0.5, 1, -1, -0.25]);
});

test('a live room: each other person\'s voice goes in while it comes in, for one person (stream) or several (id, stream)', () => {
  resetHooks();
  const sink = fakeSink(); setSink(sink);
  const calls = [], voice = { playRemote(...args) { calls.push(args); return 'played'; } };
  const undo = recordRoomVoices(voice);
  const a = new FakeStream(), b = new FakeStream(), c = new FakeStream();
  assert.equal(voice.playRemote(a), 'played');
  voice.playRemote(a); // the same stream again: nothing new
  assert.deepEqual(sink.log, [['add', 'stream', a, 0]]);
  voice.playRemote(b); // a new line for them: the old one is let go
  assert.deepEqual(sink.log.slice(1), [['remove', 'stream', a], ['add', 'stream', b, 0]]);
  voice.playRemote(null);
  assert.deepEqual(sink.log.at(-1), ['remove', 'stream', b]);
  voice.playRemote(7, c); voice.playRemote(8, a);
  assert.equal(playingNow().length, 2, 'two people, two voices');
  voice.playRemote(7, null);
  assert.deepEqual(playingNow().map((x) => x.target), [a]);
  assert.deepEqual(calls.map((x) => x.length), [1, 1, 1, 1, 2, 2, 2], 'every call still reaches the voice as it was');
  undo();
  assert.equal(playingNow().length, 0);
  voice.playRemote(9, c);
  assert.equal(playingNow().length, 0, 'after undo nothing is wrapped');
});
