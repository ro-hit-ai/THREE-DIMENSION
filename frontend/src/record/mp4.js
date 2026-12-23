// Writes an MP4 file from encoded H.264 pictures and AAC sound (or Opus sound, where the browser has no AAC encoder). Only what one video track and one sound track need; the index comes first,
// so players can start at once. Pure functions on bytes.

const text = (s) => [...s].map((c) => c.charCodeAt(0));
const u16 = (v) => [(v >>> 8) & 255, v & 255];
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const zeros = (n) => new Array(n).fill(0);
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const box = (name, ...parts) => { const body = join(parts); return join([u32(body.length + 8), text(name), body]); };
const full = (name, version, flags, ...parts) => box(name, [version, ...u32(flags).slice(1)], ...parts);
const table = (rows) => { const out = new Uint8Array(rows.length * 4), v = new DataView(out.buffer); rows.forEach((r, i) => v.setUint32(i * 4, r)); return out; };
const MATRIX = [1, 0, 0, 0, 1, 0, 0, 0, 0x4000].flatMap((v) => u32(v === 1 ? 0x10000 : v === 0x4000 ? 0x40000000 : 0));
const MOVIE_SCALE = 1000, VIDEO_SCALE = 90000;

/** Equal neighbours counted together: [[count, value], ...] */
export function runs(values) {
  const out = [];
  for (const v of values) { if (out.length && out.at(-1)[1] === v) out.at(-1)[0]++; else out.push([1, v]); }
  return out;
}

function esds(config, bitrate) {
  const part = (tag, body) => [tag, 0x80, 0x80, 0x80, body.length, ...body];
  const decoder = part(4, [0x40, 0x15, 0, 0, 0, ...u32(bitrate), ...u32(bitrate), ...part(5, [...config])]);
  return full('esds', 0, 0, part(3, [0, 1, 0, ...decoder, ...part(6, [2])]));
}

/**
 * @param video {width, height, config: avcC bytes, samples: [{data, time (s), key}], end (s), color?: {primaries, transfer, matrix, full}}
 * @param audio {rate, channels, config: AudioSpecificConfig bytes, bitrate, samples: [{data}], frame (samples per packet, 1024), skip (samples the encoder put in front),
 *   codec: 'aac' (default) or 'opus' (then config is not used, and skip is Opus's pre-skip)} or null
 * @returns {Uint8Array[]} the parts of the file, in order
 */
export function writeMp4(video, audio = null) {
  if (!video.samples.length) throw new Error('no pictures');
  const ticks = video.samples.map((s) => Math.round((s.time - video.samples[0].time) * VIDEO_SCALE));
  const lastTick = Math.max(ticks.at(-1) + 1, Math.round((video.end - video.samples[0].time) * VIDEO_SCALE));
  const lengths = ticks.map((t, i) => Math.max(1, (ticks[i + 1] ?? lastTick) - t)), videoTicks = lengths.reduce((a, b) => a + b, 0);
  const tracks = [{
    samples: video.samples, time: (i) => ticks[i] / VIDEO_SCALE, scale: VIDEO_SCALE, ticks: videoTicks, shown: videoTicks / VIDEO_SCALE, skip: 0, lengths, keys: video.samples.flatMap((s, i) => (s.key ? [i + 1] : [])),
    head: { size: [video.width, video.height], handler: 'vide', media: full('vmhd', 0, 1, zeros(8)) },
    entry: box('avc1', zeros(6), u16(1), zeros(16), u16(video.width), u16(video.height), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), [255, 255], box('avcC', video.config),
      ...(video.color ? [box('colr', text('nclx'), u16(video.color.primaries), u16(video.color.transfer), u16(video.color.matrix), [video.color.full ? 128 : 0])] : [])),
  }];
  if (audio?.samples.length) {
    const n = audio.samples.length, f = audio.frame ?? 1024, skip = audio.skip ?? 0;
    tracks.push({
      samples: audio.samples, time: (i) => (i * f - skip) / audio.rate, scale: audio.rate, ticks: n * f, shown: Math.min((n * f - skip) / audio.rate, videoTicks / VIDEO_SCALE), skip, lengths: new Array(n).fill(f), keys: null,
      head: { size: [0, 0], handler: 'soun', media: full('smhd', 0, 0, zeros(4)) },
      entry: audio.codec === 'opus'
        ? box('Opus', zeros(6), u16(1), zeros(8), u16(audio.channels), u16(16), zeros(4), u32(audio.rate * 65536), box('dOps', [0, audio.channels], u16(skip), u32(audio.rate), u16(0), [0]))
        : box('mp4a', zeros(6), u16(1), zeros(8), u16(audio.channels), u16(16), zeros(4), u32(audio.rate * 65536), esds(audio.config, audio.bitrate)),
    });
  }
  // half a second of pictures, then half a second of sound, and so on: a player does not have to jump around in the file
  const chunks = [], next = tracks.map(() => 0);
  for (let until = 0.5; next.some((i, t) => i < tracks[t].samples.length); until += 0.5) {
    tracks.forEach((track, t) => {
      const from = next[t]; while (next[t] < track.samples.length && track.time(next[t]) < until) next[t]++;
      if (next[t] > from) chunks.push({ t, from, to: next[t] });
    });
  }
  const bytes = (c) => { let n = 0; for (let i = c.from; i < c.to; i++) n += tracks[c.t].samples[i].data.length; return n; };
  const total = chunks.reduce((n, c) => n + bytes(c), 0);
  if (total > 0xf0000000) throw new Error('the recording is too long for one file');
  const moov = (start) => {
    let at = start; const offsets = tracks.map(() => []);
    for (const c of chunks) { offsets[c.t].push(at); at += bytes(c); }
    const shown = Math.round(Math.max(...tracks.map((k) => k.shown)) * MOVIE_SCALE);
    return box('moov', full('mvhd', 0, 0, zeros(8), u32(MOVIE_SCALE), u32(shown), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)),
      ...tracks.map((k, t) => box('trak',
        full('tkhd', 0, 3, zeros(8), u32(t + 1), zeros(4), u32(Math.round(k.shown * MOVIE_SCALE)), zeros(8), zeros(4), u16(t ? 0x100 : 0), zeros(2), MATRIX, u32(k.head.size[0] * 65536), u32(k.head.size[1] * 65536)),
        box('edts', full('elst', 0, 0, u32(1), u32(Math.round(k.shown * MOVIE_SCALE)), u32(k.skip), u32(0x10000))),
        box('mdia', full('mdhd', 0, 0, zeros(8), u32(k.scale), u32(k.ticks), u16(0x55c4), zeros(2)), full('hdlr', 0, 0, zeros(4), text(k.head.handler), zeros(12), text('Avatar Studio'), [0]),
          box('minf', k.head.media, box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), box('stbl',
            full('stsd', 0, 0, u32(1), k.entry),
            (() => { const r = runs(k.lengths); return full('stts', 0, 0, u32(r.length), table(r.flat())); })(),
            ...(k.keys ? [full('stss', 0, 0, u32(k.keys.length), table(k.keys))] : []),
            (() => { // which chunk starts a new number of samples per chunk
              const counts = chunks.filter((c) => c.t === t).map((c) => c.to - c.from), rows = [];
              counts.forEach((n, i) => { if (n !== counts[i - 1]) rows.push(i + 1, n, 1); });
              return full('stsc', 0, 0, u32(rows.length / 3), table(rows));
            })(),
            full('stsz', 0, 0, u32(0), u32(k.samples.length), table(k.samples.map((s) => s.data.length))),
            full('stco', 0, 0, u32(offsets[t].length), table(offsets[t]))))))));
  };
  const ftyp = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
  const index = moov(ftyp.length + moov(0).length + 8); // the index is as long whatever the offsets are
  const out = [ftyp, index, join([u32(total + 8), text('mdat')])];
  for (const c of chunks) for (let i = c.from; i < c.to; i++) out.push(tracks[c.t].samples[i].data);
  return out;
}
