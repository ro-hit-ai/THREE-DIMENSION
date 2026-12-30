// "The Last Circus", the first story (docs/STORY.md). Only words and what follows what; the rules are in tale.js.
// says: read one after the other; by: who speaks (nobody: the story itself). when: only after these choices. cue: what the animals or the phone wait for (cast.js). place: src/story/places/. ids: the place has a spot for each of them.
// heard, instead of says: a scene one plays; its few words pass by themselves (meeting.js).

const Z = 'Zoya', line = (text, when, cue) => ({ text, when, cue }), zoya = (text, when, cue) => ({ by: Z, text, when, cue });

export const LAST_CIRCUS = {
  id: 'last-circus', title: 'The Last Circus', part: 1, minutes: 10,
  about: 'A lion made of light has run away. His light lasts until midnight.',
  first: 'call',
  scenes: {
    call: {
      place: 'terrace',
      says: [
        'The year is 2090. The city floats above the clouds, and hardly anyone alive has seen a real lion.',
        line('It is late. Your phone lights up in your hand.', undefined, 'ring'),
        zoya('You picked up. Good. I’m Zoya. I run the Circus of Light.'),
        zoya('Noor is gone. Our lion. He never leaves the ring, and tonight he walked out through the wall.'),
        zoya('He is made of light, and his light lasts until midnight. After that there is nothing left to find.'),
        zoya('My car is on its way to you. There is a box in it. Take one thing, you will need it.'),
      ],
      choice: { id: 'take', ask: 'What do you take with you?', options: [{ id: 'lamp', words: 'The old lamp' }, { id: 'whistle', words: 'The silver whistle' }] },
      next: 'crossing',
    },
    crossing: {
      place: 'skyroad',
      says: [
        zoya('That lamp is older than the city. It still burns, don’t ask me why.', { take: 'lamp' }),
        zoya('My grandmother called real animals with that whistle. Nobody has answered it for forty years.', { take: 'whistle' }),
        'The car lifts off. Far ahead something golden runs along the edge of a cloud, and is gone.',
      ],
      choice: { id: 'way', ask: 'Which way?', options: [{ id: 'storm', words: 'Through the storm, it’s shorter' }, { id: 'towers', words: 'Between the towers, it’s calmer' }] },
      next: 'flight',
    },
    flight: {
      place: 'skyroad',
      says: [
        zoya('The storm? I like you already. Hold on.', { way: 'storm' }),
        zoya('Good. Look at the windows on the way, half the city is awake because of him.', { way: 'towers' }),
        zoya('He leaves sparks where he runs. Fly through them, and the car knows where he went.'),
      ],
      task: { kind: 'fly', ask: 'Fly through the sparks', ids: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'], need: [{ when: { way: 'storm' }, n: 6 }, { n: 8 }] },
      next: 'ring',
    },
    ring: {
      place: 'circus',
      says: [
        'The sparks lead in a circle, back to where he started: the Circus of Light.',
        'A whale swims slowly under the roof. The elephants stand still, all looking at the same empty place.',
        zoya('They have been standing like that since he left. Look around. He must have left something.'),
      ],
      task: { kind: 'find', ask: 'Find what Noor left behind', ids: ['paw', 'ticket', 'radio'], need: 3 },
      next: 'news',
      found: { paw: 'A paw print, burnt into the floor. It points straight down.', ticket: 'A paper ticket: “City Zoo, 2031. One child.” Someone kept it for sixty years.', radio: 'An old radio. Between the noise, very far away, something roars.' },
    },
    news: {
      place: 'circus',
      says: [
        zoya('That roar… it isn’t one of ours. Ours are recordings. I know every one of them.'),
        zoya('It comes from below. From the old city. Nobody goes there.'),
        'Under the glass floor, far down between the clouds, one small golden light is moving.',
      ],
      next: 'below',
    },
    below: {
      place: 'oldcity',
      says: [
        'The car sinks through the clouds. No windows are lit here. The streets have not heard an engine for years.',
        line('Your lamp grows brighter by itself, as if it knew this place.', { take: 'lamp' }),
        'Noor’s light flickers somewhere behind the houses. If the street lamps still work, he may come to them.',
      ],
      task: { kind: 'light', ask: 'Wake the old street lamps', ids: ['l1', 'l2', 'l3', 'l4'], need: [{ when: { take: 'lamp' }, n: 3 }, { n: 4 }] },
      next: 'noor',
    },
    noor: {
      place: 'oldcity', cast: 'meet', // played, not read (meeting.js)
      says: [],
      heard: {
        shy: zoya('Slowly… He has never met anyone down here.'),
        here: [zoya('You found him.'), zoya('My car could bring him home. But he came here for a reason.'), zoya('I have decided for him his whole life. Tonight you decide.')],
        still: 'Keep still, and he comes closer.', short: 'Press it, and keep holding.', blow: 'Now blow into the microphone. Nothing is recorded.', noears: 'No microphone. Hold the whistle to blow it.',
        lost: { lamp: 'Hold out the lamp, open the car, or make way for him.', whistle: 'Lift the whistle, open the car, or make way for him.' },
        seen: 'Noor comes out between two houses. He comes closer while you are quiet, and backs off when you move fast.', // for whoever hears the page instead of seeing it
      },
      task: { kind: 'meet', ask: 'Let him come to you', ids: ['near'], need: 1 },
      choice: {
        id: 'fate', ask: 'What happens to Noor?', options: [
          { id: 'home', words: 'Bring him home' }, { id: 'free', words: 'Let him run' },
          { id: 'light', words: 'Give him the light of the lamp', when: { take: 'lamp' } }, { id: 'call', words: 'Blow the whistle', when: { take: 'whistle' } },
        ],
      },
      next: [{ when: { fate: 'home' }, go: 'home' }, { when: { fate: 'free' }, go: 'free' }, { when: { fate: 'light' }, go: 'light' }, { go: 'answer' }],
    },
    home: {
      place: 'circus', end: 'home',
      says: [
        'At midnight all the lights of the circus go out. Then one comes on again, in the middle of the ring.',
        zoya('He is back. The elephants are dancing, can you hear them? Come any time. You never pay here again.', undefined, 'dance'),
        line('Noor lies down. But his ears stay turned to the floor, and to what is under it.', undefined, 'lies'),
      ],
    },
    free: {
      place: 'terrace', end: 'free',
      says: [
        'He runs. Up the walls, over the roofs, up through the clouds, and over the whole sleeping city.',
        'People stand at their windows. For one minute everybody sees a lion.',
        zoya('It’s midnight. … Thank you. I would never have dared.', undefined, 'midnight'),
      ],
    },
    light: {
      place: 'oldcity', end: 'light',
      says: [
        'The lamp goes out in your hands. Noor takes one deep breath, and is not see-through any more.',
        'Street after street, the old lamps wake up behind him, as far as you can see.',
        zoya('It is past midnight, and he is still there. What was in that lamp?'),
        'At the end of the last street, in a house that has been empty for years, somebody opens a window.',
      ],
    },
    answer: {
      place: 'oldcity', end: 'answer',
      says: [
        'You blow. It makes no sound that you can hear. Noor lifts his head.',
        line('For a long time nothing happens. Then, out of the dark, something answers.', undefined, 'answers'),
        zoya('That is not a recording. That is not a recording!'),
        'Two eyes shine at the end of the street. They are not made of light.',
      ],
    },
  },
  ends: {
    home: { name: 'The ring', says: 'You brought Noor home.' }, free: { name: 'One minute', says: 'You let Noor run.' },
    light: { name: 'The window', says: 'You woke the old city.' }, answer: { name: 'The answer', says: 'Something real is down there.' },
  },
  soon: 'Part 2: Below the Clouds',
};
