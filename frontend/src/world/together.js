// Two people away together (docs/WORLD.md): stickers, voice messages, and a selfie that is only taken when both want it. Goes over the room's line for
// two (rooms/panel.js date()). What arrives is checked here. No DOM, so the tests play two pages against each other.

export const STICKERS = ['😍', '😂', '🥰', '😮', '😎', '🤗', '👍', '👏', '🎉', '🌹', '☕', '🍕', '🎵', '⭐', '💯', '🙈'];
export const LONGEST = 30; // seconds of a voice message
const PART = 3000, PARTS = 120, EVERY = 0.06, COUNT = 3, KIND = /^audio\/(webm|ogg|mp4)(;\s?codecs=[\w.-]{1,20})?$/;
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;

/**
 * @param send (data) to the other page; onSticker (who, sticker), who: me | them; onVoice ({ mime, seconds, data }), base64; onPhoto () the moment to take it
 */
export function createTogether({ send, onChange = () => {}, onSticker = () => {}, onVoice = () => {}, onPhoto = () => {} }) {
  let selfie = 'none', left = 0, line = [], wait = 0, voiceId = 0, coming = null, lastSticker = -9, time = 0; // selfie: none | asked (by us) | asks (they do) | count
  const say = (t) => send({ together: t });
  function count() { selfie = 'count'; left = COUNT; }
  function reset() { selfie = 'none'; left = 0; }
  return {
    get selfie() { return selfie; },
    /** 3, 2, 1 while counting. */
    get count() { return Math.ceil(left); },
    get sending() { return line.length > 0; },
    sticker(s) { if (!STICKERS.includes(s)) return; say({ sticker: s }); onSticker('me', s); },
    /** Asks for a selfie, or says yes to theirs. */
    wantSelfie() { if (selfie === 'asks') { say({ selfie: 'yes' }); count(); } else if (selfie === 'none') { say({ selfie: 'ask' }); selfie = 'asked'; } onChange(); },
    /** No, or not any more: also while counting. */
    noSelfie() { if (selfie !== 'none') { say({ selfie: 'no' }); reset(); onChange(); } },
    /** Sends a voice message, a little at a time. Returns whether it could be sent. */
    voice({ mime, seconds, data }) {
      if (line.length || !KIND.test(mime) || typeof data !== 'string' || !data || data.length > PART * PARTS) return false;
      const id = ++voiceId, n = Math.ceil(data.length / PART);
      line = Array.from({ length: n }, (_, i) => ({ voice: { id, i, n, mime, s: Math.max(1, Math.min(LONGEST, Math.round(seconds))), d: data.slice(i * PART, (i + 1) * PART) } })); onChange();
      return true;
    },
    take(data) {
      const t = data?.together;
      if (!t || typeof t !== 'object') return;
      if (STICKERS.includes(t.sticker)) { if (time - lastSticker > 0.25) { lastSticker = time; onSticker('them', t.sticker); } return; }
      if (t.selfie === 'ask') { if (selfie === 'asked') count(); else if (selfie === 'none') selfie = 'asks'; } // both asked at once: that is two yeses
      else if (t.selfie === 'yes') { if (selfie === 'asked') count(); } else if (t.selfie === 'no') reset();
      const v = t.voice;
      if (v && typeof v === 'object' && whole(v.id, 1e6) && whole(v.n, PARTS) && whole(v.i, v.n - 1) && typeof v.d === 'string' && v.d.length <= PART && /^[A-Za-z0-9+/=]*$/.test(v.d)) {
        if (v.i === 0) coming = KIND.test(v.mime) ? { id: v.id, n: v.n, mime: v.mime, seconds: whole(v.s, LONGEST) ? Math.max(1, v.s) : 1, parts: [] } : null;
        if (coming && coming.id === v.id && coming.n === v.n && coming.parts.length === v.i) { coming.parts.push(v.d); if (coming.parts.length === v.n) { const { mime, seconds, parts } = coming; coming = null; onVoice({ mime, seconds, data: parts.join('') }); } } else if (v.i) coming = null;
      }
      onChange();
    },
    tick(dt) {
      time += dt; wait -= dt;
      if (line.length && wait <= 0) { wait = EVERY; say(line.shift()); if (!line.length) onChange(); }
      if (selfie !== 'count') return;
      const before = Math.ceil(left); left -= dt;
      if (left <= 0) { reset(); onPhoto(); onChange(); } else if (Math.ceil(left) !== before) onChange();
    },
  };
}
