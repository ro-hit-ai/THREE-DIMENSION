// First of all (main.js imports it before anything else): asks for the files of the body the page starts with (loadMaleBody, loadFemaleBody), so they
// come while the page is still being set up. Not in index.html: there they took the line from the script, and on a phone the buttons came a second later.
import { startHair } from './avatar/hairAhead.js';
import { loadTailored } from './avatar/tailored.js';
import { standardSpec } from './avatar/faces.js';
import { DEFAULT_SPEC } from './avatar/spec.js';
import { keptBody, keptFigure, keptHair, startLook, startsFresh } from './dressUp.js';

const FACE = [['/models/face-model/face-model.json', 'fetch'], ['/models/face-model/face-model.bin', 'fetch']];
export const FIRST = { male: [
  ['/models/male08/male08.glb', 'fetch'], ['/models/male08/head.webp', 'image'], ['/models/male08/body.webp', 'image'], ['/models/male08/hair.webp', 'image'],
  ['/models/male08/skin-mask.png', 'image'], ...FACE,
], female: [
  ['/models/female01/female01.glb', 'fetch'], ['/models/female01/head.webp', 'image'], ['/models/female01/body.webp', 'image'], ['/models/female01/hair.webp', 'image'],
  ['/models/female01/skin-mask.png', 'image'], ['/models/female01/face-map.bin', 'fetch'], ...FACE,
] };
if (typeof document !== 'undefined') {
  const own = keptBody(localStorage), kind = own?.kind ?? 'male';
  for (const [href, as] of FIRST[kind]) document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as, crossOrigin: 'anonymous', href })); // crossOrigin: as three.js asks for them, or they would be fetched twice
  const { hair_style, figure } = { ...(!own && startsFresh(localStorage) ? standardSpec(kind) : DEFAULT_SPEC), ...keptHair(localStorage), ...keptFigure(localStorage), ...own?.spec }; // as main.js starts
  if (startLook(localStorage, kind).layer) loadTailored(`${startLook(localStorage, kind).layer}-${kind === 'female' ? 'her' : 'him'}`).catch(() => {}); // the coat somebody new starts in; asked for again when it is put on
  if (kind === 'male') startHair(hair_style, figure, () => new Worker(new URL('./avatar/hair.worker.js', import.meta.url), { type: 'module' }));
}

/** The picture of the avatar that is there from the start (index.html, #still) goes when the real one is drawn, or when something else is shown. */
export function dropStill(doc = document) {
  const still = doc.getElementById('still');
  if (!still || still.classList.contains('gone')) return;
  still.classList.add('gone'); setTimeout(() => still.remove(), 500);
}
