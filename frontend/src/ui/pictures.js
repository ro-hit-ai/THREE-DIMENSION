// Pictures instead of lists in the Character and Dress up panels. The list (a <select>) or colour box stays the real control: the pictures
// set it and follow it, so nothing else needs to know about them. The pictures are in public/ui, made by tools/make-pictures.mjs.

/** The body shown now, from the Character buttons. */
export const kindNow = () => document.querySelector('#spec-panel [id^="kind-"][aria-pressed="true"]')?.id.slice(5) ?? 'male';
export const hairPicture = (style, kind = kindNow()) => (style === 'photo' ? null : `/ui/hair-${kind === 'female' ? 'female' : 'male'}-${style}.webp?v=10`); // v: raise it when the pictures are made again, browsers keep them for a week
/** A ready face (avatar/faces.js); '' is the classic one. */
export const facePicture = (id, kind = kindNow()) => `/ui/face-${id || `classic-${kind === 'female' ? 'female' : 'male'}`}.webp?v=10`;
/** A body shape (avatar/build.js). */
export const shapePicture = (shape, kind = kindNow()) => `/ui/shape-${kind === 'female' ? 'female' : 'male'}-${shape}.webp?v=10`;
/** A ready-made look, worn by the body shown now. */
export const outfitPicture = (name, kind = kindNow()) => `/ui/outfit-${kind === 'female' ? 'female' : 'male'}-${name.toLowerCase().replace(/[^a-z]+/g, '')}.webp?v=10`;
/** The same face in one of the two looks (avatar/drawing.js). */
export const lookPicture = (look, kind = kindNow()) => `/ui/look-${kind === 'female' ? 'female' : 'male'}-${look}.webp?v=10`;
/** A garment on the body shown now. what: 'layer' (over the shirt) | 'bottom' */
export const wearPicture = (what, value, kind = kindNow()) => `/ui/wear-${kind === 'female' ? 'female' : 'male'}-${what}-${value}.webp?v=10`;

/** An image that takes itself away when there is no such file. */
export function picture(src) {
  const img = Object.assign(document.createElement('img'), { src, alt: '', loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.remove());
  return img;
}

const change = (control, value) => { control.value = value; for (const type of ['input', 'change']) control.dispatchEvent(new Event(type, { bubbles: true })); };

/** Calls fn whenever control.value is set from code (which fires no event), and when the person changed it. */
function onValue(control, fn) {
  const own = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value');
  Object.defineProperty(control, 'value', { configurable: true, get() { return own.get.call(this); }, set(v) { own.set.call(this, v); fn(); } });
  control.addEventListener('input', fn);
}

/** Puts `box` under the control's row, and hides it together with the row. */
function under(control, box) {
  const row = control.closest('label'), follow = () => { box.hidden = row.hidden; };
  row.after(box);
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', row.querySelector('span').textContent);
  new MutationObserver(follow).observe(row, { attributes: true, attributeFilter: ['hidden'] });
  follow();
  return row;
}

/** Tiles with a picture for the choices of a list. image(value) -> address, or null: just the name. */
export function pictureChoices(select, image) {
  const box = Object.assign(document.createElement('div'), { className: 'picture-choices' });
  under(select, box).classList.add('has-pictures');
  let shown = '';
  const mark = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.value === select.value)); };
  function draw() {
    const list = [...select.options].filter((o) => !o.disabled && !o.hidden), key = list.map((o) => `${o.value} ${image(o.value)}`).join();
    if (key !== shown) {
      shown = key;
      box.replaceChildren(...list.map((o) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', title: o.text }), src = image(o.value);
        b.dataset.value = o.value;
        if (src) b.append(picture(src));
        b.append(Object.assign(document.createElement('span'), { textContent: o.text }));
        b.addEventListener('click', () => change(select, o.value));
        return b;
      }));
    }
    mark();
  }
  new MutationObserver(draw).observe(select, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden'] });
  onValue(select, mark);
  draw();
}

/** A short list as buttons side by side, each choice to be seen. */
export function segments(select) {
  const box = Object.assign(document.createElement('div'), { className: 'segments' });
  under(select, box).classList.add('has-pictures');
  for (const o of select.options) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: o.text });
    b.dataset.value = o.value; b.addEventListener('click', () => change(select, o.value)); box.append(b);
  }
  const mark = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.value === select.value)); };
  onValue(select, mark);
  mark();
}

/** Colours to choose from; the colour box stays for any other colour. colours: [[hex, name]] */
export function swatches(input, colours) {
  const box = Object.assign(document.createElement('div'), { className: 'swatches' });
  under(input, box);
  input.title = 'Any other colour';
  for (const [hex, name] of colours) {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: name });
    b.setAttribute('aria-label', name); b.dataset.value = hex; b.style.background = hex;
    b.addEventListener('click', () => change(input, hex));
    box.append(b);
  }
  const mark = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.value === input.value.toLowerCase())); };
  onValue(input, mark);
  mark();
}
