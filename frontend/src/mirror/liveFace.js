// One's own face in a hangout (docs/MIRROR_MODE.md): the avatar smiles, raises its brows and turns its head as the person does, and the others see it.
// Off until pressed, each time. While the camera is on, a sign says so on top of everything, with a button that ends it. What goes to the others are the
// avatar's face values (rooms/protocol.js cleanMirror), never a picture.
import { iconWords } from '../ui/icons.js';
import './liveFace.css';
import { createFollower, whyNoCamera } from './follow.js';

const SAYS = {
  loading: 'Starting your camera…', centring: 'Look at the screen for a moment…', following: 'Camera on: your avatar shows your face', lost: 'Camera on, but it can’t see your face',
  denied: 'The camera wasn’t allowed. Allow it in the address bar, then try again.', none: 'No camera was found.', busy: 'Another app is using the camera. Close it there, then try again.', failed: 'The live face couldn’t start.',
  gone: 'The camera was turned off.',
};
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }

/** getAvatar () -> our avatar; host: where the sign goes; keep: remembers that it was explained once; follower: for tests */
export function createLiveFace({ getAvatar, host = document.body, keep = globalThis.localStorage, follower = createFollower }) {
  const video = el('video', { muted: true, playsInline: true }); video.setAttribute('aria-label', 'Your camera, only you see this');
  const words = el('p'), acts = el('div', { className: 'live-face-acts' }), sign = el('div', { id: 'live-face', hidden: true }, video, words, acts); words.setAttribute('role', 'status');
  const buttons = new Set(); let state = 'off', timer = 0;
  const act = (text, fn, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', fn); return b; };
  const isOn = () => ['loading', 'centring', 'following', 'lost'].includes(state);

  function set(next) {
    if (next === state) return;
    const was = isOn(); state = next; clearTimeout(timer);
    sign.hidden = next === 'off'; sign.dataset.state = next; video.hidden = !isOn() || next === 'loading';
    if (next === 'ask') {
      words.textContent = 'Your avatar will copy your face: your smile, eyebrows, eyes, mouth and head. The camera picture stays on this device. The others only see your avatar move.';
      acts.replaceChildren(act('Not now', () => set('off')), act('Turn on my camera', begin, 'primary')); acts.lastChild.focus?.({ preventScroll: true });
    } else {
      words.textContent = SAYS[next] ?? '';
      if (isOn() !== was || !acts.childElementCount || next === 'loading') acts.replaceChildren(isOn() ? act('Turn off', stop) : act('Close', () => set('off')));
      if (!isOn() && next !== 'off') timer = setTimeout(() => set('off'), 9000);
    }
    for (const b of buttons) dress(b);
  }
  const follow = follower({ video, getAvatar, size: [320, 240], perSecond: 20, onState: set, onEnd: () => set('gone') }); // a small picture, read 20 times a second: as often as it is sent
  async function begin() {
    keep?.setItem('liveFaceKnown', 'yes'); set('loading');
    try { await follow.start(); } catch (e) { console.warn('live face', e); set(whyNoCamera(e)); }
  }
  function stop() { follow.stop(); set('off'); }
  function press() { if (isOn() || state === 'ask') stop(); else if (keep?.getItem('liveFaceKnown') === 'yes') begin(); else set('ask'); }
  function dress(b) { iconWords(b, isOn() ? '[smile] Face on' : '[smile] My face'); b.setAttribute('aria-pressed', String(isOn())); b.title = isOn() ? 'Turn the camera off' : 'Your avatar copies your face through the camera'; }
  host.append(sign);
  globalThis.addEventListener?.('pagehide', stop);
  return {
    /** A button for a row of tools. */
    button() { const b = act('', press); buttons.add(b); dress(b); return b; },
    /** Where the sign goes: pixels at the left and right that are taken, or (bottom) it stands on top of a panel that high. */
    place({ left = 0, right = 0, bottom = 0 } = {}) { sign.classList.toggle('low', bottom > 0); for (const [k, v] of Object.entries({ left, right, bottom })) sign.style.setProperty(`--taken-${k}`, `${v}px`); },
    stop, get on() { return isOn(); }, get state() { return state; },
  };
}
