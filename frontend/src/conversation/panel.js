// The Conversation panel: a short script, a voice for each of the two, Play and Stop. While it plays, the man (Character > Male) and the
// woman (Character > Female) stand together and say the lines in turn (player.js), each in their own voice, looking at each other (scene.js).
import { showTrouble } from '../ui/trouble.js';
import { createSpeech, deleteSpeech, getVoices } from '../api.js';
import { audioElementClock } from '../speech/sync.js';
import { recordAudio } from '../record/hooks.js';
import { createConversation } from './player.js';
import { createPairScene } from './scene.js';
import { parseScript, SAMPLE_SCRIPT } from './script.js';
import { defaultVoices } from './voices.js';

/** An audio element for one line, shaped as player.js wants it. Its voice goes into a video being recorded (record/hooks.js). */
export function openAudio(track, delay) {
  const audio = new Audio(track.audio_url);
  audio.preload = 'auto';
  let finish;
  const heard = new Promise((resolve, reject) => {
    finish = resolve;
    audio.addEventListener('ended', () => resolve(), { once: true });
    audio.addEventListener('error', () => reject(new Error('The audio could not be played.')), { once: true });
  });
  return {
    clock: audioElementClock(audio, delay),
    play: () => { recordAudio(audio, { delay, label: 'conversation' }); return audio.play().then(() => heard); },
    stop() { finish(); audio.pause(); audio.removeAttribute('src'); audio.load(); },
  };
}

/**
 * @param root the panel; toggle the button that shows and hides it
 * @param stage createStage's
 * @param cast async () -> { male, female, main }: both realistic bodies loaded, `main` the one on the stage (main.js gets the other ready)
 * @param speech the speech panel (stopped when a conversation starts)
 * @param onEnd () -> the conversation is over: one avatar again
 */
export function initConversation(root, toggle, { stage, cast, speech, onEnd = () => {} }) {
  const $ = (sel) => root.querySelector(sel);
  const text = $('#talk-script'), play = $('#talk-play'), stopBtn = $('#talk-stop'), status = $('#talk-status');
  const pick = { male: $('#talk-voice-male'), female: $('#talk-voice-female') }, note = $('#talk-voice-note');
  const scene = createPairScene();
  let player = null, partner = null, busy = false, voicesOk = false;
  const say = (msg, kind = '') => { showTrouble(status, msg); status.dataset.kind = kind; };

  text.value = localStorage.getItem('talkScript') ?? SAMPLE_SCRIPT;
  text.addEventListener('input', () => localStorage.setItem('talkScript', text.value));
  toggle.addEventListener('click', () => { root.hidden = !root.hidden; toggle.setAttribute('aria-expanded', String(!root.hidden)); });

  const kept = () => { try { return JSON.parse(localStorage.getItem('talkVoices')) ?? {}; } catch { return {}; } };
  getVoices().then((r) => {
    if (!r.ok) { say(r.body?.error?.message ?? 'Speech is not available.', 'error'); play.disabled = true; root.querySelector('.talk-voices').hidden = true; return; }
    const voices = r.body.voices ?? [];
    for (const who of ['male', 'female']) for (const v of voices) {
      const o = document.createElement('option');
      o.value = v.id; o.textContent = `${v.name} (${v.gender.toLowerCase()}, ${v.culture})`;
      pick[who].appendChild(o);
    }
    const d = defaultVoices(voices, kept());
    pick.male.value = d.male ?? ''; pick.female.value = d.female ?? '';
    note.hidden = !d.noFemale;
    if (d.noFemale) note.textContent = 'No female voice is installed, so she speaks with another voice.';
    voicesOk = voices.length > 0;
    if (!voicesOk) { say('No voices are installed.', 'error'); play.disabled = true; root.querySelector('.talk-voices').hidden = true; }
  });
  for (const who of ['male', 'female']) pick[who].addEventListener('change', () => localStorage.setItem('talkVoices', JSON.stringify({ ...kept(), [who]: pick[who].value })));

  /** Back to one avatar. Safe to call more than once. */
  function finish() {
    const p = player;
    player = null;
    p?.stop();
    if (!scene.cast) return;
    scene.release();
    if (partner) stage.scene.remove(partner.object3d);
    partner = null;
    stage.setView('body');
    play.disabled = !voicesOk; stopBtn.disabled = true;
    onEnd();
  }

  async function start() {
    if (busy || player) return;
    const { turns, errors, names } = parseScript(text.value);
    if (!turns.length) { say(errors[0] ?? 'Write a line or two first, each starting with Him: or Her:', 'error'); return; }
    busy = true; play.disabled = true;
    speech.stop();
    say('Getting the two of them ready...');
    let c;
    try { c = await cast(); } catch (e) { console.error(e); busy = false; play.disabled = false; say('The bodies could not be loaded.', 'error'); return; }
    partner = c.main === c.male ? c.female : c.male;
    stage.scene.add(partner.object3d);
    scene.place({ male: c.male, female: c.female });
    stage.setView('pair');
    const saved = Number(localStorage.getItem('lipDelayMs') ?? NaN), delay = () => (Number.isFinite(saved) ? saved : 20) / 1000; // the speech panel's lip timing
    const p = player = createConversation({
      turns,
      voiceFor: (who) => pick[who].value || null,
      make: (body) => createSpeech(body),
      open: (track) => openAudio(track, delay),
      release: (track) => deleteSpeech(track.id),
      sleep: (s) => new Promise((resolve) => setTimeout(resolve, s * 1000)),
      onLine: (i, turn) => say(`${i + 1} of ${turns.length}: ${names[turn.who] ?? (turn.who === 'male' ? 'Him' : 'Her')}`),
    });
    busy = false; stopBtn.disabled = false;
    if (errors.length) console.info('conversation script', errors);
    say(errors.length ? errors[0] : 'Making the first line...', errors.length ? 'error' : '');
    const r = await p.start();
    if (player !== p) return; // stopped and already tidied up
    say(r.ok ? (r.stopped ? 'Stopped.' : '') : `Line ${turns[r.line]?.line ?? ''}: ${r.reason}`, r.ok ? '' : 'error');
    finish();
  }

  play.addEventListener('click', start);
  stopBtn.addEventListener('click', () => { if (player) { finish(); say('Stopped.'); } });
  stopBtn.disabled = true;

  return {
    /** Call every frame BEFORE the main avatar's update: moves both, and updates the one that is not the main avatar. */
    tick(dt) {
      if (!scene.cast) return;
      scene.update(player?.tick(dt) ?? null, player?.who ?? null);
      partner?.update(dt);
    },
    get playing() { return !!scene.cast; },
    /** Ends the conversation at once (another body is about to go on the stage). */
    stop() { if (scene.cast) { finish(); say('Stopped.'); } },
  };
}
