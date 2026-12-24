// What keeps the questions of a Friends profile lively (dating/guide.js, docs/DATING_PROFILES.md): the avatar answers what one picked, the place around it changes, and every
// fourth answer is a small party. Never says that an answer is good or bad. No DOM here, so the tests run it.

/** Answers since the last party, and after how many there is one. */
export const ROUND = 4;
export const PLACES = ['rooftop', 'beach', 'cafe', 'disco', 'festival', 'stage'];
/** The place for the nth question on the screens: another every round. */
export const placeFor = (n) => PLACES[Math.floor(Math.max(0, n) / ROUND) % PLACES.length];

const REPLIES = { // question.answer -> what the avatar does and says
  'weekend.out': ['dance', 'Party time!'], 'weekend.home': ['nod', 'Blanket and a film. Got it.'], 'weekend.outdoors': ['success', 'Fresh air!'], 'weekend.mix': ['shrug', 'Every weekend a surprise.'],
  'social.introvert': ['nod', 'A few good ones. Noted.'], 'social.ambivert': ['nod', 'A bit of both, then.'], 'social.extrovert': ['open', 'The more the merrier!'],
  'humour.silly': ['robot', 'Beep boop!'], 'humour.dry': ['nod', 'Ha. Ha.'], 'humour.dark': ['think', 'Ooh, spooky.'], 'humour.wordplay': ['laugh', 'I am all ears. And joints.'], 'humour.all': ['laugh', 'Haha, all of it!'],
  'sleep.morning': ['open', 'Good morning, sunshine!'], 'sleep.night': ['disco', 'The night is ours!'], 'sleep.either': ['shrug', 'Any time works.'],
  'planning.plans': ['count_3', 'One, two, three. Planned.'], 'planning.surprises': ['mood_surprised', 'Boo!'], 'planning.both': ['nod', 'Planned surprises?'],
  'travel_style.often': ['success', 'Bags packed!'], 'travel_style.sometimes': ['nod', 'Something to look forward to.'], 'travel_style.rarely': ['shrug', 'Home has the best tea.'],
  'pets.have': ['mood_happy', 'Can I meet them?'], 'pets.want': ['mood_happy', 'Me too!'], 'pets.fine': ['nod', 'Paws are fine. Noted.'], 'pets.no': ['nod', 'Clean sofa. Noted.'],
  'texting.all_day': ['laugh', 'Ping! Ping! Ping!'], 'texting.few_days': ['nod', 'Good things take time.'], 'phone.never': ['shake', 'Phones away!'], 'punctuality.always': ['success', 'On the dot!'], 'punctuality.relaxed': ['shrug', 'Five more minutes...'],
  'tidiness.spotless': ['bow', 'I will take my shoes off.'], 'tidiness.relaxed': ['shrug', 'It is called character.'], 'exercise.daily': ['success', 'Strong!'], 'exercise.never': ['laugh', 'The sofa is a sport too.'],
  'alone_time.lots': ['nod', 'Quiet is nice.'], 'alone_time.little': ['open', 'Come over, everybody!'], 'social_media.yes': ['mood_happy', 'Say cheese!'], 'social_media.private': ['nod', 'My lips are sealed.'],
  'split_costs.inviter': ['bow', 'After you.'], 'money.saver': ['nod', 'Clink, into the piggy bank.'], 'money.spender': ['dance', 'Treat yourself!'], 'career.top': ['success', 'Rocket mode!'], 'career.relaxed': ['open', 'Breathe in, breathe out.'],
  'conflict.talk_now': ['open', 'Let us talk.'], 'conflict.cool_off': ['think', 'A walk first.'], 'conflict.let_go': ['shrug', 'Already forgotten.'], 'politics_talk.avoid': ['shake', 'So, about the weather...'], 'traditions.very': ['bow', 'Sweets included, I hope.'],
};
const ANY = [['nod', 'Got it!'], ['yes', 'Noted.'], ['open', 'Good to know!'], ['nod', 'Thank you for telling me.'], ['think', 'Interesting...'], ['yes', 'Next one!']];
/** What the avatar does and says to an answer: { act, say }. turn: a number that goes up, so the plain ones take turns. */
export function replyTo(question, answer, turn = 0) { const [act, say] = REPLIES[`${question}.${answer}`] ?? ANY[turn % ANY.length]; return { act, say }; }
export const REPLY_KEYS = Object.keys(REPLIES);

const PARTY = { 4: ['Four down!', 'You are quick.'], 8: ['Eight!', 'I am starting to know you.'], 12: ['A dozen!', 'My feet want to dance.'], 16: ['Sixteen!', 'Look at you go.'], 20: ['Twenty!', 'What a round.'], 24: ['Twenty-four!', 'A champion.'], 28: ['Twenty-eight!', 'Nearly all of them.'], 30: ['All thirty!', 'Nobody does that. You did.'] };
/** The small party after the nth answer, { title, text, enough }, or null. need: how many are needed; when they are reached, the questions are over for now. */
export function partyAt(n, need) {
  if (n === need) return { title: 'That is all I need!', text: 'More questions wait in My profile, for better suggestions.', enough: true };
  const [title, text] = PARTY[n] ?? []; if (!title) return null;
  return { title: n * 2 === need ? 'Halfway there!' : title, text: n < need ? `${text} ${need - n} to go.` : text, enough: false };
}

/** Where the little pictures fly when a choice is pressed: n pieces, all round and a bit upward. rand: 0..1. */
export const burst = (n, rand = Math.random) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI + rand() * 0.5, far = 70 + rand() * 90;
  return { x: Math.round(Math.cos(a) * far), y: Math.round(Math.sin(a) * far - 50), turn: Math.round(rand() * 360 - 180), size: +(0.6 + rand() * 0.7).toFixed(2), late: Math.round(rand() * 60) };
});
