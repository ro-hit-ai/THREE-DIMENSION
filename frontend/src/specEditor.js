// Character panel: realistic / stylised / mannequin switch and the spec editor (colour pickers, sliders, hair style).
import { HAIR_STYLES, SPEC_RANGES, DEFAULT_SPEC, normalizeSpec } from './avatar/spec.js';

// Which controls do something on each body.
export const EDITABLE = { male: ['skin_tone', 'height'], mannequin: [] }; // not listed (styled) = all

const COLORS = [
  ['skin_tone', 'Skin'], ['hair_color', 'Hair'], ['shirt_color', 'T-shirt'], ['trouser_color', 'Trousers'],
];

export function initSpecEditor(root, { onKind, onInput, onCommit, onReset, onPhotoFace, onPhotoMatch = () => {}, getPhotoSkin = () => null }) {
  const $ = (s) => root.querySelector(s);
  const controls = $('#spec-controls');
  const kindButtons = { male: $('#kind-male'), styled: $('#kind-styled'), mannequin: $('#kind-mannequin') };
  const status = $('#spec-status');
  const notes = $('#spec-notes');
  const resetBtn = $('#spec-reset');
  const photoBtn = $('#photo-face');
  const photoHint = $('#photo-face-hint');
  const matchRow = $('#photo-match-row'), matchInput = $('#photo-match'), matchOut = $('#photo-match-out');
  const measure = $('#spec-measure');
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

  for (const [key, label] of COLORS) {
    const el = document.createElement('input');
    el.type = 'color';
    inputs[key] = el;
    row(label, el);
    if (key === 'skin_tone') controls.append($('#skin-note'));
  }
  const select = document.createElement('select');
  for (const s of HAIR_STYLES) select.add(new Option(s[0].toUpperCase() + s.slice(1), s));
  inputs.hair_style = select;
  row('Hair style', select);
  for (const [key, r] of Object.entries(SPEC_RANGES)) {
    const el = document.createElement('input');
    el.type = 'range';
    el.min = r.min; el.max = r.max; el.step = r.step;
    const out = document.createElement('output');
    inputs[key] = el;
    readouts[key] = out;
    row(r.label, el, out);
  }

  const read = () => {
    const next = { ...spec };
    for (const [k, el] of Object.entries(inputs)) next[k] = el.type === 'range' ? Number(el.value) : el.value;
    return normalizeSpec(next);
  };
  function write(s) {
    spec = normalizeSpec(s);
    for (const [k, el] of Object.entries(inputs)) el.value = spec[k];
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

  function setKind(kind) {
    for (const [k, b] of Object.entries(kindButtons)) b.setAttribute('aria-pressed', String(k === kind));
    for (const [key, el] of Object.entries(inputs)) {
      el.disabled = !(EDITABLE[kind]?.includes(key) ?? true);
      el.closest('label').hidden = kind === 'male' && el.disabled; // nothing to show for what this body cannot change
    }
    controls.dataset.disabled = String(kind === 'mannequin');
    $('#spec-fixed').hidden = kind !== 'male';
  }
  for (const [k, b] of Object.entries(kindButtons)) b.addEventListener('click', () => onKind(k));
  resetBtn.addEventListener('click', () => onReset());
  photoBtn.addEventListener('click', () => onPhotoFace(photoBtn.getAttribute('aria-pressed') !== 'true'));
  const renderPhotoBtn = (on) => {
    photoBtn.setAttribute('aria-pressed', String(on));
    photoBtn.textContent = `Photo face: ${on ? 'on' : 'off'}`;
    photoBtn.disabled = !photoAvailable;
  };

  write(spec);
  setKind('male');
  renderPhotoBtn(false);

  return {
    setKind,
    setSpec: write,
    /** Shown when the picked skin is too far from the photo to be used as it is. */
    setSkinNote(on) { $('#skin-note').hidden = !on; },
    getSpec: () => spec,
    setStatus(text, kind = '') { status.textContent = text; status.dataset.kind = kind; },
    setNotes(list) { notes.replaceChildren(...list.map((t) => Object.assign(document.createElement('li'), { textContent: t }))); },
    /** The raw numbers behind the proportions (from the backend), shown small for debugging. */
    setMeasurements(m) {
      measure.hidden = !m || !Object.keys(m).length;
      if (measure.hidden) return;
      measure.textContent = `Measured: face width/height ${m.face_ratio_raw} (from landmarks; the detector box alone gave ${m.box_ratio}), `
        + `eyes ${m.eye_distance_px}px apart, eyes to mouth ${m.eye_to_mouth_px}px.`;
    },
    getMatch: () => Number(matchInput.value),
    setMatch(v) { matchInput.value = v; matchOut.textContent = Number(v).toFixed(2); },
    showMatch(on) { matchRow.hidden = !on; },
    showReset(on) { resetBtn.hidden = !on; },
    /** `available`: a face texture exists for the linked photo. `on`: the toggle state. `hint`: optional text. */
    setPhotoFace(available, on, hint) {
      photoAvailable = available;
      renderPhotoBtn(available && on);
      matchRow.hidden = !(available && on);
      photoHint.textContent = hint ?? (available ? 'Projects your photo onto the front of the head. Sides and back stay skin and hair colour.'
        : 'Build an avatar from a photo to use your face on the character.');
    },
  };
}
