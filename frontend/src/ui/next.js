// "Next" at the foot of the drawer (docs/LAYOUT.md): two features that go well after the open panel, so that what lies behind Me and its tabs is come across.
import { icon } from './icons.js';

/** id: [name, icon, the panel it opens, or the button that leads there]. */
export const FEATURES = {
  avatar: ['Character', 'smile', { panel: 'spec-panel' }],
  style: ['Style', 'hanger', { panel: 'dress-panel' }],
  moves: ['Moves', 'walk', { panel: 'panel' }],
  speak: ['Speak', 'mic', { panel: 'speech-panel' }],
  scene: ['Conversation', 'people', { panel: 'talk-panel' }],
  rooms: ['Live room', 'video', { panel: 'rooms-panel' }],
  present: ['Present', 'picture', { panel: 'present-panel' }],
  chats: ['Chats', 'message', { press: 'nav-dating' }],
  world: ['World', 'compass', { press: 'nav-world' }],
  place: ['My place', 'sofa', { press: 'nav-place' }],
};
/** What goes well after a panel. Me is a menu itself, and Chats has its own ways on. */
export const NEXT = {
  'spec-panel': ['style', 'world'],
  'dress-panel': ['moves', 'speak'], // Clothes is on the first screen: from there two presses
  panel: ['speak', 'scene'],
  'pet-panel': ['world', 'place'],
  'upload-panel': ['avatar', 'style'],
  'speech-panel': ['scene', 'present'],
  'chat-panel': ['scene', 'world'],
  'talk-panel': ['present', 'rooms'],
  'rooms-panel': ['world', 'chats'],
  'present-panel': ['speak', 'world'], // not the share card: it waits until the slides are gone
};

/** show (id) opens a panel; went (): something was pressed here. -> set (id): the panel that is open now, or null. */
export function initNext({ drawer, show, went = () => {}, doc = document }) {
  const row = Object.assign(doc.createElement('nav'), { id: 'drawer-next', hidden: true });
  row.setAttribute('aria-label', 'What next'); drawer.append(row);
  return {
    row,
    set(id) {
      row.hidden = !NEXT[id];
      row.replaceChildren('Next', ...(NEXT[id] ?? []).map((f) => {
        const [name, sign, to] = FEATURES[f], b = Object.assign(doc.createElement('button'), { type: 'button' });
        b.append(icon(sign), Object.assign(doc.createElement('span'), { textContent: name }));
        b.addEventListener('click', () => { if (to.panel) show(to.panel); else doc.getElementById(to.press).click(); went(); });
        return b;
      }));
    },
  };
}
