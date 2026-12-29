// The face tracker (tracker.js) in a thread of its own: reading a face takes some 40 ms on an ordinary laptop, and the stage goes on being drawn meanwhile.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import { loadTracker } from './tracker.js';

// how the package fetches its program in a worker. It reads what the program sets as it runs, once for each tracker made: a module runs only
// the first time it is imported, so each tracker after the first (the hand's, for Magic Mirror's rings and watches) gets it afresh.
let imports = 0;
self.import = (url) => import(/* @vite-ignore */ imports++ ? `${url}${url.includes('?') ? '&' : '?'}again=${imports}` : url);
let tracker = null;
self.onmessage = async ({ data }) => {
  if (data.load) {
    try { tracker = await loadTracker({ fileset: { wasmLoaderPath, wasmBinaryPath } }); self.postMessage({ ready: tracker.delegate }); } catch (e) { self.postMessage({ failed: String(e?.message ?? e) }); }
    return;
  }
  let frame = null;
  try { const r = tracker.detect(data.picture, data.at); frame = r && (data.keep ? r : { scores: r.scores, matrix: r.matrix }); } catch (e) { console.error(e); }
  if (data.hands) { let hand = null; try { hand = await tracker.handIn(data.picture, data.at); } catch (e) { console.error(e); } frame = { ...frame, hand }; } // Magic Mirror's rings and watches: the hand in the same frame
  if (data.keep) { self.postMessage({ frame, picture: data.picture }, [data.picture]); return; } // the try-on draws the very frame that was read
  data.picture.close(); self.postMessage({ frame });
};
