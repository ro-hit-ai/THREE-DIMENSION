// The recording controls in the dock, and the finished video with Save and Discard. Two ways to record:
// "Speak the text" makes the spoken text into a video frame by frame; without it, what happens on the stage is recorded live until Stop.
// A third way, "Photo", has the backend make the video from the uploaded photo itself with a neural model (talking.js).
// The round Record button on the stage records live whatever is on it (a mood, the conversation, a live room call), with every sound that
// the page reports through hooks.js; it is there while the dock is hidden too.
import './record.css';
import { onForbidden, recordAudio, setControl, setLastRecording, setSink, whyNoRecording } from './hooks.js';
import { FORMATS, FPS, MAX_SECONDS, canRecord, clockText, fileName, sizeText, startRecording } from './recorder.js';
import { Cancelled as TalkingCancelled, progressText, runTalkingJob, talkingChoice } from './talking.js';
import { createTalkingJob, deleteTalkingJob, fetchBlob, getTalkingJob, getTalkingStatus } from '../api.js';

const LEAD = 0.5, TAIL = 0.9; // seconds of the silent avatar before and after the speech
class Cancelled extends Error {}

export function initRecordPanel({ stage, speech, advance, getAvatarId = () => null }) {
  const $ = (id) => document.getElementById(id);
  const button = $('record'), size = $('record-size'), speak = $('record-speak'), status = $('record-status'), box = $('record-result'), video = $('record-video'), info = $('record-info'), save = $('record-save');
  const mode = $('record-mode'), sharpen = $('record-sharpen'), speed = $('record-speed');
  let talkingStatus = null; // the backend's answer to /api/talking/status, once it has come
  const photoMode = () => mode.value === 'photo';
  for (const [k, f] of Object.entries(FORMATS)) size.add(new Option(f.label, k));
  let rec = null, result = null, ticking = null, hidden = false, state = 'idle'; // idle, preparing, recording (live) or making (frame by frame), stopping
  let drives = false, cancelled = false;
  const say = (msg, kind = '') => { status.textContent = msg; status.dataset.kind = kind; };
  const can = canRecord();
  const quick = makeStageButton(), share = makeShareButton(save);
  let until = null; // a recording started by another feature that stops by itself (hooks.startLiveRecording({ seconds }))
  if (!can) { button.disabled = true; say('This browser cannot record video. Use a current Chrome or Edge.', 'error'); }

  function show(next) {
    state = next;
    button.textContent = next === 'recording' ? 'Stop recording' : next === 'making' ? 'Cancel' : next === 'preparing' ? 'Preparing...' : next === 'stopping' ? 'Making the file...' : 'Record video';
    button.disabled = !!whyNoRecording() || (!can && !photoMode()) || next === 'preparing' || next === 'stopping'; // the photo video is made by the backend
    button.setAttribute('aria-pressed', String(next === 'recording' || next === 'making'));
    size.disabled = speak.disabled = mode.disabled = sharpen.disabled = speed.disabled = next !== 'idle';
    quick.show(next, can, whyNoRecording());
  }
  async function refreshTalking() {
    const r = await getTalkingStatus();
    talkingStatus = r.ok ? r.body : { available: false, reason: r.status === 404 ? 'the backend is older than this page (restart it)' : (r.body?.error?.message ?? 'the backend did not answer') };
    if (state === 'idle') explainMode();
  }
  function explainMode() {
    const photo = photoMode();
    $('record-size-row').hidden = $('record-speak-row').hidden = photo;
    $('record-sharpen-row').hidden = $('record-speed-row').hidden = !photo;
    if (state !== 'idle') return;
    const choice = talkingChoice(talkingStatus, getAvatarId());
    if (photo) say(choice.why, choice.ok || !talkingStatus ? '' : 'error');
    else if (!can) say('This browser cannot record video. Use a current Chrome or Edge.', 'error');
    else say('');
  }
  function discard() {
    if (result) URL.revokeObjectURL(result.url);
    result = null;
    video.pause(); video.removeAttribute('src'); video.load();
    box.hidden = true;
  }
  async function begin({ seconds = null } = {}) {
    rec = await startRecording({ stage, format: FORMATS[size.value] });
    if (whyNoRecording()) { const r = rec; rec = null; r.stop().catch(() => {}); throw new Error(whyNoRecording()); } // a date began meanwhile
    hidden = document.hidden;
    until = seconds;
    show('recording');
    say('Recording 0:00');
    ticking = setInterval(() => {
      const s = rec.seconds();
      say(`Recording ${clockText(s)}${hidden ? '. The picture stood still while this tab was in the background.' : ''}`);
      quick.time(s);
      if (s >= MAX_SECONDS || (until && s >= until)) stop();
    }, 250);
    rec.fail.then((e) => { if (state === 'recording') broke(e); });
    const taken = rec; // every sound the page reports goes in (hooks.js), also those already playing
    setSink({ add: (x) => (x.kind === 'stream' ? taken.addStream(x.target) : taken.addAudio(x.target, x.delay)), remove: (x) => taken.remove(x.target) });
  }
  function stop() {
    if (state !== 'recording') return;
    show('stopping');
    clearInterval(ticking);
    setSink(null);
    say('Making the file...');
    const made = rec.stop();
    if (!until) speech.stop(); // a feature's own recording leaves its speech alone
    made.then(finished, broke);
  }
  function broke(e) {
    if (!(e instanceof Cancelled)) console.error(e);
    clearInterval(ticking);
    setSink(null);
    if (rec) rec.stop().catch(() => {}); // gives the stage its size back
    rec = null;
    show('idle');
    speech.stop();
    if (e instanceof Cancelled) say('Cancelled.'); else say(`No recording: ${e.message}.`, 'error');
  }
  function finished(r) {
    rec = null;
    show('idle');
    result = { ...r, url: URL.createObjectURL(r.blob), name: fileName() };
    video.src = result.url;
    info.textContent = `${clockText(r.seconds)}, ${sizeText(r.blob.size)}${hidden ? '. The picture stands still where the tab was in the background.' : r.missed > 0.1 * r.seconds * 30 ? '. This computer could not keep up, so the picture may stutter; try a smaller size.' : ''}${r.leftOut ? `. ${r.leftOut === 1 ? 'One sound' : `${r.leftOut} sounds`} could not be put in.` : ''}`;
    share.offer(result.blob, result.name);
    setLastRecording(r);
    box.hidden = false;
    say('');
    save.focus();
  }

  /**
   * Speech after speech as one video, drawn frame by frame: it takes as long as this computer needs, and every picture is in its place.
   * @param parts [{ text (or '': `silence` seconds without words), start(): called when it begins, gap: seconds after it }]
   */
  async function draw({ parts, format, onProgress }) {
    const pause = new MessageChannel(), turns = []; // lets the page breathe between pictures, also while the tab is in the background (timers are slowed there)
    pause.port1.onmessage = () => turns.shift()?.();
    const breathe = () => new Promise((r) => { turns.push(r); pause.port2.postMessage(0); });
    let said = null, i = 0, done = 0;
    const letters = parts.map((p) => p.text.length || 30), all = letters.reduce((a, b) => a + b, 0);
    try {
      cancelled = hidden = false;
      for (const [n, part] of parts.entries()) {
        said = part.text ? await speech.prepare(part.text) : null;
        if (part.text && !said) throw cancelled ? new Cancelled() : new Error('the speech could not be made');
        rec ??= await startRecording({ stage, format });
        const from = i / FPS + (n ? 0 : LEAD), length = said?.duration ?? part.silence ?? 0, until = Math.ceil((from + length + (n === parts.length - 1 ? TAIL : part.gap ?? 0)) * FPS), first = i;
        if (said) await rec.addSound(said.url, from);
        drives = true; if (!n) show('making');
        part.start?.();
        for (; i < until; i++) {
          if (cancelled) throw new Cancelled();
          said?.moveTo(i / FPS - from);
          advance(1 / FPS, 1 / FPS);
          await rec.frameAt(i / FPS);
          if (i % 5 === 0) { const share = done + (letters[n] * (i - first)) / (until - first); say(`Making the video: ${Math.round((100 * share) / all)} %`); onProgress?.(share, all); }
          await breathe();
        }
        done += letters[n];
        said?.end(); said = null;
      }
      drives = false;
      show('stopping');
      finished(await rec.stop(i / FPS));
    } finally { drives = false; said?.end(); pause.port1.close(); }
  }

  async function make() {
    const text = $('speech-text').value.trim();
    if (!text) { show('idle'); say('Type something to say first, or untick "Speak the text".', 'error'); return; }
    await draw({ parts: [{ text }], format: FORMATS[size.value] });
  }

  /** The text as a video of the photo itself, made by the backend's neural model. */
  async function makePhoto() {
    const said = await speech.prepare();
    if (!said) { show('idle'); say($('speech-text').value.trim() ? 'No video: the speech could not be made.' : 'Type something to say first.', 'error'); return; }
    cancelled = false;
    show('making');
    say('Starting the photo video...');
    let job;
    try {
      job = await runTalkingJob({
        api: { createTalkingJob, getTalkingJob, deleteTalkingJob, fetchBlob }, avatarId: getAvatarId(), speechId: said.id, sharpen: sharpen.checked, speed: speed.value,
        onProgress: (j) => { said.end(); say(progressText(j)); }, // the backend has its own copy of the speech once the job exists
        isCancelled: () => cancelled,
      });
    } catch (e) {
      said.end();
      throw e instanceof TalkingCancelled ? new Cancelled() : new Error(`the photo video failed: ${e.message}`);
    }
    show('stopping');
    finished({ blob: job.blob, seconds: job.job.speech_seconds, missed: 0 });
  }

  /** The stage's Record button: always live, whatever the dock is set to. */
  async function live(opts) {
    if (state === 'recording') { stop(); return; }
    if (whyNoRecording()) throw new Error(whyNoRecording());
    if (state !== 'idle' || !can) throw new Error(can ? 'a recording is already being made' : 'this browser cannot record video');
    discard();
    show('preparing'); say('');
    try { await begin(opts); } catch (e) { broke(e); throw e; }
  }
  quick.button.addEventListener('click', () => { if (state === 'making') { cancelled = true; return; } live().catch(() => {}); });
  /** Not on a date: a recording that runs ends with what it had before, one being made is thrown away. */
  onForbidden((why) => {
    if (why && state === 'recording') stop();
    if (why) cancelled = true;
    show(state);
    if (why) say(why); else if (state === 'idle') explainMode();
  });
  setControl({ start: (opts = {}) => (state === 'recording' ? Promise.resolve() : live(opts)), stop });

  button.addEventListener('click', async () => {
    if (state === 'recording') { stop(); return; }
    if (state === 'making') { cancelled = true; return; }
    if (state !== 'idle') return;
    if (photoMode()) { // the photo or the backend's setup may have changed since the last look
      if (!talkingChoice(talkingStatus, getAvatarId()).ok) await refreshTalking();
      const choice = talkingChoice(talkingStatus, getAvatarId());
      if (!choice.ok) { say(choice.why, 'error'); return; }
    }
    discard();
    show('preparing'); say('');
    try { await (photoMode() ? makePhoto() : speak.checked ? make() : begin()); } catch (e) { broke(e); }
  });
  mode.addEventListener('change', () => { show('idle'); explainMode(); if (photoMode()) refreshTalking(); });
  mode.addEventListener('focus', () => refreshTalking()); // the backend may have been set up or restarted meanwhile
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'recording') hidden = true; });

  save.addEventListener('click', async () => {
    if (!result) return;
    const { blob, name, url } = result;
    if (window.showSaveFilePicker) { // asks where to put it, and remembers the folder
      try {
        const type = blob.type, file = await window.showSaveFilePicker({ id: 'avatar-video', suggestedName: name, startIn: 'videos', types: [{ description: 'Video', accept: { [type]: [name.slice(name.lastIndexOf('.'))] } }] });
        const w = await file.createWritable(); await w.write(blob); await w.close();
        info.textContent = `Saved as ${file.name}.`;
        return;
      } catch (e) { if (e.name === 'AbortError') return; console.warn(e); }
    }
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    info.textContent = `${name} is in your Downloads folder.`;
  });
  $('record-discard').addEventListener('click', discard);
  window.addEventListener('beforeunload', (e) => { if (state === 'recording' || state === 'making') e.preventDefault(); });
  speech.onPlay = (audio, delaySeconds) => { recordAudio(audio, { delay: delaySeconds, label: 'speech' }); }; // also what is spoken with the Speak button during a recording
  show('idle');
  explainMode();
  refreshTalking();
  return {
    /** Call right after every drawing of the stage. */
    frame() { if (state === 'recording') rec?.frame(); },
    /** Several speeches as one video, for the presenter: see draw(). true when it was made, false when it was cancelled; throws when it could not be made. */
    async makeShow(opts) {
      if (!can) throw new Error('this browser cannot record video (use a current Chrome or Edge)');
      if (whyNoRecording()) throw new Error(whyNoRecording());
      if (state !== 'idle') throw new Error('a recording is already being made');
      discard(); show('preparing'); say('');
      try { await draw(opts); return true; } catch (e) { broke(e); if (e instanceof Cancelled) return false; throw e; }
    },
    cancel() { cancelled = true; },
    /** True while a video is made frame by frame: the page must not move the avatar itself. */
    get drives() { return drives; },
    get state() { return state; },
  };
}

/** The round button on the stage that records it live, and the time while it does. */
function makeStageButton() {
  const button = Object.assign(document.createElement('button'), { type: 'button', id: 'stage-record', title: 'Record what is on the stage, live, with its sound (a mood, the conversation, a live room call). Press again to stop.' });
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="text">Record</span>';
  document.body.appendChild(button);
  const text = button.querySelector('.text'), usual = button.title;
  return {
    button,
    show(state, can, why = null) {
      button.dataset.state = state;
      button.setAttribute('aria-pressed', String(state === 'recording'));
      button.disabled = !can || !!why || state === 'preparing' || state === 'stopping';
      button.title = why ?? usual;
      text.textContent = state === 'recording' ? 'Stop 0:00' : state === 'making' ? 'Cancel' : state === 'preparing' ? 'Starting...' : state === 'stopping' ? 'Making the file...' : 'Record';
      if (!can) button.title = 'This browser cannot record video. Use a current Chrome or Edge.';
    },
    time(s) { if (button.dataset.state === 'recording') text.textContent = `Stop ${clockText(s)}`; },
  };
}

/** Share, beside Save video, where the browser can hand a video file to another app (Windows' share box, a phone's share sheet). */
function makeShareButton(save) {
  const button = Object.assign(document.createElement('button'), { type: 'button', id: 'record-share', textContent: 'Share...', hidden: true, title: 'Hand the video to another app (mail, chat) without saving it first' });
  save.after(button);
  let file = null;
  button.addEventListener('click', async () => {
    if (!file) return;
    try { await navigator.share({ files: [file], title: 'My avatar video' }); } catch (e) { if (e.name !== 'AbortError') console.warn(e); }
  });
  return {
    offer(blob, name) {
      file = typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null;
      button.hidden = !(file && navigator.canShare?.({ files: [file] }));
    },
  };
}
