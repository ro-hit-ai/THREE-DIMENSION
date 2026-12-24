// Follows the face in front of the webcam and hands it to our avatar (avatar.setMirror). Used by mirror mode (panel.js) and in hangouts
// (liveFace.js). The camera's picture stays in this browser: the tracker (tracker.js) reads it frame by frame, and nothing is stored or sent.
import { createMirror } from '../avatar/mirror.js';

let shared = null; // one tracker for the page: it is 18 MB to load
const theTracker = () => (shared ??= import('./tracker.js').then((t) => t.loadTrackerAside()).catch((e) => { shared = null; throw e; }));

/** Why the camera did not start: 'denied' | 'none' | 'busy' | 'failed'. */
export const whyNoCamera = (e) => (e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'none' : e?.name === 'NotReadableError' ? 'busy' : 'failed');

/**
 * @param video the <video> the camera plays in; getAvatar () -> the avatar on the stage now
 * @param onState ('centring' | 'following' | 'lost') when it changes; onEnd () the camera went away by itself (unplugged, permission taken back)
 * @param size of the picture asked for; perSecond how often the face is read at most
 * @param loadTracker, getUserMedia for tests
 */
export function createFollower({ video, getAvatar, onState = () => {}, onEnd = () => {}, size = [640, 480], perSecond = Infinity, loadTracker = theTracker, getUserMedia = (c) => navigator.mediaDevices.getUserMedia(c) }) {
  let stream = null, tracker = null, mirror = null, running = false, frameReq = 0, lastT = 0, reading = false, shown = null, state = '', turn = 0;

  // a new camera frame, where the browser can say so; otherwise every screen frame (the tracker then skips repeats cheaply)
  const schedule = () => { frameReq = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step); };
  async function step(now) {
    if (!running) return;
    schedule();
    if (reading || video.readyState < 2 || (lastT && now - lastT < 1000 / perSecond - 4)) return;
    const dt = lastT ? (now - lastT) / 1000 : 1 / 30;
    lastT = now;
    let frame = null; const mine = turn;
    reading = true;
    try { frame = await tracker.detect(video, now); } catch (e) { console.error(e); }
    reading = false;
    if (mine !== turn) return; // stopped meanwhile
    const s = mirror.update(frame, dt), avatar = getAvatar();
    if (shown && shown !== avatar) shown.setMirror?.(null); // the character was changed: the old one gets its own life back
    shown = avatar;
    avatar.setMirror?.(s);
    const key = !s.found ? 'lost' : s.centring ? 'centring' : 'following';
    if (key !== state) onState(state = key);
  }
  const off = (media) => { for (const t of media?.getTracks() ?? []) { t.onended = null; t.stop(); } };
  function stop() {
    turn++; running = false; state = '';
    if (frameReq) { if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameReq); else cancelAnimationFrame(frameReq); frameReq = 0; }
    off(stream); stream = null; video.srcObject = null;
    shown?.setMirror?.(null); shown = null;
  }
  return {
    /** Resolves to true when it follows, false when stop() came first. Throws what the camera or the tracker threw. */
    async start({ mirrored = true } = {}) {
      stop(); const mine = turn;
      try {
        const media = await getUserMedia({ video: { width: { ideal: size[0] }, height: { ideal: size[1] }, facingMode: 'user', frameRate: { ideal: 30 } }, audio: false });
        if (mine !== turn) { off(media); return false; }
        stream = media; for (const t of media.getTracks()) t.onended = () => { if (stream === media) { stop(); onEnd(); } };
        video.srcObject = media; await video.play();
        tracker = await loadTracker();
        if (mine !== turn) return false;
      } catch (e) { if (mine !== turn) return false; stop(); throw e; }
      mirror = createMirror({ mirrored }); running = true; lastT = 0; reading = false; onState(state = 'centring'); schedule();
      return true;
    },
    stop,
    recentre() { mirror?.recentre(); },
    flip(mirrored) { if (running) mirror = createMirror({ mirrored }); },
    get running() { return running; },
  };
}
