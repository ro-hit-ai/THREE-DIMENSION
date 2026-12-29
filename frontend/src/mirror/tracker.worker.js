// The face tracker (tracker.js) in a thread of its own: reading a face takes some 40 ms on an ordinary laptop, and the stage goes on being drawn meanwhile.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import { loadTracker } from './tracker.js';

self.import = (url) => import(/* @vite-ignore */ url); // how the package fetches its program in a worker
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
