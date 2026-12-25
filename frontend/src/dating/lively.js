// What keeps the questions of a Friends profile lively (dating/guide.js, docs/DATING_PROFILES.md): the avatar answers what one picked, the place around it changes, and every
// fourth answer there is a short pause that says how far one is. Never says that an answer is good or bad. No DOM here, so the tests run it.

/** Answers since the last party, and after how many there is one. */
export const ROUND = 4;
export const PLACES = ['rooftop', 'beach', 'cafe', 'candle', 'festival', 'stage'];
/** The place for the nth question on the screens: another every round. */
export const placeFor = (n) => PLACES[Math.floor(Math.max(0, n) / ROUND) % PLACES.length];

const REPLIES = { // question.answer -> what the avatar does and says
  'weekend.out': ['open', 'Good. I know a few places.'], 'weekend.home': ['nod', 'A film and an early night.'], 'weekend.outdoors': ['nod', 'Fresh air helps.'], 'weekend.mix': ['shrug', 'Whatever the week asks for.'],
  'social.introvert': ['nod', 'A few good ones. Noted.'], 'social.ambivert': ['nod', 'A bit of both, then.'], 'social.extrovert': ['open', 'The more the merrier.'],
  'humour.silly': ['laugh', 'Nothing wrong with that.'], 'humour.dry': ['nod', 'Very funny.'], 'humour.dark': ['think', 'I will be careful, then.'], 'humour.wordplay': ['laugh', 'I am all ears.'], 'humour.all': ['laugh', 'An easy audience.'],
  'sleep.morning': ['open', 'Coffee at seven, then.'], 'sleep.night': ['nod', 'The best talks are late.'], 'sleep.either': ['shrug', 'Any time works.'],
  'planning.plans': ['nod', 'Already in the calendar.'], 'planning.surprises': ['mood_surprised', 'I will not see it coming.'], 'planning.both': ['nod', 'Planned surprises?'],
  'travel_style.often': ['success', 'Bags packed.'], 'travel_style.sometimes': ['nod', 'Something to look forward to.'], 'travel_style.rarely': ['shrug', 'Home has the best tea.'],
  'pets.have': ['mood_happy', 'Can I meet them?'], 'pets.want': ['mood_happy', 'Same here.'], 'pets.fine': ['nod', 'Good company, on the whole.'], 'pets.no': ['nod', 'Clean sofa. Noted.'],
  'texting.all_day': ['laugh', 'You will not be bored.'], 'texting.few_days': ['nod', 'Good things take time.'], 'phone.never': ['shake', 'Phones away, then.'], 'punctuality.always': ['nod', 'On the dot.'], 'punctuality.relaxed': ['shrug', 'Five more minutes.'],
  'tidiness.spotless': ['bow', 'I will take my shoes off.'], 'tidiness.relaxed': ['shrug', 'It is called character.'], 'exercise.daily': ['nod', 'That takes discipline.'], 'exercise.never': ['laugh', 'Honest. I like that.'],
  'alone_time.lots': ['nod', 'Quiet is good.'], 'alone_time.little': ['open', 'Good company, then.'], 'social_media.yes': ['mood_happy', 'I will find my good side.'], 'social_media.private': ['nod', 'It stays between us.'],
  'split_costs.inviter': ['bow', 'After you.'], 'money.saver': ['nod', 'Later will be glad of it.'], 'money.spender': ['open', 'Life is short.'], 'career.top': ['nod', 'You know where you are going.'], 'career.relaxed': ['open', 'Work ends at some point.'],
  'conflict.talk_now': ['open', 'Let us talk.'], 'conflict.cool_off': ['think', 'A walk first.'], 'conflict.let_go': ['shrug', 'Already forgotten.'], 'politics_talk.avoid': ['shake', 'So, about the weather.'], 'traditions.very': ['bow', 'Sweets included, I hope.'],
};
const ANY = [['nod', 'Understood.'], ['yes', 'Noted.'], ['open', 'Good to know.'], ['nod', 'Thank you for telling me.'], ['think', 'Interesting.'], ['yes', 'And the next one.']];
/** What the avatar does and says to an answer: { act, say }. turn: a number that goes up, so the plain ones take turns. */
export function replyTo(question, answer, turn = 0) { const [act, say] = REPLIES[`${question}.${answer}`] ?? ANY[turn % ANY.length]; return { act, say }; }
export const REPLY_KEYS = Object.keys(REPLIES);

const PARTY = { 4: ['Four answered', 'Thank you.'], 8: ['Eight answered', 'I am starting to know you.'], 12: ['Twelve answered', 'This helps a lot.'], 16: ['Sixteen answered', 'The picture gets clearer.'], 20: ['Twenty answered', 'Better matches already.'], 24: ['Twenty-four answered', 'Almost everything.'], 28: ['Twenty-eight answered', 'Nearly all of them.'], 30: ['All thirty answered', 'Few people do that.'] };
/** The short pause after the nth answer, { title, text, enough }, or null. need: how many are needed; when they are reached, the questions are over for now. */
export function partyAt(n, need) {
  if (n === need) return { title: 'That is all I need', text: 'More questions wait in My profile, for better suggestions.', enough: true };
  const [title, text] = PARTY[n] ?? []; if (!title) return null;
  return { title: n * 2 === need ? 'Halfway there' : title, text: n < need ? `${text} ${need - n} to go.` : text, enough: false };
}
