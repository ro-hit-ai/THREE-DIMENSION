// The face tracker for mirror mode: MediaPipe Face Landmarker (Google, Apache-2.0), run in this browser. Every file it needs is served by this app
// (the program from the npm package, the model from public/models/face-tracker/), so nothing is fetched from the internet and no picture leaves
// the computer. Version 0.10.35 is pinned on purpose: from 1.0.0 on, the package reports usage figures to a Google server every minute.
import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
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
  let lastTime = -1, hands = null, handsTime = -1;
  /** One hand in the same frame (loaded the first time it is asked for, about 8 MB): { image, world, label, score } or null. */
  async function handIn(source, t) {
    hands ??= loadHands(fileset, delegate);
    const h = await hands; if (!h) return null;
    const at = Math.max(t, handsTime + 1); handsTime = at;
    const r = h.detectForVideo(source, at);
    if (!r?.landmarks?.length) return null;
    const c = r.handedness?.[0]?.[0] ?? r.handednesses?.[0]?.[0];
    return { image: r.landmarks[0].map(({ x, y, z }) => [x, y, z]), world: r.worldLandmarks[0].map(({ x, y, z }) => [x, y, z]), label: c?.categoryName ?? 'Right', score: c?.score ?? 0 };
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
      if (wantHands) try { hand = await handIn(picture, timeMs); } catch (e) { console.error(e); }
      return { frame: wantHands ? { ...frame, hand } : frame, picture };
    },
    close() { landmarker.close(); },
  };
}

/** The hand tracker (MediaPipe Hand Landmarker, Apache-2.0, from public/models/hand-tracker/), one hand; null if it cannot start. */
async function loadHands(fileset, delegate, modelUrl = HAND_MODEL_URL) {
  const options = (d) => ({ baseOptions: { modelAssetPath: modelUrl, delegate: d }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { return await HandLandmarker.createFromOptions(fileset, options(delegate)); } catch (e) {
    console.warn('hand tracker: not with the', delegate, e);
    try { return await HandLandmarker.createFromOptions(fileset, options('CPU')); } catch (e2) { console.error('hand tracker: could not start', e2); return null; }
  }
}

/** The same in a worker (tracker.worker.js), where the browser can: detect() then gives a promise. Else here on the page. */
export async function loadTrackerAside() {
  let worker = null;
  try {
    worker = new Worker(new URL('./tracker.worker.js', import.meta.url), { type: 'module' });
    const answer = (send, move = []) => new Promise((ok, no) => { worker.onmessage = (e) => ok(e.data); worker.onerror = (e) => no(new Error(e.message || 'the worker stopped')); worker.postMessage(send, move); });
    const r = await answer({ load: true });
    if (!r.ready) throw new Error(r.failed);
    return {
      delegate: r.ready,
      /** One at a time: the next only when the last has answered. */
      async detect(source, at) { const picture = await createImageBitmap(source); return (await answer({ picture, at }, [picture])).frame; },
      /** A picture (ImageBitmap) is read and handed back with what was found in it, landmarks too: { frame, picture }. Used by the try-on (src/tryon/). */
      async read(picture, at, { hands = false } = {}) { const r = await answer({ picture, at, keep: true, hands }, [picture]); return { frame: r.frame, picture: r.picture }; },
      close() { worker.terminate(); },
    };
  } catch (e) { console.warn('face tracker: not in a worker here, on the page instead', e); worker?.terminate(); return loadTracker(); }
}
