// Test page for live rooms (docs/ROOMS.md), driven by tools/render-rooms.mjs: one realistic body with a drawn test face, the app's own
// Live room panel, and a stand-in for the Speak button that plays a made-up tone with a talking rhythm (no speech voices in the test).
//   rooms-test.html?body=female&noRtc   noRtc: as a browser without WebRTC, so everything goes through the room server
import * as THREE from 'three';
import { createStage } from '../stage.js';
import { createAvatar } from '../avatar/index.js';
import { buildMaleRig, loadMaleBody } from '../avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from '../avatar/femaleRig.js';
import { DEFAULT_SPEC } from '../avatar/spec.js';
import { initRooms } from '../rooms/panel.js';
import { drawTestFace, drawWomanFace, TEST_FACE_LANDMARKS, WOMAN_FACE_LANDMARKS } from './testFace.js';

const qs = new URLSearchParams(location.search);
if (qs.has('noRtc')) window.RTCPeerConnection = undefined;
const female = qs.get('body') === 'female';
const stage = createStage(document.getElementById('stage'));

/** A tone of `seconds` with a syllable rhythm, as a WAV file, and its loudness envelope (what the lips follow). */
function talkingTone(seconds = 3, rate = 24000) {
  const n = Math.round(seconds * rate), data = new DataView(new ArrayBuffer(44 + 2 * n));
  const env = (t) => (t < 0.2 || t > seconds - 0.2 ? 0 : Math.max(0, Math.sin(2 * Math.PI * 3 * t)) ** 0.6); // three syllables a second
  const str = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); data.setUint32(4, 36 + 2 * n, true); str(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true); str(36, 'data'); data.setUint32(40, 2 * n, true);
  for (let i = 0; i < n; i++) { const t = i / rate; data.setInt16(44 + 2 * i, Math.round(12000 * env(t) * Math.sin(2 * Math.PI * 180 * t)), true); }
  return { url: URL.createObjectURL(new Blob([data], { type: 'audio/wav' })), env };
}

async function start() {
  const assets = await (female ? loadFemaleBody() : loadMaleBody());
  const spec = { ...DEFAULT_SPEC, skin_tone: female ? '#d9a27f' : '#b97f5c', shirt_color: female ? '#c0447a' : '#2f6fb0' };
  const rig = (female ? buildFemaleRig : buildMaleRig)(assets, { renderer: stage.renderer, spec });
  const avatar = createAvatar(rig);
  avatar.setReducedMotion(true);
  stage.scene.add(avatar.object3d);
  const texture = new THREE.CanvasTexture(female ? drawWomanFace(1024) : drawTestFace(1024));
  texture.colorSpace = THREE.SRGBColorSpace;
  const options = { landmarks: female ? WOMAN_FACE_LANDMARKS : TEST_FACE_LANDMARKS, skinMedian: spec.skin_tone, match: 0.9 };
  avatar.setPhotoFace({ texture, ...options });

  const speech = { onPlay: null, speaking: false };
  const rooms = initRooms({
    stage, speech, getAvatar: () => avatar, storage: sessionStorage,
    describe: () => ({ kind: avatar.kind, spec, look: {}, hair: null, photo: { id: texture.uuid, options, image: texture.image } }),
  });
  document.getElementById('rooms-toggle').click();

  let talk = null;
  /** The Speak button, as far as the room sees it: the sound plays (and goes on the line), the lips follow it. */
  async function speak() {
    const tone = talkingTone();
    const audio = new Audio(tone.url);
    talk = { audio, env: tone.env };
    window.roomsTest.lastAudio = audio;
    speech.speaking = true;
    speech.onPlay?.(audio, 0.02, { text: 'A made-up tone with a talking rhythm.' });
    audio.addEventListener('ended', () => { speech.speaking = false; talk = null; avatar.setMouth({ open: 0 }); avatar.setSpeaking(false); }, { once: true });
    await audio.play();
  }
  // the most their avatar's mouth opened here, and the loudest their voice was
  const seen = { mouth: 0, level: 0, plays: [] };
  let watched = null;
  const watch = () => {
    const a = rooms.debug.remote.avatar;
    if (!a || a === watched) return;
    watched = a;
    const own = { mouth: a.setMouth, play: a.play };
    a.setMouth = (m) => { seen.mouth = Math.max(seen.mouth, m.open ?? 0); return own.mouth(m); };
    a.play = (name, o) => { seen.plays.push(name); return own.play(name, o); };
  };

  const timer = new THREE.Timer();
  let paused = false, loops = 0;
  (function frame() {
    requestAnimationFrame(frame);
    loops++;
    if (paused) return;
    timer.update();
    const dt = timer.getDelta();
    if (talk) { avatar.setMouth({ open: 0.8 * talk.env(talk.audio.currentTime - 0.02) }); avatar.setSpeaking(true); }
    avatar.update(dt);
    rooms.tick(dt);
    watch();
    seen.level = Math.max(seen.level, rooms.debug.voice.remoteLevel());
    if (window.roomsTest?.full !== false) stage.render(); // in software one picture takes most of a second: between screenshots nothing is drawn, so the room's own work runs at full speed
  })();
  document.getElementById('message').textContent = '';
  window.roomsTest = {
    stage, avatar, rooms, speak, seen, full: true,
    view: () => rooms.view,
    remoteKind: () => rooms.debug.remote.avatar?.kind ?? null,
    lag: () => rooms.debug.meet?.lag ?? null,
    pause(on) { paused = on; if (!on) timer.update(); },
    /** What the sound is doing, for the checks' notes: the voice parts, the last Speak audio, and WebRTC's audio numbers. */
    async diag() {
      const a = window.roomsTest.lastAudio, out = { loops, talking: !!talk, ours: rooms.debug.meet?.ours(), mouthNow: talk ? talk.env(talk.audio.currentTime) : null, counts: { ...rooms.debug.meet?.counts }, voice: rooms.debug.voice.debug(), audio: a ? { time: a.currentTime, paused: a.paused, ready: a.readyState, error: a.error?.code ?? null } : null };
      const pc = rooms.debug.meet?.peerStats ? await rooms.debug.meet.peerStats() : null;
      pc?.forEach?.((s) => { if (s.kind === 'audio' && /bound-rtp/.test(s.type)) out[s.type] = { bytes: s.bytesSent ?? s.bytesReceived, packets: s.packetsSent ?? s.packetsReceived, emitted: s.jitterBufferEmittedCount, level: s.audioLevel }; });
      return out;
    },
  };
}
start().catch((e) => { document.getElementById('message').textContent = `Could not start: ${e.message}`; console.error(e); });
