// The speech panel: text box, voice picker, Speak and Stop. Plays the audio and, every frame, feeds the avatar the mouth
// opening and the talking beats read from the audio clock (see sync.js).
import { createActor } from './act.js';
import { createSpeech, deleteSpeech, getVoices } from '../api.js';
import { showTrouble } from '../ui/trouble.js';
import { audioElementClock, estimateOutputDelay, createLipSync, pickBeatGesture } from './sync.js';

export function initSpeechPanel(root, { getAvatar, getAvatarId }) {
  const $ = (sel) => root.querySelector(sel);
  const text = $('#speech-text'), speak = $('#speech-speak'), stop = $('#speech-stop'), status = $('#speech-status');
  const voiceRow = $('#speech-voice-row'), voice = $('#speech-voice');
  // how much later than `audio.currentTime` the sound is heard: measured from the browser when it can, adjustable, remembered
  const delaySlider = $('#speech-delay'), delayOut = $('#speech-delay-out');
  let delayMs = Number(localStorage.getItem('lipDelayMs'));
  const hasSaved = () => localStorage.getItem('lipDelayMs') !== null; // the owner's own setting always wins over the estimate
  if (!hasSaved() || !Number.isFinite(delayMs)) delayMs = 20;
  const showDelay = () => { delaySlider.value = String(delayMs); delayOut.textContent = `${delayMs} ms`; };
  showDelay();
  delaySlider.addEventListener('input', () => { delayMs = Number(delaySlider.value); delayOut.textContent = `${delayMs} ms`; localStorage.setItem('lipDelayMs', String(delayMs)); });
  const panel = root, toggle = $('#speech-toggle');
  // The dock reserves its height below the stage (CSS variable), so the 3D view never sits behind it.
  const syncDock = () => document.documentElement.style.setProperty('--dock-h', `${panel.offsetHeight}px`);
  new ResizeObserver(syncDock).observe(panel);
  toggle.addEventListener('click', () => {
    const collapsed = panel.dataset.collapsed !== 'true';
    panel.dataset.collapsed = String(collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'Show' : 'Hide';
  });
  syncDock();
  let current = null; // { id, audio, sync }
  let beatCount = 0;
  let making = null; // the speech being made now, before it can be heard; another object or null: that one was stopped

  const say = (msg, kind = '') => { showTrouble(status, msg); status.dataset.kind = kind; };

  // a male body speaks with a male voice and a female body with a female one; the last voice picked for each comes back with it
  let gender = null;
  const picked = {};
  function matchVoice() {
    if (!gender || voice.selectedOptions[0]?.dataset.gender === gender) return;
    const fitting = [...voice.options].filter((o) => o.dataset.gender === gender), next = fitting.find((o) => o.value === picked[gender]) ?? fitting[0];
    if (next) voice.value = next.value; // none: the voice stays
  }
  voice.addEventListener('change', () => { picked[voice.selectedOptions[0]?.dataset.gender] = voice.value; });

  getVoices().then((r) => {
    if (!r.ok) { say(r.body?.error?.message ?? 'Speech is not available.', 'error'); speak.disabled = true; return; }
    for (const v of r.body.voices) {
      const o = document.createElement('option');
      o.value = v.id; o.dataset.gender = v.gender.toLowerCase(); o.textContent = `${v.name} (${v.gender.toLowerCase()}, ${v.culture})`;
      voice.appendChild(o);
    }
    matchVoice();
    voiceRow.hidden = r.body.voices.length < 2; // a picker only makes sense with several voices
  });

  function finish(c) {
    if (current !== c) return;
    current = null;
    c.done?.();
    if (c.audio) {
      c.audio.pause();
      c.audio.removeAttribute('src');
      c.audio.load();
    }
    const a = getAvatar();
    a.setSpeaking?.(false);
    a.setMouth?.({ open: 0 });
    a.feel?.(null);
    deleteSpeech(c.id); // the audio file is only needed while it plays
    stop.disabled = true;
  }

  function request(words) {
    const body = { text: words, voice: voice.value || null }, id = getAvatarId();
    if (id) body.avatar_id = id;
    return createSpeech(body);
  }

  /** Makes the speech for the text in the box; null when there is none (the reason is shown). */
  async function make(value = text.value.trim(), prepared = null) {
    if (!value || making) return null;
    if (current) finish(current);
    const job = {};
    making = job; speak.disabled = true; stop.disabled = false;
    say('Making the speech...');
    const r = await (prepared?.made ?? request(value));
    if (making !== job) { if (r.ok) deleteSpeech(r.body.id); return null; } // stopped meanwhile: it is never heard
    making = null; speak.disabled = false; stop.disabled = true;
    if (!r.ok) {
      // a deleted avatar must not block speaking
      say(r.body?.error?.message ?? 'Could not make the speech.', 'error');
      return null;
    }
    return { ...r.body, said: value };
  }

  /** Stops what is being said or made; false when there was nothing. */
  function halt() {
    const was = !!(current || making);
    if (making) { making = null; speak.disabled = false; stop.disabled = true; say(''); }
    if (current) finish(current);
    return was;
  }

  async function start(words, prepared) {
    if (current && !current.audio) return; // a video is being made with the speech
    const made = await make(words, prepared);
    if (!made) return;
    if (!hasSaved()) { const m = estimateOutputDelay(); if (m !== null) { delayMs = Math.round(m * 1000 / 10) * 10; showDelay(); } }
    const audio = new Audio(made.audio_url);
    audio.preload = 'auto';
    const c = { id: made.id, audio, actor: createActor(made.said, made), length: made.duration, clock: () => audio.currentTime, sync: createLipSync(made, audioElementClock(audio, () => delayMs / 1000)) };
    const ended = new Promise((resolve) => { c.done = resolve; });
    current = c;
    beatCount = 0;
    audio.addEventListener('ended', () => { say(''); finish(c); });
    audio.addEventListener('error', () => { say('The audio could not be played.', 'error'); finish(c); });
    stop.disabled = false;
    try {
      api.onPlay?.(audio, delayMs / 1000, { text: made.said });
      await audio.play();
      if (current !== c) return { ended }; // stopped while the sound was starting
      getAvatar().setSpeaking?.(true);
      say('Speaking...');
    } catch {
      if (current !== c) return { ended };
      say('The browser blocked the audio. Press Speak again.', 'error');
      finish(c);
      return null;
    }
    return { ended }; // in an object: an async function would wait for a promise returned as is
  }

  speak.addEventListener('click', () => start());
  stop.addEventListener('click', () => { if (halt()) say('Stopped.'); });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(); } });
  stop.disabled = true;

  const api = {
    onPlay: null, // (audio element, how long the lips are held back in seconds, { text }): called when a speech begins to play
    /** Call every frame BEFORE avatar.update. */
    tick(dt) {
      if (!current) return;
      const avatar = getAvatar();
      const f = current.sync.update(dt);
      avatar.setMouth?.(f);
      avatar.setSpeaking?.(f.active);
      current.actor.update(f, avatar); // a wave at "hello", fingers at "three things" (act.js); the beats fill the rest
      for (const b of f.beats) {
        const g = pickBeatGesture(b, beatCount++);
        avatar.play(g.name, { strength: g.strength, quiet: true });
      }
    },
    /** For a video made frame by frame: the avatar speaks silently along a clock that the caller moves. null when there is no speech to make. */
    async prepare(words) { // words: these instead of the text box's
      const made = await make(words);
      if (!made) return null;
      let at = -1;
      const c = { id: made.id, audio: null, actor: createActor(made.said, made), sync: createLipSync(made, { time: () => at, playing: () => at >= 0 && at < made.duration }) };
      c.length = made.duration; c.clock = () => at;
      current = c; beatCount = 0;
      speak.disabled = true;
      say('');
      return { id: made.id, url: made.audio_url, duration: made.duration, moveTo(t) { at = t; }, end() { finish(c); speak.disabled = false; } };
    },
    /** 'male' | 'female': the body on the stage. Picks a fitting voice when the chosen one is not. */
    setGender(g) { gender = g; matchVoice(); },
    get speaking() { return !!current; },
    /** How much of the words has been said, 0..1; null when nothing is. */
    get progress() { return current ? Math.max(0, Math.min(1, current.clock() / (current.length || 1))) : null; },
    stop() { halt(); },
    /** Makes the voice for words that will be said soon (hand it to speakText), so they follow without a pause. drop(): they will not be said after all. */
    prepareText(words) {
      const made = request(String(words).trim());
      return { made, drop() { made.then((r) => { if (r.ok) deleteSpeech(r.body.id); }); } };
    },
    /** Says these words (not the text box's) with the chosen voice and lip sync. Resolves when it has been said or was stopped; false when it could not start. */
    async speakText(words, prepared) {
      const value = String(words ?? '').trim();
      if (!value) return false;
      const started = await start(value, prepared);
      if (!started) return false;
      await started.ended;
      return true;
    },
  };
  return api;
}
