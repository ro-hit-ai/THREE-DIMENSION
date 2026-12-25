// "Turn my photo into an avatar", always in sight on the stage (docs/LAYOUT.md): a button that goes straight to the Photo panel. On the first visits it comes as a
// small card that says what it does; the card becomes the button once somebody chose a way or closed it. Photos are left out for invited friends: they make one by hand.
import './maker.css';

const SEEN = 'makerSeen';
export const FIRST = 900; // ms after the page: the avatar is seen first
/** The faces the portrait goes through: one avatar maker, many people. */
export const LOOKS = ['hair-female-curly', 'hair-male-afro', 'hair-female-longwavy', 'hair-male-topknot', 'hair-female-afro', 'hair-male-quiff'];

/** go: { photo (), self () }; friends: the page for invited friends, where photos are left out. */
export function initMaker({ go, friends = false, doc = document, storage = window.localStorage, later = setTimeout, never = clearTimeout }) {
  const make = (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props); n.append(...kids); return n; };
  const seen = () => { try { return storage.getItem(SEEN); } catch { return null; } };
  const faces = make('span', { className: 'maker-faces', ariaHidden: 'true' }, ...LOOKS.map((l, i) => { const img = make('img', { src: `/ui/${l}.webp`, alt: '' }); img.style.setProperty('--n', i); return img; }));
  const pill = make('button', { type: 'button', className: 'maker-pill' }, make('span', { className: 'maker-shot' }, faces, ...(friends ? [] : [make('span', { className: 'maker-cam', textContent: '📷', ariaHidden: 'true' })])),
    make('strong', { textContent: friends ? 'Make my avatar' : 'Photo to avatar' }));
  const way = (name, icon, text) => { const b = make('button', { type: 'button', className: `maker-${name}` }, make('span', { textContent: icon, ariaHidden: 'true' }), make('span', { textContent: text })); b.addEventListener('click', () => { set(false, true); go[name](); }); return b; };
  const ways = friends ? [way('self', '🎨', 'Start')] : [way('photo', '📷', 'Upload my photo'), way('self', '🎨', 'By hand')];
  const shut = make('button', { type: 'button', className: 'maker-shut', textContent: '✕', title: 'Close' });
  shut.setAttribute('aria-label', 'Close');
  const card = make('div', { className: 'maker-card', hidden: true },
    make('p', {}, make('strong', { textContent: friends ? 'Make your avatar' : 'Your photo, in 3D' }), make('span', { textContent: friends ? 'Your face, hair and style' : 'Upload a photo and get an avatar that looks like you' })), make('div', { className: 'maker-ways' }, ...ways), shut);
  const box = make('div', { id: 'maker' }, pill, card);
  pill.title = friends ? 'Make your own avatar' : 'Upload a photo and get your own avatar'; pill.setAttribute('aria-label', pill.title);
  doc.body.append(box);

  let timer = 0;
  /** done: somebody chose, so the card does not come by itself again. */
  function set(open, done = false) {
    never(timer); card.hidden = !open; box.classList.toggle('open', open);
    if (done) try { storage.setItem(SEEN, 'yes'); } catch { /* it comes again next time */ }
  }
  pill.addEventListener('click', () => { set(false, true); go[friends ? 'self' : 'photo'](); });
  shut.addEventListener('click', () => { set(false, true); pill.focus(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !card.hidden) { e.preventDefault(); set(false, true); pill.focus(); } });
  if (!seen()) timer = later(() => set(true), FIRST);
  return { box, pill, card, shut, ways };
}
