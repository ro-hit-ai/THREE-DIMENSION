// "Bruno" with its tricks, for where two or more are together: a walk, a hangout for two, a group (docs/PETS.md). Hidden without a pet.
import { icon } from '../ui/icons.js';
import { LOVE, TRICKS } from './pet.js';

/** pets () -> pets/index.js, or null. -> { button, row, draw() } */
export function createPetPlay(pets) {
  const sign = icon('paw'), name = document.createElement('b'), button = Object.assign(document.createElement('button'), { type: 'button', className: 'pet-play-open' });
  const row = Object.assign(document.createElement('div'), { className: 'pet-play', hidden: true }); row.setAttribute('role', 'group'); button.append(sign, name);
  row.append(...[[LOVE, ['', 'Stroke']], ...Object.entries(TRICKS)].map(([k, [, label]]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' }); b.append(label); b.addEventListener('click', () => pets()?.act(k)); return b;
  }));
  const open = (on) => { row.hidden = !on; button.setAttribute('aria-expanded', String(on)); };
  button.addEventListener('click', () => open(row.hidden)); open(false);
  return {
    button, row,
    draw() {
      const pet = pets()?.pet ?? null; button.hidden = !pet; if (!pet) { open(false); return; }
      if (name.textContent === pet.name) return;
      name.textContent = pet.name; button.setAttribute('aria-label', `${pet.name}: tricks`); button.title = `${pet.name}: tricks`; row.setAttribute('aria-label', `Tricks of ${pet.name}`);
    },
  };
}
