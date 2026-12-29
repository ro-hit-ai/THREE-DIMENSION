// The big screen in the car (places/car.js SCREEN), on the ride panel: one button opens its row, as the radio's does. What it shows is one's
// own, not the other one's, and nothing of it is sent: the map of the way, a calm sea at the end of the day, the radio's beat, or a video
// chosen from this device, which plays here only (it is read from the file in this browser, never uploaded). A video plays at its own size,
// a 4K one too where the device can play it. The shows drawn here have 960 by 540 points, more than the screen fills of the picture, and are
// drawn anew only as often as one can see it: every new picture has to go to the graphics chip, which takes time.
import * as THREE from 'three';
import { iconWords } from '../ui/icons.js';
import { metres } from './map.js';
import { ROAD } from './roads.js';

export const SHOWS = Object.freeze({ map: 'Map', sea: 'Sea', beat: 'Music', video: 'Your video' });
export const W = 1280, H = 720; // what they are drawn in; SHARP: points for each of these
const SHARP = 0.75, EVERY = { map: 0.1, sea: 0.05, beat: 0.05 }; // seconds between two pictures
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/** Where a picture of w by h goes on a screen of W by H, whole and centred (the rest is black): [x, y, width, height]. */
export function fitInto(w, h, sw = W, sh = H) {
  if (!(w > 0 && h > 0)) return [0, 0, sw, sh];
  const k = Math.min(sw / w, sh / h), fw = w * k, fh = h * k;
  return [(sw - fw) / 2, (sh - fh) / 2, fw, fh];
}

/** The way ahead as the map shows it: points [x, z] (ride.way().points) relative to the car, turned so that the car's front is up, in metres (x right, y ahead). */
export function wayAhead(points, car) {
  const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
  return points.map(([x, z]) => { const dx = x - car.x, dz = z - car.z; return [-(dx * c - dz * s), dx * s + dz * c]; });
}

/** The streets as lines of points [x, z]: the two that cross, and the loop with its round corners. */
export const STREETS = Object.freeze((() => {
  const { loop: L, bend: B } = ROAD, S = L - B, round = [];
  for (const [a, b, from] of [[1, 1, 0], [1, -1, -1], [-1, -1, -2], [-1, 1, -3]]) for (let i = 0; i <= 8; i++) { const w = ((from + 1 - i / 8) * Math.PI) / 2; round.push([a * S + B * Math.cos(w), b * S + B * Math.sin(w)]); }
  return [[[0, -L], [0, L]], [[-L, 0], [L, 0]], [...round, round[0]]];
})());

/** @param button (words, onPress, class) of the World; trip: the panel; drawn () draws the panel anew; screen (texture|null): puts it on the car */
export function createCarScreen({ button, trip, drawn, screen }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W * SHARP, height: H * SHARP }), g = canvas.getContext('2d'); g.setTransform(SHARP, 0, 0, SHARP, 0, 0);
  const drawnTex = new THREE.CanvasTexture(canvas); drawnTex.colorSpace = THREE.SRGBColorSpace;
  let open = false, show = null, video = null, videoTex = null, videoUrl = null, clock = 0, since = 1, way = null, car = null, name = '', trouble = '', drew = '';
  // One sound in the car: the video's or the music's, whichever was chosen last (first: the video's). seated: we sit in the car; shy: the browser wants the video silent.
  let first = false, seated = true, shy = false, music = null;
  const opener = button('', () => { open = !open; if (open && trip.classList.contains('open')) trip.querySelector('.world-ride-more')?.click(); drawn(); }, 'world-screen-open'); opener.setAttribute('aria-expanded', 'false');
  const file = el('input', { type: 'file', accept: 'video/*', hidden: true });
  const choice = el('div', { className: 'world-stations world-shows' }, ...[[null, 'Off'], ...Object.entries(SHOWS)].map(([k, words]) => { const b = button(words, () => pick(k)); b.dataset.show = k ?? ''; return b; }));
  choice.setAttribute('role', 'group'); choice.setAttribute('aria-label', 'What the screen in the car shows');
  const says = el('p'); says.setAttribute('role', 'status');
  const row = el('div', { className: 'world-radio world-screen', hidden: true }, says, choice, file);
  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) playFile(f); else if (show === 'video' && !video) pick(null); });

  function pick(k) {
    trouble = '';
    if (k === 'video') { if (!video) { file.click(); return; } first = true; shy = false; sound(); } else stopVideo();
    show = k; since = 1; drew = ''; put(); drawn();
  }
  function sound() { if (video) video.muted = shy || (!!music && !first); }
  /** Plays in the car only: in a place there is no button to stop it. */
  function run() {
    const mine = video; if (!mine) return;
    if (!seated) { mine.pause(); return; }
    mine.play()?.catch?.(() => { if (video !== mine || !seated) return; shy = true; sound(); mine.play()?.catch?.(() => {}); }); // a browser may want it quiet first
  }
  function put() { screen(show === 'video' ? videoTex : show ? drawnTex : null); }
  function stopVideo() { video?.pause(); if (video) video.removeAttribute('src'); video?.load?.(); videoTex?.dispose(); if (videoUrl) URL.revokeObjectURL(videoUrl); video = videoTex = videoUrl = null; name = ''; }
  function playFile(f) {
    stopVideo();
    videoUrl = URL.createObjectURL(f); name = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
    video = Object.assign(document.createElement('video'), { src: videoUrl, loop: true, playsInline: true, muted: false, crossOrigin: 'anonymous' });
    videoTex = new THREE.VideoTexture(video); videoTex.colorSpace = THREE.SRGBColorSpace;
    const mine = video; video.addEventListener('error', () => { if (video !== mine) return; const was = name; stopVideo(); show = null; put(); trouble = `${was || 'That video'} can’t be played in this browser. Try another file (MP4 or WebM).`; open = true; drawn(); }); // a file the browser cannot read: say so, not a black screen
    first = true; shy = false; sound(); run();
    show = 'video'; put(); drawn();
  }

  // ---- the shows, drawn here ----
  function frame(t) {
    g.fillStyle = '#05070b'; g.fillRect(0, 0, W, H);
    if (show === 'map') drawMap(t); else if (show === 'sea') drawSea(t); else if (show === 'beat') drawBeat(t);
    g.fillStyle = 'rgba(255,255,255,0.72)'; g.font = '600 26px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText(new Date().toTimeString().slice(0, 5), W - 36, 52); g.textAlign = 'left';
  }
  function drawMap() {
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0f1622'); sky.addColorStop(1, '#162233'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(120,150,190,0.12)'; g.lineWidth = 1; for (let x = 0; x < W; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 80) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const k = 6, cx = W / 2, cy = H * 0.72; // pixels a metre; the car low in the middle, the way ahead above it
    const pts = way && car ? wayAhead(way, car) : [];
    const line = (list) => { g.beginPath(); list.forEach(([x, y], i) => (i ? g.lineTo(cx + x * k, cy - y * k) : g.moveTo(cx + x * k, cy - y * k))); g.stroke(); };
    g.lineCap = g.lineJoin = 'round'; if (car) for (const [width, colour] of [[2 * ROAD.half * k, '#33445c'], [2 * ROAD.half * k - 6, '#26344a']]) { g.lineWidth = width; g.strokeStyle = colour; for (const s of STREETS) line(wayAhead(s, car)); }
    if (pts.length > 1) {
      for (const [width, colour] of [[26, 'rgba(76,156,255,0.25)'], [12, '#4c9cff']]) { g.strokeStyle = colour; g.lineWidth = width; line(pts); }
      const [ex, ey] = pts.at(-1); g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(cx + ex * k, cy - ey * k, 14, 0, 7); g.fill();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx + 15, cy + 16); g.lineTo(cx, cy + 8); g.lineTo(cx - 15, cy + 16); g.closePath(); g.fill();
    const left = pts.length > 1 ? pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) : 0;
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '600 34px system-ui, sans-serif'; g.fillText(pts.length > 1 ? `${metres(left)} to the next stop` : 'Choose where to go', 40, 60);
  }
  /** All that is seen on the map, as fine as one can tell: while it stays the same there is nothing to draw. */
  function mapSays() { const end = way?.at(-1); return [new Date().getMinutes(), way?.length, ...(end ?? []).map((v) => v.toFixed(1)), car && [car.x.toFixed(1), car.z.toFixed(1), car.yaw.toFixed(3)]].join(); }
  function drawSea(t) {
    const sky = g.createLinearGradient(0, 0, 0, H * 0.58); sky.addColorStop(0, '#2b2a55'); sky.addColorStop(0.55, '#c8657a'); sky.addColorStop(1, '#ffb36b'); g.fillStyle = sky; g.fillRect(0, 0, W, H * 0.58);
    const sunY = H * 0.5 + 8 * Math.sin(t * 0.05); const sun = g.createRadialGradient(W * 0.62, sunY, 10, W * 0.62, sunY, 220); sun.addColorStop(0, 'rgba(255,240,200,1)'); sun.addColorStop(0.25, 'rgba(255,200,130,0.9)'); sun.addColorStop(1, 'rgba(255,170,110,0)'); g.fillStyle = sun; g.fillRect(0, 0, W, H * 0.58);
    const sea = g.createLinearGradient(0, H * 0.58, 0, H); sea.addColorStop(0, '#6d4d6e'); sea.addColorStop(1, '#141a33'); g.fillStyle = sea; g.fillRect(0, H * 0.58, W, H * 0.42);
    for (let r = 0; r < 26; r++) { // the light on the water, and rows of waves coming in
      const y = H * 0.58 + (r / 26) ** 1.6 * H * 0.42, a = 0.5 * (1 - r / 26);
      g.fillStyle = `rgba(255,214,160,${a})`; const w = 18 + r * 9; g.fillRect(W * 0.62 - w / 2 + Math.sin(t * 1.3 + r) * (4 + r), y, w, 2 + r * 0.12);
      g.strokeStyle = `rgba(255,255,255,${0.05 + 0.06 * (r / 26)})`; g.lineWidth = 1 + r * 0.08; g.beginPath();
      for (let x = 0; x <= W; x += 16) { const yy = y + Math.sin(x * (0.012 - r * 0.0003) + t * (0.6 + r * 0.04) + r) * (1 + r * 0.25); x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke();
    }
  }
  function drawBeat(t) {
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1b1330'); bg.addColorStop(1, '#0b2030'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const n = 48, bw = (W - 160) / n;
    for (let i = 0; i < n; i++) {
      const v = 0.18 + 0.82 * Math.abs(Math.sin(t * (1.6 + (i % 7) * 0.23) + i * 0.7) * Math.sin(t * 0.7 + i * 0.13)), h = v * H * 0.55;
      const c = g.createLinearGradient(0, H * 0.8 - h, 0, H * 0.8); c.addColorStop(0, '#ff7eb6'); c.addColorStop(1, '#6fcfff'); g.fillStyle = c; g.fillRect(80 + i * bw + 2, H * 0.8 - h, bw - 4, h);
    }
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '600 34px system-ui, sans-serif'; g.fillText('The radio in the car', 40, 60);
  }

  return {
    opener, row, SHOWS,
    /** The video has the sound now: the music waits. */
    get sounds() { return !!video && seated && first && !shy; },
    /** Music was chosen: it has the sound now. */
    giveWay() { first = false; sound(); },
    get show() { return show; }, get videoName() { return name; }, get trouble() { return trouble; }, get videoElement() { return video; }, canvas,
    /** car: we sit in the car. */
    draw({ car: inCar }) {
      if (seated !== !!inCar) { seated = !!inCar; run(); }
      open &&= inCar && !trip.classList.contains('painting'); opener.hidden = !inCar; opener.setAttribute('aria-expanded', String(open)); trip.classList.toggle('screening', open); trip.classList.toggle('in-car', !!inCar);
      iconWords(opener, open ? 'Done' : '[screen] Screen'); opener.classList.toggle('on', !!show && !open);
      const words = !open ? '' : trouble || (show === 'video' ? `On the screen: ${name || 'your video'}. ${music && !first ? 'You hear the music; press “Your video” to hear the video.' : 'It plays on this device only.'}` : show ? `On the screen: ${SHOWS[show]}.` : 'The big screen in the car. What it shows is yours: nobody else sees it.');
      row.hidden = !inCar || !open; if (says.textContent !== words) says.textContent = words;
      for (const b of choice.children) b.setAttribute('aria-pressed', String((b.dataset.show || null) === show));
    },
    /** Every frame while there is a ride: the shows move; the map only when there is something new on it. ride: drive.ride, or null; station: the music we would hear, or null. */
    tick(dt, ride, station = null) {
      if (station !== music) { if (station) first = false; music = station; sound(); if (open) drawn(); }
      clock += dt; since += dt; way = ride?.way?.().points ?? null; car = ride?.car ?? null;
      if (!show || show === 'video' || since < EVERY[show]) return;
      since = 0; const now = show === 'map' ? mapSays() : null; if (now !== null && now === drew) return; drew = now; frame(clock); drawnTex.needsUpdate = true;
    },
    pick, playFile,
    end() { open = false; first = shy = false; music = null; stopVideo(); show = null; screen(null); },
  };
}
