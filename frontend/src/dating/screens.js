// The screens of a Friends profile, one question each (docs/DATING_PROFILES.md): which there are, what the avatar says at each, what is still missing and where to go on.
// No DOM here, so the tests run it. guide.js shows them; the lists and questions come from the backend (GET /api/dating/options).
import { FRIENDS } from '../friends.js';
import { ageOn, countAnswered } from './profile.js';

export const PARTS = ['You', 'People', 'Your life', 'Likes', 'Finish'];
/** Easy ones first; the big questions when one is in the swing. One the backend adds later comes at the end. */
const ORDER = ['weekend', 'social', 'humour', 'sleep', 'planning', 'travel_style', 'pets', 'diet', 'texting', 'phone', 'punctuality', 'tidiness', 'exercise', 'alone_time', 'social_media',
  'split_costs', 'money', 'career', 'conflict', 'politics_talk', 'traditions', 'family_time', 'friends_gender', 'drinking', 'smoking', 'chores', 'relocate', 'living_family', 'marriage', 'children'];
const SAYS = { weekend: 'One tap each. It goes quickly.', humour: 'Mine is mostly waving.', sleep: 'I never sleep, honestly.', pets: 'I would love a dog.', diet: 'I am easy to cook for.', exercise: 'I dance. Does that count?', conflict: 'Getting deeper now.' };

/** @returns [{ id, part, kind, title, note, say, fields, question }]: fields: what it asks for, by the backend's names */
export function screens(options) {
  const L = options.limits, rank = (id) => (ORDER.indexOf(id) + ORDER.length + 1) % (ORDER.length + 1);
  const s = (part, id, kind, title, note, say, ...fields) => ({ part, id, kind, title, note, say, fields });
  return [
    s(0, 'name', 'name', 'What should we call you?', 'A first name or a nickname is enough. Others see it.', 'Hello! Let us find you some friends.', 'display_name'),
    s(0, 'birth', 'birth', (d) => `Nice to meet you${d.display_name.trim() ? `, ${d.display_name.trim()}` : ''}. When were you born?`, `You must be ${L.min_age} or older. Others see only your age.`, 'I will keep the date to myself.', 'birth_date'),
    s(0, 'gender', 'gender', 'You are a', '', 'I can change to look more like you.', 'gender'),
    s(0, 'city', 'city', 'Where do you live?', 'Pick your city, or type another one. Only the listed ones can be used to find people by distance.', 'Who might be near us?', 'city'),
    s(0, 'languages', 'languages', 'Which languages do you speak?', `Pick up to ${L.max_languages}.`, 'So nobody is lost for words.', 'languages'),
    s(1, 'wants', 'wants', 'Who would you like to meet?', 'Pick as many as you like.', 'Now, your people.', 'wants_genders'),
    s(1, 'range', 'range', 'How old, and how far away?', FRIENDS ? 'People outside these ages are not suggested to you. Those near you come first.' : 'People outside this are not suggested to you. Friends who came with an invitation can live anywhere.', 'Nearby, or a train ride away?', 'age_range', 'travel_km'),
    s(1, 'intent', 'intent', 'What are you hoping for?', '', 'All of these are fine.', 'intent'),
    ...[...options.questions].sort((a, b) => rank(a.id) - rank(b.id)).map((q) => ({ ...s(2, `q:${q.id}`, 'question', q.text, '', SAYS[q.id] ?? ''), fields: ['answers'], question: q })),
    s(3, 'interests', 'interests', 'What do you love?', `Pick up to ${L.max_interests}. These are on your card.`, 'The more you pick, the easier the first hello.', 'interests'),
    s(4, 'card', 'card', 'Your avatar on your card', 'This is what others see first. No photo is needed.', 'Do I look good?', 'avatar_look', 'avatar_id'),
    s(4, 'hello', 'hello', 'Say hello', 'Optional. Your avatar says it on your card.', 'Give me something nice to say.', 'intro', 'intro_voice'),
    s(4, 'private', 'private', 'Two private questions', 'Optional, and off unless you turn one on. Used only to suggest people, never shown to anyone. Turning one off deletes your answer.', 'You can skip this one.', 'sensitive'),
    s(4, 'done', 'done', (d) => `All set${d.display_name.trim() ? `, ${d.display_name.trim()}` : ''}.`, '', 'Ready when you are.', 'consent'),
  ];
}

/** Where a field of checkDraft or of the backend's answer is asked for: 'answers.3' -> the first question without an answer. */
export function screenOf(list, field, draft) {
  const name = String(field).split('.')[0];
  if (name === 'answers') { const open = list.findIndex((s) => s.question && !draft.answers[s.question.id]?.answer); if (open >= 0) return open; }
  const i = list.findIndex((s) => s.fields.includes(name));
  return i < 0 ? list.length - 1 : i;
}

/** What is wrong with this screen's own part, or null: problems is what checkDraft gave. A single question may always be left out. */
export const wrongOn = (screen, problems) => (screen.question ? null : screen.fields.map((f) => problems[f]).find(Boolean) ?? null);

/** How far each part is, 0 to 1. Questions count toward the number that is needed; what is optional counts once it was passed. */
export function progress(list, draft, problems, at, limits) {
  return PARTS.map((_, part) => {
    if (part === 2) return Math.min(1, countAnswered(draft) / limits.min_answers);
    const own = list.map((s, i) => [s, i]).filter(([s]) => s.part === part);
    return own.filter(([s, i]) => !wrongOn(s, problems) && (i < at || (part < 2 && s.id !== 'range'))).length / own.length;
  });
}

/** Where somebody goes on who comes back: the first screen that still misses something, else the last one. */
export function goOnAt(list, draft, problems) {
  const i = list.findIndex((s) => (s.question ? countAnswered(draft) < 1 || (problems.answers && !draft.answers[s.question.id]?.answer) : wrongOn(s, problems)));
  return i < 0 ? list.length - 1 : i;
}

/** The days of a month; of 31 and a leap year while the rest is not picked. */
export const daysIn = (year, month) => new Date(Date.UTC(year || 2000, month || 1, 0)).getUTCDate();
/** 'YYYY-MM-DD' from its parts, or '' while one is missing. A day the month does not have becomes its last. */
export function birthFrom({ year, month, day }) {
  if (!year || !month || !day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, daysIn(year, month))).padStart(2, '0')}`;
}

/** What others will see, while it is filled in: never an answer or a private field. */
export function preview(draft, options, today = new Date()) {
  const age = ageOn(draft.birth_date, today), names = (list, ids) => ids.map((id) => list.find((x) => x.id === id)?.label).filter(Boolean);
  return { name: draft.display_name.trim() || 'Your name', age: age >= options.limits.min_age && age <= 120 ? age : null, city: draft.city.trim(), tags: [...names(options.interests, draft.interests), ...names(options.languages, draft.languages)] };
}
