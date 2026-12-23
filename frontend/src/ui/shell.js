// The page around the avatar: the main menu and its panels (docs/LAYOUT.md). It only shows, hides and places what the features made; what
// each button does stays in its own file. Loaded after main.js, which makes the chat and Live room panels.
import { createPanels } from './panels.js';

const $ = (id) => document.getElementById(id);
const PHONE = window.matchMedia('(max-width: 560px), (max-width: 760px) and (orientation: portrait)'); // the same as in style.css
const rest = $('nav-rest'), more = $('nav-more'), speak = $('nav-speak'), dock = $('speech-panel');

// the Live room button is made by rooms/panel.js: into the menu, looking like the others
const rooms = $('rooms-toggle');
if (rooms) {
  rooms.className = 'nav-btn';
  rooms.innerHTML = '<svg aria-hidden="true"><use href="#i-rooms" /></svg><span>Live room</span>';
  rest.append(rooms);
}

const record = $('stage-record');
if (record) $('topbar').append(record); // made by record/panel.js

// a picture on each move and mood (made by main.js from the avatar's own lists; one that is new gets a star)
const ICONS = { Wave: '👋', Nod: '🙂', Think: '🤔', Success: '🙌', Dance: '💃', Disco: '🕺', Robot: '🤖', Bow: '🙇', Neutral: '😐', Happy: '😊', Surprised: '😮', Angry: '😠', Thinking: '🤔', Laugh: '😂', Sad: '😢' };
for (const b of document.querySelectorAll('#gestures button, #moods button')) b.dataset.icon = ICONS[b.textContent] ?? '✨';

const list = [
  ['spec-panel', 'nav-character'], ['panel', 'nav-moves'], ['dress-panel', 'dress-toggle', true], ['upload-panel', 'nav-photo'],
  ['chat-panel', 'chat-toggle', true], ['talk-panel', 'talk-toggle', true], ['rooms-panel', 'rooms-toggle', true],
].map(([root, button, own = false]) => ({ root: $(root), button: $(button), own })).filter((p) => p.root && p.button);

const setMore = (on) => { rest.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); };
const showSpeak = () => speak.setAttribute('aria-expanded', String(!panels.open && dock.dataset.collapsed !== 'true'));
const panels = createPanels(list, {
  watch: (root, fn) => new MutationObserver(fn).observe(root, { attributes: true, attributeFilter: ['hidden'] }),
  onChange(root) {
    if (root) document.body.dataset.panel = root.id; else delete document.body.dataset.panel;
    more.classList.toggle('has-open', !!root && rest.contains(list.find((p) => p.root === root).button));
    setMore(false);
    queueMicrotask(showSpeak);
  },
});

for (const { button } of list) button.title ||= button.textContent.trim(); // on a low screen the menu is only pictures
/** Focus goes back to the menu button that opened the panel, or to More when it is folded away in there. */
const back = (button) => (button?.offsetParent ? button : button && more)?.focus();

// a close button on the panels that have none of their own
for (const { root } of list) {
  if (root.id === 'dress-panel' || root.id === 'chat-panel') continue;
  const title = root.querySelector('h2'), head = document.createElement('div'), x = document.createElement('button');
  head.className = 'panel-head';
  Object.assign(x, { type: 'button', className: 'panel-close', textContent: '×' });
  x.setAttribute('aria-label', `Close ${title.textContent}`);
  x.addEventListener('click', () => back(panels.close()));
  title.replaceWith(head);
  head.append(title, x);
}

more.addEventListener('click', () => setMore(!rest.classList.contains('open')));
document.addEventListener('pointerdown', (e) => { if (!rest.contains(e.target) && !more.contains(e.target)) setMore(false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
  if (rest.classList.contains('open')) { setMore(false); more.focus(); return; }
  if (panels.open?.contains(document.activeElement) || document.activeElement === document.body) back(panels.close());
});

// Speak, on a phone: the speech box takes turns with the panels; pressed again it folds away
speak.addEventListener('click', () => {
  const folded = dock.dataset.collapsed === 'true';
  if (panels.close()) { if (folded) $('speech-toggle').click(); } else $('speech-toggle').click();
});
new MutationObserver(showSpeak).observe(dock, { attributes: true, attributeFilter: ['data-collapsed'] });
showSpeak();

if (!PHONE.matches && window.innerHeight > 520) panels.show($('spec-panel')); // room for it: the page starts with something to do
