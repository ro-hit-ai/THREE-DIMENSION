// Mirror mode's button and camera: the avatar copies the face in front of the webcam (blinks, smile, mouth, head turns), live.
// The camera's picture stays in this browser: it is shown in a small preview, read by the tracker (tracker.js) and never stored or sent.
import './mirror.css';
import { createMirror } from '../avatar/mirror.js';

const TEXT = {
  idle: 'The avatar copies your face through the webcam. The picture stays on this computer and is not saved.',
  loading: 'Starting the camera and the face tracker...',
  centring: 'Look at the screen for a moment...',
  following: 'Following your face.',
  lost: "Can't see a face. Look at the camera, with light on your face.",
  denied: "The camera wasn't allowed. Allow it for this page (the camera sign in the address bar), then try again.",
  none: 'No camera was found on this computer.',
  busy: 'The camera is in use by another app. Close it there, then try again.',
  failed: "Mirror mode couldn't start",
};

/**
 * @param container where the controls go (they are made here)
 * @param opts.getAvatar () => the avatar on the stage now; opts.onStart / opts.onStop: called when mirror mode starts and stops
 * @param opts.loadTracker for tests: replaces tracker.js
 */
export function initMirrorPanel(container, { getAvatar, onStart = () => {}, onStop = () => {}, loadTracker = null, getUserMedia = null } = {}) {
  const box = document.createElement('div');
  box.id = 'mirror';
  box.innerHTML = `
    <div class="row">
      <button id="mirror-toggle" type="button" aria-pressed="false">📷 Mirror me</button>
      <button id="mirror-centre" type="button" hidden>Re-centre</button>
      <label id="mirror-flip-row" hidden><input id="mirror-flip" type="checkbox" checked> Like a mirror</label>
    </div>
    <video id="mirror-video" muted playsinline hidden aria-label="Your webcam picture, shown as a mirror"></video>
    <p id="mirror-status" class="hint" role="status" aria-live="polite"></p>`;
  container.append(box);
  const $ = (id) => box.querySelector(`#${id}`);
  const btn = $('mirror-toggle'), centreBtn = $('mirror-centre'), flipRow = $('mirror-flip-row'), flip = $('mirror-flip'), video = $('mirror-video'), status = $('mirror-status');
  const say = (key, extra = '') => { status.textContent = TEXT[key] + extra; status.dataset.state = key; };
  say('idle');

  let stream = null, tracker = null, mirror = null, running = false, frameReq = 0, lastT = 0, shown = null, starting = null;

  function setButtons(on) {
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Stop mirror' : '📷 Mirror me';
    centreBtn.hidden = flipRow.hidden = video.hidden = !on;
  }

  function step(now) {
    if (!running) return;
    schedule();
    if (video.readyState < 2) return;
    const dt = lastT ? (now - lastT) / 1000 : 1 / 30;
    lastT = now;
    let frame = null;
    try { frame = tracker.detect(video, now); } catch (e) { console.error(e); }
    const state = mirror.update(frame, dt);
    const avatar = getAvatar();
    if (shown && shown !== avatar) shown.setMirror?.(null); // the character was changed: the old one gets its own life back
    shown = avatar;
    avatar.setMirror?.(state);
    const key = !state.found ? 'lost' : state.centring ? 'centring' : 'following';
    if (status.dataset.state !== key) say(key);
  }
  // a new camera frame, where the browser can say so; otherwise every screen frame (the tracker then skips repeats cheaply)
  const schedule = () => { frameReq = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step); };

  async function start() {
    say('loading');
    btn.disabled = true;
    try {
      const media = getUserMedia ?? ((c) => navigator.mediaDevices.getUserMedia(c));
      stream = await media({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user', frameRate: { ideal: 30 } }, audio: false });
      video.srcObject = stream;
      await video.play();
      tracker ??= await (loadTracker ?? (await import('./tracker.js')).loadTracker)();
      mirror = createMirror({ mirrored: flip.checked });
      running = true; lastT = 0;
      setButtons(true);
      onStart();
      say('centring');
      schedule();
    } catch (e) {
      console.error(e);
      stopCamera();
      const key = e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'none' : e?.name === 'NotReadableError' ? 'busy' : 'failed';
      say(key, key === 'failed' ? `: ${e?.message ?? e}` : '');
    } finally {
      btn.disabled = false;
    }
  }

  function stopCamera() {
    running = false;
    if (frameReq) { if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameReq); else cancelAnimationFrame(frameReq); frameReq = 0; }
    for (const t of stream?.getTracks() ?? []) t.stop();
    stream = null;
    video.srcObject = null;
  }

  function stop() {
    stopCamera();
    (shown ?? getAvatar())?.setMirror?.(null);
    shown = null;
    setButtons(false);
    say('idle');
    onStop();
  }

  btn.addEventListener('click', () => { if (running) stop(); else starting ??= start().finally(() => { starting = null; }); });
  centreBtn.addEventListener('click', () => { mirror?.recentre(); say('centring'); });
  flip.addEventListener('change', () => { if (running) mirror = createMirror({ mirrored: flip.checked }); });
  window.addEventListener('pagehide', stopCamera);

  return { start, stop, get running() { return running; } };
}
