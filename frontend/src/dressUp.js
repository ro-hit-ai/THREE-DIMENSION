// The Style panel ("dress" in the code): ready-made looks, hair, clothes, accessories, jewellery and backdrops. The look is kept in this browser.
import { createParts } from './ui/jump.js';
import { hairPicture, outfitPicture, picture, wearPicture } from './ui/pictures.js';
import { icon, label as withIcon } from './ui/icons.js';
import { standardSpec } from './avatar/faces.js';
import { FIGURES, MALE_HAIR_STYLES, normalizeSpec } from './avatar/spec.js';
import { DEFAULT_LOOK, LOOKS, LOOK_GROUPS, PRINT_LENGTH, START_LOOKS, WARDROBE, fromMirror, normalizeLook, surpriseLook } from './avatar/wardrobe.js';

const KEY = 'avatar-studio-look', SAVED = 'avatar-studio-looks', MOST_SAVED = 12;
export const HAIR_COLOURS = ['#17110e', '#2b1f1a', '#5a3825', '#a0522d', '#c99a5b', '#e8d3a0', '#b9bcc2', '#d6303a', '#ff4fa3', '#8b3ff2', '#2f7de0', '#18b59b', '#4cc46a'];

/** Colours for clothes, one press each; any other from the colour box beside them. */
export const CLOTH_COLOURS = ['#f4f1ea', '#17181c', '#6f7378', '#20283a', '#3b5675', '#2f4a40', '#6b7a52', '#b08d4f', '#a65a3a', '#6a1f2c', '#8a5a63', '#4b3a5a', '#6b4a2f', '#d8c9ae'];

const KINDS = ['male', 'female'], HAIR = 'avatar-studio-hair';
/** The hair chosen for an avatar without a photo is kept like the clothes. The photo's own hair is not: it belongs to that photo. */
export function keepHair(storage, { hair_style, hair_color }) { if (hair_style !== 'photo') keep(storage, HAIR, { hair_style, hair_color }); }
export function keptHair(storage) {
  const h = kept(storage, HAIR, null), out = {};
  if (MALE_HAIR_STYLES.includes(h?.hair_style) && h.hair_style !== 'photo') out.hair_style = h.hair_style;
  if (/^#[0-9a-f]{6}$/i.test(h?.hair_color ?? '')) out.hair_color = h.hair_color;
  return out;
}

const FIGURE = 'avatar-studio-figure';
/** The body's shape (a man or a woman) is the person's choice, not the photo's: the browser keeps it, and a new photo or "Reset to photo" keeps it too. */
export function keepFigure(storage, { figure }) { if (FIGURES.includes(figure)) keep(storage, FIGURE, figure); }
export function keptFigure(storage) { const f = kept(storage, FIGURE, null); return FIGURES.includes(f) ? { figure: f } : {}; }

const BODY = 'avatar-studio-body', TONES = ['skin_tone', 'hair_color', 'shirt_color', 'trouser_color'], PARTS = ['ready_face', 'body_shape', 'hair_style', 'facial_hair', 'build', 'height'];
/** The body somebody chose, a man or a woman with its colours, hair and build, so that the page starts with it again. Never for an avatar from a photo: that belongs to the photo. */
export function keepBody(storage, { kind, spec }) {
  if (!KINDS.includes(kind) || spec.hair_style === 'photo') return;
  const own = Object.fromEntries([...TONES, ...PARTS].map((k) => [k, spec[k]])), usual = standardSpec(kind);
  keep(storage, BODY, { kind, spec: own, first: Object.keys(own).every((k) => own[k] === usual[k]) }); // first: the first picture shows just this one (index.html)
}
/** { kind, spec }, every part checked, or null when nobody chose one. */
export function keptBody(storage) {
  const b = kept(storage, BODY, null); if (!KINDS.includes(b?.kind)) return null;
  const s = normalizeSpec(b.spec ?? {}); return { kind: b.kind, spec: Object.fromEntries([...TONES, ...PARTS].filter((k) => b.spec?.[k] !== undefined && !(k === 'hair_style' && s[k] === 'photo')).map((k) => [k, s[k]])) };
}

const FRESH = 'avatar-studio-fresh', DRESSED = 2; // true: came before there were clothes to start in
/** Whether this browser first came when there were ready faces: it starts with one. Who was here before and kept clothes, hair or a figure keeps the classic face. */
export function startsFresh(storage) {
  if (kept(storage, FRESH, false)) return true;
  if ([KEY, SAVED, HAIR, FIGURE, BODY].some((k) => kept(storage, k, null) !== null)) return false;
  keep(storage, FRESH, DRESSED); return true;
}
/** The clothes of somebody who chose none yet: whoever came since there are clothes to start in wears those, everybody before them the body's own. */
export const startLook = (storage, kind) => (kept(storage, FRESH, false) === DRESSED && kept(storage, KEY, null) === null ? START_LOOKS[kind] ?? {} : {});

/** What the browser kept, or `otherwise` when there is none or it cannot be read. */
export function kept(storage, key, otherwise) { try { return JSON.parse(storage.getItem(key)) ?? otherwise; } catch { return otherwise; } }
const keep = (storage, key, v) => { try { storage.setItem(key, JSON.stringify(v)); } catch { /* private window: it just is not kept */ } };

// Each tab: its rows. tiles: a choice from the wardrobe; colour: a colour, shown when `when` allows it.
const has = (k) => (l) => l[k] !== 'none', two = (k) => (l) => l[k] !== 'plain' && !['rainbow'].includes(l[k]);
const TABS = [
  ['looks', 'hanger', 'Looks'],
  ['hair', 'scissors', 'Hair', [{ hair: true }, { tiles: 'hairFx', label: 'Colour effect' }, { colour: 'hairFxColor', label: 'Effect colour', when: (l) => ['tips', 'streaks'].includes(l.hairFx) }]],
  ['clothes', 'shirt', 'Clothes', [
    { title: 'Shirt' }, { colour: 'topColor', label: 'Colour', none: true }, { tiles: 'pattern', key: 'topPattern' }, { colour: 'topColor2', label: '2nd colour', when: two('topPattern') }, { print: true },
    { title: 'Over it' }, { tiles: 'layer' }, { colour: 'layerColor', label: 'Colour', when: has('layer') }, { colour: 'layerColor2', label: 'Trim', when: (l) => l.layer !== 'none' }, { tiles: 'pattern', key: 'layerPattern', when: has('layer') },
    { title: 'Bottom' }, { tiles: 'bottom' }, { colour: 'bottomColor', label: 'Colour', none: true }, { tiles: 'pattern', key: 'bottomPattern' }, { tiles: 'legs', label: 'Under the skirt', when: (l) => l.bottom !== 'trousers' }, { colour: 'legColor', label: 'Leggings', when: (l) => l.bottom !== 'trousers' && l.legs === 'leggings' }, { colour: 'bottomColor2', label: '2nd colour', when: (l) => l.bottom !== 'trousers' || two('bottomPattern')(l) },
    { title: 'Shoes' }, { colour: 'shoeColor', label: 'Colour', none: true }]],
  ['extras', 'glasses', 'Extras', [
    { title: 'Hats' }, { tiles: 'hat' }, { colour: 'hatColor', label: 'Colour', when: (l) => !['none', 'crown', 'flowers', 'halo'].includes(l.hat) }, { title: 'Glasses' }, { tiles: 'eyewear' }, { colour: 'eyeColor', label: 'Frame', when: (l) => !['photo', 'none'].includes(l.eyewear) && !fromMirror(l.eyewear) },
    { title: 'Neck' }, { tiles: 'neckwear' }, { colour: 'neckColor', label: 'Colour', when: has('neckwear') }, { tiles: 'pattern', key: 'neckPattern', when: has('neckwear') }, { colour: 'neckColor2', label: '2nd colour', when: (l) => l.neckwear !== 'none' && two('neckPattern')(l) }]],
  ['jewels', 'gem', 'Jewellery', [{ tiles: 'metal', label: 'Metal' }, { colour: 'gemColor', label: 'Stones' }, { title: 'Necklace' }, { tiles: 'necklace' }, { title: 'Earrings' }, { tiles: 'earrings' }, { title: 'Wrist' }, { tiles: 'wrist' }, { title: 'Rings' }, { tiles: 'rings' }, { title: 'Nose pin' }, { tiles: 'nosepin' }]],
  ['scene', 'picture', 'Scene', [{ title: 'Backdrop' }, { tiles: 'backdrop' }, { title: 'Moves' }, { moves: true }, { title: 'Photo' }, { fun: true }]],
];

/**
 * @param on wear(look), hair(patch), party(): confetti, snapshot(), play(gesture), view('face' | 'body')
 * @param from hairStyles(): [value, label] list, spec(): { hair_style, hair_color }
 */
export function initDressUp(root, toggle, { onWear, onHair, onParty, onSnapshot, onPlay, onView, hairStyles, getSpec, storage = window.localStorage }) {
  let look = normalizeLook(kept(storage, KEY, null) ?? startLook(storage, keptBody(storage)?.kind ?? 'male')), saved = kept(storage, SAVED, []), tab = 'looks';
  if (!Array.isArray(saved)) saved = [];
  saved = saved.filter((s) => s && typeof s === 'object').map((s) => ({ look: normalizeLook(s.look), hair: s.hair ?? null })).slice(0, MOST_SAVED);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const tabs = el('div', { className: 'dress-tabs' }), page = el('div', { className: 'dress-page' });
  tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Style sections');
  const close = button('×', () => { open(false); toggle.focus(); }, 'dress-close'); close.setAttribute('aria-label', 'Close style');
  const say = el('p', { className: 'dress-say' }); say.setAttribute('role', 'status');
  const jump = createParts(page, { things: () => [...page.children], starts: () => [...page.children].filter((h) => h.tagName === 'H3').map((h) => [h.textContent, h]), label: 'What to change', onPick: () => { inSight(); if (tab === 'jewels') return; onView(tab === 'hair' || tab === 'extras' ? 'face' : 'body'); } });
  root.append(el('div', { className: 'dress-head' }, el('h2', { textContent: 'Style' }), withIcon(button('', surprise, 'dress-surprise'), 'shuffle', 'Suggest an outfit'), close), tabs, jump.bar, page, say);

  function button(text, fn, className = '') { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', fn); return b; }
  /** One choice: a picture, an icon or only its name. */
  function tile(label, on, fn, sign = null) {
    const b = el('button', { type: 'button', className: 'dress-tile', title: label }, ...(sign ? [sign] : []), el('span', { textContent: label }));
    b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', fn); return b;
  }
  function withPicture(b, src) { if (src) { const img = picture(src); img.addEventListener('error', () => { img.hidden = true; }); b.prepend(img); } return b; }
  const grid = (label, ...tiles) => { const g = el('div', { className: `dress-grid${tiles.some((t) => t.querySelector('img, .dress-cloth')) ? '' : ' dress-words'}` }, ...tiles); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); return g; };
  function set(patch, redraw = true) { look = normalizeLook({ ...look, ...patch }); keep(storage, KEY, look); onWear(look); if (redraw) render(); }
  function apply(l, hair) { set({ ...DEFAULT_LOOK, ...l }, false); if (hair) onHair(hair); render(); }
  function surprise() {
    apply(surpriseLook(), null); // the hair stays: it is one's own
  }
  function colourRow(label, value, pick, none) {
    const input = el('input', { type: 'color', value: value ?? '#808080' }), row = el('label', { className: 'dress-colour' }, el('span', { textContent: label, className: label === 'Colour' ? 'dress-plain' : '' }), input);
    let next = null; // a colour is dragged far faster than clothes can be made: one change per picture
    input.addEventListener('input', () => { if (next === null) requestAnimationFrame(() => { const v = next; next = null; pick(v, false); }); next = input.value; });
    input.addEventListener('change', () => pick(input.value, true));
    const wrap = el('div', { className: 'dress-row' }, row), quick = el('div', { className: 'dress-swatches' }, ...CLOTH_COLOURS.map((c) => {
      const b = button('', () => pick(c, true), 'dress-swatch'); b.style.background = c; b.setAttribute('aria-label', `${label} ${c}`); b.setAttribute('aria-pressed', String(value === c)); return b;
    }));
    if (none) { const b = button('Original', () => pick(null, true), 'dress-small'); b.setAttribute('aria-pressed', String(value === null)); wrap.append(b); }
    wrap.append(quick);
    return wrap;
  }

  function looksPage() {
    const some = (name) => { const any = tile('Surprise me', false, surprise, icon('shuffle')); any.classList.add('dress-any'); const g = grid(name, any, ...LOOKS.filter((l) => l.group === name).map((l) => withPicture(tile(l.name === 'Me' ? 'My own' : l.name, false, () => apply(l.look, l.hair)), outfitPicture(l.name)))); g.classList.add('dress-looks'); return g; };
    const group = (g) => [el('h3', { textContent: g }), some(g)];
    const mine = saved.map((s, i) => {
      const t = tile(`Look ${i + 1}`, false, () => apply(s.look, s.hair)), x = button('×', () => { saved.splice(i, 1); keep(storage, SAVED, saved); render(); }, 'dress-remove');
      x.setAttribute('aria-label', `Remove look ${i + 1}`); return el('div', { className: 'dress-saved' }, t, x);
    });
    const save = button('', () => {
      if (saved.length >= MOST_SAVED) { say.textContent = `You can keep ${MOST_SAVED} looks. Remove one first.`; return; }
      const { hair_style, hair_color } = getSpec(); saved.push({ look, hair: { hair_style, hair_color } }); keep(storage, SAVED, saved); render(); say.textContent = `Saved as look ${saved.length}.`;
    }); withIcon(save, 'bookmark', 'Save this look');
    return [...LOOK_GROUPS.slice(0, -1).flatMap(group), el('h3', { textContent: 'My looks' }), ...(mine.length ? [grid('My looks', ...mine)] : [el('p', { className: 'hint', textContent: 'Save a look to find it here again.' })]), save, ...group(LOOK_GROUPS.at(-1))]; // the costumes last
  }
  function hairRow() {
    const spec = getSpec(), sw = HAIR_COLOURS.map((c) => { const b = button('', () => { onHair({ hair_color: c }); render(); }, 'dress-swatch'); b.style.background = c; b.setAttribute('aria-label', `Hair colour ${c}`); b.setAttribute('aria-pressed', String(spec.hair_color === c)); return b; });
    return [el('h3', { textContent: 'Style' }), grid('Hair style', ...hairStyles().map(([v, l]) => withPicture(tile(v === 'photo' ? 'My own' : l, spec.hair_style === v, () => { onHair({ hair_style: v }); render(); }), hairPicture(v)))), el('h3', { textContent: 'Colour' }), el('div', { className: 'dress-swatches' }, ...sw), colourRow('Any colour', spec.hair_color, (v, done) => { onHair({ hair_color: v }); if (done) render(); })];
  }
  /** Patterns as small pieces of cloth in the colours chosen, not as signs to guess from. */
  function patternRow(key) {
    const own = key.replace('Pattern', ''), g = grid('Pattern', ...WARDROBE.pattern.map(([v, l]) => {
      const cloth = el('span', { className: `dress-cloth cloth-${v}` }); cloth.setAttribute('aria-hidden', 'true'); return tile(l, look[key] === v, () => set({ [key]: v }), cloth);
    }));
    g.classList.add('dress-cloths');
    g.style.setProperty('--cloth', look[`${own}Color`] ?? '#6f8fae'); g.style.setProperty('--cloth2', look[`${own}Color2`]);
    return g;
  }
  function printRow() {
    const input = el('input', { type: 'text', maxLength: 2 * PRINT_LENGTH, value: look.print, placeholder: 'Initials or a word' });
    input.addEventListener('input', () => set({ print: input.value }, false));
    return [el('label', { className: 'dress-colour' }, el('span', { textContent: 'Print' }), input)];
  }
  function row(r) {
    if (r.when && !r.when(look)) return [];
    if (r.title) return [el('h3', { textContent: r.title })];
    if (r.hair) return hairRow();
    if (r.print) return printRow();
    if (r.moves) return [grid('Moves', ...[['wave', 'Wave'], ['bow', 'Bow'], ['success', 'Cheer'], ['dance', 'Dance'], ['disco', 'Disco'], ['robot', 'Robot']].map(([v, l]) => tile(l, false, () => onPlay(v))))];
    if (r.fun) return [el('div', { className: 'dress-row' }, button('Take a photo', onSnapshot), button('Confetti', onParty))];
    if (r.colour) return [colourRow(r.label, look[r.colour], (v, done) => set({ [r.colour]: v }, done), r.none)];
    if (r.tiles === 'pattern') return [patternRow(r.key)];
    const key = r.key ?? r.tiles, tiles = grid(r.label ?? key, ...WARDROBE[r.tiles].map(([v, l]) => withPicture(tile(l, look[key] === v, () => set({ [key]: v })), ['layer', 'bottom'].includes(r.tiles) ? wearPicture(r.tiles, v) : null)));
    return r.label ? [el('h3', { textContent: r.label }), tiles] : [tiles];
  }
  /** Where the lists run sideways (choices.css), what is chosen stands in sight. */
  function inSight() {
    for (const g of page.querySelectorAll('.dress-grid')) { const on = g.querySelector('[aria-pressed="true"]'); if (on && g.scrollWidth > g.clientWidth + 2) g.scrollLeft = Math.max(0, on.offsetLeft - g.offsetLeft - 60); }
  }
  function render() {
    say.textContent = ''; root.dataset.section = tab;
    const focus = document.activeElement?.closest?.('.dress-page') ? [...page.querySelectorAll('button, input')].indexOf(document.activeElement) : -1, top = page.scrollTop;
    tabs.replaceChildren(...TABS.map(([id, sign, label]) => { const b = tile(label, id === tab, () => { tab = id; page.scrollTop = 0; render(); onView({ hair: 'face', extras: 'face', looks: 'body', clothes: 'body', scene: 'body' }[id] ?? null); }, icon(sign)); b.className = 'dress-tab'; return b; }));
    page.replaceChildren(...(tab === 'looks' ? looksPage() : TABS.find(([id]) => id === tab)[3].flatMap(row)));
    page.scrollTop = top; jump.refresh(); inSight(); page.scrollTop = top; if (focus >= 0) page.querySelectorAll('button, input')[focus]?.focus({ preventScroll: true }); // the page was drawn anew: the keyboard stays where it was
  }
  function open(on) { root.hidden = !on; toggle.setAttribute('aria-expanded', String(on)); document.body.classList.toggle('dressing', on); if (on) render(); }
  toggle.addEventListener('click', () => open(root.hidden));
  root.hidden = true; toggle.setAttribute('aria-expanded', 'false');
  /** Off for a body the clothes do not fit. */
  function setAvailable(on) { toggle.disabled = !on; toggle.title = on ? '' : 'Style does not fit this body'; if (!on && !root.hidden) open(false); }
  /** Opens a section (looks, hair, clothes, extras, jewels, scene), at one of its titles. */
  function show(id, title) {
    if (TABS.some(([t]) => t === id)) tab = id;
    page.scrollTop = 0; open(true);
    if (title) { jump.open(title); inSight(); }
  }
  return {
    getLook: () => look, open, show, setAvailable,
    get available() { return !toggle.disabled; },
    /** The section that is open, or null: the film camera shows what it is about. */
    get section() { return root.hidden ? null : tab === 'clothes' ? { Shirt: 'top', 'Over it': 'top', Bottom: 'bottom', 'Under the skirt': 'bottom', Shoes: 'shoes' }[jump.part] ?? tab : tab; },
    /** Changes some of what is worn, as pressing the tiles does (living/). */
    change(patch) { set(patch, !root.hidden); },
    /** Another body comes: somebody new who chose nothing yet wears what that one starts in. */
    startAs(kind) { const own = startLook(storage, kind); if (Object.keys(own).length) look = normalizeLook(own); },
    surprise, confetti: () => onParty(), snapshot: () => onSnapshot(),
    refresh() { if (!root.hidden) render(); },
  };
}
