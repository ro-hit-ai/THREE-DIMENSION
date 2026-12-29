// Test page for the car (car-test.html, used by tools/render-car.mjs): the World's own car ride (world/rideView.js) and its big screen
// (world/carScreen.js) on the streets, with the Male at the wheel, without a room server or anyone else. window.carTest drives it.
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { DEFAULT_SPEC } from '../avatar/spec.js';
import { streets } from '../places/streets.js';
import { createRideView } from '../world/rideView.js';
import { createCarScreen } from '../world/carScreen.js';

async function start() {
  const stage = createStage(document.getElementById('stage'));
  const body = await loadMaleBody(), avatar = createAvatar(buildMaleRig(body, { renderer: stage.renderer, spec: DEFAULT_SPEC }));
  stage.scene.add(avatar.object3d); avatar.setReducedMotion(true);
  const place = streets(); stage.scene.add(place.group); stage.scene.background = new THREE.Color(place.background); stage.scene.fog = new THREE.Fog(...place.fog);
  const remote = { ride() {}, avatarOf: () => null, riding: false };
  const drive = createRideView({ stage, remote, ground: () => place.group, getAvatar: () => avatar, send: () => {}, onChange: () => {} });
  const trip = document.createElement('div'), button = (words, press) => { const b = document.createElement('button'); b.textContent = words; b.addEventListener('click', press); return b; };
  const screen = createCarScreen({ button, trip, drawn: () => {}, screen: (t) => drive.screen(t) });
  drive.begin(true);
  let last = performance.now();
  function frame() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    drive.tick(dt, null, null); screen.tick(dt, drive.ride); avatar.update(dt); place.update?.(dt, stage.camera); stage.render(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  /** A video made here, of a few seconds (a moving picture drawn on a canvas, recorded): to play on the screen as if chosen from the device. */
  async function madeVideo(seconds = 3) {
    const c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), g = c.getContext('2d'), type = ['video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    c.style.cssText = 'position:fixed;left:0;top:0;width:64px;height:36px;opacity:0.01'; document.body.append(c); // in the page: a canvas nowhere gives its stream no frames
    const stream = c.captureStream(0), track = stream.getVideoTracks()[0], rec = new MediaRecorder(stream, { mimeType: type }), parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; rec.start(250); const t0 = performance.now();
    await new Promise((done) => { (function draw() { const t = (performance.now() - t0) / 1000; g.fillStyle = `hsl(${(t * 90) % 360} 70% 45%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.font = '600 64px sans-serif'; g.fillText('A test video', 120 + 40 * Math.sin(t * 2), 200); track.requestFrame(); if (t < seconds) requestAnimationFrame(draw); else done(); })(); });
    const stopped = new Promise((done) => { rec.onstop = done; }); rec.stop(); await stopped; c.remove();
    made = { type, parts: parts.length, bytes: parts.reduce((n, p) => n + p.size, 0) };
    return new File(parts, 'A test video.webm', { type: 'video/webm' });
  }
  let made = null;
  /** How bright the video's picture is now (0 to 255), drawn small: whether its frames really come. */
  function videoLight() {
    const v = screen.videoElement; if (!v || v.readyState < 2) return 0;
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 18 }), g = c.getContext('2d'); g.drawImage(v, 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3; return sum / (d.length / 4);
  }
  window.carTest = {
    ready: true, drive, screen,
    look: (front) => drive.look(front),
    show: (k) => screen.pick(k),
    async video() { screen.playFile(await madeVideo()); },
    get state() { const v = screen.videoElement; return { front: drive.front, show: screen.show, video: screen.videoName, made, playing: v ? { ready: v.readyState, time: +v.currentTime.toFixed(2), size: [v.videoWidth, v.videoHeight], paused: v.paused, error: v.error?.code ?? null } : null, videoLight: videoLight(), screenOn: !!drive.ride && stage.scene.getObjectByName('screen picture')?.material?.map != null, camera: stage.camera.position.toArray(), corners: drive.screenCorners, way: drive.ride?.way().far }; },
  };
}
start().catch((e) => { console.error(e); window.carTest = { error: String(e?.stack ?? e) }; });
