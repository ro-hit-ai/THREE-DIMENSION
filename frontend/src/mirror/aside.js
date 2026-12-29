// The trackers in workers (tracker.worker.js), one for the face and, once a ring or a watch is chosen in Magic Mirror, one for the hand: loading the hand's takes seconds, and
// the mirror must not stand still meanwhile. The hand is read on the processor: on the graphics card, making its programs held up the face too. No MediaPipe here, for the tests.
/** Pixels along the longer side of the hand's own picture. */
export const HAND_PICTURE = 640;
/** The size of the hand's picture: as large as that at most, in the same shape. */
export function handSize(w, h) { const k = Math.min(1, HAND_PICTURE / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; }
/**
 * The hand's own picture, small and in ordinary memory (willReadFrequently). A camera picture lies on the graphics card, and there the hand would wait until the card is through with
 * the face, on every picture. The places it finds are shares of the picture, so they count for the large one too.
 */
function handPictures() {
  let g = null;
  return async (p) => {
    const [w, h] = handSize(p.width, p.height);
    try { if (g?.canvas.width !== w || g.canvas.height !== h) g = new OffscreenCanvas(w, h).getContext('2d', { alpha: false, willReadFrequently: true }); g.drawImage(p, 0, 0, w, h); return g.canvas.transferToImageBitmap(); } catch { g = null; return createImageBitmap(p); } // no such canvas in this browser
  };
}
/**
 * detect() gives a promise here. open () -> { ask (message, move) -> its answer, end () }: a new worker; here (): the tracker on the page, where no worker can be had;
 * copy (picture) -> the hand's; soon (): how long a picture waits for the hand before the first one was found.
 */
export async function readAside({ open, here, copy = handPictures(), soon = () => new Promise((ok) => setTimeout(ok, 60, null)) } = {}) {
  let face = null, hand = null, handReady = false, handBusy = false, handSeen = false, closed = false; // handSeen: it has found a hand once, so all of it has run
  try {
    face = open();
    const r = await face.ask({ load: true });
    if (!r.ready) throw new Error(r.failed);
    /** The hand's worker, begun when it is first asked for; null until it is ready. */
    function handWorker() {
      if (!hand) {
        try { const mine = hand = open(); mine.ask({ loadHand: true, delegate: 'CPU' }).then((a) => { handReady = !!a.ready; if (closed || !a.ready) mine.end(); }, (e) => { console.error('hand tracker', e); mine.end(); }); } catch (e) { hand = { end() {} }; console.error('hand tracker', e); }
      }
      return handReady && !handBusy ? hand : null;
    }
    function handIn(w, picture, at) {
      handBusy = true;
      return w.ask({ picture, at }, [picture]).then((a) => { handSeen ||= !!a.hand; return a.hand; }, (e) => { console.error('hand tracker', e); handReady = false; hand.end(); return null; }).finally(() => { handBusy = false; });
    }
    return {
      delegate: r.ready,
      /** One at a time: the next only when the last has answered. */
      async detect(source, at) { const picture = await createImageBitmap(source); return (await face.ask({ picture, at }, [picture])).frame; },
      /** A picture (ImageBitmap) is read and handed back with what was found in it, landmarks too: { frame, picture }. Used by the try-on (src/tryon/). hands: a hand in the same picture too. */
      async read(picture, at, { hands = false } = {}) {
        const w = hands ? handWorker() : null, found = w ? handIn(w, await copy(picture), at) : null; // both read the same picture at the same time; the hand's is made before the face's worker has the card
        const a = await face.ask({ picture, at, keep: true }, [picture]);
        // its first readings take seconds (its programs are made then): until it has found a hand once, the picture does not wait for it
        return { frame: hands ? { ...a.frame, hand: handSeen ? await found : await Promise.race([found, soon()]) } : a.frame, picture: a.picture };
      },
      close() { closed = true; face.end(); hand?.end(); },
    };
  } catch (e) { console.warn('face tracker: not in a worker here, on the page instead', e); face?.end(); return here(); }
}
