import test from 'node:test';
import assert from 'node:assert/strict';
import { runs, writeMp4 } from '../src/record/mp4.js';
import { FORMATS, bitrate, clockText, fileName, mix, sizeText, startOf } from '../src/record/recorder.js';

/** The boxes of an MP4 file as a tree: name -> list of { at, size, data, kids }. */
const HOLD = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf']);
function boxes(u, from = 0, to = u.length) {
  const out = {}, v = new DataView(u.buffer, u.byteOffset);
  for (let at = from; at < to;) {
    const size = v.getUint32(at), name = String.fromCharCode(...u.subarray(at + 4, at + 8));
    assert.ok(size >= 8 && at + size <= to, `${name} fits`);
    (out[name] ??= []).push({ at, data: new DataView(u.buffer, u.byteOffset + at + 8, size - 8), kids: HOLD.has(name) ? boxes(u, at + 8, at + size) : null });
    at += size;
  }
  return out;
}
const whole = (parts) => new Uint8Array(Buffer.concat(parts));
const sample = (v, n) => new Uint8Array(n).fill(v);
const video = { width: 640, height: 360, config: new Uint8Array([1, 100, 0, 40]), end: 2, color: { primaries: 1, transfer: 1, matrix: 1, full: false },
  samples: Array.from({ length: 60 }, (_, i) => ({ data: sample(i, 100 + i), time: i / 30, key: i % 30 === 0 })) };
const sound = { rate: 48000, channels: 1, config: new Uint8Array([0x11, 0x88]), bitrate: 160000, samples: Array.from({ length: 94 }, (_, i) => ({ data: sample(200, 50 + i) })) };

test('the file: index first, right length, and every picture and packet is found where the index says', () => {
  const u = whole(writeMp4(video, sound)), top = boxes(u), [moov] = top.moov;
  assert.deepEqual(Object.keys(top), ['ftyp', 'moov', 'mdat']);
  assert.equal(moov.kids.trak.length, 2);
  assert.equal(moov.kids.mvhd[0].data.getUint32(16), 2000, 'two seconds');
  moov.kids.trak.forEach((trak, t) => {
    const s = trak.kids.mdia[0].kids.minf[0].kids.stbl[0].kids, samples = (t ? sound : video).samples;
    const stco = s.stco[0].data, stsc = s.stsc[0].data, stsz = s.stsz[0].data;
    const per = []; for (let i = 0; i < stsc.getUint32(4); i++) per.push([stsc.getUint32(8 + 12 * i), stsc.getUint32(12 + 12 * i)]);
    let n = 0;
    for (let c = 1; c <= stco.getUint32(4); c++) {
      let at = stco.getUint32(4 + 4 * c);
      const count = per.filter(([first]) => first <= c).at(-1)[1];
      for (let k = 0; k < count; k++, n++) {
        const size = stsz.getUint32(12 + 4 * n);
        assert.equal(size, samples[n].data.length);
        assert.ok(u[at] === samples[n].data[0] && u[at + size - 1] === samples[n].data[0]);
        at += size;
      }
    }
    assert.equal(n, samples.length);
  });
  const stbl = moov.kids.trak[0].kids.mdia[0].kids.minf[0].kids.stbl[0].kids;
  assert.deepEqual([1, 2].map((i) => stbl.stss[0].data.getUint32(4 + 4 * i)), [1, 31]);
});

test('uneven pictures keep their own times; a file without sound has one track; nothing to write is an error', () => {
  const times = [0, 0.033, 0.133, 0.166], u = whole(writeMp4({ ...video, end: 0.2, samples: times.map((time, i) => ({ data: sample(1, 9), time, key: !i })) }));
  const moov = boxes(u).moov[0]; assert.equal(moov.kids.trak.length, 1);
  const stts = moov.kids.trak[0].kids.mdia[0].kids.minf[0].kids.stbl[0].kids.stts[0].data, lengths = [];
  for (let i = 0; i < stts.getUint32(4); i++) for (let k = 0; k < stts.getUint32(8 + 8 * i); k++) lengths.push(stts.getUint32(12 + 8 * i) / 90000);
  lengths.forEach((l, i) => assert.ok(Math.abs(l - ((times[i + 1] ?? 0.2) - times[i])) < 1e-4));
  assert.throws(() => writeMp4({ ...video, samples: [] }), /no pictures/);
  assert.deepEqual(runs([3, 3, 4, 3]), [[2, 3], [1, 4], [1, 3]]);
});

test('sound is mixed in at its place, cut where it was stopped', () => {
  const voice = new Float32Array(100).fill(1), out = mix([{ start: 0.5, samples: voice, to: 0.8 }], 0, 200, 100);
  assert.deepEqual([out[49], out[50], out[79], out[80]], [0, 1, 1, 0]);
  const late = mix([{ start: 0.5, samples: voice }, { start: 1.2, samples: voice }], 100, 100, 100);
  assert.deepEqual([late[0], late[19], late[20], late[49], late[50], late[99]], [1, 1, 2, 2, 1, 1]);
  assert.equal(startOf([0.51, 0.5, 9, 0.5, 0.49]), 0.5);
  assert.equal(startOf([]), null);
});

test('sizes, names and texts', () => {
  for (const f of Object.values(FORMATS)) assert.ok(f.width % 2 === 0 && f.height % 2 === 0 && f.label); // encoders need even numbers
  assert.ok(Math.abs(bitrate(FORMATS.wide) - 8e6) < 0.1e6);
  assert.equal(bitrate({ width: 4000, height: 4000 }), 16e6);
  assert.equal(fileName(new Date(2026, 0, 5, 9, 7)), 'avatar-2026-01-05-0907.mp4');
  assert.equal(clockText(65.9), '1:05');
  assert.equal(sizeText(2.34e6), '2.3 MB');
});
