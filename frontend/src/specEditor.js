// Character panel: male / female switch and the spec editor (colour pickers, sliders, hair style).
import { FRIENDS } from './friends.js';
import { createParts } from './ui/jump.js';
import { segments } from './ui/pictures.js';
import { COUNTERPART } from './avatar/build.js';
import { FACES, faceOf, faceOnBody, startOf } from './avatar/faces.js';
import { BODY_SHAPES, HAIR_STYLES, UNLISTED_HAIR, MALE_HAIR_STYLES, FEMALE_HAIR_STYLES, FACIAL_HAIR, FIGURES, SPEC_RANGES, DEFAULT_SPEC, normalizeSpec } from './avatar/spec.js';

// Which controls do something on each body.
export const EDITABLE = {
  male: ['ready_face', 'body_shape', 'figure', 'skin_tone', 'colour_cast', 'hair_color', 'hair_style', 'facial_hair', 'height'],
  styled: ['skin_tone', 'hair_color', 'hair_style', 'shirt_color', 'trouser_color', 'face_ratio', 'eye_spacing', 'mouth_width', 'build', 'height'],
  female: ['ready_face', 'body_shape', 'skin_tone', 'colour_cast', 'hair_color', 'hair_style', 'height'],
};
// Sliders that shape the head: on the realistic body they sit under "Face shape"; the stylised body keeps them where they were.
export const FINE_TUNE = ['face_ratio', 'jaw_width', 'chin', 'chin_shorten', 'eye_spacing', 'nose_width', 'mouth_width'];
EDITABLE.male.push(...FINE_TUNE);
const FACIAL_LABELS = { none: 'None', stubble: 'Stubble', moustache: 'Moustache', beard: 'Full beard' };
const FIGURE_LABELS = { male: "A man's body", female: "A woman's body" };
/** Men's short cuts: choosing a woman's body while one of these is on puts long hair on instead (the photo's own hair stays). */
const SHORT_CUTS = ['short', 'buzz', 'quiff', 'swept', 'cropped', 'spiky', 'mohawk'];

const COLORS = [
  ['skin_tone', 'Skin'], ['hair_color', 'Hair'], ['shirt_color', 'T-shirt'], ['trouser_color', 'Trousers'],
];

export function initSpecEditor(root, { onKind, onInput, onCommit, onReset, onPhotoFace, onPhotoMatch = () => {}, getPhotoSkin = () => null, onView = () => {} }) {
  const $ = (s) => root.querySelector(s);
  const controls = $('#spec-controls');
  const kindButtons = { male: $('#kind-male'), female: $('#kind-female') };
  const status = $('#spec-status');
  const notes = $('#spec-notes');
  const resetBtn = $('#spec-reset');
  const photoBtn = $('#photo-face');
  const photoHint = $('#photo-face-hint');
  const matchRow = $('#photo-match-row'), matchInput = $('#photo-match'), matchOut = $('#photo-match-out');
  const measure = $('#spec-measure');
  const outline = $('#outline-status');
  matchInput.addEventListener('input', () => { matchOut.textContent = Number(matchInput.value).toFixed(2); onPhotoMatch(Number(matchInput.value)); });
  let photoAvailable = false;
  let spec = { ...DEFAULT_SPEC };
  const inputs = {};
  const readouts = {};

  const row = (labelText, el, extra) => {
    const wrap = document.createElement('label');
    wrap.className = 'spec-row';
    const span = document.createElement('span');
    span.textContent = labelText;
    wrap.append(span, el);
    if (extra) wrap.append(extra);
    controls.appendChild(wrap);
  };

  // the body's shape comes first: it is the person, and it changes the hair it starts with
  const figure = document.createElement('select');
  for (const f of FIGURES) figure.add(new Option(FIGURE_LABELS[f], f));
  inputs.figure = figure;
  row('My photo on', figure); // shown with a photo face (showFigure). On the Male body: a woman made from him keeps everything the photo gives (female.js); the Female button is a woman's own model
  figure.addEventListener('input', () => { // runs before the shared listener below, which then reads these too
    if (figure.value !== 'female') return;
    if (SHORT_CUTS.includes(inputs.hair_style.value)) inputs.hair_style.value = 'long';
    inputs.facial_hair.value = 'none';
  });
  // a face to start from, with its own skin and hair; everything can be changed afterwards
  const faces = document.createElement('select');
  for (const [v, l] of [['', 'Classic'], ...[...FACES.male, ...FACES.female].map((f) => [f.id, f.name])]) faces.add(new Option(l, v));
  inputs.ready_face = faces;
  row('Ready face', faces);
  faces.addEventListener('input', () => { // before the shared listener below, like the body's
    for (const [k, v] of Object.entries(startOf(kindNow, faces.value))) inputs[k].value = v;
    if (photoOn) onPhotoFace(false); // the photo's face would cover it
  });
  const shapes = document.createElement('select');
  for (const v of new Set([...BODY_SHAPES.male, ...BODY_SHAPES.female])) shapes.add(new Option(v[0].toUpperCase() + v.slice(1), v));
  inputs.body_shape = shapes;
  row('Build', shapes);
  for (const [key, label] of COLORS) {
    const el = document.createElement('input');
    el.type = 'color';
    inputs[key] = el;
    row(label, el);
    if (key === 'skin_tone') controls.append($('#skin-note'));
  }
  const select = document.createElement('select');
  const HAIR_LABELS = { long: 'Long', longwavy: 'Long, wavy', wavy: 'Medium wavy', quiff: 'Swept up', swept: 'Swept back', cropped: 'Cropped, receding', photo: 'From the photo', topknot: 'Top knot', sidepart: 'Side parting', curlytop: 'Curly top' };
  for (const s of HAIR_STYLES) select.add(new Option(HAIR_LABELS[s] ?? s[0].toUpperCase() + s.slice(1), s));
  inputs.hair_style = select;
  row('Hair style', select);
  const facial = document.createElement('select');
  for (const f of FACIAL_HAIR) facial.add(new Option(FACIAL_LABELS[f], f));
  inputs.facial_hair = facial;
  row('Facial hair', facial);
  for (const [key, r] of Object.entries(SPEC_RANGES)) {
    const el = document.createElement('input');
    el.type = 'range';
    el.min = r.min; el.max = r.max; el.step = r.step;
    const out = document.createElement('output');
    inputs[key] = el;
    readouts[key] = out;
    row(r.label, el, out);
  }
  // the colour cast slider sits right under the skin colour; it works only when the photo had eye whites to read (setCastAvailable)
  const castLabel = inputs.colour_cast.closest('label');
  inputs.skin_tone.closest('label').after(castLabel);
  // the shape sliders live in the Fine-tune box on the realistic body
  const fineBox = $('#fine-tune'), fineRows = $('#fine-tune-rows');
  const fineLabels = FINE_TUNE.map((k) => inputs[k].closest('label'));

  // One part at a time, with a button for each at the top (ui/jump.js)
  const heading = (text) => Object.assign(document.createElement('h3'), { className: 'spec-title', textContent: text });
  const titles = { body: heading('Body'), skin: heading('Skin'), hair: heading('Hair'), face: heading('Face'), clothes: heading('Clothes') }, faceEnd = document.createElement('span');
  const rowsOf = (...keys) => keys.map((k) => inputs[k].closest('label')), dressBtn = Object.assign(document.createElement('button'), { type: 'button', id: 'spec-dress', textContent: 'Clothes and accessories' });
  faceEnd.hidden = true;
  dressBtn.addEventListener('click', () => document.getElementById('dress-toggle').click());
  root.querySelector('[aria-label="Character type"]').before(titles.body);
  const saved = $('#my-avatars'), always = [status, measure, outline, notes, resetBtn];
  controls.append(...rowsOf('figure', 'body_shape', 'height', 'build'), titles.face, ...rowsOf('ready_face'), photoBtn, photoHint, matchRow, faceEnd, fineBox, titles.skin, ...rowsOf('skin_tone', 'colour_cast'), $('#skin-note'), titles.hair, ...rowsOf('hair_style', 'hair_color', 'facial_hair'),
    titles.clothes, dressBtn, ...rowsOf('shirt_color', 'trouser_color'), saved);
  segments(figure);
  const jump = createParts(root, {
    things: () => [...root.children].flatMap((e) => (e === controls ? [...controls.children] : e === jump.bar || always.includes(e) ? [] : [e])),
    starts: () => [...['body', 'face', 'skin', 'hair', 'clothes'].map((k) => [titles[k].textContent, titles[k]]), ['Saved', saved]], label: 'What to change',
    onPick: (part) => onView(['Face', 'Skin', 'Hair'].includes(part) ? 'face' : 'body'),
  });
  root.prepend(jump.bar);
  new MutationObserver(() => { if (!root.hidden) jump.refresh(); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });

  const read = () => {
    const next = { ...spec };
    for (const [k, el] of Object.entries(inputs)) next[k] = el.type === 'range' ? Number(el.value) : el.value;
    return normalizeSpec(next);
  };
  /** Styles that are no longer offered show only while they are worn (hidden, not disabled: they still work). */
  const listed = () => { for (const o of select.options) if (UNLISTED_HAIR.includes(o.value)) o.hidden = o.disabled || o.value !== select.value; };
  function write(s) {
    spec = normalizeSpec(s);
    for (const [k, el] of Object.entries(inputs)) el.value = spec[k];
    listed();
    showFigure();
    for (const [k, out] of Object.entries(readouts)) out.textContent = spec[k].toFixed(2);
  }
  for (const el of Object.values(inputs)) {
    el.addEventListener('input', () => { spec = read(); write(spec); onInput(spec); });
    el.addEventListener('change', () => { spec = read(); onCommit(spec); });
  }

  $('#skin-from-photo').addEventListener('click', () => {
    if (!getPhotoSkin()) return;
    write({ ...spec, skin_tone: getPhotoSkin() });
    onInput(spec); onCommit(spec);
  });

  let kindNow = 'male', photoOn = false, castOn = false, hairMeasured = false, herSwap = null, herStyle = 'ponytail'; // herStyle: what Character > Female starts with
  let figureUsed = false; // once shown it stays, so it does not go away under the finger
  /** Male and Female choose the avatar; this one only says which body carries the face of one's photo. Whoever chose it before keeps it in sight. */
  function showFigure() { figureUsed ||= photoAvailable || figure.value === 'female'; figure.closest('label').hidden = kindNow !== 'male' || !figureUsed; }
  function setKind(kind) {
    const other = kindNow !== kind && kind !== 'styled'; kindNow = kind;
    if (other) { // the face and the build of the other body give way to the matching ones (quietly, as with the hair below)
      const next = faceOnBody(spec, kind);
      if (!BODY_SHAPES[kind].includes(next.body_shape)) next.body_shape = COUNTERPART[next.body_shape] ?? 'standard';
      write(next);
    }
    for (const o of faces.options) o.hidden = o.disabled = !!o.value && !faceOf(kind, o.value);
    for (const o of shapes.options) o.hidden = o.disabled = !BODY_SHAPES[kind]?.includes(o.value);
    for (const [k, b] of Object.entries(kindButtons)) b.setAttribute('aria-pressed', String(k === kind));
    for (const [key, el] of Object.entries(inputs)) {
      el.disabled = !(EDITABLE[kind]?.includes(key) ?? true);
      el.closest('label').hidden = (kind === 'male' || kind === 'female') && el.disabled; // nothing to show for what this body cannot change
    }
    // hair and facial hair choices: the realistic body has fewer styles; the stylised one has no facial hair
    const own = { male: MALE_HAIR_STYLES, female: FEMALE_HAIR_STYLES }[kind];
    if (own) { // in this body's own order: the everyday cuts first
      const chosen = select.value, options = Object.fromEntries([...select.options].map((o) => [o.value, o]));
      select.append(...own.map((v) => options[v])); select.value = chosen;
    }
    for (const o of select.options) o.hidden = o.disabled = o.value === 'photo' ? !(kind === 'male' && hairMeasured) && select.value !== 'photo' : !!own && !own.includes(o.value);
    listed();
    // Character > Female has a few styles of her own: the man's style is put back when he is shown again, unless it was changed meanwhile
    // (quietly: the body being shown is still the other one, and the new one is given the spec when it is shown)
    if (kind === 'male' && herSwap && select.value === herSwap.to) { select.value = herSwap.from; spec = read(); write(spec); }
    herSwap = null;
    if (kind === 'female' && !FEMALE_HAIR_STYLES.includes(select.value)) { herSwap = { from: select.value, to: herStyle }; select.value = herStyle; spec = read(); write(spec); }
    if (kind === 'male' && !MALE_HAIR_STYLES.includes(select.value)) { select.value = 'short'; spec = read(); write(spec); onInput(spec); }
    for (const [i, k] of FINE_TUNE.entries()) {
      const label = fineLabels[i];
      if (kind === 'male') fineRows.append(label); else controls.insertBefore(label, faceEnd);
      label.hidden = kind === 'male' ? false : kind === 'female' || ['jaw_width', 'chin', 'chin_shorten', 'nose_width'].includes(k);
      if (kind !== 'male') inputs[k].disabled = ['jaw_width', 'chin', 'chin_shorten', 'nose_width'].includes(k) || !(EDITABLE[kind]?.includes(k) ?? true);
    }
    inputs.colour_cast.disabled = inputs.colour_cast.disabled || !castOn; // nothing to correct without the whites of the eyes
    fineBox.hidden = kind !== 'male';
    inputs.facial_hair.closest('label').hidden = kind !== 'male';
    if (kind !== 'male') inputs.facial_hair.disabled = true;
    $('#spec-fixed').hidden = kind !== 'male' && kind !== 'female';
    $('#spec-fixed').textContent = kind === 'female' ? 'A ready face, build, skin, hair, height and the face from a photo can be changed. Clothes are under Style.'
      : 'A ready face, build, skin, hair, face shape and height can be changed here. With a photo you also choose whether your face goes on a man\'s or a woman\'s body. Clothes are under Style.';
    dressBtn.hidden = kind !== 'male' && kind !== 'female'; // Dress up fits these two
    jump.refresh();
    renderPhotoBtn(photoOn);
    showFigure();
  }
  for (const [k, b] of Object.entries(kindButtons)) b.addEventListener('click', () => onKind(k));
  resetBtn.addEventListener('click', () => onReset());
  photoBtn.addEventListener('click', () => (photoAvailable ? onPhotoFace(photoBtn.getAttribute('aria-pressed') !== 'true') : document.getElementById('nav-photo').click()));
  function renderPhotoBtn(on) {
    photoOn = on;
    matchRow.hidden = !on;
    photoBtn.setAttribute('aria-pressed', String(on));
    photoBtn.textContent = photoAvailable ? `My face from the photo: ${on ? 'on' : 'off'}` : 'Use my own face: add a photo'; // without a photo the button leads to where one is added
  }

  write(spec);
  setKind('male');
  renderPhotoBtn(false);

  return {
    setKind,
    /** Opens the part a row lies in (ui/open.js). */
    showPart: jump.show,
    /** The part of the avatar one is choosing for, or null: the film camera goes there (living/camera.js). */
    get section() { return root.hidden ? null : { Face: 'face', Skin: 'face', Hair: 'hair' }[jump.part] ?? null; },
    setSpec: write,
    /** The style Character > Female gets when the chosen one is not hers: the closest to the photo (herHair.js, herStyleFromPhoto). Call it before the spec is set. */
    /** The hair she would have if the body became a woman's now. */
    herHair() { const { hair_style } = faceOnBody(spec, 'female'); return FEMALE_HAIR_STYLES.includes(hair_style) ? hair_style : herStyle; },
    setHerStyle(style) { herStyle = FEMALE_HAIR_STYLES.includes(style) ? style : 'ponytail'; },
    /** Shown when the picked skin is too far from the photo to be used as it is. */
    setSkinNote(on) { $('#skin-note').hidden = !on; },
    /** The colour cast slider works only when the whites of the eyes were found in the photo; otherwise it stays disabled with the reason as a tooltip. */
    setCastAvailable(on, reason = '') {
      castOn = on;
      inputs.colour_cast.disabled = !on || kindNow !== 'male';
      castLabel.title = on ? 'How much of the photo\'s colour cast (judged from the whites of the eyes) is taken out. 0.5 = half.' : `Not available: ${reason || 'the whites of the eyes could not be read in the photo.'}`;
      castLabel.dataset.unavailable = String(!on);
    },
    getSpec: () => spec,
    /** Changes some values as if the user had (dress-up looks). A hair style this body does not have is left out. */
    change(patch) {
      const { hair_style: h, ...rest } = patch, known = h && [...select.options].some((o) => o.value === h && !o.disabled);
      write({ ...spec, ...rest, ...(known ? { hair_style: h } : {}) }); onInput(spec); onCommit(spec);
    },
    /** The hair styles to choose from now: [value, label]. */
    /** The ready faces of this body, [[value, name]]; none while the photo's face is on, which would cover them. */
    faceChoices: () => (photoOn ? [] : [...faces.options].filter((o) => !o.disabled).map((o) => [o.value, o.text])),
    hairChoices: () => [...select.options].filter((o) => !o.disabled && !o.hidden).map((o) => [o.value, o.text]),
    /** All this body can show, also those that are only asked for in words. */
    hairStyles: () => [...select.options].filter((o) => !o.disabled).map((o) => [o.value, o.text]),
    setStatus(text, kind = '') { status.textContent = text; status.dataset.kind = kind; },
    setNotes(list) { notes.replaceChildren(...list.map((t) => Object.assign(document.createElement('li'), { textContent: t }))); },
    /** The raw numbers behind the proportions (from the backend), shown small for debugging. */
    setMeasurements(m) {
      hairMeasured = m?.hair?.kind === 'hair';
      for (const o of select.options) if (o.value === 'photo') o.hidden = o.disabled = !(kindNow === 'male' && hairMeasured) && select.value !== 'photo';
      measure.hidden = !m || !Object.keys(m).length;
      if (measure.hidden) return;
      measure.textContent = `Measured: face width/height ${m.face_ratio_raw} (from landmarks; the detector box alone gave ${m.box_ratio}), `
        + `eyes ${m.eye_distance_px}px apart, eyes to mouth ${m.eye_to_mouth_px}px.`;
    },
    /** One visible line: was the face outline used for the head's width and length, or not (and why). null hides it. */
    setOutline(status) {
      outline.hidden = !status;
      if (!status) return;
      outline.textContent = status.text;
      outline.dataset.used = String(status.used);
    },
    getMatch: () => Number(matchInput.value),
    setMatch(v) { matchInput.value = v; matchOut.textContent = Number(v).toFixed(2); },
    showMatch(on) { matchRow.hidden = !on; },
    showReset(on) { resetBtn.hidden = !on; },
    /** `available`: a face texture exists for the linked photo. `on`: the toggle state. `hint`: optional text. */
    setPhotoFace(available, on, hint) {
      photoAvailable = available; showFigure();
      renderPhotoBtn(available && on);
      photoHint.textContent = hint ?? (available ? 'Projects your photo onto the front of the head. Sides and back stay skin and hair colour.'
        : 'Add a photo and the character gets your face.');
    },
  };
}
