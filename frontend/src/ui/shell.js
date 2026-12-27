// The page around the avatar: the main menu, the drawer with its panels, and what the first visit shows (docs/LAYOUT.md). It only shows,
// hides and places what the features made; what each button does stays in its own file. Loaded after main.js, which makes some of the parts.
import { FRIENDS } from '../friends.js';
import { loadMe } from '../dating/profile.js';
import { initHello } from './hello.js';
import { initHome } from './home.js';
import { startsFresh } from '../dressUp.js';
import { initMaker } from './maker.js';
import './home.css';
import './theme.css'; // last
import './next.css';
import { initNext } from './next.js';
import { createPanels } from './panels.js';
import { facePicture, hairPicture, shapePicture, pictureChoices, swatches } from './pictures.js';
import { initWelcome } from './welcome.js';

const $ = (id) => document.getElementById(id);
const drawer = $('drawer'), tabs = $('talk-tabs'), looks = $('avatar-tabs'), help = $('drawer-help');
const PHONE = window.matchMedia('(max-width: 560px), (max-width: 1100px) and (orientation: portrait)'); // the same as in style.css

// made by their own code somewhere on the page: into the drawer, the tabs and the top bar
for (const id of ['chat-panel', 'rooms-panel', 'dating-panel']) if ($(id)) drawer.append($(id));
if ($('rooms-toggle')) { $('rooms-toggle').textContent = 'Live room'; tabs.append($('rooms-toggle')); }
if ($('stage-record')) $('topbar').append($('stage-record'));

// ---- pictures ----
const control = (label) => [...document.querySelectorAll('#spec-controls .spec-row')].find((r) => r.querySelector('span').textContent === label)?.querySelector('select, input');
if (control('Ready face')) pictureChoices(control('Ready face'), (v) => facePicture(v));
if (control('Build')) pictureChoices(control('Build'), (v) => shapePicture(v));
if (control('Hair style')) pictureChoices(control('Hair style'), (v) => hairPicture(v));
if (control('Facial hair')) pictureChoices(control('Facial hair'), (v) => `/ui/beard-${v}.webp?v=7`);
if (control('Skin')) swatches(control('Skin'), [['#f6dcc8', 'Porcelain'], ['#eec4a2', 'Light'], ['#dba981', 'Warm beige'], ['#c68e62', 'Tan'], ['#a66e45', 'Caramel'], ['#85532f', 'Brown'], ['#643c22', 'Deep brown'], ['#452a1b', 'Dark']]);
if (control('Hair')) swatches(control('Hair'), [['#17120f', 'Black'], ['#3b2417', 'Dark brown'], ['#6b4226', 'Brown'], ['#9a7550', 'Light brown'], ['#d6b370', 'Blond'], ['#a8431f', 'Red'], ['#9c9c9c', 'Grey'], ['#ececec', 'White']]);
for (const [id, name] of [['face-view', 'Face view, or the full body'], ['autorotate', 'Turn slowly by itself'], ['reset-view', 'Reset the view'], ['drawing-toggle', 'Stylized look, or realistic']]) $(id).title = name;

// ---- the drawer: one panel at a time ----
const mine = new Set(['spec-panel', 'dress-panel', 'panel', 'pet-panel', 'upload-panel']);
const talk = new Set(['speech-panel', 'chat-panel', 'talk-panel', 'rooms-panel']);
const TITLES = { 'present-panel': 'Present', 'dating-panel': 'Chats', 'me-panel': 'Me' };
const list = [
  ['me-panel', 'nav-me'],
  ['spec-panel', 'nav-character'], ['panel', 'nav-moves'], ['dress-panel', 'dress-toggle', true], ['pet-panel', 'nav-pet'], ['upload-panel', 'nav-photo'], ['present-panel', 'nav-present'], ['dating-panel', 'nav-dating'],
  ['speech-panel', 'tab-speak'], ['chat-panel', 'chat-toggle', true], ['talk-panel', 'talk-toggle', true], ['rooms-panel', 'rooms-toggle', true],
].map(([root, button, own = false]) => ({ root: $(root), button: $(button), own })).filter((p) => p.root && p.button);
let lastTalk = 'speech-panel', lastMine = 'spec-panel', opened = null;

// a tab that is open stays open when pressed again (before the button's own code, which would close it; a press from panels.js does close it)
for (const group of [tabs, looks]) group.addEventListener('click', (e) => { if (panels.pressing) return; const p = list.find((x) => x.button === e.target); if (p && !p.root.hidden) e.stopPropagation(); }, true);

const next = initNext({ drawer, show: (id) => show(id), went() { if (panels.open) $('drawer-title').focus({ preventScroll: true }); } });
const home = initHome({ closePanels: () => panels.close(), clothes: () => show('dress-panel'),
  make() { if (!startsFresh(window.localStorage) || made) return false; made = true; show('spec-panel'); return true; } }); // once in a visit: then the way into the World is free
let made = false, went = false;
$('drawer-on').addEventListener('click', () => $('nav-world').click()); $('nav-world').addEventListener('click', () => { went = true; $('drawer-on').hidden = true; });
if (startsFresh(window.localStorage)) $('home-text').textContent = 'Make your avatar first. Then step out and see who is there.';
const panels = createPanels(list, {
  watch: (root, fn) => new MutationObserver(fn).observe(root, { attributes: true, attributeFilter: ['hidden'] }),
  onChange(root) {
    const id = root?.id ?? null, talking = talk.has(id), own = mine.has(id);
    if (id) home.close();
    if (id) document.body.dataset.panel = id; else delete document.body.dataset.panel;
    if (talking) lastTalk = id;
    if (own) lastMine = id;
    $('nav-avatar').setAttribute('aria-expanded', String(own));
    looks.hidden = !own; $('drawer-on').hidden = !(own && made && !went); // somebody new: the way on, once the avatar is as they like it
    $('nav-talk').setAttribute('aria-expanded', String(talking));
    $('nav-me').setAttribute('aria-expanded', String(own || talking || id === 'me-panel' || id === 'present-panel')); // all of it is under Me
    tabs.hidden = !talking;
    $('drawer-title').textContent = talking ? 'Talk' : own ? 'My avatar' : TITLES[id] ?? '';
    help.hidden = !root?.querySelector('.help:not([hidden])');
    if (id !== opened) { setHelp(false); opened = id; next.set(id); }
  },
});
const show = (id) => panels.show($(id));
function setHelp(on) { drawer.classList.toggle('helping', on); help.setAttribute('aria-pressed', String(on)); }
help.addEventListener('click', () => setHelp(!drawer.classList.contains('helping')));
$('nav-talk').addEventListener('click', () => { if (talk.has(panels.open?.id)) panels.close(); else show(lastTalk); });
$('nav-avatar').addEventListener('click', () => { if (mine.has(panels.open?.id)) panels.close(); else show(lastMine); });

// ---- under Me: one press each ----
for (const [id, panel] of [['me-clothes', 'dress-panel'], ['me-pet', 'pet-panel']]) $(id).addEventListener('click', () => show(panel));
$('me-profile').addEventListener('click', () => { show('dating-panel'); document.querySelector('#dating-tabs [data-tab=profile]')?.click(); });
$('me-card').addEventListener('click', () => { panels.close(); $('card-open').click(); });
$('me-tour').addEventListener('click', () => $('welcome-open').click());
// Chats opens on the chats, also after My profile was looked at there
$('nav-dating').addEventListener('click', () => { if (panels.open?.id !== 'dating-panel' && loadMe(window.localStorage)) document.querySelector('#dating-tabs [data-tab=matches]')?.click(); });
// one's own place (home/door.js); pressed there, one stays
document.addEventListener('click', (e) => { if (document.body.classList.contains('in-place') && e.target.closest?.('#nav-place')) e.stopPropagation(); }, true);
$('nav-place').addEventListener('click', () => { panels.close(); home.close(); document.dispatchEvent(new CustomEvent('my-place')); });

/** Closes the drawer; focus goes back to the menu button that opened it. */
function close() {
  const id = panels.open?.id, button = panels.close();
  (talk.has(id) || mine.has(id) || id === 'present-panel' ? $('nav-me') : button)?.focus(); // the row that opened it is hidden now
}
$('drawer-close').addEventListener('click', close);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !panels.open) return;
  if (drawer.contains(document.activeElement) || $('rail').contains(document.activeElement) || document.activeElement === document.body) close();
});
for (const b of document.querySelectorAll('.nav-btn')) b.title ||= b.textContent.trim(); // on a low screen the menu is only pictures

const tour = initWelcome({ opener: $('welcome-open'), begin: home.open, friends: FRIENDS });
// After the first screen a small alert leads on.
initHello({ go: { friends: () => show('dating-panel'), tour: tour.open }, me: () => !!loadMe(window.localStorage), friends: FRIENDS });
home.open(); // what this is, and the one thing to do
// Making an avatar of oneself is what one comes for: always in sight.
initMaker({ go: { photo: () => show('upload-panel'), self: () => show('spec-panel') }, friends: FRIENDS });
