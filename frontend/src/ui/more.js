// What else there is (docs/LAYOUT.md): the row of small buttons under the pictures of the home screen, so that nothing is found only behind a tab, and the "Next" row
// at the foot of the drawer, where one feature leads to the next. Both are made from this list; home.js does the going.
import { icon } from './icons.js';

/** id: [name, icon, the panel it opens]. Without a panel, home.js knows the way. */
export const FEATURES = {
  avatar: ['Character', 'smile', 'spec-panel'],
  style: ['Style', 'hanger', 'dress-panel'],
  moves: ['Moves', 'walk', 'panel'],
  pet: ['Pet', 'paw', 'pet-panel'],
  photo: ['Photo', 'camera', 'upload-panel'],
  speak: ['Speak', 'mic', 'speech-panel'],
  talk: ['AI chat', 'message', 'chat-panel'],
  scene: ['Conversation', 'people', 'talk-panel'],
  rooms: ['Live room', 'video', 'rooms-panel'],
  present: ['Present', 'picture', 'present-panel'],
  friends: ['Friends', 'heart', 'dating-panel'],
  world: ['World', 'compass'],
  place: ['My place', 'sofa'],
  card: ['Share card', 'stars'],
};
/** On the home screen, under the pictures: what they do not lead to. */
export const MORE = ['style', 'moves', 'pet', 'photo', 'speak', 'scene', 'rooms', 'present'];
/** What goes well after a panel. */
export const NEXT = {
  'spec-panel': ['style', 'moves'],
  'dress-panel': ['moves', 'card'],
  panel: ['speak', 'pet'],
  'pet-panel': ['world', 'place'],
  'upload-panel': ['avatar', 'style'],
  'speech-panel': ['talk', 'present'],
  'chat-panel': ['scene', 'world'],
  'talk-panel': ['present', 'rooms'],
  'rooms-panel': ['world', 'friends'],
  'present-panel': ['speak', 'scene'],
  'dating-panel': ['world', 'rooms'],
};
const NOT_FOR_FRIENDS = new Set(['photo', 'talk']); // friends.css leaves them out too

/** The buttons for some features; for invited friends without what their page leaves out. */
export function featureButtons(ids, { friends = false, doc = document } = {}) {
  return ids.filter((id) => !(friends && NOT_FOR_FRIENDS.has(id))).map((id) => {
    const b = Object.assign(doc.createElement('button'), { type: 'button' }), words = Object.assign(doc.createElement('span'), { textContent: FEATURES[id][0] });
    b.dataset.go = id; b.append(icon(FEATURES[id][1]), words); return b;
  });
}
