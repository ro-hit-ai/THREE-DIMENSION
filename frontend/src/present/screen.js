// The presenter's screen: draws a slide and hangs it on the stage beside the avatar, so it is in the video like everything else.
import * as THREE from 'three';

const W = 1600, H = 900, FONT = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
const INK = '#f4f5fa', SOFT = '#c3c8d8', ACCENT = '#e3c593';

/** Breaks words into lines that fit. measure(text) -> width. */
export function wrap(text, width, measure) {
  const lines = []; let now = '';
  for (const word of String(text).split(/\s+/)) { const next = now ? `${now} ${word}` : word; if (now && measure(next) > width) { lines.push(now); now = word; } else now = next; }
  if (now) lines.push(now);
  return lines;
}
/** The largest size at which the words fit the box: { size, lines }. */
function fit(g, text, { width, height, from, to, weight = 700, lead = 1.16 }) {
  for (let size = from; ; size -= 4) {
    g.font = `${weight} ${size}px ${FONT}`;
    const lines = wrap(text, width, (t) => g.measureText(t).width);
    if (size <= to || (lines.length * size * lead <= height && lines.every((l) => g.measureText(l).width <= width))) return { size, lines: lines.slice(0, Math.max(1, Math.floor(height / (size * lead)))), lead };
  }
}
function put(g, { size, lines, lead }, x, y) { lines.forEach((l, i) => g.fillText(l, x, y + size * 0.86 + i * size * lead)); return y + lines.length * size * lead; }

/** Puts a whole picture into a box (cover: fills it, else all of it shows). */
function image(g, img, [x, y, w, h], cover) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = (cover ? Math.max : Math.min)(w / iw, h / ih), dw = iw * k, dh = ih * k;
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 26); g.clip();
  if (!cover) { g.fillStyle = '#0e1017'; g.fillRect(x, y, w, h); }
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
}

/** Draws a slide on a 2D canvas context of 1600 x 900. shown: how many of its points; number: [this, of]. */
export function drawSlide(g, slide, { picture = null, shown = Infinity, number = null } = {}) {
  g.save(); g.clearRect(0, 0, W, H); g.beginPath(); g.roundRect(0, 0, W, H, 40); g.clip();
  const back = g.createLinearGradient(0, 0, W, H); back.addColorStop(0, '#1d2030'); back.addColorStop(1, '#12141c'); g.fillStyle = back; g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = INK;
  const title = slide.title, points = slide.points, half = picture && points.length > 0;
  if (picture && !points.length) { // the picture is the slide; the title lies on it
    const wide = (picture.naturalWidth || picture.width) / (picture.naturalHeight || picture.height) > 1.35;
    image(g, picture, [0, 0, W, H], wide);
    if (title) {
      const shade = g.createLinearGradient(0, H - 330, 0, H); shade.addColorStop(0, 'rgba(10,11,16,0)'); shade.addColorStop(1, 'rgba(10,11,16,0.92)'); g.fillStyle = shade; g.fillRect(0, H - 330, W, 330);
      g.fillStyle = INK; const f = fit(g, title, { width: W - 300, height: 170, from: 88, to: 48 }); put(g, f, 90, H - 70 - f.lines.length * f.size * f.lead);
    }
  } else if (!points.length) { // one thing to say, large
    const words = title ?? slide.statement ?? '', f = fit(g, words, { width: W - 240, height: H - 260, from: title ? 150 : 104, to: 44 }), high = f.lines.length * f.size * f.lead;
    g.fillStyle = ACCENT; g.beginPath(); g.roundRect(120, (H - high) / 2 - 44, 110, 12, 6); g.fill();
    g.fillStyle = INK; put(g, f, 120, (H - high) / 2);
  } else {
    const width = half ? 730 : W - 240; let y = 96;
    if (half) image(g, picture, [930, 90, 580, 720], true);
    if (title) { const f = fit(g, title, { width, height: 210, from: 104, to: 50 }); y = put(g, f, 120, y) + 22; g.fillStyle = ACCENT; g.beginPath(); g.roundRect(120, y, 110, 12, 6); g.fill(); y += 58; }
    const room = H - 90 - y; let size = 84, all;
    for (; ; size -= 3) { g.font = `500 ${size}px ${FONT}`; all = points.map((p) => wrap(p, width - 62, (t) => g.measureText(t).width)); if (size <= 28 || all.reduce((s, l) => s + l.length * size * 1.22 + size * 0.5, 0) <= room) break; }
    points.forEach((_, i) => {
      if (i < shown) {
        const now = Number.isFinite(shown) && i === shown - 1; // the one being talked about
        g.fillStyle = ACCENT; g.beginPath(); g.arc(120 + size * 0.2, y + size * 0.62, size * 0.17, 0, 7); g.fill();
        g.fillStyle = now ? INK : SOFT; if (!Number.isFinite(shown)) g.fillStyle = INK; put(g, { size, lines: all[i], lead: 1.22 }, 182, y);
      }
      y += all[i].length * size * 1.22 + size * 0.5;
    });
  }
  if (number) { g.font = `600 30px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.6)'; g.textAlign = 'right'; g.fillText(`${number[0]} / ${number[1]}`, W - 56, H - 44); }
  g.restore();
}

/** The screen as a thing on the stage. */
export function createScreen({ anisotropy = 4 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = canvas.getContext('2d');
  const before = Object.assign(document.createElement('canvas'), { width: W, height: H }), old = before.getContext('2d');
  const make = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t; };
  const now = make(canvas), last = make(before);
  const material = new THREE.ShaderMaterial({
    transparent: true, uniforms: { now: { value: now }, last: { value: last }, k: { value: 1 }, on: { value: 1 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // the next slide comes in from the right, over the one before
    fragmentShader: `varying vec2 at; uniform sampler2D now, last; uniform float k, on;
      void main() { float edge = smoothstep(0.0, 0.12, at.x + 0.12 - 1.12 * (1.0 - k)); vec4 c = mix(texture2D(last, at), texture2D(now, at), edge); if (c.a < 0.02) discard; gl_FragColor = vec4(c.rgb, c.a * on); 
      #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 9 / 16), material); mesh.name = 'presenter-screen';
  return {
    mesh, canvas,
    /** Shows a slide; `turn`: as the next one, else only drawn again. */
    draw(slide, opts, turn = false) {
      if (turn) { old.clearRect(0, 0, W, H); old.drawImage(canvas, 0, 0); last.needsUpdate = true; material.uniforms.k.value = 0; }
      drawSlide(g, slide, opts); now.needsUpdate = true;
    },
    place({ x, y, z, width, turn }) { mesh.position.set(x, y, z); mesh.rotation.y = turn; mesh.scale.setScalar(width); },
    update(dt) { const k = material.uniforms.k; if (k.value < 1) k.value = Math.min(1, k.value + dt / 0.55); },
    dispose() { now.dispose(); last.dispose(); material.dispose(); mesh.geometry.dispose(); },
  };
}
