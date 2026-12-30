// The face tracker for mirror mode: MediaPipe Face Landmarker (Google, Apache-2.0), run in this browser. Every file it needs is served by this app
// (the program from the npm package, the model from public/models/face-tracker/), so nothing is fetched from the internet and no picture leaves
// the computer. Version 0.10.35 is pinned on purpose: from 1.0.0 on, the package reports usage figures to a Google server every minute.
import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import { readAside } from './aside.js';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

export const MODEL_URL = '/models/face-tracker/face_landmarker.task';
export const HAND_MODEL_URL = '/models/hand-tracker/hand_landmarker.task'; // Magic Mirror's rings and watches (src/tryon/hand.js): asked for only when one is chosen

/**
 * Loads the tracker (a few seconds the first time: about 14 MB of program and 4 MB of model, all from this app).
 * @returns { detect(source, timeMs) -> { scores, matrix } | null, delegate, close() }
 */
export async function loadTracker({ modelUrl = MODEL_URL, fileset = { wasmLoaderPath, wasmBinaryPath } } = {}) {
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: modelUrl, delegate },
    runningMode: 'VIDEO', numFaces: 1,
    outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  let delegate = 'GPU', landmarker;
  try { landmarker = await FaceLandmarker.createFromOptions(fileset, options('GPU')); } catch (e) { // no WebGL for it here: the CPU is fast enough for one face
    console.warn('face tracker: GPU not available, using the CPU', e);
    delegate = 'CPU';
    landmarker = await FaceLandmarker.createFromOptions(fileset, options('CPU'));
  }
  let lastTime = -1, hands = null;
  /** One hand in the same frame, or null; loaded the first time it is asked for, and null until then: the face goes on being read meanwhile. */
  function handIn(source, t) {
    if (!hands) { hands = { read: () => null }; loadHandTracker({ fileset, delegate }).then((h) => { if (h) hands = h; }); }
    return hands.read(source, t);
  }
  return {
    delegate,
    handIn,
    /** One frame of a video, canvas or image. Times must grow, in milliseconds. */
    detect(source, timeMs) {
      const t = Math.max(timeMs, lastTime + 1); // the tracker refuses a time that does not move on
      lastTime = t;
      const r = landmarker.detectForVideo(source, t);
      if (!r?.faceBlendshapes?.length || !r.facialTransformationMatrixes?.length) return null;
      return { scores: r.faceBlendshapes[0], matrix: Array.from(r.facialTransformationMatrixes[0].data), landmarks: r.faceLandmarks?.[0] ?? null };
    },
    /** As the worker's read(): the same picture back, with what was found in it. */
    async read(picture, timeMs, { hands: wantHands = false } = {}) {
      let frame = null, hand = null;
      try { frame = this.detect(picture, timeMs); } catch (e) { console.error(e); }
      if (wantHands) try { hand = handIn(picture, timeMs); } catch (e) { console.error(e); }
      return { frame: wantHands ? { ...frame, hand } : frame, picture };
    },
    close() { landmarker.close(); },
  };
}

/** The hand tracker, about 8 MB: { read (source, timeMs) -> { image, world, label, score } or null }; null if it cannot start. */
export async function loadHandTracker({ fileset = { wasmLoaderPath, wasmBinaryPath }, delegate = 'GPU' } = {}) {
  const h = await loadHands(fileset, delegate); if (!h) return null;
  let last = -1;
  return {
    read(source, t) {
      last = Math.max(t, last + 1); const r = h.detectForVideo(source, last);
      if (!r?.landmarks?.length) return null;
      const c = r.handedness?.[0]?.[0] ?? r.handednesses?.[0]?.[0];
      return { image: r.landmarks[0].map(({ x, y, z }) => [x, y, z]), world: r.worldLandmarks[0].map(({ x, y, z }) => [x, y, z]), label: c?.categoryName ?? 'Right', score: c?.score ?? 0 };
    },
  };
}
/** MediaPipe Hand Landmarker (Apache-2.0, from public/models/hand-tracker/), one hand; null if it cannot start. */
async function loadHands(fileset, delegate, modelUrl = HAND_MODEL_URL) {
  const options = (d) => ({ baseOptions: { modelAssetPath: modelUrl, delegate: d }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { return await HandLandmarker.createFromOptions(fileset, options(delegate)); } catch (e) {
    console.warn('hand tracker: not with the', delegate, e);
    try { return await HandLandmarker.createFromOptions(fileset, options('CPU')); } catch (e2) { console.error('hand tracker: could not start', e2); return null; }
  }
}

/** A worker (tracker.worker.js) and how it is asked: one question at a time, the next only when the last has been answered. */
function openWorker() {
  const worker = new Worker(new URL('./tracker.worker.js', import.meta.url), { type: 'module' });
  return { ask: (send, move = []) => new Promise((ok, no) => { worker.onmessage = (e) => ok(e.data); worker.onerror = (e) => no(new Error(e.message || 'the worker stopped')); worker.postMessage(send, move); }), end: () => worker.terminate() };
}

/** The same in a worker, where the browser can (aside.js). Else here on the page. */
export const loadTrackerAside = () => readAside({ open: openWorker, here: () => loadTracker() });

/** Only the hand, in a worker of its own (wonders/gravity/): { read (source, timeMs) -> as loadHandTracker's read, close () }; throws when it cannot start. */
export async function loadHandAside() {
  const w = openWorker(), a = await w.ask({ loadHand: true, delegate: 'CPU' }).catch((e) => ({ failed: e.message })); if (!a.ready) { w.end(); throw new Error(a.failed ?? 'the hand tracker could not start'); }
  return { async read(source, at) { const picture = await createImageBitmap(source); return (await w.ask({ picture, at }, [picture])).hand; }, close: () => w.end() };
}
