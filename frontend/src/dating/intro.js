// The hello on a dating card (docs/DATING_PROFILES.md): the avatar says it aloud with a voice of this computer, its lips following the sound.
// One at a time: another hello, a second press, or a card that goes away ends it.
import { createSpeech, deleteSpeech, getVoices } from '../api.js';
import { createActor } from '../speech/act.js';
import { audioElementClock, createLipSync, pickBeatGesture } from '../speech/sync.js';

/** The voice to speak with: the one they picked when this computer has it, else the first that fits their avatar (or, for a cartoon, their gender). */
export function pickVoice(voices, { wanted = null, kind = null, gender = '' } = {}) {
  const sex = { female: 'female', male: 'male' }[kind] ?? { woman: 'female', man: 'male' }[gender];
  return (voices.find((v) => v.id === wanted) ?? voices.find((v) => v.gender?.toLowerCase() === sex) ?? voices[0])?.id ?? null;
}

/** @param hush () ends what the avatar on the stage is saying; lipDelay () -> seconds the sound is heard late */
export function createIntro({ hush = () => {}, lipDelay = () => 0.02 } = {}) {
  let now = null, list = null;
  const voices = () => (list ??= getVoices().then((r) => { if (r.ok) return r.body.voices; list = null; return []; }));

  function end(job) {
    if (job.over) return;
    job.over = true;
    if (now === job) now = null;
    if (job.audio) { job.audio.pause(); job.audio.removeAttribute('src'); job.audio.load(); }
    if (job.id) deleteSpeech(job.id); // the sound is only needed while it plays
    job.finished();
  }
  return {
    voices,
    get speaking() { return !!now; },
    stop() { if (now) end(now); },
    /**
     * Says the words. figure (figure.js): the avatar that says them, or null for only the voice. anchor: an element of the card; when it leaves the
     * page, the hello ends. Resolves when it is over: null, or why it could not be said.
     */
    async say({ text, voice, kind, gender, figure = null, anchor }) {
      if (now) end(now);
      hush();
      figure?.box.scrollIntoView({ block: 'nearest' }); // on a phone the face may be above what shows
      let finished;
      const over = new Promise((r) => { finished = r; }), job = { over: false, finished };
      now = job;
      const r = await createSpeech({ text, voice: pickVoice(await voices(), { wanted: voice, kind, gender }) });
      if (r.ok) job.id = r.body.id;
      if (job.over) { if (job.id) deleteSpeech(job.id); return null; }
      if (!r.ok) { end(job); return r.body?.error?.message ?? 'The voice could not be made.'; }
      const audio = job.audio = new Audio(r.body.audio_url), sync = createLipSync(r.body, audioElementClock(audio, lipDelay)), actor = createActor(text, r.body);
      let failed = null, begun = false, beats = 0;
      const gone = setInterval(() => { if (!anchor.isConnected || anchor.offsetParent === null) end(job); }, 150);
      audio.addEventListener('ended', () => end(job));
      audio.addEventListener('error', () => { if (!job.over) { failed = 'The sound could not be played.'; end(job); } });
      const begin = () => { if (begun || job.over) return; begun = true; audio.play().catch(() => { if (!job.over) { failed = 'The browser blocked the sound. Press again.'; end(job); } }); };
      const still = (a) => { a.setSpeaking?.(false); a.setMouth?.({ open: 0 }); a.feel?.(null); };
      let calm = 0.35, body = null; // the mouth closes before the picture is back
      if (figure) {
        figure.live({
          start(a) { if (job.over) return false; body = a; begin(); return true; },
          step(dt, a) {
            if (job.over) { still(a); return (calm -= dt) > 0; }
            const f = sync.update(dt);
            a.setMouth?.(f); a.setSpeaking?.(f.active); actor.update(f, a);
            for (const b of f.beats) { const g = pickBeatGesture(b, beats++); a.play(g.name, { strength: g.strength, quiet: true })?.catch?.(() => {}); }
            return true;
          },
        }).finally(() => { if (body) still(body); begin(); }); // could not be drawn: the voice alone
      } else begin();
      await over;
      clearInterval(gone);
      return failed;
    },
  };
}
