// "The Last Roar", Noor in 2049 (docs/STORY.md): the night the city is lifted above the clouds and the zoo below is closed. The last real lion is called
// Noor, and the lion of light of 2090 (lastCircus.js) is made after him. Mina, who speaks to us, is Zoya's grandmother; her silver whistle is the one
// that "nobody has answered for forty years". Words and what follows what only; the rules are in tale.js. look: which of the place's scenes it plays.

const M = 'Mina', line = (text, when, cue) => ({ text, when, cue }), mina = (text, when, cue) => ({ by: M, text, when, cue });

export const LAST_ROAR = {
  id: 'last-roar', title: 'The Last Roar', year: '2049', era: '2049', minutes: 10,
  about: 'The city is rising above the clouds. Below, the last real lion is left behind.',
  built: ['oldcity'], // the street was lived in until tonight
  real: ['lion'], // Noor is real; the circus at the end is already made of light
  first: 'call',
  scenes: {
    call: {
      place: 'terrace', look: 'call',
      says: [
        'The year is 2049. Tonight the last part of the city is lifted above the clouds. Down below, the lights go out street by street.',
        line('Your phone lights up in your hand.', undefined, 'ring'),
        mina('It’s Mina, from the zoo. They closed it an hour ago. Everybody went up. Everybody except Noor.'),
        mina('He is the last lion there is. No crate fits him, and nobody would wait. I’m sending you my car.'),
        mina('There are two things on the seat. Take one.'),
      ],
      choice: { id: 'take', ask: 'What do you take with you?', options: [{ id: 'whistle', words: 'Mina’s silver whistle' }, { id: 'recorder', words: 'The sound recorder' }] },
      next: 'crossing',
    },
    crossing: {
      place: 'skyroad', look: 'crossing',
      says: [
        mina('That whistle was my mother’s. Every animal in the zoo knows it.', { take: 'whistle' }),
        mina('The recorder? Good. Somebody should keep his voice, if nothing else.', { take: 'recorder' }),
        'The car drops off the edge of the new city. Beneath you the old one is going dark, one block after another.',
      ],
      choice: { id: 'way', ask: 'Which way down?', options: [{ id: 'storm', words: 'Straight through the storm' }, { id: 'towers', words: 'Round by the old towers' }] },
      next: 'flight',
    },
    flight: {
      place: 'skyroad', look: 'flight',
      says: [
        mina('Hold tight, the lifts make their own weather.', { way: 'storm' }),
        mina('Look at the towers. Empty already, and nobody turned off the lights.', { way: 'towers' }),
        mina('The zoo’s guide lights are still on. Fly through them and the car finds the gate.'),
      ],
      task: { kind: 'fly', ask: 'Fly through the guide lights', ids: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'], need: [{ when: { way: 'storm' }, n: 6 }, { n: 8 }] },
      next: 'zoo',
    },
    zoo: {
      place: 'oldcity', look: 'below',
      says: [
        'The street to the zoo is silent. The power is off, and the city above throws a shadow over everything.',
        line('Your whistle feels warm in your pocket.', { take: 'whistle' }),
        'The lamps have their own small batteries. If you wake them, he may come to the light.',
      ],
      task: { kind: 'light', ask: 'Wake the street lamps', ids: ['l1', 'l2', 'l3', 'l4'], need: [{ when: { take: 'whistle' }, n: 3 }, { n: 4 }] },
      next: 'noor',
    },
    noor: {
      place: 'oldcity', look: 'noor',
      says: [
        'He comes slowly out of the dark: a real lion, old, heavy, grey round the mouth. He is not made of light.',
        line('He looks at you, then up at the city hanging over the street, and listens.', undefined, 'hears'),
        mina('That’s Noor. I fed him every morning for twenty years. They say one day they’ll make lions out of light.'),
        mina('I can’t bring him up there. I don’t know what is right. You decide.'),
      ],
      choice: {
        id: 'fate', ask: 'What happens to Noor?', options: [
          { id: 'lift', words: 'Take him up to the new city' }, { id: 'stay', words: 'Let him stay down here, free' },
          { id: 'record', words: 'Record his roar', when: { take: 'recorder' } }, { id: 'call', words: 'Blow the silver whistle', when: { take: 'whistle' } },
        ],
      },
      next: [{ when: { fate: 'lift' }, go: 'lift' }, { when: { fate: 'stay' }, go: 'stay' }, { when: { fate: 'record' }, go: 'voice' }, { go: 'whistle' }],
    },
    lift: {
      place: 'terrace', look: 'free', cast: 'roof', end: 'lift',
      says: [
        'He fits, just. On the roof of the new city he steps out of the car and stands very still.',
        line('Then he runs, round and round, and all over the city people come to their windows to see a real lion.', undefined, 'runs'),
        mina('Look at them. Most of them never came to see him once. Now they’ll remember him.', undefined, 'midnight'),
      ],
    },
    stay: {
      place: 'oldcity', look: 'light', cast: 'away', cut: true, end: 'stay',
      says: [
        'You open the zoo gate as wide as it goes. Noor walks past you into the empty street, and does not look back.',
        'The lamps you woke stay on behind him, one after another, as far as you can see.',
        mina('Then the old city has one lion. Somebody will have to keep the lights on for him.'),
        'High in a dark house, a window opens. Not everybody went up after all.',
      ],
    },
    voice: {
      place: 'oldcity', look: 'noor',
      says: [
        line('He roars once, long and low, and the recorder in your hand shakes.', undefined, 'roars'),
        line('Then he lies down and closes his eyes.', undefined, 'lies'),
      ],
      next: 'record',
    },
    record: {
      place: 'circus', look: 'home', end: 'record', real: [], // years later: the Noor in the ring is made of light
      says: [
        line('Years later that roar plays in a new circus above the clouds, under a lion made of light.', undefined, 'roars'),
        mina('They called the lion of light Noor. It was my idea. It was the least I could do.', undefined, 'dance'),
        line('The lion of light lies down in the ring, his ears turned to the floor, as if he could still hear the real one.', undefined, 'lies'),
      ],
    },
    whistle: {
      place: 'oldcity', look: 'answer', end: 'call',
      says: [
        'You blow. No sound comes out that you can hear. Noor lifts his head.',
        line('From deep in the dark city, something answers. Another lion.', undefined, 'answers'),
        mina('He isn’t the last. He was never the last.'),
        'It is the last time anyone will answer that whistle for forty years.',
      ],
    },
  },
  ends: {
    lift: { name: 'Above the clouds', says: 'You took Noor up to the new city.' }, stay: { name: 'The open gate', says: 'You let Noor stay below.' },
    record: { name: 'His voice', says: 'You kept Noor’s roar.' }, call: { name: 'The other lion', says: 'Something answered the whistle.' },
  },
  soon: 'Then: The Last Circus, 2090',
};
