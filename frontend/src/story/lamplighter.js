// "The Lamplighter", Noor in 1934 (docs/STORY.md): the first Noor, a real young lion of a travelling circus, in a town lit by gas. The lamp that still burns
// in 2090 (lastCircus.js) is this one. Words and what follows what only; the rules are in tale.js. look: which of the place's scenes it plays (the
// places and cast.js know those of the first story); the story is shown in the colours of its year (era, story.css).

const H = 'Hanna', line = (text, when, cue) => ({ text, when, cue }), hanna = (text, when, cue) => ({ by: H, text, when, cue });

export const LAMPLIGHTER = {
  id: 'lamplighter', title: 'The Lamplighter', year: '1934', era: '1934', minutes: 8,
  about: 'A circus has come to a town lit by gas. Its young lion is out in the dark streets.',
  phone: false, // nobody carries a phone in 1934
  built: ['oldcity', 'circus'], // a town where people live, and a tent of canvas
  sounds: { radio: 'gramophone' },
  real: ['lion', 'elephant0', 'elephant1', 'elephant2'], hide: ['whale'], // real animals, and no whale under a tent of canvas
  first: 'dusk',
  scenes: {
    dusk: {
      place: 'oldcity', look: 'below',
      says: [
        'The year is 1934. Every evening you walk the town with a long pole and light the gas lamps, one by one.',
        'Tonight a circus has come. From somewhere behind the houses, something deep and slow is breathing.',
        line('The lamps are cold. Without them nobody will see a thing in this street.'),
      ],
      task: { kind: 'light', ask: 'Light the gas lamps', ids: ['l1', 'l2', 'l3', 'l4'], need: 4 },
      choice: { id: 'way', ask: 'Where do you go?', options: [{ id: 'tent', words: 'To the circus tent' }, { id: 'street', words: 'Down the dark street' }] },
      next: [{ when: { way: 'tent' }, go: 'tent' }, { go: 'street' }],
    },
    tent: {
      place: 'circus', look: 'ring',
      says: [
        'The tent is empty. The elephants stand in a row, all looking at the open flap of canvas.',
        hanna('You’re the lamplighter? I’m Hanna, I keep the animals. Noor got out. He is two years old and has never seen a town.'),
        hanna('Help me look. He always leaves something behind.'),
      ],
      task: { kind: 'find', ask: 'Find where Noor went', ids: ['paw', 'ticket', 'radio'], need: 3 },
      found: { paw: 'A paw print in the sawdust, still warm. It points to the street.', ticket: 'A ticket: “One night only. Noor, the lion of the desert.” Tonight’s date.', radio: 'A wind-up gramophone, still turning. Somebody played him a record to keep him calm.' },
      next: 'meet',
    },
    street: {
      place: 'oldcity', look: 'noor',
      says: [
        'Beyond the last lamp the street is black. You hold up the pole, and its little flame shakes.',
        line('Two eyes, low down, catch the light. Then a young lion walks into it, and stops, and listens.', undefined, 'hears'),
        hanna('Don’t run! Stand still. He is more afraid of this town than you are of him.'),
      ],
      next: 'meet',
    },
    meet: {
      place: 'oldcity', look: 'noor',
      says: [
        line('Noor stands under the last lamp you lit. He looks at the flame as if it were the first one he has ever seen.', undefined, 'hears'),
        hanna('There you are. Every town we go to, he runs to the light. Then he doesn’t know how to get back.'),
        hanna('The circus leaves at dawn. You know these streets. You choose.'),
      ],
      choice: { id: 'fate', ask: 'What do you do for Noor?', options: [{ id: 'back', words: 'Walk him back to the tent' }, { id: 'lamp', words: 'Give him your small lamp' }, { id: 'stay', words: 'Sit with him until dawn' }] },
      next: [{ when: { fate: 'back' }, go: 'back' }, { when: { fate: 'lamp' }, go: 'lamp' }, { go: 'stay' }],
    },
    back: {
      place: 'circus', look: 'home', end: 'back',
      says: [
        'You walk in front with the pole held high, and he follows the flame all the way to the ring.',
        hanna('Look at them. The elephants have waited all night for him.', undefined, 'dance'),
        line('Noor lies down in the sawdust. But he keeps one eye on the flap, and on the lamps of the town.', undefined, 'lies'),
      ],
    },
    lamp: {
      place: 'oldcity', look: 'light', end: 'lamp',
      says: [
        'You take the small brass lamp from your belt, the one you light the others with, and set it down beside him.',
        'Behind you the gas lamps of the whole street flare up, as if they had been waiting for it.',
        hanna('He won’t leave it. Then it travels with us. I’ll keep it burning, I promise.'),
        'Many years later, in a city above the clouds, that lamp will still be burning.',
      ],
    },
    stay: {
      place: 'oldcity', look: 'dawn', cut: true, end: 'stay',
      says: [
        'You sit down on a bench. After a while Noor comes and lies down beside you, and his breathing slows.',
        line('Just before dawn, from the far end of the street, something answers his breathing.', undefined, 'answers'),
        hanna('That’s old Sultan, his father. He came all the way out to find him.'),
        line('Two lions walk back to the circus in the grey light, and you put out the lamps behind them.', undefined, 'leaves'),
      ],
    },
  },
  ends: {
    back: { name: 'The ring', says: 'You brought Noor back to the circus.' }, lamp: { name: 'The lamp', says: 'Noor took your lamp with him.' },
    stay: { name: 'Dawn', says: 'You stayed with Noor until morning.' },
  },
  soon: 'Next: The Last Roar, 2049',
};
