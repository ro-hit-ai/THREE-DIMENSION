// Every feature of the studio, once: the home screen's pictures and the "next" buttons under a panel are made from this list
// (home.js, shell.js, docs/LAYOUT.md). Data only, so the tests can check that each one leads somewhere.

/**
 * go: what pressing it does. press: the menu button that opens its panel; dress: a section of Dress up; card: the share card;
 * at: a part of the panel to bring into view and focus; unfold: a part to open first.
 */
export const FEATURES = [
  { id: 'photo', group: 'create', name: 'Your photo', text: 'Put your face on it', picture: 'photo', go: { press: 'nav-photo' } },
  { id: 'character', group: 'create', name: 'Character', text: 'Body, skin and hair', picture: 'character', go: { press: 'nav-character' } },
  { id: 'dress', group: 'create', name: 'Dress up', text: 'Looks, hats, jewellery', picture: 'dress', go: { dress: 'looks' } },
  { id: 'places', group: 'create', name: 'Places', text: 'Beach, café, disco', picture: 'places', go: { dress: 'scene' } },
  { id: 'moves', group: 'perform', name: 'Moves', text: 'Dances and moods', picture: 'moves', go: { press: 'nav-moves' } },
  { id: 'mirror', group: 'perform', name: 'Mirror me', text: 'It copies your face', picture: 'mirror', go: { press: 'nav-moves', at: '#mirror-toggle' } },
  { id: 'speak', group: 'perform', name: 'Speak', text: 'It says what you type', picture: 'speak', go: { press: 'tab-speak' } },
  { id: 'chat', group: 'perform', name: 'AI chat', text: 'Ask, it answers aloud', picture: 'chat', go: { press: 'chat-toggle' } },
  { id: 'talk', group: 'perform', name: 'Conversation', text: 'Two act your script', picture: 'talk', go: { press: 'talk-toggle' } },
  { id: 'present', group: 'perform', name: 'Present', text: 'Slides, explained', picture: 'present', go: { press: 'nav-present' } },
  { id: 'world', group: 'meet', name: 'World', text: 'Walk and meet people', picture: 'world', go: { press: 'nav-world' } },
  { id: 'rooms', group: 'meet', name: 'Live room', text: 'Meet with a code', picture: 'rooms', go: { press: 'rooms-toggle' } },
  { id: 'friends', group: 'meet', name: 'Friends', text: 'People who fit you', picture: 'friends', go: { press: 'nav-dating' } },
  { id: 'record', group: 'share', name: 'Record', text: 'A video with sound', picture: 'record', go: { press: 'tab-speak', unfold: '#speech-options', at: '#record' } },
  { id: 'card', group: 'share', name: 'Share card', text: 'A picture to send', picture: 'card', go: { card: true } },
  { id: 'head', group: 'create', name: '3D head', text: 'From a video (beta)', picture: 'head', go: { press: 'nav-photo', unfold: '#head-panel', at: '#head-panel summary' } },
];
export const featureOf = (id) => FEATURES.find((f) => f.id === id);

/** Which group a panel belongs to (its colour), and what goes well after it. */
export const NEXT = {
  'spec-panel': ['dress', 'photo'],
  'upload-panel': ['character', 'dress'],
  'dress-panel': ['moves', 'card'],
  panel: ['speak', 'record'],
  'speech-panel': ['chat', 'present'],
  'chat-panel': ['talk', 'world'],
  'talk-panel': ['places', 'record'],
  'present-panel': ['speak', 'places'],
  'rooms-panel': ['world', 'friends'],
  'dating-panel': ['world', 'rooms'],
};
