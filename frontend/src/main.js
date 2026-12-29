import { dropStill } from './early.js'; // first
import './friends.css';
import { FRIENDS, HEALTH_SECONDS } from './friends.js';
import { initCard } from './card/panel.js';
import { placePicture } from './card/shot.js';
import { herStyleFromPhoto } from './avatar/herHair.js';
import { initConversation } from './conversation/panel.js';
import * as THREE from 'three';
import { createStage } from './stage.js';
import { createAvatar, createStyledAvatar } from './avatar/index.js';
import { buildMaleRig, loadMaleBody } from './avatar/maleRig.js';
import { buildFemaleRig, loadFemaleBody } from './avatar/femaleRig.js';
import { hairReady, startHerHair } from './avatar/hairAhead.js';
import { standardSpec } from './avatar/faces.js';
import { DEFAULT_SPEC, normalizeSpec, skinNearPhoto } from './avatar/spec.js';
import { castSkin, gainsAt, validGains } from './avatar/colourCast.js';
import { checkSchema } from './apiSchema.js';
import { outlineStatus } from './avatar/headFit.js';
import { shapeStatus } from './avatar/faceModel.js';
import { initUploadPanel } from './upload.js';
import { initChatPanel } from './chat/panel.js';
import { initSpecEditor } from './specEditor.js';
import { initSpeechPanel } from './speech/panel.js';
import { initRecordPanel } from './record/panel.js';
import { initRooms } from './rooms/panel.js';
import { initDating } from './dating/panel.js';
import { initWorld } from './world/index.js';
import { createStoryDoor } from './story/door.js';
import { initPets } from './pets/index.js';
import { createFpsMeter, graphicsName } from './stats.js';
import { createPacer, framesPerSecond } from './framePace.js';
import { isRecording, whyNoRecording } from './record/hooks.js';
import { buildFaceTexture, buildSpec, deleteAvatarPhoto, friendPhotos, getAvatarInfo, saveSpec } from './api.js';
import { initMyAvatars } from './avatars/panel.js';
import { keepDrawing, keptDrawing } from './avatar/drawing.js';
import { lookPicture } from './ui/pictures.js';
import { DEFAULT_LOOK } from './avatar/wardrobe.js';
import { initHeadPanel } from './heads/panel.js';
import { clothesHere } from './avatar/outfit.js';
import { initDressUp, keepBody, keepFigure, keepHair, kept, keptBody, keptFigure, keptHair, startLook, startsFresh } from './dressUp.js';
import { takeHandoff } from './tryon/toWorld.js';
import { normalizeLook } from './avatar/wardrobe.js';
import { createParty } from './party.js';
import { buildSplatHeadRig } from './heads/headRig.js';
import { initPresenter } from './present/panel.js';
import { initMirrorPanel } from './mirror/panel.js';
import { initLiving } from './living/index.js';
import { createMoodLight } from './living/light.js';
import { createDoor } from './home/door.js';
import { createOpener } from './ui/open.js';

let dressing = null; // the dress-up panel, made further down
let presenter = null; // slides beside the avatar (present/), made further down
let conversation = null; // the two avatars talking (conversation/), made further down
let world = null; // the avatar world (world/), made further down
let myPlace = null, story = null; // one's own flat (home/) and the stories (story/), made further down
let living = null; // touch to change, the film camera and the mood light (living/), made further down
const stage = createStage(document.getElementById('stage'));
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---- the current character ----
// The realistic body is loaded from files. Until it is there the stage is empty; if it cannot load, the one before stays.
let avatar = createStyledAvatar(DEFAULT_SPEC);
let wanted = 'male'; // what the user asked for last, in case they change their mind while the body loads
let linkedAvatarId = null; // id of the uploaded photo whose spec is being edited, if any

// Photo face state: the texture is loaded once per uploaded photo; `on` is the toggle.
let faceRatioRaw = null; // width / height of the face in the photo, from the landmarks (measurements.face_ratio_raw)
let faceMesh = null, outlineNow = null; // the 468 points of the face in 3D from the same landmark model (measurements.face_mesh), and the panel's line about the outline
let faceOval = null; // the outline of the face from the optional landmark model (null: not available, the head keeps the landmark estimate)
let glassesMeasured = null; // the frame of the glasses in the photo (measurements.glasses); null: none
let beardMeasured = null; // how thick the beard in the photo is (measurements.beard_density)
let lipsMeasured = null, earsMeasured = null; // where the lips meet and where the ears are in the photo (measurements.lips, .ears)
let featuresMeasured = null, sideProfile = null; // nose, lips and chin in the front photo (measurements.features); the profile from the optional side photo
let skinInPhoto = null; // the skin tone as the photo shows it, measured the same way as the avatar's tone (measurements.skin_in_photo)
let hairMeasured = null; // the shape of the hair in the photo (measurements.hair)
let photoAnswer = null; // what the backend measured on the photo, as it came: kept with a saved avatar (avatars/)
let measured = null; // the spec measured from the photo (skin tone corrected for exposure, mouth width, ...)
let cast = null; // the colour cast read from the whites of the eyes: { gains (full strength, linear RGB), skinBefore (hex, before the correction) }; null = not found
let castShare = DEFAULT_SPEC.colour_cast;
const castGainsNow = () => (cast ? gainsAt(cast.gains, castShare) : null);
const photo = { id: null, texture: null, landmarks: null, skinMedian: null, on: false };
// Dev option: ?photoLighting=unlit|soft overrides the lighting of the photo patch (used to compare them).
const qs = new URLSearchParams(location.search);
const photoLighting = qs.get('photoLighting') ?? undefined;
const photoEmissive = qs.has('photoEmissive') ? Number(qs.get('photoEmissive')) : undefined; // ?photoEmissive=0..1 (soft mode)
/** The spec as shown: with the photo's face on, the skin stays close to the skin in the photo. The picked colour is kept. */
function shown(spec) {
  const limited = photo.on && photo.texture ? skinNearPhoto(spec.skin_tone, measured?.skin_tone ?? photo.skinMedian) : spec.skin_tone;
  editor.setSkinNote(limited !== spec.skin_tone);
  return limited === spec.skin_tone ? spec : { ...spec, skin_tone: limited };
}
/** What the photo face is put on the head with, apart from the picture itself (also sent to the other page in a live room). */
const photoFaceOptions = () => ({ landmarks: photo.landmarks, skinMedian: photo.skinMedian, fit: faceOval, faceMesh, features: featuresMeasured, profile: sideProfile, lips: lipsMeasured, ears: earsMeasured, glasses: glassesMeasured, cast: castGainsNow(), baseline: { mouth_width: measured?.mouth_width, facial_hair: measured?.facial_hair, beard_density: beardMeasured, face_ratio: faceRatioRaw }, match: editor.getMatch(), lighting: photoLighting, emissive: photoEmissive });
function applyPhotoFace() {
  if (avatar.kind === 'mannequin') { editor.setSkinNote(false); return; }
  avatar.setPhotoHair(hairMeasured);
  avatar.applySpec(shown(editor.getSpec()));
  avatar.setPhotoFace(photo.on && photo.texture ? { texture: photo.texture, ...photoFaceOptions() } : null);
  if (outlineNow) editor.setOutline(shapeStatus(outlineNow, avatar.faceShape?.() ?? null)); // the realistic body says whether the 3D face model shaped the head
}
function clearPhotoTexture() {
  photo.texture?.dispose();
  Object.assign(photo, { id: null, texture: null, landmarks: null, skinMedian: null, on: false });
}

let headRig = null, headId = null; // the photo-real 3D head on the stage, if any (heads/)
function useAvatar(next) {
  conversation?.stop(); // one avatar on the stage again first
  presenter?.bodyLeaves();
  stage.scene.remove(avatar.object3d);
  if (headRig && avatar.kind === 'head3d') { headRig.dispose(); headRig = null; headId = null; } // a head is only kept while it is shown
  next.setMood?.(avatar.mood ?? null, { gesture: false }); // the new body keeps the mood
  avatar = next;
  avatar.setReducedMotion(mq.matches);
  stage.scene.add(avatar.object3d);
  applyPhotoFace();
  avatar.wear(dressing.getLook()); dressing.refresh();
  living?.avatarChanged(); presenter?.bodyCame();
  requestAnimationFrame(() => requestAnimationFrame(() => dropStill())); // once it is drawn
}

const BODIES = { // the realistic bodies, loaded from files
  male: () => Promise.all([loadMaleBody(), hairReady()]).then(([assets]) => createAvatar(buildMaleRig(assets, { renderer: stage.renderer, spec: editor.getSpec() }))),
  female: () => (herAhead ?? loadFemaleBody()).then((assets) => createAvatar(buildFemaleRig(assets, { renderer: stage.renderer, spec: editor.getSpec() }))),
};
let herAhead = null; // what her body is made of, asked for before she is
/** Signing up one may become a woman a moment later: her files and her hair come meanwhile, so the page does not stand still for them. */
function bringHer() {
  if (herAhead || loaded.female) return;
  const hair = startHerHair(editor.herHair(), () => new Worker(new URL('./avatar/hair.worker.js', import.meta.url), { type: 'module' }));
  herAhead = Promise.all([loadFemaleBody(), hair]).then(([assets]) => assets); herAhead.catch(() => { herAhead = null; }); // asked for again when she is needed
}
const fresh = startsFresh(localStorage); // before anything is kept
const loaded = {}; // kind -> promise of the avatar, kept so switching back is instant
const loadBody = (kind) => (loaded[kind] ??= BODIES[kind]().then(async (body) => {
  await clothesHere(kind, dressing.getLook(), 1500); // or a jacket would come a moment after the shirt
  body.wear(dressing.getLook()); await stage.getReady(body.object3d); // dressed first: clothes have shaders too
  return body;
}).catch((e) => { delete loaded[kind]; throw e; }));

/** Untouched standard hair becomes the standard hair of the body that comes; a colour from a photo or picked by the user stays. */
function swapStandardHair(kind) {
  const spec = editor.getSpec(), other = standardSpec(kind === 'female' ? 'male' : 'female').hair_color;
  if (!linkedAvatarId && spec.hair_color === other && !keptHair(localStorage).hair_color) editor.setSpec({ ...spec, hair_color: standardSpec(kind).hair_color });
}

/** Puts the asked-for body on the stage, with the current spec and photo. */
async function showKind(kind) {
  if (kind !== 'female') kind = 'male'; // an avatar saved as the cartoon figure or the mannequin, which are gone
  wanted = kind;
  editor.setKind(kind);
  swapStandardHair(kind); dressing?.startAs(kind);
  if (avatar.kind === kind && avatar.object3d.parent) { avatar.applySpec(shown(editor.getSpec())); return; }
  editor.setStatus('Loading the body...');
  try {
    const next = await loadBody(kind);
    if (wanted !== kind) return;
    useAvatar(next);
    speech.setGender(kind);
    editor.setStatus('');
  } catch (e) {
    console.error(e);
    if (wanted !== kind) return;
    dropStill(); // nothing is coming
    if (avatar.object3d.parent && ['male', 'female'].includes(avatar.kind)) { wanted = avatar.kind; editor.setKind(wanted); }
    editor.setStatus('The avatar could not be loaded. Check the connection and try again.', 'error');
  }
}

/** What the person made of the avatar is there again next time; one from a photo is not kept here. */
function keepStage() {
  const spec = editor.getSpec();
  if (linkedAvatarId && !friendPhotos) return;
  if (linkedAvatarId) friendPhotos.change(linkedAvatarId, { kind: wanted, spec, on: photo.on }); // on the page for invited friends it is kept (friendPhotos.js); below, so that the page starts with its body
  keepBody(localStorage, { kind: wanted, spec: linkedAvatarId && spec.hair_style === 'photo' ? { ...spec, hair_style: standardSpec(wanted).hair_style } : spec });
}

async function loadPhotoFace(id) {
  if (photo.id === id && photo.texture) return; // already loaded for this photo (e.g. after a reset of the values)
  const r = await buildFaceTexture(id);
  if (!r.ok) {
    editor.setPhotoFace(false, false, `Could not make a face texture: ${r.body?.error?.message ?? 'unknown error'}`);
    return;
  }
  const tex = await new Promise((resolve, reject) => new THREE.TextureLoader().load(r.body.url, resolve, undefined, reject)).catch(() => null);
  if (!tex || linkedAvatarId !== id) { tex?.dispose(); return; }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = stage.renderer.capabilities.getMaxAnisotropy();
  clearPhotoTexture();
  Object.assign(photo, { id, texture: tex, landmarks: r.body.landmarks, skinMedian: skinInPhoto ?? r.body.skin_median, on: true });
  console.info('photo patch colour', { patchMedian: r.body.skin_median, cheekBoxMean: r.body.skin_cheek_mean, avatarSkinTone: editor.getSpec().skin_tone });
  editor.setPhotoFace(true, true, r.body.notes.length ? r.body.notes.join(' ') : undefined);
  applyPhotoFace();
}

// ---- prefers-reduced-motion ----
const applyMotion = () => {
  avatar.setReducedMotion(mq.matches);
  if (mq.matches) setAutoRotate(false);
};

// ---- auto-rotate toggle (off by default) ----
const autoBtn = document.getElementById('autorotate');
function setAutoRotate(on) {
  stage.setAutoRotate(on);
  autoBtn.setAttribute('aria-pressed', String(on));
  autoBtn.textContent = `Auto-rotate: ${on ? 'on' : 'off'}`;
}
autoBtn.addEventListener('click', () => setAutoRotate(autoBtn.getAttribute('aria-pressed') !== 'true'));
// ---- face view: close framing, turning around the head; pressing again goes back to the whole body ----
const faceBtn = document.getElementById('face-view');
function setFaceView(on) {
  if (on) dropStill(); // it shows the whole body
  stage.setView(on ? 'face' : 'body', { scale: avatar.viewScale, instant: mq.matches });
  faceBtn.setAttribute('aria-pressed', String(on));
  faceBtn.textContent = on ? 'Full body' : 'Face view';
}
faceBtn.addEventListener('click', () => { living?.viewChosen(); setFaceView(stage.view !== 'face'); });
document.getElementById('reset-view').addEventListener('click', () => { living?.viewChosen(); setFaceView(false); stage.resetView(); });
// ---- realistic or stylized (avatar/drawing.js, docs/CARTOON_LOOK.md): the same avatar, drawn in another way; kept between visits ----
const drawingBtn = document.getElementById('drawing-toggle');
function setDrawing(name) {
  stage.drawing.set(name);
  const stylized = stage.drawing.name === 'stylized';
  drawingBtn.setAttribute('aria-pressed', String(stylized));
  for (const n of ['realistic', 'stylized']) document.getElementById(`drawing-${n}`).setAttribute('aria-pressed', String((n === 'stylized') === stylized));
}
const chooseDrawing = (name) => { setDrawing(name); keepDrawing(localStorage, stage.drawing.name); };
drawingBtn.addEventListener('click', () => chooseDrawing(stage.drawing.name === 'stylized' ? 'realistic' : 'stylized'));
for (const n of ['realistic', 'stylized']) document.getElementById(`drawing-${n}`).addEventListener('click', () => chooseDrawing(n));
new MutationObserver(() => { for (const n of ['realistic', 'stylized']) document.querySelector(`#drawing-${n} img`).src = lookPicture(n); }) // a man's or a woman's face, as on the stage
  .observe(document.getElementById('kind-female'), { attributes: true, attributeFilter: ['aria-pressed'] });
setDrawing(keptDrawing(localStorage));
mq.addEventListener('change', applyMotion);
applyMotion();

// ---- gesture buttons, generated from the gesture list (they always act on the current avatar) ----
const gestureRow = document.getElementById('gestures');
const buttons = new Map();
for (const name of avatar.gestureNames) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name === 'success' ? 'Cheer' : name[0].toUpperCase() + name.slice(1); // the same word as on the share card and in the World
  b.addEventListener('click', () => {
    for (const other of buttons.values()) other.classList.remove('playing');
    b.classList.add('playing');
    const playing = avatar;
    playing.play(name).then(() => {
      if (!playing.isPlaying) b.classList.remove('playing');
    });
  });
  gestureRow.appendChild(b);
  buttons.set(name, b);
}

// ---- mood buttons (stay until another is chosen) and reactions (play once); moods.js ----
const moodRow = document.getElementById('moods');
const label = (name) => name[0].toUpperCase() + name.slice(1);
const moodButtons = new Map();
const showMood = () => { for (const [name, b] of moodButtons) b.setAttribute('aria-pressed', String((avatar.mood ?? 'neutral') === name)); };
for (const name of ['neutral', ...avatar.moodNames]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label(name);
  b.title = name === 'neutral' ? 'No mood: the face at rest' : `A ${name} face and posture, until you choose another`;
  b.addEventListener('click', () => { avatar.setMood(name === 'neutral' ? null : name); showMood(); });
  moodRow.appendChild(b);
  moodButtons.set(name, b);
}
showMood();
for (const name of avatar.reactionNames.filter((n) => !buttons.has(n))) { // a wave is among the gestures already
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label(name);
  b.title = 'Plays once';
  b.className = 'reaction';
  b.addEventListener('click', () => {
    b.classList.add('playing');
    const playing = avatar;
    playing.play(name).then(() => b.classList.remove('playing'));
  });
  moodRow.appendChild(b);
}

// ---- character panel: which body + spec editor ----
let saveTimer = null;
const editor = initSpecEditor(document.getElementById('spec-panel'), {
  onKind: (kind) => showKind(kind).then(keepStage),
  onView(view) { if (!living?.film.working) setFaceView(view === 'face'); },
  onInput(spec) {
    if (cast && spec.colour_cast !== castShare) { // the slider moved: the skin swatch follows (picking a colour afterwards overrides it), and so does the photo
      castShare = spec.colour_cast;
      const skin_tone = castSkin(cast.skinBefore, cast.gains, castShare);
      if (measured) measured = { ...measured, skin_tone };
      spec = { ...spec, skin_tone };
      editor.setSpec(spec);
      avatar.setPhotoCast(castGainsNow());
    }
    keepFigure(localStorage, spec);
    avatar.applySpec(shown(spec));
  },
  getPhotoSkin: () => measured?.skin_tone ?? photo.skinMedian,
  onCommit(spec) {
    keepStage();
    if (!linkedAvatarId) { if (wanted !== 'female') keepHair(localStorage, spec); return; } // what is kept is the man's hair
    clearTimeout(saveTimer);
    editor.setStatus('Saving...');
    saveTimer = setTimeout(async () => {
      const r = await saveSpec(linkedAvatarId, spec);
      editor.setStatus(r.ok ? 'Changes saved.' : (r.body?.error?.message ?? 'Could not save the changes.'), r.ok ? 'ok' : 'error');
    }, 300);
  },
  onPhotoMatch(v) { avatar.setPhotoMatch(v); },
  onPhotoFace(on) {
    photo.on = on && !!photo.texture;
    editor.setPhotoFace(!!photo.texture, photo.on);
    applyPhotoFace(); if (friendPhotos) keepStage();
  },
  async onReset() {
    if (!linkedAvatarId) return;
    const r = await buildSpec(linkedAvatarId);
    if (r.ok) { showPhotoSpec({ id: linkedAvatarId, ...r.body }); if (friendPhotos) keepStage(); }
  },
});

function showPhotoSpec({ id, spec, notes = [], measurements = {} }) {
  if (id !== linkedAvatarId) { sideProfile = null; living?.history.forget(); } // another person
  linkedAvatarId = id;
  friendPhotos?.onStage(id);
  photoAnswer = { id, spec, notes, measurements };
  const s = normalizeSpec({ ...spec, ...keptFigure(localStorage) }); // a man or a woman is the person's choice: a new photo or a reset keeps it
  measured = s;
  faceOval = measurements.face_oval ?? null;
  faceMesh = measurements.face_mesh ?? null;
  faceRatioRaw = measurements.face_ratio_raw ?? null; // how round the face is in the photo: sets how full the head is
  beardMeasured = measurements.beard_density ?? null;
  lipsMeasured = measurements.lips ?? null;
  featuresMeasured = measurements.features ?? null;
  earsMeasured = measurements.ears ?? null;
  glassesMeasured = measurements.glasses ?? null;
  skinInPhoto = /^#[0-9a-f]{6}$/i.test(measurements.skin_in_photo ?? '') ? measurements.skin_in_photo : null;
  hairMeasured = measurements.hair?.kind === 'hair' ? measurements.hair : null;
  editor.setHerStyle(herStyleFromPhoto(measurements.hair)); // what Character > Female starts with
  editor.setOutline(outlineNow = outlineStatus(measurements));
  cast = validGains(measurements.cast_gains) && /^#[0-9a-f]{6}$/i.test(measurements.skin_before_cast ?? '') ? { gains: measurements.cast_gains, skinBefore: measurements.skin_before_cast } : null;
  castShare = s.colour_cast;
  editor.setCastAvailable(!!cast, measurements.cast_reason);
  editor.setSpec(s);
  const body = showKind(wanted);
  living?.reveal.measured(measurements.face_mesh);
  editor.setNotes(notes);
  editor.setMeasurements(measurements);
  console.info('measured proportions', measurements);
  editor.showReset(true);
  editor.setStatus('Using the tones and proportions measured from your photo.', 'ok');
  return Promise.allSettled([body, loadPhotoFace(id)]).then(() => living?.reveal.ready());
}
/** The photo is not the avatar's any more: the standard look, whether the photo is deleted or only put aside. */
function unlinkPhoto() {
  living?.reveal.end();
  linkedAvatarId = photoAnswer = null; living?.history.forget(); friendPhotos?.onStage(null);
  clearPhotoTexture();
  measured = null;
  faceOval = faceMesh = outlineNow = faceRatioRaw = beardMeasured = lipsMeasured = earsMeasured = glassesMeasured = featuresMeasured = sideProfile = null;
  hairMeasured = null;
  editor.setHerStyle('ponytail');
  avatar.setPhotoHair(null);
  editor.setOutline(null);
  cast = null;
  editor.setCastAvailable(false);
  editor.setPhotoFace(false, false);
  const plain = { ...standardSpec(wanted), ...keptHair(localStorage), ...keptFigure(localStorage) };
  editor.setSpec(plain); // the spec went with the photo
  avatar.setPhotoFace(null);
  avatar.applySpec(plain);
  editor.setNotes([]);
  editor.setMeasurements(null);
  editor.showReset(false);
}

const uploads = initUploadPanel(document.getElementById('upload-panel'), {
  onSpec(made) { showPhotoSpec(made); if (friendPhotos) mine.ready.then(() => friendPhotos.tidy(new Set([linkedAvatarId, ...mine.saved.map((s) => s.photo?.id)]))); }, // an earlier face goes, unless a saved avatar has it
  onBuild: (photo) => living?.reveal.begin(photo),
  onBuildFailed: () => living?.reveal.end(),
  onSide(id, profile) {
    if (id !== linkedAvatarId) return;
    sideProfile = profile;
    applyPhotoFace();
  },
  onDeleted(id) {
    mine.photoDeleted(id);
    if (id !== linkedAvatarId) return;
    unlinkPhoto(); if (friendPhotos) keepStage();
    editor.setStatus('Photo deleted, back to the standard look.');
  },
});

editor.setSpec({ ...(!keptBody(localStorage) && fresh ? standardSpec('male') : editor.getSpec()), ...keptHair(localStorage), ...keptFigure(localStorage), ...keptBody(localStorage)?.spec }); // a photo loaded later brings its own hair
const begun = showKind(keptBody(localStorage)?.kind ?? 'male');

// ---- photo-real 3D head from a video (heads/, docs/HEAD_3D.md) ----
/** Shows a parsed head file instead of the body, close up. */
function showHead(head, id) {
  const rig = buildSplatHeadRig(head);
  useAvatar(createAvatar(rig));
  headRig = rig; headId = id;
  stage.setView('face', { scale: 1, instant: true });
  const b = rig.splat.bounds; // centre the view on the face: a little above the middle of the head
  avatar.object3d.updateMatrixWorld(true);
  const centre = rig.joints.head.localToWorld(new THREE.Vector3(0, b.min[1] + 0.62 * (b.max[1] - b.min[1]), 0));
  const dy = centre.y - stage.controls.target.y;
  stage.controls.target.y += dy; stage.camera.position.y += dy;
  stage.controls.update();
  faceBtn.setAttribute('aria-pressed', 'true'); faceBtn.textContent = 'Full body';
}
initHeadPanel(document.getElementById('head-panel'), {
  onShow: showHead,
  onHide() { headId = null; showKind(wanted); setFaceView(false); }, // the body may take a moment to load: the panel already counts the head as gone
  showing: () => (avatar.kind === 'head3d' ? headId : null),
});

// ---- dress-up: hair, clothes, jewellery, backdrops (realistic body) ----
let placeLight = null, moodLight = null; // the light of the 3D place, and what takes it (living/light.js), made further down
const party = createParty(stage, { calm: () => mq.matches, onPlace(l) { placeLight = l; moodLight?.setPlace(l); } });
// ---- the first screen: the avatar on a rooftop in the evening, for whoever has not picked a place under Style (ui/home.js) ----
const atHome = () => document.body.classList.contains('at-home');
let roofReady = false, roofWaits = null; // roofWaits: calls off the rooftop while it is being built
const showPlace = (look = dressing.getLook()) => party.backdrop(datePlace ?? (look.backdrop === 'studio' && atHome() && roofReady ? 'rooftop' : look.backdrop));
document.addEventListener('at-home', (e) => {
  roofWaits?.(); roofWaits = null; roofReady = false;
  if (e.detail) openHome(); else showPlace();
});
function openHome() { setAutoRotate(false); if (avatar.kind !== 'head3d') { setFaceView(false); stage.resetView(); } showPlace(); buildRoof(); }
/** Only once the avatar is there: until then every moment belongs to it. Then a little in every frame, so a phone does not stand still. */
function buildRoof() {
  roofWaits?.(); roofWaits = null;
  if (!avatar.object3d.parent || document.querySelector('#still:not(.gone)')) { const t = setTimeout(buildRoof, 300); roofWaits = () => clearTimeout(t); return; }
  if (!mq.matches && avatar.kind !== 'head3d') avatar.play('wave')?.catch?.(() => {});
  if (dressing.getLook().backdrop === 'studio' && !datePlace && !placeWaits) roofWaits = party.later('rooftop', () => { roofWaits = null; roofReady = true; showPlace(); });
}
let placeWaits = null; // calls off a place that is still being built
let datePlace = null; // where a date is (dating/dateView.js); null: no date
function takePhoto() {
  if (whyNoRecording()) { editor.setStatus(whyNoRecording()); return; }
  // the picture is gone from the graphics chip after the frame: draw and read it in one go
  stage.render(0);
  stage.renderer.domElement.toBlob((blob) => { if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-avatar.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
}
// Magic Mirror's "Wear it in the world" (tryon/toWorld.js): the pieces tried on there become part of the kept look before Dress up reads it, so
// the avatar comes with them on, and they stay like any other choice; /?go=world then walks into the World as soon as the avatar is there.
const fromMirror = takeHandoff(localStorage);
if (fromMirror) try { localStorage.setItem('avatar-studio-look', JSON.stringify(normalizeLook({ ...(kept(localStorage, 'avatar-studio-look', null) ?? startLook(localStorage, keptBody(localStorage)?.kind ?? 'male')), ...fromMirror }))); } catch { /* a private window: nothing is kept */ }
if (qs.get('go') === 'world') { history.replaceState(null, '', location.pathname); walkInWhenReady(); }
function walkInWhenReady(tries = 0) {
  const ready = avatar?.object3d.parent && ['male', 'female'].includes(avatar.kind) && !document.querySelector('#still:not(.gone)');
  if (ready) { if (!document.body.classList.contains('in-world')) document.getElementById('nav-world').click(); return; }
  if (tries < 300) setTimeout(() => walkInWhenReady(tries + 1), 300); // up to a minute and a half for the body to load
}
dressing = initDressUp(document.getElementById('dress-panel'), document.getElementById('dress-toggle'), {
  onWear(look) { if (!avatar.canWear && wanted !== 'male') showKind('male'); avatar.wear(look); showPlace(look); },
  onHair(patch) { editor.change(patch); avatar.wear(dressing.getLook()); }, // a hat sits on the new hair
  onParty() { if (!mq.matches) party.confetti(); },
  onSnapshot: takePhoto,
  onPlay(name) { avatar.play(name); },
  onView(view) { if (view && !living?.film.working) setFaceView(view === 'face'); },
  hairStyles: () => editor.hairChoices(), getSpec: () => editor.getSpec(),
});
if (atHome()) openHome(); else showPlace(); // the page opens with it (ui/shell.js)

// ---- my avatars: whole avatars kept in this browser (avatars/, docs/MY_AVATARS.md) ----
/** A small picture of the avatar's head and shoulders. The view on the stage is not touched: both pictures are drawn before the browser shows one. */
function portrait() {
  const { renderer, scene, camera, controls } = stage, from = camera.position.clone(), turn = camera.quaternion.clone(), y = 1.6 * (avatar.viewScale || 1);
  camera.position.set(0.12, y + 0.02, 1.12); camera.lookAt(0, y, 0); camera.updateMatrixWorld();
  renderer.render(scene, camera);
  const c = Object.assign(document.createElement('canvas'), { width: 180, height: 180 }), { width: w, height: h } = renderer.domElement, side = Math.min(w, h) * 0.94;
  c.getContext('2d').drawImage(renderer.domElement, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 180, 180);
  camera.position.copy(from); camera.quaternion.copy(turn); camera.updateMatrixWorld(); controls.update(0); renderer.render(scene, camera);
  return c.toDataURL('image/webp', 0.88);
}
/** A photo's avatar as it was kept: { id, spec, notes, measurements, side, on }; info: getAvatarInfo's. */
async function showKeptPhoto(kept, info) {
  const loading = showPhotoSpec(kept);
  sideProfile = kept.side ?? null; uploads.adopt(info);
  await loading;
  if (!kept.on && photo.on) { photo.on = false; editor.setPhotoFace(true, false); }
}
const mine = initMyAvatars(document.getElementById('my-avatars'), {
  portrait,
  capture: () => ({ kind: wanted, spec: editor.getSpec(), look: dressing.getLook(), photo: linkedAvatarId && photoAnswer ? { ...photoAnswer, side: sideProfile, on: photo.on } : null }),
  async show(saved) {
    let missing = null, info = null;
    if (saved.photo) {
      const r = await getAvatarInfo(saved.photo.id);
      if (r.ok) info = r.body; else if (r.status === 404) missing = 'The photo of this avatar was deleted, so it is shown without the face.'; else throw new Error('The photo could not be read. Please try again in a moment.');
    }
    living?.reveal.end(); wanted = saved.kind;
    if (info) await showKeptPhoto(saved.photo, info); else { if (linkedAvatarId) unlinkPhoto(); await showKind(saved.kind); }
    castShare = saved.spec.colour_cast; // the skin kept with it is already the corrected one
    editor.change({ ...DEFAULT_SPEC, ...saved.spec }); // (an older one knows nothing of the ready faces)
    dressing.change({ ...DEFAULT_LOOK, ...saved.look }); applyPhotoFace(); showMood();
    return missing;
  },
  async dropPhoto(id) { const r = await deleteAvatarPhoto(id); return r.ok || r.status === 404; },
});

// ---- on the page for invited friends the avatar from a photo is there again next time (friendPhotos.js) ----
friendPhotos?.last().then(async (r) => {
  if (!r) return;
  await begun; for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next)); // the body is seen first: a face that comes while the graphics chip gets ready makes everything wait
  if (linkedAvatarId) return; // a new photo was quicker
  const { body } = await getAvatarInfo(r.id), { kind = wanted, spec = r.spec, on = true } = r.kept ?? {}; // read first: showing it keeps it anew
  wanted = kind;
  await showKeptPhoto({ id: r.id, spec: r.spec, notes: r.notes, measurements: r.measurements, on }, body);
  if (linkedAvatarId !== r.id) return;
  castShare = spec.colour_cast; editor.change({ ...DEFAULT_SPEC, ...spec });
  if (spec.colour_cast !== r.spec.colour_cast) applyPhotoFace(); // only then: putting a face on is much work for a phone
}).catch((e) => console.warn('the avatar from the photo', e));

// ---- mirror mode: the avatar copies the face in front of the webcam; the face view frames it ----
const mirror = initMirrorPanel(document.getElementById('panel'), { getAvatar: () => avatar, onStart: () => { if (stage.view !== 'face') setFaceView(true); } });

// ---- speech ----
/** The photo the backend has of this avatar: none on the page for invited friends. */
const storedPhoto = () => (FRIENDS ? null : linkedAvatarId);
const speech = initSpeechPanel(document.getElementById('speech-panel'), { getAvatar: () => avatar, getAvatarId: storedPhoto });
const recording = initRecordPanel({ stage, speech, advance, getAvatarId: storedPhoto });

// ---- conversation: the man and the woman on the stage together, taking turns to say the lines of a script ----
conversation = initConversation(document.getElementById('talk-panel'), document.getElementById('talk-toggle'), {
  stage, speech,
  async cast() {
    presenter.stop(); // the body on the stage stays as it is (photo face, clothes); the other one comes in its standard look
    const mainKind = avatar.kind === 'female' ? 'female' : 'male', otherKind = mainKind === 'male' ? 'female' : 'male';
    if (avatar.kind !== mainKind || !avatar.object3d.parent) await showKind(mainKind); // stylised, mannequin or 3D head: the man comes on
    const [male, female] = await Promise.all([loadBody('male'), loadBody('female')]);
    const main = mainKind === 'male' ? male : female, other = mainKind === 'male' ? female : male;
    if (avatar !== main) throw new Error('the realistic body is not on the stage');
    other.setPhotoFace(null); other.applySpec(standardSpec(otherKind)); other.wear({}); other.setReducedMotion(mq.matches);
    setFaceView(false);
    return { male, female, main };
  },
  onEnd() { faceBtn.setAttribute('aria-pressed', 'false'); faceBtn.textContent = 'Face view'; },
});

// ---- presenter: the avatar explains slides that stand beside it (present/, docs/PRESENTER.md) ----
presenter = initPresenter(document.getElementById('present-panel'), {
  stage, speech, recording, getAvatar: () => avatar, reducedMotion: () => mq.matches,
  async ready() { conversation.stop(); setAutoRotate(false); if (avatar.kind === 'head3d' || !avatar.object3d.parent) await showKind(wanted); setFaceView(false); stage.resetView(); return avatar.object3d.parent ? avatar : null; },
});

if (FRIENDS) { document.body.classList.add('friends'); } // docs/FRIENDS_ONLINE.md

// ---- backend health badge ----
const badge = document.getElementById('health');
const badgeText = document.getElementById('health-text');
const staleBanner = document.getElementById('stale-banner');
if (/[?&]debug\b/.test(location.search)) document.body.classList.add('debug'); // ?debug: the server's version and the pictures a second, for whoever works on the studio
function showHealth(state, text) {
  badge.dataset.state = state;
  badgeText.textContent = text;
}
async function checkHealth() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const schema = checkSchema(data);
    showHealth(data.status !== 'ok' ? 'down' : schema.ok ? 'ok' : 'stale', schema.ok || data.status !== 'ok' ? `Backend: ${data.status} (v${data.version})` : `Backend: out of date (v${data.version})`);
    if (data.status !== 'ok') throw new Error(data.status);
    missed = 0;
    banner(schema.ok ? '' : 'Avatar Studio was updated. Start it again and reload this page.', schema.message);
  } catch {
    if (badge.dataset.state !== 'down') showHealth('down', 'Backend: offline');
    if (++missed > 1) banner('The studio is not answering, so saving, voices and chat do not work right now. This goes away by itself when it is back.'); // not for one missed answer
  }
}
let missed = 0, bannerText = '';
/** What is wrong, in plain words; detail: for whoever can repair it. Written only when it changes, so it is read out once. */
/** How much room the message takes under the top bar: the rest of the page begins under it (style.css --top). */
const roomForBanner = () => document.body.style.setProperty('--stale', staleBanner.hidden ? '0px' : `${staleBanner.offsetHeight}px`);
new ResizeObserver(roomForBanner).observe(staleBanner);
function banner(text, detail = '') {
  staleBanner.hidden = !text; roomForBanner();
  if (text === bannerText) return;
  bannerText = text; staleBanner.textContent = text;
  if (detail && !FRIENDS) { const more = document.createElement('details'); more.className = 'trouble-how'; more.append(Object.assign(document.createElement('summary'), { textContent: 'How to fix it' }), Object.assign(document.createElement('p'), { textContent: detail })); staleBanner.append(more); }
}
checkHealth();
setInterval(checkHealth, HEALTH_SECONDS * 1000);

// ---- live rooms: the avatar of someone on another computer next to this one, live (rooms/, docs/ROOMS.md) ----
const rooms = initRooms({
  stage, speech, getAvatar: () => avatar, reducedMotion: () => mq.matches, pets: () => pets,
  describe: () => ({ // how this avatar looks, for the other page; the photo face goes only when the person ticks it in the panel, and from an invited friend never
    kind: ['male', 'female', 'styled', 'mannequin'].includes(avatar.kind) ? avatar.kind : 'male', spec: shown(editor.getSpec()), look: dressing.getLook(), hair: hairMeasured,
    photo: !FRIENDS && photo.on && photo.texture ? { id: photo.texture.uuid, options: photoFaceOptions(), image: photo.texture.image } : null,
  }),
});

// ---- the dating profile (dating/, docs/DATING_PROFILES.md): links the avatar built from the photo, when there is one ----
const dating = initDating({
  currentAvatarId: storedPhoto, rooms, pets: () => pets, view: { stage, reducedMotion: () => mq.matches, hush: () => speech.stop(), lipDelay: () => Number(document.getElementById('speech-delay').value) / 1000 },
  onStage: () => ({ kind: wanted, spec: shown(editor.getSpec()), look: dressing.getLook() }), say: (words) => speech.speakText(words), body: { now: () => wanted, use: (kind) => showKind(kind).then(keepStage), ahead: bringHer, kept: () => !!keptBody(localStorage),
    async wear({ kind, spec, wear }) { // the avatar from the dating card: what a card keeps, on the face shape that is there
      await showKind(kind);
      const { ready_face, body_shape, skin_tone, hair_color, hair_style, facial_hair, build, height, shirt_color, trouser_color } = spec;
      editor.change({ ready_face, body_shape, skin_tone, hair_color, hair_style, facial_hair, build, height, shirt_color, trouser_color });
      if (wear) dressing.change({ ...wear, print: dressing.getLook().print, backdrop: dressing.getLook().backdrop });
    } },
  stage: { // on a date the place is the one both picked; afterwards Dress up's own backdrop is back
    place(name, soon = false) { // soon: built a little at a time, and shown when it is ready
      placeWaits?.(); placeWaits = null; const show = () => { datePlace = name; showPlace(); };
      if (soon) placeWaits = party.later(name, show); else show();
    },
    confetti() { if (!mq.matches) party.confetti(); }, glad() { avatar.feel?.('glad', 2.5); },
    act(name) { if (!mq.matches && avatar.kind !== 'head3d') avatar.play(name)?.catch?.(() => {}); }, body: () => { setAutoRotate(false); setFaceView(false); }, // for the profile on the whole screen (dating/guide.js)
  },
});

// ---- the pet: beside the avatar here, with it on the square, and where we are with others (pets/, docs/PETS.md) ----
const pets = initPets({
  stage, root: document.getElementById('pet-panel'), getAvatar: () => avatar, speaking: () => speech.speaking, reducedMotion: () => mq.matches, toWorld: () => document.getElementById('nav-world').click(),
  room: { act: (name, of) => rooms.pet(name, of), on: (ray) => rooms.petOn(ray) },
  where: () => (world?.on || myPlace?.on || story?.on ? 'world' : conversation?.playing || presenter?.on || living?.reveal.scene || !avatar.object3d.parent || !['male', 'female', 'styled'].includes(avatar.kind) ? null : rooms.together ? 'room' : 'stage'),
});

// ---- the avatar world: walk about and meet others (world/, docs/WORLD.md) ----
const mayWalk = () => (isRecording() || recording.drives ? 'Finish the video first.' : presenter?.playing ? 'Stop the talk first.' : conversation?.playing ? 'Stop the conversation first.' : rooms.view?.room ? 'Leave the room or end the hangout first.' : !['male', 'female', 'styled'].includes(avatar.kind) ? 'Choose a body for your avatar first.' : null);
function clearStage() { dropStill(); document.getElementById('drawer-close')?.click(); presenter?.leave(); // its slides go now, not after the camera was set
    living?.reveal.end(); speech.stop(); setAutoRotate(false); setFaceView(false); mirror.stop?.(); }
world = initWorld({
  stage, pets, opener: document.getElementById('nav-world'), getAvatar: () => avatar, rooms, reducedMotion: () => mq.matches, say: (words) => speech.speakText(words), ground: () => party.place, sunset: party.sunset, mood: party.mood, prepare: party.prepare, ahead: party.ahead,
  describe: () => ({ kind: avatar.kind, spec: shown(editor.getSpec()), look: dressing.getLook() }), dating,
  place(name) { datePlace = name; showPlace(); },
  allowed: () => mayWalk(), onEnter: clearStage,
});

// ---- one's own place: furnish it and live in it (home/, docs/MY_PLACE.md) ----
myPlace = createDoor({ stage, pets, getAvatar: () => avatar, place(name) { datePlace = name; showPlace(); }, allowed: () => (world.away ? 'Come back from where you are first.' : mayWalk()), onEnter() { if (world.on) world.leave(); clearStage(); } });

// ---- stories one plays (story/, docs/STORY.md) ----
story = createStoryDoor({ stage, getAvatar: () => avatar, place(name) { datePlace = name; showPlace(); }, rooms, reducedMotion: () => mq.matches, allowed: () => (world.away ? 'Come back from where you are first.' : mayWalk()), tell: (words) => world.tell(words), onEnter() { if (world.on) world.leave(); if (myPlace.on) myPlace.leave(); clearStage(); } });

dating?.stories?.(story);

// ---- render loop ----
const meter = createFpsMeter();
const fpsText = document.getElementById('fps');
const gpu = graphicsName(stage.renderer);
fpsText.title = `Frames per second in this window, average of the last second.\nIn brackets: the slowest moments of the last 5 seconds.\nLower on purpose while the AI chat's model writes an answer.\nGraphics: ${gpu.name}`;
document.addEventListener('visibilitychange', () => meter.reset());
setInterval(() => {
  const f = meter.read();
  fpsText.textContent = f ? `${f.now.toFixed(0)} fps (low ${f.slow.toFixed(0)})${gpu.software ? ' no graphics chip' : ''}` : '- fps';
}, 500);

const timer = new THREE.Timer();
/** One step of everything that moves, and the picture. step: see stage.render. */
function advance(dt, step) {
  speech.tick(dt);
  presenter?.update(dt);
  conversation?.tick(dt); // before the avatar's update: where both look and whose mouth moves
  myPlace.tick(dt); story.tick(dt); world.tick(dt); // before the avatar's update: how fast it walks
  avatar.update(dt);
  pets.update(dt);
  rooms.tick(dt); // the other person's avatar, and what this one did, for them
  party.update(dt);
  stage.followHeight(avatar.viewScale);
  living.update(dt);
  story.late(dt); world.late(dt);
  stage.render(step);
}
// ---- the share card: a picture of the avatar to send to friends (card/, docs/SHARE_CARD.md) ----
const card = initCard({
  opener: document.getElementById('card-open'), stage, getAvatar: () => avatar, getLook: () => (avatar.canWear ? dressing.getLook() : {}), fromPhoto: () => !!linkedAvatarId && photo.on && avatar.kind !== 'mannequin', getPet: () => pets.pet,
  scene: () => party.picture ?? (party.place ? placePicture(stage, party.place) : null),
  allowed: () => whyNoRecording() ?? (isRecording() || recording.drives ? 'Finish the video first.' : presenter?.on ? 'Stop presenting first.' : conversation?.playing ? 'Stop the conversation first.' : world.on || world.away ? 'Leave the avatar world first.' : myPlace.on || story.on ? 'Leave your place first.' : null),
  onOpen() { living?.reveal.end(); speech.stop(); },
});
let chat = null; // the AI chat panel, made below
// While a model on this computer writes an answer the stage is drawn less often, which leaves it more of the processor (framePace.js).
const pacer = createPacer();
let turning = false, turnedAt = -Infinity;
stage.controls.addEventListener('start', () => { turning = true; });
stage.controls.addEventListener('end', () => { turning = false; turnedAt = performance.now(); }); // it glides on for a moment
const smooth = (now) => turning || now - turnedAt < 700 || isRecording() || recording.drives || mirror.running || !!conversation?.playing || !!presenter?.playing || !!rooms.view?.peers.length || world.on || myPlace.on;
living = initLiving({
  stage, container: document.getElementById('stage'), getAvatar: () => avatar, editor, dressing, reducedMotion: () => mq.matches,
  speaking: () => speech.speaking, writing: () => !!chat?.writing, turning: () => stage.controls.autoRotate,
  busy: () => isRecording() || recording.drives || mirror.running || !!conversation?.playing || !!presenter?.on || !!rooms.view?.peers.length || world.on || world.away || myPlace.on || story.on || avatar.kind === 'head3d' || avatar.kind === 'mannequin',
  tools: {
    card: () => card.open(),
    draw: chooseDrawing,
    kind: () => wanted, showKind, view: (v) => setFaceView(v === 'face'), turn: setAutoRotate,
    mood(name) { avatar.setMood(name); showMood(); }, stop() { avatar.stop?.(); speech.stop(); setAutoRotate(false); }, hush: () => speech.stop(), speak: (words) => speech.speakText(words),
    toChat: (words) => chat.draft(words), // the person presses Send: the chat may use a model elsewhere
  },
  section: () => (document.getElementById('pet-panel').hidden || !pets.pet ? dressing.section ?? editor.section : 'pet'),
  light: (moodLight = createMoodLight({ stage, reducedMotion: () => mq.matches })), opener: createOpener({ dressing, showPart: editor.showPart }),
});
moodLight.setPlace(placeLight);
function frame(now = performance.now()) {
  const pace = framesPerSecond({ writing: !!chat?.writing, talking: speech.speaking, smooth: smooth(now) });
  if (!pacer.due(now, pace)) { requestAnimationFrame(frame); return; }
  meter.frame(now);
  timer.update();
  stage.keepUp(now, !pace && !isRecording() && !recording.drives);
  if (!recording.drives) { // a video made frame by frame has its own time
    advance(timer.getDelta());
    recording.frame();
  }
  requestAnimationFrame(frame);
}
frame();

// ---- AI chat: type or say something and the avatar answers out loud, with a mood (chat/, docs/AI_CHAT.md) ----
chat = initChatPanel(document.getElementById('chat-toggle'), { speech, getAvatar: () => avatar, wishes: { now: living.state, perform: living.act } });
