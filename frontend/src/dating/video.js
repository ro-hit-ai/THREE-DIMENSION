// Video on a date (docs/DATING_VIDEO.md): the last step after the photos, on only while both want it. The backend knows the two yeses and says only when
// there are both; until then our camera is seen by nobody but us.
const EVERY = 2000, MISSES = 2; // how often a yes is renewed (it lasts 12 s, dating_video.py); after so many unanswered tries the video ends: nobody can say that both still want it

/**
 * What happens, without the DOM, so the tests run it. States: 'off', 'preview' (we see ourselves), 'waiting' (our yes is given), 'on'.
 * @param ask (word?) -> { ready, mine, both } | null when the backend does not answer
 * @param camera () -> Promise<MediaStream>; send (track | null) -> whether it goes to the other
 * @param alone () -> whether exactly the two of us are in the room, on a direct line
 */
export function createVideo({ ask, camera, send, alone, onChange = () => {}, every = EVERY, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let state = 'off', why = '', stream = null, timer = null, misses = 0, busy = false, turn = 0; // turn: what is still under way from before a stop counts no more
  const go = (s, text = '') => { state = s; why = text; onChange(); };
  const closeCamera = () => { send(null); for (const t of stream?.getTracks() ?? []) { t.onended = null; t.stop(); } stream = null; };

  function stop(text = '', tell = true) {
    clearTimer(timer); turn++; busy = false;
    const said = state === 'waiting' || state === 'on';
    closeCamera();
    if (said && tell) ask('no'); // when it does not arrive, the yes runs out by itself
    if (state !== 'off' || text !== why) go('off', text);
  }
  function take(r) {
    if (!r) { if (++misses >= MISSES) { stop('The app is not answering, so the video is off.'); return; } } else {
      misses = 0;
      if (!alone()) { stop('Video needs a direct line between just the two of you.'); return; }
      if (!r.ready) { stop('Your photos are hidden again, so the video is off too.'); return; }
      if (!r.mine || (state === 'on' && !r.both)) { stop('The video has ended. It starts again only when you both say yes again.'); return; }
      if (r.both && state !== 'on') { if (!send(stream.getVideoTracks()[0])) { stop('The video could not be sent.'); return; } go('on'); }
    }
    const now = turn;
    timer = setTimer(async () => { const next = await ask('keep'); if (now === turn) take(next); }, every);
  }

  return {
    get state() { return state; },
    get why() { return why; },
    get stream() { return stream; },
    get busy() { return busy; },
    /** Opens our camera, for us alone. */
    async preview() {
      if (state !== 'off' || busy) return;
      busy = true; why = ''; onChange();
      const now = ++turn, r = await ask();
      if (now !== turn) return;
      const no = !r ? 'The app is not answering. Please try again in a moment.' : !r.ready ? 'Video is the step after your photos. First both of you say yes to \u201cThe photo\u201d, under Photos, step by step, in your chat.'
        : !alone() ? 'Video needs a direct line between just the two of you.' : '';
      if (no) { busy = false; go('off', no); return; }
      let got = null, wrong = null;
      try { got = await camera(); } catch (e) { wrong = e; }
      if (now !== turn) { for (const t of got?.getTracks() ?? []) t.stop(); return; } // left meanwhile: the light goes out again
      busy = false;
      if (!got) { go('off', wrong?.name === 'NotAllowedError' ? 'The browser may not use the camera. Allow it beside the address, then try again.' : wrong?.name === 'NotFoundError' ? 'No camera was found.' : 'The camera could not be opened. Another program may be using it.'); return; }
      stream = got; for (const t of got.getVideoTracks()) t.onended = () => stop('Your camera was turned off.');
      go('preview');
    },
    async yes() {
      if (state !== 'preview') return;
      misses = 0; const now = turn;
      go('waiting');
      const r = await ask('yes');
      if (now !== turn) return;
      if (!r) { stop('The app is not answering, so your yes was not saved.'); return; }
      take(r);
    },
    stop,
    /** Someone came or left, or the line changed. */
    check() { if ((state === 'on' || state === 'waiting') && !alone()) stop('Video needs a direct line between just the two of you.'); },
  };
}

export const openCamera = () => {
  if (!navigator.mediaDevices?.getUserMedia) return Promise.reject(new Error('no camera here'));
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' } });
};

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }

/** The part of the date with the pictures. theirs () -> their MediaStream | null; the other params as createVideo's. */
export function videoPart({ name, theirs, button, ...rest }) {
  const box = el('div', { className: 'dating-video' });
  const picture = (cls, label) => { const v = el('video', { className: cls, autoplay: true, playsInline: true, muted: true, disablePictureInPicture: true }); v.setAttribute('aria-label', label); return v; };
  const own = picture('own', 'You'), other = picture('other', name);
  let drawn = '';
  const show = (v, stream) => { if (v.srcObject !== stream) { v.srcObject = stream; if (stream) v.play?.().catch(() => {}); } };
  const video = createVideo({ camera: openCamera, ...rest, onChange: draw });
  function draw() {
    const { state, why, busy } = video;
    show(own, video.stream); show(other, state === 'on' ? theirs() : null); // theirs is looked at only when both said yes
    const key = `${state}|${why}|${busy}`;
    if (key === drawn) return;
    drawn = key; box.dataset.state = state;
    const text = el('p', { className: 'hint', textContent: state === 'preview' ? `Only you see this. ${name} sees it only if you both say yes.` : state === 'waiting' ? `You said yes to video. ${name} finds out only by saying yes too.` : why });
    text.setAttribute('role', 'status'); text.hidden = !text.textContent;
    box.replaceChildren(...(state === 'off' ? [button(busy ? 'Opening your camera\u2026' : '[video] Video, if you both want it', () => video.preview()), text]
      : state === 'preview' ? [own, text, el('div', { className: 'row dating-choose' }, button('Not now', () => video.stop()), button(`Yes, if ${name} says yes too`, () => video.yes(), 'primary'))]
        : state === 'waiting' ? [own, text, button('Take it back', () => video.stop())]
          : [el('div', { className: 'dating-video-both' }, other, own), button('Turn the video off for both', () => video.stop('The video is off.'))]));
    for (const v of [own, other]) if (v.isConnected && v.srcObject) v.play?.().catch(() => {}); // moved in the page: it stands still otherwise
  }
  draw();
  return { box, draw, video };
}
