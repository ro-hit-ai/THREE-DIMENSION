// The photos of a match, step by step (docs/DATING_PHOTOS.md): the part of the chat where both pictures get clearer, only when both ask for it. The
// backend makes the pictures; nothing clearer than the step both reached ever comes here.
import { askPhotoStep, getPhotoPreview, getTheirPhoto } from '../api.js';

export const STEP_NAMES = ['Avatars only', 'A first hint', 'Clearer', 'The photo'];
const WHAT = ['', 'only soft colours', 'the outline of your head and hair, still very blurred', 'your photo, and your photo face on your avatar when you hang out'];

/** What to say and offer. photos: what the backend gives ({ step, mine, steps, my_photo, their_photo }). No DOM, so the tests run it. */
export function photoOffer(photos, name) {
  const { step, mine, steps, my_photo, their_photo } = photos;
  if (!my_photo) return { text: 'To show your photos step by step, both of you need an avatar made from a photo; everything else works without one. Build yours in Photo, then link it in My profile, step 6.', act: 'link' };
  if (!their_photo) return { text: `${name} has no avatar made from a photo yet, so there is nothing to show step by step.`, act: null };
  if (mine > step) return { text: `You said yes to \u201c${STEP_NAMES[mine]}\u201d. ${name} finds out only by saying yes too.`, act: 'wait', next: mine };
  if (step < steps) return { text: step ? `You both see: ${STEP_NAMES[step].toLowerCase()}.` : 'You know each other\u2019s avatars. Your photos appear step by step, each step only when you both say yes.', act: 'ask', next: step + 1, what: WHAT[step + 1] };
  return { text: 'You both see the photo. When you hang out, your avatars wear your photo faces, and you can go on to video when you both want it.', act: null };
}

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
}

/**
 * @param c the match; me () -> { id, key }; photos: its state now
 * @param button, twice: the panel's own; once (act): one thing at a time; say (text, kind); suggest (text) puts words in the message line; go (tab)
 * @param onStep (photos) after our own yes or going back
 */
export function createPhotos({ c, photos, me, button, twice, once, say, suggest, go, onStep = () => {} }) {
  const box = el('details', { className: 'dating-photos' }), urls = [];
  let now = photos, shown = null, open = photos.step > 0, gone = false;
  box.open = open;
  const blobUrl = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
  const frame = (label, blob) => el('figure', {}, blob ? el('img', { src: blobUrl(blob), alt: label }) : el('span', { className: 'dating-nophoto', textContent: '?' }), el('figcaption', { textContent: label }));
  const problem = (r) => say(r.body?.error?.message ?? 'The app is not answering. Please try again in a moment.', 'error');

  async function set(step) {
    const r = await askPhotoStep(me(), c.id, step);
    if (!r.ok) { problem(r); return; }
    const up = r.body.step > now.step;
    now = r.body; onStep(now); draw();
    if (up) say(`${c.display_name} said yes too! ${STEP_NAMES[now.step]}: look.`, 'good'); else say('');
  }
  async function preview(step) {
    const r = await getPhotoPreview(me(), c.id, step);
    if (gone) return;
    if (!r.ok) { problem(r); return; }
    ask.replaceChildren(frame(`This is what ${c.display_name} will see of you`, r.blob),
      el('div', { className: 'row dating-choose' }, button('Not yet', draw), button(`Yes, if ${c.display_name} says yes too`, () => once(() => set(step)), 'primary')));
  }
  const ask = el('div', { className: 'dating-photo-ask' }), pair = el('div', { className: 'dating-photo-pair' });

  async function pictures() {
    const key = `${now.step}`;
    if (key === shown) return;
    shown = key;
    if (!now.step) { pair.hidden = true; pair.replaceChildren(); return; }
    const [theirs, mine] = await Promise.all([getTheirPhoto(me(), c.id), getPhotoPreview(me(), c.id, now.step)]);
    if (gone || key !== shown) return;
    if (!theirs.ok || !mine.ok) shown = null; // looked for again with the next change
    pair.replaceChildren(frame(c.display_name, theirs.ok ? theirs.blob : null), frame('You, as they see you', mine.ok ? mine.blob : null));
    pair.hidden = false;
  }
  function draw() {
    const o = photoOffer(now, c.display_name);
    const dots = el('span', { className: 'dating-dots' }, ...Array.from({ length: now.steps }, (_, i) => el('i', { className: i < now.step ? 'on' : '' }))); dots.setAttribute('aria-hidden', 'true');
    const kids = [el('p', { className: 'hint', textContent: o.text })];
    if (o.act === 'ask') kids.push(button(`Next: ${STEP_NAMES[o.next].toLowerCase()}`, () => once(() => preview(o.next)), 'primary'), el('p', { className: 'hint', textContent: `${c.display_name} would see ${o.what}. First you see it yourself.` }));
    if (o.act === 'wait') kids.push(el('div', { className: 'row' }, button(`Ask ${c.display_name}`, () => suggest('I would like to see a little more of you. Shall we both show the next step of our photos?')), button('Take it back', () => once(() => set(now.step)))));
    if (o.act === 'link') kids.push(button('Open My profile', () => go('profile')));
    if (now.step) kids.push(el('div', { className: 'row' }, twice('Hide our photos again', 'Press again: hidden for both', () => set(0))));
    ask.replaceChildren(...kids);
    box.replaceChildren(el('summary', {}, 'Photos, step by step ', dots, el('span', { className: 'sr', textContent: ` step ${now.step} of ${now.steps}` })), pair, ask);
    pictures();
  }
  draw();
  return {
    box,
    /** What the last look said. Redrawn only when something changed, so a preview stays. */
    update(photos) {
      if (JSON.stringify(photos) === JSON.stringify(now)) return;
      const up = photos.step > now.step, down = photos.step < now.step;
      now = photos; draw();
      if (up) { box.open = true; say(`${c.display_name} said yes too! ${STEP_NAMES[now.step]}: look.`, 'good'); }
      if (down) say('Your photos are hidden again.');
    },
    /** The chat is closed: the pictures leave the memory. */
    close() { gone = true; for (const u of urls) URL.revokeObjectURL(u); },
  };
}
