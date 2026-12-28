// magic-mirror.html's start.
import { startMagicMirror } from './app.js';

try { startMagicMirror(); } catch (e) {
  console.error(e);
  const s = document.getElementById('mm-status'); s.hidden = false; s.dataset.state = 'failed';
  s.textContent = /webgl/i.test(String(e?.message)) ? 'This browser can’t draw 3D here (WebGL is off or missing).' : `The mirror couldn’t start: ${e?.message ?? e}`;
}
