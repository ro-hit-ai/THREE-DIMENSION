// The page around the avatar: the main menu, the drawer with its panels, and what the first visit shows (docs/LAYOUT.md). It only shows,
// hides and places what the features made; what each button does stays in its own file. Loaded after main.js, which makes some of the parts.
import { FRIENDS } from '../friends.js';
import { createPanels } from './panels.js';
import { hairPicture, pictureChoices, swatches } from './pictures.js';
import { NEXT, featureOf } from './features.js';

const $ = (id) => document.getElementById(id);
const drawer = $('drawer'), help = $('drawer-help');

// made by their own code somewhere on the page: into the drawer, the menu and the top bar
for (const id of ['chat-panel', 'rooms-panel', 'dating-panel']) if ($(id)) drawer.append($(id));
if ($('rooms-toggle')) { const b = $('rooms-toggle'); b.className = 'nav-btn extra'; b.innerHTML = '<svg aria-hidden="true"><use href="#i-room" /></svg><span>Live room</span>'; $('nav-world').after(b); }
if ($('stage-record')) $('topbar').append($('stage-record'));

// ---- pictures ----
const ICONS = { Wave: '👋', Nod: '🙂', Think: '🤔', Success: '🙌', Dance: '💃', Disco: '🕺', Robot: '🤖', Bow: '🙇', Neutral: '😐', Happy: '😊', Surprised: '😮', Angry: '😠', Thinking: '🤔', Laugh: '😂', Sad: '😢' };
for (const b of document.querySelectorAll('#gestures button, #moods button')) b.dataset.icon = ICONS[b.textContent] ?? '✨'; // one that is new gets a star
const control = (label) => [...document.querySelectorAll('#spec-controls .spec-row')].find((r) => r.querySelector('span').textContent === label)?.querySelector('select, input');
if (control('Hair style')) pictureChoices(control('Hair style'), (v) => hairPicture(v));
if (control('Facial hair')) pictureChoices(control('Facial hair'), (v) => `/ui/beard-${v}.webp`);
if (control('Skin')) swatches(control('Skin'), [['#f6dcc8', 'Porcelain'], ['#eec4a2', 'Light'], ['#dba981', 'Warm beige'], ['#c68e62', 'Tan'], ['#a66e45', 'Caramel'], ['#85532f', 'Brown'], ['#643c22', 'Deep brown'], ['#452a1b', 'Dark']]);
if (control('Hair')) swatches(control('Hair'), [['#17120f', 'Black'], ['#3b2417', 'Dark brown'], ['#6b4226', 'Brown'], ['#9a7550', 'Light brown'], ['#d6b370', 'Blond'], ['#a8431f', 'Red'], ['#9c9c9c', 'Grey'], ['#ececec', 'White']]);
for (const [id, name, word] of [['face-view', 'Face view, or the full body', 'Face'], ['autorotate', 'Turn slowly by itself', 'Turn'], ['reset-view', 'Reset the view', 'Reset'], ['drawing-toggle', 'Stylized look, or realistic', 'Cartoon']]) { $(id).title = name; $(id).dataset.word = word; }
if ($('film-camera')) $('film-camera').dataset.word = 'Film';

// ---- the drawer: one panel at a time ----
const TITLES = { 'spec-panel': 'Character', panel: 'Moves and moods', 'dress-panel': 'Dress up', 'upload-panel': 'Your photo', 'present-panel': 'Present', 'dating-panel': 'Friends', 'speech-panel': 'Speak', 'chat-panel': 'AI chat', 'talk-panel': 'Conversation', 'rooms-panel': 'Live room' };
const list = [
  ['home-panel', 'nav-home'],
  ['spec-panel', 'nav-character'], ['panel', 'nav-moves'], ['dress-panel', 'dress-toggle', true], ['upload-panel', 'nav-photo'], ['present-panel', 'nav-present'], ['dating-panel', 'nav-dating'],
  ['speech-panel', 'tab-speak'], ['chat-panel', 'chat-toggle', true], ['talk-panel', 'talk-toggle', true], ['rooms-panel', 'rooms-toggle', true],
].map(([root, button, own = false]) => ({ root: $(root), button: $(button), own })).filter((p) => p.root && p.button);
let opened = null;

// what goes well after this panel, at the foot of the drawer: one feature leads to the next (features.js)
const next = document.createElement('nav');
next.id = 'drawer-next'; next.setAttribute('aria-label', 'What next'); drawer.append(next);
function showNext(id) {
  next.hidden = !NEXT[id];
  next.replaceChildren('Next', ...(NEXT[id] ?? []).map(featureOf).map((f) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: f.name, title: f.text });
    b.dataset.needs = f.id; b.addEventListener('click', () => document.querySelector(`#home-features [data-feature="${f.id}"]`).click()); // the picture on the home screen knows how
    return b;
  }));
}
const groupOf = (button) => button?.closest('.nav-group')?.dataset.group ?? '';

const panels = createPanels(list, {
  watch: (root, fn) => new MutationObserver(fn).observe(root, { attributes: true, attributeFilter: ['hidden'] }),
  onChange(root) {
    const id = root?.id ?? null;
    if (id) document.body.dataset.panel = id; else delete document.body.dataset.panel;
    drawer.dataset.group = groupOf(list.find((p) => p.root === root)?.button);
    $('drawer-title').textContent = TITLES[id] ?? '';
    help.hidden = !root?.querySelector('.help:not([hidden])');
    if (id !== opened) { setHelp(false); opened = id; showNext(id); }
  },
});
const show = (id) => panels.show($(id));
function setHelp(on) { drawer.classList.toggle('helping', on); help.setAttribute('aria-pressed', String(on)); }
help.addEventListener('click', () => setHelp(!drawer.classList.contains('helping')));
$('drawer-home').addEventListener('click', () => { show('home-panel'); $('nav-home').focus(); });

/** Closes the drawer; focus goes back to the menu button that opened it. */
function close() {
  const button = panels.close();
  (button?.offsetParent ? button : $('nav-home')).focus(); // on a phone some have no tab of their own
}
$('drawer-close').addEventListener('click', close);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !panels.open) return;
  if (drawer.contains(document.activeElement) || $('rail').contains(document.activeElement) || document.activeElement === document.body) close();
});
for (const b of document.querySelectorAll('.nav-btn')) b.title ||= b.textContent.trim(); // on a low screen the menu is only pictures

// The home screen: first for everyone (friends came for Friends), again when the avatar comes back from the world, and with its first steps from the top bar.
show(FRIENDS ? 'dating-panel' : 'home-panel');
$('welcome-open').addEventListener('click', () => show('home-panel')); // main.js begins the steps again
new MutationObserver(() => { if ($('world').hidden && list.every((p) => p.root.hidden)) show('home-panel'); }).observe($('world'), { attributes: true, attributeFilter: ['hidden'] });
