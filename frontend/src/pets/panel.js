// The Pet panel in My avatar: which animal, its name, coat and collar, and playing with it. docs/PETS.md.
import { icon, iconWords } from '../ui/icons.js';
import { picture } from '../ui/pictures.js';
import { ANIMALS, COATS, COLLARS, FURRED, LIGHT_COLOURS, LOVE, NAME_LENGTH, OF_LIGHT, PATTERNS, isLight, normalizePet, tricksOf } from './pet.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const title = (text) => el('h3', { textContent: text });
const group = (className, label, ...kids) => { const g = el('div', { className }, ...kids); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); return g; };

/** state () -> { on, now, pets }; change (patch): { animal } (null: none) or parts of the pet; act (trick) */
export function initPetPanel(root, { state, change, act, toWorld }) {
  const page = el('div', { className: 'dress-page pet-page' }); root.append(page);
  function button(text, fn, className = '') { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', fn); return b; }
  function tile(label, on, fn, src = null, drawn = null) {
    const b = el('button', { type: 'button', className: 'dress-tile', title: label }, el('span', { textContent: label }));
    if (on !== null) b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', fn);
    if (src) { const img = picture(src); img.addEventListener('error', () => { img.hidden = true; }); b.prepend(img); }
    if (drawn) b.prepend(Object.assign(document.createElement('span'), { className: 'dress-icon' })), b.firstChild.append(icon(drawn));
    return b;
  }
  const set = (patch) => { change(patch); render(); };
  function colours(label, list, key, value) {
    const any = el('input', { type: 'color', value, title: 'Any other colour' }); any.setAttribute('aria-label', `${label}: any other colour`);
    any.addEventListener('input', () => change({ [key]: any.value })); any.addEventListener('change', () => set({ [key]: any.value }));
    return el('div', { className: 'pet-colours' }, el('span', { textContent: label }), group('dress-swatches', label, ...list.map(([hex, name]) => { const b = button('', () => set({ [key]: hex }), 'dress-swatch'); b.style.background = hex; b.title = name; b.setAttribute('aria-label', `${label}: ${name}`); b.setAttribute('aria-pressed', String(value === hex)); return b; }), any));
  }
  const lights = (value) => group('dress-swatches pet-lights', 'Colour of its light', ...Object.entries(LIGHT_COLOURS).map(([k, c]) => { const b = button('', () => set({ light: k }), 'dress-swatch'); b.style.background = `radial-gradient(circle at 50% 45%, ${c.edge}, ${c.core})`; b.title = c.label; b.setAttribute('aria-label', `Light: ${c.label}`); b.setAttribute('aria-pressed', String(value === k)); return b; }));
  function render() {
    const { on, now, pets } = state(), pet = pets[now], from = page.scrollTop, focus = document.activeElement?.closest?.('.pet-page') && document.activeElement.getAttribute('aria-label') || document.activeElement?.title;
    const pick = (k) => tile(ANIMALS[k].label, on && k === now, () => set({ animal: k }), `/ui/pet-${k}.webp`);
    const animals = [group('dress-grid pet-animals', 'Your pet', ...FURRED.map(pick), tile('No pet', !on, () => set({ animal: null }), null, 'none')), title('Made of light'), group('dress-grid pet-animals pet-light', 'Made of light', ...OF_LIGHT.map(pick))];
    if (!on) { page.replaceChildren(...animals, el('p', { className: 'hint', textContent: 'Pick an animal. It stays at your side, and walks with you in the World.' })); return; }
    const name = el('input', { type: 'text', maxLength: NAME_LENGTH, value: pet.name, autocomplete: 'off' });
    const keep = () => { const n = normalizePet({ ...pet, name: name.value }).name; change({ name: n }); name.value = n; for (const t of page.querySelectorAll('[data-name]')) t.textContent = t.dataset.name.replace('*', n); };
    name.addEventListener('change', keep); name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
    const said = (text) => { const p = el('p', { className: 'hint' }); p.dataset.name = text; p.textContent = text.replace('*', pet.name); return p; };
    page.replaceChildren(...animals,
      el('label', { className: 'pet-name' }, el('span', { textContent: 'Its name' }), name),
      title('Play'), button('[heart] Stroke it', () => act(LOVE), 'primary pet-love'), group('pet-tricks dress-words', 'Tricks', ...tricksOf(now).map(([k, label]) => tile(label, null, () => act(k)))),
      said('You can also touch * itself. It gives a paw when your avatar waves, spins when it dances, and listens when it talks.'),
      ...(isLight(now) ? [title('Its light'), lights(pet.light)] : [title('Coat'), group('dress-grid pet-coats', 'Pattern', ...Object.entries(PATTERNS).map(([k, label]) => tile(label, pet.pattern === k, () => set({ pattern: k }), `/ui/pet-${now}-${k}.webp`))),
      colours('Colour', COATS, 'coat', pet.coat), pet.pattern !== 'plain' && colours('2nd colour', COATS, 'second', pet.second), title('Collar'), colours('Colour of the collar', COLLARS, 'collar', pet.collar)].filter(Boolean)),
      title('Go for a walk'), said('In the World * walks beside you. Others see it, and can stroke it.'), button('Walk in the World', toWorld, 'pet-walk'));
    page.scrollTop = from;
    if (focus) [...page.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.title) === focus)?.focus({ preventScroll: true });
  }
  render();
  return { render };
}
