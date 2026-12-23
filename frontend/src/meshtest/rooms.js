// Test page for live rooms (docs/ROOMS.md), driven by tools/render-rooms.mjs: one realistic body with a drawn test face, the app's own
// Live room panel, and a stand-in for the Speak button that plays a made-up tone with a talking rhythm (no speech voices in the test).
//   rooms-test.html?body=female&noRtc   noRtc: as a browser without WebRTC, so everything goes through the room server
//   rooms-test.html?body=mannequin&fps=6&name=Asha   a light body and fewer pictures a second (three or more pages drawing in software)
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
const female = qs.get('body') === 'female', mannequin = qs.get('body') === 'mannequin';
const fps = Number(qs.get('fps')) || 0; // 0: every frame
if (qs.has('name')) sessionStorage.setItem('roomName', qs.get('name'));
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
  const spec = { ...DEFAULT_SPEC, skin_tone: female ? '#d9a27f' : '#b97f5c', shirt_color: female ? '#c0447a' : '#2f6fb0' };
  const avatar = mannequin ? createAvatar() : createAvatar((female ? buildFemaleRig : buildMaleRig)(await (female ? loadFemaleBody() : loadMaleBody()), { renderer: stage.renderer, spec }));
  avatar.setReducedMotion(true);
  stage.scene.add(avatar.object3d);
  const texture = new THREE.CanvasTexture(female ? drawWomanFace(1024) : drawTestFace(1024));
  texture.colorSpace = THREE.SRGBColorSpace;
  const options = { landmarks: female ? WOMAN_FACE_LANDMARKS : TEST_FACE_LANDMARKS, skinMedian: spec.skin_tone, match: 0.9 };
  if (!mannequin) avatar.setPhotoFace({ texture, ...options });

  const speech = { onPlay: null, speaking: false };
  const rooms = initRooms({
    stage, speech, getAvatar: () => avatar, storage: sessionStorage,
    describe: () => ({ kind: mannequin ? 'mannequin' : avatar.kind, spec, look: {}, hair: null, photo: mannequin ? null : { id: texture.uuid, options, image: texture.image } }),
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
  // the most each one's avatar's mouth opened here, the gestures it played, where it looked, and the loudest each voice was.
  // seen.mouth, .plays and .level: everyone together (a room of two: the other one)
  const seen = { mouth: 0, level: 0, plays: [], by: {} };
  const watched = new Map();
  const watch = () => {
    const r = rooms.debug.remote;
    for (const id of r.ids) {
      const a = r.avatarOf(id);
      if (!a || watched.get(id) === a) continue;
      watched.set(id, a);
      const mine = (seen.by[id] ??= { mouth: 0, level: 0, plays: [], look: null });
      const own = { mouth: a.setMouth, play: a.play, look: a.setLookAt };
      a.setMouth = (m) => { seen.mouth = Math.max(seen.mouth, m.open ?? 0); mine.mouth = Math.max(mine.mouth, m.open ?? 0); return own.mouth(m); };
      a.play = (name, o) => { seen.plays.push(name); mine.plays.push(name); return own.play(name, o); };
      if (own.look) a.setLookAt = (l) => { mine.look = l ? { yaw: Math.round(l.yaw * 100) / 100, pitch: Math.round(l.pitch * 100) / 100 } : null; return own.look.call(a, l); };
    }
  };
  const ownLook = avatar.setLookAt;
  if (ownLook) avatar.setLookAt = (l) => { seen.ownLook = l ? { yaw: Math.round(l.yaw * 100) / 100 } : null; return ownLook.call(avatar, l); };

  const timer = new THREE.Timer();
  let paused = false, loops = 0, drawn = 0;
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
    for (const id of rooms.debug.remote.ids) if (seen.by[id]) seen.by[id].level = Math.max(seen.by[id].level, rooms.debug.voice.remoteLevel(id));
    drawn += dt; // in software one picture takes most of a second: between screenshots nothing is drawn (full: false), or only `fps` a second
    if (window.roomsTest?.full !== false && (!fps || drawn >= 1 / fps)) { drawn = 0; stage.render(); }
  })();
  document.getElementById('message').textContent = '';
  window.roomsTest = {
    stage, avatar, rooms, speak, seen, full: true,
    view: () => rooms.view,
    remoteKind: () => rooms.debug.remote.avatar?.kind ?? null,
    remoteIds: () => rooms.debug.remote.ids,
    speaker: () => rooms.debug.meet?.speaker ?? null,
    /** Starts counting the loudest voice, widest mouth and gestures again (keeps watching the same avatars). */
    resetSeen() { seen.mouth = 0; seen.level = 0; seen.plays.length = 0; for (const b of Object.values(seen.by)) { b.mouth = 0; b.level = 0; b.plays.length = 0; } },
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
