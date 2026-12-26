// The avatar on someone's dating card (docs/DATING_PROFILES.md): body, colours, hair style and clothes, as backend/app/dating_look.py keeps them.
// No DOM and no 3D here, so the tests run it; portrait.js draws it.
import { DEFAULT_SPEC, FEMALE_HAIR, FEMALE_HAIR_STYLES, MALE_HAIR_STYLES, normalizeSpec } from '../avatar/spec.js';
import { COUNTERPART } from '../avatar/build.js';
import { faceOf, faceOnBody } from '../avatar/faces.js';
import { normalizeLook } from '../avatar/wardrobe.js';

export const LOOK_KINDS = [['female', 'Woman'], ['male', 'Man']];
/** What a card may hold: also the cartoon figure of an older card, which cannot be picked any more. */
const KNOWN_KINDS = ['female', 'male', 'styled'];
const STYLES = { male: MALE_HAIR_STYLES, female: FEMALE_HAIR_STYLES, styled: MALE_HAIR_STYLES };
/** The hair styles a body can show, without the one built from the photo: that one is not kept. */
export const hairFor = (kind) => STYLES[kind].filter((h) => h !== 'photo');
const SPEC = ['ready_face', 'body_shape', 'skin_tone', 'hair_color', 'hair_style', 'facial_hair', 'build', 'height', 'shirt_color', 'trouser_color'];

/** The same look on another body: a hair style or a standard hair colour that is not hers or his is changed for one that is. */
export function withKind(look, kind) {
  const out = kind === look.kind ? { ...look } : { ...faceOnBody(look, kind), kind };
  if (out.ready_face && !faceOf(kind, out.ready_face)) out.ready_face = '';
  if (kind !== look.kind && COUNTERPART[out.body_shape]) out.body_shape = COUNTERPART[out.body_shape];
  if (!hairFor(kind).includes(out.hair_style)) out.hair_style = kind === 'female' ? 'ponytail' : 'short';
  if (kind === 'female' && look.hair_color === DEFAULT_SPEC.hair_color) out.hair_color = FEMALE_HAIR;
  if (kind !== 'female' && look.hair_color === FEMALE_HAIR) out.hair_color = DEFAULT_SPEC.hair_color;
  return out;
}
/** now: { kind, spec, look } of the avatar on the stage. gender: what they said they are; it picks the body, and they can change it. */
export function lookFromStage({ kind, spec, look }, gender = '') {
  const s = normalizeSpec(spec), { print, backdrop, ...wear } = normalizeLook(look); // words on the chest and the place are not for the card
  for (const k of Object.keys(wear)) if (wear[k] === null) delete wear[k];
  const on = LOOK_KINDS.some(([k]) => k === kind) ? kind : 'male';
  const body = { woman: 'female', man: 'male' }[gender] ?? on;
  return withKind({ kind: on, ...Object.fromEntries(SPEC.map((k) => [k, s[k]])), wear }, body);
}
/** Whether two looks show the same avatar. */
export const sameLook = (a, b) => JSON.stringify(lookToAvatar(a)) === JSON.stringify(lookToAvatar(b));
/** What an avatar takes: { kind, spec, wear }, every part checked, for it comes from someone else. null: no avatar on the card. */
export function lookToAvatar(look) {
  if (!look || typeof look !== 'object' || !KNOWN_KINDS.includes(look.kind)) return null;
  const spec = normalizeSpec(Object.fromEntries(SPEC.map((k) => [k, look[k]])));
  if (!hairFor(look.kind).includes(spec.hair_style)) spec.hair_style = look.kind === 'female' ? 'ponytail' : 'short';
  return { kind: look.kind, spec, wear: { ...normalizeLook(look.wear), print: '', backdrop: 'studio' } };
}
