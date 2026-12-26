// Building the avatar on one's card by hand, without a photo (the last part of the profile, docs/DATING_PROFILES.md). Every change is a new look for look.js.
import { iconWords } from '../ui/icons.js';
import { WARDROBE, DEFAULT_LOOK, LOOKS } from '../avatar/wardrobe.js';
import { CLOTH, HAIR, SKIN } from '../living/choices.js';
import { FACES, startOf } from '../avatar/faces.js';
import { BODY_SHAPES } from '../avatar/spec.js';
import { LOOK_KINDS, hairFor, withKind } from './look.js';

const BEARDS = [['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['beard', 'Full beard']];
const hairName = (h) => (h === 'longwavy' ? 'Long, wavy' : h[0].toUpperCase() + h.slice(1));
/** What is worn, without what is not for a card (look.js lookFromStage). */
function wearOf(look) { const { print, backdrop, ...wear } = { ...DEFAULT_LOOK, ...look }; for (const k of Object.keys(wear)) if (wear[k] === null) delete wear[k]; return wear; }
export const OUTFITS = LOOKS.map((l) => ({ name: l.name === 'Me' ? 'Plain clothes' : l.name, wear: wearOf(l.look) }));
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
export const outfitOf = (look) => OUTFITS.findIndex((o) => same(o.wear, wearOf(look.wear ?? {})));

const put = (look, wear) => ({ ...look, wear: { ...look.wear, ...wear } });
/** The changes: each takes a look and gives another. */
export const change = {
  body: (look, kind) => { const out = withKind(look, kind); if (kind === 'female') out.facial_hair = 'none'; return out; },
  face: (look, id) => ({ ...look, ready_face: id, ...startOf(look.kind, id) }), // with its own skin and hair, to go on from
  shape: (look, s) => ({ ...look, body_shape: s }),
  skin: (look, c) => ({ ...look, skin_tone: c }),
  hair: (look, h) => ({ ...look, hair_style: h }),
  hairColour: (look, c) => ({ ...look, hair_color: c }),
  beard: (look, b) => ({ ...look, facial_hair: b }),
  outfit: (look, i) => (OUTFITS[i] ? { ...look, wear: { ...OUTFITS[i].wear } } : look),
  over: (look, v) => put(look, { layer: v }),
  top: (look, c) => ({ ...put(look, look.wear?.layer && look.wear.layer !== 'none' ? { layerColor: c } : { topColor: c }), shirt_color: c }), // what is seen: the jacket, or the shirt
  bottom: (look, c) => ({ ...put(look, { bottomColor: c }), trouser_color: c }),
};
const topOf = (look) => (look.wear?.layer && look.wear.layer !== 'none' ? look.wear.layerColor : look.wear?.topColor);
/** Another person to start from: the body stays. */
export function anyLook(look, rand = Math.random) {
  const one = (list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
  let out = change.outfit(look, OUTFITS.indexOf(one(OUTFITS)));
  if (FACES[look.kind]) out = change.shape(change.face(out, one(FACES[look.kind]).id), one(BODY_SHAPES[look.kind]));
  out = change.hair(out, one(hairFor(look.kind).filter((h) => h !== 'bald')));
  out = change.hairColour(change.skin(out, one(SKIN)[0]), one(HAIR.slice(0, 6))[0]);
  return look.kind === 'female' ? out : change.beard(out, one(BEARDS)[0]);
}

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }

/** The controls. look () -> the look now; set (look): keeps and draws another. */
export function buildControls({ look, set }) {
  const box = el('div', { className: 'dating-build' });
  const go = (act, v) => { set(change[act](look(), v)); draw(); };
  const field = (label, control) => el('label', { className: 'dating-field' }, el('span', { textContent: label }), control);
  const list = (label, choices, now, act) => { const s = el('select', {}, ...choices.map(([v, l]) => el('option', { value: v, textContent: l }))); s.value = now; s.addEventListener('change', () => go(act, s.value)); s.dataset.act = act; return field(label, s); };
  const colours = (label, choices, now, act) => {
    const row = el('div', { className: 'swatches', role: 'group' }, ...choices.map(([c, name]) => {
      const b = el('button', { type: 'button', title: name }); b.style.background = c; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', String((now ?? '').toLowerCase() === c));
      b.dataset.act = `${act} ${c}`; b.addEventListener('click', () => go(act, c)); return b;
    }));
    row.setAttribute('aria-label', label);
    return el('div', { className: 'dating-field' }, el('span', { textContent: label }), row);
  };
  function draw() {
    const l = look(), had = box.contains(document.activeElement) ? document.activeElement : null, act = had?.dataset.act; // the focus stays where it was
    const kinds = el('div', { className: 'dating-chips', role: 'radiogroup' });
    kinds.setAttribute('aria-label', 'Body of the avatar on your card');
    for (const [id, label] of LOOK_KINDS) {
      const r = el('input', { type: 'radio', name: 'dating-look-kind', value: id, checked: l.kind === id }); r.dataset.act = `body ${id}`;
      r.addEventListener('change', () => { if (r.checked) go('body', id); });
      kinds.append(el('label', { className: 'dating-chip' }, r, el('span', { textContent: label })));
    }
    const any = iconWords(el('button', { type: 'button' }), '[shuffle] Suggest a look'); any.dataset.act = 'any';
    any.addEventListener('click', () => { set(anyLook(look())); draw(); });
    const outfit = outfitOf(l), clothes = l.kind !== 'styled';
    box.replaceChildren(...[kinds, el('div', { className: 'row' }, any),
      clothes ? list('Face', [['', 'Classic'], ...FACES[l.kind].map((f) => [f.id, f.name])], l.ready_face ?? '', 'face') : null,
      clothes ? list('Build', BODY_SHAPES[l.kind].map((s) => [s, s[0].toUpperCase() + s.slice(1)]), l.body_shape ?? 'standard', 'shape') : null,
      colours('Skin', SKIN, l.skin_tone, 'skin'),
      list('Hair', hairFor(l.kind).map((h) => [h, hairName(h)]), l.hair_style, 'hair'),
      l.hair_style === 'bald' ? null : colours('Hair colour', HAIR, l.hair_color, 'hairColour'),
      l.kind === 'female' ? null : list('Beard', BEARDS, l.facial_hair ?? 'none', 'beard'),
      clothes ? list('Outfit', [...(outfit < 0 ? [['-1', 'Your own mix']] : []), ...OUTFITS.map((o, i) => [String(i), o.name])], String(outfit), 'outfit') : null,
      clothes ? list('Over the shirt', WARDROBE.layer.map(([v, n]) => [v, v === 'none' ? 'Just the shirt' : n]), l.wear?.layer ?? 'none', 'over') : null,
      colours(clothes && l.wear?.layer && l.wear.layer !== 'none' ? 'Colour of it' : 'Shirt colour', CLOTH, clothes ? topOf(l) : l.shirt_color, 'top'),
      colours(l.wear?.bottom && l.wear.bottom !== 'trousers' ? 'Skirt colour' : 'Trouser colour', CLOTH, clothes ? l.wear?.bottomColor : l.trouser_color, 'bottom')].filter(Boolean));
    if (act) box.querySelector(`[data-act='${act}']`)?.focus({ preventScroll: true });
  }
  draw();
  return { box, draw };
}
