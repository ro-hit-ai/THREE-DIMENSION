// Mirror mode's button and camera: the avatar copies the face in front of the webcam (blinks, smile, mouth, head turns), live.
// The camera's picture stays in this browser: it is shown in a small preview, read by the tracker (tracker.js) and never stored or sent.
import './mirror.css';
import { createFollower, whyNoCamera } from './follow.js';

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

  let starting = null;
  const follow = createFollower({ video, getAvatar, onState: say, onEnd: ended, ...(loadTracker && { loadTracker }), ...(getUserMedia && { getUserMedia }) });

  function setButtons(on) {
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Stop mirror' : '📷 Mirror me';
    centreBtn.hidden = flipRow.hidden = video.hidden = !on;
  }

  async function start() {
    say('loading');
    btn.disabled = true;
    try {
      if (!await follow.start({ mirrored: flip.checked })) return;
      setButtons(true);
      onStart();
    } catch (e) {
      console.error(e);
      const key = whyNoCamera(e);
      say(key, key === 'failed' ? `: ${e?.message ?? e}` : '');
    } finally {
      btn.disabled = false;
    }
  }
  function ended() { setButtons(false); say('idle'); onStop(); }
  function stop() { follow.stop(); ended(); }

  btn.addEventListener('click', () => { if (follow.running) stop(); else starting ??= start().finally(() => { starting = null; }); });
  centreBtn.addEventListener('click', () => { follow.recentre(); say('centring'); });
  flip.addEventListener('change', () => { follow.flip(flip.checked); });
  window.addEventListener('pagehide', follow.stop);

  return { start, stop, get running() { return follow.running; } };
}
