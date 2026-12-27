// The share card: a window with a large preview and a few choices, then save, copy or share. The picture is made on this computer and goes
// nowhere until the person sends it. shot.js cuts the avatar out, designs.js draws. docs/SHARE_CARD.md.
import './card.css';
import { COLOURS, DESIGNS, SIZES, drawCard, sizeOf } from './designs.js';
import { loadLight } from '../pets/light/stand.js';
import { POSES, takePetShot, takeShot } from './shot.js';

const KEY = 'avatar-studio-card';
const BOX = `<div class="card-window" role="dialog" aria-modal="true" aria-labelledby="card-title">
  <header><h2 id="card-title">Share card</h2><button type="button" class="card-close" aria-label="Close">×</button></header>
  <div class="card-view"><canvas role="img" aria-label="Your card"></canvas></div>
  <div class="card-choices">
    <div class="card-row" data-of="design" role="group" aria-label="Design"></div>
    <div class="card-fields"><label>Name <input type="text" class="card-name" maxlength="18" autocomplete="off" placeholder="Your name" /></label><label>A short line <input type="text" class="card-line" maxlength="60" autocomplete="off" placeholder="Ready for the weekend" /></label></div>
    <label class="card-pet" hidden><input type="checkbox" /> <span></span></label>
    <h3>Pose</h3><div class="card-row poses" data-of="pose" role="group" aria-label="Pose"></div>
    <div class="card-two"><div><h3>Colour</h3><div class="card-row colours" data-of="colour" role="group" aria-label="Colour"></div></div><div class="card-sizes"><h3>Size</h3><div class="card-row" data-of="size" role="group" aria-label="Size"></div></div></div>
    <p class="hint card-note" hidden>The face on this card was made from your photo. Share it only where you would share the photo.</p>
    <p class="card-say" role="status"></p>
    <div class="card-do"><button type="button" class="primary card-save">Save picture</button><button type="button" class="card-copy">Copy</button><button type="button" class="card-share" hidden>Share…</button></div>
  </div></div>`;

/** What the browser kept, with odd values left out. Pure. */
export function readChoice(kept) {
  const c = { design: 'cover', size: 'post', pose: 'relaxed', colour: COLOURS[0], name: '', line: '', pet: true }, k = kept && typeof kept === 'object' ? kept : {};
  if (DESIGNS.some((d) => d.id === k.design)) c.design = k.design;
  if (Object.hasOwn(SIZES, k.size ?? '')) c.size = k.size;
  if (POSES.some((p) => p.id === k.pose)) c.pose = k.pose;
  if (/^#[0-9a-f]{6}$/i.test(k.colour ?? '')) c.colour = k.colour;
  for (const [f, most] of [['name', 18], ['line', 60]]) if (typeof k[f] === 'string') c[f] = k[f].slice(0, most);
  if (k.pet === false) c.pet = false;
  return c;
}
export const fileName = (name) => `${(name || 'my avatar').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'my-avatar'}-card.png`;

/**
 * @param opener the button that opens it
 * @param allowed() null, or why there can be no card now
 * @param fromPhoto() whether the face comes from a photo; getLook(): what is worn; scene(): the picture behind the avatar, or null; getPet(): our pet (pets/pet.js), or null
 */
export function initCard({ opener, stage, getAvatar, getLook, fromPhoto, scene, getPet = () => null, allowed = () => null, onOpen = () => {}, storage = window.localStorage }) {
  const back = Object.assign(document.createElement('div'), { id: 'share-card', hidden: true, innerHTML: BOX }); document.body.append(back);
  const $ = (s) => back.querySelector(s), canvas = $('canvas'), name = $('.card-name'), line = $('.card-line'), status = $('.card-say'), save = $('.card-save'), copy = $('.card-copy'), share = $('.card-share'), petRow = $('.card-pet'), withPet = petRow.querySelector('input');
  let choice, shots = new Map(), later = 0;
  try { choice = readChoice(JSON.parse(storage.getItem(KEY))); } catch { choice = readChoice(null); }
  const keep = () => { try { storage.setItem(KEY, JSON.stringify(choice)); } catch { /* a private window: not kept */ } };
  const say = (t) => { status.textContent = t; };

  const row = (of, items, make) => $(`[data-of="${of}"]`).replaceChildren(...items.map((it) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.value = it.id; make(b, it); b.addEventListener('click', () => { choice[of] = it.id; changed(); }); return b; }));
  row('design', DESIGNS, (b, d) => { b.textContent = d.label; });
  row('pose', POSES, (b, p) => { b.append(p.label); });
  row('size', Object.entries(SIZES).map(([id, s]) => ({ id, ...s })), (b, s) => { b.textContent = s.label; });
  row('colour', COLOURS.map((id, i) => ({ id, label: ['Wine', 'Night', 'Forest', 'Brass', 'Blue', 'Violet'][i] })), (b, c) => { b.style.setProperty('--c', c.id); b.ariaLabel = c.label; b.title = c.label; });

  function draw() {
    const pose = POSES.find((p) => p.id === choice.pose), part = DESIGNS.find((d) => d.id === choice.design).part, key = `${pose.id} ${part}`;
    if (!shots.has(key)) shots.set(key, takeShot(stage, getAvatar(), { pose, part }));
    const own = choice.pet ? getPet() : null, ownKey = own && `pet ${pose.pet[0]}`; if (own && !shots.has(ownKey)) { const s = takePetShot(stage, own, { pose }); if (s) shots.set(ownKey, s); else loadLight().then(() => { if (!back.hidden) changed(); }, () => {}); }
    drawCard(canvas, choice.design, choice.size, { shot: shots.get(key), pet: own && shots.get(ownKey), name: choice.name.trim(), line: choice.line.trim(), colour: choice.colour, look: getLook(), scene: scene() });
  }
  function changed() {
    for (const of of ['design', 'pose', 'size', 'colour']) for (const b of $(`[data-of="${of}"]`).children) b.setAttribute('aria-pressed', String(b.dataset.value === choice[of]));
    const { width, height } = sizeOf(choice.design, choice.size); canvas.style.aspectRatio = `${width} / ${height}`; canvas.style.setProperty('--shape', width / height); $('.card-view').dataset.design = choice.design;
    $('.card-sizes').hidden = choice.design === 'sticker'; line.disabled = choice.design === 'sticker';
    keep(); say('');
    try { draw(); } catch (e) { console.error(e); say('The card could not be drawn.'); }
  }
  for (const [box, k] of [[name, 'name'], [line, 'line']]) { box.value = choice[k]; box.addEventListener('input', () => { choice[k] = box.value; clearTimeout(later); later = setTimeout(changed, 90); }); }

  withPet.checked = choice.pet; withPet.addEventListener('change', () => { choice.pet = withPet.checked; changed(); });

  const file = () => new Promise((resolve, reject) => { clearTimeout(later); draw(); canvas.toBlob((b) => (b ? resolve(new File([b], fileName(choice.name), { type: 'image/png' })) : reject(new Error('no picture'))), 'image/png'); });
  const busy = async (work) => { const from = document.activeElement; save.disabled = copy.disabled = share.disabled = true; try { await work(); } catch (e) { if (e.name !== 'AbortError') { console.error(e); say('That did not work. Try Save picture.'); } } finally { save.disabled = copy.disabled = share.disabled = false; if (!back.hidden && document.activeElement === document.body) from?.focus(); } /* a button switched off loses the focus */ };
  save.addEventListener('click', () => busy(async () => { const f = await file(), url = URL.createObjectURL(f); Object.assign(document.createElement('a'), { href: url, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); say(`Saved as ${f.name} in your downloads.`); }));
  copy.addEventListener('click', () => busy(async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': file() })]); say('Copied. Paste it into a chat or a document.'); }));
  share.addEventListener('click', () => busy(async () => { await navigator.share({ files: [await file()], title: choice.name || 'My avatar' }); }));
  copy.hidden = !(navigator.clipboard?.write && globalThis.ClipboardItem);
  try { share.hidden = !navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch { share.hidden = true; }

  const note = Object.assign(document.createElement('p'), { id: 'card-no', hidden: true }); note.setAttribute('role', 'status'); document.body.append(note);
  let gone = 0;
  function refuse(why) { note.hidden = false; note.textContent = why; clearTimeout(gone); gone = setTimeout(() => { note.hidden = true; }, 3500); }
  function open() {
    const no = allowed(); if (no) { refuse(no); return no; }
    onOpen(); shots = new Map(); back.hidden = false; $('.card-note').hidden = !fromPhoto(); const own = getPet(); petRow.hidden = !own; petRow.lastElementChild.textContent = own ? `With ${own.name}` : ''; changed(); $('.card-close').focus(); return null;
  }
  function close() { back.hidden = true; shots = new Map(); canvas.width = canvas.height = 1; opener.focus(); }
  opener.addEventListener('click', open); $('.card-close').addEventListener('click', close);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', (e) => {
    if (back.hidden) return;
    e.stopPropagation(); // the stage's keys (undo) are not for this window
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const all = [...back.querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent), first = all[0], last = all.at(-1); // stays inside the window
    if (!back.contains(document.activeElement)) { e.preventDefault(); first.focus(); } else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, true);
  return { open, close, get isOpen() { return !back.hidden; } };
}
