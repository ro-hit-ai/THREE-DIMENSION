// A word that hangs in the air and glows (docs/WHISPER_CITY.md): written as a whole, so every script joins as it should, on a ribbon that sways a little. It appears from its first letter on.
import * as THREE from 'three';
import { FINISH, paint } from '../../places/kit.js';

export const TONE = { fresh: '#fff0c4', theirs: '#ffcf86', mine: '#a9ccff', answer: '#c4b4ff' }, TALL = 0.36; // metres: one line
const FONT = '600 84px system-ui, "Noto Sans", sans-serif', LINE = 128, PAD = 56, MOST = 900;

/** At most two lines, about as long as each other. measure (text) -> width */
export function lines(text, measure, most = MOST) {
  if (measure(text) <= most || !text.includes(' ')) return [text]; const parts = text.split(' '); let best = null;
  for (let i = 1; i < parts.length; i++) { const two = [parts.slice(0, i).join(' '), parts.slice(i).join(' ')], wide = Math.max(...two.map(measure)); if (!best || wide < best.wide) best = { two, wide }; } return best.two;
}
function written(text, colour) {
  let rows = [text], wide = 90 * [...text].length; if (typeof document !== 'undefined') { const g = document.createElement('canvas').getContext('2d'); g.font = FONT; const m = (t) => g.measureText(t).width; rows = lines(text, m); wide = Math.max(...rows.map(m)); }
  const squeeze = Math.min(1, 1800 / wide), w = Math.ceil(wide * squeeze) + 2 * PAD, h = LINE * rows.length + PAD;
  const map = paint(w, h, (g) => { g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour; g.translate(w / 2, 0); g.scale(squeeze, 1); rows.forEach((t, i) => { const y = PAD / 2 + LINE * (i + 0.5); g.shadowColor = colour; for (const blur of [38, 16]) { g.shadowBlur = blur; g.fillText(t, 0, y); } g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.42; g.fillText(t, 0, y); g.globalAlpha = 1; g.fillStyle = colour; }); });
  return { map, wide: (w / LINE) * TALL, high: (h / LINE) * TALL };
}

export function createWord(text, tone = 'theirs') {
  const { map, wide, high } = written(text, TONE[tone]), g = new THREE.PlaneGeometry(wide, high, 28, 1), u = { map: { value: map }, time: { value: Math.random() * 60 }, shown: { value: 0 }, much: { value: 1 }, sway: { value: 1 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float time, sway; varying vec2 on; void main() { on = uv; vec3 p = position; p.y += sway * 0.035 * sin(p.x * 2.6 - time * 1.3); p.z += sway * 0.06 * sin(p.x * 1.7 + time * 0.9); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform float shown, much; varying vec2 on; void main() { vec4 c = texture2D(map, on); float a = c.a * much * smoothstep(on.x - 0.02, on.x + 0.16, shown * 1.2); if (a < 0.004) discard; gl_FragColor = vec4(c.rgb * a * 1.25, a); ${FINISH} }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'word'; mesh.renderOrder = 16;
  return {
    mesh, wide, high, /** 0 to 1 */ set much(v) { u.much.value = v; mesh.visible = v > 0.004; }, get much() { return u.much.value; },
    update(dt, calm) { u.sway.value = calm ? 0 : 1; if (!calm) u.time.value += dt; u.shown.value = Math.min(1, u.shown.value + dt / (calm ? 0.2 : 1.4)); },
    dispose() { mesh.removeFromParent(); g.dispose(); m.dispose(); map.dispose(); },
  };
}
