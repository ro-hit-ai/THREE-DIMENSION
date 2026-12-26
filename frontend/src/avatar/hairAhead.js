// Hair takes a second to build, three on a phone, and the page stood still meanwhile. The hair the page starts with is built in a thread of its own (hair.worker.js)
// while the body's files are still coming. The numbers are the same either way: whatever is not ready is built here and now.
import { PROCEDURAL_STYLES, buildHair } from './hairStyles.js';
import { CURLS, HER_CURLS, LOCKS, buildCurls } from './curls.js';
import { HER_HAIR, HIS_HAIR, buildHerHair } from './herHair.js';
import { FEMALE_HAIR_STYLES } from './spec.js';

/** Which builder makes a style on the man's body (maleRig.js), for a man or a woman. */
export function kindOf(style, figure = 'male') {
  const locks = style in LOCKS && figure === 'male', coiled = locks || style in CURLS;
  return { coiled, combed: !coiled && style in (figure === 'male' ? HIS_HAIR : HER_HAIR) };
}
const before = new Map();
/** Hair that was built once on this page, for the next person with the same cut: the points are a copy of its own, for they are moved. */
export function sharedHair(key, make) {
  const h = before.get(key) ?? make(); before.set(key, h);
  return { ...h, positions: h.positions.slice() };
}
export const buildFor = (style, figure = 'male') => sharedHair(`${figure} ${style}`, () => buildNow(style, figure));
function buildNow(style, figure) {
  const { coiled, combed } = kindOf(style, figure);
  return combed ? buildHerHair(style, { figure }) : coiled ? buildCurls(style) : buildHair(style, { figure });
}

/** Hair as it is built for the woman's body (femaleRig.js). */
export const herOwn = (name) => sharedHair(`her own ${name}`, () => { const cut = HER_CURLS[name] ?? name; return name in HER_HAIR ? buildHerHair(name) : cut in CURLS ? buildCurls(cut) : buildHair(name, { figure: 'her' }); });

/** One thread, one head of hair: what it built, or null when it could not. */
function inThread(start, job, most) {
  return new Promise((done) => {
    let worker = null, late = null;
    const end = (hair = null) => { clearTimeout(late); worker?.terminate(); done(hair); };
    try {
      worker = start(); late = setTimeout(end, most);
      worker.onmessage = ({ data }) => end(data);
      worker.onerror = () => end(); // built in the page instead
      worker.postMessage(job);
    } catch { end(); }
  });
}
/** Her hair, before she is asked for: then the page does not stand still for it. Resolves when it is there or will not come. */
export function startHerHair(name, start, most = 10000) {
  if (!FEMALE_HAIR_STYLES.includes(name) || name === 'ponytail' || before.has(`her own ${name}`)) return Promise.resolve();
  return inThread(start, { style: name, own: true }, most).then((hair) => { if (hair && !before.has(`her own ${name}`)) before.set(`her own ${name}`, hair); });
}

/** The hair of somebody else, before their body is built (rooms/remote.js): built beside the page, then kept for everybody with the same cut. */
export function startTheirHair(kind, style, start, most = 10000) {
  if (kind === 'female') return startHerHair(style, start, most);
  const key = `male ${style}`; if (kind !== 'male' || before.has(key) || style === 'photo' || !(PROCEDURAL_STYLES.includes(style) || kindOf(style).coiled || kindOf(style).combed)) return Promise.resolve();
  return inThread(start, { style, figure: 'male' }, most).then((hair) => { if (hair && !before.has(key)) before.set(key, hair); });
}

let made = null, coming = Promise.resolve(); // made: { style, figure, hair }, one at most
/** Starts building. A photo's hair is not known here yet. @param start () -> Worker @param most milliseconds: a thread that never answers must not keep the avatar away */
export function startHair(style, figure, start, most = 10000) {
  if (!PROCEDURAL_STYLES.includes(style) || style === 'photo') return coming;
  coming = inThread(start, { style, figure }, most).then((hair) => { if (hair) made = { style, figure, hair }; });
  return coming;
}
/** When the hair that was started is there, or will not come. */
export const hairReady = () => coming;
/** The arrays of a style: the ones built ahead, given out once (whoever gets them moves their points), or built now. */
export function hairFor(style, figure = 'male') {
  const got = made; made = null; // hair of another kind is not wanted any more
  return got?.style === style && got.figure === figure ? got.hair : buildFor(style, figure);
}
