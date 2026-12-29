// The face tracker (tracker.js) in a thread of its own: reading a face takes some 40 ms on an ordinary laptop, and the stage goes on being drawn meanwhile.
// Magic Mirror's rings and watches open a second one of these for the hand: loading it takes seconds, and the face goes on being read.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import { loadHandTracker, loadTracker } from './tracker.js';

// how the package fetches its program in a worker. It reads what the program sets as it runs: a module runs only the first time it is
// imported, so a tracker made after the first (on the CPU, when the graphics card would not) gets it afresh.
let imports = 0;
self.import = (url) => import(/* @vite-ignore */ imports++ ? `${url}${url.includes('?') ? '&' : '?'}again=${imports}` : url);
const fileset = { wasmLoaderPath, wasmBinaryPath };
let tracker = null, hands = null;
self.onmessage = async ({ data }) => {
  if (data.load || data.loadHand) {
    try {
      if (data.loadHand) { hands = await loadHandTracker({ fileset, delegate: data.delegate }); if (!hands) throw new Error('the hand tracker could not start'); } else tracker = await loadTracker({ fileset });
      self.postMessage({ ready: tracker?.delegate ?? 'hand' });
    } catch (e) { self.postMessage({ failed: String(e?.message ?? e) }); }
    return;
  }
  if (hands) { let hand = null; try { hand = hands.read(data.picture, data.at); } catch (e) { console.error(e); } data.picture.close(); self.postMessage({ hand }); return; }
  let frame = null;
  try { const r = tracker.detect(data.picture, data.at); frame = r && (data.keep ? r : { scores: r.scores, matrix: r.matrix }); } catch (e) { console.error(e); }
  if (data.keep) { self.postMessage({ frame, picture: data.picture }, [data.picture]); return; } // the try-on draws the very frame that was read
  data.picture.close(); self.postMessage({ frame });
};
