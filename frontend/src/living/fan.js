// The quick choices of a touched part: pictures on an arc on its right, colours on its left (wheel.js), with "All choices" below. On a narrow
// stage they are two rows at the bottom instead. The mouse wheel, a swipe and the arrow keys turn an arc.
import * as THREE from 'three';
import { arc, clampTurn } from './wheel.js';

const PICTURE = 78, COLOUR = 46; // pixels from one choice to the next
const NARROW = 620; // a stage narrower than this gets rows
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/** Where a part is, for a body of standard height: its middle, and half its width with a little air. */
const PLACE = { hair: [1.68, 0.2], face: [1.62, 0.19], skin: [1.2, 0.36], top: [1.24, 0.36], bottom: [0.62, 0.33], shoes: [0.1, 0.32] };

/**
 * @param root an element over the stage; camera
 * @param onClose(), onAll(part): "All choices" was pressed
 */
export function createFan({ root, camera, reducedMotion = () => false, onClose = () => {}, onAll }) {
  let open = null; // { part, wheels }
  const v = new THREE.Vector3();
  root.hidden = true;

  function wheel(group, side) {
    const box = el('div', { className: `fan-wheel fan-${group.colours ? 'colours' : 'pictures'}` });
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', group.label);
    const w = { group, side, box, gap: group.colours ? COLOUR : PICTURE, turn: 0, to: 0, born: 0, buttons: [] };
    w.buttons = group.items.map((item, i) => {
      const b = el('button', { type: 'button', title: item.label, className: group.colours ? 'fan-colour' : 'fan-tile' });
      b.setAttribute('aria-label', item.label);
      if (group.colours) b.style.setProperty('--c', item.colour);
      else {
        const face = el('span', { className: 'fan-face', textContent: item.icon ?? '' }); face.setAttribute('aria-hidden', 'true');
        if (item.image) { const img = el('img', { src: item.image, alt: '', decoding: 'async' }); img.addEventListener('error', () => img.remove()); face.replaceChildren(img); }
        b.append(face, el('span', { className: 'fan-word', textContent: item.label }));
      }
      b.addEventListener('click', () => { item.pick(); mark(); aim(w, i); });
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) aim(w, i); });
      box.append(b); return b;
    });
    box.addEventListener('wheel', (e) => { e.preventDefault(); aim(w, w.to + Math.sign(e.deltaY) * 0.9); }, { passive: false });
    let from = null;
    box.addEventListener('pointerdown', (e) => { from = { y: e.clientY, to: w.to, id: e.pointerId }; });
    box.addEventListener('pointermove', (e) => { if (from && !narrow() && Math.abs(e.clientY - from.y) > 8) { aim(w, from.to - (e.clientY - from.y) / w.gap); if (!box.hasPointerCapture(from.id)) box.setPointerCapture(from.id); } });
    for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, () => { from = null; });
    box.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], at = w.buttons.indexOf(document.activeElement);
      if (!step || at < 0) return;
      e.preventDefault(); w.buttons[Math.max(0, Math.min(w.buttons.length - 1, at + step))].focus();
    });
    return w;
  }
  const narrow = () => root.clientWidth < NARROW;
  const size = (w) => ({ radius: w.radius ?? 260, gap: w.gap, room: w.room ?? 200 });
  function aim(w, i) { w.to = clampTurn(i, w.buttons.length, size(w)); w.box.children[Math.round(i)]?.scrollIntoView?.(narrow() ? { inline: 'center', block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' } : { block: 'nearest', inline: 'nearest' }); if (!narrow()) root.scrollTop = root.scrollLeft = 0; }
  function mark() { for (const w of open?.wheels ?? []) w.group.items.forEach((item, i) => w.buttons[i].setAttribute('aria-pressed', String(!!item.on()))); }

  function close({ silent = false } = {}) {
    if (!open) return;
    const back = root.contains(document.activeElement);
    open = null; root.hidden = true; root.replaceChildren();
    if (back) document.activeElement?.blur?.();
    if (!silent) onClose();
  }
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  return {
    get part() { return open?.part ?? null; },
    close, mark,
    /** groups: [{ label, colours, items: [{ label, image | icon | colour, on(), pick() }] }]; all: whether there are more choices in the drawer */
    show(part, title, groups, { all = true } = {}) {
      close({ silent: true });
      const wheels = groups.filter((g) => g.items.length).map((g) => wheel(g, g.colours ? -1 : 1));
      const bar = el('div', { className: 'fan-bar' }, el('strong', { textContent: title }));
      if (all) { const b = el('button', { type: 'button', textContent: 'All choices' }); b.addEventListener('click', () => onAll(part)); bar.append(b); }
      const x = el('button', { type: 'button', className: 'fan-close', textContent: '×' }); x.setAttribute('aria-label', 'Close'); x.addEventListener('click', () => close()); bar.append(x);
      root.replaceChildren(...wheels.map((w) => w.box), bar);
      open = { part, wheels, bar, age: 0 }; root.hidden = false; root.setAttribute('aria-label', title);
      mark();
      for (const w of wheels) { const at = Math.max(0, w.group.items.findIndex((i) => i.on())); w.start = at; w.turn = w.to = at; }
    },
    /** After the camera has moved, before the picture is drawn. scale: the body's height scale */
    update(dt, scale = 1) {
      if (!open) return;
      const width = root.clientWidth, height = root.clientHeight, small = width < NARROW;
      root.classList.toggle('rows', small); root.classList.toggle('low', small && height < 420); // low: a phone with the drawer open
      open.age += dt;
      if (small) { for (const w of open.wheels) for (const b of w.buttons) b.style.cssText = b.style.getPropertyValue('--c') ? `--c:${b.style.getPropertyValue('--c')}` : ''; return; }
      const [high, half] = PLACE[open.part], y3 = high * scale;
      v.set(0, y3, 0).project(camera);
      const cx = ((v.x + 1) / 2) * width, depth = camera.position.distanceTo(v.set(0, y3, 0)), perMetre = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / depth;
      v.set(0, y3, 0).project(camera);
      const cy = Math.max(190, Math.min(height - 210, ((1 - v.y) / 2) * height)), grown = reducedMotion() ? 1 : 1 - Math.exp(-open.age * 7);
      for (const w of open.wheels) {
        w.radius = Math.max(130, Math.min(width / 2 - (w.group.colours ? 70 : 126), half * perMetre + (w.group.colours ? 34 : 52)));
        w.room = Math.min(250, cy - 40, height - cy - 90);
        if (!w.group.colours) { const word = Math.round(Math.max(48, width - cx - w.radius - 52)); if (word !== open.word) { open.word = word; root.style.setProperty('--word', `${word}px`); } } // names stay inside the stage
        w.to = clampTurn(w.to, w.buttons.length, size(w));
        w.turn += (w.to - w.turn) * (reducedMotion() ? 1 : 1 - Math.exp(-dt * 11));
        arc(w.buttons.length, w.turn, { ...size(w), side: w.side }).forEach((p, i) => {
          const late = Math.min(1, Math.max(0, grown * 1.5 - 0.06 * Math.abs(i - w.turn))), k = late * late * (3 - 2 * late), b = w.buttons[i], o = p.opacity * k; // they come out from behind the avatar one after another
          b.style.transform = `translate3d(${(cx + p.x * (0.72 + 0.28 * k)).toFixed(1)}px, ${(cy + p.y).toFixed(1)}px, 0) translate(-50%, -50%) scale(${(p.scale * (0.7 + 0.3 * k)).toFixed(3)})`;
          b.style.opacity = o.toFixed(2); b.style.pointerEvents = o > 0.5 ? '' : 'none';
        });
      }
      open.bar.style.transform = `translate3d(${cx.toFixed(1)}px, 0, 0) translateX(-50%)`;
    },
  };
}
