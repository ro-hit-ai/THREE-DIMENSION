// The recording controls in the dock, and the finished video with Save and Discard. Two ways to record:
// "Speak the text" makes the spoken text into a video frame by frame; without it, what happens on the stage is recorded live until Stop.
// A third way, "Photo", has the backend make the video from the uploaded photo itself with a neural model (talking.js).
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
  if (!can) { button.disabled = true; say('This browser cannot record video. Use a current Chrome or Edge.', 'error'); }

  function show(next) {
    state = next;
    button.textContent = next === 'recording' ? 'Stop recording' : next === 'making' ? 'Cancel' : next === 'preparing' ? 'Preparing...' : next === 'stopping' ? 'Making the file...' : 'Record video';
    button.disabled = (!can && !photoMode()) || next === 'preparing' || next === 'stopping'; // the photo video is made by the backend
    button.setAttribute('aria-pressed', String(next === 'recording' || next === 'making'));
    size.disabled = speak.disabled = mode.disabled = sharpen.disabled = speed.disabled = next !== 'idle';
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
  async function begin() {
    rec = await startRecording({ stage, format: FORMATS[size.value] });
    hidden = document.hidden;
    show('recording');
    say('Recording 0:00');
    ticking = setInterval(() => {
      const s = rec.seconds();
      say(`Recording ${clockText(s)}${hidden ? '. The picture stood still while this tab was in the background.' : ''}`);
      if (s >= MAX_SECONDS) stop();
    }, 250);
    rec.fail.then((e) => { if (state === 'recording') broke(e); });
  }
  function stop() {
    if (state !== 'recording') return;
    show('stopping');
    clearInterval(ticking);
    say('Making the file...');
    const made = rec.stop();
    speech.stop();
    made.then(finished, broke);
  }
  function broke(e) {
    if (!(e instanceof Cancelled)) console.error(e);
    clearInterval(ticking);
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
    info.textContent = `${clockText(r.seconds)}, ${sizeText(r.blob.size)}${hidden ? '. The picture stands still where the tab was in the background.' : r.missed > 0.1 * r.seconds * 30 ? '. This computer could not keep up, so the picture may stutter; try a smaller size.' : ''}`;
    box.hidden = false;
    say('');
    save.focus();
  }

  /** The text as a video, drawn frame by frame: it takes as long as this computer needs, and every picture is in its place. */
  async function make() {
    const said = await speech.prepare();
    if (!said) { show('idle'); say($('speech-text').value.trim() ? 'No video: the speech could not be made.' : 'Type something to say first, or untick "Speak the text".', 'error'); return; }
    const pause = new MessageChannel(), turns = []; // lets the page breathe between pictures, also while the tab is in the background (timers are slowed there)
    pause.port1.onmessage = () => turns.shift()?.();
    const breathe = () => new Promise((r) => { turns.push(r); pause.port2.postMessage(0); });
    const seconds = LEAD + said.duration + TAIL, count = Math.ceil(seconds * FPS);
    try {
      rec = await startRecording({ stage, format: FORMATS[size.value] });
      await rec.addSound(said.url, LEAD);
      drives = true; cancelled = hidden = false;
      show('making');
      for (let i = 0; i < count; i++) {
        if (cancelled) throw new Cancelled();
        said.moveTo(i / FPS - LEAD);
        advance(1 / FPS, 1 / FPS);
        await rec.frameAt(i / FPS);
        if (i % 5 === 0) say(`Making the video: ${Math.round((100 * i) / count)} %`);
        await breathe();
      }
      drives = false;
      show('stopping');
      finished(await rec.stop(count / FPS));
    } finally { drives = false; said.end(); pause.port1.close(); }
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
  speech.onPlay = (audio, delaySeconds) => { if (state === 'recording') rec.addAudio(audio, delaySeconds); }; // also what is spoken with the Speak button during a recording
  show('idle');
  explainMode();
  refreshTalking();
  return {
    /** Call right after every drawing of the stage. */
    frame() { if (state === 'recording') rec?.frame(); },
    /** True while a video is made frame by frame: the page must not move the avatar itself. */
    get drives() { return drives; },
    get state() { return state; },
  };
}
